import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { LIMITS } from "@littlehello/shared";
import type { AppEnv } from "./config/env.js";
import { MongoStore, parseDnsServerList } from "./db/mongo.js";
import { createEmailProvider, type EmailProvider } from "./lib/email.js";
import { createImageStore, type ImageStore } from "./lib/imageStore.js";
import { FinalMixService } from "./lib/mixService.js";
import { createMongoRateLimitStore } from "./lib/rateLimitStore.js";
import { scheduleExpiredPurge } from "./jobs/purgeExpired.js";
import { registerGiftRoutes } from "./routes/gifts.js";
import { registerGroupRoutes } from "./routes/groups.js";
import { registerHealthRoute } from "./routes/health.js";
import { GiftRealtime, type OriginValidator } from "./realtime.js";

export interface BuildAppOptions {
  env: AppEnv;
  /** Pass `false` in tests to keep output quiet. */
  logger?: FastifyServerOptions["logger"];
  /** Override the email provider (tests use a capturing provider). */
  emailProvider?: EmailProvider;
  /** Override the image store (tests use a capturing/fake store). */
  imageStore?: ImageStore;
}

function defaultLoggerOptions(env: AppEnv): FastifyServerOptions["logger"] {
  if (env.NODE_ENV === "test") {
    return false;
  }
  if (env.NODE_ENV === "development") {
    return {
      level: "debug",
      transport: {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "SYS:HH:MM:ss", ignore: "pid,hostname" },
      },
    };
  }
  return { level: "info" };
}

function isLocalDevelopmentOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

/**
 * Build the Fastify application without listening. Keeping this separate
 * from `server.ts` makes routes testable with `app.inject()`.
 */
export async function buildApp({
  env,
  logger,
  emailProvider,
  imageStore: imageStoreOverride,
}: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: logger ?? defaultLoggerOptions(env),
    trustProxy: env.NODE_ENV === "production",
    bodyLimit: 64 * 1024,
    requestIdHeader: "x-request-id",
  });

  const store = new MongoStore(env.MONGODB_URI, undefined, {
    dnsServers: parseDnsServerList(env.MONGODB_DNS_SERVERS),
  });
  const email = emailProvider ?? createEmailProvider(env, app.log);
  const imageStore = imageStoreOverride ?? createImageStore(env, store, app.log);
  const isAllowedOrigin: OriginValidator = (origin) =>
    origin === undefined ||
    origin === env.WEB_ORIGIN ||
    (env.NODE_ENV !== "production" && isLocalDevelopmentOrigin(origin));

  await app.register(helmet, { crossOriginResourcePolicy: { policy: "cross-origin" } });
  await app.register(cors, {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
  });
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_WINDOW,
    store: createMongoRateLimitStore(store),
  });
  await app.register(multipart, {
    limits: {
      fileSize: Math.max(env.MAX_AUDIO_BYTES, env.MAX_IMAGE_BYTES),
      files: 1 + LIMITS.giftImagesMax,
      fields: 20,
    },
  });

  // Echo the request id so logs and clients can correlate a request.
  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("x-request-id", String(request.id));
    return payload;
  });

  const realtime = new GiftRealtime(store);
  realtime.attach(app, isAllowedOrigin);
  const finalMix = env.FINAL_MIX_ENABLED
    ? new FinalMixService({
        ffmpegPath: env.FFMPEG_PATH,
        ffprobePath: env.FFPROBE_PATH,
        logger: app.log,
      })
    : null;

  registerHealthRoute(app, store);
  registerGiftRoutes(app, {
    store,
    realtime,
    finalMix,
    imageStore,
    maxAudioBytes: env.MAX_AUDIO_BYTES,
    maxImageBytes: env.MAX_IMAGE_BYTES,
    appSecret: env.APP_SECRET,
    email,
    publicUrl: env.APP_PUBLIC_URL,
    audioTokenTtlSeconds: env.AUDIO_TOKEN_TTL_SECONDS,
    pinMaxAttempts: env.PIN_MAX_ATTEMPTS,
    pinLockMs: env.PIN_LOCK_MINUTES * 60_000,
  });
  registerGroupRoutes(app, {
    store,
    realtime,
    imageStore,
    maxAudioBytes: env.MAX_AUDIO_BYTES,
    maxImageBytes: env.MAX_IMAGE_BYTES,
    appSecret: env.APP_SECRET,
    publicUrl: env.APP_PUBLIC_URL,
  });

  const stopPurge = scheduleExpiredPurge(store, env.PURGE_INTERVAL_MINUTES, app.log, imageStore);

  app.addHook("onClose", async () => {
    stopPurge();
    realtime.close();
    await store.close();
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const statusCode = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (statusCode === 413 || error.code === "FST_REQ_FILE_TOO_LARGE") {
      return reply.code(413).send({
        error: "file_too_large",
        message: "That file is too large.",
      });
    }
    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: error.code ?? "request_error",
        message: error.message,
      });
    }
    request.log.error({ err: error, requestId: request.id }, "Unhandled request error");
    return reply.code(500).send({ error: "server_error", message: "Something went wrong." });
  });

  return app;
}
