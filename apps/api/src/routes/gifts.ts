import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ObjectId } from "mongodb";
import {
  LIMITS,
  OCCASIONS,
  PLANS,
  emailSchema,
  giftTemplateSchema,
  melodySlugSchema,
  reactionEmojiSchema,
  replyTextSchema,
  storageDaysForPlan,
  volumeSchema,
} from "@littlehello/shared";
import type {
  ExternalMelodyDoc,
  GiftDoc,
  MongoStore,
  ReplyDoc,
  StoredAudio,
} from "../db/mongo.js";
import { sniffAudioMime } from "../lib/audioSniff.js";
import type { EmailProvider } from "../lib/email.js";
import { buildGiftCreatedEmail, buildManagementReminderEmail } from "../lib/emailTemplates.js";
import { sniffImageMime } from "../lib/imageSniff.js";
import type { ImageStore } from "../lib/imageStore.js";
import type { FinalMixService } from "../lib/mixService.js";
import {
  createAudioToken,
  createGiftPin,
  createId,
  createOpaqueToken,
  decryptPin,
  encryptPin,
  hashPin,
  hashToken,
  verifyAudioToken,
  verifyPinHash,
} from "../lib/security.js";
import type { GiftRealtime } from "../realtime.js";

interface RegisterGiftRoutesOptions {
  store: MongoStore;
  realtime: GiftRealtime;
  finalMix: FinalMixService | null;
  imageStore: ImageStore;
  maxAudioBytes: number;
  maxImageBytes: number;
  appSecret: string;
  email: EmailProvider;
  publicUrl: string;
  audioTokenTtlSeconds: number;
  pinMaxAttempts: number;
  pinLockMs: number;
}

const externalMelodySchema: z.ZodType<ExternalMelodyDoc> = z.object({
  id: z.string().min(1).max(120),
  slug: z.string().min(1).max(120),
  title: z.string().min(1).max(200),
  artist: z.string().min(1).max(200),
  previewUrl: z
    .string()
    .url()
    .refine((value) => value.startsWith("https://"), "Preview URL must use https."),
  durationMs: z.number().int().nonnegative().max(3_600_000),
  source: z.literal("APPLE_PREVIEW"),
});

const createGiftSchema = z.object({
  occasion: z.enum(OCCASIONS),
  plan: z.enum(PLANS),
  recipientName: z.string().trim().min(1).max(LIMITS.nameMax),
  senderName: z.string().trim().min(1).max(LIMITS.nameMax),
  dedication: z.string().trim().min(1).max(LIMITS.dedicationMax),
  senderEmail: emailSchema,
  melodySlug: melodySlugSchema,
  melodyExternal: externalMelodySchema.nullable().optional(),
  musicVolume: volumeSchema,
  voiceVolume: volumeSchema,
  voiceDurationMs: z.number().int().nonnegative().max(120_000).nullable().optional(),
  /** Defaults to true; set false to publish a gift anyone with the link can open. */
  requirePin: z.boolean().optional(),
  /** Optional recipient viewing template (defaults to "classic" on display). */
  template: giftTemplateSchema.optional(),
});

const openGiftSchema = z.object({
  pin: z.string().trim().max(12).optional(),
});

const deleteReplySchema = z.object({
  deleteToken: z.string().min(1).max(200),
});

const replyKindSchema = z.enum(["VOICE", "TEXT", "REACTION"]);

interface UploadedFile {
  bytes: Buffer;
  mimeType: string;
  filename: string;
}

interface MultipartPayload {
  fields: Record<string, string>;
  audio: UploadedFile | null;
  images: UploadedFile[];
}

interface AudioAuthQuery {
  token?: string;
  manage?: string;
}

type PinCheckResult =
  | { ok: true }
  | {
      ok: false;
      statusCode: 401 | 429;
      error: string;
      message: string;
      retryAfterSeconds?: number;
    };

