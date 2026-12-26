import { sha256 } from "../engine/crypto.ts";
import type { Db } from "../engine/db.ts";
import { MarketError } from "../engine/errors.ts";

export const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });

export function errorResponse(error: unknown, headers: HeadersInit = {}) {
  if (error instanceof MarketError) return json({ error: error.message, code: error.code, ...error.extra }, error.status, headers);
  console.error("unexpected", error);
  return json({ error: "Something went wrong on our side. Try again.", code: "server_error" }, 500, headers);
}

export async function readJson(request: Request): Promise<Record<string, any>> {
  const body = await request.text();
  if (!body) return {};
  try {
    const value = JSON.parse(body);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch { /* falls through */ }
  throw new MarketError(400, "bad_json", "The request body must be a JSON object.");
}

export function cookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(/;\s*/)) {
    const at = part.indexOf("=");
    if (part.slice(0, at) === name) return part.slice(at + 1);
  }
  return "";
}

export function sessionCookie(token: string, url: URL, maxAge: number) {
  return `session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${url.protocol === "https:" ? "; Secure" : ""}`;
}

export const bearer = (request: Request) => {
  const h = request.headers.get("authorization") ?? "";
  return /^bearer /i.test(h) ? h.slice(7).trim() : "";
};

/** For the few limits that protect accounts and storage. Kept in the database, so a restart does not reset them. */
export function limitHits(db: Db, key: string, max: number, windowMs: number) {
  const now = Date.now();
  const id = sha256(key);
  const hit = db.get<{ start: number; n: number }>(`SELECT start, n FROM hits WHERE key = ?`, id);
  if (!hit || now - hit.start >= windowMs) return db.run(`INSERT INTO hits (key, start, n) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET start = excluded.start, n = 1`, id, now);
  if (hit.n >= max) {
    const retryAfter = Math.ceil((hit.start + windowMs - now) / 1000);
    throw new MarketError(429, "slow_down", "Too many attempts. Try again later.", { retryAfter });
  }
  db.run(`UPDATE hits SET n = n + 1 WHERE key = ?`, id);
}

/** Fixed window counter for ordinary traffic, kept in memory. A restart only forgives. */
export class RateLimit {
  private hits = new Map<string, { start: number; n: number }>();
  check(key: string, max: number, windowMs: number) {
    const now = Date.now();
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (now - v.start > 3_600_000) this.hits.delete(k);
    const hit = this.hits.get(key);
    if (!hit || now - hit.start >= windowMs) { this.hits.set(key, { start: now, n: 1 }); return; }
    if (++hit.n > max) {
      const retryAfter = Math.ceil((hit.start + windowMs - now) / 1000);
      throw new MarketError(429, "slow_down", `Too many requests. Try again in ${retryAfter} seconds.`, { retryAfter });
    }
  }
}

export const clientIp = (request: Request) => request.headers.get("cf-connecting-ip") ?? "local";
