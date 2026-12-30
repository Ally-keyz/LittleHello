import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

export const DEV_APP_SECRET = "littlehello-dev-only-secret-change-me-now";

/** SHA-256 hex digest for opaque tokens (tokens are high-entropy random values). */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** URL-safe random token for management links and per-reply delete tokens. */
export function createOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Four-digit PIN shown to the sender at publish time. */
export function createGiftPin(): string {
  return String(randomInt(0, 10_000)).padStart(4, "0");
}

export function createId(): string {
  return randomUUID();
}

function deriveKey(secret: string, purpose: string): Buffer {
  return createHash("sha256").update(`${secret}:${purpose}`).digest();
}

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Peppered PIN hash. A 4-digit PIN has only 10,000 possibilities, so a plain
 * hash would be trivial to reverse if the database leaked — the HMAC key
 * lives in APP_SECRET, never in MongoDB. Each gift also gets its own salt.
 */
export function hashPin(pin: string, salt: string, secret: string): string {
  return createHmac("sha256", deriveKey(secret, "pin-hash"))
    .update(`${salt}:${pin}`)
    .digest("hex");
}

export function verifyPinHash(
  pin: string,
  salt: string,
  expectedHash: string,
  secret: string,
): boolean {
  return safeEqualHex(hashPin(pin, salt, secret), expectedHash);
}

/**
 * PINs are also encrypted at rest so the sender can read the PIN again on
 * their private management page. AES-256-GCM with a key derived from
 * APP_SECRET; the payload is `iv.tag.ciphertext` in base64url.
 */
export function encryptPin(pin: string, secret: string): string {
  const key = deriveKey(secret, "pin-enc");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(pin, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptPin(payload: string, secret: string): string {
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Stored PIN payload is malformed.");
  }
  const key = deriveKey(secret, "pin-enc");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Encrypts an opaque token (e.g. a group invite link token) at rest so the
 * creator can retrieve and re-share the link after reloading their dashboard.
 */
export function encryptSecret(value: string, secret: string): string {
  const key = deriveKey(secret, "secret-enc");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function decryptSecret(payload: string, secret: string): string {
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Stored secret payload is malformed.");
  }
  const key = deriveKey(secret, "secret-enc");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Short-lived HMAC token issued after a successful PIN check. It authorises
 * streaming the gift's audio (and its replies' audio) without re-sending the
 * PIN. Format: `expSeconds.signature`.
 */
export function createAudioToken(
  giftId: string,
  secret: string,
  ttlSeconds: number,
  nowMs: number = Date.now(),
): { token: string; expiresAt: Date } {
  const expiresAtMs = nowMs + ttlSeconds * 1000;
  const exp = Math.floor(expiresAtMs / 1000);
  const signature = createHmac("sha256", deriveKey(secret, "audio-token"))
    .update(`${giftId}.${exp}`)
    .digest("base64url");
  return { token: `${exp}.${signature}`, expiresAt: new Date(expiresAtMs) };
}

export function verifyAudioToken(
  token: string,
  giftId: string,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  const [expPart, signature] = token.split(".");
  if (!expPart || !signature) {
    return false;
  }
  const exp = Number(expPart);
  if (!Number.isInteger(exp) || exp * 1000 <= nowMs) {
    return false;
  }
  const expected = createHmac("sha256", deriveKey(secret, "audio-token"))
    .update(`${giftId}.${exp}`)
    .digest("base64url");
  return safeEqualHex(signature, expected);
}
