import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { MongoClient } from "mongodb";
import { findMelody } from "@littlehello/shared";
import { buildApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { sniffAudioMime } from "../src/lib/audioSniff.js";
import type { EmailMessage, EmailProvider } from "../src/lib/email.js";
import { FinalMixService, isAllowedMelodyUrl } from "../src/lib/mixService.js";
import {
  encodePcm16Wav,
  synthesizePlaceholderMelody,
} from "../src/lib/placeholderMelodyAudio.js";

const ffmpegPath = process.env.FFMPEG_PATH ?? "ffmpeg";
const ffprobePath = process.env.FFPROBE_PATH ?? "ffprobe";
const silentLogger = { warn: vi.fn(), info: vi.fn() };
const silentEmail: EmailProvider = {
  name: "silent",
  async send(_message: EmailMessage): Promise<void> {},
};

function makeVoiceWav(seconds = 0.5, sampleRate = 22_050): Buffer {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }
  return encodePcm16Wav(samples, sampleRate);
}

const voiceWav = makeVoiceWav();

function giftForm(overrides: Record<string, unknown> = {}): FormData {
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
      voiceDurationMs: 500,
      ...overrides,
    }),
  );
  form.set("audio", new Blob([voiceWav], { type: "audio/wav" }), "voice.wav");
  return form;
}

describe("placeholder melody synthesis", () => {
  it("renders a valid, audible PCM WAV for the requested duration", () => {
    const melody = findMelody("placeholder-love-1");
    expect(melody).toBeTruthy();
    const wav = synthesizePlaceholderMelody(melody!, 2);
    expect(sniffAudioMime(wav)).toBe("audio/wav");
    expect(wav.length).toBe(44 + 2 * 22_050 * 2);
    expect(wav.toString("ascii", 0, 4)).toBe("RIFF");
    let peak = 0;
    for (let offset = 44; offset < wav.length; offset += 2) {
      peak = Math.max(peak, Math.abs(wav.readInt16LE(offset)));
    }
    expect(peak).toBeGreaterThan(1000);
    expect(peak).toBeLessThanOrEqual(32767);
  });
});

describe("melody URL allowlist", () => {
  it.each([
    ["https://audio-ssl.itunes.apple.com/itunes-assets/preview.m4a", true],
    ["https://p.mzstatic.com/audio/preview.m4a", true],
    ["http://audio-ssl.itunes.apple.com/preview.m4a", false],
    ["https://apple.com.attacker.example/preview.m4a", false],
    ["https://evil-apple.com/preview.m4a", false],
    ["https://127.0.0.1/preview.m4a", false],
    ["not a url", false],
  ])("validates %s -> %s", (url, expected) => {
    expect(isAllowedMelodyUrl(url)).toBe(expected);
  });
});

