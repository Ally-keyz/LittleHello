import type { Gift, Reply, ReplyKind } from "../models.js";

export type MockReplyKind = ReplyKind;
export type MockReply = Reply;
export type MockGift = Gift;

export interface CreateMockGiftInput {
  occasion: Gift["occasion"];
  plan: Gift["plan"];
  /** Optional PIN override (tests); a random 4-digit PIN is generated otherwise. */
  pin?: string;
  recipientName: string;
  senderName: string;
  dedication: string;
  senderEmail: string;
  melodySlug: string;
  melodyExternal?: Gift["melodyExternal"];
  musicVolume: number;
  voiceVolume: number;
  voiceDurationMs: number | null;
  hasStoredVoice: boolean;
  images?: string[];
}

export interface AddMockReplyInput {
  giftId: string;
  kind: MockReplyKind;
  text?: string;
  emoji?: string;
  audioDurationMs?: number;
}
