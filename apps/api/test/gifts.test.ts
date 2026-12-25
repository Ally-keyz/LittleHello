import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { MongoStore } from "../src/db/mongo.js";
import { purgeExpiredGifts } from "../src/jobs/purgeExpired.js";
import type { EmailMessage, EmailProvider } from "../src/lib/email.js";

const dbName = `littlehello_test_${process.pid}_${Date.now()}`;
const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;
const TEST_SECRET = "test-secret-that-is-at-least-32-characters-long";

// Minimal WAV header: RIFF....WAVE + a few data bytes.
const audioBytes = new Uint8Array([
  ...Buffer.from("RIFF"),
  0x24, 0x00, 0x00, 0x00,
  ...Buffer.from("WAVE"),
  0x66, 0x6d, 0x74, 0x20,
  1, 2, 3, 4,
]);

class CapturingEmailProvider implements EmailProvider {
  readonly name = "capturing";
  readonly messages: EmailMessage[] = [];
  failNext = false;

  async send(message: EmailMessage): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("Email provider unavailable");
    }
    this.messages.push(message);
  }
}

let app: FastifyInstance;
let baseUrl: string;
let emails: CapturingEmailProvider;
let mongo: MongoClient;

function giftForm(overrides: Record<string, unknown> = {}, audio = true): FormData {
  const metadata = {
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
  };
  const form = new FormData();
  form.set("metadata", JSON.stringify(metadata));
  if (audio) {
    form.set("audio", new Blob([audioBytes], { type: "audio/wav" }), "voice.wav");
  }
  return form;
}

function replyForm(fields: Record<string, string>, audio = false): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.set(key, value);
  }
  if (audio) {
    form.set("audio", new Blob([audioBytes], { type: "audio/wav" }), "reply.wav");
  }
  return form;
}

async function createGift(overrides: Record<string, unknown> = {}, audio = true) {
  const response = await fetch(`${baseUrl}/api/v1/gifts`, {
    method: "POST",
    body: giftForm(overrides, audio),
  });
  expect(response.status).toBe(201);
  return (await response.json()) as Record<string, unknown> & {
    id: string;
    pin: string;
    managementToken: string;
    emailSent: boolean;
  };
}

beforeAll(async () => {
  emails = new CapturingEmailProvider();
  app = await buildApp({
    env: parseEnv({
      NODE_ENV: "test",
      MONGODB_URI: mongoUri,
      WEB_ORIGIN: "http://localhost:5173",
      APP_PUBLIC_URL: "https://littlehello.example",
      APP_SECRET: TEST_SECRET,
      AUDIO_TOKEN_TTL_SECONDS: "600",
      PIN_MAX_ATTEMPTS: "3",
      PIN_LOCK_MINUTES: "1",
      PURGE_INTERVAL_MINUTES: "0",
    }),
    logger: false,
    emailProvider: emails,
  });
  baseUrl = await app.listen({ host: "127.0.0.1", port: 0 });
  mongo = new MongoClient(mongoUri);
  await mongo.connect();
});

afterAll(async () => {
  await app.close();
  await mongo.db(dbName).dropDatabase();
  await mongo.close();
});

