import {
  LIMITS,
  getMelodiesForOccasion,
  isGiftTemplate,
  isOccasion,
  type Occasion,
} from "@littlehello/shared";
import { NO_MELODY_SLUG, parseStoredExternalMelody } from "../lib/melodyCatalog.js";
import type { GiftDraft } from "./draftContext.js";

export const DRAFT_STORAGE_KEY = "littlehello.draft.v1";

export function defaultMelodySlug(occasion: Occasion): string {
  return getMelodiesForOccasion(occasion)[0]?.slug ?? "placeholder-birthday-1";
}

export function createEmptyDraft(): GiftDraft {
  return {
    occasion: "birthday",
    recipientName: "",
    senderName: "",
    dedication: "",
    melodySlug: defaultMelodySlug("birthday"),
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    plan: "FREE",
    senderEmail: "",
    requirePin: true,
    template: "classic",
    audio: null,
    images: [],
  };
}

function safeString(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.slice(0, maxLength) : "";
}

function safeVolume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback;
}

/**
 * Restore draft metadata from sessionStorage. Audio cannot be serialised here;
 * after a reload the sender re-records or uploads again, while names, melody,
 * volumes and plan survive.
 */
export function loadPersistedDraft(): GiftDraft {
  const empty = createEmptyDraft();
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return empty;
  }
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return empty;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return empty;
    }
    const data = parsed as Record<string, unknown>;
    const occasion = typeof data.occasion === "string" && isOccasion(data.occasion)
      ? data.occasion
      : empty.occasion;
    const melodyExternal = parseStoredExternalMelody(data.melodyExternal);
    const melodies = getMelodiesForOccasion(occasion);
    const melodySlug = melodyExternal
      ? melodyExternal.slug
      : data.melodySlug === NO_MELODY_SLUG
        ? NO_MELODY_SLUG
        : typeof data.melodySlug === "string" && melodies.some((melody) => melody.slug === data.melodySlug)
          ? data.melodySlug
          : defaultMelodySlug(occasion);

    return {
      occasion,
      recipientName: safeString(data.recipientName, LIMITS.nameMax),
      senderName: safeString(data.senderName, LIMITS.nameMax),
      dedication: safeString(data.dedication, LIMITS.dedicationMax),
      melodySlug,
      melodyExternal,
      musicVolume: safeVolume(data.musicVolume, empty.musicVolume),
      voiceVolume: safeVolume(data.voiceVolume, empty.voiceVolume),
      plan: data.plan === "FULL_MOMENT" ? "FULL_MOMENT" : "FREE",
      senderEmail: safeString(data.senderEmail, LIMITS.emailMax),
      // Drafts saved before the optional-PIN toggle keep the PIN required.
      requirePin: data.requirePin !== false,
      template: isGiftTemplate(data.template) ? data.template : "classic",
      audio: null,
      images: [],
    };
  } catch {
    return empty;
  }
}

export function persistDraft(draft: GiftDraft): void {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return;
  }
  try {
    const { audio: _audio, images: _images, ...metadata } = draft;
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(metadata));
  } catch {
    // Best-effort only; the in-memory draft still works.
  }
}

export function clearPersistedDraft(): void {
  if (typeof window === "undefined" || typeof window.sessionStorage === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
