import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;
export const newToken = (prefix = "") => prefix + randomBytes(24).toString("base64url");
export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
export const sha256url = (text: string) => createHash("sha256").update(text).digest("base64url");

/** Same `salt:hash` format as the first version, so existing passwords keep working. */
export function hashPassword(secret: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(secret, salt, 32).toString("hex")}`;
}

export function checkPassword(secret: string, stored: string | null | undefined) {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  return safeEqual(hash, scryptSync(secret, salt, 32).toString("hex"));
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Six digits, read aloud at a handover. */
export const pickupCode = () => String(randomBytes(4).readUInt32BE() % 1_000_000).padStart(6, "0");

const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function recoveryCode() {
  const chars = [...randomBytes(20)].map((b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]);
  return [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join("")).join("-");
}
