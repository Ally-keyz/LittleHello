import { LIMITS } from "./limits.js";
import type { Occasion } from "./occasions.js";

export const MELODY_STYLES = ["pluck", "bell", "glass", "harp", "soft"] as const;
export type MelodyStyle = (typeof MELODY_STYLES)[number];

export const PLACEHOLDER_MELODY_LICENCE =
  "Original placeholder tone, synthesized in-app. No third-party recording or composition is used. Replace with licensed tracks before launch.";

export const PLACEHOLDER_MELODY_PROOF =
  "Generated from the documented pattern table in packages/shared/src/melodies.ts. First added 2026-12-24. No audio file was downloaded.";

export interface MelodyDescriptor {
  slug: string;
  title: string;
  occasion: Occasion;
  /** Short note about the feel, shown under the title. */
  mood: string;
  bpm: number;
  rootMidi: number;
  musicalKey: string;
  /** Semitone offsets played as an eighth-note arpeggio, one bar. */
  pattern: readonly number[];
  style: MelodyStyle;
  durationMs: number;
  placeholder: true;
  source: "PLACEHOLDER";
  licence: string;
  licenceProof: string;
  addedAt: string;
  sortOrder: number;
}

/**
 * Five short patterns, written as semitone offsets from the root note.
 * None of these are recordings or transcriptions — they are open, original
 * placeholder figures meant to be replaced by licensed music later.
 */
export const PLACEHOLDER_PATTERNS = {
  morning: [0, 4, 7, 12, 7, 4, 9, 7, 2, 5, 9, 14, 9, 5, 7, 4],
  lantern: [0, 7, 12, 16, 14, 12, 9, 7, 5, 9, 12, 17, 16, 12, 9, 7],
  drift: [0, 2, 7, 9, 12, 9, 7, 2, 4, 7, 11, 12, 16, 12, 11, 7],
  bloom: [0, 7, 4, 9, 7, 12, 9, 14, 16, 14, 12, 9, 7, 4, 2, 0],
  ember: [0, 3, 7, 10, 12, 10, 7, 3, 5, 8, 12, 15, 17, 15, 12, 8],
} as const satisfies Record<string, readonly number[]>;

type PatternId = keyof typeof PLACEHOLDER_PATTERNS;
type KeyQuality = "major" | "minor" | "suspended";

const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"] as const;

interface MelodySpec {
  title: string;
  mood: string;
  style: MelodyStyle;
  pattern: PatternId;
  bpm: number;
  rootMidi: number;
  quality: KeyQuality;
}

function makeMelody(occasion: Occasion, index: number, spec: MelodySpec): MelodyDescriptor {
  const note = NOTE_NAMES[spec.rootMidi % 12] ?? "C";
  return {
    slug: `placeholder-${occasion.replaceAll("_", "-")}-${index + 1}`,
    title: spec.title,
    occasion,
    mood: spec.mood,
    bpm: spec.bpm,
    rootMidi: spec.rootMidi,
    musicalKey: `${note} ${spec.quality}`,
    pattern: PLACEHOLDER_PATTERNS[spec.pattern],
    style: spec.style,
    durationMs: LIMITS.placeholderMelodyDurationMs,
    placeholder: true,
    source: "PLACEHOLDER",
    licence: PLACEHOLDER_MELODY_LICENCE,
    licenceProof: PLACEHOLDER_MELODY_PROOF,
    addedAt: "2026-12-24T00:00:00.000Z",
    sortOrder: index,
  };
}

function forOccasion(occasion: Occasion, specs: readonly MelodySpec[]): MelodyDescriptor[] {
  return specs.map((spec, index) => makeMelody(occasion, index, spec));
}

/**
 * 30 clearly-marked placeholder tones: five suggested melodies for each of
 * the six occasions. These are not licensed music and are not downloadable.
 */
