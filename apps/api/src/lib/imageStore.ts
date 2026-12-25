import { createHash } from "node:crypto";
import type { FastifyBaseLogger } from "fastify";
import { ObjectId } from "mongodb";
import type { AppEnv } from "../config/env.js";
import type { MongoStore } from "../db/mongo.js";

export interface StoredImage {
  /** Public image URL stored on the gift (Cloudinary secure_url or API image path). */
  url: string;
  /** Provider-side identifier used for deletion (Cloudinary public_id or GridFS id). */
  publicId: string;
}

export interface ImageUploadInput {
  bytes: Buffer;
  mimeType: string;
  giftId: string;
}

export interface ImageStore {
  readonly name: string;
  uploadImage(input: ImageUploadInput): Promise<StoredImage>;
  deleteImage(publicId: string): Promise<void>;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

interface CloudinaryOptions {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
  fetchImpl?: typeof fetch;
}

/**
 * Signed server-side Cloudinary uploads. The API secret never reaches the
 * browser: the API receives the multipart image, computes the Cloudinary
 * signature (SHA-1 of sorted params + secret) and posts it to Cloudinary.
 */
export class CloudinaryImageStore implements ImageStore {
  readonly name = "cloudinary";
  private readonly fetchImpl: typeof fetch;
  private readonly uploadUrl: string;
  private readonly destroyUrl: string;

  constructor(private readonly options: CloudinaryOptions) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(options.cloudName)}/image/upload`;
    this.destroyUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(options.cloudName)}/image/destroy`;
  }

  private signature(params: Record<string, string>): string {
    const payload = Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key] ?? ""}`)
      .join("&");
    return createHash("sha1").update(`${payload}${this.options.apiSecret}`).digest("hex");
  }

  async uploadImage(input: ImageUploadInput): Promise<StoredImage> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signedParams = { folder: this.options.folder, timestamp };
    const form = new FormData();
    const extension = EXTENSIONS[input.mimeType] ?? "bin";
    form.set("file", new Blob([input.bytes], { type: input.mimeType }), `gift-${input.giftId}.${extension}`);
    form.set("api_key", this.options.apiKey);
    form.set("timestamp", timestamp);
    form.set("folder", this.options.folder);
    form.set("signature", this.signature(signedParams));

    const response = await this.fetchImpl(this.uploadUrl, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { error?: { message?: unknown } };
        if (typeof body.error?.message === "string") {
          detail = `: ${body.error.message}`;
        }
      } catch {
        // non-JSON error body
      }
      throw new Error(`Cloudinary image upload failed (status ${response.status})${detail}.`);
    }
    const data = (await response.json()) as { secure_url?: unknown; public_id?: unknown };
    if (typeof data.secure_url !== "string" || typeof data.public_id !== "string") {
      throw new Error("Cloudinary returned an unexpected upload response.");
    }
    return { url: data.secure_url, publicId: data.public_id };
  }

  async deleteImage(publicId: string): Promise<void> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signedParams = { public_id: publicId, timestamp };
    const form = new FormData();
    form.set("public_id", publicId);
    form.set("api_key", this.options.apiKey);
    form.set("timestamp", timestamp);
    form.set("signature", this.signature(signedParams));

    const response = await this.fetchImpl(this.destroyUrl, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      let detail = "";
      try {
        const body = (await response.json()) as { error?: { message?: unknown } };
        if (typeof body.error?.message === "string") {
          detail = `: ${body.error.message}`;
        }
      } catch {
        // non-JSON error body
      }
      throw new Error(`Cloudinary image delete failed (status ${response.status})${detail}.`);
    }
  }
}

/** Local/test fallback: stores images in MongoDB GridFS and serves them by id. */
export class GridFsImageStore implements ImageStore {
  readonly name = "gridfs";
  constructor(private readonly store: MongoStore) {}

  async uploadImage(input: ImageUploadInput): Promise<StoredImage> {
    const saved = await this.store.putImage(input.bytes, input.mimeType);
    return { url: `/api/v1/images/${saved.id}`, publicId: saved.id };
  }

  async deleteImage(publicId: string): Promise<void> {
    if (!ObjectId.isValid(publicId)) {
      return;
    }
    await this.store.deleteImage(new ObjectId(publicId));
  }
}

const GRIDFS_PUBLIC_ID = /^[0-9a-f]{24}$/;

/**
 * Keeps Cloudinary as the primary image store while surviving its frequent
 * network hiccups: failed uploads are retried, then stored in MongoDB GridFS
 * so publishing a gift never fails just because the Cloudinary API is
 * unreachable. Deletion routes by id shape (GridFS ObjectId vs Cloudinary
 * public id).
 */
export class ResilientImageStore implements ImageStore {
  readonly name: string;

  constructor(
    private readonly primary: ImageStore,
    private readonly fallback: ImageStore,
    private readonly logger: Pick<FastifyBaseLogger, "warn">,
    private readonly attempts = 2,
    private readonly retryDelayMs = 350,
  ) {
    this.name = `${primary.name}+${fallback.name}-fallback`;
  }

  async uploadImage(input: ImageUploadInput): Promise<StoredImage> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.attempts; attempt += 1) {
      try {
        return await this.primary.uploadImage(input);
      } catch (error) {
        lastError = error;
        if (attempt < this.attempts) {
          await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * attempt));
        }
      }
    }
    this.logger.warn(
      {
        err: lastError,
        reason: lastError instanceof Error ? lastError.message : String(lastError),
        giftId: input.giftId,
      },
      "Primary image storage unavailable; storing this photo in MongoDB GridFS instead",
    );
    return this.fallback.uploadImage(input);
  }

  async deleteImage(publicId: string): Promise<void> {
    if (GRIDFS_PUBLIC_ID.test(publicId)) {
      await this.fallback.deleteImage(publicId);
      return;
    }
    await this.primary.deleteImage(publicId);
  }
}

export class DisabledImageStore implements ImageStore {
  readonly name = "disabled";
  async uploadImage(_input: ImageUploadInput): Promise<StoredImage> {
    throw new Error("Image uploads are not configured.");
  }
  async deleteImage(_publicId: string): Promise<void> {
    // nothing stored
  }
}

export function createImageStore(
  env: AppEnv,
  store: MongoStore,
  logger: Pick<FastifyBaseLogger, "warn" | "info">,
): ImageStore {
  const hasCloudinary = Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
  );
  if (env.IMAGE_PROVIDER === "disabled") {
    return new DisabledImageStore();
  }
  if (env.IMAGE_PROVIDER === "gridfs") {
    return new GridFsImageStore(store);
  }
  if (hasCloudinary) {
    return new ResilientImageStore(
      new CloudinaryImageStore({
        cloudName: env.CLOUDINARY_CLOUD_NAME!,
        apiKey: env.CLOUDINARY_API_KEY!,
        apiSecret: env.CLOUDINARY_API_SECRET!,
        folder: env.CLOUDINARY_FOLDER,
      }),
      new GridFsImageStore(store),
      logger,
    );
  }
  if (env.IMAGE_PROVIDER === "cloudinary") {
    throw new Error("Cloudinary image storage is selected but credentials are missing.");
  }
  logger.warn(
    "Cloudinary credentials are not set; storing optional gift images in MongoDB GridFS.",
  );
  return new GridFsImageStore(store);
}
