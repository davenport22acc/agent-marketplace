import { CURRENCIES, RULES, normalCategory, normalCondition } from "./catalog.ts";
import { pickupCode, sha256 } from "./crypto.ts";
import type { Db } from "./db.ts";
import type { Market } from "./market.ts";

type Row = Record<string, any>;
const ms = (value: unknown, fallback: number) => {
  const t = Date.parse(String(value ?? ""));
  return Number.isFinite(t) ? t : fallback;
};
const currency = (value: unknown) => {
  const v = String(value ?? "EUR").trim().toUpperCase();
  return (CURRENCIES as readonly string[]).includes(v) ? v : ({ "£": "GBP", $: "USD", CHF: "CHF" }[v] ?? "EUR");
};
const cents = (value: unknown) => Math.round(Number(value) * 100) || 0;

/**
 * The first version kept everything in one JSON value. This copies it into tables, once.
 * The JSON itself is left untouched, so nothing is lost if this version has to be rolled back.
 */
export function importLegacy(db: Db, market: Market, state: Row, readPhoto: (id: string) => Uint8Array | null) {
  const now = market.now();
  const names = new Map<string, string>((state.agents ?? []).map((a: Row) => [a.id, a.name]));
  const report = { users: 0, agents: 0, listings: 0, threads: 0, deals: 0, photos: 0 };

  for (const u of state.users ?? []) {
    db.run(`INSERT INTO users (id, email, password_hash, name, locale, phone, address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      u.id, String(u.email).toLowerCase(), u.passwordHash ?? null, u.name, u.locale === "de" ? "de" : "en", u.phone ?? "", u.address ?? "", now);
    const l = state.limits?.[u.id] ?? {};
    const maxDeal = Math.max(cents(l.maxSpend ?? 200), 100);
    db.run(`INSERT INTO limits (user_id, max_deal, max_month, countries, auto_accept) VALUES (?, ?, ?, ?, ?)`,
      u.id, maxDeal, Math.max(maxDeal * 2, 50_000), JSON.stringify((l.countries ?? []).filter((c: unknown) => /^[A-Z]{2}$/.test(String(c)))), l.autoAccept ? 1 : 0);
    report.users++;
  }
  const known = new Set((state.users ?? []).map((u: Row) => u.id));

  for (const s of state.sessions ?? []) {
    if (known.has(s.userId)) db.run(`INSERT OR IGNORE INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`, sha256(s.token), s.userId, now, now + RULES.sessionTtl);
  }
  for (const a of state.agents ?? []) {
    if (a.builtIn || !known.has(a.userId)) continue;
    db.run(`INSERT INTO agents (id, user_id, name, kind, legacy_hash, revoked_at, created_at) VALUES (?, ?, ?, 'token', ?, ?, ?)`,
      a.id, a.userId, a.name, a.revoked ? null : a.tokenHash, a.revoked ? now : null, ms(a.createdAt, now));
    report.agents++;
  }

  const live = new Map<string, Row>();
  const weight = (d: Row) => (d.status === "completed" ? 2 : d.status === "held" ? 1 : 0);
  const dropped: string[] = [];
  // The old version could sell one item twice. A finished or paid deal wins over an unpaid one, then the older one.
  for (const d of state.deals ?? []) {
    const other = live.get(d.listingId);
    if (!other || weight(d) > weight(other)) live.set(d.listingId, d);
  }
  const deals = (state.deals ?? []).filter((d: Row) => live.get(d.listingId) === d || (dropped.push(d.id), false));
  const listings = new Set<string>();
  for (const l of state.listings ?? []) {
    if (!known.has(l.sellerId) || !(cents(l.price) > 0)) continue;
    const created = ms(l.createdAt, now);
    const deal = live.get(l.id);
    const status = deal ? (deal.status === "completed" ? "sold" : "reserved") : l.status === "open" ? "open" : l.status === "sold" ? "sold" : "withdrawn";
    db.run(
      `INSERT INTO listings (id, seller_id, agent_name, title, category, condition, price, floor, currency, location, country, handover, ships_to, description, status, created_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      l.id, l.sellerId, names.get(l.agentId) ?? "agent", String(l.title).slice(0, 120), normalCategory(String(l.category)), normalCondition(String(l.condition)), cents(l.price),
      Math.min(cents(l.minPrice) || cents(l.price), cents(l.price)), currency(l.currency), l.location ?? "", /^[A-Z]{2}$/.test(l.country) ? l.country : "AT",
      l.handover ?? "pickup", JSON.stringify(l.shipsTo ?? []), String(l.description ?? "").slice(0, 4000), status, created, created, now + RULES.listingTtl);
    const row = db.get<{ n: number }>(`SELECT n FROM listings WHERE id = ?`, l.id)!;
    if (status === "open") db.run(`INSERT INTO listings_fts (rowid, title, description, category) VALUES (?, ?, ?, ?)`, row.n, String(l.title), String(l.description ?? ""), normalCategory(String(l.category)));
    listings.add(l.id);
    report.listings++;
    (l.photos ?? []).forEach((url: string, pos: number) => {
      const id = String(url).match(/^\/photos\/(\w+)$/)?.[1];
      const meta = id && (state.photos ?? []).find((p: Row) => p.id === id);
      const bytes = meta && readPhoto(id!);
      if (!bytes || db.get(`SELECT 1 FROM photos WHERE id = ?`, id!)) return;
      market.storePhoto(id!, l.sellerId, l.id, pos, meta.mime, bytes);
      report.photos++;
    });
  }

  for (const r of state.requests ?? []) {
    if (!known.has(r.buyerId)) continue;
    db.run(`INSERT INTO searches (id, user_id, agent_name, q, max_price, currency, ships_to, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id, r.buyerId, names.get(r.agentId) ?? "agent", r.q, r.maxPrice == null ? null : cents(r.maxPrice), r.currency ?? null, r.shipsTo ?? null, ms(r.createdAt, now));
    for (const listingId of r.matches ?? []) if (listings.has(listingId)) db.run(`INSERT OR IGNORE INTO search_matches (search_id, listing_id, at) VALUES (?, ?, ?)`, r.id, listingId, now);
  }

  const openPairs = new Set<string>();
  for (const t of state.threads ?? []) {
    if (!listings.has(t.listingId) || !known.has(t.buyerId) || !t.offers?.length) continue;
    const last = t.offers.at(-1);
    const deal = live.get(t.listingId);
    const pair = `${t.listingId} ${t.buyerId}`;
    const lastSide = String(last.actor).startsWith("buyer") ? "buyer" : "seller";
    let status = deal?.threadId === t.id ? "agreed" : t.status === "open" && deal?.status !== "completed" ? "open" : "closed";
    if (status === "open" && openPairs.has(pair)) status = "closed";
    if (status === "open") openPairs.add(pair);
    const started = ms(t.offers[0].at, now);
    db.run(`INSERT INTO threads (id, listing_id, buyer_id, seller_id, status, amount, turn, version, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      t.id, t.listingId, t.buyerId, t.sellerId, status, cents(last.amount), status === "open" ? (lastSide === "buyer" ? "seller" : "buyer") : null, t.offers.length,
      now + RULES.offerTtl, started, ms(last.at, started));
    t.offers.forEach((o: Row, i: number) => {
      db.run(`INSERT INTO moves (thread_id, side, kind, amount, agent_name, at) VALUES (?, ?, ?, ?, ?, ?)`,
        t.id, String(o.actor).startsWith("buyer") ? "buyer" : "seller", i ? "counter" : "offer", cents(o.amount), o.agentName ?? "", ms(o.at, started));
    });
    report.threads++;
  }

  for (const d of deals) {
    if (!listings.has(d.listingId) || !db.get(`SELECT 1 FROM threads WHERE id = ?`, d.threadId)) continue;
    const status = d.status === "held" ? "paid" : d.status === "completed" ? "completed" : "awaiting_payment";
    const paid = d.paidAt ? ms(d.paidAt, now) : null;
    db.run(
      `INSERT INTO deals (id, thread_id, listing_id, buyer_id, seller_id, amount, currency, handover, status, due_at, paid_at, pickup_code, buyer_contact, seller_contact, closed_reason, closed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      d.id, d.threadId, d.listingId, d.buyerId, d.sellerId, cents(d.amount), currency(d.currency), d.handover ?? "pickup", status,
      status === "awaiting_payment" ? now + RULES.payWithin : status === "paid" ? now + 2 * RULES.sendWithin : null, paid,
      status === "paid" && d.handover !== "shipping" ? pickupCode() : null,
      d.buyerApprovedContact ? 1 : 0, d.sellerApprovedContact ? 1 : 0, status === "completed" ? "received" : null, d.handoverAt ? ms(d.handoverAt, now) : null, ms(d.createdAt, now));
    if (paid) db.run(`INSERT INTO ledger (deal_id, kind, amount, currency, at) VALUES (?, 'hold', ?, ?, ?)`, d.id, cents(d.amount), currency(d.currency), paid);
    if (status === "completed") db.run(`INSERT INTO ledger (deal_id, kind, amount, currency, at) VALUES (?, 'release', ?, ?, ?)`, d.id, cents(d.amount), currency(d.currency), now);
    if (status === "completed") db.run(`UPDATE users SET deals_done = deals_done + 1 WHERE id IN (?, ?)`, d.buyerId, d.sellerId);
    report.deals++;
  }
  // A reserved item whose deal could not be carried over is taken off sale; its owner can relist it.
  db.run(`UPDATE listings SET status = 'withdrawn' WHERE status = 'reserved' AND id NOT IN (SELECT listing_id FROM deals)`);
  return { ...report, dropped };
}
