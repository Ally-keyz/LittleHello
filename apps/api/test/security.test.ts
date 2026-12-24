import { describe, expect, it } from "vitest";
import { sniffAudioMime } from "../src/lib/audioSniff.js";
import {
  createAudioToken,
  decryptPin,
  encryptPin,
  hashPin,
  verifyAudioToken,
  verifyPinHash,
} from "../src/lib/security.js";

const secret = "unit-test-secret-that-is-32-characters-minimum";

describe("PIN protection", () => {
  it("hashes with a per-gift salt and never matches a different salt or pin", () => {
    const hash = hashPin("1234", "salt-a", secret);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyPinHash("1234", "salt-a", hash, secret)).toBe(true);
    expect(verifyPinHash("1234", "salt-b", hash, secret)).toBe(false);
    expect(verifyPinHash("4321", "salt-a", hash, secret)).toBe(false);
    expect(verifyPinHash("1234", "salt-a", hash, `${secret}-other`)).toBe(false);
  });

  it("encrypts the PIN for management display and round-trips it", () => {
    const payload = encryptPin("0420", secret);
    expect(payload).not.toContain("0420");
    expect(decryptPin(payload, secret)).toBe("0420");
    expect(() => decryptPin(payload, `${secret}-other`)).toThrow();
    expect(encryptPin("0420", secret)).not.toBe(payload);
  });
});

describe("audio tokens", () => {
  it("authorises only the matching gift and expires", () => {
    const now = 1_800_000_000_000;
    const { token, expiresAt } = createAudioToken("gift-1", secret, 60, now);
    expect(expiresAt.getTime()).toBe(now + 60_000);
    expect(verifyAudioToken(token, "gift-1", secret, now)).toBe(true);
    expect(verifyAudioToken(token, "gift-2", secret, now)).toBe(false);
    expect(verifyAudioToken(token, "gift-1", `${secret}-other`, now)).toBe(false);
    expect(verifyAudioToken(token, "gift-1", secret, now + 61_000)).toBe(false);
    expect(verifyAudioToken(`9999999999.${token.split(".")[1]}`, "gift-1", secret, now)).toBe(false);
    expect(verifyAudioToken("malformed", "gift-1", secret, now)).toBe(false);
  });
});

describe("audio magic-byte sniffing", () => {
  it.each([
    ["wav", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVE")], "audio/wav"],
    ["webm", [0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42], "audio/webm"],
    ["m4a", [0, 0, 0, 0x20, ...Buffer.from("ftypM4A ")], "audio/mp4"],
    ["ogg", [...Buffer.from("OggS"), 0, 2], "audio/ogg"],
    ["flac", [...Buffer.from("fLaC"), 0, 0], "audio/flac"],
    ["mp3-id3", [...Buffer.from("ID3"), 3, 0], "audio/mpeg"],
    ["mp3-frame", [0xff, 0xfb, 0x90, 0x00], "audio/mpeg"],
    ["aac", [0xff, 0xf1, 0x50, 0x80], "audio/aac"],
  ])("recognises %s", (_name, bytes, expected) => {
    expect(sniffAudioMime(new Uint8Array(bytes))).toBe(expected);
  });

  it.each([
    ["text", [...Buffer.from("hello world")]],
    ["pdf", [...Buffer.from("%PDF-1.7")]],
    ["empty", []],
    ["short", [0x00, 0x01]],
  ])("rejects %s", (_name, bytes) => {
    expect(sniffAudioMime(new Uint8Array(bytes))).toBeNull();
  });
});
