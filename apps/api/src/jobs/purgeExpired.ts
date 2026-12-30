import type { FastifyBaseLogger } from "fastify";
import type { MongoStore, PurgeResult } from "../db/mongo.js";
import type { ImageStore } from "../lib/imageStore.js";

export interface PurgeOptions {
  /** Cleans up external images (Cloudinary) for purged gifts. */
  imageStore?: ImageStore;
  logger?: Pick<FastifyBaseLogger, "warn" | "info">;
  now?: Date;
}

/**
 * Deletes expired gifts, their replies, GridFS audio and any stored gift
 * image. Image cleanup failures are logged but never block the Mongo purge.
 */
export async function purgeExpiredGifts(
  store: MongoStore,
  options: PurgeOptions = {},
): Promise<PurgeResult> {
  const { imageStore, logger, now } = options;
  return store.purgeExpired(now ?? new Date(), async (gift) => {
    if (!imageStore) {
      return;
    }
    const publicIds = new Set<string>();
    for (const image of gift.images ?? []) {
      publicIds.add(image.publicId);
    }
    for (const contribution of gift.contributions ?? []) {
      if (contribution.image) {
        publicIds.add(contribution.image.publicId);
      }
    }
    for (const publicId of publicIds) {
      try {
        await imageStore.deleteImage(publicId);
      } catch (error) {
        logger?.warn(
          { err: error, giftId: gift._id, publicId },
          "Failed to delete expired gift image",
        );
      }
    }
  }).then(async (result) => {
    const purgedGroups = await store.purgeExpiredGroups(now ?? new Date(), async (contribution) => {
      if (!imageStore || !contribution.image) {
        return;
      }
      try {
        await imageStore.deleteImage(contribution.image.publicId);
      } catch (error) {
        logger?.warn(
          { err: error, groupId: contribution.groupId, publicId: contribution.image.publicId },
          "Failed to delete expired group contribution image",
        );
      }
    });
    if (purgedGroups > 0) {
      logger?.info({ groups: purgedGroups }, "Purged expired group surprises");
    }
    return result;
  });
}

/**
 * Runs the purge immediately and then on an interval. Returns a stop
 * function; the timer is unref'd so it never keeps the process alive.
 */
export function scheduleExpiredPurge(
  store: MongoStore,
  intervalMinutes: number,
  logger: Pick<FastifyBaseLogger, "info" | "error" | "warn">,
  imageStore?: ImageStore,
): () => void {
  if (intervalMinutes <= 0) {
    return () => undefined;
  }
  const run = (): void => {
    purgeExpiredGifts(store, { imageStore, logger })
      .then((result) => {
        if (result.gifts > 0 || result.replies > 0 || result.audioFiles > 0) {
          logger.info(result, "Purged expired gifts");
        }
      })
      .catch((error: unknown) => {
        logger.error({ err: error }, "Expired-gift purge failed");
      });
  };
  run();
  const timer = setInterval(run, intervalMinutes * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