function httpError(statusCode: number, message: string, code?: string): Error {
  return Object.assign(new Error(message), { statusCode, code });
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

interface MultipartLimits {
  maxAudioBytes: number;
  maxImageBytes: number;
}

async function readMultipart(
  request: FastifyRequest,
  limits: MultipartLimits,
): Promise<MultipartPayload> {
  const fields: Record<string, string> = {};
  let audio: UploadedFile | null = null;
  const images: UploadedFile[] = [];
  for await (const part of request.parts()) {
    if (part.type === "file") {
      if (part.fieldname !== "audio" && part.fieldname !== "image") {
        part.file.resume();
        continue;
      }
      const isAudio = part.fieldname === "audio";
      const maxBytes = isAudio ? limits.maxAudioBytes : limits.maxImageBytes;
      const chunks: Buffer[] = [];
      let total = 0;
      let tooLarge = false;
      for await (const chunk of part.file) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        total += buffer.length;
        if (total > maxBytes) {
          tooLarge = true;
          part.file.resume();
          break;
        }
        chunks.push(buffer);
      }
      if (tooLarge || part.file.truncated) {
        throw httpError(
          413,
          isAudio ? "Audio file is too large." : "Image file is too large.",
          "file_too_large",
        );
      }
      const bytes = Buffer.concat(chunks);
      if (bytes.length > 0) {
        const uploaded: UploadedFile = {
          bytes,
          mimeType: part.mimetype || "application/octet-stream",
          filename: part.filename || (isAudio ? "audio" : "image"),
        };
        if (isAudio) {
          audio = uploaded;
        } else if (images.length < LIMITS.giftImagesMax + 1) {
          // One extra is kept so the publish route can return a clear
          // "too many photos" message instead of silently dropping one.
          images.push(uploaded);
        }
      }
    } else {
      fields[part.fieldname] = typeof part.value === "string" ? part.value : String(part.value);
    }
  }
  return { fields, audio, images };
}

function serializePublicGift(doc: GiftDoc) {
  return {
    id: doc._id,
    occasion: doc.occasion,
    plan: doc.plan,
    recipientName: doc.recipientName,
    senderName: doc.senderName,
    dedication: doc.dedication,
    melodySlug: doc.melodySlug,
    melodyExternal: doc.melodyExternal,
    musicVolume: doc.musicVolume,
    voiceVolume: doc.voiceVolume,
    createdAt: doc.createdAt.toISOString(),
    publishedAt: doc.publishedAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
    firstOpenedAt: doc.firstOpenedAt ? doc.firstOpenedAt.toISOString() : null,
    lastOpenedAt: doc.lastOpenedAt ? doc.lastOpenedAt.toISOString() : null,
    openCount: doc.openCount,
    upgradedAt: doc.upgradedAt ? doc.upgradedAt.toISOString() : null,
    voiceDurationMs: doc.voiceDurationMs,
    hasStoredVoice: doc.hasStoredVoice,
    hasFinalMix: Boolean(doc.mix),
    images: (doc.images ?? []).map((image) => image.url),
    pinRequired: doc.pinRequired !== false,
    ...(doc.template ? { template: doc.template } : {}),
    ...(doc.kind ? { kind: doc.kind } : {}),
    ...(doc.contributions
      ? {
          contributions: doc.contributions.map((item) => ({
            id: item.id,
            order: item.order,
            displayName: item.displayName,
            dedication: item.dedication,
            audioDurationMs: item.audioDurationMs,
            imageUrl: item.image ? item.image.url : null,
            createdAt: doc.publishedAt.toISOString(),
          })),
        }
      : {}),
  };
}

function serializeManagementGift(doc: GiftDoc, appSecret: string) {
  const pinRequired = doc.pinRequired !== false;
  return {
    ...serializePublicGift(doc),
    senderEmail: doc.senderEmail,
    pin: pinRequired && doc.pinEncrypted ? decryptPin(doc.pinEncrypted, appSecret) : null,
  };
}

