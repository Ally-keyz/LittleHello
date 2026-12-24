import type { RouteOptions } from "fastify";
import type { FastifyRateLimitStore } from "@fastify/rate-limit";
import type { MongoStore } from "../db/mongo.js";

type RateLimitCallback = (
  error: Error | null,
  result?: { current: number; ttl: number },
) => void;

/**
 * Shared, MongoDB-backed rate-limit store so limits survive restarts and work
 * across multiple API instances. Documents expire through a TTL index on
 * `expiresAt` (created by MongoStore). The counter update is a single atomic
 * aggregation-pipeline upsert: if the window has elapsed it restarts at 1,
 * otherwise it increments and keeps the original expiry.
 */
class MongoRateLimitStore implements FastifyRateLimitStore {
  constructor(private readonly store: MongoStore) {}

  incr(key: string, callback: RateLimitCallback, timeWindow: number): void {
    void this.increment(key, timeWindow)
      .then((result) => callback(null, result))
      .catch((error: unknown) =>
        callback(error instanceof Error ? error : new Error("Rate limit store failed.")),
      );
  }

  private async increment(
    key: string,
    timeWindow: number,
  ): Promise<{ current: number; ttl: number }> {
    const collection = await this.store.rateLimits();
    const now = new Date();
    const windowEnd = new Date(now.getTime() + timeWindow);
    const updated = await collection.findOneAndUpdate(
      { _id: key },
      [
        {
          $set: {
            current: {
              $cond: [
                { $gt: ["$expiresAt", now] },
                { $add: [{ $ifNull: ["$current", 0] }, 1] },
                1,
              ],
            },
            expiresAt: {
              $cond: [{ $gt: ["$expiresAt", now] }, "$expiresAt", windowEnd],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    );
    const current = updated?.current ?? 1;
    const expiresAt = updated?.expiresAt ?? windowEnd;
    return { current, ttl: Math.max(0, expiresAt.getTime() - now.getTime()) };
  }

  child(_routeOptions: RouteOptions & { path: string; prefix: string }): FastifyRateLimitStore {
    return this;
  }
}

export function createMongoRateLimitStore(store: MongoStore) {
  return class BoundMongoRateLimitStore extends MongoRateLimitStore {
    constructor() {
      super(store);
    }
  };
}
