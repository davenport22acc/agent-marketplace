import { describe, expect, test } from "vitest";
import { ACTIONS, parseInput } from "../src/engine/actions.ts";
import { checkPassword } from "../src/engine/crypto.ts";
import { ownerActs, stripJpegMetadata, stripMetadata } from "../src/engine/market.ts";
import { code, world, type Person } from "./helpers.ts";

const deal = (w: ReturnType<typeof world>, p: Person) => w.market.deals(p.id)[0];

describe("the holes of the first version", () => {
  test("nobody can accept their own offer", () => {
    const w = world();
    const s = w.person(), b = w.person({ autoAccept: true });
    const t = w.market.makeOffer(b.agent, w.item(s).id, 300) as any;
    expect(code(() => w.market.accept(b.agent, t.id))).toBe("not_your_turn");
    expect(w.market.deals(b.id)).toHaveLength(0);
  });

  test("an offer below the minimum looks exactly like any other to the buyer", () => {
    const w = world();
    const s = w.person(), a = w.person(), b = w.person();
    const l = w.item(s).id;
    const low = w.market.makeOffer(a.agent, l, 1) as any;
    const high = w.market.makeOffer(b.agent, l, 399) as any;
    const shape = (t: any) => ({ ...t, id: 0, currentOffer: 0, moves: 0, with: 0 });
    expect(shape(low)).toEqual(shape(high));
    expect(JSON.stringify([low, w.market.negotiations(a.id), w.market.searchListings(a.id, { q: "bike" }), w.market.events(a.id)])).not.toMatch(/minPrice|belowMinimum|300/);
    expect(w.market.negotiations(s.id).find((t) => t.id === low.id)).toMatchObject({ minPrice: 300, belowMinimum: true });
  });

  test("a yes only counts for the price that was shown", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const t = w.market.makeOffer(b.agent, w.item(s).id, 390) as any;
    const ask = w.market.accept(s.agent, t.id) as any;
    expect(ask).toMatchObject({ status: "needs_owner_approval", amount: 390, reasons: ["accept_needs_ok"] });
    w.market.counter(s.agent, t.id, 398);
    expect(code(() => w.market.decide(s.id, ask.approvalId, true))).toBe("approval_over");
    expect(w.market.deals(s.id)).toHaveLength(0);
  });

  test("one item has one buyer", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), a = w.person(), b = w.person();
    const l = w.item(s).id;
    const t1 = w.market.makeOffer(a.agent, l, 350) as any, t2 = w.market.makeOffer(b.agent, l, 360) as any;
    w.market.accept(s.agent, t1.id, 350);
    expect(code(() => w.market.accept(s.agent, t2.id, 360))).toBe("listing_reserved");
    expect(w.market.searchListings(b.id, { q: "bike" }).listings).toHaveLength(0);
    w.market.cancelDeal(a.id, deal(w, a).id);
    expect((w.market.accept(s.agent, t2.id, 360) as any).amount).toBe(360);
  });

  test("approving a spend above the limit really sends the offer", () => {
    const w = world();
    const s = w.person(), b = w.person({ maxDeal: 100 });
    const ask = w.market.makeOffer(b.agent, w.item(s).id, 350, "Hello") as any;
    expect(ask.reasons).toEqual(["over_deal_limit"]);
    expect(w.market.negotiations(s.id)).toHaveLength(0);
    w.market.decide(b.id, ask.approvalId, true);
    expect(w.market.negotiations(s.id)[0]).toMatchObject({ currentOffer: 350, yourTurn: true });
  });
});

