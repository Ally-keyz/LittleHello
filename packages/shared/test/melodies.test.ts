import { describe, expect, it } from "vitest";
import {
  getMelodiesForOccasion,
  findMelody,
  OCCASIONS,
  OCCASION_META,
  PLACEHOLDER_MELODIES,
  PLACEHOLDER_PATTERNS,
} from "../src/index.js";

describe("occasion metadata", () => {
  it("has a label, blurb, face emoji and theme for every occasion", () => {
    expect(OCCASIONS).toHaveLength(6);
    for (const occasion of OCCASIONS) {
      const meta = OCCASION_META[occasion];
      expect(meta.label.length).toBeGreaterThan(0);
      expect(meta.blurb.length).toBeGreaterThan(0);
      expect(meta.emoji.length).toBeGreaterThan(0);
      expect(meta.theme).toBe(occasion);
    }
  });
});

describe("placeholder melody catalogue", () => {
  it("contains 30 clearly marked placeholder tones, five per occasion", () => {
    expect(PLACEHOLDER_MELODIES).toHaveLength(30);
    expect(new Set(PLACEHOLDER_MELODIES.map((melody) => melody.slug)).size).toBe(30);

    for (const occasion of OCCASIONS) {
      const melodies = getMelodiesForOccasion(occasion);
      expect(melodies).toHaveLength(5);
      expect(melodies.map((melody) => melody.sortOrder)).toEqual([0, 1, 2, 3, 4]);
      for (const melody of melodies) {
        expect(melody.occasion).toBe(occasion);
        expect(melody.placeholder).toBe(true);
        expect(melody.source).toBe("PLACEHOLDER");
        expect(melody.title.length).toBeGreaterThan(1);
        expect(melody.licence).toMatch(/placeholder/i);
        expect(melody.licenceProof).toMatch(/No audio file was downloaded/i);
        expect(melody.addedAt).toBe("2026-12-24T00:00:00.000Z");
        expect(melody.durationMs).toBe(72_000);
        expect(melody.bpm).toBeGreaterThanOrEqual(60);
        expect(melody.bpm).toBeLessThanOrEqual(120);
        expect(melody.pattern).toHaveLength(16);
        expect([...melody.pattern].every((value) => Number.isInteger(value))).toBe(true);
      }
    }
  });

  it("keeps every pattern inside the documented offset table", () => {
    const allowed = new Set(Object.values(PLACEHOLDER_PATTERNS));
    for (const melody of PLACEHOLDER_MELODIES) {
      expect(allowed.has(melody.pattern as (typeof PLACEHOLDER_PATTERNS)[keyof typeof PLACEHOLDER_PATTERNS])).toBe(true);
    }
  });

  it("finds a melody by slug and returns undefined for unknown slugs", () => {
    expect(findMelody("placeholder-birthday-1")?.title).toBe("Sunlit Morning");
    expect(findMelody("not-a-real-melody")).toBeUndefined();
  });
});
