import { z } from "zod";

export const API_SERVICE_NAME = "littlehello-api" as const;

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal(API_SERVICE_NAME),
  version: z.string().min(1),
  timestamp: z.iso.datetime(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