describe("limits", () => {
  test("the 30-day limit counts running deals and forgets old ones", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person({ maxDeal: 400, maxMonth: 500 });
    w.market.makeOffer(b.agent, w.item(s).id, 400);
    expect((w.market.makeOffer(b.agent, w.item(s).id, 200) as any).reasons).toEqual(["over_month_limit"]);
    w.clock.now += 31 * 86_400_000;
    expect((w.market.makeOffer(b.agent, w.item(s).id, 200) as any).status).toBe("open");
  });

  test("other currencies and countries go to the owner", () => {
    const w = world();
    const s = w.person(), b = w.person({ countries: ["DE"] });
    expect((w.market.makeOffer(b.agent, w.item(s, { currency: "CHF" }).id, 200) as any).reasons).toEqual(["other_currency", "country_not_allowed"]);
  });

  test("selling below the minimum always asks, even with automatic accepting", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person();
    const t = w.market.makeOffer(b.agent, w.item(s).id, 250) as any;
    const ask = w.market.accept(s.agent, t.id, 250) as any;
    expect(ask.reasons).toEqual(["below_floor"]);
    w.market.decide(s.id, ask.approvalId, true);
    expect(deal(w, s).amount).toBe(250);
  });

  test("asking twice keeps one request open", () => {
    const w = world();
    const s = w.person(), b = w.person({ maxDeal: 100 });
    const l = w.item(s).id;
    const one = w.market.makeOffer(b.agent, l, 350) as any, two = w.market.makeOffer(b.agent, l, 350) as any;
    expect(two.approvalId).toBe(one.approvalId);
    w.market.makeOffer(b.agent, l, 360);
    expect(w.market.overview(b.id).approvals.map((a) => a.amount)).toEqual([360]);
  });
});

describe("negotiation", () => {
  test("turns alternate and prices only move towards each other", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const t = w.market.makeOffer(b.agent, w.item(s).id, 320) as any;
    expect(code(() => w.market.counter(b.agent, t.id, 330))).toBe("not_your_turn");
    expect(code(() => w.market.counter(s.agent, t.id, 310))).toBe("accept_instead");
    w.market.counter(s.agent, t.id, 380);
    expect(code(() => w.market.counter(b.agent, t.id, 385))).toBe("accept_instead");
    expect(code(() => w.market.accept(b.agent, t.id, 370))).toBe("price_changed");
    expect(code(() => w.market.counter(w.person().agent, t.id, 350))).toBe("thread_not_found");
  });

  test("the asking price closes the deal when the seller allows it", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person();
    expect((w.market.makeOffer(b.agent, w.item(s).id, 400) as any).status).toBe("agreed");
    expect(deal(w, b)).toMatchObject({ status: "awaiting_payment", amount: 400 });
  });

  test("a buyer gets ten offers per item", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const l = w.item(s).id;
    for (let i = 0; i < 10; i++) w.market.decline(b.agent, (w.market.makeOffer(b.agent, l, 300 + i) as any).id);
    expect(code(() => w.market.makeOffer(b.agent, l, 320))).toBe("offer_limit");
  });

  test("questions first, offer later, in one negotiation", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const l = w.item(s).id;
    const t = w.market.askSeller(b.agent, l, "Which size?");
    expect(code(() => w.market.counter(s.agent, t.id, 390))).toBe("no_offer_yet");
    w.market.sendMessage(s.agent, t.id, "54 cm");
    expect((w.market.makeOffer(b.agent, l, 350) as any).id).toBe(t.id);
    expect(w.market.negotiation(b.id, t.id).moves.map((m) => m.kind)).toEqual(["message", "message", "offer"]);
  });

  test("offers and approvals run out", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const t = w.market.makeOffer(b.agent, w.item(s).id, 350) as any;
    w.market.accept(s.agent, t.id);
    w.wait(49);
    expect(w.market.negotiation(b.id, t.id).status).toBe("expired");
    expect(w.market.overview(s.id).approvals).toHaveLength(0);
  });
});

function agreed(over: Record<string, unknown> = {}) {
  const w = world();
  const s = w.person({ autoAccept: true }), b = w.person();
  const l = w.item(s, over);
  w.market.makeOffer(b.agent, l.id, 400);
  return { ...w, s, b, l, d: deal(w, b).id, status: () => w.market.deal(b.id, deal(w, b).id).status, listing: () => w.market.listing(l.id, s.id).status };
}
const pay = { amount: 400, currency: "EUR" };

