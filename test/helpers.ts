import { DatabaseSync } from "node:sqlite";
import type { Db } from "../src/engine/db.ts";
import { MarketError } from "../src/engine/errors.ts";
import { Market, type Agent } from "../src/engine/market.ts";
import { migrate } from "../src/engine/schema.ts";

export function memoryDb(): Db {
  const raw = new DatabaseSync(":memory:");
  const cache = new Map<string, any>();
  const prepare = (sql: string) => cache.get(sql) ?? (cache.set(sql, raw.prepare(sql)), cache.get(sql));
  // node:sqlite binds ?1 style parameters by position as well
  const db: Db = {
    all: (q, ...p) => prepare(q).all(...p) as any,
    get: (q, ...p) => prepare(q).get(...p) as any,
    run: (q, ...p) => void prepare(q).run(...p),
    tx: (fn) => {
      raw.exec("BEGIN");
      try { const r = fn(); raw.exec("COMMIT"); return r; } catch (e) { raw.exec("ROLLBACK"); throw e; }
    },
  };
  migrate(db);
  return db;
}

export type Person = { id: string; agent: Agent; token: string };

export function world() {
  const clock = { now: Date.parse("2026-12-26T12:00:00Z") };
  const db = memoryDb();
  const told: string[] = [];
  const market = new Market(db, { now: () => clock.now, onChange: (u, k) => told.push(`${u}:${k.join(",")}`) });
  let n = 0;
  const person = (limits: Record<string, unknown> = {}): Person => {
    n++;
    const id = market.addUser({ email: `p${n}@example.com`, password_hash: null, name: `Person${n} Test` });
    market.setLimits(id, { maxDeal: 1000, maxMonth: 5000, ...limits });
    const a = market.connectAgent(id, `agent${n}`);
    return { id, agent: market.agentFromToken(a.token), token: a.token };
  };
  const item = (seller: Person, over: Record<string, unknown> = {}) =>
    market.createListing(seller.agent, { title: "Road bike", category: "bikes", condition: "good", price: 400, minPrice: 300, currency: "EUR", location: "Vienna", country: "AT", handover: "both", shipsTo: ["AT", "DE"], ...over });
  const wait = (hours: number) => { clock.now += hours * 3_600_000; market.tick(); };
  return { market, db, clock, person, item, wait, told };
}

export function code(fn: () => unknown): string {
  try { fn(); } catch (e) { if (e instanceof MarketError) return e.code; throw e; }
  return "ok";
}
