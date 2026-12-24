export const GIFT_PIN_LENGTH = 4;

/** Generate a random numeric PIN for a published mock gift. */
export function createGiftPin(): string {
  let value = Math.floor(Math.random() * 10_000);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buffer);
    value = (buffer[0] ?? 0) % 10_000;
  }
  return String(value).padStart(GIFT_PIN_LENGTH, "0");
}

/** Keep only digits and cap at the PIN length. */
export function normalisePin(value: string): string {
  return value.replace(/\D/g, "").slice(0, GIFT_PIN_LENGTH);
}
