import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import type { EmailMessage, EmailProvider } from "../src/lib/email.js";
import type { ImageStore, ImageUploadInput, StoredImage } from "../src/lib/imageStore.js";

const dbName = `littlehello_group_test_${process.pid}_${Date.now()}`;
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

// Minimal PNG header + IHDR bytes.
const pngBytes = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

class NoopEmailProvider implements EmailProvider {
  readonly name = "noop";
  readonly messages: EmailMessage[] = [];
  async send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
  }
}

class CapturingImageStore implements ImageStore {
  readonly name = "capturing";
  readonly deleted: string[] = [];
  private seq = 0;

  async uploadImage(_input: ImageUploadInput): Promise<StoredImage> {
    this.seq += 1;
    return {
      url: `https://images.example/group-${this.seq}.png`,
      publicId: `group-img-${this.seq}`,
    };
  }

  async deleteImage(publicId: string): Promise<void> {
    this.deleted.push(publicId);
  }
}

function futureDeadline(days = 2): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function contributionForm(
  metadata: Record<string, unknown>,
  options: { audio?: boolean; image?: boolean } = {},
): FormData {
  const form = new FormData();
  form.set("metadata", JSON.stringify(metadata));
  if (options.audio !== false) {
    form.set("audio", new Blob([audioBytes], { type: "audio/wav" }), "voice.wav");
  }
  if (options.image) {
    form.set("image", new Blob([pngBytes], { type: "image/png" }), "photo.png");
  }
  return form;
}

let app: FastifyInstance;
let baseUrl: string;
let mongo: MongoClient;
let imageStore: CapturingImageStore;

