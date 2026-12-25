import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { MongoStore } from "../src/db/mongo.js";
import { purgeExpiredGifts } from "../src/jobs/purgeExpired.js";
import type { EmailMessage, EmailProvider } from "../src/lib/email.js";
import { sniffImageMime } from "../src/lib/imageSniff.js";
import {
  CloudinaryImageStore,
  GridFsImageStore,
  ResilientImageStore,
  type ImageStore,
  type ImageUploadInput,
} from "../src/lib/imageStore.js";

const silentEmail: EmailProvider = {
  name: "silent",
  async send(_message: EmailMessage): Promise<void> {},
};

const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function metadata(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    occasion: "birthday",
    plan: "FREE",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "For Amina — a little moment.",
    senderEmail: "sam@example.com",
    melodySlug: "placeholder-birthday-1",
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    voiceDurationMs: 1000,
    ...overrides,
  });
}

function imageForm(
  images: Blob | Blob[],
  filename = "photo.png",
  overrides: Record<string, unknown> = {},
) {
  const form = new FormData();
  form.set("metadata", metadata(overrides));
  const list = Array.isArray(images) ? images : [images];
  list.forEach((image, index) => {
    form.append("image", image, list.length === 1 ? filename : `photo-${index + 1}.png`);
  });
  return form;
}

