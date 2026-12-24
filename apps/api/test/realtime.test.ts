import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { io as connectSocket, type Socket } from "socket.io-client";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import type { EmailMessage, EmailProvider } from "../src/lib/email.js";

const dbName = `littlehello_test_realtime_${process.pid}_${Date.now()}`;
const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;
const TEST_SECRET = "test-secret-that-is-at-least-32-characters-long";

// Minimal WAV header so the upload passes magic-byte sniffing.
const wavBytes = new Uint8Array([
  ...Buffer.from("RIFF"),
  0x24, 0x00, 0x00, 0x00,
  ...Buffer.from("WAVE"),
  0x66, 0x6d, 0x74, 0x20,
  1, 2, 3, 4,
]);

const silentEmail: EmailProvider = {
  name: "silent",
  async send(_message: EmailMessage): Promise<void> {},
};

let app: FastifyInstance;
let baseUrl: string;
let mongo: MongoClient;
const sockets: Socket[] = [];

async function openSocket(token: string): Promise<Socket> {
  const socket = connectSocket(baseUrl, {
    auth: { token },
    transports: ["websocket"],
    reconnection: false,
  });
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("socket connect timed out")), 5000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  return socket;
}

function nextEvent<T = Record<string, unknown>>(socket: Socket, event: string, timeoutMs = 4000) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload: T): void => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, handler);
  });
}

async function createGift(overrides: Record<string, unknown> = {}) {
  const form = new FormData();
  form.set(
    "metadata",
    JSON.stringify({
      occasion: "love",
      plan: "FREE",
      recipientName: "Amina",
      senderName: "Sam",
      dedication: "For Amina — may your day feel bright.",
      senderEmail: "sam@example.com",
      melodySlug: "placeholder-love-1",
      melodyExternal: null,
      musicVolume: 0.35,
      voiceVolume: 1,
      voiceDurationMs: 1200,
      ...overrides,
    }),
  );
  const response = await fetch(`${baseUrl}/api/v1/gifts`, { method: "POST", body: form });
  expect(response.status).toBe(201);
  return (await response.json()) as { id: string; pin: string; managementToken: string };
}

beforeAll(async () => {
  app = await buildApp({
    env: parseEnv({
      NODE_ENV: "test",
      MONGODB_URI: mongoUri,
      WEB_ORIGIN: "http://localhost:5173",
      APP_SECRET: TEST_SECRET,
      PURGE_INTERVAL_MINUTES: "0",
    }),
    logger: false,
    emailProvider: silentEmail,
  });
  baseUrl = await app.listen({ host: "127.0.0.1", port: 0 });
  mongo = new MongoClient(mongoUri);
  await mongo.connect();
});

afterAll(async () => {
  for (const socket of sockets) {
    socket.disconnect();
  }
  await app.close();
  await mongo.db(dbName).dropDatabase();
  await mongo.close();
});

describe("Management realtime events (Socket.IO)", () => {
  it("streams open, reply create/delete and gift delete events to the matching management room", async () => {
    const gift = await createGift();
    const socket = await openSocket(gift.managementToken);

    const openedPromise = nextEvent<{
      openCount: number;
      firstOpenedAt: string;
      lastOpenedAt: string;
    }>(socket, "gift:opened");
    const open = await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: gift.pin }),
    });
    expect(open.status).toBe(200);
    const opened = await openedPromise;
    expect(opened.openCount).toBe(1);
    expect(Number.isNaN(Date.parse(opened.firstOpenedAt))).toBe(false);
    expect(opened.lastOpenedAt).toBe(opened.firstOpenedAt);

    // A second open increments the live count and updates lastOpenedAt.
    const secondOpenPromise = nextEvent<{ openCount: number }>(socket, "gift:opened");
    await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: gift.pin }),
    });
    expect((await secondOpenPromise).openCount).toBe(2);

    const replyForm = (fields: Record<string, string>): FormData => {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) form.set(key, value);
      return form;
    };

    const textEventPromise = nextEvent<Record<string, unknown>>(socket, "reply:created");
    const textResponse = await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/replies`, {
      method: "POST",
      body: replyForm({ pin: gift.pin, kind: "TEXT", text: "Love this!" }),
    });
    expect(textResponse.status).toBe(201);
    const textBody = (await textResponse.json()) as { id: string; deleteToken: string };
    const textEvent = await textEventPromise;
    expect(textEvent).toMatchObject({ id: textBody.id, giftId: gift.id, kind: "TEXT", text: "Love this!" });
    expect(textEvent.deleteToken).toBeUndefined();

    const reactionEventPromise = nextEvent<Record<string, unknown>>(socket, "reply:created");
    await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/replies`, {
      method: "POST",
      body: replyForm({ pin: gift.pin, kind: "REACTION", emoji: "❤️" }),
    });
    expect(await reactionEventPromise).toMatchObject({ kind: "REACTION", emoji: "❤️" });

    const voiceEventPromise = nextEvent<Record<string, unknown>>(socket, "reply:created");
    const voiceForm = replyForm({ pin: gift.pin, kind: "VOICE", audioDurationMs: "1000" });
    voiceForm.set("audio", new Blob([wavBytes], { type: "audio/wav" }), "reply.wav");
    await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/replies`, { method: "POST", body: voiceForm });
    expect(await voiceEventPromise).toMatchObject({
      kind: "VOICE",
      audioDurationMs: 1000,
      hasStoredVoice: true,
    });

    const deletedReplyPromise = nextEvent<{ replyId: string }>(socket, "reply:deleted");
    await fetch(`${baseUrl}/api/v1/replies/${textBody.id}/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deleteToken: textBody.deleteToken }),
    });
    expect(await deletedReplyPromise).toEqual({ replyId: textBody.id });

    const deletedGiftPromise = nextEvent<{ giftId: string }>(socket, "gift:deleted");
    await fetch(`${baseUrl}/api/v1/manage/${gift.managementToken}`, { method: "DELETE" });
    expect(await deletedGiftPromise).toEqual({ giftId: gift.id });

    socket.disconnect();
  });

  it("rejects invalid tokens and never leaks events between gifts", async () => {
    const socket = connectSocket(baseUrl, {
      auth: { token: "not-a-real-token" },
      transports: ["websocket"],
      reconnection: false,
    });
    sockets.push(socket);
    const error = await new Promise<Error>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("no connect_error received")), 4000);
      socket.once("connect_error", (err) => {
        clearTimeout(timer);
        resolve(err);
      });
    });
    expect(error.message).toContain("unauthorized");
    expect(socket.connected).toBe(false);
    socket.disconnect();

    const giftA = await createGift();
    const giftB = await createGift();
    const socketB = await openSocket(giftB.managementToken);
    let leaked = false;
    socketB.on("gift:opened", () => {
      leaked = true;
    });

    await fetch(`${baseUrl}/api/v1/gifts/${giftA.id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: giftA.pin }),
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(leaked).toBe(false);
    socketB.disconnect();
  });
});
