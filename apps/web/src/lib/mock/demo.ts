import { addDays } from "../format.js";
import type { MockGift, MockReply } from "./types.js";

export const DEMO_GIFT_ID = "demo";
export const DEMO_MANAGE_TOKEN = "demo";
export const DEMO_GIFT_PIN = "1234";
/** Length of the bundled real sample voice clip used by the demo gift. */
export const DEMO_VOICE_DURATION_MS = 5000;

/** Built-in demo gift shown at /gift/demo and /manage/demo. */
export function createDemoGift(now = new Date()): MockGift {
  const published = addDays(now, -3);
  const opened = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  return {
    id: DEMO_GIFT_ID,
    managementToken: DEMO_MANAGE_TOKEN,
    pin: DEMO_GIFT_PIN,
    pinRequired: true,
    occasion: "birthday",
    plan: "FREE",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "For Amina — may your day feel as bright and warm as you make ours.",
    senderEmail: "sam@example.com",
    melodySlug: "placeholder-birthday-1",
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    createdAt: published.toISOString(),
    publishedAt: published.toISOString(),
    expiresAt: addDays(published, 30).toISOString(),
    firstOpenedAt: opened.toISOString(),
    lastOpenedAt: opened.toISOString(),
    openCount: 1,
    upgradedAt: null,
    voiceDurationMs: DEMO_VOICE_DURATION_MS,
    hasStoredVoice: false,
    images: [],
  };
}

/** Built-in replies for the demo gift; the voice reply plays the bundled sample clip. */
export function createDemoReplies(now = new Date()): MockReply[] {
  return [
    {
      id: "demo-reply-note",
      giftId: DEMO_GIFT_ID,
      kind: "TEXT",
      createdAt: new Date(now.getTime() - 95 * 60 * 1000).toISOString(),
      text: "I can’t stop smiling. Thank you for making my whole day.",
      deleteToken: "demo-token-note",
      sample: true,
    },
    {
      id: "demo-reply-reaction",
      giftId: DEMO_GIFT_ID,
      kind: "REACTION",
      createdAt: new Date(now.getTime() - 70 * 60 * 1000).toISOString(),
      emoji: "❤️",
      deleteToken: "demo-token-reaction",
      sample: true,
    },
    {
      id: "demo-reply-voice",
      giftId: DEMO_GIFT_ID,
      kind: "VOICE",
      createdAt: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      audioDurationMs: 5000,
      deleteToken: "demo-token-voice",
      sample: true,
    },
  ];
}
