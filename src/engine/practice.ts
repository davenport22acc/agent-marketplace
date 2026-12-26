import type { Db } from "./db.ts";
import { MarketError } from "./errors.ts";
import { newId } from "./crypto.ts";
import { Market, major, type Side } from "./market.ts";

type Row = Record<string, any>;
const MIN = 60_000;
const HOUR = 60 * MIN;

/** Who plays along in practice mode. Everything here lives in its own realm and is deleted after a day. */
const PEOPLE = [
  { key: "mara", name: "Mara Steiner" },
  { key: "jonas", name: "Jonas Weber" },
  { key: "selin", name: "Selin Kaya" },
] as const;

const T = {
  en: {
    you: "You", agent: "Practice agent",
    bike: ["Steel road bike, 54 cm", "Shimano 105, new chain and tyres in spring. One scratch on the top tube."],
    espresso: ["Espresso machine, dual boiler", "Descaled every month. Comes with a tamper and two baskets."],
    camera: ["35 mm film camera with 50 mm lens", "Light meter works. Tested with two rolls this summer."],
    lamp: ["Brass desk lamp", "Heavy base, new cable."],
    chair: ["Lounge chair, walnut", "Two small marks on the left armrest."],
    shoes: ["Trail running shoes, 43", "Worn twice, too small for me."],
    headphones: ["Noise-cancelling headphones", "Two years old, battery still lasts a day. With case."],
    shelf: ["Oak bookshelf, 180 cm", "Solid oak. Already taken apart."],
  },
  de: {
    you: "Du", agent: "Übungsagent",
    bike: ["Rennrad aus Stahl, 54 cm", "Shimano 105, Kette und Reifen vom Frühjahr. Ein Kratzer am Oberrohr."],
    espresso: ["Espressomaschine, Zweikreiser", "Jeden Monat entkalkt. Mit Tamper und zwei Sieben."],
    camera: ["Kleinbildkamera mit 50-mm-Objektiv", "Belichtungsmesser geht. Im Sommer mit zwei Filmen getestet."],
    lamp: ["Schreibtischlampe aus Messing", "Schwerer Fuß, neues Kabel."],
    chair: ["Loungesessel, Nussholz", "Zwei kleine Spuren an der linken Armlehne."],
    shoes: ["Trailschuhe, Größe 43", "Zweimal getragen, mir zu klein."],
    headphones: ["Kopfhörer mit Geräuschunterdrückung", "Zwei Jahre alt, Akku hält einen Tag. Mit Etui."],
    shelf: ["Bücherregal aus Eiche, 180 cm", "Massive Eiche. Schon zerlegt."],
  },
};

const LINES: Record<"en" | "de", Record<Side, string[]>> = {
  en: {
    buyer: ["Would you take this? I can pick up this week.", "I can go up a little, not much more.", "That is close to what similar ones cost. Can we meet here?", "This is about as far as I can go."],
    seller: ["It is in better shape than most. I can come down a bit.", "I can meet you partway.", "That is already a fair price for the condition.", "Lowest I can do without asking."],
  },
  de: {
    buyer: ["Geht sich das aus? Abholung diese Woche möglich.", "Ein bisschen geht noch, viel mehr nicht.", "Ähnliche kosten ungefähr so viel. Treffen wir uns hier?", "Viel weiter kann ich nicht gehen."],
    seller: ["Der Zustand ist besser als bei den meisten. Etwas kann ich nachlassen.", "Ich komme ein Stück entgegen.", "Für den Zustand ist das schon ein fairer Preis.", "Weiter runter geht es nicht ohne Rückfrage."],
  },
};