function serializeReply(doc: ReplyDoc, deleteToken?: string) {
  return {
    id: doc._id,
    giftId: doc.giftId,
    kind: doc.kind,
    createdAt: doc.createdAt.toISOString(),
    ...(doc.text !== undefined ? { text: doc.text } : {}),
    ...(doc.emoji !== undefined ? { emoji: doc.emoji } : {}),
    ...(doc.audioDurationMs !== undefined ? { audioDurationMs: doc.audioDurationMs } : {}),
    ...(deleteToken !== undefined ? { deleteToken } : {}),
    hasStoredVoice: Boolean(doc.audio),
  };
}

/**
 * Verifies a PIN against the stored peppered hash and applies per-gift
 * lockout after too many failures. A correct PIN resets the failure counter.
 */
async function checkGiftPin(
  store: MongoStore,
  gift: GiftDoc,
  pin: string,
  options: Pick<RegisterGiftRoutesOptions, "appSecret" | "pinMaxAttempts" | "pinLockMs">,
  now: Date,
): Promise<PinCheckResult> {
  // Gifts published without a PIN open from the private link alone.
  if (gift.pinRequired === false) {
    return { ok: true };
  }
  if (gift.pinLockedUntil && gift.pinLockedUntil.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.ceil((gift.pinLockedUntil.getTime() - now.getTime()) / 1000);
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    return {
      ok: false,
      statusCode: 429,
      error: "pin_locked",
      message: `Too many incorrect PIN attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      retryAfterSeconds,
    };
  }

  const validPin = Boolean(
    gift.pinSalt &&
      gift.pinHash &&
      verifyPinHash(pin, gift.pinSalt, gift.pinHash, options.appSecret),
  );
  if (validPin) {
    if (gift.pinFailedAttempts > 0 || gift.pinLockedUntil) {
      await (await store.gifts()).updateOne(
        { _id: gift._id },
        { $set: { pinFailedAttempts: 0, pinLockedUntil: null } },
      );
    }
    return { ok: true };
  }

  const attempts = (gift.pinFailedAttempts ?? 0) + 1;
  const shouldLock = attempts >= options.pinMaxAttempts;
  const lockedUntil = shouldLock ? new Date(now.getTime() + options.pinLockMs) : null;
  await (await store.gifts()).updateOne(
    { _id: gift._id },
    { $set: { pinFailedAttempts: attempts, pinLockedUntil: lockedUntil } },
  );

  if (shouldLock) {
    const minutes = Math.max(1, Math.round(options.pinLockMs / 60_000));
    return {
      ok: false,
      statusCode: 429,
      error: "pin_locked",
      message: `Too many incorrect PIN attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      retryAfterSeconds: Math.ceil(options.pinLockMs / 1000),
    };
  }

  return { ok: false, statusCode: 401, error: "invalid_pin", message: "That PIN doesn’t match this gift." };
}

function sendPinError(reply: FastifyReply, result: Extract<PinCheckResult, { ok: false }>) {
  if (result.retryAfterSeconds !== undefined) {
    void reply.header("Retry-After", String(result.retryAfterSeconds));
  }
  return reply
    .code(result.statusCode)
    .send({ error: result.error, message: result.message });
}

function giftAudioAuthorized(
  query: AudioAuthQuery,
  gift: GiftDoc,
  appSecret: string,
): boolean {
  if (typeof query.token === "string" && verifyAudioToken(query.token, gift._id, appSecret)) {
    return true;
  }
  if (typeof query.manage === "string" && gift.managementTokenHash === hashToken(query.manage)) {
    return true;
  }
  return false;
}

