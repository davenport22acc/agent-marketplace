import type { Db } from "../engine/db.ts";

const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b as Uint8Array).toString("base64url");
const ALGORITHM = { name: "ECDSA", namedCurve: "P-256" };

/** Web Push without a message body: it only wakes the app, which then loads the news itself. */
export class Push {
  private keys?: Promise<{ publicKey: string; sign: CryptoKey }>;
  constructor(private db: Db) {}

  private load() {
    return (this.keys ??= (async () => {
      const saved = this.db.get<{ value: string }>(`SELECT value FROM meta WHERE key = 'vapid'`)?.value;
      let pair = saved && (JSON.parse(saved) as { publicKey: string; jwk: JsonWebKey });
      if (!pair) {
        const made = (await crypto.subtle.generateKey(ALGORITHM, true, ["sign", "verify"])) as CryptoKeyPair;
        pair = { publicKey: b64((await crypto.subtle.exportKey("raw", made.publicKey)) as ArrayBuffer), jwk: (await crypto.subtle.exportKey("jwk", made.privateKey)) as JsonWebKey };
        this.db.run(`INSERT OR REPLACE INTO meta (key, value) VALUES ('vapid', ?)`, JSON.stringify(pair));
      }
      return { publicKey: pair.publicKey, sign: await crypto.subtle.importKey("jwk", pair.jwk, ALGORITHM, false, ["sign"]) };
    })());
  }

  publicKey = async () => (await this.load()).publicKey;

  async wake(userId: string, contact: string) {
    const subs = this.db.all<{ endpoint: string }>(`SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY at DESC LIMIT 5`, userId);
    if (!subs.length) return;
    const { publicKey, sign } = await this.load();
    await Promise.all(subs.map(async ({ endpoint }) => {
      const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact };
      const head = `${b64(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64(Buffer.from(JSON.stringify(claims)))}`;
      const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, sign, new TextEncoder().encode(head));
      const response = await fetch(endpoint, { method: "POST", signal: AbortSignal.timeout(8000), headers: { TTL: "86400", Urgency: "high", Authorization: `vapid t=${head}.${b64(signature)}, k=${publicKey}` } }).catch(() => null);
      if (response && (response.status === 404 || response.status === 410)) this.db.run(`DELETE FROM push_subs WHERE endpoint = ?`, endpoint);
    }));
  }
}
