import { addDays } from "../format.js";
import { createGiftPin } from "../giftPin.js";
import { createDemoGift, createDemoReplies, DEMO_GIFT_ID, DEMO_MANAGE_TOKEN } from "./demo.js";
import { createMockGiftId, createMockReplyId, randomToken } from "./ids.js";
import type { AddMockReplyInput, CreateMockGiftInput, MockGift, MockReply } from "./types.js";
import { storageDaysForPlan } from "@littlehello/shared";

const GIFTS_KEY = "littlehello.mock.gifts.v1";
const REPLIES_KEY = "littlehello.mock.replies.v1";

function hasStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readList<T>(key: string): T[] {
  if (!hasStorage()) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, value: T[]): void {
  if (!hasStorage()) {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or quota — the mock still works for the current session
    // until a reload (IndexedDB audio is similarly best-effort).
  }
}

function readGifts(): MockGift[] {
  return readList<MockGift>(GIFTS_KEY);
}

function writeGifts(gifts: MockGift[]): void {
  writeList(GIFTS_KEY, gifts);
}

function readReplies(): MockReply[] {
  return readList<MockReply>(REPLIES_KEY);
}

function writeReplies(replies: MockReply[]): void {
  writeList(REPLIES_KEY, replies);
}

function isExpired(gift: MockGift, now = Date.now()): boolean {
  return Date.parse(gift.expiresAt) <= now;
}

/** Look up a published mock gift by its public gift id. */
export function getMockGift(id: string): MockGift | null {
  if (id === DEMO_GIFT_ID) {
    return createDemoGift();
  }
  const gift = readGifts().find((candidate) => candidate.id === id) ?? null;
  if (!gift || isExpired(gift)) {
    return null;
  }
  return gift;
}

/** Look up a gift for the sender's management link. */
export function getMockGiftByToken(token: string): MockGift | null {
  if (token === DEMO_MANAGE_TOKEN) {
    return createDemoGift();
  }
  return readGifts().find((gift) => gift.managementToken === token) ?? null;
}

/**
 * MOCK ONLY — creates a published gift in localStorage. There is no payment
 * or API call in this phase; Phase 3–5 replace this with real endpoints.
 */
export function createMockGift(input: CreateMockGiftInput, now = new Date()): MockGift {
  const id = createMockGiftId();
  const managementToken = randomToken(32);
  const days = storageDaysForPlan(input.plan);
  const pinRequired = input.requirePin !== false;
  const gift: MockGift = {
    id,
    managementToken,
    pin: pinRequired ? (input.pin ?? createGiftPin()) : "",
    pinRequired,
    occasion: input.occasion,
    plan: input.plan,
    recipientName: input.recipientName,
    senderName: input.senderName,
    dedication: input.dedication,
    senderEmail: input.senderEmail,
    melodySlug: input.melodySlug,
    melodyExternal: input.melodyExternal ?? null,
    musicVolume: input.musicVolume,
    voiceVolume: input.voiceVolume,
    createdAt: now.toISOString(),
    publishedAt: now.toISOString(),
    expiresAt: addDays(now, days).toISOString(),
    firstOpenedAt: null,
    lastOpenedAt: null,
    openCount: 0,
    upgradedAt: null,
    voiceDurationMs: input.voiceDurationMs,
    hasStoredVoice: input.hasStoredVoice,
    images: input.images ?? [],
    ...(input.template ? { template: input.template } : {}),
  };
  const gifts = readGifts();
  gifts.push(gift);
  writeGifts(gifts);
  return gift;
}

/**
 * MOCK ONLY — stands in for the verified payment webhook. Real upgrades will
 * happen exclusively in the webhook transaction in Phase 5.
 */
export function upgradeMockGift(id: string, now = new Date()): MockGift | null {
  if (id === DEMO_GIFT_ID) {
    return createDemoGift(now);
  }
  const gifts = readGifts();
  const index = gifts.findIndex((gift) => gift.id === id);
  if (index === -1) {
    return null;
  }
  const current = gifts[index]!;
  if (current.plan === "FULL_MOMENT") {
    return current;
  }
  const upgraded: MockGift = {
    ...current,
    plan: "FULL_MOMENT",
    upgradedAt: now.toISOString(),
    expiresAt: addDays(now, storageDaysForPlan("FULL_MOMENT")).toISOString(),
  };
  gifts[index] = upgraded;
  writeGifts(gifts);
  return upgraded;
}

/** Record an envelope tap (never a link preview). */
export function recordMockGiftOpen(id: string, now = new Date()): MockGift | null {
  if (id === DEMO_GIFT_ID) {
    return null;
  }
  const gifts = readGifts();
  const index = gifts.findIndex((gift) => gift.id === id);
  if (index === -1) {
    return null;
  }
  const current = gifts[index]!;
  const updated: MockGift = {
    ...current,
    firstOpenedAt: current.firstOpenedAt ?? now.toISOString(),
    lastOpenedAt: now.toISOString(),
    openCount: current.openCount + 1,
  };
  gifts[index] = updated;
  writeGifts(gifts);
  return updated;
}

/** Delete the gift and its replies from mock storage. Audio blobs are handled by audioStore. */
export function deleteMockGift(id: string): void {
  if (id === DEMO_GIFT_ID) {
    return;
  }
  writeGifts(readGifts().filter((gift) => gift.id !== id));
  writeReplies(readReplies().filter((reply) => reply.giftId !== id));
}

/**
 * Replies for a gift. Demo gifts combine built-in sample replies with any
 * replies added during this browser session.
 */
export function getRepliesForGift(giftId: string): MockReply[] {
  const stored = readReplies().filter((reply) => reply.giftId === giftId);
  if (giftId === DEMO_GIFT_ID) {
    return [...createDemoReplies(), ...stored].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
  }
  return stored.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function addMockReply(input: AddMockReplyInput, now = new Date()): MockReply {
  const reply: MockReply = {
    id: createMockReplyId(),
    giftId: input.giftId,
    kind: input.kind,
    createdAt: now.toISOString(),
    text: input.text,
    emoji: input.emoji,
    audioDurationMs: input.audioDurationMs,
    deleteToken: randomToken(24),
  };
  const replies = readReplies();
  replies.push(reply);
  writeReplies(replies);
  return reply;
}

export function deleteMockReply(replyId: string, deleteToken: string): MockReply | null {
  const replies = readReplies();
  const index = replies.findIndex(
    (reply) => reply.id === replyId && !reply.sample && reply.deleteToken === deleteToken,
  );
  if (index === -1) {
    return null;
  }
  const [removed] = replies.splice(index, 1);
  writeReplies(replies);
  return removed ?? null;
}

/** Removes only data created in this browser; safe to call from tests. */
export function resetMockStoreForTests(): void {
  if (!hasStorage()) {
    return;
  }
  window.localStorage.removeItem(GIFTS_KEY);
  window.localStorage.removeItem(REPLIES_KEY);
}