beforeAll(async () => {
  imageStore = new CapturingImageStore();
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
    emailProvider: new NoopEmailProvider(),
    imageStore,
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

describe("Group Voice Surprise API", () => {
  it("runs the full lifecycle: create, contribute, reorder, remove, publish, listen, delete", async () => {
    // 1. Create group surprise
    const createRes = await fetch(`${baseUrl}/api/v1/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        occasion: "birthday",
        recipientName: "Amina",
        senderName: "Sam",
        dedication: "A birthday surprise from all of us!",
        invitationDeadline: futureDeadline(3),
        maxContributors: 3,
        requirePin: true,
        melodySlug: "placeholder-birthday-1",
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      group: { id: string; maxContributors: number; contributionCount: number; spotsLeft: number; status: string };
      creatorToken: string;
      inviteToken: string;
      inviteUrl: string;
      manageUrl: string;
    };
    expect(created.group.status).toBe("COLLECTING");
    expect(created.group.spotsLeft).toBe(3);
    expect(created.inviteUrl).toContain(`/group/invite/${created.inviteToken}`);
    expect(created.manageUrl).toContain(`/group/manage/${created.creatorToken}`);

    // 2. Public invite lookup (no account needed)
    const inviteRes = await fetch(`${baseUrl}/api/v1/groups/invite/${created.inviteToken}`);
    expect(inviteRes.status).toBe(200);
    const inviteData = (await inviteRes.json()) as {
      group: { recipientName: string; isClosed: boolean; spotsLeft: number };
    };
    expect(inviteData.group.recipientName).toBe("Amina");
    expect(inviteData.group.isClosed).toBe(false);
    expect(inviteData.group.spotsLeft).toBe(3);

    // 3. Submit three contributions (filling the group)
    const c1Res = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm(
          { displayName: "Maya", dedication: "Happy birthday!", audioDurationMs: 2400 },
          { image: true },
        ),
      },
    );
    expect(c1Res.status).toBe(201);
    const c1 = (await c1Res.json()) as { contribution: { id: string; imageUrl: string | null; order: number } };
    expect(c1.contribution.order).toBe(0);
    expect(c1.contribution.imageUrl).toContain("https://images.example/group-");

    const c2Res = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm({ displayName: "Tariq", audioDurationMs: 1800 }),
      },
    );
    expect(c2Res.status).toBe(201);
    const c2 = (await c2Res.json()) as { contribution: { id: string; order: number } };
    expect(c2.contribution.order).toBe(1);

    const c3Res = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm(
          { displayName: "Lina", dedication: "Miss you!", audioDurationMs: 3100 },
          { image: true },
        ),
      },
    );
    expect(c3Res.status).toBe(201);
    const c3 = (await c3Res.json()) as { contribution: { id: string; order: number } };
    expect(c3.contribution.order).toBe(2);

    // 4. Rejects a 4th contributor when full
    const fullRes = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm({ displayName: "Extra", audioDurationMs: 1200 }),
      },
    );
    expect(fullRes.status).toBe(409);

    // 5. Creator cannot lower maxContributors below current count
    const badPatch = await fetch(`${baseUrl}/api/v1/groups/manage/${created.creatorToken}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ maxContributors: 2 }),
    });
    expect(badPatch.status).toBe(409);

    // 6. Creator can preview audio
    const previewAudio = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/contributions/${c1.contribution.id}/audio`,
    );
    expect(previewAudio.status).toBe(200);
    expect(previewAudio.headers.get("content-type")).toBe("audio/wav");

    // 7. Creator removes middle contribution (c2)
    const delRes = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/contributions/${c2.contribution.id}`,
      { method: "DELETE" },
    );
    expect(delRes.status).toBe(200);

    // 8. Creator reorders remaining contributions [c3, c1]
    const reorderRes = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/reorder`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contributionIds: [c3.contribution.id, c1.contribution.id] }),
      },
    );
    expect(reorderRes.status).toBe(200);

    const manageRes = await fetch(`${baseUrl}/api/v1/groups/manage/${created.creatorToken}`);
    expect(manageRes.status).toBe(200);
    const managed = (await manageRes.json()) as {
      inviteToken: string | null;
      contributions: { id: string; displayName: string; order: number }[];
    };
    expect(managed.inviteToken).toBe(created.inviteToken);
    expect(managed.contributions.map((c) => c.displayName)).toEqual(["Lina", "Maya"]);

    // 9. Creator publishes the group surprise
    const publishRes = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "FREE", requirePin: true }),
      },
    );
    expect(publishRes.status).toBe(201);
    const published = (await publishRes.json()) as {
      giftId: string;
      pin: string;
      managementToken: string;
      contributionCount: number;
    };
    expect(published.contributionCount).toBe(2);
    expect(published.pin).toMatch(/^\d{4}$/);

    // 10. Recipient fetches published group gift & verifies audio protection
    const giftRes = await fetch(`${baseUrl}/api/v1/gifts/${published.giftId}`);
    expect(giftRes.status).toBe(200);
    const gift = (await giftRes.json()) as {
      kind: string;
      contributions: { id: string; displayName: string }[];
    };
    expect(gift.kind).toBe("GROUP");
    expect(gift.contributions.map((c) => c.displayName)).toEqual(["Lina", "Maya"]);

    const unauthAudio = await fetch(
      `${baseUrl}/api/v1/gifts/${published.giftId}/contributions/${c3.contribution.id}/audio`,
    );
    expect(unauthAudio.status).toBe(401);

    const openRes = await fetch(`${baseUrl}/api/v1/gifts/${published.giftId}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: published.pin }),
    });
    expect(openRes.status).toBe(200);
    const opened = (await openRes.json()) as { audioToken: string };

    const authAudio = await fetch(
      `${baseUrl}/api/v1/gifts/${published.giftId}/contributions/${c3.contribution.id}/audio?token=${encodeURIComponent(opened.audioToken)}`,
    );
    expect(authAudio.status).toBe(200);
    expect(authAudio.headers.get("content-type")).toBe("audio/wav");

    // 11. Deleting the published gift cleans up images once each
    const deleteGiftRes = await fetch(`${baseUrl}/api/v1/manage/${published.managementToken}`, {
      method: "DELETE",
    });
    expect(deleteGiftRes.status).toBe(200);
    expect(new Set(imageStore.deleted).size).toBe(2);
    expect(imageStore.deleted.length).toBe(2);
  });

  it("supports publishing a group surprise without a PIN", async () => {
    const createRes = await fetch(`${baseUrl}/api/v1/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        occasion: "thank_you",
        recipientName: "Jordan",
        senderName: "Team",
        dedication: "Thank you for everything!",
        invitationDeadline: futureDeadline(1),
        maxContributors: 4,
        requirePin: false,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { creatorToken: string; inviteToken: string };

    const cRes = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm({ displayName: "Alex", audioDurationMs: 1500 }),
      },
    );
    expect(cRes.status).toBe(201);

    const pubRes = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/publish`,
      { method: "POST" },
    );
    expect(pubRes.status).toBe(201);
    const pub = (await pubRes.json()) as { giftId: string; pin: string | null; pinRequired: boolean };
    expect(pub.pinRequired).toBe(false);
    expect(pub.pin).toBeNull();

    const openRes = await fetch(`${baseUrl}/api/v1/gifts/${pub.giftId}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(openRes.status).toBe(200);
  });

  it("rejects contributions without audio or to unknown invite tokens", async () => {
    const notFound = await fetch(`${baseUrl}/api/v1/groups/invite/does-not-exist`);
    expect(notFound.status).toBe(404);

    const createRes = await fetch(`${baseUrl}/api/v1/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        occasion: "love",
        recipientName: "Sam",
        senderName: "Pat",
        dedication: "Love from all",
        invitationDeadline: futureDeadline(1),
        maxContributors: 2,
      }),
    });
    const created = (await createRes.json()) as { inviteToken: string; creatorToken: string };

    const noAudio = await fetch(
      `${baseUrl}/api/v1/groups/invite/${created.inviteToken}/contributions`,
      {
        method: "POST",
        body: contributionForm({ displayName: "Pat", audioDurationMs: 1000 }, { audio: false }),
      },
    );
    expect(noAudio.status).toBe(400);

    const emptyPublish = await fetch(
      `${baseUrl}/api/v1/groups/manage/${created.creatorToken}/publish`,
      { method: "POST" },
    );
    expect(emptyPublish.status).toBe(400);
  });
});
