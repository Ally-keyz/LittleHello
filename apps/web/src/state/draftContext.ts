import { createContext } from "react";
import type { GiftTemplate, Occasion, Plan } from "@littlehello/shared";
import type { ExternalMelody } from "../lib/melodyCatalog.js";
import type { RecordedAudio } from "../lib/useRecorder.js";

/** Locally selected gift photo (kept in memory until publish uploads it). */
export interface GiftImage {
  blob: Blob;
  /** Object URL for the local preview before/while publishing. */
  url: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export interface GiftDraft {
  occasion: Occasion;
  recipientName: string;
  senderName: string;
  dedication: string;
  melodySlug: string;
  /** Selected external song preview (null while a placeholder tone is chosen). */
  melodyExternal: ExternalMelody | null;
  /** 0..1 */
  musicVolume: number;
  /** 0..1 */
  voiceVolume: number;
  plan: Plan;
  senderEmail: string;
  /** Require the 4-digit gift PIN before opening (defaults to on). */
  requirePin: boolean;
  /** Selected recipient viewing template. */
  template: GiftTemplate;
  /** Non-serialisable audio asset. Kept in memory only. */
  audio: RecordedAudio | null;
  /** Optional non-serialisable gift photos (up to LIMITS.giftImagesMax). Kept in memory only. */
  images: GiftImage[];
}

export interface DraftContextValue {
  draft: GiftDraft;
  updateDraft: (patch: Partial<Omit<GiftDraft, "audio" | "images">>) => void;
  setAudio: (audio: RecordedAudio | null) => void;
  setImages: (images: GiftImage[]) => void;
  resetDraft: () => void;
}

export const DraftContext = createContext<DraftContextValue | null>(null);
