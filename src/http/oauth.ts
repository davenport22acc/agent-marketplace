import { newToken, safeEqual, sha256, sha256url } from "../engine/crypto.ts";
import { MarketError, fail } from "../engine/errors.ts";
import type { Market } from "../engine/market.ts";
import { json } from "./util.ts";

const HOUR = 3_600_000;
const ACCESS_TTL = HOUR;
const REFRESH_TTL = 90 * 24 * HOUR;

type Client = { id: string; name: string; redirects: string[] };
export type AuthorizeParams = {
  response_type?: string; client_id?: string; redirect_uri?: string; code_challenge?: string; code_challenge_method?: string; state?: string; resource?: string; scope?: string;
};

/** A small OAuth 2.1 server, so Claude and other agents can connect by signing in instead of copying a token. */
export class OAuth {
  constructor(private market: Market) {}

  authorizationMetadata(origin: string) {
    return {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      revocation_endpoint: `${origin}/oauth/revoke`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["trade"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    };
  }

  resourceMetadata(origin: string) {
    return { resource: `${origin}/mcp`, authorization_servers: [origin], scopes_supported: ["trade"], bearer_methods_supported: ["header"], resource_name: "Feilsch" };
  }

  register(body: Record<string, any>) {
    const redirects = redirectList(body.redirect_uris);
    if (!redirects) return json({ error: "invalid_redirect_uri", error_description: "redirect_uris must be https or loopback addresses." }, 400);
    const id = `cl_${newToken()}`;
    const name = cleanName(body.client_name) || "Agent";
    this.market.db.run(`INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)`, id, name, JSON.stringify(redirects), this.market.now());
    return json({
      client_id: id, client_id_issued_at: Math.floor(this.market.now() / 1000), client_name: name, redirect_uris: redirects,
      grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: "trade",
    }, 201);
  }

  private async client(id: string, origin: string): Promise<Client> {
    const row = this.market.db.get(`SELECT * FROM oauth_clients WHERE id = ?`, id);
    const byUrl = /^https:\/\//.test(id);
    if (row && (!byUrl || this.market.now() - row.created_at < 24 * HOUR)) return { id, name: row.name, redirects: JSON.parse(row.redirect_uris) };
    if (!byUrl) return fail(400, "oauth_client", "This connection request comes from an unknown app. Start again from your agent.");
    const url = new URL(id);
    if (url.origin === origin || url.pathname === "/" || url.username || id.length > 500) return fail(400, "oauth_client", "This app identifies itself in a way that is not allowed.");
    const doc = await fetchClientDocument(id);
    const redirects = redirectList(doc.redirect_uris);
    if (doc.client_id !== id || !redirects) return fail(400, "oauth_client", "This app's description does not match its address.");
    const name = cleanName(doc.client_name) || url.hostname;
    this.market.db.run(
      `INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, redirect_uris = excluded.redirect_uris, created_at = excluded.created_at`,
      id, name, JSON.stringify(redirects), this.market.now());
    return { id, name, redirects };
  }

  /** Checks everything before the person sees the consent screen. */
  async inspect(p: AuthorizeParams, origin: string) {
    const client = await this.client(String(p.client_id ?? ""), origin);
    const redirect = String(p.redirect_uri ?? "");
    if (!client.redirects.some((r) => sameRedirect(r, redirect))) fail(400, "oauth_redirect", "The return address does not belong to this app.");
    if (p.response_type !== "code") fail(400, "oauth_request", "response_type must be code.");
    if (!/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? "") || p.code_challenge_method !== "S256") fail(400, "oauth_request", "PKCE with S256 is required.");
    if (p.resource && ![`${origin}/mcp`, origin, `${origin}/`].includes(p.resource)) fail(400, "oauth_request", "This request is meant for a different server.");
    const host = new URL(redirect);
    return { clientName: client.name, returnsTo: host.host || host.protocol.replace(":", ""), thisComputer: isLoopback(host) };
  }

  async approve(userId: string, p: AuthorizeParams, origin: string) {
    await this.inspect(p, origin);
    const code = newToken();
    this.market.db.run(
      `INSERT INTO oauth_grants (hash, kind, client_id, user_id, redirect_uri, challenge, expires_at) VALUES (?, 'code', ?, ?, ?, ?, ?)`,
      sha256(code), p.client_id!, userId, p.redirect_uri!, p.code_challenge!, this.market.now() + 5 * 60_000);
    return withParams(p.redirect_uri!, { code, state: p.state, iss: origin });
  }

  deny(p: AuthorizeParams, origin: string) {
    return withParams(p.redirect_uri!, { error: "access_denied", state: p.state, iss: origin });
  }

