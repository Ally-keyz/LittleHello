import { describe, expect, it } from "vitest";
import { GIFT_PIN_LENGTH, createGiftPin, normalisePin } from "./giftPin.js";
import {
  NO_MELODY_SLUG,
  parseStoredExternalMelody,
  resolveGiftMelody,
} from "./melodyCatalog.js";
import { splitMessageEmoji } from "./messageEmoji.js";

describe("gift PIN helpers", () => {
  it("creates four-digit PINs and normalises input", () => {
    for (let index = 0; index < 20; index += 1) {
      expect(createGiftPin()).toMatch(/^\d{4}$/);
    }
    expect(GIFT_PIN_LENGTH).toBe(4);
    expect(normalisePin(" 12a34-56 ")).toBe("1234");
    expect(normalisePin("")).toBe("");
  });
});

describe("melody catalog helpers", () => {
  it("resolves placeholder and external melodies safely", () => {
    const placeholder = resolveGiftMelody({ melodySlug: "placeholder-birthday-1" });
    expect(placeholder.audioUrl).toBeNull();
    expect(placeholder.musicEnabled).toBe(true);
    expect(placeholder.melody.slug).toBe("placeholder-birthday-1");

    const noMelody = resolveGiftMelody({ melodySlug: NO_MELODY_SLUG });
    expect(noMelody.audioUrl).toBeNull();
    expect(noMelody.musicEnabled).toBe(false);

    const external = {
      id: "itunes-42",
      slug: "itunes-42",
      title: "A Song",
      artist: "An Artist",
      previewUrl: "https://example.test/preview.m4a",
      durationMs: 180_000,
      source: "APPLE_PREVIEW" as const,
    };
    const resolved = resolveGiftMelody({ melodySlug: "itunes-42", melodyExternal: external });
    expect(resolved.audioUrl).toBe("https://example.test/preview.m4a");
    expect(resolved.musicEnabled).toBe(true);
    expect(resolved.melody.title.length).toBeGreaterThan(0);

    expect(parseStoredExternalMelody(external)?.slug).toBe("itunes-42");
    expect(parseStoredExternalMelody({ ...external, previewUrl: "javascript:alert(1)" })).toBeNull();
    expect(parseStoredExternalMelody({ ...external, source: "OTHER" })).toBeNull();
  });

  it("splits trailing attached emojis from the message for the pop animation", () => {
    expect(splitMessageEmoji("For you ❤️🎉")).toEqual({
      text: "For you",
      emojis: ["❤️", "🎉"],
    });
    expect(splitMessageEmoji("For you")).toEqual({ text: "For you", emojis: [] });
    expect(splitMessageEmoji("🎁")).toEqual({ text: "", emojis: ["🎁"] });
  });
});