export function startPractice(db: Db, live: Market, locale: "en" | "de"): string {
  const realm = newId("practice");
  let clock = live.now();
  const m = new Market(db, { now: () => clock });
  const t = T[locale];
  {
    const ids: Record<string, string> = {};
    const you = m.addUser({ email: `${realm}@practice.invalid`, password_hash: null, name: t.you, locale, realm });
    for (const p of PEOPLE) ids[p.key] = m.addUser({ email: `${p.key}.${realm}@practice.invalid`, password_hash: null, name: p.name, locale, realm, bot: true });
    m.setProfile(ids.mara, { phone: "+43 1 000 0001", address: "Neubaugasse, 1070 Wien" });
    m.setProfile(ids.jonas, { phone: "+43 1 000 0002", address: "Annenstraße, 8020 Graz" });
    m.setProfile(ids.selin, { phone: "+43 1 000 0003", address: "Taborstraße, 1020 Wien" });
    m.setLimits(you, { maxDeal: 400, maxMonth: 1000 });
    for (const p of PEOPLE) m.setLimits(ids[p.key], { maxDeal: 2000, maxMonth: 9000, autoAccept: true });
    m.connectAgent(you, t.agent, "practice");

    const as = (who: string) => m.asAgent(ids[who] ?? you, who === "you" ? t.agent : `${PEOPLE.find((p) => p.key === who)!.name.split(" ")[0]}s agent`.replace("s agent", locale === "de" ? "s Agent" : "'s agent"));
    const list = (who: string, item: keyof typeof t, price: number, minPrice: number, category: string, handover = "both", city = "Wien") => {
      const [title, description] = t[item] as [string, string];
      return m.createListing(as(who), { title, description, price, minPrice, category, condition: "good", currency: "EUR", location: locale === "en" && city === "Wien" ? "Vienna" : city, country: "AT", handover, shipsTo: ["AT", "DE"] }).id;
    };
    const L = LINES[locale];
    const start = clock;
    const ago = (time: number) => { clock = start - time; };

    ago(52 * HOUR);
    const lamp = list("jonas", "lamp", 38, 28, "home", "shipping", "Graz");
    const camera = list("selin", "camera", 260, 215, "photo");
    ago(50 * HOUR);
    const lampDeal = m.makeOffer(as("you"), lamp, 38) as Row;
    const d1 = m.deals(you).find((d) => d.threadId === lampDeal.id)!;
    ago(49 * HOUR); m.pay(you, d1.id, { amount: 38, currency: "EUR" });
    ago(44 * HOUR); m.markSent(ids.jonas, d1.id, "AT 0042 118");
    ago(6 * HOUR); m.confirmReceived(you, d1.id);
    ago(5 * HOUR); m.rate(ids.jonas, d1.id, { stars: 5, text: "" });

    ago(30 * HOUR);
    const bike = list("mara", "bike", 420, 330, "bikes", "pickup");
    const espresso = list("jonas", "espresso", 340, 270, "kitchen", "both", "Graz");
    list("selin", "chair", 290, 230, "furniture", "pickup");
    list("mara", "shoes", 65, 45, "shoes");
    const headphones = list("you", "headphones", 150, 115, "audio");
    list("you", "shelf", 90, 65, "furniture", "pickup");

    ago(9 * HOUR);
    const c = m.makeOffer(as("you"), camera, 200, L.buyer[0]) as Row;
    ago(8 * HOUR); m.counter(as("selin"), c.id, 245, L.seller[0]);
    ago(7.5 * HOUR); m.counter(as("you"), c.id, 220, L.buyer[1]);
    ago(7 * HOUR); m.counter(as("selin"), c.id, 232, L.seller[1]);
    ago(6.8 * HOUR); m.setLimits(you, { autoAccept: true });
    m.accept(as("you"), c.id);
    m.setLimits(you, { autoAccept: false });

    ago(3 * HOUR);
    const b = m.makeOffer(as("you"), bike, 320, L.buyer[0]) as Row;
    ago(2.6 * HOUR); m.counter(as("mara"), b.id, 400, L.seller[0]);
    ago(2 * HOUR); m.counter(as("you"), b.id, 350, L.buyer[1]);
    ago(1.4 * HOUR); m.counter(as("mara"), b.id, 378, L.seller[1]);
    ago(1 * HOUR); m.counter(as("you"), b.id, 360, L.buyer[2]);
    ago(24 * MIN); m.counter(as("mara"), b.id, 368, L.seller[3]);
    ago(22 * MIN); m.accept(as("you"), b.id);

    ago(12 * MIN);
    const h = m.makeOffer(as("selin"), headphones, 105, L.buyer[0]) as Row;
    ago(8 * MIN); m.counter(as("you"), h.id, 142, L.seller[0]);
    ago(5 * MIN); m.makeOffer(as("you"), espresso, 265, L.buyer[0]);
    m.saveSearch(as("you"), { q: locale === "de" ? "zelt" : "tent", maxPrice: 180 });
    db.run(`UPDATE events SET seen = 1 WHERE user_id = ? AND at < ?`, you, start - 2 * HOUR);
    clock = start;
    // The last two negotiations continue in front of the visitor's eyes.
    db.run(`UPDATE threads SET updated_at = ? WHERE id IN (SELECT id FROM threads WHERE listing_id IN (?, ?) AND status = 'open')`, start, headphones, espresso);
    return you;
  }
}

const PAUSE = 5000;