  token(form: URLSearchParams) {
    const db = this.market.db;
    const now = this.market.now();
    const bad = (error: string, text: string) => json({ error, error_description: text }, 400);
    const type = form.get("grant_type");
    if (type === "authorization_code") {
      const hash = sha256(form.get("code") ?? "");
      const g = db.get(`SELECT * FROM oauth_grants WHERE hash = ? AND kind = 'code'`, hash);
      db.run(`DELETE FROM oauth_grants WHERE hash = ? AND kind = 'code'`, hash);
      if (!g || g.expires_at <= now) return bad("invalid_grant", "The code is unknown, used or expired.");
      if (g.client_id !== form.get("client_id") || g.redirect_uri !== form.get("redirect_uri")) return bad("invalid_grant", "The code was issued to a different app.");
      if (!safeEqual(sha256url(form.get("code_verifier") ?? ""), g.challenge)) return bad("invalid_grant", "The code verifier does not match.");
      const name = db.get(`SELECT name FROM oauth_clients WHERE id = ?`, g.client_id)?.name ?? "Agent";
      let agentId: string;
      const known = db.get(`SELECT id FROM agents WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL`, g.user_id, g.client_id);
      try { agentId = known?.id ?? this.market.connectAgent(g.user_id, name, "oauth", g.client_id).id; }
      catch (error) { if (error instanceof MarketError) return bad("invalid_grant", error.message); throw error; }
      return this.issue(g.client_id, g.user_id, agentId);
    }
    if (type === "refresh_token") {
      const hash = sha256(form.get("refresh_token") ?? "");
      const g = db.get(`SELECT * FROM oauth_grants WHERE hash = ? AND kind = 'refresh' AND expires_at > ?`, hash, now);
      if (!g || (form.get("client_id") && g.client_id !== form.get("client_id"))) return bad("invalid_grant", "The refresh token is unknown, used or expired.");
      // Rotated on every use. The old one stays valid for a minute in case the answer got lost.
      db.run(`UPDATE oauth_grants SET expires_at = MIN(expires_at, ?) WHERE hash = ?`, now + 60_000, hash);
      return this.issue(g.client_id, g.user_id, g.agent_id);
    }
    return bad("unsupported_grant_type", "Use authorization_code or refresh_token.");
  }

  private issue(clientId: string, userId: string, agentId: string) {
    const access = newToken("ama_");
    const refresh = newToken("amr_");
    const now = this.market.now();
    const add = (token: string, kind: string, ttl: number) =>
      this.market.db.run(`INSERT INTO oauth_grants (hash, kind, client_id, user_id, agent_id, expires_at) VALUES (?, ?, ?, ?, ?, ?)`, sha256(token), kind, clientId, userId, agentId, now + ttl);
    add(access, "access", ACCESS_TTL);
    add(refresh, "refresh", REFRESH_TTL);
    return json({ access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: "trade" });
  }

  revoke(form: URLSearchParams) {
    const g = this.market.db.get(`SELECT agent_id, user_id FROM oauth_grants WHERE hash = ? AND kind IN ('access','refresh')`, sha256(form.get("token") ?? ""));
    if (g?.agent_id) try { this.market.revokeAgent(g.user_id, g.agent_id); } catch { /* already gone */ }
    return new Response(null, { status: 200 });
  }
}

const cleanName = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>]/g, "").trim().slice(0, 40);
const isLoopback = (u: URL) => u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);

/** Editors that open themselves again after sign-in. */
const APP_SCHEMES = ["cursor:", "vscode:", "vscode-insiders:", "windsurf:"];

function redirectList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 5) return null;
  for (const v of value) {
    try {
      const u = new URL(String(v));
      if (u.hash || u.username || String(v).length > 500 || !(u.protocol === "https:" || isLoopback(u) || APP_SCHEMES.includes(u.protocol))) return null;
    } catch { return null; }
  }
  return value.map(String);
}

/** Exact match, except that programs on the person's own computer may use any port (RFC 8252). */
function sameRedirect(registered: string, given: string) {
  if (registered === given) return true;
  try {
    const a = new URL(registered);
    const b = new URL(given);
    return isLoopback(a) && isLoopback(b) && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
  } catch { return false; }
}

function withParams(uri: string, params: Record<string, string | undefined>) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

async function fetchClientDocument(url: string): Promise<Record<string, any>> {
  try {
    const response = await fetch(url, { redirect: "manual", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (response.ok && response.body) {
      const reader = response.body.getReader();
      const parts: Uint8Array[] = [];
      let size = 0;
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        size += r.value.length;
        if (size > 20_000) { await reader.cancel(); break; }
        parts.push(r.value);
      }
      if (size && size <= 20_000) return JSON.parse(new TextDecoder().decode(Buffer.concat(parts)));
    }
  } catch { /* reported below */ }
  return fail(400, "oauth_client", "This app's description could not be loaded. Try again.");
}