describe("FFmpeg final mix service", () => {
  it("mixes a placeholder melody with prelude and sidechain ducking into MP3", async () => {
    const service = new FinalMixService({
      ffmpegPath,
      ffprobePath,
      logger: silentLogger,
      fetchImpl: vi.fn() as unknown as typeof fetch,
    });
    const mixed = await service.createFinalMix({
      voiceBytes: voiceWav,
      voiceMimeType: "audio/wav",
      voiceDurationMs: 500,
      musicVolume: 0.35,
      voiceVolume: 1,
      melodySlug: "placeholder-love-1",
      melodyExternal: null,
    });
    expect(sniffAudioMime(mixed)).toBe("audio/mpeg");
    // ~2.05 s at 128 kbps ≈ 32 kB.
    expect(mixed.length).toBeGreaterThan(15_000);
  });

  it("renders a voice-only mix for No melody and fetches allowed external previews", async () => {
    const service = new FinalMixService({
      ffmpegPath,
      ffprobePath,
      logger: silentLogger,
      fetchImpl: vi.fn() as unknown as typeof fetch,
    });
    const voiceOnly = await service.createFinalMix({
      voiceBytes: voiceWav,
      voiceMimeType: "audio/wav",
      voiceDurationMs: 500,
      musicVolume: 0.35,
      voiceVolume: 1,
      melodySlug: "none",
      melodyExternal: null,
    });
    expect(sniffAudioMime(voiceOnly)).toBe("audio/mpeg");

    const previewWav = makeVoiceWav(1.5);
    const fetchImpl = vi.fn(async () => new Response(previewWav, { status: 200 }));
    const externalService = new FinalMixService({
      ffmpegPath,
      ffprobePath,
      logger: silentLogger,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const mixed = await externalService.createFinalMix({
      voiceBytes: voiceWav,
      voiceMimeType: "audio/wav",
      voiceDurationMs: 500,
      musicVolume: 0.35,
      voiceVolume: 1,
      melodySlug: "itunes-123",
      melodyExternal: {
        id: "123",
        slug: "itunes-123",
        title: "Test Song",
        artist: "Test Artist",
        previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
        durationMs: 5000,
        source: "APPLE_PREVIEW",
      },
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sniffAudioMime(mixed)).toBe("audio/mpeg");
  });

  it("refuses non-Apple external URLs and reports a missing FFmpeg binary", async () => {
    const fetchImpl = vi.fn(async () => new Response(voiceWav, { status: 200 }));
    const service = new FinalMixService({
      ffmpegPath,
      ffprobePath,
      logger: silentLogger,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(
      service.createFinalMix({
        voiceBytes: voiceWav,
        voiceMimeType: "audio/wav",
        voiceDurationMs: 500,
        musicVolume: 0.35,
        voiceVolume: 1,
        melodySlug: "itunes-123",
        melodyExternal: {
          id: "123",
          slug: "itunes-123",
          title: "Test Song",
          artist: "Test Artist",
          previewUrl: "https://evil.example/preview.m4a",
          durationMs: 5000,
          source: "APPLE_PREVIEW",
        },
      }),
    ).rejects.toThrow("not an allowed Apple host");
    expect(fetchImpl).not.toHaveBeenCalled();

    const broken = new FinalMixService({
      ffmpegPath: "littlehello-definitely-not-ffmpeg",
      ffprobePath: "littlehello-definitely-not-ffprobe",
      logger: silentLogger,
    });
    await expect(
      broken.createFinalMix({
        voiceBytes: voiceWav,
        voiceMimeType: "audio/wav",
        voiceDurationMs: 500,
        musicVolume: 0.35,
        voiceVolume: 1,
        melodySlug: "placeholder-love-1",
        melodyExternal: null,
      }),
    ).rejects.toThrow();
  });
});

describe("Gift API final mix integration", () => {
  const dbName = `littlehello_test_mix_${process.pid}_${Date.now()}`;
  const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;
  let app: FastifyInstance;
  let baseUrl: string;
  let mongo: MongoClient;

  beforeAll(async () => {
    app = await buildApp({
      env: parseEnv({
        NODE_ENV: "test",
        MONGODB_URI: mongoUri,
        WEB_ORIGIN: "http://localhost:5173",
        APP_SECRET: "test-secret-that-is-at-least-32-characters-long",
        PURGE_INTERVAL_MINUTES: "0",
        FFMPEG_PATH: ffmpegPath,
        FFPROBE_PATH: ffprobePath,
      }),
      logger: false,
      emailProvider: silentEmail,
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

  it("publishes a gift with a token-gated final mix and removes it on delete", async () => {
    const created = await fetch(`${baseUrl}/api/v1/gifts`, {
      method: "POST",
      body: giftForm(),
    });
    expect(created.status).toBe(201);
    const gift = (await created.json()) as {
      id: string;
      pin: string;
      managementToken: string;
      hasFinalMix: boolean;
    };
    expect(gift.hasFinalMix).toBe(true);

    const publicGift = (await (await fetch(`${baseUrl}/api/v1/gifts/${gift.id}`)).json()) as {
      hasFinalMix?: boolean;
    };
    expect(publicGift.hasFinalMix).toBe(true);

    expect((await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/mix`)).status).toBe(401);
    const open = await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/open`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: gift.pin }),
    });
    const { audioToken } = (await open.json()) as { audioToken: string };

    const mixResponse = await fetch(
      `${baseUrl}/api/v1/gifts/${gift.id}/mix?token=${encodeURIComponent(audioToken)}`,
    );
    expect(mixResponse.status).toBe(200);
    expect(mixResponse.headers.get("content-type")).toBe("audio/mpeg");
    const mixBytes = new Uint8Array(await mixResponse.arrayBuffer());
    expect(sniffAudioMime(mixBytes)).toBe("audio/mpeg");

    const managedMix = await fetch(
      `${baseUrl}/api/v1/gifts/${gift.id}/mix?manage=${encodeURIComponent(gift.managementToken)}`,
    );
    expect(managedMix.status).toBe(200);

    const rawGift = await mongo.db(dbName).collection("gifts").findOne({ _id: gift.id as never });
    expect(rawGift?.mix?.fileId).toBeTruthy();

    // Deletion removes the gift document and its GridFS mix.
    const deleted = await fetch(`${baseUrl}/api/v1/manage/${gift.managementToken}`, {
      method: "DELETE",
    });
    expect(deleted.status).toBe(200);
    expect((await fetch(`${baseUrl}/api/v1/gifts/${gift.id}/mix?token=x`)).status).toBe(404);
  });

  it("still publishes and streams raw voice when FFmpeg is unavailable", async () => {
    const fallbackApp = await buildApp({
      env: parseEnv({
        NODE_ENV: "test",
        MONGODB_URI: `mongodb://127.0.0.1:27017/${dbName}_fallback`,
        APP_SECRET: "test-secret-that-is-at-least-32-characters-long",
        PURGE_INTERVAL_MINUTES: "0",
        FFMPEG_PATH: "littlehello-definitely-not-ffmpeg",
        FFPROBE_PATH: "littlehello-definitely-not-ffprobe",
      }),
      logger: false,
      emailProvider: silentEmail,
    });
    const fallbackUrl = await fallbackApp.listen({ host: "127.0.0.1", port: 0 });
    try {
      const created = await fetch(`${fallbackUrl}/api/v1/gifts`, {
        method: "POST",
        body: giftForm(),
      });
      expect(created.status).toBe(201);
      const gift = (await created.json()) as {
        id: string;
        pin: string;
        hasFinalMix: boolean;
      };
      expect(gift.hasFinalMix).toBe(false);
      const open = await fetch(`${fallbackUrl}/api/v1/gifts/${gift.id}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pin: gift.pin }),
      });
      const { audioToken } = (await open.json()) as { audioToken: string };
      const audio = await fetch(
        `${fallbackUrl}/api/v1/gifts/${gift.id}/audio?token=${encodeURIComponent(audioToken)}`,
      );
      expect(audio.status).toBe(200);
      expect(audio.headers.get("content-type")).toBe("audio/wav");
      expect((await fetch(`${fallbackUrl}/api/v1/gifts/${gift.id}/mix?token=x`)).status).toBe(404);
    } finally {
      await fallbackApp.close();
      await mongo.db(`${dbName}_fallback`).dropDatabase();
    }
  });
});