export function registerGiftRoutes(app: FastifyInstance, options: RegisterGiftRoutesOptions): void {
  const {
    store,
    realtime,
    finalMix,
    imageStore,
    maxAudioBytes,
    maxImageBytes,
    appSecret,
    email,
    publicUrl,
  } = options;

  app.post("/api/v1/gifts", async (request, reply) => {
    const { fields, audio, images } = await readMultipart(request, {
      maxAudioBytes,
      maxImageBytes,
    });
    if (!fields.metadata) {
      return reply.code(400).send({ error: "invalid_metadata", message: "Missing gift details." });
    }
    let rawMetadata: unknown;
    try {
      rawMetadata = JSON.parse(fields.metadata);
    } catch {
      return reply.code(400).send({ error: "invalid_metadata", message: "Gift details are not valid JSON." });
    }
    const parsed = createGiftSchema.safeParse(rawMetadata);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_metadata",
        message: "Check the gift details.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    let sniffedMime: string | null = null;
    if (audio) {
      if (!audio.mimeType.startsWith("audio/")) {
        return reply.code(415).send({ error: "invalid_audio", message: "Audio files only." });
      }
      sniffedMime = sniffAudioMime(audio.bytes);
      if (!sniffedMime) {
        return reply
          .code(415)
          .send({ error: "invalid_audio", message: "That file doesn’t look like playable audio." });
      }
    }

    if (images.length > LIMITS.giftImagesMax) {
      return reply.code(400).send({
        error: "too_many_images",
        message: `You can attach up to ${LIMITS.giftImagesMax} photos.`,
      });
    }
    const sniffedImageMimes: string[] = [];
    for (const image of images) {
      if (!image.mimeType.startsWith("image/")) {
        return reply.code(415).send({ error: "invalid_image", message: "Images only." });
      }
      const sniffed = sniffImageMime(image.bytes);
      if (!sniffed) {
        return reply.code(415).send({
          error: "invalid_image",
          message: "That file doesn’t look like a JPEG, PNG, WebP, GIF or AVIF image.",
        });
      }
      sniffedImageMimes.push(sniffed);
    }

    const data = parsed.data;
    const now = new Date();
    const id = createId();
    const pinRequired = data.requirePin !== false;
    const pin: string | null = pinRequired ? createGiftPin() : null;
    const pinSalt: string | null = pinRequired ? createOpaqueToken(16) : null;
    const managementToken = createOpaqueToken(32);

    const uploadedImages: { url: string; publicId: string }[] = [];
    for (let index = 0; index < images.length; index += 1) {
      const image = images[index]!;
      const mime = sniffedImageMimes[index]!;
      try {
        uploadedImages.push(
          await imageStore.uploadImage({ bytes: image.bytes, mimeType: mime, giftId: id }),
        );
      } catch (error) {
        request.log.error({ err: error, giftId: id, imageIndex: index }, "Gift image upload failed");
        for (const uploaded of uploadedImages) {
          await imageStore.deleteImage(uploaded.publicId).catch((cleanupError: unknown) => {
            request.log.warn(
              { err: cleanupError, giftId: id },
              "Failed to clean up already-uploaded gift image",
            );
          });
        }
        return reply.code(502).send({
          error: "image_upload_failed",
          message: "We couldn’t upload that image right now. Please try again.",
        });
      }
    }

    let storedAudio: StoredAudio | null = null;
    let storedMix: StoredAudio | null = null;
    let doc: GiftDoc;
    try {
      if (audio && sniffedMime) {
        storedAudio = await store.putAudio(`gift-${id}`, audio.bytes, sniffedMime, {
          giftId: id,
          kind: "voice",
        });
        if (finalMix) {
          try {
            const mixBytes = await finalMix.createFinalMix({
              voiceBytes: audio.bytes,
              voiceMimeType: sniffedMime,
              voiceDurationMs: data.voiceDurationMs ?? null,
              musicVolume: data.musicVolume,
              voiceVolume: data.voiceVolume,
              melodySlug: data.melodySlug,
              melodyExternal: data.melodyExternal ?? null,
            });
            storedMix = await store.putAudio(`mix-${id}`, mixBytes, "audio/mpeg", {
              giftId: id,
              kind: "mix",
            });
          } catch (error) {
            request.log.warn(
              { err: error, giftId: id },
              "Final mix failed; gift will use the live browser mixer",
            );
          }
        }
      }

      doc = {
        _id: id,
        occasion: data.occasion,
        plan: data.plan,
        recipientName: data.recipientName,
        senderName: data.senderName,
        dedication: data.dedication,
        senderEmail: data.senderEmail,
        melodySlug: data.melodySlug,
        melodyExternal: data.melodyExternal ?? null,
        musicVolume: data.musicVolume,
        voiceVolume: data.voiceVolume,
        pinRequired,
        pinHash: pin && pinSalt ? hashPin(pin, pinSalt, appSecret) : null,
        pinSalt,
        pinEncrypted: pin ? encryptPin(pin, appSecret) : null,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
        managementTokenHash: hashToken(managementToken),
        createdAt: now,
        publishedAt: now,
        expiresAt: addDays(now, storageDaysForPlan(data.plan)),
        firstOpenedAt: null,
        lastOpenedAt: null,
        openCount: 0,
        upgradedAt: null,
        voiceDurationMs: data.voiceDurationMs ?? null,
        hasStoredVoice: Boolean(storedAudio),
        audio: storedAudio,
        mix: storedMix,
        images: uploadedImages,
        ...(data.template ? { template: data.template } : {}),
      };
      await (await store.gifts()).insertOne(doc);
    } catch (error) {
      await store.deleteAudio(storedAudio?.fileId);
      await store.deleteAudio(storedMix?.fileId);
      for (const uploaded of uploadedImages) {
        await imageStore.deleteImage(uploaded.publicId).catch((cleanupError: unknown) => {
          request.log.warn({ err: cleanupError, giftId: id }, "Failed to clean up gift image");
        });
      }
      throw error;
    }

    let emailSent = false;
    try {
      await email.send(
        buildGiftCreatedEmail({
          publicUrl,
          to: data.senderEmail,
          recipientName: data.recipientName,
          senderName: data.senderName,
          giftId: id,
          pin,
          managementToken,
        }),
      );
      emailSent = true;
    } catch (error) {
      request.log.error({ err: error, giftId: id }, "Failed to send gift confirmation email");
    }

    return reply.code(201).send({
      ...serializePublicGift(doc),
      senderEmail: doc.senderEmail,
      pin,
      managementToken,
      emailSent,
    });
  });

  app.get("/api/v1/gifts/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const gift = await (await store.gifts()).findOne({
      _id: id,
      expiresAt: { $gt: new Date() },
    });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This little moment isn’t available." });
    }
    return reply.send(serializePublicGift(gift));
  });

  app.get("/api/v1/gifts/:id/audio", async (request, reply) => {
    const { id } = request.params as { id: string };
    const gift = await (await store.gifts()).findOne({
      _id: id,
      expiresAt: { $gt: new Date() },
    });
    if (!gift || !gift.audio) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    if (!giftAudioAuthorized(request.query as AudioAuthQuery, gift, appSecret)) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Verify the PIN to listen to this gift.",
      });
    }
    const audio = await store.getAudio(gift.audio.fileId);
    if (!audio) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    return reply
      .header("Content-Type", audio.mimeType)
      .header("Content-Length", String(audio.bytes.length))
      .header("Cache-Control", "private, max-age=3600")
      .send(audio.bytes);
  });

  // Stream an individual contribution voice recording from a published Group
  // Voice Surprise. Uses the exact same auth as gift audio (audio token or
  // management token).
  app.get("/api/v1/gifts/:id/contributions/:contributionId/audio", async (request, reply) => {
    const { id, contributionId } = request.params as { id: string; contributionId: string };
    const gift = await (await store.gifts()).findOne({
      _id: id,
      expiresAt: { $gt: new Date() },
    });
    if (!gift || !gift.contributions) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    const contribution = gift.contributions.find((item) => item.id === contributionId);
    if (!contribution) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    if (!giftAudioAuthorized(request.query as AudioAuthQuery, gift, appSecret)) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Verify the PIN to listen to this gift.",
      });
    }
    const audio = await store.getAudio(contribution.audio.fileId);
    if (!audio) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    return reply
      .header("Content-Type", audio.mimeType)
      .header("Content-Length", String(audio.bytes.length))
      .header("Cache-Control", "private, max-age=3600")
      .send(audio.bytes);
  });
  // Same auth as raw audio: audio token from /open or the management token.
  app.get("/api/v1/gifts/:id/mix", async (request, reply) => {
    const { id } = request.params as { id: string };
    const gift = await (await store.gifts()).findOne({
      _id: id,
      expiresAt: { $gt: new Date() },
    });
    if (!gift || !gift.mix) {
      return reply.code(404).send({ error: "not_found", message: "No final mix found." });
    }
    if (!giftAudioAuthorized(request.query as AudioAuthQuery, gift, appSecret)) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "Verify the PIN to listen to this gift.",
      });
    }
    const audio = await store.getAudio(gift.mix.fileId);
    if (!audio) {
      return reply.code(404).send({ error: "not_found", message: "No final mix found." });
    }
    return reply
      .header("Content-Type", audio.mimeType)
      .header("Content-Length", String(audio.bytes.length))
      .header("Cache-Control", "private, max-age=3600")
      .send(audio.bytes);
  });

  // Locally stored gift images (GridFS fallback when Cloudinary is not used).
  // The id is an unguessable random ObjectId and the image is public to anyone
  // holding the gift link.
  app.get("/api/v1/images/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!ObjectId.isValid(id)) {
      return reply.code(404).send({ error: "not_found", message: "Image not found." });
    }
    const image = await store.getImage(new ObjectId(id));
    if (!image) {
      return reply.code(404).send({ error: "not_found", message: "Image not found." });
    }
    return reply
      .header("Content-Type", image.mimeType)
      .header("Content-Length", String(image.bytes.length))
      .header("Cache-Control", "public, max-age=31536000, immutable")
      .send(image.bytes);
  });

  app.post("/api/v1/gifts/:id/open", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = openGiftSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_pin", message: "Enter the 4-digit PIN." });
    }
    const gifts = await store.gifts();
    const now = new Date();
    const gift = await gifts.findOne({ _id: id, expiresAt: { $gt: now } });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This little moment isn’t available." });
    }
    const check = await checkGiftPin(store, gift, parsed.data.pin ?? "", options, now);
    if (!check.ok) {
      return sendPinError(reply, check);
    }
    const updated = await gifts.findOneAndUpdate(
      { _id: id, expiresAt: { $gt: now } },
      [
        {
          $set: {
            lastOpenedAt: now,
            openCount: { $add: ["$openCount", 1] },
            firstOpenedAt: { $ifNull: ["$firstOpenedAt", now] },
          },
        },
      ],
      { returnDocument: "after" },
    );
    const openCount = updated?.openCount ?? gift.openCount + 1;
    const firstOpenedAt = updated?.firstOpenedAt ?? gift.firstOpenedAt ?? now;
    const lastOpenedAt = updated?.lastOpenedAt ?? now;
    realtime.emitGiftOpened(id, {
      openCount,
      firstOpenedAt: firstOpenedAt.toISOString(),
      lastOpenedAt: lastOpenedAt.toISOString(),
    });
    const audioToken = createAudioToken(id, appSecret, options.audioTokenTtlSeconds, now.getTime());
    return reply.send({
      ok: true,
      openCount,
      audioToken: audioToken.token,
      audioTokenExpiresAt: audioToken.expiresAt.toISOString(),
    });
  });

  app.post("/api/v1/gifts/:id/replies", async (request, reply) => {
    const { id } = request.params as { id: string };
    const { fields, audio } = await readMultipart(request, {
      maxAudioBytes,
      maxImageBytes,
    });
    const gifts = await store.gifts();
    const now = new Date();
    const gift = await gifts.findOne({ _id: id, expiresAt: { $gt: now } });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This little moment isn’t available." });
    }
    const check = await checkGiftPin(store, gift, fields.pin ?? "", options, now);
    if (!check.ok) {
      return sendPinError(reply, check);
    }
    const kind = replyKindSchema.safeParse(fields.kind);
    if (!kind.success) {
      return reply.code(400).send({ error: "invalid_reply", message: "Choose a reply type." });
    }

    let text: string | undefined;
    let emoji: string | undefined;
    let audioDurationMs: number | undefined;
    let storedAudio: StoredAudio | null = null;
    let sniffedMime: string | null = null;

    if (kind.data === "TEXT") {
      const parsed = replyTextSchema.safeParse(fields.text ?? "");
      if (!parsed.success) {
        return reply.code(400).send({
          error: "invalid_reply",
          message: parsed.error.issues[0]?.message ?? "Write a few words first.",
        });
      }
      text = parsed.data;
    } else if (kind.data === "REACTION") {
      const parsed = reactionEmojiSchema.safeParse(fields.emoji ?? "");
      if (!parsed.success) {
        return reply.code(400).send({ error: "invalid_reply", message: "Choose a reaction." });
      }
      emoji = parsed.data;
    } else {
      if (!audio) {
        return reply.code(400).send({ error: "invalid_reply", message: "Record a voice reply first." });
      }
      if (!audio.mimeType.startsWith("audio/")) {
        return reply.code(415).send({ error: "invalid_audio", message: "Audio files only." });
      }
      sniffedMime = sniffAudioMime(audio.bytes);
      if (!sniffedMime) {
        return reply
          .code(415)
          .send({ error: "invalid_audio", message: "That file doesn’t look like playable audio." });
      }
      const duration = Number(fields.audioDurationMs ?? "");
      if (!Number.isFinite(duration) || duration <= 0 || duration > LIMITS.replySecondsMax * 1000 + 1000) {
        return reply.code(400).send({ error: "invalid_reply", message: "That voice reply is not valid." });
      }
      audioDurationMs = Math.round(duration);
    }

    const replyId = createId();
    if (kind.data === "VOICE" && audio && sniffedMime) {
      storedAudio = await store.putAudio(`reply-${replyId}`, audio.bytes, sniffedMime, {
        giftId: id,
        replyId,
        kind: "reply",
      });
    }
    const deleteToken = createOpaqueToken(24);
    const doc: ReplyDoc = {
      _id: replyId,
      giftId: id,
      kind: kind.data,
      createdAt: new Date(),
      ...(text !== undefined ? { text } : {}),
      ...(emoji !== undefined ? { emoji } : {}),
      ...(audioDurationMs !== undefined ? { audioDurationMs } : {}),
      deleteTokenHash: hashToken(deleteToken),
      audio: storedAudio,
    };
    await (await store.replies()).insertOne(doc);
    const payload = serializeReply(doc, deleteToken);
    realtime.emitReplyCreated(id, serializeReply(doc));
    return reply.code(201).send(payload);
  });

  app.post("/api/v1/replies/:id/delete", async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = deleteReplySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_request", message: "Missing delete token." });
    }
    const replies = await store.replies();
    const replyDoc = await replies.findOne({ _id: id });
    if (!replyDoc || replyDoc.deleteTokenHash !== hashToken(parsed.data.deleteToken)) {
      return reply.code(404).send({ error: "not_found", message: "Reply not found." });
    }
    await store.deleteAudio(replyDoc.audio?.fileId);
    await replies.deleteOne({ _id: id });
    realtime.emitReplyDeleted(replyDoc.giftId, id);
    return reply.send({ ok: true });
  });

  app.get("/api/v1/replies/:id/audio", async (request, reply) => {
    const { id } = request.params as { id: string };
    const replyDoc = await (await store.replies()).findOne({ _id: id });
    if (!replyDoc || !replyDoc.audio) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    const gift = await (await store.gifts()).findOne({ _id: replyDoc.giftId });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    const query = request.query as AudioAuthQuery;
    const authorized =
      (typeof query.manage === "string" && gift.managementTokenHash === hashToken(query.manage)) ||
      (typeof query.token === "string" && verifyAudioToken(query.token, gift._id, appSecret));
    if (!authorized) {
      return reply.code(401).send({
        error: "unauthorized",
        message: "This voice reply is private to the sender.",
      });
    }
    const audio = await store.getAudio(replyDoc.audio.fileId);
    if (!audio) {
      return reply.code(404).send({ error: "not_found", message: "No audio found." });
    }
    return reply
      .header("Content-Type", audio.mimeType)
      .header("Content-Length", String(audio.bytes.length))
      .header("Cache-Control", "private, max-age=3600")
      .send(audio.bytes);
  });

  app.get("/api/v1/manage/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const gift = await (await store.gifts()).findOne({ managementTokenHash: hashToken(token) });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This management link isn’t available." });
    }
    const replies = await (await store.replies())
      .find({ giftId: gift._id })
      .sort({ createdAt: 1 })
      .toArray();
    return reply.send({
      gift: serializeManagementGift(gift, appSecret),
      replies: replies.map((item) => serializeReply(item)),
    });
  });

  app.post("/api/v1/manage/:token/email", async (request, reply) => {
    const { token } = request.params as { token: string };
    const gift = await (await store.gifts()).findOne({ managementTokenHash: hashToken(token) });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This management link isn’t available." });
    }
    try {
      await email.send(
        buildManagementReminderEmail({
          publicUrl,
          to: gift.senderEmail,
          recipientName: gift.recipientName,
          senderName: gift.senderName,
          giftId: gift._id,
          pin: gift.pinEncrypted ? decryptPin(gift.pinEncrypted, appSecret) : null,
          managementToken: token,
        }),
      );
    } catch (error) {
      request.log.error({ err: error, giftId: gift._id }, "Failed to resend management email");
      return reply.code(502).send({
        error: "email_failed",
        message: "We couldn’t send the email right now. Please try again.",
      });
    }
    return reply.send({ ok: true, sentTo: gift.senderEmail });
  });

  app.delete("/api/v1/manage/:token", async (request, reply) => {
    const { token } = request.params as { token: string };
    const gifts = await store.gifts();
    const gift = await gifts.findOne({ managementTokenHash: hashToken(token) });
    if (!gift) {
      return reply.code(404).send({ error: "not_found", message: "This management link isn’t available." });
    }
    const replies = await (await store.replies()).find({ giftId: gift._id }).toArray();
    for (const item of replies) {
      await store.deleteAudio(item.audio?.fileId);
    }
    await (await store.replies()).deleteMany({ giftId: gift._id });
    await store.deleteAudio(gift.audio?.fileId);
    await store.deleteAudio(gift.mix?.fileId);
    const imagePublicIds = new Set<string>();
    for (const contribution of gift.contributions ?? []) {
      await store.deleteAudio(contribution.audio.fileId);
      if (contribution.image) {
        imagePublicIds.add(contribution.image.publicId);
      }
    }
    for (const image of gift.images ?? []) {
      imagePublicIds.add(image.publicId);
    }
    for (const publicId of imagePublicIds) {
      try {
        await imageStore.deleteImage(publicId);
      } catch (error) {
        request.log.warn(
          { err: error, giftId: gift._id, publicId },
          "Failed to delete gift image from image store",
        );
      }
    }
    await gifts.deleteOne({ _id: gift._id });
    realtime.emitGiftDeleted(gift._id);
    return reply.send({ ok: true });
  });
}
