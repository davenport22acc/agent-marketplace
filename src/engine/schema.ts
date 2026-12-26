import type { Db } from "./db.ts";

/** Append only. Each entry runs once; the number of applied entries is stored in `meta`. */
const STEPS: string[][] = [
  [
    `CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, name TEXT NOT NULL,
      locale TEXT NOT NULL DEFAULT 'en', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '',
      realm TEXT NOT NULL DEFAULT '', bot INTEGER NOT NULL DEFAULT 0, recovery_hash TEXT, created_at INTEGER NOT NULL)`,
    `CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
    `CREATE INDEX sessions_user ON sessions(user_id)`,
    `CREATE TABLE limits (user_id TEXT PRIMARY KEY, max_deal INTEGER NOT NULL, max_month INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'EUR', countries TEXT NOT NULL DEFAULT '[]', auto_accept INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE agents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
      token_hash TEXT UNIQUE, legacy_hash TEXT, revoked_at INTEGER, last_seen_at INTEGER, created_at INTEGER NOT NULL)`,
    `CREATE INDEX agents_user ON agents(user_id)`,
    `CREATE TABLE listings (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, seller_id TEXT NOT NULL, agent_name TEXT NOT NULL,
      title TEXT NOT NULL, category TEXT NOT NULL, condition TEXT NOT NULL, price INTEGER NOT NULL, floor INTEGER NOT NULL,
      currency TEXT NOT NULL, location TEXT NOT NULL, country TEXT NOT NULL, handover TEXT NOT NULL, ships_to TEXT NOT NULL DEFAULT '[]',
      description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', realm TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
    `CREATE INDEX listings_open ON listings(realm, status, n)`,
    `CREATE INDEX listings_seller ON listings(seller_id)`,
    `CREATE INDEX listings_expiry ON listings(status, expires_at)`,
    `CREATE VIRTUAL TABLE listings_fts USING fts5(title, description, category, tokenize='unicode61 remove_diacritics 2')`,
    `CREATE TABLE photos (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, listing_id TEXT, pos INTEGER NOT NULL DEFAULT 0,
      mime TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE INDEX photos_listing ON photos(listing_id, pos)`,
    `CREATE TABLE photo_chunks (photo_id TEXT NOT NULL, seq INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (photo_id, seq))`,
    `CREATE TABLE searches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, agent_name TEXT NOT NULL, q TEXT NOT NULL, max_price INTEGER,
      currency TEXT, category TEXT, ships_to TEXT, realm TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL)`,
    `CREATE INDEX searches_realm ON searches(realm)`,
    `CREATE TABLE search_matches (search_id TEXT NOT NULL, listing_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (search_id, listing_id))`,
    `CREATE TABLE threads (id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, buyer_id TEXT NOT NULL, seller_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', amount INTEGER, turn TEXT, version INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
    `CREATE INDEX threads_listing ON threads(listing_id, status)`,
    `CREATE INDEX threads_buyer ON threads(buyer_id, updated_at)`,
    `CREATE INDEX threads_seller ON threads(seller_id, updated_at)`,
    `CREATE INDEX threads_expiry ON threads(status, expires_at)`,
    `CREATE TABLE moves (id INTEGER PRIMARY KEY AUTOINCREMENT, thread_id TEXT NOT NULL, side TEXT NOT NULL, kind TEXT NOT NULL,
      amount INTEGER, message TEXT NOT NULL DEFAULT '', agent_name TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL)`,
    `CREATE INDEX moves_thread ON moves(thread_id, id)`,
    `CREATE TABLE approvals (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, agent_name TEXT NOT NULL, kind TEXT NOT NULL,
      listing_id TEXT NOT NULL, thread_id TEXT, thread_version INTEGER, amount INTEGER NOT NULL, currency TEXT NOT NULL,
      message TEXT NOT NULL DEFAULT '', reasons TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting',
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, decided_at INTEGER)`,
    `CREATE INDEX approvals_user ON approvals(user_id, status)`,
    `CREATE INDEX approvals_expiry ON approvals(status, expires_at)`,
    `CREATE TABLE deals (id TEXT PRIMARY KEY, thread_id TEXT NOT NULL, listing_id TEXT NOT NULL, buyer_id TEXT NOT NULL, seller_id TEXT NOT NULL,
      amount INTEGER NOT NULL, currency TEXT NOT NULL, handover TEXT NOT NULL, status TEXT NOT NULL, due_at INTEGER,
      paid_at INTEGER, sent_at INTEGER, tracking TEXT NOT NULL DEFAULT '', pickup_code TEXT, pickup_tries INTEGER NOT NULL DEFAULT 0,
      problem TEXT NOT NULL DEFAULT '', split_by TEXT, split_refund INTEGER, refunded INTEGER NOT NULL DEFAULT 0,
      buyer_contact INTEGER NOT NULL DEFAULT 0, seller_contact INTEGER NOT NULL DEFAULT 0, closed_reason TEXT,
      closed_at INTEGER, created_at INTEGER NOT NULL)`,
    `CREATE INDEX deals_buyer ON deals(buyer_id, created_at)`,
    `CREATE INDEX deals_seller ON deals(seller_id, created_at)`,
    `CREATE INDEX deals_due ON deals(status, due_at)`,
    `CREATE UNIQUE INDEX deals_one_live ON deals(listing_id) WHERE status NOT IN ('cancelled','refunded')`,
    `CREATE TABLE ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, deal_id TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, at INTEGER NOT NULL)`,
    `CREATE INDEX ledger_deal ON ledger(deal_id)`,
    `CREATE TABLE ratings (deal_id TEXT NOT NULL, by_id TEXT NOT NULL, about_id TEXT NOT NULL, stars INTEGER NOT NULL, text TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, PRIMARY KEY (deal_id, by_id))`,
    `CREATE INDEX ratings_about ON ratings(about_id)`,
    `CREATE TABLE events (seq INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL)`,
    `CREATE INDEX events_user ON events(user_id, seq)`,
    `CREATE TABLE idempotency (agent_id TEXT NOT NULL, key TEXT NOT NULL, action TEXT NOT NULL, response TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (agent_id, key))`,
    `CREATE TABLE oauth_clients (id TEXT PRIMARY KEY, name TEXT NOT NULL, redirect_uris TEXT NOT NULL, created_at INTEGER NOT NULL)`,
    `CREATE TABLE oauth_grants (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, client_id TEXT NOT NULL, user_id TEXT NOT NULL, agent_id TEXT,
      redirect_uri TEXT, challenge TEXT, expires_at INTEGER NOT NULL)`,
    `CREATE INDEX oauth_grants_agent ON oauth_grants(agent_id)`,
    `CREATE TABLE push_subs (endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL, at INTEGER NOT NULL)`,
    `CREATE INDEX push_user ON push_subs(user_id)`,
  ],
];

export function migrate(db: Db) {
  db.run(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const done = Number(db.get<{ value: string }>(`SELECT value FROM meta WHERE key = 'schema'`)?.value ?? 0);
  for (let i = done; i < STEPS.length; i++) {
    db.tx(() => {
      for (const statement of STEPS[i]) db.run(statement);
      db.run(`INSERT INTO meta (key, value) VALUES ('schema', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, String(i + 1));
    });
  }
}