export const PLACEHOLDER_MELODIES: readonly MelodyDescriptor[] = [
  ...forOccasion("birthday", [
    { title: "Sunlit Morning", mood: "Warm plucked arpeggio", style: "pluck", pattern: "morning", bpm: 96, rootMidi: 60, quality: "major" },
    { title: "Paper Lanterns", mood: "Soft bell melody", style: "bell", pattern: "lantern", bpm: 84, rootMidi: 62, quality: "major" },
    { title: "Kitchen Radio", mood: "Bright and unhurried", style: "pluck", pattern: "bloom", bpm: 104, rootMidi: 57, quality: "major" },
    { title: "Candlelight", mood: "Gentle glassy tones", style: "glass", pattern: "drift", bpm: 80, rootMidi: 64, quality: "suspended" },
    { title: "Good Day Ahead", mood: "Easy harp-like rise", style: "harp", pattern: "morning", bpm: 90, rootMidi: 59, quality: "major" },
  ]),
  ...forOccasion("love", [
    { title: "Closer Still", mood: "Tender harp-like swell", style: "harp", pattern: "morning", bpm: 78, rootMidi: 57, quality: "major" },
    { title: "Slow Dance", mood: "Slow, warm pad tones", style: "soft", pattern: "bloom", bpm: 72, rootMidi: 55, quality: "major" },
    { title: "Honey Light", mood: "Golden bell melody", style: "bell", pattern: "lantern", bpm: 84, rootMidi: 60, quality: "major" },
    { title: "Your Hand in Mine", mood: "Open, hopeful pattern", style: "pluck", pattern: "drift", bpm: 88, rootMidi: 62, quality: "suspended" },
    { title: "Quiet Heart", mood: "Hushed and close", style: "soft", pattern: "morning", bpm: 70, rootMidi: 53, quality: "major" },
  ]),
  ...forOccasion("thank_you", [
    { title: "Wildflowers", mood: "Sunlit plucked pattern", style: "pluck", pattern: "morning", bpm: 92, rootMidi: 62, quality: "major" },
    { title: "A Warm Cup", mood: "Comforting bell tones", style: "bell", pattern: "bloom", bpm: 80, rootMidi: 60, quality: "major" },
    { title: "Open Window", mood: "Light, airy harp", style: "harp", pattern: "lantern", bpm: 86, rootMidi: 58, quality: "major" },
    { title: "Simple Gifts", mood: "Clear glassy arpeggio", style: "glass", pattern: "drift", bpm: 90, rootMidi: 55, quality: "suspended" },
    { title: "Long Table", mood: "Relaxed and together", style: "soft", pattern: "bloom", bpm: 76, rootMidi: 57, quality: "major" },
  ]),
  ...forOccasion("sorry", [
    { title: "Soft Rain", mood: "Gentle falling pattern", style: "soft", pattern: "ember", bpm: 72, rootMidi: 57, quality: "minor" },
    { title: "The Long Way Home", mood: "Reflective, steady", style: "pluck", pattern: "ember", bpm: 78, rootMidi: 52, quality: "minor" },
    { title: "Begin Again", mood: "Quiet, hopeful bells", style: "bell", pattern: "morning", bpm: 80, rootMidi: 60, quality: "major" },
    { title: "Quiet Room", mood: "Bare and still", style: "soft", pattern: "drift", bpm: 68, rootMidi: 53, quality: "suspended" },
    { title: "Tender Ground", mood: "Warm, grounded harp", style: "harp", pattern: "bloom", bpm: 76, rootMidi: 58, quality: "major" },
  ]),
  ...forOccasion("congratulations", [
    { title: "Bright Horizon", mood: "Bright rising arpeggio", style: "pluck", pattern: "morning", bpm: 100, rootMidi: 62, quality: "major" },
    { title: "Raise a Glass", mood: "Celebratory bell tones", style: "bell", pattern: "lantern", bpm: 96, rootMidi: 60, quality: "major" },
    { title: "New Chapter", mood: "Open, forward motion", style: "harp", pattern: "bloom", bpm: 92, rootMidi: 58, quality: "major" },
    { title: "Golden Hour", mood: "Glowing glass pattern", style: "glass", pattern: "drift", bpm: 88, rootMidi: 64, quality: "suspended" },
    { title: "Well Earned", mood: "Brisk and bright", style: "pluck", pattern: "lantern", bpm: 104, rootMidi: 57, quality: "major" },
  ]),
  ...forOccasion("just_because", [
    { title: "Sunday Walk", mood: "Easy, unhurried pluck", style: "pluck", pattern: "bloom", bpm: 92, rootMidi: 60, quality: "major" },
    { title: "Dappled Light", mood: "Light glassy figures", style: "glass", pattern: "drift", bpm: 84, rootMidi: 62, quality: "suspended" },
    { title: "Postcard", mood: "Small, warm bell tune", style: "bell", pattern: "morning", bpm: 80, rootMidi: 58, quality: "major" },
    { title: "Little Things", mood: "Soft harp-like loop", style: "harp", pattern: "morning", bpm: 88, rootMidi: 57, quality: "major" },
    { title: "Slow Sunday", mood: "Lazy, mellow tones", style: "soft", pattern: "lantern", bpm: 72, rootMidi: 55, quality: "major" },
  ]),
];

export function getMelodiesForOccasion(occasion: Occasion): MelodyDescriptor[] {
  return PLACEHOLDER_MELODIES.filter((melody) => melody.occasion === occasion).sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
}

export function findMelody(slug: string): MelodyDescriptor | undefined {
  return PLACEHOLDER_MELODIES.find((melody) => melody.slug === slug);
}
