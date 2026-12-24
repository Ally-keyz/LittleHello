import type { GiftDraft } from "./draftContext.js";
import { findMelody, OCCASION_META, PLACEHOLDER_MELODIES, type MelodyDescriptor } from "@littlehello/shared";

const FALLBACK_DEDICATION = "For you — a small voice note to make today a little brighter.";

/**
 * Review-friendly defaults for direct visits to Preview, Plan or Share.
 * The real sender flow always fills these in before reaching these steps.
 */
export function displayNames(draft: GiftDraft): {
  recipientName: string;
  senderName: string;
  dedication: string;
} {
  return {
    recipientName: draft.recipientName.trim() || "Amina",
    senderName: draft.senderName.trim() || "Sam",
    dedication: draft.dedication.trim() || FALLBACK_DEDICATION,
  };
}

export function draftMelody(draft: GiftDraft): MelodyDescriptor {
  const melody = findMelody(draft.melodySlug);
  if (melody) {
    return melody;
  }
  const fallback = PLACEHOLDER_MELODIES[0];
  if (!fallback) {
    throw new Error("The placeholder melody catalogue is empty.");
  }
  return fallback;
}

export function occasionDisplayName(draft: GiftDraft): string {
  return OCCASION_META[draft.occasion].label;
}
