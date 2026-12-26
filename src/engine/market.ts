import {
  CATEGORIES, CURRENCIES, HANDOVERS, RULES, normalCategory, normalCondition,
  type Currency, type Handover,
} from "./catalog.ts";
import { checkPassword, hashPassword, newId, newToken, pickupCode, recoveryCode, safeEqual, sha256 } from "./crypto.ts";
import type { Db } from "./db.ts";
import { fail } from "./errors.ts";

export type Side = "buyer" | "seller";
export type Agent = { id: string; user_id: string; name: string };
export type Reason = "over_deal_limit" | "over_month_limit" | "other_currency" | "country_not_allowed" | "accept_needs_ok" | "below_floor";
/** The owner acting in the app. May do what an agent must ask for. */
export const ownerActs = (userId: string): Agent => ({ id: `own_${userId}`, user_id: userId, name: "" });
const isOwner = (a: Agent) => a.id === `own_${a.user_id}`;
type Row = Record<string, any>;

export const iso = (ms: number | null | undefined) => (ms == null ? null : new Date(ms).toISOString());
export const major = (minor: number) => Math.round(minor) / 100;

/** 12.50 -> 1250. Rejects anything that is not a sensible price. */
export function minor(value: unknown, field = "amount"): number {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : Number(value);
  if (!Number.isFinite(n) || n <= 0) fail(400, "bad_amount", `${field} must be a number above 0.`);
  if (n > RULES.maxAmount) fail(400, "bad_amount", `${field} must be at most ${RULES.maxAmount}.`);
  const cents = Math.round(n * 100);
  if (cents < 1) fail(400, "bad_amount", `${field} must be at least 0.01.`);
  if (Math.abs(cents - n * 100) > 1e-6) fail(400, "bad_amount", `${field} can have at most two decimals.`);
  return cents;
}