describe("image format sniffing", () => {
  it.each([
    ["jpeg", [0xff, 0xd8, 0xff, 0xe0], "image/jpeg"],
    ["png", [...PNG_BYTES.subarray(0, 8)], "image/png"],
    ["gif", [...Buffer.from("GIF89a")], "image/gif"],
    ["webp", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")], "image/webp"],
    ["avif", [0, 0, 0, 0x20, ...Buffer.from("ftypavif")], "image/avif"],
  ])("recognises %s", (_name, bytes, expected) => {
    expect(sniffImageMime(new Uint8Array(bytes))).toBe(expected);
  });

  it.each([
    ["text", [...Buffer.from("hello world")]],
    ["pdf", [...Buffer.from("%PDF-1.7")]],
    ["heic", [0, 0, 0, 0x20, ...Buffer.from("ftypheic")]],
    ["empty", []],
  ])("rejects %s", (_name, bytes) => {
    expect(sniffImageMime(new Uint8Array(bytes))).toBeNull();
  });
});

describe("Cloudinary image store", () => {
  it("signs and uploads images, then signs deletes", async () => {
    const secret = "cloudinary-test-secret";
    const fetchImpl = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/image/upload")) {
        return new Response(
          JSON.stringify({
            secure_url: "https://res.cloudinary.com/test-cloud/image/upload/v1/littlehello/gifts/abc.png",
            public_id: "littlehello/gifts/abc",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/image/destroy")) {
        return new Response(JSON.stringify({ result: "ok" }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });
    const store = new CloudinaryImageStore({
      cloudName: "test-cloud",
      apiKey: "test-key",
      apiSecret: secret,
      folder: "littlehello/gifts",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const uploaded = await store.uploadImage({
      bytes: PNG_BYTES,
      mimeType: "image/png",
      giftId: "gift-1",
    });
    expect(uploaded).toEqual({
      url: "https://res.cloudinary.com/test-cloud/image/upload/v1/littlehello/gifts/abc.png",
      publicId: "littlehello/gifts/abc",
    });

    const [uploadUrl, uploadInit] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(uploadUrl).toBe("https://api.cloudinary.com/v1_1/test-cloud/image/upload");
    expect(uploadInit.method).toBe("POST");
    const uploadForm = uploadInit.body as FormData;
    expect(uploadForm.get("api_key")).toBe("test-key");
    expect(uploadForm.get("folder")).toBe("littlehello/gifts");
    const uploadTimestamp = String(uploadForm.get("timestamp"));
    const uploadSignature = createHash("sha1")
      .update(`folder=littlehello/gifts&timestamp=${uploadTimestamp}${secret}`)
      .digest("hex");
    expect(uploadForm.get("signature")).toBe(uploadSignature);
    const file = uploadForm.get("file");
    expect(file).toBeInstanceOf(Blob);
    expect((file as Blob).type).toBe("image/png");
    expect((file as File).name).toBe("gift-gift-1.png");

    await store.deleteImage("littlehello/gifts/abc");
    const [destroyUrl, destroyInit] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(destroyUrl).toBe("https://api.cloudinary.com/v1_1/test-cloud/image/destroy");
    const destroyForm = destroyInit.body as FormData;
    expect(destroyForm.get("public_id")).toBe("littlehello/gifts/abc");
    const destroyTimestamp = String(destroyForm.get("timestamp"));
    expect(destroyForm.get("signature")).toBe(
      createHash("sha1")
        .update(`public_id=littlehello/gifts/abc&timestamp=${destroyTimestamp}${secret}`)
        .digest("hex"),
    );
  });

  it("surfaces Cloudinary upload and delete failures", async () => {
    const failing = new CloudinaryImageStore({
      cloudName: "test-cloud",
      apiKey: "test-key",
      apiSecret: "secret",
      folder: "littlehello/gifts",
      fetchImpl: vi.fn(async () => new Response("nope", { status: 401 })) as unknown as typeof fetch,
    });
    await expect(
      failing.uploadImage({ bytes: PNG_BYTES, mimeType: "image/png", giftId: "g1" }),
    ).rejects.toThrow("status 401");
    await expect(failing.deleteImage("littlehello/gifts/abc")).rejects.toThrow("status 401");
  });
});

describe("Resilient image storage", () => {
  const input: ImageUploadInput = {
    bytes: PNG_BYTES,
    mimeType: "image/png",
    giftId: "gift-resilient",
  };

  it("retries the primary provider and uses it when a retry succeeds", async () => {
    let calls = 0;
    const primary: ImageStore = {
      name: "primary",
      async uploadImage() {
        calls += 1;
        if (calls === 1) {
          throw new Error("connect timeout");
        }
        return { url: "https://res.cloudinary.com/demo/image/upload/v1/a.png", publicId: "littlehello/gifts/a" };
      },
      async deleteImage() {},
    };
    const fallback: ImageStore = {
      name: "fallback",
      uploadImage: vi.fn(async () => ({ url: "/api/v1/images/f", publicId: "f".repeat(24) })),
      deleteImage: vi.fn(async () => undefined),
    };
    const logger = { warn: vi.fn() };
    const resilient = new ResilientImageStore(primary, fallback, logger, 2, 1);

    const uploaded = await resilient.uploadImage(input);
    expect(uploaded.publicId).toBe("littlehello/gifts/a");
    expect(calls).toBe(2);
    expect(fallback.uploadImage).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();

    await resilient.deleteImage(uploaded.publicId);
    expect(fallback.deleteImage).not.toHaveBeenCalled();
  });

  it("falls back to GridFS when Cloudinary stays unreachable and routes deletes by id", async () => {
    const primary: ImageStore = {
      name: "cloudinary",
      uploadImage: vi.fn(async () => {
        throw new Error("Cloudinary image upload failed (status 504): timeout");
      }),
      deleteImage: vi.fn(async () => undefined),
    };
    const fallback: ImageStore = {
      name: "gridfs",
      uploadImage: vi.fn(async () => ({
        url: `/api/v1/images/${"a".repeat(24)}`,
        publicId: "a".repeat(24),
      })),
      deleteImage: vi.fn(async () => undefined),
    };
    const logger = { warn: vi.fn() };
    const resilient = new ResilientImageStore(primary, fallback, logger, 2, 1);

    const uploaded = await resilient.uploadImage(input);
    expect(uploaded).toEqual({
      url: `/api/v1/images/${"a".repeat(24)}`,
      publicId: "a".repeat(24),
    });
    expect(primary.uploadImage).toHaveBeenCalledTimes(2);
    expect(fallback.uploadImage).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect((logger.warn.mock.calls[0]?.[0] as { reason?: string }).reason).toContain("timeout");

    await resilient.deleteImage(uploaded.publicId);
    expect(fallback.deleteImage).toHaveBeenCalledWith(uploaded.publicId);
    expect(primary.deleteImage).not.toHaveBeenCalled();

    await resilient.deleteImage("littlehello/gifts/cloud-asset");
    expect(primary.deleteImage).toHaveBeenCalledWith("littlehello/gifts/cloud-asset");
  });
});

describe("Gift images API (GridFS provider)", () => {
  const dbName = `littlehello_test_images_${process.pid}_${Date.now()}`;
  const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;
  const env = parseEnv({
    NODE_ENV: "test",
    MONGODB_URI: mongoUri,
    APP_SECRET: "test-secret-that-is-at-least-32-characters-long",
    PURGE_INTERVAL_MINUTES: "0",
    IMAGE_PROVIDER: "gridfs",
    FINAL_MIX_ENABLED: "false",
  });
  let app: FastifyInstance;
  let baseUrl: string;
  let mongo: MongoClient;

  beforeAll(async () => {
    app = await buildApp({ env, logger: false, emailProvider: silentEmail });
    baseUrl = await app.listen({ host: "127.0.0.1", port: 0 });
    mongo = new MongoClient(mongoUri);
    await mongo.connect();
  });

  afterAll(async () => {
    await app.close();
    await mongo.db(dbName).dropDatabase();
    await mongo.close();
  });

  it("stores multiple images, exposes their urls on public/manage responses, serves them and deletes them with the gift", async () => {
    const created = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: imageForm([
        new Blob([PNG_BYTES], { type: "image/png" }),
        new Blob([PNG_BYTES], { type: "image/png" }),
      ]),
    });
    expect(created.status).toBe(201);
    const gift = (await created.json()) as Record<string, unknown> & {
      id: string;
      managementToken: string;
      images: string[];
    };
    expect(gift.images).toHaveLength(2);
    for (const url of gift.images) {
      expect(url).toMatch(/^\/api\/v1\/images\/[0-9a-f]{24}$/);
    }
    expect(new Set(gift.images).size).toBe(2);
    expect(gift.imagePublicId).toBeUndefined();
    expect(gift.imageUrl).toBeUndefined();

    const publicGift = (await (await fetch(`${baseUrl}/api/v1/gifts/${gift.id}`)).json()) as Record<
      string,
      unknown
    >;
    expect(publicGift.images).toEqual(gift.images);

    for (const url of gift.images) {
      const imageResponse = await fetch(`${baseUrl}${url}`);
      expect(imageResponse.status).toBe(200);
      expect(imageResponse.headers.get("content-type")).toBe("image/png");
      expect(Buffer.from(await imageResponse.arrayBuffer())).toEqual(PNG_BYTES);
    }

    const raw = (await mongo
      .db(dbName)
      .collection("gifts")
      .findOne({ _id: gift.id as never })) as { images?: Array<{ url: string; publicId: string }> };
    expect(raw.images).toHaveLength(2);
    expect(typeof raw.images?.[0]?.publicId).toBe("string");

    const management = (await (
      await fetch(`${baseUrl}/api/v1/manage/${gift.managementToken}`)
    ).json()) as { gift: Record<string, unknown> };
    expect(management.gift.images).toEqual(gift.images);
    expect(management.gift.imagePublicId).toBeUndefined();

    const deleted = await fetch(`${baseUrl}/api/v1/manage/${gift.managementToken}`, {
      method: "DELETE",
    });
    expect(deleted.status).toBe(200);
    for (const url of gift.images) {
      expect((await fetch(`${baseUrl}${url}`)).status).toBe(404);
    }
  });

  it("rejects non-images, disguised images, too many images and invalid image ids", async () => {
    const textMime = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: imageForm(new Blob(["hello"], { type: "text/plain" }), "note.txt"),
    });
    expect(textMime.status).toBe(415);
    expect(((await textMime.json()) as { error: string }).error).toBe("invalid_image");

    const disguised = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: imageForm(new Blob(["not really a png"], { type: "image/png" }), "fake.png"),
    });
    expect(disguised.status).toBe(415);
    expect(((await disguised.json()) as { message: string }).message).toContain("JPEG");

    const tooMany = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: imageForm(Array.from({ length: 7 }, () => new Blob([PNG_BYTES], { type: "image/png" }))),
    });
    expect(tooMany.status).toBe(400);
    expect(((await tooMany.json()) as { error: string }).error).toBe("too_many_images");

    expect((await fetch(`${baseUrl}/api/v1/images/not-an-object-id`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/api/v1/images/${"0".repeat(24)}`)).status).toBe(404);
  });

  it("purges stored images when an expired gift is cleaned up", async () => {
    const created = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: imageForm([
        new Blob([PNG_BYTES], { type: "image/png" }),
        new Blob([PNG_BYTES], { type: "image/png" }),
      ]),
    });
    const gift = (await created.json()) as { id: string; images: string[] };
    expect(gift.images).toHaveLength(2);
    await mongo
      .db(dbName)
      .collection("gifts")
      .updateOne({ _id: gift.id as never }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const purgeStore = new MongoStore(mongoUri);
    try {
      const result = await purgeExpiredGifts(purgeStore, {
        imageStore: new GridFsImageStore(purgeStore),
      });
      expect(result.gifts).toBe(1);
    } finally {
      await purgeStore.close();
    }
    for (const url of gift.images) {
      expect((await fetch(`${baseUrl}${url}`)).status).toBe(404);
    }
  });

  it("aborts publish without storing a gift when the image provider fails", async () => {
    const failingStore: ImageStore = {
      name: "failing",
      async uploadImage(_input: ImageUploadInput) {
        throw new Error("provider down");
      },
      async deleteImage() {},
    };
    const failingApp = await buildApp({
      env,
      logger: false,
      emailProvider: silentEmail,
      imageStore: failingStore,
    });
    const failingUrl = await failingApp.listen({ host: "127.0.0.1", port: 0 });
    const before = await mongo.db(dbName).collection("gifts").countDocuments();
    try {
      const response = await fetch(`${failingUrl}/api/v1/gifts`, {
        method: "POST",
        body: imageForm(new Blob([PNG_BYTES], { type: "image/png" })),
      });
      expect(response.status).toBe(502);
      expect(((await response.json()) as { error: string }).error).toBe("image_upload_failed");
      expect(await mongo.db(dbName).collection("gifts").countDocuments()).toBe(before);
    } finally {
      await failingApp.close();
    }
  });

  it("rejects an image larger than MAX_IMAGE_BYTES", async () => {
    const smallApp = await buildApp({
      env: { ...env, MAX_IMAGE_BYTES: 1024 },
      logger: false,
      emailProvider: silentEmail,
    });
    const smallUrl = await smallApp.listen({ host: "127.0.0.1", port: 0 });
    try {
      const big = Buffer.concat([PNG_BYTES, Buffer.alloc(2048)]);
      const response = await fetch(`${smallUrl}/api/v1/gifts`, {
        method: "POST",
        body: imageForm(new Blob([big], { type: "image/png" })),
      });
      expect(response.status).toBe(413);
    } finally {
      await smallApp.close();
    }
  });
});