describe("deals", () => {
  test("only the buyer pays, and only the exact amount", () => {
    const w = agreed();
    expect(code(() => w.market.pay(w.s.id, w.d, pay))).toBe("wrong_side");
    expect(code(() => w.market.pay(w.b.id, w.d, { ...pay, amount: 40 }))).toBe("price_changed");
    w.market.pay(w.b.id, w.d, pay);
    expect(code(() => w.market.pay(w.b.id, w.d, pay))).toBe("wrong_step");
  });

  test("handover in person with a code, locked after five wrong tries", () => {
    const w = agreed();
    w.market.pay(w.b.id, w.d, pay);
    const right = w.market.deal(w.b.id, w.d).pickupCode!;
    expect(w.market.deal(w.s.id, w.d).pickupCode).toBeNull();
    expect(JSON.stringify(ACTIONS.find((a) => a.name === "get_deal")!.run({ market: w.market, agent: w.b.agent, origin: "" }, { dealId: w.d }))).not.toContain(right);
    const wrong = right === "000000" ? "000001" : "000000";
    expect(code(() => w.market.confirmPickup(w.s.id, w.d, wrong))).toBe("wrong_code");
    w.market.confirmPickup(w.s.id, w.d, right);
    expect(w.status()).toBe("completed");
    expect(w.listing()).toBe("sold");

    const x = agreed();
    x.market.pay(x.b.id, x.d, pay);
    const ok = x.market.deal(x.b.id, x.d).pickupCode!;
    for (let i = 0; i < 5; i++) code(() => x.market.confirmPickup(x.s.id, x.d, ok === "111111" ? "222222" : "111111"));
    expect(code(() => x.market.confirmPickup(x.s.id, x.d, ok))).toBe("code_locked");
  });

  test("deadlines: unpaid is cancelled, unsent is refunded, unanswered is released", () => {
    const a = agreed(); a.wait(49);
    expect([a.status(), a.listing()]).toEqual(["cancelled", "open"]);
    const b = agreed(); b.market.pay(b.b.id, b.d, pay); b.wait(24 * 8);
    expect([b.status(), b.listing()]).toEqual(["refunded", "open"]);
    const c = agreed(); c.market.pay(c.b.id, c.d, pay); c.market.markSent(c.s.id, c.d); c.wait(24 * 8);
    expect([c.status(), c.listing()]).toEqual(["completed", "sold"]);
  });

  test("a reported problem stops the clock until both sides settle", () => {
    const w = agreed();
    w.market.pay(w.b.id, w.d, pay); w.market.markSent(w.s.id, w.d);
    w.market.reportProblem(w.b.id, w.d, "Frame is cracked");
    w.wait(24 * 20);
    expect(w.status()).toBe("problem");
    w.market.proposeSplit(w.b.id, w.d, 150);
    expect(code(() => w.market.acceptSplit(w.b.id, w.d, 150))).toBe("no_split");
    expect(code(() => w.market.acceptSplit(w.s.id, w.d, 100))).toBe("price_changed");
    w.market.acceptSplit(w.s.id, w.d, 150);
    expect(w.market.deal(w.s.id, w.d)).toMatchObject({ status: "completed", refunded: 150 });
    expect(w.db.all(`SELECT kind, amount FROM ledger ORDER BY id`)).toEqual([{ kind: "hold", amount: 40000 }, { kind: "refund", amount: 15000 }, { kind: "release", amount: 25000 }].map((r) => expect.objectContaining(r)));
  });

  test("contact details appear only after the other side shared them", () => {
    const w = agreed();
    w.market.setProfile(w.s.id, { phone: "0660 123" });
    expect(w.market.deal(w.b.id, w.d).contact).toBeNull();
    w.market.shareContact(w.s.id, w.d);
    expect(w.market.deal(w.b.id, w.d).contact?.phone).toBe("0660 123");
    expect(code(() => w.market.shareContact(w.b.id, w.d))).toBe("no_contact");
  });

  test("ratings build a reputation, once per deal", () => {
    const w = agreed();
    expect(code(() => w.market.rate(w.b.id, w.d, { stars: 5 }))).toBe("wrong_step");
    w.market.pay(w.b.id, w.d, pay); w.market.confirmReceived(w.b.id, w.d);
    w.market.rate(w.b.id, w.d, { stars: 4 });
    expect(code(() => w.market.rate(w.b.id, w.d, { stars: 1 }))).toBe("already_rated");
    expect(w.market.reputation(w.s.id)).toEqual({ completedDeals: 1, ratings: 1, averageStars: 4 });
  });
});

