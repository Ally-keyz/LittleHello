import { describe, expect, it, vi } from "vitest";
import { createApiClient, giftImageUrl, type PublishGiftInput } from "./api.js";
import { resetMockStoreForTests } from "./mock/store.js";

const BASE = "http://api.test";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const giftJson = {
  id: "11111111-1111-4111-8111-111111111111",
  pin: "4821",
  managementToken: "manage-token-value",
  senderEmail: "sam@example.com",
  occasion: "birthday",
  plan: "FREE",
  recipientName: "Amina",
  senderName: "Sam",
  dedication: "For Amina",
  melodySlug: "placeholder-birthday-1",
  melodyExternal: null,
  musicVolume: 0.35,
  voiceVolume: 1,
  createdAt: "2026-12-24T10:00:00.000Z",
  publishedAt: "2026-12-24T10:00:00.000Z",
  expiresAt: "2027-01-23T10:00:00.000Z",
  firstOpenedAt: null,
  lastOpenedAt: null,
  openCount: 0,
  upgradedAt: null,
  voiceDurationMs: 5000,
  hasStoredVoice: true,
  emailSent: true,
  images: ["https://res.cloudinary.com/test-cloud/image/upload/v1/littlehello/gifts/photo.png"],
};

function publishInput(overrides: Partial<PublishGiftInput> = {}): PublishGiftInput {
  return {
    occasion: "birthday",
    plan: "FREE",
    recipientName: "Amina",
    senderName: "Sam",
    dedication: "For Amina",
    senderEmail: "sam@example.com",
    melodySlug: "placeholder-birthday-1",
    melodyExternal: null,
    musicVolume: 0.35,
    voiceVolume: 1,
    voiceDurationMs: 5000,
    audio: {
      blob: new Blob(["RIFF0000WAVE"], { type: "audio/wav" }),
      url: "blob:voice",
      durationMs: 5000,
      mimeType: "audio/wav",
      sizeBytes: 12,
      source: "uploaded",
      fileName: "voice.wav",
    },
    images: [
      {
        blob: new Blob(["89504e470d0a1a0a"], { type: "image/png" }),
        mimeType: "image/png",
        fileName: "photo.png",
        url: "blob:photo",
      },
    ],
    ...overrides,
  };
}

describe("giftImageUrl", () => {
  it("resolves API image paths, optimises Cloudinary URLs and leaves other URLs alone", () => {
    expect(giftImageUrl("/api/v1/images/abc")).toMatch(/^https?:\/\/.+\/api\/v1\/images\/abc$/);
    expect(
      giftImageUrl(
        "https://res.cloudinary.com/demo/image/upload/v1700000000/littlehello/gifts/photo.png",
        720,
      ),
    ).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto:eco,w_720,c_limit/v1700000000/littlehello/gifts/photo.png",
    );
    expect(giftImageUrl("blob:local-photo")).toBe("blob:local-photo");
    expect(giftImageUrl("https://example.com/photo.png")).toBe("https://example.com/photo.png");
    expect(giftImageUrl(null)).toBe("");
  });
});

