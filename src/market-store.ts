import { DurableObject } from "cloudflare:workers";
import { durableDb, type Db } from "./engine/db.ts";
import { MarketError } from "./engine/errors.ts";
import { importLegacy } from "./engine/legacy.ts";
import { Market } from "./engine/market.ts";
import { playPractice } from "./engine/practice.ts";
import { migrate } from "./engine/schema.ts";
import { handleMcp } from "./http/mcp.ts";
import { OAuth } from "./http/oauth.ts";
import { handleOwner } from "./http/owner.ts";
import { Push } from "./http/push.ts";
import { handleRest } from "./http/rest.ts";
import { bearer, clientIp, cookie, errorResponse, json, limitHits, RateLimit, readJson } from "./http/util.ts";

/** Moments worth a phone notification. Everything else waits in the app. */
const URGENT = new Set(["approval_needed", "deal_agreed", "deal_paid", "deal_sent", "deal_problem", "split_proposed", "deal_refunded", "deal_cancelled"]);

/**
 * The whole marketplace lives in one Durable Object. It handles one request at a time,
 * so two agents can never buy the same item and a price cannot change halfway through a deal.
 */
export class MarketStore extends DurableObject<Env> {
  private db: Db;
  private market: Market;
  private oauth: OAuth;
  private push: Push;
  private limits = new RateLimit();
  private broken = false;
  private origin = "https://agent-marketplace.davenport-agent-marketplace.workers.dev";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.db = durableDb(ctx.storage);
    migrate(this.db);
    this.market = new Market(this.db, { onChange: (userId, kinds) => this.changed(userId, kinds) });
    try { this.importOnce(); } catch (error) {
      // Nothing was changed. The old data is still there, so refuse work instead of starting empty.
      console.error("import failed", error);
      this.broken = true;
    }
    this.oauth = new OAuth(this.market);
    this.push = new Push(this.db);
  }

  private importOnce() {
    if (this.db.get(`SELECT 1 FROM meta WHERE key = 'imported'`)) return;
    const { kv } = this.ctx.storage;
    const raw = kv.get<string>("state");
    this.db.tx(() => {
      const report = raw
        ? importLegacy(this.db, this.market, JSON.parse(raw), (id) => {
            const bytes = kv.get<ArrayBuffer | Uint8Array>(`photo:${id}`);
            return bytes ? new Uint8Array(bytes as ArrayBuffer) : null;
          })
        : {};
      this.db.run(`INSERT INTO meta (key, value) VALUES ('imported', ?)`, JSON.stringify(report));
      this.db.run(`INSERT INTO meta (key, value) VALUES ('imported_at', ?)`, String(Date.now()));
      console.log("import finished", report);
    });
  }

  private changed(userId: string, kinds: string[]) {
    for (const socket of this.ctx.getWebSockets(userId)) {
      try { socket.send(JSON.stringify({ kinds })); } catch { /* it is closing */ }
    }
    if (kinds.some((k) => URGENT.has(k))) this.ctx.waitUntil(this.push.wake(userId, this.origin).catch((e) => console.error("push", e)));
  }

  /** Lets time pass and plans the next wake-up. Runs after the answer is decided, so it must never spoil it. */
  private async settle() {
    if (this.broken) return;
    try { await this.passTime(); } catch (error) { console.error("settle", error); }
  }

  private async passTime() {
    const now = Date.now();
    const due = this.market.nextDue();
    if (due !== null && due <= now) this.market.tick();
    const practice = playPractice(this.db, this.market);
    const housekeeping = Number(this.db.get(`SELECT value FROM meta WHERE key = 'housekeeping'`)?.value ?? 0);
    if (now - housekeeping > 3_600_000) {
      this.market.housekeeping();
      this.dropLegacy(now);
      this.db.run(`INSERT OR REPLACE INTO meta (key, value) VALUES ('housekeeping', ?)`, String(now));
    }
    // Planning costs a write, so only do it when something is due earlier than already planned.
    const at = Math.max(Math.min(practice ?? Infinity, this.market.nextDue() ?? Infinity, now + 6 * 3_600_000), now + 1000);
    const planned = await this.ctx.storage.getAlarm();
    if (planned === null || planned <= now || at < planned - 500) await this.ctx.storage.setAlarm(at);
  }

  /** The first version's data stays for 30 days in case of a rollback. Then it has to go, it holds personal data. */
  private dropLegacy(now: number) {
    const { kv } = this.ctx.storage;
    if (kv.get("state") === undefined) return;
    const since = Number(this.db.get(`SELECT value FROM meta WHERE key = 'imported_at'`)?.value ?? now);
    if (now - since < 30 * 86_400_000) return;
    for (const [key] of kv.list({ prefix: "photo:" })) kv.delete(key);
    kv.delete("state");
  }

  async alarm() {
    await this.settle();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    if (this.broken) return json({ error: "The marketplace is being repaired. Your data is safe.", code: "repair" }, 503, { "Retry-After": "3600" });
    try {
      if (path.startsWith("/api/") || path.startsWith("/v1/") || path === "/mcp") this.catchUp();
      const response = await this.route(request, url, path);
      if (request.method !== "GET" || path === "/api/me") await this.settle();
      return response;
    } catch (error) {
      const retry = error instanceof MarketError && error.extra.retryAfter ? { "Retry-After": String(error.extra.retryAfter) } : undefined;
      return errorResponse(error, retry);
    }
  }

  /** Deadlines count even if the alarm is late. */
  private catchUp() {
    const due = this.market.nextDue();
    if (due !== null && due <= Date.now()) this.market.tick();
  }

  private async route(request: Request, url: URL, path: string): Promise<Response> {
    if (path === "/health") return json({ ok: true });
    if (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp") return json(this.oauth.resourceMetadata(url.origin), 200, CORS);
    if (path === "/.well-known/oauth-authorization-server" || path === "/.well-known/oauth-authorization-server/mcp") return json(this.oauth.authorizationMetadata(url.origin), 200, CORS);
    if (path.startsWith("/oauth/") && request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (path.startsWith("/oauth/") && request.method === "POST") {
      this.limits.check(`oauth:${request.headers.get("cf-connecting-ip")}`, 120, 60_000);
      if (path === "/oauth/register") limitHits(this.db, `oauth:${clientIp(request)}`, 20, 3_600_000);
      if (path === "/oauth/register") return withCors(this.oauth.register(await readJson(request)));
      const form = new URLSearchParams(await request.text());
      if (path === "/oauth/token") return withCors(this.oauth.token(form));
      if (path === "/oauth/revoke") return withCors(this.oauth.revoke(form));
    }
    const photo = path.match(/^\/photos\/(\w+)$/);
    if (request.method === "GET" && photo) {
      const p = this.market.photo(photo[1], () => { try { return this.market.userFromSession(cookie(request, "session")).id; } catch { return ""; } });
      return new Response(p.bytes, { headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
    }
    if (path === "/mcp") return handleMcp(request, this.market, url.origin, () => this.agent(request));
    if (path.startsWith("/v1/")) return await handleRest(request, url, this.market, this.agent(request));
    if (path === "/api/live") return this.live(request);
    if (path === "/api/push-key") return json({ key: await this.push.publicKey() });
    if (path.startsWith("/api/")) return await handleOwner(request, url, this.market, this.oauth, this.limits);
    return json({ error: "Not found.", code: "no_such_path" }, 404);
  }

  private agent(request: Request) {
    const token = bearer(request);
    // Checking a token of the first version is slow on purpose, so guesses have to be rare.
    if (/^[0-9a-f]{48}$/.test(token)) this.limits.check(`oldtoken:${clientIp(request)}`, 60, 60_000);
    try {
      const agent = this.market.agentFromToken(token, request.headers.get("x-agent-name") ?? "");
      this.limits.check(`agent:${agent.id}`, 120, 60_000);
      return agent;
    } catch (error) {
      if (error instanceof MarketError && error.status === 401 && token) this.limits.check(`badtoken:${request.headers.get("cf-connecting-ip")}`, 60, 60_000);
      throw error;
    }
  }

  /** Tells open control apps that something changed. They reload the data themselves. */
  private live(request: Request) {
    if (request.headers.get("upgrade") !== "websocket") return json({ error: "Expected a WebSocket.", code: "websocket" }, 426);
    if (request.headers.get("origin") !== new URL(request.url).origin) return json({ error: "Request from another website.", code: "wrong_origin" }, 403);
    const user = this.market.userFromSession(cookie(request, "session"));
    if (this.ctx.getWebSockets(user.id).length >= 10) this.ctx.getWebSockets(user.id)[0].close(1000, "Too many windows");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [user.id]);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage() {}
  webSocketClose(socket: WebSocket, code: number) {
    try { socket.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
  }
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
function withCors(response: Response) {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
  return out;
}
