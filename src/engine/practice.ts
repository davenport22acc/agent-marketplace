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
    chair: ["Velvet lounge chair, orange", "Walnut legs, freshly upholstered two years ago. One small mark on the back."],
    sofa: ["Leather sofa with cushions", "Three seats, 210 cm wide. The left armrest is a bit worn. You need two people to carry it."],
    camera: ["Plate camera with wooden tripod", "From my grandfather. Bellows are tight, shutter works."],
    lamp: ["Table lamp with glass base", "New cable, bulb included."],
    damask: ["Accent chair, purple with gold", "Hardly used, from a non-smoking home."],
    shoes: ["Running shoes, blue, size 43", "Worn three times, too small for me."],
    radio: ["Portable radio with handle", "Good sound, antenna straight. Runs on battery or mains."],
    helmet: ["Leather pilot's cap with goggles", "On a wooden stand. The leather is supple."],
  },
  de: {
    you: "Du", agent: "Übungsagent",
    chair: ["Samtsessel in Orange", "Beine aus Nussholz, vor zwei Jahren neu bezogen. Hinten eine kleine Macke."],
    sofa: ["Ledersofa mit Kissen", "Drei Sitze, 210 cm breit. Die linke Armlehne ist etwas abgenutzt. Zum Tragen braucht man zu zweit."],
    camera: ["Plattenkamera mit Holzstativ", "Vom Großvater. Balgen ist dicht, Verschluss geht."],
    lamp: ["Tischlampe mit Glasfuß", "Neues Kabel, Birne dabei."],
    damask: ["Sessel in Violett mit Gold", "Kaum benutzt, Nichtraucherhaushalt."],
    shoes: ["Laufschuhe in Blau, Größe 43", "Dreimal getragen, mir zu klein."],
    radio: ["Kofferradio mit Henkel", "Guter Klang, Antenne gerade. Läuft mit Batterie und am Strom."],
    helmet: ["Fliegerhaube aus Leder mit Brille", "Auf Holzständer. Das Leder ist noch weich."],
  },
};

