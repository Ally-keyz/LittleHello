import type { FastifyBaseLogger } from "fastify";
import type { MongoStore, PurgeResult } from "../db/mongo.js";

/** Deletes expired gifts, their replies and GridFS audio. */
export async function purgeExpiredGifts(
  store: MongoStore,
  now: Date = new Date(),
): Promise<PurgeResult> {
  return store.purgeExpired(now);
}

/**
 * Runs the purge immediately and then on an interval. Returns a stop
 * function; the timer is unref'd so it never keeps the process alive.
 */
export function scheduleExpiredPurge(
  store: MongoStore,
  intervalMinutes: number,
  logger: Pick<FastifyBaseLogger, "info" | "error">,
): () => void {
  if (intervalMinutes <= 0) {
    return () => undefined;
  }
  const run = (): void => {
    purgeExpiredGifts(store)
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
