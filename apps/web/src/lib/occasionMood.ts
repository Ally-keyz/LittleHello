import type { CSSProperties } from "react";
import type { Occasion } from "@littlehello/shared";

export interface OccasionMood {
  /** Page background tint for the mood. */
  bg: string;
  /** Highlight glow used on the record page and arrival stage. */
  glow: string;
  /** Softer glow used on the listen stage. */
  glowSoft: string;
  /** Primary button fill (always pairs with black text). */
  fill: string;
  fillHover: string;
  /** Accent for text, icons and focus outlines. */
  accent: string;
  strong: string;
  soft: string;
  border: string;
  borderStrong: string;
}

/**
 * Mood palettes for the moment picked in step 1. Used on the recording page
 * and the recipient gift page (and its preview), while all other pages keep
 * the neutral white shell. Every fill keeps black text at ≥ 4.5:1 contrast.
 */
export const OCCASION_MOODS: Record<Occasion, OccasionMood> = {
  birthday: {
    bg: "#ffd8a8",
    glow: "rgba(255, 140, 60, 0.45)",
    glowSoft: "rgba(255, 140, 60, 0.22)",
    fill: "#f25a1c",
    fillHover: "#e85212",
    accent: "#9a3412",
    strong: "#7c2d12",
    soft: "#fff1e3",
    border: "#c08a5a",
    borderStrong: "#7a5433",
  },
  love: {
    bg: "#ffc0bc",
    glow: "rgba(229, 72, 77, 0.35)",
    glowSoft: "rgba(229, 72, 77, 0.16)",
    fill: "#e5484d",
    fillHover: "#d6393f",
    accent: "#9f1239",
    strong: "#881337",
    soft: "#ffe4e1",
    border: "#c9807b",
    borderStrong: "#7f3f3c",
  },
  thank_you: {
    bg: "#ffe38a",
    glow: "rgba(255, 190, 0, 0.42)",
    glowSoft: "rgba(255, 190, 0, 0.2)",
    fill: "#f2b705",
    fillHover: "#dfa600",
    accent: "#854d0e",
    strong: "#713f12",
    soft: "#fff6cf",
    border: "#c7a650",
    borderStrong: "#7a6122",
  },
  sorry: {
    bg: "#c7dcff",
    glow: "rgba(91, 141, 239, 0.32)",
    glowSoft: "rgba(91, 141, 239, 0.15)",
    fill: "#5b8def",
    fillHover: "#4a7ce0",
    accent: "#1e40af",
    strong: "#1e3a8a",
    soft: "#e8f1ff",
    border: "#8ba7cc",
    borderStrong: "#3f5f8f",
  },
  congratulations: {
    bg: "#b9ebc9",
    glow: "rgba(47, 174, 105, 0.3)",
    glowSoft: "rgba(47, 174, 105, 0.14)",
    fill: "#2fae69",
    fillHover: "#249558",
    accent: "#166534",
    strong: "#14532d",
    soft: "#e4f8ec",
    border: "#86bd99",
    borderStrong: "#3f6b4f",
  },
  just_because: {
    bg: "#ffcda6",
    glow: "rgba(255, 130, 70, 0.4)",
    glowSoft: "rgba(255, 130, 70, 0.2)",
    fill: "#ff7a3d",
    fillHover: "#ee6a2d",
    accent: "#9a3412",
    strong: "#7c2d12",
    soft: "#fff0e2",
    border: "#c08e6c",
    borderStrong: "#7a5433",
  },
};

/** Darker muted ink that stays ≥ 8:1 on every mood background. */
const MOOD_MUTED = "#3a2e28";

/**
 * Inline CSS variable overrides that re-theme Tailwind utilities inside a
 * mood-scoped subtree (surfaces stay white; accents, borders and page
 * background follow the chosen moment).
 */
export function occasionMoodStyle(
  occasion: Occasion,
  options: { glow?: boolean } = {},
): CSSProperties {
  const mood = OCCASION_MOODS[occasion];
  const style = {
    "--color-bg": mood.bg,
    "--color-accent": mood.accent,
    "--color-accent-fill": mood.fill,
    "--color-accent-fill-hover": mood.fillHover,
    "--color-accent-strong": mood.strong,
    "--color-accent-soft": mood.soft,
    "--color-focus-ring": mood.accent,
    "--color-border": mood.border,
    "--color-border-strong": mood.borderStrong,
    "--color-ink-muted": MOOD_MUTED,
    "--mood-glow": mood.glow,
    "--mood-glow-soft": mood.glowSoft,
  } as CSSProperties;
  if (options.glow) {
    style.backgroundImage = `radial-gradient(720px 420px at 88% -8%, ${mood.glow} 0%, transparent 62%)`;
  }
  return style;
}