/** What the scripted agents write, one set per item so nobody repeats themselves. */
const LINES: Record<"en" | "de", Record<string, string[]>> = {
  en: {
    chair: ["I can pick it up on Saturday. Would 320 work?", "The fabric is almost new and the legs are solid walnut. 400.", "There is that mark on the back. 350.", "Fair point about the mark. 378.", "Similar ones go for about 360. Deal?", "I cannot go lower than 368 without asking."],
    camera: ["Would you take 200? I want to use it, not put it on a shelf.", "The tripod alone is worth 60. I can do 245.", "220, and I collect it this week.", "232 and you get two plate holders with it."],
    sofa: ["Two of us would carry it down ourselves. 265?", "It cost a lot more new. I could do {x}.", "The armrest needs work. {x}?", "It has to go by the end of the month. {x}.", "{x} and we come tomorrow."],
    radio: ["Does it come with the power cable? I would offer 105.", "Cable is included, and it sounds great. {x}.", "I have seen one for less. {x}?", "Not with this sound. {x}.", "{x}, then I take it today."],
  },
  de: {
    chair: ["Ich könnte am Samstag abholen. Passen 320?", "Der Stoff ist fast neu und die Beine sind massiv. 400.", "Hinten ist ja diese Macke. 350.", "Stimmt, die Macke. 378.", "Ähnliche gehen für etwa 360 weg. Passt das?", "Unter 368 gehe ich nicht ohne Rückfrage."],
    camera: ["Gehen 200? Ich will damit fotografieren, nicht sie ins Regal stellen.", "Allein das Stativ ist 60 wert. 245 geht.", "220, und ich hole sie diese Woche.", "232, und zwei Plattenhalter gibt es dazu."],
    sofa: ["Wir tragen es zu zweit selbst runter. 265?", "Neu war es ein Vielfaches. {x} ginge.", "Die Armlehne muss man richten. {x}?", "Es muss bis Monatsende weg. {x}.", "{x}, und wir kommen morgen."],
    radio: ["Ist das Netzkabel dabei? Ich würde 105 bieten.", "Kabel ist dabei, und der Klang ist super. {x}.", "Ich habe eins billiger gesehen. {x}?", "Nicht mit dem Klang. {x}.", "{x}, dann nehme ich es heute."],
  },
};
const plain = (amount: number, locale: string) => new Intl.NumberFormat(locale === "de" ? "de-AT" : "en-IE").format(amount);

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
    m.setLimits(you, { maxDeal: 400, maxMonth: 1500 });
    for (const p of PEOPLE) m.setLimits(ids[p.key], { maxDeal: 2000, maxMonth: 9000, autoAccept: true });
    m.connectAgent(you, t.agent, "practice");

    const as = (who: string) => m.asAgent(ids[who] ?? you, who === "you" ? t.agent : `${PEOPLE.find((p) => p.key === who)!.name.split(" ")[0]}s agent`.replace("s agent", locale === "de" ? "s Agent" : "'s agent"));
    const list = (who: string, item: Exclude<keyof typeof t, "you" | "agent">, price: number, minPrice: number, category: string, handover = "both", city = "Wien", condition = "good") => {
      const [title, description] = t[item];
      const id = m.createListing(as(who), { title, description, price, minPrice, category, condition, currency: "EUR", location: locale === "en" && city === "Wien" ? "Vienna" : city, country: city === "München" ? "DE" : "AT", handover, shipsTo: ["AT", "DE"] }).id;
      db.run(`UPDATE listings SET sample = ? WHERE id = ?`, item, id);
      return id;
    };
    // They have a past, so there is something to trust.
    for (const [who, deals, stars] of [["mara", 12, 58], ["jonas", 31, 146], ["selin", 4, 20]] as const) {
      db.run(`UPDATE users SET deals_done = ?, stars_n = ?, stars_sum = ? WHERE id = ?`, deals, deals, stars, ids[who]);
    }
    const L = LINES[locale];
    const start = clock;
    const ago = (time: number) => { clock = start - time; };

    ago(52 * HOUR);
    const lamp = list("jonas", "lamp", 38, 28, "home", "shipping", "München");
    const camera = list("selin", "camera", 260, 215, "photo");
    ago(50 * HOUR);
    const lampDeal = m.makeOffer(as("you"), lamp, 38) as Row;
    const d1 = m.deals(you).find((d) => d.threadId === lampDeal.id)!;
    ago(49 * HOUR); m.pay(you, d1.id, { amount: 38, currency: "EUR" });
    ago(44 * HOUR); m.markSent(ids.jonas, d1.id, "DE 0042 118");
    ago(6 * HOUR); m.confirmReceived(you, d1.id);

    ago(30 * HOUR);
    const chair = list("mara", "chair", 420, 330, "furniture", "pickup");
    const sofa = list("jonas", "sofa", 340, 270, "furniture", "pickup", "München", "fair");
    list("selin", "damask", 290, 230, "furniture", "pickup", "Wien", "like_new");
    list("mara", "shoes", 65, 45, "shoes", "both", "Wien", "like_new");
    const radio = list("you", "radio", 150, 115, "audio");
    list("you", "helmet", 90, 65, "collectibles");

    ago(9 * HOUR);
    const c = m.makeOffer(as("you"), camera, 200, L.camera[0]) as Row;
    ago(8 * HOUR); m.counter(as("selin"), c.id, 245, L.camera[1]);
    ago(7.5 * HOUR); m.counter(as("you"), c.id, 220, L.camera[2]);
    ago(7 * HOUR); m.counter(as("selin"), c.id, 232, L.camera[3]);
    ago(6.8 * HOUR); m.setLimits(you, { autoAccept: true });
    m.accept(as("you"), c.id);
    m.setLimits(you, { autoAccept: false });

    ago(3 * HOUR);
    const b = m.makeOffer(as("you"), chair, 320, L.chair[0]) as Row;
    ago(2.6 * HOUR); m.counter(as("mara"), b.id, 400, L.chair[1]);
    ago(2 * HOUR); m.counter(as("you"), b.id, 350, L.chair[2]);
    ago(1.4 * HOUR); m.counter(as("mara"), b.id, 378, L.chair[3]);
    ago(1 * HOUR); m.counter(as("you"), b.id, 360, L.chair[4]);
    ago(24 * MIN); m.counter(as("mara"), b.id, 368, L.chair[5]);
    ago(22 * MIN); m.accept(as("you"), b.id);

    ago(12 * MIN);
    const h = m.makeOffer(as("selin"), radio, 105, L.radio[0]) as Row;
    ago(8 * MIN); m.counter(as("you"), h.id, 142, L.radio[1].replace("{x}", "142"));
    ago(5 * MIN); m.makeOffer(as("you"), sofa, 265, L.sofa[0]);
    m.saveSearch(as("you"), { q: locale === "de" ? "Zelt" : "Tent", maxPrice: 180 });
    db.run(`UPDATE events SET seen = 1 WHERE user_id = ? AND at < ?`, you, start - 2 * HOUR);
    clock = start;
    // The last two negotiations continue in front of the visitor's eyes.
    db.run(`UPDATE threads SET updated_at = ? WHERE id IN (SELECT id FROM threads WHERE listing_id IN (?, ?) AND status = 'open')`, start, radio, sofa);
    return you;
  }
}

