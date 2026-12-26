import { scryptSync } from "node:crypto";
import { expect, test } from "vitest";
import { importLegacy } from "../src/engine/legacy.ts";
import { Market, ownerActs } from "../src/engine/market.ts";
import { playPractice, startPractice } from "../src/engine/practice.ts";
import { code, memoryDb } from "./helpers.ts";

const secret = (s: string) => `aabb:${scryptSync(s, "aabb", 32).toString("hex")}`;
const at = "2026-12-18T15:00:00.000Z";

test("accounts, tokens, items and deals of the live version survive", () => {
  const token = "a".repeat(48);
  const photo = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const state = {
    users: [
      { id: "usr_s", email: "S@x.at", passwordHash: secret("demo-seller"), name: "Mara", locale: "en", verified: true, phone: "1", address: "a" },
      { id: "usr_b", email: "b@x.at", passwordHash: secret("demo-buyer"), name: "Jonas", locale: "de", verified: true, phone: "", address: "" },
    ],
    sessions: [{ token: "sess", userId: "usr_b" }, { token: "ghost", userId: "gone" }],
    agents: [
      { id: "agt_1", userId: "usr_s", name: "grok", tokenHash: secret(token), revoked: false, createdAt: at },
      { id: "agt_2", userId: "usr_b", name: "house-agent", builtIn: true, tokenHash: secret("x"), revoked: false, createdAt: at },
      { id: "agt_3", userId: "usr_b", name: "old", tokenHash: secret("y"), revoked: true, createdAt: at },
    ],
    limits: { usr_s: { maxSpend: 1000, minSalePrice: 280, countries: [], autoAccept: false }, usr_b: { maxSpend: 450, minSalePrice: 0, countries: ["AT"], autoAccept: true } },
    listings: [
      { id: "lst_1", sellerId: "usr_s", agentId: "agt_1", title: "Road bike", category: "bikes", condition: "good", price: 420, currency: "EUR", location: "Vienna", country: "AT", handover: "both", shipsTo: ["DE"], photos: ["/photos/pho_1"], description: "", minPrice: 300, status: "open", createdAt: at },
      { id: "lst_2", sellerId: "usr_s", agentId: "agt_1", title: "Lampe", category: "Home & Living", condition: "wie neu", price: 35, currency: "EUR", location: "Friend group", country: "AT", handover: "pickup", shipsTo: [], photos: [], description: "", minPrice: 28, status: "reserved", createdAt: at },
    ],
    requests: [{ id: "req_1", buyerId: "usr_b", agentId: "agt_2", q: "bike", maxPrice: 500, currency: "EUR", shipsTo: null, matches: ["lst_1"], createdAt: at }],
    threads: [
      { id: "off_1", listingId: "lst_1", buyerId: "usr_b", sellerId: "usr_s", status: "open", offers: [{ amount: 350, currency: "EUR", actor: "buyer-agent", agentName: "muse", at }] },
      { id: "off_2", listingId: "lst_2", buyerId: "usr_b", sellerId: "usr_s", status: "agreed", offers: [{ amount: 35, currency: "EUR", actor: "buyer-agent", agentName: "muse", at }] },
      { id: "off_3", listingId: "lst_2", buyerId: "usr_b", sellerId: "usr_s", status: "agreed", offers: [{ amount: 34, currency: "EUR", actor: "buyer-agent", agentName: "muse", at }] },
    ],
    approvals: [],
    deals: [
      { id: "deal_1", threadId: "off_2", listingId: "lst_2", buyerId: "usr_b", sellerId: "usr_s", amount: 35, currency: "EUR", handover: "pickup", status: "held", buyerApprovedContact: true, sellerApprovedContact: true, paidAt: at, handoverAt: null, createdAt: at },
      { id: "deal_2", threadId: "off_3", listingId: "lst_2", buyerId: "usr_b", sellerId: "usr_s", amount: 34, currency: "EUR", handover: "pickup", status: "awaiting_payment", paidAt: null, handoverAt: null, createdAt: at },
    ],
    photos: [{ id: "pho_1", userId: "usr_s", mime: "image/jpeg", createdAt: at }],
  };
  const db = memoryDb();
  const m = new Market(db);
  const report = db.tx(() => importLegacy(db, m, state, (id) => (id === "pho_1" ? photo : null)));
  expect(report).toEqual({ users: 2, agents: 2, listings: 2, threads: 3, deals: 1, photos: 1, dropped: ["deal_2"] });
  expect(m.login({ email: "s@x.at", password: "demo-seller" })).toBe("usr_s");
  expect(m.userFromSession("sess").id).toBe("usr_b");
  expect(code(() => m.agentFromToken(token))).toBe("agent_unknown");
  expect(m.agentFromToken(token, "grok").id).toBe("agt_1");
  expect(m.agentFromToken(token).id).toBe("agt_1"); // upgraded, no name needed any more
  const seller = m.overview("usr_s"), buyer = m.overview("usr_b");
  expect(seller.listings.map((l) => [l.title, l.status, l.category, l.condition])).toEqual([["Lampe", "reserved", "other", "like_new"], ["Road bike", "open", "bikes", "good"]]);
  expect(buyer.limits).toMatchObject({ maxDeal: 450, autoAccept: true, countries: ["AT"] });
  expect(buyer.deals).toMatchObject([{ status: "paid", amount: 35, contact: { phone: "1" } }]);
  expect(buyer.searches[0].listings).toHaveLength(1);
  expect([...m.photo("pho_1").bytes]).toEqual([...photo]);
  expect((m.accept(m.agentFromToken(token), "off_1", 350) as any).status).toBe("needs_owner_approval");
});