/** Plays one round for every practice negotiation and deal that is waiting. Returns when to run again. */
export function playPractice(db: Db, m: Market): number | null {
  const now = m.now();
  let next: number | null = null;
  const later = (t: number) => { next = next === null ? t : Math.min(next, t); };
  const act = (fn: () => void) => {
    try { fn(); } catch (error) { if (!(error instanceof MarketError)) throw error; }
  };

  const threads = db.all(
    `SELECT t.*, l.price, l.floor, l.status AS ls, u.id AS actor, u.bot, u.locale, u.name AS actor_name FROM threads t JOIN listings l ON l.id = t.listing_id
     JOIN users u ON u.id = CASE t.turn WHEN 'buyer' THEN t.buyer_id ELSE t.seller_id END
     WHERE t.status = 'open' AND t.turn IS NOT NULL AND l.realm <> '' AND l.status = 'open'
       AND NOT EXISTS (SELECT 1 FROM approvals a WHERE a.thread_id = t.id AND a.status = 'waiting')`);
  for (const t of threads) {
    // Once a visitor said no, their practice agent does not keep asking at the same price.
    const refused = !t.bot && db.get(`SELECT 1 FROM approvals WHERE thread_id = ? AND thread_version = ? AND status = 'refused'`, t.id, t.version);
    // A real connected agent takes over from the scripted one.
    const own = !t.bot && db.get(`SELECT 1 FROM agents WHERE user_id = ? AND kind <> 'practice' AND revoked_at IS NULL`, t.actor);
    const scripted = t.bot || db.get(`SELECT 1 FROM agents WHERE user_id = ? AND kind = 'practice' AND revoked_at IS NULL`, t.actor);
    if (own || !scripted) continue;
    const pause = t.bot ? PAUSE : PAUSE + 1500;
    if (now - t.updated_at < pause) { later(t.updated_at + pause); continue; }
    act(() => haggle(db, m, t, Boolean(refused)));
    later(now + PAUSE);
  }

  for (const d of db.all(`SELECT d.*, b.bot AS buyer_bot, s.bot AS seller_bot FROM deals d JOIN users b ON b.id = d.buyer_id JOIN users s ON s.id = d.seller_id
      WHERE b.realm <> '' AND (d.status IN ('awaiting_payment','paid','sent','problem') OR (d.status = 'completed' AND d.closed_at > ?))`, now - 60_000)) {
    const since = Math.max(d.created_at, d.paid_at ?? 0, d.sent_at ?? 0, d.closed_at ?? 0);
    const wait = (ms: number, fn: () => void) => (now - since >= ms ? act(fn) : later(since + ms));
    if (d.buyer_bot) {
      if (d.status === "awaiting_payment") wait(6000, () => m.pay(d.buyer_id, d.id, { amount: major(d.amount), currency: d.currency }));
      if (d.status === "paid" && !d.buyer_contact) wait(2000, () => m.shareContact(d.buyer_id, d.id));
      if (d.status === "sent") wait(9000, () => m.confirmReceived(d.buyer_id, d.id));
      if (d.status === "completed" && !db.get(`SELECT 1 FROM ratings WHERE deal_id = ? AND by_id = ?`, d.id, d.buyer_id)) wait(4000, () => m.rate(d.buyer_id, d.id, { stars: 5 }));
    }
    if (d.seller_bot) {
      if (d.status === "paid" && !d.seller_contact) wait(2000, () => m.shareContact(d.seller_id, d.id));
      else if (d.status === "paid" && d.handover !== "pickup") wait(8000, () => m.markSent(d.seller_id, d.id, "AT 0051 730"));
      if (d.status === "problem" && !d.split_refund) act(() => m.proposeSplit(d.seller_id, d.id, Math.max(1, Math.round(major(d.amount) * 0.2))));
      if (d.status === "problem" && d.split_by === "buyer") act(() => m.acceptSplit(d.seller_id, d.id, major(d.split_refund)));
      if (d.status === "completed" && !db.get(`SELECT 1 FROM ratings WHERE deal_id = ? AND by_id = ?`, d.id, d.seller_id)) wait(4000, () => m.rate(d.seller_id, d.id, { stars: 5 }));
    }
  }
  return next;
}

function haggle(db: Db, m: Market, t: Row, refused: boolean) {
  const side: Side = t.turn;
  const agentName = db.get(`SELECT agent_name AS n FROM moves WHERE thread_id = ? AND side = ? ORDER BY id DESC LIMIT 1`, t.id, side)?.n
    ?? db.get(`SELECT name AS n FROM agents WHERE user_id = ? AND kind = 'practice'`, t.actor)?.n ?? t.actor_name;
  const agent = m.asAgent(t.actor, agentName);
  const mine = db.get(`SELECT amount FROM moves WHERE thread_id = ? AND side = ? AND amount IS NOT NULL ORDER BY id DESC LIMIT 1`, t.id, side)?.amount as number | undefined;
  const count = db.get(`SELECT COUNT(*) AS n FROM moves WHERE thread_id = ? AND side = ? AND amount IS NOT NULL`, t.id, side)!.n as number;
  const theirs = t.amount as number;
  const step = t.price >= 20_000 ? 500 : 100;
  const line = LINES[t.locale as "en" | "de"][side][Math.min(count, 3)];
  if (refused) { m.decline(agent, t.id); return; }

  if (side === "seller") {
    const ask = mine ?? t.price;
    let next = Math.max(t.floor, Math.round((ask - (ask - theirs) * 0.42) / step) * step);
    if (next >= ask) next = Math.max(t.floor, ask - step);
    if (theirs >= t.floor && (theirs >= next || ask - theirs <= t.price * 0.035 || count >= 4)) m.accept(agent, t.id);
    else if (next >= ask || count >= 6) m.decline(agent, t.id);
    else m.counter(agent, t.id, major(next), line);
    return;
  }
  const ceiling = Math.round(t.price * 0.93);
  const bid = mine ?? Math.round(t.price * 0.75);
  const next = Math.min(ceiling, Math.round((bid + (theirs - bid) * 0.42) / step) * step);
  if (theirs <= ceiling && (theirs <= next || theirs - bid <= t.price * 0.035 || count >= 4)) m.accept(agent, t.id);
  else if (next <= bid || count >= 6) m.decline(agent, t.id);
  else m.counter(agent, t.id, major(next), line);
}