const PAUSE = 5000;

/** Plays one round for every practice negotiation and deal that is waiting. Returns when to run again. */
export function playPractice(db: Db, m: Market): number | null {
  // Real traffic must not pay for practice: without visitors this is one lookup.
  if (!db.get(`SELECT 1 FROM users WHERE realm <> '' AND created_at > 0 LIMIT 1`)) return null;
  const now = m.now();
  let next: number | null = null;
  const later = (t: number) => { next = next === null ? t : Math.min(next, t); };
  const act = (fn: () => void, otherwise?: () => void) => {
    try { fn(); } catch (error) {
      if (!(error instanceof MarketError)) throw error;
      if (otherwise) act(otherwise);
    }
  };

  const threads = db.all(
    `SELECT t.*, l.price, l.floor, l.sample, u.id AS actor, u.bot, u.locale, u.name AS actor_name FROM threads t JOIN listings l ON l.id = t.listing_id
     JOIN users u ON u.id = CASE t.turn WHEN 'buyer' THEN t.buyer_id ELSE t.seller_id END
     WHERE t.practice = 1 AND t.status = 'open' AND t.turn IS NOT NULL AND l.status = 'open'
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
    // If a move is not possible any more, for example after a price change, the script gives up instead of trying forever.
    act(() => haggle(db, m, t, Boolean(refused)), () => m.decline(m.asAgent(t.actor, ""), t.id));
    later(now + PAUSE);
  }

  for (const d of db.all(`SELECT d.*, b.bot AS buyer_bot, s.bot AS seller_bot FROM deals d JOIN users b ON b.id = d.buyer_id JOIN users s ON s.id = d.seller_id
      WHERE d.practice = 1 AND d.status IN ('awaiting_payment','paid','sent','problem','completed') AND (d.status <> 'completed' OR d.closed_at > ?)`, now - 60_000)) {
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
  const said = db.get(`SELECT COUNT(*) AS n FROM moves WHERE thread_id = ? AND message <> ''`, t.id)!.n as number;
  const script = LINES[t.locale as "en" | "de"][t.sample] ?? [];
  const line = (amount: number) => (script[said] ?? "").replace("{x}", plain(major(amount), t.locale));
  if (refused) { m.decline(agent, t.id); return; }

  if (side === "seller") {
    const ask = mine ?? t.price;
    let next = Math.max(t.floor, Math.round((ask - (ask - theirs) * 0.42) / step) * step);
    if (next >= ask) next = Math.max(t.floor, ask - step);
    if (theirs >= t.floor && (theirs >= next || ask - theirs <= t.price * 0.035 || count >= 4)) m.accept(agent, t.id);
    else if (next >= ask || count >= 6) m.decline(agent, t.id);
    else m.counter(agent, t.id, major(next), line(next));
    return;
  }
  const ceiling = Math.round(t.price * 0.93);
  const bid = mine ?? Math.round(t.price * 0.75);
  const next = Math.min(ceiling, Math.round((bid + (theirs - bid) * 0.42) / step) * step);
  if (theirs <= ceiling && (theirs <= next || theirs - bid <= t.price * 0.035 || count >= 4)) m.accept(agent, t.id);
  else if (next <= bid || count >= 6) m.decline(agent, t.id);
  else m.counter(agent, t.id, major(next), line(next));
}
