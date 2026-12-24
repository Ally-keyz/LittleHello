import { createContext } from "react";
import type { Occasion, Plan } from "@littlehello/shared";
import type { ExternalMelody } from "../lib/melodyCatalog.js";
import type { RecordedAudio } from "../lib/useRecorder.js";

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
  /** Non-serialisable audio asset. Kept in memory only. */
  audio: RecordedAudio | null;
}

export interface DraftContextValue {
  draft: GiftDraft;
  updateDraft: (patch: Partial<Omit<GiftDraft, "audio">>) => void;
  setAudio: (audio: RecordedAudio | null) => void;
  resetDraft: () => void;
}

export const DraftContext = createContext<DraftContextValue | null>(null);
