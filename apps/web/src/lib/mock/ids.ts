/** URL-safe random token for mock links and per-reply delete tokens. */
export function randomToken(bytes = 32): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  let binary = "";
  for (const byte of data) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Random UUID v4, matching the real API's Gift.id type. */
export function createMockGiftId(): string {
  return crypto.randomUUID();
}

export function createMockReplyId(): string {
  return crypto.randomUUID();
}
