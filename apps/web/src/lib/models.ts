import type { Occasion, Plan } from "@littlehello/shared";
import type { ExternalMelody } from "./melodyCatalog.js";

export type ReplyKind = "VOICE" | "TEXT" | "REACTION";

/**
 * Domain model used by the web app. The mock store implements the same shape
 * so tests and the built-in demo can run without the API.
 */
export interface Gift {
  id: string;
  /** Returned at creation and on the private management link only. */
  managementToken: string;
  /** Returned at creation and on the private management link only; empty when no PIN is required. */
  pin: string;
  /** False when the sender chose not to require a PIN (anyone with the link can open it). */
  pinRequired?: boolean;
  occasion: Occasion;
  plan: Plan;
  recipientName: string;
  senderName: string;
  dedication: string;
  senderEmail: string;
  melodySlug: string;
  /** Selected external song preview (null when a placeholder tone is used). */
  melodyExternal: ExternalMelody | null;
  musicVolume: number;
  voiceVolume: number;
  createdAt: string;
  publishedAt: string;
  expiresAt: string;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
  openCount: number;
  upgradedAt: string | null;
  voiceDurationMs: number | null;
  hasStoredVoice: boolean;
  /** True when the API rendered a server-side final mix (preferred playback). */
  hasFinalMix?: boolean;
  /** Optional photos shown as fading memory snapshots around the voice. */
  images?: string[];
  /** Present on the publish response: whether the confirmation email was sent. */
  emailSent?: boolean;
}

export interface Reply {
  id: string;
  giftId: string;
  kind: ReplyKind;
  createdAt: string;
  text?: string;
  emoji?: string;
  audioDurationMs?: number;
  deleteToken: string;
  /** Built-in demo replies are not persisted and cannot be deleted. */
  sample?: boolean;
}
