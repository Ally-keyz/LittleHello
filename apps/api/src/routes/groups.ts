import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  LIMITS,
  PLANS,
  createGroupSchema,
  emailSchema,
  groupContributionMetadataSchema,
  reorderGroupContributionsSchema,
  storageDaysForPlan,
  updateGroupSchema,
  type GroupContributionView,
} from "@littlehello/shared";
import type {
  GiftDoc,
  GroupContributionDoc,
  GroupContributionSnapshot,
  GroupSurpriseDoc,
  MongoStore,
  StoredAudio,
} from "../db/mongo.js";
import { sniffAudioMime } from "../lib/audioSniff.js";
import { sniffImageMime } from "../lib/imageSniff.js";
import type { ImageStore } from "../lib/imageStore.js";
import {
  createGiftPin,
  createId,
  createOpaqueToken,
  decryptSecret,
  encryptPin,
  encryptSecret,
  hashPin,
  hashToken,
} from "../lib/security.js";
import type { GiftRealtime } from "../realtime.js";

export interface RegisterGroupRoutesOptions {
  store: MongoStore;
  realtime: GiftRealtime;
  imageStore: ImageStore;
  maxAudioBytes: number;
  maxImageBytes: number;
  appSecret: string;
  publicUrl: string;
}

const publishGroupSchema = z.object({
  plan: z.enum(PLANS).optional(),
  senderEmail: emailSchema.optional(),
  requirePin: z.boolean().optional(),
});

interface UploadedFile {
  bytes: Buffer;
  mimeType: string;
  filename: string;
}

interface ContributionMultipart {
  fields: Record<string, string>;
  audio: UploadedFile | null;
  images: UploadedFile[];
}

const GROUP_GRACE_DAYS = 7;

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function httpError(statusCode: number, message: string, code?: string): Error {
  return Object.assign(new Error(message), { statusCode, code });
}

async function readContributionMultipart(
  request: FastifyRequest,
  limits: { maxAudioBytes: number; maxImageBytes: number },
): Promise<ContributionMultipart> {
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
        } else if (images.length < LIMITS.groupContributionImagesMax + 1) {
          images.push(uploaded);
        }
      }
    } else {
      fields[part.fieldname] = typeof part.value === "string" ? part.value : String(part.value);
    }
  }
  return { fields, audio, images };
}