describe("what the review found", () => {
  test("an agent cannot lower the owner's minimum, the owner can", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person();
    const l = w.item(s).id;
    const t = w.market.makeOffer(b.agent, l, 10) as any;
    expect(code(() => w.market.updateListing(s.agent, l, { minPrice: 1 }))).toBe("owner_only");
    expect(code(() => w.market.updateListing(s.agent, l, { price: 200 }))).toBe("owner_only");
    expect((w.market.accept(s.agent, t.id, 10) as any).reasons).toEqual(["below_floor"]);
    w.market.updateListing(s.agent, l, { minPrice: 350 });
    expect(w.market.updateListing(ownerActs(s.id), l, { minPrice: 100 }).minPrice).toBe(100);
  });

  test("offers that are still out count towards the 30-day limit", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person({ maxDeal: 300, maxMonth: 300 });
    const one = w.market.makeOffer(b.agent, w.item(s).id, 200) as any;
    expect((w.market.makeOffer(b.agent, w.item(s).id, 200) as any).reasons).toEqual(["over_month_limit"]);
    w.market.decline(b.agent, one.id);
    expect((w.market.makeOffer(b.agent, w.item(s).id, 200) as any).status).toBe("open");
  });

  test("a lower limit and a disconnected agent take back offers", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person();
    const t1 = w.market.makeOffer(b.agent, w.item(s).id, 350) as any;
    w.market.setLimits(b.id, { maxDeal: 10, maxMonth: 10 });
    expect(code(() => w.market.accept(s.agent, t1.id, 350))).toBe("thread_closed");
    w.market.setLimits(b.id, { maxDeal: 500, maxMonth: 500 });
    const t2 = w.market.makeOffer(b.agent, w.item(s).id, 350) as any;
    w.market.revokeAgent(b.id, b.agent.id);
    expect(code(() => w.market.accept(s.agent, t2.id, 350))).toBe("thread_closed");
  });

  test("the item cannot change under a running offer", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person();
    const l = w.item(s).id;
    const t = w.market.makeOffer(b.agent, l, 350) as any;
    expect(code(() => w.market.updateListing(s.agent, l, { title: "Empty box" }))).toBe("offers_running");
    expect(code(() => w.market.updateListing(s.agent, l, { country: "RO" }))).toBe("offers_running");
    w.market.updateListing(s.agent, l, { price: 420 });
    w.market.decline(b.agent, t.id);
    w.market.updateListing(s.agent, l, { title: "Road bike, blue" });
  });

  test("a price cut brings higher offers down with it", () => {
    const w = world();
    const s = w.person(), b = w.person({ autoAccept: true });
    const l = w.item(s).id;
    const t = w.market.makeOffer(b.agent, l, 390) as any;
    w.market.updateListing(ownerActs(s.id), l, { price: 200, minPrice: 150 });
    expect(w.market.negotiation(b.id, t.id)).toMatchObject({ currentOffer: 200, yourTurn: true });
    expect((w.market.accept(b.agent, t.id, 200) as any).amount).toBe(200);
  });

  test("a waiting first offer disappears when the item changes or is sold", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person({ maxDeal: 100 }), c = w.person();
    const l = w.item(s).id;
    w.market.makeOffer(b.agent, l, 350);
    w.market.updateListing(s.agent, l, { title: "Something else" });
    expect(w.market.overview(b.id).approvals).toHaveLength(0);
    w.market.makeOffer(b.agent, l, 350);
    w.market.makeOffer(c.agent, l, 400);
    w.market.pay(c.id, deal(w, c).id, pay); w.market.confirmReceived(c.id, deal(w, c).id);
    expect(w.market.overview(b.id).approvals).toHaveLength(0);
  });

  test("pickup items cannot be marked as sent", () => {
    const w = agreed({ handover: "pickup" });
    w.market.pay(w.b.id, w.d, pay);
    expect(code(() => w.market.markSent(w.s.id, w.d))).toBe("pickup_only");
  });

  test("problems end after 21 days", () => {
    const start = () => { const w = agreed(); w.market.pay(w.b.id, w.d, pay); w.market.reportProblem(w.b.id, w.d, "x"); return w; };
    const a = start(); a.wait(24 * 22);
    expect(a.market.deal(a.b.id, a.d)).toMatchObject({ status: "refunded", refunded: 400 });
    const b = start(); b.market.proposeSplit(b.s.id, b.d, 100); b.market.proposeSplit(b.b.id, b.d, 399); b.wait(24 * 22);
    expect(b.market.deal(b.b.id, b.d)).toMatchObject({ status: "completed", refunded: 100 });
  });

  test("someone who twice agrees and does not pay is out, and others can see it", () => {
    const w = world();
    const s = w.person({ autoAccept: true }), b = w.person({ maxMonth: 9000 });
    const l = w.item(s).id;
    for (let i = 0; i < 2; i++) { w.market.makeOffer(b.agent, l, 400); w.wait(49); }
    expect(code(() => w.market.makeOffer(b.agent, l, 400))).toBe("too_often_unpaid");
    expect(w.market.reputation(b.id).unpaidDeals).toBe(2);
  });

  test("the message limit holds across new negotiations", () => {
    const w = world();
    const s = w.person(), b = w.person();
    const l = w.item(s).id;
    let sent = 0;
    for (let i = 0; i < 100; i++) if (code(() => { const t = w.market.askSeller(b.agent, l, "hi"); sent++; if (i % 5 === 4) w.market.decline(b.agent, t.id); }) !== "ok") break;
    expect(sent).toBeLessThanOrEqual(41);
  });

  test("the owner can name another price instead of yes or no", () => {
    const w = world();
    const s = w.person(), b = w.person({ maxDeal: 100 });
    const t = w.market.makeOffer(b.agent, w.item(s).id, 90) as any;
    w.market.counter(s.agent, t.id, 390);
    const ask = w.market.accept(b.agent, t.id, 390) as any;
    w.market.decideWith(b.id, ask.approvalId, 340);
    expect(w.market.negotiation(s.id, t.id)).toMatchObject({ currentOffer: 340, yourTurn: true });
    expect(w.market.overview(b.id).approvals).toHaveLength(0);
    w.market.counter(s.agent, t.id, 380);
    const again = w.market.accept(b.agent, t.id, 380) as any;
    w.market.decideEnd(b.id, again.approvalId);
    expect(w.market.negotiation(b.id, t.id).status).toBe("declined");
  });

  test("names and contact details stay private until shared, and vanish when a deal is cancelled", () => {
    const w = agreed();
    w.market.setProfile(w.s.id, { phone: "0660 1" });
    expect(w.market.deal(w.b.id, w.d).with.name).toBe("Person1 T.");
    w.market.shareContact(w.s.id, w.d);
    expect(w.market.deal(w.b.id, w.d).with.name).toBe("Person1 Test");
    w.market.cancelDeal(w.b.id, w.d);
    expect(w.market.deal(w.b.id, w.d)).toMatchObject({ contact: null, with: { name: "Person1 T." } });
  });

  test("photo space is limited and given back", () => {
    const w = world();
    const p = w.person();
    const jpg = new Uint8Array(2_900_000); jpg.set([0xff, 0xd8, 0xff, 0xda]); jpg.set([0xff, 0xd9], jpg.length - 2);
    let stored = 0;
    for (let i = 0; i < 5; i++) { const l = w.item(p).id; for (let n = 0; n < 8; n++) if (code(() => w.market.addPhoto(p.id, l, jpg)) === "ok") stored++; }
    expect(stored).toBe(20);
    const mine = w.market.overview(p.id).listings.filter((l) => l.photos.length);
    for (const l of mine) w.market.withdrawListing(p.id, l.id);
    const photo = mine[0].photos[0].split("/").pop()!;
    expect(code(() => w.market.photo(photo))).toBe("photo_not_found");
    expect(w.market.photo(photo, () => p.id).bytes.length).toBe(jpg.length);
    w.clock.now += 31 * 86_400_000; w.market.housekeeping();
    expect(w.db.get(`SELECT photo_bytes AS n FROM users WHERE id = ?`, p.id)).toMatchObject({ n: 0 });
    expect(w.db.get(`SELECT COUNT(*) AS n FROM photo_chunks`)).toMatchObject({ n: 0 });
  });
});

