import { setServers as setDnsServers } from "node:dns";
import { buffer as streamToBuffer } from "node:stream/consumers";
import { GridFSBucket, MongoClient, ObjectId, type Collection, type Db } from "mongodb";
import type { GiftTemplate, GroupStatus, Occasion, Plan } from "@littlehello/shared";

export interface ExternalMelodyDoc {
  id: string;
  slug: string;
  title: string;
  artist: string;
  previewUrl: string;
  durationMs: number;
  source: "APPLE_PREVIEW";
}

export interface StoredAudio {
  fileId: ObjectId;
  mimeType: string;
  bytes: number;
}

export interface GiftDoc {
  _id: string;
  occasion: Occasion;
  plan: Plan;
  recipientName: string;
  senderName: string;
  dedication: string;
  senderEmail: string;
  melodySlug: string;
  melodyExternal: ExternalMelodyDoc | null;
  musicVolume: number;
  voiceVolume: number;
  /** False when the sender chose not to require a PIN; legacy docs omit it (= required). */
  pinRequired: boolean;
  /** Peppered HMAC hash of the PIN — null when no PIN is required. */
  pinHash: string | null;
  pinSalt: string | null;
  /** AES-256-GCM encrypted PIN so the sender can re-read it on the management page; null when no PIN. */
  pinEncrypted: string | null;
  pinFailedAttempts: number;
  pinLockedUntil: Date | null;
  managementTokenHash: string;
  createdAt: Date;
  publishedAt: Date;
  expiresAt: Date;
  firstOpenedAt: Date | null;
  lastOpenedAt: Date | null;
  openCount: number;
  upgradedAt: Date | null;
  voiceDurationMs: number | null;
  hasStoredVoice: boolean;
  audio: StoredAudio | null;
  /** Server-rendered final mix (MP3) stored in GridFS, when available. */
  mix: StoredAudio | null;
  /** Optional gift photos shown as faded memory snapshots around the voice. */
  images: { url: string; publicId: string }[];
  /** Optional recipient viewing template; absent on legacy gifts (renders Classic). */
  template?: GiftTemplate;
  /** "GROUP" for published Group Voice Surprises; absent on legacy/single gifts. */
  kind?: "SINGLE" | "GROUP";
  groupSurpriseId?: string | null;
  /** Ordered contributions transferred from the group at publish time. */
  contributions?: GroupContributionSnapshot[];
}

export interface GroupSurpriseDoc {
  _id: string;
  occasion: Occasion;
  recipientName: string;
  senderName: string;
  dedication: string;
  invitationDeadline: Date;
  maxContributors: number;
  requirePin: boolean;
  melodySlug: string;
  musicVolume: number;
  voiceVolume: number;
  template?: GiftTemplate;
  creatorTokenHash: string;
  inviteTokenHash: string;
  /** AES-256-GCM encrypted copy so the creator can re-copy the invite link on reload. */
  inviteTokenEncrypted?: string | null;
  status: GroupStatus;
  publishedGiftId: string | null;
  createdAt: Date;
  /** Kept alive for a grace period after the invitation deadline / publish. */
  expiresAt: Date;
}

export interface GroupContributionDoc {
  _id: string;
  groupId: string;
  order: number;
  displayName: string;
  dedication: string | null;
  audio: StoredAudio;
  audioDurationMs: number;
  image: { url: string; publicId: string } | null;
  contributionTokenHash: string;
  createdAt: Date;
}

export interface GroupContributionSnapshot {
  id: string;
  order: number;
  displayName: string;
  dedication: string | null;
  audio: StoredAudio;
  audioDurationMs: number;
  image: { url: string; publicId: string } | null;
}

export interface ReplyDoc {
  _id: string;
  giftId: string;
  kind: "VOICE" | "TEXT" | "REACTION";
  createdAt: Date;
  text?: string;
  emoji?: string;
  audioDurationMs?: number;
  deleteTokenHash: string;
  audio: StoredAudio | null;
}

export interface RateLimitDoc {
  _id: string;
  current: number;
  expiresAt: Date;
}

export interface PurgeResult {
  gifts: number;
  replies: number;
  audioFiles: number;
}

export function databaseNameFromUri(uri: string): string {
  try {
    const parsed = new URL(uri);
    // mongodb+srv:// URIs without a database path resolve to the default name.
    const name = parsed.pathname.replace(/^\//, "").trim();
    return name || "littlehello";
  } catch {
    return "littlehello";
  }
}

/** Comma-separated DNS servers from env (e.g. "8.8.8.8,1.1.1.1"). */
export function parseDnsServerList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((server) => server.trim())
    .filter((server) => server.length > 0);
}

export interface MongoStoreOptions {
  /**
   * Optional DNS servers used for `mongodb+srv://` SRV/TXT lookups. Needed
   * only when the host's default resolver refuses SRV queries.
   */
  dnsServers?: string[];
}