function text(value: unknown, field: string, max: number, required = false): string {
  const out = String(value ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim();
  if (required && !out) fail(400, "missing_field", `${field} is required.`, { field });
  if (out.length > max) fail(400, "too_long", `${field} can have at most ${max} characters.`, { field, max });
  return out;
}

function currencyOf(value: unknown): Currency {
  const v = String(value ?? "EUR").trim().toUpperCase();
  if (!(CURRENCIES as readonly string[]).includes(v)) fail(400, "bad_currency", `currency must be one of ${CURRENCIES.join(", ")}.`);
  return v as Currency;
}

function countryOf(value: unknown, field = "country"): string {
  const v = String(value ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(v)) fail(400, "bad_country", `${field} must be a two-letter country code such as AT or DE.`, { field });
  return v;
}

export interface Hooks {
  now?: () => number;
  /** Called after something changed that this person should see. */
  onChange?: (userId: string, kinds: string[]) => void;
}

export class Market {
  private pending = new Map<string, Set<string>>();
  private depth = 0;

  constructor(readonly db: Db, readonly hooks: Hooks = {}) {}

  now = () => this.hooks.now?.() ?? Date.now();

  /** Runs a change atomically and tells the people involved once it is committed. */
  private change<T>(fn: () => T): T {
    this.depth++;
    try {
      const result = this.depth === 1 ? this.db.tx(fn) : fn();
      if (this.depth === 1) {
        const out = this.pending;
        this.pending = new Map();
        for (const [userId, kinds] of out) this.hooks.onChange?.(userId, [...kinds]);
      }
      return result;
    } catch (error) {
      if (this.depth === 1) this.pending = new Map();
      throw error;
    } finally {
      this.depth--;
    }
  }

  private touch(userId: string, kind = "") {
    const kinds = this.pending.get(userId) ?? new Set<string>();
    if (kind) kinds.add(kind);
    this.pending.set(userId, kinds);
  }

  private emit(userId: string, kind: string, data: Row) {
    this.db.run(`INSERT INTO events (user_id, kind, data, at) VALUES (?, ?, ?, ?)`, userId, kind, JSON.stringify(data), this.now());
    this.touch(userId, kind);
  }

  // ---------------------------------------------------------------- people

  user(id: string): Row {
    return this.db.get(`SELECT * FROM users WHERE id = ?`, id) ?? fail(401, "sign_in", "Sign in required.");
  }

  register(input: Row) {
    const email = text(input.email, "email", 200, true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "bad_email", "That email address does not look right.");
    const password = String(input.password ?? "");
    if (password.length < 8) fail(400, "short_password", "Use a password with at least 8 characters.");
    if (password.length > 200) fail(400, "too_long", "That password is too long.");
    if (!(input.confirmed ?? input.verified)) fail(400, "confirm_adult", "Confirm that you are an adult trading your own things.");
    const name = text(input.name, "name", 60, true);
    if (this.db.get(`SELECT 1 FROM users WHERE email = ?`, email)) fail(409, "email_taken", "That email is already registered. Sign in instead.");
    return this.change(() => this.addUser({ email, password_hash: hashPassword(password), name, locale: input.locale }));
  }

  addUser(u: { email: string; password_hash: string | null; name: string; locale?: string; realm?: string; bot?: boolean; id?: string }) {
    const id = u.id ?? newId("usr");
    this.db.run(
      `INSERT INTO users (id, email, password_hash, name, locale, realm, bot, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id, u.email, u.password_hash, u.name, u.locale === "de" ? "de" : "en", u.realm ?? "", u.bot ? 1 : 0, this.now(),
    );
    this.db.run(`INSERT INTO limits (user_id, max_deal, max_month) VALUES (?, ?, ?)`, id, 20_000, 50_000);
    return id;
  }

  login(input: Row) {
    const user = this.db.get(`SELECT * FROM users WHERE email = ? AND bot = 0`, String(input.email ?? "").trim().toLowerCase());
    // Always hash, so response time does not reveal which emails exist.
    const ok = checkPassword(String(input.password ?? ""), user?.password_hash ?? "00:" + "0".repeat(64));
    if (!user || !ok) fail(401, "bad_login", "Email or password is wrong.");
    return user.id as string;
  }

  startSession(userId: string) {
    const token = newToken();
    const now = this.now();
    this.db.run(`INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`, sha256(token), userId, now, now + RULES.sessionTtl);
    return token;
  }

  userFromSession(token: string): Row {
    const row = token && this.db.get(`SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?`, sha256(token), this.now());
    if (!row) fail(401, "sign_in", "Sign in required.");
    return this.user((row as Row).user_id);
  }

  logout(token: string) {
    this.db.run(`DELETE FROM sessions WHERE token_hash = ?`, sha256(token));
  }

  setProfile(userId: string, input: Row) {
    const u = this.user(userId);
    this.change(() => {
      this.db.run(
        `UPDATE users SET name = ?, phone = ?, address = ?, locale = ? WHERE id = ?`,
        input.name === undefined ? u.name : text(input.name, "name", 60, true),
        input.phone === undefined ? u.phone : text(input.phone, "phone", 40),
        input.address === undefined ? u.address : text(input.address, "address", 200),
        input.locale === undefined ? u.locale : input.locale === "de" ? "de" : "en",
        userId,
      );
      this.touch(userId);
    });
  }

  changePassword(userId: string, input: Row, keepToken: string) {
    const u = this.user(userId);
    if (!checkPassword(String(input.current ?? ""), u.password_hash)) fail(403, "bad_password", "The current password is wrong.");
    this.setPassword(userId, String(input.next ?? ""), keepToken);
  }

  private setPassword(userId: string, next: string, keepToken = "") {
    if (next.length < 8 || next.length > 200) fail(400, "short_password", "Use a password with at least 8 characters.");
    this.change(() => {
      this.db.run(`UPDATE users SET password_hash = ? WHERE id = ?`, hashPassword(next), userId);
      this.db.run(`DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?`, userId, sha256(keepToken));
    });
  }

  /** There is no email sending, so a code the person keeps is the only way back in. */
  makeRecoveryCode(userId: string) {
    this.user(userId);
    const code = recoveryCode();
    this.db.run(`UPDATE users SET recovery_hash = ? WHERE id = ?`, sha256(code), userId);
    this.change(() => this.touch(userId));
    return code;
  }

  recover(input: Row) {
    const user = this.db.get(`SELECT id, recovery_hash FROM users WHERE email = ?`, String(input.email ?? "").trim().toLowerCase());
    const given = sha256(String(input.code ?? "").trim().toUpperCase());
    if (!user?.recovery_hash || !safeEqual(user.recovery_hash, given)) fail(403, "bad_recovery", "Email or recovery code is wrong.");
    this.setPassword(user.id, String(input.password ?? ""));
    this.db.run(`UPDATE users SET recovery_hash = NULL WHERE id = ?`, user.id);
    return user.id as string;
  }

  exportData(userId: string) {
    const { password_hash, recovery_hash, ...profile } = this.user(userId);
    return {
      exportedAt: iso(this.now()), profile, limits: this.limits(userId),
      agents: this.db.all(`SELECT name, kind, created_at, last_seen_at, revoked_at FROM agents WHERE user_id = ?`, userId),
      listings: this.db.all(`SELECT * FROM listings WHERE seller_id = ?`, userId),
      searches: this.db.all(`SELECT * FROM searches WHERE user_id = ?`, userId),
      negotiations: this.db.all(`SELECT id FROM threads WHERE buyer_id = ?1 OR seller_id = ?1`, userId).map((t) => this.threadView(this.thread(t.id), userId)),
      deals: this.db.all(`SELECT * FROM deals WHERE buyer_id = ?1 OR seller_id = ?1`, userId).map((d) => this.dealView(d, userId)),
      ratings: this.db.all(`SELECT * FROM ratings WHERE by_id = ?1 OR about_id = ?1`, userId),
    };
  }

  deleteAccount(userId: string, password: string) {
    const u = this.user(userId);
    if (!u.realm && !checkPassword(password, u.password_hash)) fail(403, "bad_password", "The current password is wrong.");
    if (this.db.get(`SELECT 1 FROM deals WHERE (buyer_id = ?1 OR seller_id = ?1) AND status IN ('awaiting_payment','paid','sent','problem')`, userId)) {
      fail(409, "deals_running", "Finish or cancel your running deals first.");
    }
    this.change(() => {
      for (const l of this.db.all(`SELECT id FROM listings WHERE seller_id = ?`, userId)) this.dropPhotos(l.id);
      for (const t of this.db.all(`SELECT * FROM threads WHERE (buyer_id = ?1 OR seller_id = ?1) AND status = 'open'`, userId)) {
        this.db.run(`UPDATE threads SET status = 'closed', turn = NULL WHERE id = ?`, t.id);
        this.touch(t.buyer_id === userId ? t.seller_id : t.buyer_id);
      }
      this.db.run(`UPDATE listings SET status = 'withdrawn' WHERE seller_id = ? AND status IN ('open','reserved')`, userId);
      this.db.run(`DELETE FROM listings_fts WHERE rowid IN (SELECT n FROM listings WHERE seller_id = ?)`, userId);
      this.db.run(`DELETE FROM search_matches WHERE search_id IN (SELECT id FROM searches WHERE user_id = ?)`, userId);
      for (const table of ["sessions", "limits", "agents", "searches", "approvals", "events", "push_subs", "oauth_grants"]) {
        this.db.run(`DELETE FROM ${table} WHERE user_id = ?`, userId);
      }
      // Finished deals stay readable for the other side, without this person's data.
      this.db.run(
        `UPDATE users SET email = ?, name = 'Deleted account', phone = '', address = '', password_hash = NULL, recovery_hash = NULL WHERE id = ?`,
        `${userId}@deleted.invalid`, userId,
      );
    });
  }

  reputation(userId: string) {
    const u = this.db.get(`SELECT deals_done, unpaid, stars_n, stars_sum FROM users WHERE id = ?`, userId)!;
    return {
      completedDeals: u.deals_done as number, ratings: u.stars_n as number, averageStars: u.stars_n ? Math.round((u.stars_sum / u.stars_n) * 10) / 10 : null,
      ...(u.unpaid ? { unpaidDeals: u.unpaid as number } : {}),
    };
  }

  // ---------------------------------------------------------------- limits

  limits(userId: string) {
    const l = this.db.get(`SELECT * FROM limits WHERE user_id = ?`, userId)!;
    return {
      maxDeal: major(l.max_deal), maxMonth: major(l.max_month), currency: l.currency as Currency,
      countries: JSON.parse(l.countries) as string[], autoAccept: Boolean(l.auto_accept), spentLast30Days: major(this.spent(userId, l.currency)),
    };
  }

  private spent(userId: string, currency: string) {
    return this.db.get(
      `SELECT COALESCE(SUM(amount - refunded), 0) AS s FROM deals WHERE buyer_id = ? AND currency = ? AND status NOT IN ('cancelled','refunded') AND created_at > ?`,
      userId, currency, this.now() - 30 * 86_400_000,
    )!.s as number;
  }

  /** Offers that are out and could become a deal at any moment. */
  private standing(userId: string, currency: string, exceptListing = "") {
    return this.db.get(
      `SELECT COALESCE(SUM(t.amount), 0) AS s FROM threads t JOIN listings l ON l.id = t.listing_id WHERE t.buyer_id = ? AND t.status = 'open' AND t.turn = 'seller' AND l.currency = ? AND l.id <> ?`,
      userId, currency, exceptListing)!.s as number;
  }

  /** Takes back offers the owner no longer stands behind. */
  private withdrawStanding(userId: string, which: (t: Row) => boolean) {
    for (const t of this.db.all(`SELECT t.*, l.currency FROM threads t JOIN listings l ON l.id = t.listing_id WHERE t.buyer_id = ? AND t.status = 'open' AND t.turn = 'seller' ORDER BY t.updated_at`, userId)) {
      if (which(t)) this.decline(ownerActs(userId), t.id);
    }
  }

  setLimits(userId: string, input: Row) {
    const now = this.limits(userId);
    const maxDeal = minor(input.maxDeal ?? input.maxSpend ?? now.maxDeal, "maxDeal");
    const maxMonth = minor(input.maxMonth ?? Math.max(now.maxMonth, major(maxDeal)), "maxMonth");
    if (maxMonth < maxDeal) fail(400, "month_below_deal", "The 30-day limit cannot be lower than the limit per deal.");
    const countries = Array.isArray(input.countries) ? [...new Set(input.countries.map((c: unknown) => countryOf(c, "countries")))] : now.countries;
    this.change(() => {
      this.db.run(
        `UPDATE limits SET max_deal = ?, max_month = ?, currency = ?, countries = ?, auto_accept = ? WHERE user_id = ?`,
        maxDeal, maxMonth, currencyOf(input.currency ?? now.currency), JSON.stringify(countries), (input.autoAccept ?? now.autoAccept) ? 1 : 0, userId,
      );
      if (maxDeal < minor(now.maxDeal) || maxMonth < minor(now.maxMonth)) {
        let total = this.spent(userId, now.currency);
        this.withdrawStanding(userId, (t) => {
          if (t.currency !== now.currency) return false;
          const over = t.amount > maxDeal || total + t.amount > maxMonth;
          if (!over) total += t.amount;
          return over;
        });
      }
      this.touch(userId);
    });
    return this.limits(userId);
  }

  /** Why the owner has to say yes before this agent may commit to buying at `amount`. */
  private buyReasons(userId: string, amount: number, listing: Row): Reason[] {
    const l = this.db.get(`SELECT * FROM limits WHERE user_id = ?`, userId)!;
    const reasons: Reason[] = [];
    if (listing.currency !== l.currency) reasons.push("other_currency");
    else {
      if (amount > l.max_deal) reasons.push("over_deal_limit");
      if (this.spent(userId, l.currency) + this.standing(userId, l.currency, listing.id) + amount > l.max_month) reasons.push("over_month_limit");
    }
    const countries = JSON.parse(l.countries) as string[];
    if (countries.length && !countries.includes(listing.country)) reasons.push("country_not_allowed");
    return reasons;
  }

  // ---------------------------------------------------------------- agents

  connectAgent(userId: string, name: unknown, kind = "token", clientId: string | null = null) {
    this.user(userId);
    const clean = text(name, "agent name", 40, true);
    const active = this.db.get(`SELECT COUNT(*) AS n FROM agents WHERE user_id = ? AND revoked_at IS NULL`, userId)!.n;
    if (active >= RULES.maxAgents) fail(409, "too_many_agents", `You can connect at most ${RULES.maxAgents} agents. Disconnect one first.`);
    const token = newToken("amp_");
    const id = newId("agt");
    this.change(() => {
      this.db.run(
        `INSERT INTO agents (id, user_id, name, kind, client_id, token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        id, userId, clean, kind, clientId, kind === "token" ? sha256(token) : null, this.now(),
      );
      this.touch(userId, "agent_connected");
    });
    return { id, name: clean, token };
  }

  revokeAgent(userId: string, agentId: string) {
    const agent = this.db.get(`SELECT id, name FROM agents WHERE id = ? AND user_id = ?`, agentId, userId);
    if (!agent) fail(404, "agent_not_found", "Agent not found.");
    this.change(() => {
      this.withdrawStanding(userId, (t) => this.db.get(`SELECT agent_name AS n FROM moves WHERE thread_id = ? AND side = 'buyer' AND amount IS NOT NULL ORDER BY id DESC LIMIT 1`, t.id)?.n === agent.name);
      this.db.run(`UPDATE agents SET revoked_at = COALESCE(revoked_at, ?), token_hash = NULL, legacy_hash = NULL WHERE id = ?`, this.now(), agentId);
      this.db.run(`DELETE FROM oauth_grants WHERE agent_id = ?`, agentId);
      this.touch(userId);
    });
  }

  agentFromToken(token: string, name = ""): Agent {
    const unauthorized = () => fail(401, "agent_unknown", "This agent is unknown or was disconnected. Ask your owner to connect it again.");
    if (!token) return unauthorized();
    const now = this.now();
    let agent = this.db.get(`SELECT * FROM agents WHERE token_hash = ? AND revoked_at IS NULL`, sha256(token));
    if (!agent) {
      const grant = this.db.get(`SELECT agent_id FROM oauth_grants WHERE hash = ? AND kind = 'access' AND expires_at > ?`, sha256(token), now);
      if (grant) agent = this.db.get(`SELECT * FROM agents WHERE id = ? AND revoked_at IS NULL`, grant.agent_id);
    }
    if (!agent && name && /^[0-9a-f]{48}$/.test(token)) {
      // Tokens from the first version were salted; move them to the indexed form on first use.
      agent = this.db.all(`SELECT * FROM agents WHERE legacy_hash IS NOT NULL AND name = ? AND revoked_at IS NULL LIMIT 200`, name)
        .find((row) => checkPassword(token, row.legacy_hash));
      if (agent) this.db.run(`UPDATE agents SET token_hash = ?, legacy_hash = NULL WHERE id = ?`, sha256(token), agent.id);
    }
    if (!agent) return unauthorized();
    if (now - (agent.last_seen_at ?? 0) > 60_000) this.db.run(`UPDATE agents SET last_seen_at = ? WHERE id = ?`, now, agent.id);
    return { id: agent.id, user_id: agent.user_id, name: agent.name };
  }

  /** A repeated request with the same key gets the first answer instead of doing the work twice. */
  once<T>(agent: Agent, key: string | null | undefined, action: string, fn: () => T): T {
    if (!key) return fn();
    if (key.length > 200) fail(400, "bad_idempotency_key", "The idempotency key is too long.");
    const seen = this.db.get(`SELECT action, response FROM idempotency WHERE agent_id = ? AND key = ?`, agent.id, key);
    if (seen) {
      if (seen.action !== action) fail(409, "idempotency_reused", "This idempotency key was already used for a different request.");
      return JSON.parse(seen.response);
    }
    return this.change(() => {
      const result = fn();
      this.db.run(`INSERT INTO idempotency (agent_id, key, action, response, at) VALUES (?, ?, ?, ?, ?)`, agent.id, key, action, JSON.stringify(result), this.now());
      return result;
    });
  }

  // ---------------------------------------------------------------- listings

  listing(id: string, viewerId: string): Row {
    const row = this.db.get(`SELECT * FROM listings WHERE id = ?`, id);
    if (!row || row.realm !== this.user(viewerId).realm) fail(404, "listing_not_found", "Listing not found.");
    return row;
  }

  listingView(l: Row, viewerId: string | null) {
    const mine = viewerId === l.seller_id;
    const seller = this.db.get(`SELECT id, name FROM users WHERE id = ?`, l.seller_id)!;
    return {
      id: l.id as string, title: l.title as string, description: l.description as string, category: l.category as string, condition: l.condition as string,
      price: major(l.price), currency: l.currency as string, location: l.location as string, country: l.country as string,
      handover: l.handover as Handover, shipsTo: JSON.parse(l.ships_to) as string[], status: l.status as string,
      photos: this.photosOf(l),
      seller: { name: firstName(seller.name), ...this.reputation(seller.id) },
      listedAt: iso(l.created_at), expiresAt: iso(l.expires_at),
      ...(mine ? { yours: true, minPrice: major(l.floor), agent: l.agent_name as string } : {}),
    };
  }

  private photosOf(l: Row): string[] {
    if (l.sample) return [`/practice/${l.sample}.jpg`];
    return this.db.all(`SELECT id FROM photos WHERE listing_id = ? ORDER BY pos, created_at`, l.id).map((p) => `/photos/${p.id}`);
  }

  private listingFields(input: Row, current?: Row) {
    const pick = (key: string, old: unknown) => (input[key] === undefined || input[key] === null ? old : input[key]);
    const price = input.price == null && current ? current.price : minor(input.price, "price");
    const floor = input.minPrice == null ? (current ? Math.min(current.floor, price) : price) : minor(input.minPrice, "minPrice");
    if (floor > price) fail(400, "floor_above_price", "The minimum price cannot be above the asking price.");
    const handover = String(pick("handover", current?.handover) ?? "pickup") as Handover;
    if (!HANDOVERS.includes(handover)) fail(400, "bad_handover", "handover must be pickup, shipping or both.");
    const shipsRaw = pick("shipsTo", current ? JSON.parse(current.ships_to) : []);
    const country = countryOf(pick("country", current?.country));
    let ships = Array.isArray(shipsRaw) ? [...new Set(shipsRaw.slice(0, 60).map((c) => countryOf(c, "shipsTo")))] : [];
    if (handover === "pickup") ships = [];
    else if (!ships.length) ships = [country];
    return {
      title: text(pick("title", current?.title), "title", 120, true),
      description: text(pick("description", current?.description), "description", 4000),
      category: normalCategory(String(pick("category", current?.category) ?? "other")),
      condition: normalCondition(String(pick("condition", current?.condition) ?? "good")),
      location: text(pick("location", current?.location), "location", 80, true),
      currency: current ? current.currency : currencyOf(input.currency),
      price, floor, handover, country, ships: JSON.stringify(ships),
    };
  }

  createListing(agent: Agent, input: Row) {
    const user = this.user(agent.user_id);
    const f = this.listingFields(input);
    const open = this.db.get(`SELECT COUNT(*) AS n FROM listings WHERE seller_id = ? AND status = 'open'`, user.id)!.n;
    if (open >= RULES.maxOpenListings) fail(409, "too_many_listings", `At most ${RULES.maxOpenListings} open listings per person.`);
    const today = this.db.get(`SELECT COUNT(*) AS n FROM listings WHERE seller_id = ? AND created_at > ?`, user.id, this.now() - 86_400_000)!.n;
    if (today >= RULES.maxListingsPerDay) fail(429, "too_many_listings", `At most ${RULES.maxListingsPerDay} new listings per day.`);
    const id = newId("lst");
    const now = this.now();
    return this.change(() => {
      this.db.run(
        `INSERT INTO listings (id, seller_id, agent_name, title, category, condition, price, floor, currency, location, country, handover, ships_to, description, realm, created_at, updated_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, user.id, agent.name, f.title, f.category, f.condition, f.price, f.floor, f.currency, f.location, f.country, f.handover, f.ships, f.description,
        user.realm, now, now, now + RULES.listingTtl,
      );
      const row = this.db.get(`SELECT * FROM listings WHERE id = ?`, id)!;
      this.index(row);
      this.matchSearches(row);
      this.touch(user.id);
      return this.listingView(row, user.id);
    });
  }

  updateListing(agent: Agent, id: string, input: Row) {
    const l = this.ownListing(agent.user_id, id);
    if (!["open", "expired", "withdrawn"].includes(l.status)) fail(409, "listing_not_editable", "This item is reserved or sold and cannot be changed.");
    const f = this.listingFields(input, l);
    const now = this.now();
    if (!isOwner(agent) && (f.floor < l.floor || f.price < l.floor)) {
      fail(403, "owner_only", `Only your owner can go below the lowest price of ${major(l.floor)} ${l.currency}. Ask them to change it on the control page under Items.`);
    }
    const same = (["title", "description", "category", "condition", "location", "country", "handover"] as const).every((k) => f[k] === l[k]) && f.ships === l.ships_to;
    if (!same) this.assertNobodyDecides(l);
    return this.change(() => {
      this.db.run(
        `UPDATE listings SET title = ?, category = ?, condition = ?, price = ?, floor = ?, location = ?, country = ?, handover = ?, ships_to = ?, description = ?, updated_at = ?,
          status = CASE WHEN ? THEN 'open' ELSE status END, expires_at = CASE WHEN ? THEN ? ELSE expires_at END WHERE id = ?`,
        f.title, f.category, f.condition, f.price, f.floor, f.location, f.country, f.handover, f.ships, f.description, now,
        input.relist ? 1 : 0, input.relist ? 1 : 0, now + RULES.listingTtl, id,
      );
      const row = this.db.get(`SELECT * FROM listings WHERE id = ?`, id)!;
      this.index(row);
      this.db.run(`UPDATE approvals SET status = 'superseded' WHERE listing_id = ? AND thread_id IS NULL AND status = 'waiting' AND (? OR amount > ?)`, id, same ? 0 : 1, f.price);
      // Nobody pays more than the asking price: higher prices on the table become the new one.
      for (const t of this.db.all(`SELECT * FROM threads WHERE listing_id = ? AND status = 'open' AND amount > ?`, id, f.price)) this.setOffer(t, row, "seller", "counter", f.price, "", agent.name);
      if (row.status === "open") this.matchSearches(row);
      this.touch(l.seller_id);
      return this.listingView(row, l.seller_id);
    });
  }

  withdrawListing(userId: string, id: string) {
    const l = this.ownListing(userId, id);
    if (l.status === "reserved") fail(409, "listing_reserved", "There is a running deal on this item. Cancel the deal first.");
    if (l.status === "sold") fail(409, "listing_not_editable", "This item is already sold.");
    return this.change(() => {
      this.closeListing(l, "withdrawn");
      return this.listingView({ ...l, status: "withdrawn" }, userId);
    });
  }

  /** While offers are running, both sides must be able to rely on what the item is. */
  private assertNobodyDecides(l: Row) {
    if (["reserved", "sold"].includes(l.status)) fail(409, "listing_not_editable", "This item is reserved or sold and cannot be changed.");
    if (this.db.get(`SELECT 1 FROM threads WHERE listing_id = ? AND status = 'open' AND amount IS NOT NULL`, l.id)) {
      fail(409, "offers_running", "There are offers on this item. Until they end you can only change prices and add photos.");
    }
  }

  private ownListing(userId: string, id: string) {
    const l = this.db.get(`SELECT * FROM listings WHERE id = ? AND seller_id = ?`, id, userId);
    return l ?? fail(404, "listing_not_found", "You have no listing with this id.");
  }

  private closeListing(l: Row, status: "withdrawn" | "sold" | "expired") {
    this.db.run(`UPDATE listings SET status = ?, updated_at = ? WHERE id = ?`, status, this.now(), l.id);
    this.db.run(`DELETE FROM listings_fts WHERE rowid = ?`, l.n);
    this.db.run(`UPDATE approvals SET status = 'superseded' WHERE listing_id = ? AND status = 'waiting'`, l.id);
    for (const t of this.db.all(`SELECT * FROM threads WHERE listing_id = ? AND status = 'open'`, l.id)) {
      this.db.run(`UPDATE threads SET status = 'closed', turn = NULL, updated_at = ? WHERE id = ?`, this.now(), t.id);
      this.supersede(t.id);
      this.emit(t.buyer_id, status === "sold" ? "listing_sold" : "listing_gone", { listingId: l.id, threadId: t.id, title: l.title });
    }
    this.touch(l.seller_id);
  }

  private index(l: Row) {
    this.db.run(`DELETE FROM listings_fts WHERE rowid = ?`, l.n);
    if (l.status === "open") this.db.run(`INSERT INTO listings_fts (rowid, title, description, category) VALUES (?, ?, ?, ?)`, l.n, l.title, l.description, l.category);
  }

  searchListings(userId: string, q: Row) {
    const user = this.user(userId);
    const limit = Math.min(Math.max(Number(q.limit) || 20, 1), 50);
    const offset = Math.min(Math.max(Number.parseInt(String(q.cursor ?? "0"), 10) || 0, 0), 5000);
    const where = [`l.realm = ?`, `l.status = 'open'`];
    const args: any[] = [user.realm];
    if (q.category) { where.push(`l.category = ?`); args.push(String(q.category).toLowerCase()); }
    if (q.condition) { where.push(`l.condition = ?`); args.push(normalCondition(String(q.condition))); }
    if (q.country) { where.push(`l.country = ?`); args.push(countryOf(q.country)); }
    if (q.currency) { where.push(`l.currency = ?`); args.push(currencyOf(q.currency)); }
    if (q.minPrice != null && q.minPrice !== "") { where.push(`l.price >= ?`); args.push(minor(q.minPrice, "minPrice")); }
    if (q.maxPrice != null && q.maxPrice !== "") { where.push(`l.price <= ?`); args.push(minor(q.maxPrice, "maxPrice")); }
    if (q.shipsTo) {
      const c = countryOf(q.shipsTo, "shipsTo");
      where.push(`(l.country = ? OR EXISTS (SELECT 1 FROM json_each(l.ships_to) WHERE value = ?))`);
      args.push(c, c);
    }
    const order = { price_asc: "l.price ASC, l.n DESC", price_desc: "l.price DESC, l.n DESC", newest: "l.n DESC" }[String(q.sort ?? "")];
    const run = (match: string | null) =>
      match === null
        ? this.db.all(`SELECT l.* FROM listings l WHERE ${where.join(" AND ")} ORDER BY ${order ?? "l.n DESC"} LIMIT ? OFFSET ?`, ...args, limit + 1, offset)
        : this.db.all(
            `SELECT l.* FROM listings_fts f JOIN listings l ON l.n = f.rowid WHERE listings_fts MATCH ? AND ${where.join(" AND ")} ORDER BY ${order ?? "bm25(listings_fts, 6, 1, 2), l.n DESC"} LIMIT ? OFFSET ?`,
            match, ...args, limit + 1, offset,
          );
    const words = ftsWords(String(q.q ?? ""));
    let rows = words.length ? run(words.join(" AND ")) : String(q.q ?? "").trim() ? [] : run(null);
    let loose = false;
    if (!rows.length && words.length > 1 && !offset) { rows = run(words.join(" OR ")); loose = rows.length > 0; }
    const more = rows.length > limit;
    return {
      listings: rows.slice(0, limit).map((l) => this.listingView(l, userId)),
      nextCursor: more ? String(offset + limit) : null,
      ...(loose ? { note: "No listing matches every word. These match some of them." } : {}),
    };
  }

  /** What similar things sold for and are offered for, so an agent does not guess. */
  priceCheck(userId: string, q: Row) {
    const user = this.user(userId);
    const words = ftsWords(text(q.q, "q", 120, true));
    if (!words.length) fail(400, "missing_field", "q is required.");
    const currency = currencyOf(q.currency);
    const like = words.map(() => `(l.title LIKE ?)`).join(" AND ");
    const patterns = ftsRaw(String(q.q)).map((w) => `%${w.slice(0, 12)}%`);
    const cat = q.category ? ` AND l.category = '${normalCategory(String(q.category))}'` : "";
    const sold = this.db.all(
      `SELECT d.amount AS a FROM deals d JOIN listings l ON l.id = d.listing_id WHERE d.status = 'completed' AND d.refunded = 0 AND d.currency = ? AND l.realm = ? AND ${like}${cat} ORDER BY d.amount LIMIT 500`,
      currency, user.realm, ...patterns).map((r) => r.a as number);
    const asked = this.db.all(
      `SELECT l.price AS a FROM listings l WHERE l.status = 'open' AND l.currency = ? AND l.realm = ? AND ${like}${cat} ORDER BY l.price LIMIT 500`,
      currency, user.realm, ...patterns).map((r) => r.a as number);
    const stats = (v: number[]) => (v.length ? { count: v.length, lowest: major(v[0]), median: major(median(v)), highest: major(v[v.length - 1]) } : { count: 0 });
    return {
      query: String(q.q), currency, sold: stats(sold), currentlyAsked: stats(asked),
      note: sold.length < 3 ? "Fewer than 3 sales here, so this is weak evidence. Check other sources before you advise your owner." : "Based on completed deals on this marketplace.",
    };
  }

  // ---------------------------------------------------------------- photos

  addPhoto(userId: string, listingId: string, bytes: Uint8Array) {
    const l = this.ownListing(userId, listingId);
    if (["reserved", "sold"].includes(l.status)) fail(409, "listing_not_editable", "This item is reserved or sold and cannot be changed.");
    const mime = sniffImage(bytes) ?? fail(415, "bad_photo", "Photos must be JPEG, PNG or WebP.");
    if (bytes.length > RULES.maxPhotoBytes) fail(413, "photo_too_big", "A photo can have at most 3 MB.");
    const count = this.db.get(`SELECT COUNT(*) AS n, MAX(pos) AS last FROM photos WHERE listing_id = ?`, listingId)!;
    if (count.n >= RULES.maxPhotos) fail(409, "too_many_photos", `At most ${RULES.maxPhotos} photos per listing.`);
    const clean = stripMetadata(bytes, mime);
    const owner = this.user(userId);
    if (owner.photo_bytes + clean.length > (owner.realm ? RULES.maxPhotoBytesPractice : RULES.maxPhotoBytesPerPerson)) fail(409, "photo_space", "Your space for photos is used up. Remove some first.");
    if (this.photoBytesTotal() + clean.length > RULES.maxPhotoBytesTotal) fail(503, "photo_space", "There is no space for more photos right now.");
    const id = newId("pho");
    this.change(() => {
      this.storePhoto(id, userId, listingId, (count.last ?? -1) + 1, mime, clean);
      this.touch(l.seller_id);
    });
    return { id, url: `/photos/${id}` };
  }

  private photoBytesTotal() {
    return Number(this.db.get(`SELECT value FROM meta WHERE key = 'photo_bytes'`)?.value ?? 0);
  }
  private countPhotoBytes(userId: string, change: number) {
    this.db.run(`UPDATE users SET photo_bytes = MAX(0, photo_bytes + ?) WHERE id = ?`, change, userId);
    this.db.run(`INSERT INTO meta (key, value) VALUES ('photo_bytes', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, String(Math.max(0, this.photoBytesTotal() + change)));
  }

  storePhoto(id: string, userId: string, listingId: string | null, pos: number, mime: string, bytes: Uint8Array) {
    this.db.run(`INSERT INTO photos (id, user_id, listing_id, pos, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`, id, userId, listingId, pos, mime, bytes.length, this.now());
    this.countPhotoBytes(userId, bytes.length);
    const step = 1_000_000;
    for (let i = 0, seq = 0; i < bytes.length; i += step, seq++) {
      this.db.run(`INSERT INTO photo_chunks (photo_id, seq, bytes) VALUES (?, ?, ?)`, id, seq, bytes.slice(i, i + step));
    }
  }

  removePhoto(userId: string, photoId: string) {
    const p = this.db.get(`SELECT * FROM photos WHERE id = ? AND user_id = ?`, photoId, userId);
    if (!p) fail(404, "photo_not_found", "Photo not found.");
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, p.listing_id);
    if (l) this.assertNobodyDecides(l);
    this.change(() => {
      this.countPhotoBytes(userId, -p.size);
      this.db.run(`DELETE FROM photo_chunks WHERE photo_id = ?`, photoId);
      this.db.run(`DELETE FROM photos WHERE id = ?`, photoId);
      this.touch(userId);
    });
  }

  makeCover(userId: string, photoId: string) {
    const p = this.db.get(`SELECT * FROM photos WHERE id = ? AND user_id = ?`, photoId, userId);
    if (!p) fail(404, "photo_not_found", "Photo not found.");
    const first = this.db.get(`SELECT MIN(pos) AS m FROM photos WHERE listing_id = ?`, p.listing_id)!.m;
    this.change(() => {
      this.db.run(`UPDATE photos SET pos = ? WHERE id = ?`, first - 1, photoId);
      this.touch(userId);
    });
  }

  private dropPhotos(listingId: string) {
    for (const p of this.db.all(`SELECT user_id, SUM(size) AS s FROM photos WHERE listing_id = ? GROUP BY user_id`, listingId)) this.countPhotoBytes(p.user_id, -p.s);
    this.db.run(`DELETE FROM photo_chunks WHERE photo_id IN (SELECT id FROM photos WHERE listing_id = ?)`, listingId);
    this.db.run(`DELETE FROM photos WHERE listing_id = ?`, listingId);
  }

  /** Photos of items that were taken down are only for their owner. */
  photo(id: string, viewer?: () => string) {
    const p = this.db.get(`SELECT p.*, l.status FROM photos p LEFT JOIN listings l ON l.id = p.listing_id WHERE p.id = ?`, id);
    if (p && ["withdrawn", "expired"].includes(p.status) && viewer?.() !== p.user_id) fail(404, "photo_not_found", "Photo not found.");
    if (!p) fail(404, "photo_not_found", "Photo not found.");
    const out = new Uint8Array(p.size);
    let at = 0;
    for (const c of this.db.all(`SELECT bytes FROM photo_chunks WHERE photo_id = ? ORDER BY seq`, id)) {
      const part = new Uint8Array(c.bytes as ArrayBuffer);
      out.set(part, at);
      at += part.length;
    }
    return { mime: p.mime as string, bytes: out };
  }

  // ---------------------------------------------------------------- standing searches

  saveSearch(agent: Agent, input: Row) {
    const user = this.user(agent.user_id);
    const q = text(input.q, "q", 120, true);
    if (!ftsWords(q).length) fail(400, "missing_field", "q needs at least one word.");
    const n = this.db.get(`SELECT COUNT(*) AS n FROM searches WHERE user_id = ?`, user.id)!.n;
    if (n >= RULES.maxSearches) fail(409, "too_many_searches", `At most ${RULES.maxSearches} standing searches.`);
    const row = {
      id: newId("req"), user_id: user.id, agent_name: agent.name, q,
      max_price: input.maxPrice == null ? null : minor(input.maxPrice, "maxPrice"),
      currency: input.currency ? currencyOf(input.currency) : input.maxPrice != null ? "EUR" : null,
      category: input.category ? normalCategory(String(input.category)) : null,
      ships_to: input.shipsTo ? countryOf(input.shipsTo, "shipsTo") : null, realm: user.realm, created_at: this.now(),
    };
    return this.change(() => {
      this.db.run(
        `INSERT INTO searches (id, user_id, agent_name, q, max_price, currency, category, ships_to, realm, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        row.id, row.user_id, row.agent_name, row.q, row.max_price, row.currency, row.category, row.ships_to, row.realm, row.created_at,
      );
      for (const l of this.db.all(`SELECT * FROM listings WHERE realm = ? AND status = 'open' ORDER BY n DESC LIMIT 2000`, user.realm)) {
        if (this.matches(row, l)) this.db.run(`INSERT OR IGNORE INTO search_matches (search_id, listing_id, at) VALUES (?, ?, ?)`, row.id, l.id, this.now());
      }
      this.touch(user.id);
      return this.searchView(row);
    });
  }

  searches(userId: string) {
    return this.db.all(`SELECT * FROM searches WHERE user_id = ? ORDER BY created_at DESC`, userId).map((s) => this.searchView(s));
  }

  getSearch(userId: string, id: string) {
    const s = this.db.get(`SELECT * FROM searches WHERE id = ? AND user_id = ?`, id, userId);
    if (!s) fail(404, "search_not_found", "Standing search not found.");
    return this.searchView(s);
  }

  deleteSearch(userId: string, id: string) {
    this.getSearch(userId, id);
    this.change(() => {
      this.db.run(`DELETE FROM searches WHERE id = ?`, id);
      this.db.run(`DELETE FROM search_matches WHERE search_id = ?`, id);
      this.touch(userId);
    });
    return { deleted: true };
  }

  private searchView(s: Row) {
    const listings = this.db.all(
      `SELECT l.* FROM search_matches m JOIN listings l ON l.id = m.listing_id WHERE m.search_id = ? AND l.status = 'open' ORDER BY m.at DESC, l.n DESC LIMIT 30`, s.id);
    return {
      id: s.id as string, q: s.q as string, maxPrice: s.max_price == null ? null : major(s.max_price), currency: s.currency as string | null,
      category: s.category as string | null, shipsTo: s.ships_to as string | null, createdAt: iso(s.created_at),
      listings: listings.map((l) => this.listingView(l, s.user_id)),
    };
  }

  private matches(s: Row, l: Row) {
    if (l.seller_id === s.user_id || l.realm !== s.realm) return false;
    if (s.category && l.category !== s.category) return false;
    if (s.currency && l.currency !== s.currency) return false;
    if (s.max_price != null && l.price > s.max_price) return false;
    if (s.ships_to && l.country !== s.ships_to && !JSON.parse(l.ships_to).includes(s.ships_to)) return false;
    const words = fold(`${l.title} ${l.description} ${l.category}`).split(/[^\p{L}\p{N}]+/u);
    return ftsRaw(s.q).every((w) => words.some((x) => x.startsWith(fold(w))));
  }

  private matchSearches(l: Row) {
    for (const s of this.db.all(`SELECT * FROM searches WHERE realm = ?`, l.realm)) {
      if (!this.matches(s, l) || this.db.get(`SELECT 1 FROM search_matches WHERE search_id = ? AND listing_id = ?`, s.id, l.id)) continue;
      this.db.run(`INSERT INTO search_matches (search_id, listing_id, at) VALUES (?, ?, ?)`, s.id, l.id, this.now());
      this.emit(s.user_id, "search_match", { listingId: l.id, searchId: s.id, title: l.title, amount: major(l.price), currency: l.currency, q: s.q });
    }
  }

  // ---------------------------------------------------------------- negotiation

  thread(id: string): Row {
    return this.db.get(`SELECT * FROM threads WHERE id = ?`, id) ?? fail(404, "thread_not_found", "Negotiation not found.");
  }

  private myThread(userId: string, id: string): { t: Row; side: Side; l: Row } {
    const t = this.thread(id);
    if (t.buyer_id !== userId && t.seller_id !== userId) fail(404, "thread_not_found", "Negotiation not found.");
    return { t, side: t.buyer_id === userId ? "buyer" : "seller", l: this.db.get(`SELECT * FROM listings WHERE id = ?`, t.listing_id)! };
  }

  private assertLive(t: Row, l: Row) {
    if (t.status !== "open") fail(409, "thread_closed", `This negotiation is ${t.status}.`, { status: t.status });
    if (l.status === "reserved") fail(409, "listing_reserved", "Someone else has a deal on this item. It opens again if that deal falls through.");
    if (l.status !== "open") fail(409, "listing_closed", "This item is no longer for sale.");
  }

  threadView(t: Row, viewerId: string) {
    const side: Side = t.buyer_id === viewerId ? "buyer" : "seller";
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, t.listing_id)!;
    const other = this.db.get(`SELECT name FROM users WHERE id = ?`, side === "buyer" ? t.seller_id : t.buyer_id)!;
    const moves = this.db.all(`SELECT * FROM moves WHERE thread_id = ? ORDER BY id`, t.id);
    return {
      id: t.id as string, status: t.status as string, role: side, listingId: l.id as string, title: l.title as string,
      photo: this.cover(l), category: l.category as string, askingPrice: major(l.price), currency: l.currency as string, item: this.facts(l),
      currentOffer: t.amount == null ? null : major(t.amount), yourTurn: t.status === "open" && t.turn === side,
      with: { name: firstName(other.name), ...this.reputation(side === "buyer" ? t.seller_id : t.buyer_id) },
      ...(side === "seller" ? { minPrice: major(l.floor), belowMinimum: t.amount != null && t.amount < l.floor } : {}),
      expiresAt: iso(t.status === "open" ? t.expires_at : null), startedAt: iso(t.created_at), updatedAt: iso(t.updated_at),
      moves: moves.map((m) => ({
        by: (m.side === side ? "you" : "them") as "you" | "them", kind: m.kind as string, amount: m.amount == null ? null : major(m.amount),
        message: m.message as string, agent: m.agent_name as string, at: iso(m.at),
      })),
    };
  }

  private cover(l: Row): string | null {
    return this.photosOf(l)[0] ?? null;
  }

  /** What someone needs to know about the thing itself before deciding. */
  private facts(l: Row) {
    return { condition: l.condition as string, handover: l.handover as Handover, location: l.location as string, country: l.country as string, description: l.description as string, photos: this.photosOf(l) };
  }

  negotiations(userId: string, status?: string) {
    const filter = status === "open" ? ` AND status = 'open'` : "";
    return this.db.all(`SELECT * FROM threads WHERE (buyer_id = ?1 OR seller_id = ?1)${filter} ORDER BY updated_at DESC LIMIT 100`, userId).map((t) => this.threadView(t, userId));
  }

  negotiation(userId: string, id: string) {
    return this.threadView(this.myThread(userId, id).t, userId);
  }

  askSeller(agent: Agent, listingId: string, message: unknown) {
    const l = this.listing(listingId, agent.user_id);
    if (l.seller_id === agent.user_id) fail(400, "own_listing", "This is your owner's own listing.");
    const clean = text(message, "message", 600, true);
    const open = this.openThread(listingId, agent.user_id);
    if (open) return this.sendMessage(agent, open.id, clean);
    if (l.status !== "open") this.assertLive({ status: "open" }, l);
    const before = this.db.get(`SELECT COUNT(*) AS n FROM threads WHERE listing_id = ? AND buyer_id = ?`, l.id, agent.user_id)!.n;
    if (before >= RULES.maxOffersPerListing) fail(429, "too_many_messages", "You already asked about this item often enough.");
    return this.change(() => {
      const t = this.newThread(l, agent.user_id);
      this.move(t.id, "buyer", "message", null, clean, agent.name);
      this.emit(l.seller_id, "message_received", { ...this.ref(t, l), text: clean });
      this.touch(agent.user_id);
      return this.threadView(this.thread(t.id), agent.user_id);
    });
  }

  sendMessage(agent: Agent, threadId: string, message: unknown) {
    const { t, side, l } = this.myThread(agent.user_id, threadId);
    if (t.status !== "open" && t.status !== "agreed") fail(409, "thread_closed", `This negotiation is ${t.status}.`);
    const clean = text(message, "message", 600, true);
    const n = this.db.get(
      `SELECT COUNT(*) AS n FROM moves m JOIN threads x ON x.id = m.thread_id WHERE x.listing_id = ? AND x.buyer_id = ? AND m.side = ? AND m.kind = 'message'`, t.listing_id, t.buyer_id, side)!.n;
    if (n >= RULES.maxMessagesPerThread) fail(429, "too_many_messages", "Message limit for this negotiation reached.");
    return this.change(() => {
      this.move(t.id, side, "message", null, clean, agent.name);
      const other = side === "buyer" ? t.seller_id : t.buyer_id;
      this.db.run(`UPDATE threads SET updated_at = ? WHERE id = ?`, this.now(), t.id);
      this.emit(other, "message_received", { ...this.ref(t, l), text: clean });
      this.touch(agent.user_id);
      return this.threadView(this.thread(t.id), agent.user_id);
    });
  }

  makeOffer(agent: Agent, listingId: string, amountIn: unknown, messageIn?: unknown) {
    const l = this.listing(listingId, agent.user_id);
    if (l.seller_id === agent.user_id) fail(400, "own_listing", "This is your owner's own listing.");
    const amount = minor(amountIn);
    const message = text(messageIn, "message", 600);
    const open = this.openThread(listingId, agent.user_id);
    this.assertLive(open ?? { status: "open" }, l);
    if (open && open.amount != null) {
      fail(409, "thread_exists", "You already negotiate on this item. Use the counter action there.", { negotiationId: open.id, yourTurn: open.turn === "buyer" });
    }
    if (amount > l.price) fail(400, "above_asking", `The asking price is ${major(l.price)} ${l.currency}. There is no reason to offer more.`);
    this.assertOffersLeft(listingId, agent.user_id);
    const unpaid = this.db.get(`SELECT COUNT(*) AS n FROM deals WHERE buyer_id = ? AND listing_id = ? AND closed_reason IN ('not_paid', 'cancelled_by_buyer')`, agent.user_id, listingId)!.n;
    if (unpaid >= RULES.maxUnpaidPerListing) fail(403, "too_often_unpaid", "Your owner agreed to buy this item before and did not pay. No more offers on it.");
    const reasons = isOwner(agent) ? [] : this.buyReasons(agent.user_id, amount, l);
    if (reasons.length) return this.askOwner(agent, "offer", l, open ?? null, amount, message, reasons);
    return this.placeOffer(agent.user_id, agent.name, l, open ?? null, amount, message);
  }

  private placeOffer(userId: string, agentName: string, l: Row, open: Row | null, amount: number, message: string) {
    return this.change(() => {
      const t = open ?? this.newThread(l, userId);
      this.setOffer(t, l, "buyer", "offer", amount, message, agentName);
      const auto = this.db.get(`SELECT auto_accept FROM limits WHERE user_id = ?`, l.seller_id)?.auto_accept;
      if (auto && amount >= l.price && amount >= l.floor) {
        this.openDeal(this.thread(t.id), l, "seller", l.agent_name);
      }
      return this.threadView(this.thread(t.id), userId);
    });
  }

  counter(agent: Agent, threadId: string, amountIn: unknown, messageIn?: unknown) {
    const { t, side, l } = this.myThread(agent.user_id, threadId);
    this.assertLive(t, l);
    if (t.amount == null) {
      if (side === "buyer") return this.makeOffer(agent, l.id, amountIn, messageIn);
      fail(409, "no_offer_yet", "The buyer has not made an offer yet. Answer with a message.");
    }
    if (t.turn !== side) fail(409, "not_your_turn", "The other side has to answer first.");
    const amount = minor(amountIn);
    const message = text(messageIn, "message", 600);
    if (side === "seller" && amount <= t.amount) fail(409, "accept_instead", `The buyer already offers ${major(t.amount)} ${l.currency}. Accept it instead of asking for less.`);
    if (side === "buyer" && amount >= t.amount) fail(409, "accept_instead", `The seller already agrees to ${major(t.amount)} ${l.currency}. Accept it instead of paying more.`);
    if (amount > l.price) fail(400, "above_asking", "A counteroffer cannot be above the asking price.");
    let reasons: Reason[] = [];
    if (side === "buyer") {
      this.assertOffersLeft(l.id, agent.user_id);
      reasons = this.buyReasons(agent.user_id, amount, l);
    } else if (amount < l.floor) reasons = ["below_floor"];
    if (isOwner(agent)) reasons = [];
    if (reasons.length) return this.askOwner(agent, "counter", l, t, amount, message, reasons);
    return this.change(() => {
      this.setOffer(t, l, side, "counter", amount, message, agent.name);
      return this.threadView(this.thread(t.id), agent.user_id);
    });
  }

  /** `expected` protects against accepting a price the agent has not seen. */
  accept(agent: Agent, threadId: string, expected?: unknown) {
    const { t, side, l } = this.myThread(agent.user_id, threadId);
    this.assertLive(t, l);
    if (t.amount == null) fail(409, "no_offer_yet", "There is no offer to accept yet.");
    if (t.turn !== side) fail(409, "not_your_turn", "This is your own offer. Only the other side can accept it.");
    if (expected != null && minor(expected) !== t.amount) {
      fail(409, "price_changed", `The current offer is ${major(t.amount)} ${l.currency}.`, { currentOffer: major(t.amount) });
    }
    const reasons: Reason[] = side === "buyer" ? this.buyReasons(agent.user_id, t.amount, l) : t.amount < l.floor ? ["below_floor"] : [];
    const auto = this.db.get(`SELECT auto_accept FROM limits WHERE user_id = ?`, agent.user_id)!.auto_accept;
    if (!auto && !reasons.length) reasons.push("accept_needs_ok");
    if (reasons.length) return this.askOwner(agent, "accept", l, t, t.amount, "", reasons);
    return this.change(() => this.dealView(this.openDeal(t, l, side, agent.name), agent.user_id));
  }

  decline(agent: Agent, threadId: string, messageIn?: unknown) {
    const { t, side, l } = this.myThread(agent.user_id, threadId);
    if (t.status !== "open") fail(409, "thread_closed", `This negotiation is ${t.status}.`);
    const message = text(messageIn, "message", 600);
    const status = t.amount != null && t.turn === side ? "declined" : "withdrawn";
    return this.change(() => {
      this.move(t.id, side, status, null, message, agent.name);
      this.db.run(`UPDATE threads SET status = ?, turn = NULL, version = version + 1, updated_at = ? WHERE id = ?`, status, this.now(), t.id);
      this.supersede(t.id);
      this.emit(side === "buyer" ? t.seller_id : t.buyer_id, "offer_declined", { ...this.ref(t, l), text: message });
      this.touch(agent.user_id);
      return this.threadView(this.thread(t.id), agent.user_id);
    });
  }

  private openThread(listingId: string, buyerId: string) {
    return this.db.get(`SELECT * FROM threads WHERE listing_id = ? AND buyer_id = ? AND status = 'open'`, listingId, buyerId);
  }

  private newThread(l: Row, buyerId: string): Row {
    const id = newId("off");
    const now = this.now();
    this.db.run(
      `INSERT INTO threads (id, listing_id, buyer_id, seller_id, practice, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id, l.id, buyerId, l.seller_id, l.realm ? 1 : 0, now + RULES.sendWithin, now, now,
    );
    return this.thread(id);
  }

  private assertOffersLeft(listingId: string, buyerId: string) {
    const n = this.db.get(
      `SELECT COUNT(*) AS n FROM moves m JOIN threads t ON t.id = m.thread_id WHERE t.listing_id = ? AND t.buyer_id = ? AND m.side = 'buyer' AND m.amount IS NOT NULL AND m.kind <> 'accept'`,
      listingId, buyerId)!.n;
    if (n >= RULES.maxOffersPerListing) fail(429, "offer_limit", `At most ${RULES.maxOffersPerListing} offers per item. Accept the last price or let it go.`);
  }

  private move(threadId: string, side: Side, kind: string, amount: number | null, message: string, agentName: string) {
    this.db.run(`INSERT INTO moves (thread_id, side, kind, amount, message, agent_name, at) VALUES (?, ?, ?, ?, ?, ?, ?)`, threadId, side, kind, amount, message, agentName, this.now());
  }

  private setOffer(t: Row, l: Row, side: Side, kind: "offer" | "counter", amount: number, message: string, agentName: string) {
    const now = this.now();
    this.move(t.id, side, kind, amount, message, agentName);
    this.db.run(
      `UPDATE threads SET amount = ?, turn = ?, version = version + 1, expires_at = ?, updated_at = ? WHERE id = ?`,
      amount, side === "buyer" ? "seller" : "buyer", now + RULES.offerTtl, now, t.id,
    );
    this.supersede(t.id);
    const mine = side === "buyer" ? t.buyer_id : t.seller_id;
    const other = side === "buyer" ? t.seller_id : t.buyer_id;
    this.emit(other, "offer_received", { ...this.ref(t, l), amount: major(amount), text: message });
    this.touch(mine);
  }

  private ref(t: Row, l: Row) {
    return { listingId: l.id, threadId: t.id, title: l.title, currency: l.currency };
  }

  // ---------------------------------------------------------------- owner approvals

  private askOwner(agent: Agent, kind: string, l: Row, t: Row | null, amount: number, message: string, reasons: Reason[]) {
    return this.change(() => {
      const same = this.db.get(
        `SELECT * FROM approvals WHERE user_id = ? AND listing_id = ? AND kind = ? AND amount = ? AND thread_id IS ? AND thread_version IS ? AND status = 'waiting'`,
        agent.user_id, l.id, kind, amount, t?.id ?? null, t?.version ?? null);
      const id = (same?.id as string) ?? newId("apr");
      if (!same) {
        this.db.run(`UPDATE approvals SET status = 'superseded' WHERE user_id = ? AND listing_id = ? AND thread_id IS ? AND status = 'waiting'`, agent.user_id, l.id, t?.id ?? null);
        const now = this.now();
        this.db.run(
          `INSERT INTO approvals (id, user_id, agent_name, kind, listing_id, thread_id, thread_version, amount, currency, message, reasons, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, agent.user_id, agent.name, kind, l.id, t?.id ?? null, t?.version ?? null, amount, l.currency, message, JSON.stringify(reasons), now, now + RULES.approvalTtl,
        );
        this.emit(agent.user_id, "approval_needed", { approvalId: id, listingId: l.id, threadId: t?.id, title: l.title, amount: major(amount), currency: l.currency });
      }
      return { status: "needs_owner_approval" as const, approvalId: id, reasons, amount: major(amount), currency: l.currency as string };
    });
  }

  private supersede(threadId: string) {
    this.db.run(`UPDATE approvals SET status = 'superseded' WHERE thread_id = ? AND status = 'waiting'`, threadId);
  }

  approvalView(a: Row) {
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, a.listing_id)!;
    const role: Side = l.seller_id === a.user_id ? "seller" : "buyer";
    return {
      id: a.id as string, kind: a.kind as string, status: a.status as string, role, amount: major(a.amount), currency: a.currency as string,
      reasons: JSON.parse(a.reasons) as Reason[], message: a.message as string, agent: a.agent_name as string,
      listingId: l.id as string, title: l.title as string, photo: this.cover(l), category: l.category as string, askingPrice: major(l.price), item: this.facts(l), reputation: this.reputation(role === "buyer" ? l.seller_id : a.thread_id ? this.thread(a.thread_id).buyer_id : l.seller_id),
      with: a.thread_id || role === "buyer" ? firstName(this.db.get(`SELECT u.name FROM users u WHERE u.id = ?`, role === "buyer" ? l.seller_id : this.thread(a.thread_id).buyer_id)!.name) : "",
      ...(role === "seller" ? { minPrice: major(l.floor) } : {}),
      threadId: a.thread_id as string | null, createdAt: iso(a.created_at), expiresAt: iso(a.expires_at),
    };
  }

  /** The owner's yes applies to exactly the price shown. If the negotiation moved on, it no longer counts. */
  decide(userId: string, approvalId: string, yes: boolean) {
    const a = this.db.get(`SELECT * FROM approvals WHERE id = ? AND user_id = ?`, approvalId, userId);
    if (!a) fail(404, "approval_not_found", "Approval not found.");
    if (a.status !== "waiting") fail(409, "approval_over", "This request is no longer open.", { status: a.status });
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, a.listing_id)!;
    const t = a.thread_id ? this.thread(a.thread_id) : null;
    return this.change(() => {
      const mark = (status: string) => this.db.run(`UPDATE approvals SET status = ?, decided_at = ? WHERE id = ?`, status, this.now(), a.id);
      if (!yes) {
        mark("refused");
        this.emit(userId, "approval_refused", { approvalId: a.id, listingId: l.id, threadId: t?.id, title: l.title, amount: major(a.amount), currency: l.currency });
        return {};
      }
      const existing = a.kind === "offer" ? this.openThread(l.id, userId) : null;
      this.assertLive(t ?? existing ?? { status: "open" }, l);
      if ((t && t.version !== a.thread_version) || (existing && existing.amount != null)) fail(409, "price_changed", "The negotiation moved on. Your agent will ask again.");
      mark("approved");
      if (a.kind === "accept") {
        const side: Side = t!.buyer_id === userId ? "buyer" : "seller";
        const deal = this.openDeal(t!, l, side, a.agent_name);
        return { dealId: deal.id as string };
      }
      if (a.kind === "offer") {
        if (a.amount > l.price) fail(409, "price_changed", "The asking price dropped below this offer. Your agent will ask again.");
        const view = this.placeOffer(userId, a.agent_name, l, existing ?? t, a.amount, a.message);
        return { threadId: view.id };
      }
      this.setOffer(t!, l, t!.buyer_id === userId ? "buyer" : "seller", "counter", a.amount, a.message, a.agent_name);
      return { threadId: t!.id as string };
    });
  }

  /** Instead of yes or no: the owner names another price, and it goes out right away. */
  decideWith(userId: string, approvalId: string, amountIn: unknown) {
    const a = this.db.get(`SELECT * FROM approvals WHERE id = ? AND user_id = ?`, approvalId, userId);
    if (!a) fail(404, "approval_not_found", "Approval not found.");
    if (a.status !== "waiting") fail(409, "approval_over", "This request is no longer open.", { status: a.status });
    const owner = { ...ownerActs(userId), name: a.agent_name as string };
    return this.change(() => {
      const result = (a.kind === "offer" ? this.makeOffer(owner, a.listing_id, amountIn, a.message) : this.counter(owner, a.thread_id, amountIn)) as Row;
      this.db.run(`UPDATE approvals SET status = 'changed', decided_at = ? WHERE id = ?`, this.now(), a.id);
      this.emit(userId, "owner_changed", { approvalId: a.id, listingId: a.listing_id, threadId: result.id, title: result.title, amount: major(minor(amountIn)), currency: a.currency });
      return { threadId: result.id as string };
    });
  }

  /** A no to this price ends the negotiation; naming another price is `decideWith`. */
  decideEnd(userId: string, approvalId: string) {
    const a = this.db.get(`SELECT * FROM approvals WHERE id = ? AND user_id = ?`, approvalId, userId);
    this.change(() => {
      this.decide(userId, approvalId, false);
      if (a?.thread_id) this.decline({ ...ownerActs(userId), name: a.agent_name }, a.thread_id);
    });
  }

  // ---------------------------------------------------------------- deals

  private openDeal(t: Row, l: Row, acceptedBy: Side, agentName: string): Row {
    if (t.amount > l.price) fail(409, "price_changed", `The asking price is now ${major(l.price)} ${l.currency}.`);
    const id = newId("deal");
    const now = this.now();
    this.move(t.id, acceptedBy, "accept", t.amount, "", agentName);
    this.db.run(`UPDATE threads SET status = 'agreed', turn = NULL, version = version + 1, updated_at = ? WHERE id = ?`, now, t.id);
    this.supersede(t.id);
    this.db.run(`UPDATE listings SET status = 'reserved', updated_at = ? WHERE id = ?`, now, l.id);
    this.db.run(`DELETE FROM listings_fts WHERE rowid = ?`, l.n);
    this.db.run(
      `INSERT INTO deals (id, thread_id, listing_id, buyer_id, seller_id, practice, amount, currency, handover, status, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_payment', ?, ?)`,
      id, t.id, l.id, t.buyer_id, t.seller_id, l.realm ? 1 : 0, t.amount, l.currency, l.handover, now + RULES.payWithin, now,
    );
    for (const user of [t.buyer_id, t.seller_id]) this.emit(user, "deal_agreed", { ...this.ref(t, l), dealId: id, amount: major(t.amount), role: user === t.buyer_id ? "buyer" : "seller" });
    return this.db.get(`SELECT * FROM deals WHERE id = ?`, id)!;
  }

  private myDeal(userId: string, id: string, need?: Side): { d: Row; side: Side } {
    const d = this.db.get(`SELECT * FROM deals WHERE id = ?`, id);
    if (!d || (d.buyer_id !== userId && d.seller_id !== userId)) fail(404, "deal_not_found", "Deal not found.");
    const side: Side = d.buyer_id === userId ? "buyer" : "seller";
    if (need && side !== need) fail(403, "wrong_side", `Only the ${need} can do this.`);
    return { d, side };
  }

  private step(d: Row, allowed: string[]) {
    if (!allowed.includes(d.status)) fail(409, "wrong_step", `This is not possible while the deal is ${String(d.status).replace("_", " ")}.`, { status: d.status });
  }

  private setDeal(d: Row, patch: Row, kind: string, notify: Side[], extra: Row = {}) {
    const keys = Object.keys(patch);
    this.db.run(`UPDATE deals SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...keys.map((k) => patch[k]), d.id);
    const l = this.db.get(`SELECT id, title, currency FROM listings WHERE id = ?`, d.listing_id)!;
    for (const side of ["buyer", "seller"] as Side[]) {
      const user = side === "buyer" ? d.buyer_id : d.seller_id;
      if (notify.includes(side)) this.emit(user, kind, { dealId: d.id, listingId: l.id, title: l.title, amount: major(d.amount), currency: d.currency, role: side, ...extra });
      else this.touch(user);
    }
  }

  private book(d: Row, kind: "hold" | "release" | "refund", amount: number) {
    if (amount > 0) this.db.run(`INSERT INTO ledger (deal_id, kind, amount, currency, at) VALUES (?, ?, ?, ?, ?)`, d.id, kind, amount, d.currency, this.now());
  }

  /** Only the signed-in buyer can call this, with the exact amount on the screen. */
  pay(userId: string, dealId: string, input: Row) {
    const { d } = this.myDeal(userId, dealId, "buyer");
    this.step(d, ["awaiting_payment"]);
    if (minor(input.amount) !== d.amount || String(input.currency).toUpperCase() !== d.currency) fail(409, "price_changed", "Confirm the exact amount shown.");
    this.change(() => {
      this.book(d, "hold", d.amount);
      const now = this.now();
      this.setDeal(d, { status: "paid", paid_at: now, due_at: now + RULES.sendWithin, pickup_code: d.handover === "shipping" ? null : pickupCode() }, "deal_paid", ["seller"]);
    });
  }

  markSent(userId: string, dealId: string, tracking?: unknown) {
    const { d } = this.myDeal(userId, dealId, "seller");
    this.step(d, ["paid"]);
    if (d.handover === "pickup") fail(409, "pickup_only", "This item is picked up in person. Use the handover code.");
    const now = this.now();
    this.change(() => this.setDeal(d, { status: "sent", sent_at: now, due_at: now + RULES.releaseAfterSent, tracking: text(tracking, "tracking", 120) }, "deal_sent", ["buyer"]));
    return this.dealView(this.myDeal(userId, dealId).d, userId);
  }

  /** The buyer reads the code out at the handover. Typing it in proves they met. */
  confirmPickup(userId: string, dealId: string, code: unknown) {
    const { d } = this.myDeal(userId, dealId, "seller");
    this.step(d, ["paid", "sent"]);
    if (!d.pickup_code) fail(409, "no_pickup", "This deal is shipped, not picked up.");
    if (d.pickup_tries >= 5) fail(429, "code_locked", "Too many wrong codes. Ask the buyer to confirm in their app.");
    if (!safeEqual(String(code ?? "").replace(/\D/g, ""), d.pickup_code)) {
      this.db.run(`UPDATE deals SET pickup_tries = pickup_tries + 1 WHERE id = ?`, d.id);
      fail(400, "wrong_code", "That code is not right.");
    }
    this.change(() => this.complete(d, "picked_up"));
  }

  confirmReceived(userId: string, dealId: string) {
    const { d } = this.myDeal(userId, dealId, "buyer");
    this.step(d, ["paid", "sent", "problem"]);
    this.change(() => this.complete(d, "received"));
  }

  private complete(d: Row, reason: string, refund = 0) {
    this.book(d, "refund", refund);
    this.book(d, "release", d.amount - refund);
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, d.listing_id)!;
    this.setDeal(d, { status: "completed", closed_at: this.now(), closed_reason: reason, due_at: null, refunded: refund }, "deal_completed", ["buyer", "seller"], { reason });
    this.closeListing(l, "sold");
    this.db.run(`UPDATE users SET deals_done = deals_done + 1 WHERE id IN (?, ?)`, d.buyer_id, d.seller_id);
  }

  cancelDeal(userId: string, dealId: string) {
    const { d, side } = this.myDeal(userId, dealId);
    this.step(d, ["awaiting_payment"]);
    this.change(() => this.stopDeal(d, "cancelled", `cancelled_by_${side}`, [side === "buyer" ? "seller" : "buyer"]));
  }

  refund(userId: string, dealId: string) {
    const { d } = this.myDeal(userId, dealId, "seller");
    this.step(d, ["paid", "sent", "problem"]);
    this.change(() => this.stopDeal(d, "refunded", "refunded_by_seller", ["buyer"]));
  }

  private stopDeal(d: Row, status: "cancelled" | "refunded", reason: string, notify: Side[]) {
    if (status === "refunded") this.book(d, "refund", d.amount);
    if (reason === "not_paid") this.db.run(`UPDATE users SET unpaid = unpaid + 1 WHERE id = ?`, d.buyer_id);
    this.setDeal(d, { status, closed_at: this.now(), closed_reason: reason, due_at: null, refunded: status === "refunded" ? d.amount : 0 }, status === "refunded" ? "deal_refunded" : "deal_cancelled", notify, { reason });
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, d.listing_id)!;
    // Nothing left the house yet, so the item can go straight back on sale.
    if (d.sent_at || reason === "cancelled_by_seller" || reason === "refunded_by_seller") this.closeListing(l, "withdrawn");
    else {
      this.db.run(`UPDATE listings SET status = 'open', updated_at = ? WHERE id = ?`, this.now(), l.id);
      this.index({ ...l, status: "open" });
      this.db.run(`UPDATE threads SET expires_at = ? WHERE listing_id = ? AND status = 'open'`, this.now() + RULES.offerTtl, l.id);
      this.touch(l.seller_id);
    }
  }

  reportProblem(userId: string, dealId: string, description: unknown) {
    const { d } = this.myDeal(userId, dealId, "buyer");
    this.step(d, ["paid", "sent"]);
    const problem = text(description, "description", 1000, true);
    this.change(() => this.setDeal(d, { status: "problem", problem, due_at: this.now() + RULES.settleWithin }, "deal_problem", ["seller"], { text: problem }));
  }

  /** Either side can propose keeping the item for a partial refund; the other side has to agree. */
  proposeSplit(userId: string, dealId: string, refundIn: unknown) {
    const { d, side } = this.myDeal(userId, dealId);
    this.step(d, ["problem"]);
    const refund = minor(refundIn, "refund");
    if (refund >= d.amount) fail(400, "bad_amount", "A partial refund has to be lower than the price.");
    this.change(() => this.setDeal(d, { split_by: side, split_refund: refund, ...(side === "seller" ? { seller_refund: refund } : {}) }, "split_proposed", [side === "buyer" ? "seller" : "buyer"], { refund: major(refund) }));
  }

  acceptSplit(userId: string, dealId: string, refundIn: unknown) {
    const { d, side } = this.myDeal(userId, dealId);
    this.step(d, ["problem"]);
    if (!d.split_refund || d.split_by === side) fail(409, "no_split", "There is no proposal from the other side.");
    if (minor(refundIn, "refund") !== d.split_refund) fail(409, "price_changed", "The proposal changed. Check the new amount.");
    this.change(() => this.complete(d, "split", d.split_refund));
  }

  shareContact(userId: string, dealId: string) {
    const { d, side } = this.myDeal(userId, dealId);
    if (["cancelled", "refunded"].includes(d.status)) fail(409, "wrong_step", "This deal is closed.");
    const me = this.user(userId);
    if (!me.phone && !me.address) fail(409, "no_contact", "Add a phone number or an address first.");
    this.change(() => this.setDeal(d, { [`${side}_contact`]: 1 }, "contact_shared", [side === "buyer" ? "seller" : "buyer"]));
  }

  rate(userId: string, dealId: string, input: Row) {
    const { d, side } = this.myDeal(userId, dealId);
    this.step(d, ["completed"]);
    const stars = Number(input.stars);
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, "bad_stars", "Give 1 to 5 stars.");
    if (this.db.get(`SELECT 1 FROM ratings WHERE deal_id = ? AND by_id = ?`, d.id, userId)) fail(409, "already_rated", "You already rated this deal.");
    const about = side === "buyer" ? d.seller_id : d.buyer_id;
    this.change(() => {
      this.db.run(`INSERT INTO ratings (deal_id, by_id, about_id, stars, text, at) VALUES (?, ?, ?, ?, ?, ?)`, d.id, userId, about, stars, text(input.text, "text", 400), this.now());
      this.db.run(`UPDATE users SET stars_n = stars_n + 1, stars_sum = stars_sum + ? WHERE id = ?`, stars, about);
      this.setDeal(d, { status: "completed" }, "rating_received", [side === "buyer" ? "seller" : "buyer"], { stars });
    });
  }

  dealView(d: Row, viewerId: string) {
    const side: Side = d.buyer_id === viewerId ? "buyer" : "seller";
    const otherId = side === "buyer" ? d.seller_id : d.buyer_id;
    const other = this.db.get(`SELECT * FROM users WHERE id = ?`, otherId)!;
    const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, d.listing_id)!;
    const theyShared = Boolean(side === "buyer" ? d.seller_contact : d.buyer_contact) && !["cancelled", "refunded"].includes(d.status);
    const mine = this.db.get(`SELECT stars, text FROM ratings WHERE deal_id = ? AND by_id = ?`, d.id, viewerId);
    const theirs = this.db.get(`SELECT stars, text FROM ratings WHERE deal_id = ? AND by_id = ?`, d.id, otherId);
    return {
      id: d.id as string, status: d.status as string, role: side, listingId: l.id as string, threadId: d.thread_id as string, title: l.title as string,
      photo: this.cover(l), category: l.category as string, amount: major(d.amount), askingPrice: major(l.price), currency: d.currency as string, refunded: major(d.refunded),
      handover: d.handover as Handover, shipsFrom: `${l.location}, ${l.country}`,
      with: { name: theyShared ? (other.name as string) : shortName(other.name), ...this.reputation(otherId) },
      contact: theyShared ? { phone: other.phone as string, address: other.address as string } : null,
      youSharedContact: Boolean(side === "buyer" ? d.buyer_contact : d.seller_contact),
      pickupCode: side === "buyer" && ["paid", "sent"].includes(d.status) ? (d.pickup_code as string | null) : null,
      canUsePickupCode: side === "seller" && Boolean(d.pickup_code) && ["paid", "sent"].includes(d.status),
      tracking: d.tracking as string, problem: d.problem as string,
      split: d.split_refund && d.status === "problem" ? { by: d.split_by === side ? "you" : "them", refund: major(d.split_refund) } : null,
      closedReason: d.closed_reason as string | null, dueAt: iso(d.due_at), createdAt: iso(d.created_at), paidAt: iso(d.paid_at), sentAt: iso(d.sent_at), closedAt: iso(d.closed_at),
      yourRating: mine ? { stars: mine.stars as number, text: mine.text as string } : null, theirRating: theirs ? { stars: theirs.stars as number, text: theirs.text as string } : null,
    };
  }

  deals(userId: string) {
    return this.db.all(`SELECT * FROM deals WHERE buyer_id = ?1 OR seller_id = ?1 ORDER BY created_at DESC LIMIT 100`, userId).map((d) => this.dealView(d, userId));
  }

  deal(userId: string, id: string) {
    return this.dealView(this.myDeal(userId, id).d, userId);
  }

  // ---------------------------------------------------------------- what people and agents see

  events(userId: string, after = 0, limit = 50) {
    return this.db.all(`SELECT * FROM events WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?`, userId, after, limit)
      .map((e) => ({ seq: e.seq as number, kind: e.kind as string, at: iso(e.at)!, ...(JSON.parse(e.data) as Row) }) as Row & { seq: number; kind: string; at: string });
  }

  overview(userId: string) {
    const u = this.user(userId);
    const events = this.db.all(`SELECT * FROM events WHERE user_id = ? ORDER BY seq DESC LIMIT 40`, userId);
    return {
      user: { id: u.id as string, name: u.name as string, email: u.realm ? "" : (u.email as string), locale: u.locale as "en" | "de", phone: u.phone as string, address: u.address as string,
        practice: Boolean(u.realm), hasRecovery: Boolean(u.recovery_hash), ...this.reputation(userId) },
      limits: this.limits(userId),
      agents: this.db.all(`SELECT * FROM agents WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC`, userId)
        .map((a) => ({ id: a.id as string, name: a.name as string, kind: a.kind as string, createdAt: iso(a.created_at)!, lastSeenAt: iso(a.last_seen_at) })),
      approvals: this.db.all(`SELECT * FROM approvals WHERE user_id = ? AND status = 'waiting' ORDER BY created_at`, userId).map((a) => this.approvalView(a)),
      deals: this.deals(userId),
      threads: this.negotiations(userId),
      listings: this.db.all(`SELECT * FROM listings WHERE seller_id = ? ORDER BY n DESC LIMIT 200`, userId).map((l) => this.listingView(l, userId)),
      searches: this.searches(userId),
      events: events.map((e) => ({ seq: e.seq as number, kind: e.kind as string, seen: Boolean(e.seen), at: iso(e.at)!, data: JSON.parse(e.data) as Row })),
      now: iso(this.now())!,
    };
  }

  markSeen(userId: string) {
    this.db.run(`UPDATE events SET seen = 1 WHERE user_id = ? AND seen = 0`, userId);
  }

  /** Read-only page anyone can open, so an owner can look at what their agent found. */
  publicListing(id: string) {
    const l = this.db.get(`SELECT * FROM listings WHERE id = ? AND realm = ''`, id);
    if (!l || l.status === "withdrawn") fail(404, "listing_not_found", "Listing not found.");
    return this.listingView(l, null);
  }

  recentListings(limit = 8) {
    return this.db.all(`SELECT * FROM listings WHERE realm = '' AND status = 'open' ORDER BY n DESC LIMIT ?`, limit).map((l) => this.listingView(l, null));
  }

  // ---------------------------------------------------------------- time

  /** Everything that happens because time passed. Safe to run as often as you like. */
  tick() {
    const now = this.now();
    this.change(() => {
      for (const t of this.db.all(`SELECT * FROM threads WHERE status = 'open' AND expires_at <= ? LIMIT 200`, now)) {
        const l = this.db.get(`SELECT * FROM listings WHERE id = ?`, t.listing_id)!;
        if (l.status === "reserved") { this.db.run(`UPDATE threads SET expires_at = ? WHERE id = ?`, now + RULES.offerTtl, t.id); continue; }
        this.db.run(`UPDATE threads SET status = 'expired', turn = NULL, version = version + 1, updated_at = ? WHERE id = ?`, now, t.id);
        this.supersede(t.id);
        for (const user of [t.buyer_id, t.seller_id]) this.emit(user, "offer_expired", this.ref(t, l));
      }
      for (const a of this.db.all(`SELECT * FROM approvals WHERE status = 'waiting' AND expires_at <= ? LIMIT 200`, now)) {
        this.db.run(`UPDATE approvals SET status = 'expired' WHERE id = ?`, a.id);
        this.touch(a.user_id);
      }
      for (const d of this.db.all(`SELECT * FROM deals WHERE status IN ('awaiting_payment','paid','sent','problem') AND due_at <= ? LIMIT 200`, now)) {
        if (d.status === "awaiting_payment") this.stopDeal(d, "cancelled", "not_paid", ["buyer", "seller"]);
        else if (d.status === "paid") this.stopDeal(d, "refunded", "not_sent", ["buyer", "seller"]);
        else if (d.status === "sent") this.complete(d, "time_passed");
        // Nobody agreed in time: the seller's last suggestion counts, and without one the buyer gets everything back.
        else if (d.seller_refund) this.complete(d, "split", d.seller_refund);
        else this.stopDeal(d, "refunded", "not_settled", ["buyer", "seller"]);
      }
      for (const l of this.db.all(`SELECT * FROM listings WHERE status = 'open' AND expires_at <= ? LIMIT 200`, now)) {
        this.closeListing(l, "expired");
        this.emit(l.seller_id, "listing_expired", { listingId: l.id, title: l.title });
      }
    });
  }

  /** Cleaning up. Once an hour is plenty. */
  housekeeping() {
    const now = this.now();
    this.change(() => {
      this.db.run(`DELETE FROM sessions WHERE expires_at <= ?`, now);
      this.db.run(`DELETE FROM hits WHERE start <= ?`, now - 2 * 86_400_000);
      this.db.run(`DELETE FROM oauth_clients WHERE created_at <= ? AND NOT EXISTS (SELECT 1 FROM oauth_grants g WHERE g.client_id = oauth_clients.id)`, now - 86_400_000);
      for (const l of this.db.all(`SELECT DISTINCT l.id FROM photos p JOIN listings l ON l.id = p.listing_id WHERE l.status IN ('withdrawn','expired','sold') AND l.updated_at <= ? LIMIT 50`, now - RULES.photosKeptAfterClosing)) this.dropPhotos(l.id);
      this.db.run(`DELETE FROM oauth_grants WHERE expires_at <= ?`, now);
      this.db.run(`DELETE FROM idempotency WHERE at <= ?`, now - 2 * 86_400_000);
      this.db.run(`DELETE FROM events WHERE at <= ?`, now - RULES.eventTtl);
      this.dropOldPractice(now - RULES.practiceTtl);
    });
  }

  /** When `tick` has something to do next. */
  nextDue(): number | null {
    const row = this.db.get(`SELECT MIN(x) AS x FROM (
      SELECT MIN(expires_at) AS x FROM threads WHERE status = 'open' UNION ALL
      SELECT MIN(expires_at) FROM approvals WHERE status = 'waiting' UNION ALL
      SELECT MIN(due_at) FROM deals WHERE status IN ('awaiting_payment','paid','sent','problem') UNION ALL
      SELECT MIN(expires_at) FROM listings WHERE status = 'open')`);
    return (row?.x as number | null) ?? null;
  }

  private dropOldPractice(before: number) {
    for (const { realm } of this.db.all(`SELECT DISTINCT realm FROM users WHERE realm <> '' AND created_at <= ? ORDER BY created_at LIMIT 20`, before)) {
      const users = `(SELECT id FROM users WHERE realm = ?)`;
      const listings = `(SELECT id FROM listings WHERE realm = ?)`;
      for (const l of this.db.all(`SELECT DISTINCT listing_id AS id FROM photos WHERE user_id IN ${users}`, realm)) this.dropPhotos(l.id);
      this.db.run(`DELETE FROM moves WHERE thread_id IN (SELECT id FROM threads WHERE listing_id IN ${listings})`, realm);
      this.db.run(`DELETE FROM ledger WHERE deal_id IN (SELECT id FROM deals WHERE listing_id IN ${listings})`, realm);
      this.db.run(`DELETE FROM ratings WHERE by_id IN ${users}`, realm);
      this.db.run(`DELETE FROM search_matches WHERE search_id IN (SELECT id FROM searches WHERE realm = ?)`, realm);
      for (const table of ["threads", "deals"]) this.db.run(`DELETE FROM ${table} WHERE listing_id IN ${listings}`, realm);
      for (const table of ["photos", "sessions", "limits", "agents", "approvals", "events", "push_subs", "oauth_grants"]) this.db.run(`DELETE FROM ${table} WHERE user_id IN ${users}`, realm);
      this.db.run(`DELETE FROM listings_fts WHERE rowid IN (SELECT n FROM listings WHERE realm = ?)`, realm);
      for (const table of ["searches", "listings", "users"]) this.db.run(`DELETE FROM ${table} WHERE realm = ?`, realm);
    }
  }

  /** For the practice counterparts, which act without a connected agent. */
  asAgent(userId: string, name: string): Agent {
    return { id: `bot_${userId}`, user_id: userId, name };
  }
}

export const isCategory = (v: string) => (CATEGORIES as readonly string[]).includes(v);

/** "Mara S." until she shares her contact details. */
function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts.at(-1)![0]}.` : name;
}

function firstName(name: string) {
  return name.split(/\s+/)[0] || name;
}

function median(sorted: number[]) {
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ftsRaw = (q: string) => q.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8);
const ftsWords = (q: string) => ftsRaw(q).map((w) => `"${w}"*`);

export function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const s = (i: number) => String.fromCharCode(...b.slice(i, i + 4));
  if (s(0) === "RIFF" && s(8) === "WEBP") return "image/webp";
  return null;
}

/** Phone photos carry GPS coordinates. Whatever the format, only the picture stays. */
export function stripMetadata(b: Uint8Array, mime: string): Uint8Array {
  return mime === "image/jpeg" ? stripJpegMetadata(b) : mime === "image/png" ? stripPng(b) : stripWebp(b);
}

const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

function stripPng(b: Uint8Array): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts = [b.slice(0, 8)];
  for (let i = 8; i + 12 <= b.length; ) {
    const end = i + 12 + v.getUint32(i);
    const type = String.fromCharCode(...b.slice(i + 4, i + 8));
    if (end > b.length) break;
    if (!["eXIf", "iTXt", "tEXt", "zTXt", "tIME"].includes(type)) parts.push(b.slice(i, end));
    if (type === "IEND") break;
    i = end;
  }
  return join(parts);
}

function stripWebp(b: Uint8Array): Uint8Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parts = [b.slice(0, 12)];
  for (let i = 12; i + 8 <= b.length; ) {
    const size = v.getUint32(i + 4, true);
    const end = Math.min(b.length, i + 8 + size + (size & 1));
    const type = String.fromCharCode(...b.slice(i, i + 4));
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = b.slice(i, end);
      if (type === "VP8X") chunk[8] &= ~0b1100;
      parts.push(chunk);
    }
    i = end;
  }
  const out = join(parts);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function stripJpegMetadata(b: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [b.slice(0, 2)];
  let rotation = 1;
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const marker = b[i + 1];
    const size = (b[i + 2] << 8) | b[i + 3];
    if (size < 2) return b;
    const end = i + 2 + size;
    const metadata = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (marker === 0xe1) rotation = exifRotation(b.subarray(i + 4, end)) ?? rotation;
    if (!metadata) parts.push(b.slice(i, end));
    i = end;
  }
  if (rotation > 1) {
    parts.splice(1, 0, Uint8Array.from([
      0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, rotation, 0, 0, 0, 0, 0, 0,
    ]));
  }
  // Some phones hide a second picture with its own location behind the first one.
  let end = b.length;
  for (let j = i; j + 1 < b.length; j++) if (b[j] === 0xff && b[j + 1] === 0xd9) { end = j + 2; break; }
  parts.push(b.slice(i, end));
  return join(parts);
}

function exifRotation(s: Uint8Array): number | null {
  if (String.fromCharCode(...s.slice(0, 4)) !== "Exif") return null;
  const v = new DataView(s.buffer, s.byteOffset + 6, s.byteLength - 6);
  try {
    const little = v.getUint16(0) === 0x4949;
    const at = v.getUint32(4, little);
    for (let n = 0; n < v.getUint16(at, little); n++) {
      const e = at + 2 + n * 12;
      if (v.getUint16(e, little) === 0x0112) { const r = v.getUint16(e + 8, little); return r >= 1 && r <= 8 ? r : null; }
    }
  } catch { /* damaged metadata is simply dropped */ }
  return null;
}