function serializeContribution(doc: GroupContributionDoc): GroupContributionView {
  return {
    id: doc._id,
    order: doc.order,
    displayName: doc.displayName,
    dedication: doc.dedication,
    audioDurationMs: doc.audioDurationMs,
    imageUrl: doc.image ? doc.image.url : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

function serializeGroupBase(doc: GroupSurpriseDoc, contributionCount: number, now: Date) {
  const deadlinePassed = doc.invitationDeadline.getTime() <= now.getTime();
  const isFull = contributionCount >= doc.maxContributors;
  const spotsLeft = Math.max(0, doc.maxContributors - contributionCount);
  return {
    id: doc._id,
    occasion: doc.occasion,
    recipientName: doc.recipientName,
    senderName: doc.senderName,
    dedication: doc.dedication,
    invitationDeadline: doc.invitationDeadline.toISOString(),
    maxContributors: doc.maxContributors,
    requirePin: doc.requirePin,
    melodySlug: doc.melodySlug,
    musicVolume: doc.musicVolume,
    voiceVolume: doc.voiceVolume,
    template: doc.template ?? "classic",
    status: doc.status,
    publishedGiftId: doc.publishedGiftId,
    createdAt: doc.createdAt.toISOString(),
    contributionCount,
    spotsLeft,
    isFull,
    deadlinePassed,
    isClosed: doc.status !== "COLLECTING" || deadlinePassed || isFull,
  };
}

export function registerGroupRoutes(
  app: FastifyInstance,
  options: RegisterGroupRoutesOptions,
): void {
  const { store, realtime, imageStore, maxAudioBytes, maxImageBytes, appSecret, publicUrl } =
    options;
  const base = trimTrailingSlash(publicUrl);

  app.post("/api/v1/groups", async (request, reply) => {
    const parsed = createGroupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_metadata",
        message: parsed.error.issues[0]?.message ?? "Check the group surprise details.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const data = parsed.data;
    const now = new Date();
    const id = createId();
    const invitationDeadline = new Date(data.invitationDeadline);
    const creatorToken = createOpaqueToken(32);
    const inviteToken = createOpaqueToken(24);

    const doc: GroupSurpriseDoc = {
      _id: id,
      occasion: data.occasion,
      recipientName: data.recipientName,
      senderName: data.senderName,
      dedication: data.dedication,
      invitationDeadline,
      maxContributors: data.maxContributors,
      requirePin: data.requirePin !== false,
      melodySlug: data.melodySlug ?? "none",
      musicVolume: data.musicVolume ?? 0.35,
      voiceVolume: data.voiceVolume ?? 1,
      ...(data.template ? { template: data.template } : {}),
      creatorTokenHash: hashToken(creatorToken),
      inviteTokenHash: hashToken(inviteToken),
      inviteTokenEncrypted: encryptSecret(inviteToken, appSecret),
      status: "COLLECTING",
      publishedGiftId: null,
      createdAt: now,
      expiresAt: addDays(invitationDeadline, GROUP_GRACE_DAYS),
    };

    await (await store.groupSurprises()).insertOne(doc);

    return reply.code(201).send({
      group: serializeGroupBase(doc, 0, now),
      creatorToken,
      inviteToken,
      inviteUrl: `${base}/group/invite/${inviteToken}`,
      manageUrl: `${base}/group/manage/${creatorToken}`,
    });
  });

  app.get("/api/v1/groups/invite/:inviteToken", async (request, reply) => {
    const { inviteToken } = request.params as { inviteToken: string };
    const now = new Date();
    const group = await (await store.groupSurprises()).findOne({
      inviteTokenHash: hashToken(inviteToken),
      expiresAt: { $gt: now },
    });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This group invitation isn’t available." });
    }
    const contributionCount = await (await store.groupContributions()).countDocuments({
      groupId: group._id,
    });
    return reply.send({
      group: serializeGroupBase(group, contributionCount, now),
    });
  });

  app.post("/api/v1/groups/invite/:inviteToken/contributions", async (request, reply) => {
    const { inviteToken } = request.params as { inviteToken: string };
    const { fields, audio, images } = await readContributionMultipart(request, {
      maxAudioBytes,
      maxImageBytes,
    });
    const now = new Date();
    const group = await (await store.groupSurprises()).findOne({
      inviteTokenHash: hashToken(inviteToken),
      expiresAt: { $gt: now },
    });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This group invitation isn’t available." });
    }
    if (group.status !== "COLLECTING") {
      return reply
        .code(409)
        .send({ error: "group_closed", message: "This surprise has already been published." });
    }
    if (group.invitationDeadline.getTime() <= now.getTime()) {
      return reply
        .code(409)
        .send({ error: "deadline_passed", message: "The deadline for this surprise has passed." });
    }

    const contributionsCol = await store.groupContributions();
    const currentCount = await contributionsCol.countDocuments({ groupId: group._id });
    if (currentCount >= group.maxContributors) {
      return reply
        .code(409)
        .send({ error: "group_full", message: "All contributor spots have been filled." });
    }

    if (!fields.metadata) {
      return reply
        .code(400)
        .send({ error: "invalid_metadata", message: "Missing contribution details." });
    }
    let rawMetadata: unknown;
    try {
      rawMetadata = JSON.parse(fields.metadata);
    } catch {
      return reply
        .code(400)
        .send({ error: "invalid_metadata", message: "Contribution details are not valid JSON." });
    }
    const parsed = groupContributionMetadataSchema.safeParse(rawMetadata);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_metadata",
        message: parsed.error.issues[0]?.message ?? "Check your contribution details.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    if (!audio) {
      return reply
        .code(400)
        .send({ error: "invalid_audio", message: "Record a voice note first." });
    }
    if (!audio.mimeType.startsWith("audio/")) {
      return reply.code(415).send({ error: "invalid_audio", message: "Audio files only." });
    }
    const sniffedAudioMime = sniffAudioMime(audio.bytes);
    if (!sniffedAudioMime) {
      return reply
        .code(415)
        .send({ error: "invalid_audio", message: "That file doesn’t look like playable audio." });
    }

    if (images.length > LIMITS.groupContributionImagesMax) {
      return reply.code(400).send({
        error: "too_many_images",
        message: `You can attach up to ${LIMITS.groupContributionImagesMax} photo.`,
      });
    }

    let uploadedImage: { url: string; publicId: string } | null = null;
    if (images.length === 1) {
      const image = images[0]!;
      if (!image.mimeType.startsWith("image/")) {
        return reply.code(415).send({ error: "invalid_image", message: "Images only." });
      }
      const sniffedImg = sniffImageMime(image.bytes);
      if (!sniffedImg) {
        return reply.code(415).send({
          error: "invalid_image",
          message: "That file doesn’t look like a JPEG, PNG, WebP, GIF or AVIF image.",
        });
      }
      try {
        uploadedImage = await imageStore.uploadImage({
          bytes: image.bytes,
          mimeType: sniffedImg,
          giftId: group._id,
        });
      } catch (error) {
        request.log.error({ err: error, groupId: group._id }, "Contribution image upload failed");
        return reply.code(502).send({
          error: "image_upload_failed",
          message: "We couldn’t upload that image right now. Please try again.",
        });
      }
    }

    const contributionId = createId();
    const contributionToken = createOpaqueToken(24);
    let storedAudio: StoredAudio | null = null;
    let doc: GroupContributionDoc;

    try {
      storedAudio = await store.putAudio(
        `group-${group._id}-${contributionId}`,
        audio.bytes,
        sniffedAudioMime,
        {
          groupId: group._id,
          contributionId,
          kind: "group_contribution",
        },
      );

      // Re-determine order at insertion time so concurrent uploads append cleanly.
      const last = await contributionsCol
        .find({ groupId: group._id })
        .sort({ order: -1 })
        .limit(1)
        .toArray();
      const nextOrder = last.length > 0 ? last[0]!.order + 1 : 0;

      doc = {
        _id: contributionId,
        groupId: group._id,
        order: nextOrder,
        displayName: parsed.data.displayName,
        dedication:
          parsed.data.dedication && parsed.data.dedication.length > 0
            ? parsed.data.dedication
            : null,
        audio: storedAudio,
        audioDurationMs: parsed.data.audioDurationMs,
        image: uploadedImage,
        contributionTokenHash: hashToken(contributionToken),
        createdAt: now,
      };
      await contributionsCol.insertOne(doc);
    } catch (error) {
      await store.deleteAudio(storedAudio?.fileId);
      if (uploadedImage) {
        await imageStore.deleteImage(uploadedImage.publicId).catch((cleanupError: unknown) => {
          request.log.warn(
            { err: cleanupError, groupId: group._id },
            "Failed to clean up contribution image",
          );
        });
      }
      throw error;
    }

    const serialized = serializeContribution(doc);
    realtime.emitGroupContributionAdded(group._id, { ...serialized });

    return reply.code(201).send({
      contribution: serialized,
      contributionToken,
    });
  });

  app.get("/api/v1/groups/manage/:creatorToken", async (request, reply) => {
    const { creatorToken } = request.params as { creatorToken: string };
    const now = new Date();
    const group = await (await store.groupSurprises()).findOne({
      creatorTokenHash: hashToken(creatorToken),
    });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This management link isn’t available." });
    }
    const items = await (await store.groupContributions())
      .find({ groupId: group._id })
      .sort({ order: 1, createdAt: 1 })
      .toArray();
    let inviteToken: string | null = null;
    if (group.inviteTokenEncrypted) {
      try {
        inviteToken = decryptSecret(group.inviteTokenEncrypted, appSecret);
      } catch {
        inviteToken = null;
      }
    }
    return reply.send({
      group: serializeGroupBase(group, items.length, now),
      inviteToken,
      inviteUrl: inviteToken ? `${base}/group/invite/${inviteToken}` : null,
      contributions: items.map(serializeContribution),
    });
  });

  app.patch("/api/v1/groups/manage/:creatorToken", async (request, reply) => {
    const { creatorToken } = request.params as { creatorToken: string };
    const now = new Date();
    const groupsCol = await store.groupSurprises();
    const group = await groupsCol.findOne({ creatorTokenHash: hashToken(creatorToken) });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This management link isn’t available." });
    }
    if (group.status !== "COLLECTING") {
      return reply
        .code(409)
        .send({ error: "group_published", message: "This surprise has already been published." });
    }
    const parsed = updateGroupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_metadata",
        message: parsed.error.issues[0]?.message ?? "Check the updated settings.",
      });
    }
    const contributionCount = await (await store.groupContributions()).countDocuments({
      groupId: group._id,
    });
    if (
      parsed.data.maxContributors !== undefined &&
      parsed.data.maxContributors < contributionCount
    ) {
      return reply.code(409).send({
        error: "max_below_count",
        message: `You already have ${contributionCount} contribution${contributionCount === 1 ? "" : "s"}. Remove some before lowering the limit.`,
      });
    }

    const updates: Partial<GroupSurpriseDoc> = {};
    if (parsed.data.invitationDeadline !== undefined) {
      const nextDeadline = new Date(parsed.data.invitationDeadline);
      updates.invitationDeadline = nextDeadline;
      updates.expiresAt = addDays(nextDeadline, GROUP_GRACE_DAYS);
    }
    if (parsed.data.maxContributors !== undefined) {
      updates.maxContributors = parsed.data.maxContributors;
    }
    if (parsed.data.dedication !== undefined) {
      updates.dedication = parsed.data.dedication;
    }
    if (parsed.data.template !== undefined) {
      updates.template = parsed.data.template;
    }

    const updated = await groupsCol.findOneAndUpdate(
      { _id: group._id },
      { $set: updates },
      { returnDocument: "after" },
    );
    const nextGroup = updated ?? { ...group, ...updates };
    const serialized = serializeGroupBase(nextGroup, contributionCount, now);
    realtime.emitGroupUpdated(group._id, serialized);
    return reply.send({ group: serialized });
  });

  app.get(
    "/api/v1/groups/manage/:creatorToken/contributions/:contributionId/audio",
    async (request, reply) => {
      const { creatorToken, contributionId } = request.params as {
        creatorToken: string;
        contributionId: string;
      };
      const group = await (await store.groupSurprises()).findOne({
        creatorTokenHash: hashToken(creatorToken),
      });
      if (!group) {
        return reply
          .code(404)
          .send({ error: "not_found", message: "This management link isn’t available." });
      }
      const contribution = await (await store.groupContributions()).findOne({
        _id: contributionId,
        groupId: group._id,
      });
      if (!contribution) {
        return reply.code(404).send({ error: "not_found", message: "Contribution not found." });
      }
      const audio = await store.getAudio(contribution.audio.fileId);
      if (!audio) {
        return reply.code(404).send({ error: "not_found", message: "Audio not found." });
      }
      return reply
        .header("Content-Type", audio.mimeType)
        .header("Content-Length", String(audio.bytes.length))
        .header("Cache-Control", "private, max-age=3600")
        .send(audio.bytes);
    },
  );

  app.delete(
    "/api/v1/groups/manage/:creatorToken/contributions/:contributionId",
    async (request, reply) => {
      const { creatorToken, contributionId } = request.params as {
        creatorToken: string;
        contributionId: string;
      };
      const group = await (await store.groupSurprises()).findOne({
        creatorTokenHash: hashToken(creatorToken),
      });
      if (!group) {
        return reply
          .code(404)
          .send({ error: "not_found", message: "This management link isn’t available." });
      }
      if (group.status !== "COLLECTING") {
        return reply
          .code(409)
          .send({ error: "group_published", message: "This surprise has already been published." });
      }
      const contributionsCol = await store.groupContributions();
      const existing = await contributionsCol.findOne({ _id: contributionId, groupId: group._id });
      if (!existing) {
        return reply.code(404).send({ error: "not_found", message: "Contribution not found." });
      }
      await store.deleteAudio(existing.audio.fileId);
      if (existing.image) {
        await imageStore.deleteImage(existing.image.publicId).catch((error: unknown) => {
          request.log.warn(
            { err: error, groupId: group._id, publicId: existing.image?.publicId },
            "Failed to delete contribution image",
          );
        });
      }
      await contributionsCol.deleteOne({ _id: contributionId, groupId: group._id });

      // Re-normalize remaining contribution order values sequentially.
      const remaining = await contributionsCol
        .find({ groupId: group._id })
        .sort({ order: 1, createdAt: 1 })
        .toArray();
      await Promise.all(
        remaining.map((item, idx) =>
          item.order === idx
            ? Promise.resolve()
            : contributionsCol.updateOne({ _id: item._id }, { $set: { order: idx } }),
        ),
      );

      realtime.emitGroupContributionRemoved(group._id, contributionId);
      return reply.send({ ok: true });
    },
  );

  app.post("/api/v1/groups/manage/:creatorToken/reorder", async (request, reply) => {
    const { creatorToken } = request.params as { creatorToken: string };
    const group = await (await store.groupSurprises()).findOne({
      creatorTokenHash: hashToken(creatorToken),
    });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This management link isn’t available." });
    }
    if (group.status !== "COLLECTING") {
      return reply
        .code(409)
        .send({ error: "group_published", message: "This surprise has already been published." });
    }
    const parsed = reorderGroupContributionsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid_order",
        message: parsed.error.issues[0]?.message ?? "Check the contribution order.",
      });
    }

    const contributionsCol = await store.groupContributions();
    const existing = await contributionsCol.find({ groupId: group._id }).toArray();
    const existingIds = new Set(existing.map((item) => item._id));
    const requestedIds = parsed.data.contributionIds;
    const requestedSet = new Set(requestedIds);

    if (
      requestedIds.length !== existing.length ||
      requestedSet.size !== existing.length ||
      requestedIds.some((id) => !existingIds.has(id))
    ) {
      return reply.code(400).send({
        error: "invalid_order",
        message: "The reorder list must contain every contribution exactly once.",
      });
    }

    await Promise.all(
      requestedIds.map((id, idx) =>
        contributionsCol.updateOne({ _id: id, groupId: group._id }, { $set: { order: idx } }),
      ),
    );

    realtime.emitGroupContributionsReordered(group._id, requestedIds);
    return reply.send({ ok: true, contributionIds: requestedIds });
  });

  app.post("/api/v1/groups/manage/:creatorToken/publish", async (request, reply) => {
    const { creatorToken } = request.params as { creatorToken: string };
    const groupsCol = await store.groupSurprises();
    const group = await groupsCol.findOne({ creatorTokenHash: hashToken(creatorToken) });
    if (!group) {
      return reply
        .code(404)
        .send({ error: "not_found", message: "This management link isn’t available." });
    }
    if (group.status === "PUBLISHED") {
      return reply
        .code(409)
        .send({ error: "already_published", message: "This surprise has already been published." });
    }

    const parsedBody = publishGroupSchema.safeParse(request.body ?? {});
    if (!parsedBody.success) {
      return reply.code(400).send({
        error: "invalid_metadata",
        message: parsedBody.error.issues[0]?.message ?? "Check the publish options.",
      });
    }

    const contributionsCol = await store.groupContributions();
    const items = await contributionsCol
      .find({ groupId: group._id })
      .sort({ order: 1, createdAt: 1 })
      .toArray();
    if (items.length === 0) {
      return reply.code(400).send({
        error: "no_contributions",
        message: "Add at least one voice recording before publishing.",
      });
    }

    const now = new Date();
    const giftId = createId();
    const plan = parsedBody.data.plan ?? "FREE";
    const pinRequired = parsedBody.data.requirePin ?? group.requirePin;
    const pin = pinRequired ? createGiftPin() : null;
    const pinSalt = pinRequired ? createOpaqueToken(16) : null;
    const managementToken = createOpaqueToken(32);

    const snapshots: GroupContributionSnapshot[] = items.map((item, idx) => ({
      id: item._id,
      order: idx,
      displayName: item.displayName,
      dedication: item.dedication,
      audio: item.audio,
      audioDurationMs: item.audioDurationMs,
      image: item.image,
    }));

    const totalDurationMs = snapshots.reduce((sum, item) => sum + item.audioDurationMs, 0);
    const groupImages = snapshots
      .map((item) => item.image)
      .filter((img): img is { url: string; publicId: string } => Boolean(img))
      .slice(0, LIMITS.giftImagesMax);

    const giftDoc: GiftDoc = {
      _id: giftId,
      occasion: group.occasion,
      plan,
      recipientName: group.recipientName,
      senderName: group.senderName,
      dedication: group.dedication,
      senderEmail: parsedBody.data.senderEmail ?? "",
      melodySlug: group.melodySlug,
      melodyExternal: null,
      musicVolume: group.musicVolume,
      voiceVolume: group.voiceVolume,
      pinRequired,
      pinHash: pin && pinSalt ? hashPin(pin, pinSalt, appSecret) : null,
      pinSalt,
      pinEncrypted: pin ? encryptPin(pin, appSecret) : null,
      pinFailedAttempts: 0,
      pinLockedUntil: null,
      managementTokenHash: hashToken(managementToken),
      createdAt: now,
      publishedAt: now,
      expiresAt: addDays(now, storageDaysForPlan(plan)),
      firstOpenedAt: null,
      lastOpenedAt: null,
      openCount: 0,
      upgradedAt: null,
      voiceDurationMs: totalDurationMs,
      hasStoredVoice: true,
      audio: null,
      mix: null,
      images: groupImages,
      ...(group.template ? { template: group.template } : {}),
      kind: "GROUP",
      groupSurpriseId: group._id,
      contributions: snapshots,
    };

    await (await store.gifts()).insertOne(giftDoc);
    // Transfer ownership of contribution audio/images to the published gift and
    // keep the group document alive past the gift's expiration for dashboard access.
    await groupsCol.updateOne(
      { _id: group._id },
      {
        $set: {
          status: "PUBLISHED",
          publishedGiftId: giftId,
          expiresAt: addDays(giftDoc.expiresAt, GROUP_GRACE_DAYS),
        },
      },
    );
    await contributionsCol.deleteMany({ groupId: group._id });

    const payload = {
      giftId,
      pin,
      pinRequired,
      managementToken,
      giftUrl: `${base}/gift/${giftId}`,
      manageUrl: `${base}/manage/${managementToken}`,
      publishedAt: now.toISOString(),
      expiresAt: giftDoc.expiresAt.toISOString(),
      contributionCount: snapshots.length,
    };

    realtime.emitGroupPublished(group._id, {
      giftId,
      giftUrl: payload.giftUrl,
      publishedAt: payload.publishedAt,
    });

    return reply.code(201).send(payload);
  });
}