/**
 * MongoDB persistence for gifts, replies, audio (GridFS) and rate limits.
 * Connection is lazy so health checks can run before the database is needed.
 */
export class MongoStore {
  private readonly uri: string;
  private readonly dbName: string;
  private client: MongoClient | null = null;
  private database: Db | null = null;
  private bucket: GridFSBucket | null = null;
  private imageBucket: GridFSBucket | null = null;
  private connecting: Promise<Db> | null = null;

  constructor(uri: string, dbName?: string, options: MongoStoreOptions = {}) {
    this.uri = uri;
    this.dbName = dbName ?? databaseNameFromUri(uri);
    const dnsServers = options.dnsServers?.map((server) => server.trim()).filter(Boolean) ?? [];
    if (dnsServers.length > 0) {
      // Node's c-ares resolver (used by the MongoDB driver for SRV lookups)
      // does not use the OS resolver; point it at working DNS servers.
      setDnsServers(dnsServers);
    }
  }

  async db(): Promise<Db> {
    if (this.database) {
      return this.database;
    }
    if (!this.connecting) {
      this.connecting = (async () => {
        const client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 5000 });
        await client.connect();
        const database = client.db(this.dbName);
        await database.collection("gifts").createIndex({ managementTokenHash: 1 }, { unique: true });
        await database.collection("gifts").createIndex({ expiresAt: 1 });
        await database.collection("replies").createIndex({ giftId: 1, createdAt: 1 });
        await database
          .collection("groupSurprises")
          .createIndex({ creatorTokenHash: 1 }, { unique: true });
        await database
          .collection("groupSurprises")
          .createIndex({ inviteTokenHash: 1 }, { unique: true });
        await database.collection("groupSurprises").createIndex({ expiresAt: 1 });
        await database.collection("groupContributions").createIndex({ groupId: 1, order: 1 });
        await database
          .collection("groupContributions")
          .createIndex({ contributionTokenHash: 1 }, { unique: true });
        await database
          .collection<RateLimitDoc>("rate_limits")
          .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        this.client = client;
        this.database = database;
        this.bucket = new GridFSBucket(database, { bucketName: "audio" });
        this.imageBucket = new GridFSBucket(database, { bucketName: "images" });
        return database;
      })();
    }
    try {
      return await this.connecting;
    } catch (error) {
      this.connecting = null;
      throw error;
    }
  }

  async ping(): Promise<void> {
    const database = await this.db();
    await database.command({ ping: 1 });
  }

  async gifts(): Promise<Collection<GiftDoc>> {
    return (await this.db()).collection<GiftDoc>("gifts");
  }

  async replies(): Promise<Collection<ReplyDoc>> {
    return (await this.db()).collection<ReplyDoc>("replies");
  }

  async rateLimits(): Promise<Collection<RateLimitDoc>> {
    return (await this.db()).collection<RateLimitDoc>("rate_limits");
  }

  async groupSurprises(): Promise<Collection<GroupSurpriseDoc>> {
    return (await this.db()).collection<GroupSurpriseDoc>("groupSurprises");
  }

  async groupContributions(): Promise<Collection<GroupContributionDoc>> {
    return (await this.db()).collection<GroupContributionDoc>("groupContributions");
  }

  async putAudio(
    filename: string,
    bytes: Buffer,
    mimeType: string,
    metadata: Record<string, unknown>,
  ): Promise<StoredAudio> {
    await this.db();
    if (!this.bucket) {
      throw new Error("Audio storage is not ready.");
    }
    const fileId = new ObjectId();
    await new Promise<void>((resolve, reject) => {
      const upload = this.bucket!.openUploadStreamWithId(fileId, filename, {
        metadata: { ...metadata, mimeType },
      });
      upload.on("error", reject);
      upload.on("finish", () => resolve());
      upload.end(bytes);
    });
    return { fileId, mimeType, bytes: bytes.length };
  }

  async getAudio(fileId: ObjectId): Promise<{ bytes: Buffer; mimeType: string } | null> {
    await this.db();
    if (!this.bucket) {
      return null;
    }
    const files = await this.bucket.find({ _id: fileId }).limit(1).toArray();
    const file = files[0];
    if (!file) {
      return null;
    }
    const bytes = await streamToBuffer(this.bucket.openDownloadStream(fileId));
    const meta = file.metadata as { mimeType?: unknown } | undefined;
    const mimeType =
      typeof meta?.mimeType === "string" ? meta.mimeType : "application/octet-stream";
    return { bytes, mimeType };
  }

  async deleteAudio(fileId: ObjectId | null | undefined): Promise<void> {
    if (!fileId) {
      return;
    }
    await this.db();
    if (!this.bucket) {
      return;
    }
    try {
      await this.bucket.delete(fileId);
    } catch {
      // Already deleted or never stored — deletion is idempotent.
    }
  }

  async putImage(bytes: Buffer, mimeType: string): Promise<{ id: string; mimeType: string; bytes: number }> {
    await this.db();
    if (!this.imageBucket) {
      throw new Error("Image storage is not ready.");
    }
    const fileId = new ObjectId();
    await new Promise<void>((resolve, reject) => {
      const upload = this.imageBucket!.openUploadStreamWithId(fileId, `gift-image-${fileId.toHexString()}`, {
        metadata: { mimeType },
      });
      upload.on("error", reject);
      upload.on("finish", () => resolve());
      upload.end(bytes);
    });
    return { id: fileId.toHexString(), mimeType, bytes: bytes.length };
  }

  async getImage(fileId: ObjectId): Promise<{ bytes: Buffer; mimeType: string } | null> {
    await this.db();
    if (!this.imageBucket) {
      return null;
    }
    const files = await this.imageBucket.find({ _id: fileId }).limit(1).toArray();
    const file = files[0];
    if (!file) {
      return null;
    }
    const bytes = await streamToBuffer(this.imageBucket.openDownloadStream(fileId));
    const meta = file.metadata as { mimeType?: unknown } | undefined;
    const mimeType =
      typeof meta?.mimeType === "string" ? meta.mimeType : "application/octet-stream";
    return { bytes, mimeType };
  }

  async deleteImage(fileId: ObjectId | null | undefined): Promise<void> {
    if (!fileId) {
      return;
    }
    await this.db();
    if (!this.imageBucket) {
      return;
    }
    try {
      await this.imageBucket.delete(fileId);
    } catch {
      // Already deleted or never stored — deletion is idempotent.
    }
  }

  /**
   * Deletes every gift whose retention window has passed, together with its
   * replies, GridFS audio and final mix. `onPurgedGift` lets callers clean up
   * external assets (e.g. the Cloudinary photo). Safe to run repeatedly.
   */
  async purgeExpired(
    now: Date = new Date(),
    onPurgedGift?: (gift: GiftDoc) => Promise<void>,
  ): Promise<PurgeResult> {
    const gifts = await this.gifts();
    const repliesCollection = await this.replies();
    const expired = await gifts.find({ expiresAt: { $lte: now } }).toArray();
    let replyCount = 0;
    let audioFiles = 0;

    for (const gift of expired) {
      const replies = await repliesCollection.find({ giftId: gift._id }).toArray();
      for (const item of replies) {
        if (item.audio) {
          await this.deleteAudio(item.audio.fileId);
          audioFiles += 1;
        }
      }
      if (replies.length > 0) {
        await repliesCollection.deleteMany({ giftId: gift._id });
        replyCount += replies.length;
      }
      if (gift.audio) {
        await this.deleteAudio(gift.audio.fileId);
        audioFiles += 1;
      }
      if (gift.mix) {
        await this.deleteAudio(gift.mix.fileId);
        audioFiles += 1;
      }
      for (const contribution of gift.contributions ?? []) {
        await this.deleteAudio(contribution.audio.fileId);
        audioFiles += 1;
      }
      if (onPurgedGift) {
        try {
          await onPurgedGift(gift);
        } catch {
          // External cleanup must never block removal of the Mongo data.
        }
      }
      await gifts.deleteOne({ _id: gift._id });
    }

    return { gifts: expired.length, replies: replyCount, audioFiles };
  }

  /**
   * Deletes expired group surprises (collection drafts that were never
   * published) together with their contributions and GridFS audio. Published
   * groups are handled by `purgeExpired` through the resulting gift.
   */
  async purgeExpiredGroups(
    now: Date = new Date(),
    onPurgedContribution?: (contribution: GroupContributionDoc) => Promise<void>,
  ): Promise<number> {
    const groups = await this.groupSurprises();
    const contributions = await this.groupContributions();
    const expired = await groups.find({ expiresAt: { $lte: now } }).toArray();
    for (const group of expired) {
      const items = await contributions.find({ groupId: group._id }).toArray();
      for (const item of items) {
        await this.deleteAudio(item.audio.fileId);
        if (onPurgedContribution) {
          try {
            await onPurgedContribution(item);
          } catch {
            // External cleanup must never block removal of the Mongo data.
          }
        }
      }
      if (items.length > 0) {
        await contributions.deleteMany({ groupId: group._id });
      }
      await groups.deleteOne({ _id: group._id });
    }
    return expired.length;
  }

  async close(): Promise<void> {
    const client = this.client;
    this.client = null;
    this.database = null;
    this.bucket = null;
    this.imageBucket = null;
    this.connecting = null;
    if (client) {
      await client.close();
    }
  }
}
