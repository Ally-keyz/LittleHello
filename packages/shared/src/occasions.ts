export const OCCASIONS = [
  "birthday",
  "love",
  "thank_you",
  "sorry",
  "congratulations",
  "just_because",
] as const;

export type Occasion = (typeof OCCASIONS)[number];

export interface OccasionMeta {
  /** Display label. */
  label: string;
  /** One short line used on the occasion picker. */
  blurb: string;
  /** Face emoji shown on the moment picker. */
  emoji: string;
  /** CSS theme key (matches `data-theme` in the web app). */
  theme: Occasion;
}

export const OCCASION_META: Record<Occasion, OccasionMeta> = {
  birthday: {
    label: "Birthday",
    blurb: "A little sunlit joy.",
    emoji: "🥳",
    theme: "birthday",
  },
  love: {
    label: "Love",
    blurb: "For your favourite person.",
    emoji: "😍",
    theme: "love",
  },
  thank_you: {
    label: "Thank you",
    blurb: "For something that mattered.",
    emoji: "🤗",
    theme: "thank_you",
  },
  sorry: {
    label: "Sorry",
    blurb: "Soft words, said properly.",
    emoji: "😔",
    theme: "sorry",
  },
  congratulations: {
    label: "Congratulations",
    blurb: "For a well-earned moment.",
    emoji: "🤩",
    theme: "congratulations",
  },
  just_because: {
    label: "Just because",
    blurb: "No reason. Just thinking of you.",
    emoji: "😊",
    theme: "just_because",
  },
};

export function isOccasion(value: string): value is Occasion {
  return (OCCASIONS as readonly string[]).includes(value);
}