test.each(["en", "de"] as const)("practice mode plays to the end on its own (%s)", (locale) => {
  const db = memoryDb();
  let now = Date.now();
  const m = new Market(db, { now: () => now });
  const you = startPractice(db, m, locale);
  const first = m.overview(you);
  expect(first.approvals).toHaveLength(1);
  expect(first.approvals[0]).toMatchObject({ kind: "accept", amount: 368, role: "buyer" });
  expect(first.deals.map((d) => d.status).sort()).toEqual(["awaiting_payment", "completed"]);
  expect(first.threads.filter((t) => t.status === "open")).toHaveLength(3);
  m.decide(you, first.approvals[0].id, true);
  for (const d of m.overview(you).deals.filter((x) => x.status === "awaiting_payment")) m.pay(you, d.id, { amount: d.amount, currency: "EUR" });
  for (let i = 0; i < 80; i++) { now += 2000; playPractice(db, m); m.tick(); }
  const later = m.overview(you);
  expect(later.threads.filter((t) => t.status === "open")).toHaveLength(0);
  expect(later.deals).toHaveLength(5);
  expect(later.deals.find((d) => d.role === "seller")).toMatchObject({ status: "paid", youSharedContact: false });
  // real people never see practice items
  const real = m.addUser({ email: "r@x.at", password_hash: null, name: "Real" });
  expect(m.searchListings(real, {}).listings).toHaveLength(0);
  expect(code(() => m.listing(first.listings[0].id, real))).toBe("listing_not_found");
  expect(m.recentListings()).toHaveLength(0);
  now += 25 * 3_600_000;
  m.tick();
  m.housekeeping();
  for (const table of ["listings", "threads", "deals", "moves", "events", "ledger", "agents", "searches"]) expect([table, db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n]).toEqual([table, 0]);
  expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM users`)!.n).toBe(1);
});

test("import keeps the paid deal when an item was sold twice, and the seller can finish it with a code", () => {
  const user = (id: string) => ({ id, email: `${id}@x.at`, passwordHash: secret("x"), name: id, locale: "de" });
  const offer = (id: string, buyerId: string) => ({ id, listingId: "lst_1", buyerId, sellerId: "s", status: "agreed", offers: [{ amount: 50, actor: "buyer-agent", agentName: "a", at }] });
  const deal = (id: string, threadId: string, buyerId: string, status: string) => ({ id, threadId, listingId: "lst_1", buyerId, sellerId: "s", amount: 50, currency: "€", handover: "pickup", status, paidAt: status === "held" ? at : null, createdAt: at });
  const db = memoryDb();
  const m = new Market(db);
  const report = importLegacy(db, m, {
    users: [user("s"), user("b"), user("c")],
    listings: [{ id: "lst_1", sellerId: "s", title: "Lampe", category: "x", condition: "x", price: 60, minPrice: 40, currency: "€", location: "Wien", country: "AT", handover: "pickup", status: "reserved", createdAt: at }],
    threads: [offer("t1", "b"), offer("t2", "c")], deals: [deal("d1", "t1", "b", "awaiting_payment"), deal("d2", "t2", "c", "held")],
  }, () => null);
  expect(report.dropped).toEqual(["d1"]);
  const d = m.deal("c", "d2");
  expect(d).toMatchObject({ status: "paid", currency: "EUR" });
  m.confirmPickup("s", "d2", d.pickupCode);
  expect(m.deal("s", "d2").status).toBe("completed");
});

test("practice ends by itself even when the visitor breaks the script", () => {
  const db = memoryDb();
  let now = Date.now();
  const m = new Market(db, { now: () => now });
  const you = startPractice(db, m, "de");
  const radio = m.overview(you).listings.find((l) => l.title.startsWith("Kofferradio"))!;
  m.updateListing(ownerActs(you), radio.id, { price: 116, minPrice: 115 });
  let rounds = 0;
  for (let i = 0; i < 2000; i++) { now += 1000; const next = playPractice(db, m); if (next !== null) rounds++; }
  expect(rounds).toBeLessThan(200);
  expect(playPractice(db, m)).toBeNull();
});