describe("API client", () => {
  it("publishes a gift as multipart metadata + audio and maps the response", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(giftJson, 201));
    const client = createApiClient({ baseUrl: `${BASE}/`, apiEnabled: true, fetchImpl });

    const gift = await client.publishGift(publishInput());

    expect(gift.id).toBe(giftJson.id);
    expect(gift.pin).toBe("4821");
    expect(gift.pinRequired).toBe(true);
    expect(gift.managementToken).toBe("manage-token-value");
    expect(gift.emailSent).toBe(true);
    expect(gift.melodyExternal).toBeNull();
    expect(gift.images).toEqual(giftJson.images);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/api/v1/gifts`);
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect(JSON.parse(String(form.get("metadata")))).toMatchObject({
      recipientName: "Amina",
      senderEmail: "sam@example.com",
      melodySlug: "placeholder-birthday-1",
      requirePin: true,
    });
    const audio = form.get("audio");
    expect(audio).toBeInstanceOf(File);
    expect((audio as File).name).toBe("voice.wav");
    expect((audio as File).type).toBe("audio/wav");
    const image = form.get("image");
    expect(image).toBeInstanceOf(File);
    expect((image as File).name).toBe("photo.png");
    expect((image as File).type).toBe("image/png");
  });

  it("sends requirePin:false, maps a no-PIN gift and opens it with an empty PIN", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/open")) {
        return jsonResponse({ ok: true, openCount: 1, audioToken: "tok-no-pin" });
      }
      if (init?.method === "POST") {
        return jsonResponse({ ...giftJson, pin: null, pinRequired: false }, 201);
      }
      return jsonResponse({
        ...giftJson,
        pin: undefined,
        pinRequired: false,
        managementToken: undefined,
      });
    });
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    const gift = await client.publishGift(publishInput({ requirePin: false, audio: null }));
    expect(gift.pin).toBe("");
    expect(gift.pinRequired).toBe(false);
    const publishCall = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const metadata = JSON.parse(String((publishCall[1].body as FormData).get("metadata")));
    expect(metadata.requirePin).toBe(false);

    const loaded = await client.loadGiftForRecipient(gift.id);
    expect(loaded?.pin).toBe("");
    expect(loaded?.pinRequired).toBe(false);

    expect(await client.verifyGiftPin(gift.id, "")).toEqual({
      ok: true,
      audioToken: "tok-no-pin",
    });
    const openCall = fetchImpl.mock.calls.find(([url]) => String(url).endsWith("/open"));
    expect(JSON.parse(String(openCall?.[1]?.body))).toEqual({ pin: "" });
  });

  it("surfaces API error messages when publishing fails", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: "invalid_audio", message: "Audio files only." }, 415),
    );
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });
    await expect(client.publishGift(publishInput())).rejects.toThrow("Audio files only.");
  });

  it("loads public gifts, treats 404 as unavailable and verifies PINs with tokens", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/gifts/missing")) {
        return jsonResponse({ error: "not_found" }, 404);
      }
      if (url.endsWith("/open")) {
        return jsonResponse({ ok: true, openCount: 1, audioToken: "tok-123" });
      }
      return jsonResponse({ ...giftJson, pin: undefined, managementToken: undefined });
    });
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    const gift = await client.loadGiftForRecipient(giftJson.id);
    expect(gift?.recipientName).toBe("Amina");
    expect(gift?.pin).toBe("");
    expect(gift?.managementToken).toBe("");
    expect(await client.loadGiftForRecipient("missing")).toBeNull();

    const verified = await client.verifyGiftPin(giftJson.id, "4821");
    expect(verified).toEqual({ ok: true, audioToken: "tok-123" });
    const openCall = fetchImpl.mock.calls.find(([url]) => String(url).endsWith("/open"));
    expect(openCall?.[1]).toMatchObject({ method: "POST" });
    expect(JSON.parse(String(openCall?.[1]?.body))).toEqual({ pin: "4821" });
  });

  it("returns failure reasons for wrong or locked PINs and throws on server errors", async () => {
    const responses = [
      jsonResponse({ error: "invalid_pin", message: "That PIN doesn’t match this gift." }, 401),
      jsonResponse({ error: "pin_locked", message: "Too many incorrect PIN attempts." }, 429),
      jsonResponse({ error: "server_error", message: "Something went wrong." }, 500),
    ];
    const fetchImpl = vi.fn(async () => responses.shift() as Response);
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    expect(await client.verifyGiftPin(giftJson.id, "0000")).toEqual({
      ok: false,
      message: "That PIN doesn’t match this gift.",
    });
    expect(await client.verifyGiftPin(giftJson.id, "0000")).toEqual({
      ok: false,
      message: "Too many incorrect PIN attempts.",
    });
    await expect(client.verifyGiftPin(giftJson.id, "4821")).rejects.toThrow("Something went wrong.");
  });

  it("passes audio access tokens / management tokens when streaming audio", async () => {
    const audioBlob = new Blob(["RIFF0000WAVE"], { type: "audio/wav" });
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/missing/")) {
        return jsonResponse({ error: "not_found" }, 404);
      }
      if (url.includes("unauthorized")) {
        return jsonResponse({ error: "unauthorized", message: "Verify the PIN." }, 401);
      }
      return new Response(audioBlob, { status: 200, headers: { "Content-Type": "audio/wav" } });
    });
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    const viaToken = await client.loadGiftAudio(giftJson.id, { audioToken: "tok-123" });
    expect(viaToken).toBeTruthy();
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(
      `${BASE}/api/v1/gifts/${giftJson.id}/audio?token=tok-123`,
    );

    await client.loadGiftAudio(giftJson.id, { manageToken: "manage me" });
    expect(String(fetchImpl.mock.calls[1]?.[0])).toBe(
      `${BASE}/api/v1/gifts/${giftJson.id}/audio?manage=manage+me`,
    );

    expect(await client.loadGiftAudio("missing", { audioToken: "x" })).toBeNull();
    await expect(client.loadGiftAudio("unauthorized", { audioToken: "x" })).rejects.toThrow(
      "Verify the PIN.",
    );

    await client.loadReplyAudio("reply-1", { manageToken: "manage-token" });
    expect(String(fetchImpl.mock.calls.at(-1)?.[0])).toBe(
      `${BASE}/api/v1/replies/reply-1/audio?manage=manage-token`,
    );

    const mix = await client.loadGiftMix(giftJson.id, { audioToken: "tok-123" });
    expect(mix).toBeTruthy();
    expect(String(fetchImpl.mock.calls.at(-1)?.[0])).toBe(
      `${BASE}/api/v1/gifts/${giftJson.id}/mix?token=tok-123`,
    );
    expect(await client.loadGiftMix("missing", { audioToken: "x" })).toBeNull();
  });

  it("loads management data, emails the link again and deletes the gift", async () => {
    const reply = {
      id: "reply-1",
      giftId: giftJson.id,
      kind: "TEXT",
      createdAt: "2026-12-24T11:00:00.000Z",
      text: "Thank you!",
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "DELETE") {
        return jsonResponse({ ok: true });
      }
      if (url.endsWith("/email")) {
        return jsonResponse({ ok: true, sentTo: "sam@example.com" });
      }
      if (url.endsWith("/manage/missing")) {
        return jsonResponse({ error: "not_found" }, 404);
      }
      return jsonResponse({ gift: { ...giftJson, pin: "4821" }, replies: [reply] });
    });
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    const management = await client.loadManagement("manage-token");
    expect(management?.gift.pin).toBe("4821");
    expect(management?.replies[0]).toMatchObject({ id: "reply-1", kind: "TEXT", text: "Thank you!" });
    expect(await client.loadManagement("missing")).toBeNull();

    expect(await client.sendManagementEmail("manage-token")).toEqual({ sentTo: "sam@example.com" });
    expect(String(fetchImpl.mock.calls.at(-1)?.[0])).toBe(`${BASE}/api/v1/manage/manage-token/email`);
    expect(fetchImpl.mock.calls.at(-1)?.[1]).toMatchObject({ method: "POST" });

    await client.deleteManagedGift("manage-token", giftJson.id, ["reply-1"]);
    const [deleteUrl, deleteInit] = fetchImpl.mock.calls.at(-1) as unknown as [string, RequestInit];
    expect(deleteUrl).toBe(`${BASE}/api/v1/manage/manage-token`);
    expect(deleteInit.method).toBe("DELETE");
  });

  it("creates and deletes replies with the recipient PIN and audio upload", async () => {
    const replyJson = {
      id: "reply-9",
      giftId: giftJson.id,
      kind: "VOICE",
      createdAt: "2026-12-24T12:00:00.000Z",
      audioDurationMs: 2500,
      deleteToken: "delete-secret",
    };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/delete")) {
        return jsonResponse({ ok: true });
      }
      expect(init?.method).toBe("POST");
      return jsonResponse(replyJson, 201);
    });
    const client = createApiClient({ baseUrl: BASE, apiEnabled: true, fetchImpl });

    const reply = await client.createReplyForGift({
      giftId: giftJson.id,
      pin: "4821",
      kind: "VOICE",
      audioDurationMs: 2500,
      audio: {
        blob: new Blob(["RIFF0000WAVE"], { type: "audio/wav" }),
        mimeType: "audio/wav",
        fileName: "reply.wav",
      },
    });
    expect(reply).toMatchObject({ id: "reply-9", deleteToken: "delete-secret", kind: "VOICE" });
    const [replyUrl, replyInit] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(replyUrl).toBe(`${BASE}/api/v1/gifts/${giftJson.id}/replies`);
    const form = replyInit.body as FormData;
    expect(form.get("pin")).toBe("4821");
    expect(form.get("kind")).toBe("VOICE");
    expect(form.get("audioDurationMs")).toBe("2500");
    expect((form.get("audio") as File).name).toBe("reply.wav");

    await client.deleteReplyForGift(giftJson.id, "reply-9", "delete-secret");
    const [deleteUrl, deleteInit] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(deleteUrl).toBe(`${BASE}/api/v1/replies/reply-9/delete`);
    expect(JSON.parse(String(deleteInit.body))).toEqual({ deleteToken: "delete-secret" });
  });

  it("uses the local mock store without network calls when the API is disabled", async () => {
    resetMockStoreForTests();
    const fetchImpl = vi.fn();
    const client = createApiClient({ baseUrl: BASE, apiEnabled: false, fetchImpl });

    const gift = await client.publishGift(publishInput({ audio: null }));
    expect(gift.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(fetchImpl).not.toHaveBeenCalled();

    expect(await client.verifyGiftPin(gift.id, "0000")).toEqual({ ok: false });
    expect(await client.verifyGiftPin(gift.id, gift.pin)).toEqual({ ok: true, audioToken: null });
    expect(fetchImpl).not.toHaveBeenCalled();
    resetMockStoreForTests();
  });

  it("creates and opens a local no-PIN gift without a PIN", async () => {
    resetMockStoreForTests();
    const fetchImpl = vi.fn();
    const client = createApiClient({ baseUrl: BASE, apiEnabled: false, fetchImpl });

    const gift = await client.publishGift(
      publishInput({ requirePin: false, audio: null, images: [] }),
    );
    expect(gift.pin).toBe("");
    expect(gift.pinRequired).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();

    // No PIN needed: an empty PIN opens it and counts the open.
    expect(await client.verifyGiftPin(gift.id, "")).toEqual({ ok: true, audioToken: null });
    const management = await client.loadManagement(gift.managementToken);
    expect(management?.gift.pin).toBe("");
    expect(management?.gift.openCount).toBe(1);
    resetMockStoreForTests();
  });
});