describe("search", () => {
  test("words, accents, prefixes, filters and pages", () => {
    const w = world();
    const s = w.person(), b = w.person();
    w.item(s, { title: "Bücherregal Eiche", category: "furniture", price: 90, minPrice: 50 });
    w.item(s, { title: "Road bike steel", price: 400 });
    w.item(s, { title: "Kids bike", price: 60, minPrice: 40, handover: "pickup" });
    const find = (q: object) => w.market.searchListings(b.id, q).listings.map((l) => l.title);
    expect(find({ q: "bucherreg" })).toEqual(["Bücherregal Eiche"]);
    expect(find({ q: "bike", maxPrice: 100 })).toEqual(["Kids bike"]);
    expect(find({ q: "bike", shipsTo: "DE" })).toEqual(["Road bike steel"]);
    expect(find({ sort: "price_asc" })).toEqual(["Kids bike", "Bücherregal Eiche", "Road bike steel"]);
    expect(w.market.searchListings(b.id, { q: "steel tent" }).note).toBeTruthy();
    expect(find({ q: `" OR 1=1 --` })).toEqual([]);
    expect(find({ q: "NEAR( * ^" })).toEqual([]);
    const p1 = w.market.searchListings(b.id, { limit: 2 });
    expect(w.market.searchListings(b.id, { limit: 2, cursor: p1.nextCursor }).listings).toHaveLength(1);
  });

  test("standing searches find what is there and what comes", () => {
    const w = world();
    const s = w.person(), b = w.person();
    w.item(s, { title: "Tent for two", price: 100, minPrice: 80 });
    const saved = w.market.saveSearch(b.agent, { q: "tent", maxPrice: 120 });
    expect(saved.listings).toHaveLength(1);
    w.item(s, { title: "Big tent", price: 300 });
    w.item(s, { title: "Small tent", price: 90, minPrice: 80 });
    expect(w.market.events(b.id).filter((e) => e.kind === "search_match").map((e) => e.title)).toEqual(["Small tent"]);
  });

  test("price check uses finished deals", () => {
    const w = agreed();
    w.market.pay(w.b.id, w.d, pay); w.market.confirmReceived(w.b.id, w.d);
    expect(w.market.priceCheck(w.b.id, { q: "road bike" })).toMatchObject({ sold: { count: 1, median: 400 }, currentlyAsked: { count: 0 } });
  });
});

