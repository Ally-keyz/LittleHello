import { z } from "zod";
import type { FastifyInstance } from "fastify";
import {
  API_SERVICE_NAME,
  healthResponseSchema,
  type HealthResponse,
} from "@littlehello/shared";
import type { MongoStore } from "../db/mongo.js";

const API_VERSION = "0.1.0";

const readyResponseSchema = z.object({
  status: z.enum(["ready", "unavailable"]),
  service: z.literal(API_SERVICE_NAME),
  mongo: z.enum(["up", "down"]),
  timestamp: z.string(),
});

export function registerHealthRoute(app: FastifyInstance, store: MongoStore): void {
  app.get("/api/v1/health", async (): Promise<HealthResponse> => {
    return healthResponseSchema.parse({
      status: "ok",
      service: API_SERVICE_NAME,
      version: API_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness probe: confirms the database is actually reachable. Kept
  // separate from /health so liveness checks never depend on MongoDB.
  app.get("/api/v1/ready", async (_request, reply) => {
    try {
      await store.ping();
      return reply.send(
        readyResponseSchema.parse({
          status: "ready",
          service: API_SERVICE_NAME,
          mongo: "up",
          timestamp: new Date().toISOString(),
        }),
      );
    } catch (error) {
      app.log.error({ err: error }, "Readiness check failed: MongoDB unreachable");
      return reply.code(503).send(
        readyResponseSchema.parse({
          status: "unavailable",
          service: API_SERVICE_NAME,
          mongo: "down",
          timestamp: new Date().toISOString(),
        }),
      );
    }
  });
}