describe("Gift API with MongoDB", () => {
  it("publishes, emails, stores only protected PIN material, and opens with the PIN", async () => {
    const created = await createGift();
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.pin).toMatch(/^\d{4}$/);
    expect(typeof created.managementToken).toBe("string");
    expect((created.managementToken as string).length).toBeGreaterThanOrEqual(40);
    expect(created.recipientName).toBe("Amina");
    expect(created.plan).toBe("FREE");
    expect(created.pinRequired).toBe(true);
    expect(created.emailSent).toBe(true);

    const id = created.id;
    const pin = created.pin;
    const managementToken = created.managementToken;

    // Confirmation email carries the gift link, PIN and private management link,
    // plus a branded HTML version in the site palette.
    const email = emails.messages.at(-1);
    expect(email?.to).toBe("sam@example.com");
    expect(email?.text).toContain(`https://littlehello.example/gift/${id}`);
    expect(email?.text).toContain(`PIN: ${pin}`);
    expect(email?.text).toContain(`https://littlehello.example/manage/${managementToken}`);
    expect(email?.html).toContain("<!doctype html>");
    expect(email?.html).toContain("#f25a1c");
    expect(email?.html).toContain("PIN to open");
    expect(email?.html).toContain(pin);
    expect(email?.html).toContain(`https://littlehello.example/manage/${managementToken}`);

    // MongoDB must not contain a plaintext `pin` field or raw management token.
    const rawGift = await mongo.db(dbName).collection("gifts").findOne({ _id: id as never });
    expect(rawGift).toBeTruthy();
    expect(rawGift?.pin).toBeUndefined();
    expect(rawGift?.pinHash).toMatch(/^[0-9a-f]{64}$/);
    expect(rawGift?.pinEncrypted).not.toContain(pin);
    expect(rawGift?.managementTokenHash).not.toBe(managementToken);
    expect(JSON.stringify(rawGift)).not.toContain(`"pin":"${pin}"`);

    const publicGiftResponse = await fetch(`${baseUrl}/api/v1/gifts/${id}`);
    expect(publicGiftResponse.status).toBe(200);
    const publicGift = (await publicGiftResponse.json()) as Record<string, unknown>;
    expect(publicGift.recipientName).toBe("Amina");
    expect(publicGift.pinRequired).toBe(true);
    expect(publicGift.pin).toBeUndefined();
    expect(publicGift.pinHash).toBeUndefined();
    expect(publicGift.pinEncrypted).toBeUndefined();
    expect(publicGift.managementToken).toBeUndefined();
    expect(publicGift.senderEmail).toBeUndefined();

    // Gift audio requires a valid audio token or the management token.
    expect((await fetch(`${baseUrl}/api/v1/gifts/${id}/audio`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/v1/gifts/${id}/audio?token=bogus`)).status).toBe(401);
    const managedAudio = await fetch(
      `${baseUrl}/api/v1/gifts/${id}/audio?manage=${encodeURIComponent(managementToken)}`,
    );
    expect(managedAudio.status).toBe(200);
    expect(managedAudio.headers.get("content-type")).toBe("audio/wav");
    expect(new Uint8Array(await managedAudio.arrayBuffer())).toEqual(audioBytes);

    const wrongPin = await fetch(`${baseUrl}/api/v1/gifts/${id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "0000" }),
    });
    expect(wrongPin.status).toBe(401);

    const open = await fetch(`${baseUrl}/api/v1/gifts/${id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin }),
    });
    expect(open.status).toBe(200);
    const opened = (await open.json()) as {
      ok: boolean;
      openCount: number;
      audioToken: string;
      audioTokenExpiresAt: string;
    };
    expect(opened).toMatchObject({ ok: true, openCount: 1 });
    expect(typeof opened.audioToken).toBe("string");
    expect(Date.parse(opened.audioTokenExpiresAt)).toBeGreaterThan(Date.now());

    const tokenAudio = await fetch(
      `${baseUrl}/api/v1/gifts/${id}/audio?token=${encodeURIComponent(opened.audioToken)}`,
    );
    expect(tokenAudio.status).toBe(200);
    expect(new Uint8Array(await tokenAudio.arrayBuffer())).toEqual(audioBytes);

    const badReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ pin: "0000", kind: "TEXT", text: "Nope" }),
    });
    expect(badReply.status).toBe(401);

    const textReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ pin, kind: "TEXT", text: "  Thank you for this.  " }),
    });
    expect(textReply.status).toBe(201);
    const textBody = (await textReply.json()) as Record<string, unknown>;
    expect(textBody.text).toBe("Thank you for this.");
    expect(typeof textBody.deleteToken).toBe("string");

    const reactionReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ pin, kind: "REACTION", emoji: "🔥" }),
    });
    expect(reactionReply.status).toBe(201);

    const voiceReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ pin, kind: "VOICE", audioDurationMs: "1000" }, true),
    });
    expect(voiceReply.status).toBe(201);
    const voiceBody = (await voiceReply.json()) as Record<string, unknown>;
    expect(voiceBody.audioDurationMs).toBe(1000);

    // Reply audio is private: management token or the gift's audio token.
    expect((await fetch(`${baseUrl}/api/v1/replies/${voiceBody.id as string}/audio`)).status).toBe(401);
    const replyAudio = await fetch(
      `${baseUrl}/api/v1/replies/${voiceBody.id as string}/audio?manage=${encodeURIComponent(managementToken)}`,
    );
    expect(replyAudio.status).toBe(200);
    expect(new Uint8Array(await replyAudio.arrayBuffer())).toEqual(audioBytes);
    const replyAudioViaGiftToken = await fetch(
      `${baseUrl}/api/v1/replies/${voiceBody.id as string}/audio?token=${encodeURIComponent(opened.audioToken)}`,
    );
    expect(replyAudioViaGiftToken.status).toBe(200);

    const managementResponse = await fetch(`${baseUrl}/api/v1/manage/${managementToken}`);
    expect(managementResponse.status).toBe(200);
    const management = (await managementResponse.json()) as {
      gift: Record<string, unknown>;
      replies: Array<Record<string, unknown>>;
    };
    expect(management.gift.pin).toBe(pin);
    expect(management.gift.pinRequired).toBe(true);
    expect(management.gift.pinHash).toBeUndefined();
    expect(management.gift.openCount).toBe(1);
    expect(management.gift.firstOpenedAt).toBeTruthy();
    expect(management.replies).toHaveLength(3);
    expect(management.replies.map((reply) => reply.kind)).toEqual(["TEXT", "REACTION", "VOICE"]);
    expect(management.replies[0]?.deleteToken).toBeUndefined();

    // The sender can ask for the management link to be emailed again.
    const beforeResend = emails.messages.length;
    const resend = await fetch(`${baseUrl}/api/v1/manage/${managementToken}/email`, {
      method: "POST",
    });
    expect(resend.status).toBe(200);
    expect((await resend.json()) as Record<string, unknown>).toEqual({
      ok: true,
      sentTo: "sam@example.com",
    });
    expect(emails.messages.length).toBe(beforeResend + 1);
    expect(emails.messages.at(-1)?.text).toContain(`/manage/${managementToken}`);
    expect(emails.messages.at(-1)?.text).toContain(`PIN: ${pin}`);

    const deleteReply = await fetch(`${baseUrl}/api/v1/replies/${textBody.id as string}/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deleteToken: textBody.deleteToken }),
    });
    expect(deleteReply.status).toBe(200);
    const deleteAgain = await fetch(`${baseUrl}/api/v1/replies/${textBody.id as string}/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deleteToken: textBody.deleteToken }),
    });
    expect(deleteAgain.status).toBe(404);

    const deleted = await fetch(`${baseUrl}/api/v1/manage/${managementToken}`, {
      method: "DELETE",
    });
    expect(deleted.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/gifts/${id}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/gifts/${id}/audio?token=${opened.audioToken}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/manage/${managementToken}`)).status).toBe(404);
  });

  it("publishes a no-PIN gift that opens from the link alone and accepts replies without a PIN", async () => {
    const response = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: giftForm({ requirePin: false }),
    });
    expect(response.status).toBe(201);
    const created = (await response.json()) as Record<string, unknown>;
    const id = created.id as string;
    const managementToken = created.managementToken as string;
    expect(created.pin).toBeNull();
    expect(created.pinRequired).toBe(false);
    expect(created.emailSent).toBe(true);

    // Email is branded, carries the management link and says no PIN is needed.
    const createdEmail = emails.messages.at(-1);
    expect(createdEmail?.text).toContain(`https://littlehello.example/gift/${id}`);
    expect(createdEmail?.text).toContain("No PIN needed");
    expect(createdEmail?.text).not.toContain("PIN:");
    expect(createdEmail?.html).toContain("#f25a1c");
    expect(createdEmail?.html).toContain("No PIN needed");
    expect(createdEmail?.html).not.toContain("PIN to open");
    expect(createdEmail?.html).toContain(`https://littlehello.example/manage/${managementToken}`);

    // No PIN material at rest: no hash, salt, encrypted PIN or plaintext field.
    const rawGift = await mongo.db(dbName).collection("gifts").findOne({ _id: id as never });
    expect(rawGift?.pinRequired).toBe(false);
    expect(rawGift?.pinHash).toBeNull();
    expect(rawGift?.pinSalt).toBeNull();
    expect(rawGift?.pinEncrypted).toBeNull();
    expect(rawGift?.pin).toBeUndefined();

    const publicGift = (await (
      await fetch(`${baseUrl}/api/v1/gifts/${id}`)
    ).json()) as Record<string, unknown>;
    expect(publicGift.pinRequired).toBe(false);
    expect(publicGift.pin).toBeUndefined();
    expect(publicGift.pinHash).toBeUndefined();

    // Opening needs no PIN at all: `{}` and an empty PIN both count and return a token.
    const openWithoutPin = await fetch(`${baseUrl}/api/v1/gifts/${id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(openWithoutPin.status).toBe(200);
    const opened = (await openWithoutPin.json()) as {
      ok: boolean;
      openCount: number;
      audioToken: string;
    };
    expect(opened).toMatchObject({ ok: true, openCount: 1 });
    expect(typeof opened.audioToken).toBe("string");

    const openWithEmptyPin = await fetch(`${baseUrl}/api/v1/gifts/${id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: "" }),
    });
    expect(openWithEmptyPin.status).toBe(200);
    expect(((await openWithEmptyPin.json()) as { openCount: number }).openCount).toBe(2);

    // Audio is available with the token returned by that open.
    const audio = await fetch(
      `${baseUrl}/api/v1/gifts/${id}/audio?token=${encodeURIComponent(opened.audioToken)}`,
    );
    expect(audio.status).toBe(200);

    // Replies skip the PIN check when the gift has no PIN.
    const textReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ kind: "TEXT", text: "No PIN needed to reply." }),
    });
    expect(textReply.status).toBe(201);
    const reactionReply = await fetch(`${baseUrl}/api/v1/gifts/${id}/replies`, {
      method: "POST",
      body: replyForm({ pin: "anything", kind: "REACTION", emoji: "🎉" }),
    });
    expect(reactionReply.status).toBe(201);

    // Management shows no PIN and the reminder email also omits it.
    const managementResponse = await fetch(`${baseUrl}/api/v1/manage/${managementToken}`);
    expect(managementResponse.status).toBe(200);
    const management = (await managementResponse.json()) as {
      gift: Record<string, unknown>;
      replies: Array<Record<string, unknown>>;
    };
    expect(management.gift.pin).toBeNull();
    expect(management.gift.pinRequired).toBe(false);
    expect(management.gift.openCount).toBe(2);
    expect(management.replies).toHaveLength(2);

    const resend = await fetch(`${baseUrl}/api/v1/manage/${managementToken}/email`, {
      method: "POST",
    });
    expect(resend.status).toBe(200);
    expect(emails.messages.at(-1)?.text).toContain("No PIN needed");
    expect(emails.messages.at(-1)?.text).not.toContain("PIN:");
    expect(emails.messages.at(-1)?.html).toContain("No PIN needed");
    expect(emails.messages.at(-1)?.html).not.toContain("PIN to open");

    // Clean up.
    expect(
      (await fetch(`${baseUrl}/api/v1/manage/${managementToken}`, { method: "DELETE" })).status,
    ).toBe(200);
  });

  it("locks a gift's PIN after repeated failures and keeps other gifts unaffected", async () => {
    const target = await createGift({}, false);
    const other = await createGift({}, false);

    const attempt = (id: string, pin: string) =>
      fetch(`${baseUrl}/api/v1/gifts/${id}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin }),
      });

    expect((await attempt(target.id, "0000")).status).toBe(401);
    expect((await attempt(target.id, "1111")).status).toBe(401);
    const locked = await attempt(target.id, "2222");
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toBeTruthy();
    expect(((await locked.json()) as { error: string }).error).toBe("pin_locked");

    // Even the correct PIN is refused while the lock is active.
    const correctWhileLocked = await attempt(target.id, target.pin);
    expect(correctWhileLocked.status).toBe(429);

    // Reply attempts also respect the lock and contribute failures.
    const replyWhileLocked = await fetch(`${baseUrl}/api/v1/gifts/${target.id}/replies`, {
      method: "POST",
      body: replyForm({ pin: target.pin, kind: "TEXT", text: "Locked out" }),
    });
    expect(replyWhileLocked.status).toBe(429);

    const otherOpen = await attempt(other.id, other.pin);
    expect(otherOpen.status).toBe(200);

    // A successful open resets failures for a gift that is not locked yet.
    const third = await createGift({}, false);
    expect((await attempt(third.id, "0000")).status).toBe(401);
    expect((await attempt(third.id, third.pin)).status).toBe(200);
    const doc = await mongo.db(dbName).collection("gifts").findOne({ _id: third.id as never });
    expect(doc?.pinFailedAttempts).toBe(0);
    expect(doc?.pinLockedUntil).toBeNull();
  });

  it("rejects invalid metadata and non-audio or disguised uploads", async () => {
    const badMetadata = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: giftForm({ recipientName: "", senderEmail: "not-an-email" }),
    });
    expect(badMetadata.status).toBe(400);

    const textForm = giftForm({}, false);
    textForm.set("audio", new Blob(["hello"], { type: "text/plain" }), "note.txt");
    const badMime = await fetch(`${baseUrl}/api/v1/gifts`, { method: "POST", body: textForm });
    expect(badMime.status).toBe(415);

    // Claims audio/wav but the bytes are plain text — magic-byte check rejects it.
    const disguisedForm = giftForm({}, false);
    disguisedForm.set("audio", new Blob(["not really audio"], { type: "audio/wav" }), "fake.wav");
    const disguised = await fetch(`${baseUrl}/api/v1/gifts`, { method: "POST", body: disguisedForm });
    expect(disguised.status).toBe(415);
    expect(((await disguised.json()) as { message: string }).message).toContain("playable audio");

    const gift = await createGift({}, false);
    const fakeVoiceReply = await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/replies`, {
      method: "POST",
      body: (() => {
        const form = new FormData();
        form.set("pin", gift.pin);
        form.set("kind", "VOICE");
        form.set("audioDurationMs", "1000");
        form.set("audio", new Blob(["fake"], { type: "audio/webm" }), "reply.webm");
        return form;
      })(),
    });
    expect(fakeVoiceReply.status).toBe(415);
  });

  it("purges expired gifts, their replies and GridFS audio while keeping live gifts", async () => {
    const expired = await createGift();
    const live = await createGift();
    await fetch(`${baseUrl}/api/v1/gifts/${expired.id}/replies`, {
      method: "POST",
      body: replyForm({ pin: expired.pin, kind: "TEXT", text: "Old note" }),
    });
    await fetch(`${baseUrl}/api/v1/gifts/${expired.id}/replies`, {
      method: "POST",
      body: replyForm({ pin: expired.pin, kind: "VOICE", audioDurationMs: "1000" }, true),
    });
    await mongo
      .db(dbName)
      .collection("gifts")
      .updateOne({ _id: expired.id as never }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const purgeStore = new MongoStore(mongoUri);
    try {
      const result = await purgeExpiredGifts(purgeStore);
      expect(result).toEqual({ gifts: 1, replies: 2, audioFiles: 2 });
      // Running again is a no-op.
      expect(await purgeExpiredGifts(purgeStore)).toEqual({ gifts: 0, replies: 0, audioFiles: 0 });
    } finally {
      await purgeStore.close();
    }

    expect((await fetch(`${baseUrl}/api/v1/gifts/${expired.id}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/manage/${expired.managementToken}`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/gifts/${live.id}`)).status).toBe(200);
    expect(
      await mongo.db(dbName).collection("replies").countDocuments({ giftId: expired.id }),
    ).toBe(0);
  });

  it("does not fail publishing when email delivery fails, and reports resend failures", async () => {
    const failingEmails = new CapturingEmailProvider();
    failingEmails.failNext = true;
    const failingApp = await buildApp({
      env: parseEnv({
        NODE_ENV: "test",
        MONGODB_URI: mongoUri,
        APP_SECRET: TEST_SECRET,
        PURGE_INTERVAL_MINUTES: "0",
      }),
      logger: false,
      emailProvider: failingEmails,
    });
    const failingUrl = await failingApp.listen({ host: "127.0.0.1", port: 0 });
    try {
      const created = await fetch(`${failingUrl}/api/v1/gifts`, {
        method: "POST",
        body: giftForm({}, false),
      });
      expect(created.status).toBe(201);
      const body = (await created.json()) as { emailSent: boolean; managementToken: string };
      expect(body.emailSent).toBe(false);

      failingEmails.failNext = true;
      const resend = await fetch(`${failingUrl}/api/v1/manage/${body.managementToken}/email`, {
        method: "POST",
      });
      expect(resend.status).toBe(502);
      expect(((await resend.json()) as { error: string }).error).toBe("email_failed");
    } finally {
      await failingApp.close();
    }
  });
});