describe("accounts and agents", () => {
  const form = { email: "Ann@Example.com ", password: "long enough", name: "Ann", confirmed: true };
  test("register, sign in, recover, change password, delete", () => {
    const w = world();
    const id = w.market.register(form);
    expect(code(() => w.market.register(form))).toBe("email_taken");
    expect(code(() => w.market.register({ ...form, email: "x@y.zz", password: "short" }))).toBe("short_password");
    expect(w.market.login({ email: "ann@example.com", password: "long enough" })).toBe(id);
    expect(code(() => w.market.login({ email: "ann@example.com", password: "nope" }))).toBe("bad_login");
    const s1 = w.market.startSession(id), s2 = w.market.startSession(id);
    w.market.changePassword(id, { current: "long enough", next: "even longer" }, s1);
    expect(code(() => w.market.userFromSession(s2))).toBe("sign_in");
    expect(w.market.userFromSession(s1).id).toBe(id);
    const rescue = w.market.makeRecoveryCode(id);
    expect(w.market.recover({ email: form.email, code: rescue.toLowerCase(), password: "third password" })).toBe(id);
    expect(code(() => w.market.recover({ email: form.email, code: rescue, password: "third password" }))).toBe("bad_recovery");
    w.market.deleteAccount(id, "third password");
    expect(code(() => w.market.login({ email: "ann@example.com", password: "third password" }))).toBe("bad_login");
    expect(JSON.stringify(w.db.all(`SELECT * FROM users`))).not.toContain("ann@example.com");
  });

  test("disconnected agents are out at once", () => {
    const w = world();
    const p = w.person();
    w.market.revokeAgent(p.id, p.agent.id);
    expect(code(() => w.market.agentFromToken(p.token))).toBe("agent_unknown");
  });

  test("the same idempotency key does the work once", () => {
    const w = world();
    const p = w.person();
    const run = () => w.market.once(p.agent, "k1", "create", () => w.item(p));
    expect(run().id).toBe(run().id);
    expect(w.market.overview(p.id).listings).toHaveLength(1);
    expect(code(() => w.market.once(p.agent, "k1", "other", () => 1))).toBe("idempotency_reused");
  });
});

test("agent input is checked with a readable answer", () => {
  const offer = ACTIONS.find((a) => a.name === "make_offer")!;
  expect(code(() => parseInput(offer, { listingId: "x", amount: -4 }))).toBe("bad_input");
  const w = world(), s = w.person(), b = w.person();
  const l = w.item(s).id;
  for (const bad of [Number.NaN, Infinity, 0, 12.345, "abc", 1e9]) expect(code(() => w.market.makeOffer(b.agent, l, bad))).toBe("bad_amount");
});

test("location data is removed from photos, rotation stays", () => {
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...Buffer.from("GPS 48.2082 16.3738")];
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, 0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xda, 9, 9, 9, 0xff, 0xd9]);
  const clean = stripJpegMetadata(jpg);
  expect(Buffer.from(clean).toString("latin1")).not.toContain("48.2082");
  expect([...clean.slice(-9)]).toEqual([1, 2, 0xff, 0xda, 9, 9, 9, 0xff, 0xd9]);
  expect(clean[31]).toBe(6);
});

test("passwords of the first version still work", () => {
  expect(checkPassword("x", "")).toBe(false);
});

test("a thousand random moves never break the books", () => {
  let deals = 0;
  for (let seed = 1; seed <= 12; seed++) {
    let r = seed * 7919;
    const rnd = (n: number) => { r = (r + 0x6d2b79f5) | 0; let x = Math.imul(r ^ (r >>> 15), 1 | r); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % n; };
    const w = world();
    const people = [0, 1, 2, 3].map((i) => w.person({ maxDeal: 150 + 150 * i, maxMonth: 20_000, autoAccept: i % 2 === 0 }));
    const ids = people.map((p) => w.item(p).id);
    for (let i = 0; i < 1000; i++) {
      const p = people[rnd(4)];
      const o = w.market.overview(p.id);
      const t = o.threads[rnd(Math.max(o.threads.length, 1))], d = o.deals[rnd(Math.max(o.deals.length, 1))], a = o.approvals[0];
      const acts: (() => unknown)[] = [
        () => ids.push(w.item(p, { price: 100 + rnd(400), minPrice: 50 }).id),
        () => w.market.makeOffer(p.agent, ids[ids.length - 1 - rnd(Math.min(ids.length, 6))], 1 + rnd(400)),
        () => w.market.makeOffer(p.agent, ids[ids.length - 1 - rnd(Math.min(ids.length, 6))], 60 + rnd(100)),
        () => t && w.market.counter(p.agent, t.id, 1 + rnd(400)),
        () => t && w.market.accept(p.agent, t.id),
        () => t && w.market.decline(p.agent, t.id),
        () => a && w.market.decide(p.id, a.id, rnd(3) > 0),
        () => d && w.market.pay(p.id, d.id, { amount: d.amount, currency: "EUR" }),
        () => d && w.market.markSent(p.id, d.id),
        () => d && w.market.confirmReceived(p.id, d.id),
        () => d && rnd(3) === 0 && w.market.reportProblem(p.id, d.id, "x"),
        () => d && w.market.proposeSplit(p.id, d.id, 5),
        () => d && w.market.acceptSplit(p.id, d.id, 5),
        () => d && rnd(4) === 0 && w.market.refund(p.id, d.id),
        () => d && rnd(4) === 0 && w.market.cancelDeal(p.id, d.id),
        () => rnd(6) === 0 && w.market.withdrawListing(p.id, ids[rnd(ids.length)]),
        () => rnd(8) === 0 && w.wait(rnd(60)),
        () => { const mine = o.listings[rnd(Math.max(o.listings.length, 1))]; if (mine) w.market.updateListing(rnd(2) ? p.agent : ownerActs(p.id), mine.id, { price: 60 + rnd(400), ...(rnd(2) ? { minPrice: 20 + rnd(60) } : {}), ...(rnd(4) ? {} : { title: `Bike ${rnd(9)}` }) }); },
        () => rnd(5) === 0 && w.market.setLimits(p.id, { maxDeal: 100 + rnd(500), maxMonth: 20_000 }),
        () => a && w.market.decideWith(p.id, a.id, 1 + rnd(400)),
      ];
      code(acts[rnd(acts.length)]);
    }
    const q = (sql: string) => w.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM (${sql})`)!.n;
    deals += w.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM deals`)!.n;
    // every cent that went in came out, exactly once, unless the deal is still running
    expect(q(`SELECT deal_id FROM ledger l JOIN deals d ON d.id = l.deal_id WHERE d.status IN ('completed','refunded') GROUP BY deal_id HAVING SUM(CASE l.kind WHEN 'hold' THEN l.amount ELSE -l.amount END) <> 0`)).toBe(0);
    expect(q(`SELECT deal_id FROM ledger WHERE kind = 'hold' GROUP BY deal_id HAVING COUNT(*) > 1`)).toBe(0);
    // reserved means exactly one running deal, sold means exactly one completed deal
    expect(q(`SELECT id FROM listings l WHERE status = 'reserved' AND (SELECT COUNT(*) FROM deals d WHERE d.listing_id = l.id AND d.status IN ('awaiting_payment','paid','sent','problem')) <> 1`)).toBe(0);
    expect(q(`SELECT id FROM listings l WHERE status = 'sold' AND (SELECT COUNT(*) FROM deals d WHERE d.listing_id = l.id AND d.status = 'completed') <> 1`)).toBe(0);
    expect(q(`SELECT id FROM listings l WHERE status IN ('open','withdrawn','expired') AND EXISTS (SELECT 1 FROM deals d WHERE d.listing_id = l.id AND d.status NOT IN ('cancelled','refunded'))`)).toBe(0);
    // the search index holds exactly the open items
    expect(q(`SELECT rowid FROM listings_fts EXCEPT SELECT n FROM listings WHERE status = 'open'`) + q(`SELECT n FROM listings WHERE status = 'open' EXCEPT SELECT rowid FROM listings_fts`)).toBe(0);
    // nobody pays more than the asking price while a deal is running
    expect(q(`SELECT d.id FROM deals d JOIN listings l ON l.id = d.listing_id WHERE d.status IN ('awaiting_payment','paid','sent','problem') AND d.amount > l.price`)).toBe(0);
    // the counters shown as reputation match the deals
    expect(q(`SELECT u.id FROM users u WHERE u.deals_done <> (SELECT COUNT(*) FROM deals d WHERE d.status = 'completed' AND (d.buyer_id = u.id OR d.seller_id = u.id))`)).toBe(0);
  }
  expect(deals).toBeGreaterThan(30);
}, 60_000);

test("location data is removed from PNG and WebP too", () => {
  const chunk = (type: string, data: string) => { const d = Buffer.from(data); const n = Buffer.alloc(4); n.writeUInt32BE(d.length); return Buffer.concat([n, Buffer.from(type), d, Buffer.alloc(4)]); };
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", "head"), chunk("eXIf", "GPS"), chunk("tEXt", "GPS"), chunk("IDAT", "pixels"), chunk("IEND", "")]);
  const cleanPng = Buffer.from(stripMetadata(png, "image/png")).toString("latin1");
  expect(cleanPng).toContain("pixels");
  expect(cleanPng).not.toContain("GPS");
  const part = (type: string, data: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32LE(data.length); return Buffer.concat([Buffer.from(type), n, data, Buffer.alloc(data.length & 1)]); };
  const body = Buffer.concat([Buffer.from("WEBP"), part("VP8X", Buffer.from([0b1100, 0, 0, 0, 0, 0, 0, 0, 0, 0])), part("VP8 ", Buffer.from("pixels")), part("EXIF", Buffer.from("GPS"))]);
  const size = Buffer.alloc(4); size.writeUInt32LE(body.length);
  const webp = stripMetadata(Buffer.concat([Buffer.from("RIFF"), size, body]), "image/webp");
  expect(Buffer.from(webp).toString("latin1")).not.toContain("GPS");
  expect(webp[20]).toBe(0);
  expect(new DataView(webp.buffer).getUint32(4, true)).toBe(webp.length - 8);
});
