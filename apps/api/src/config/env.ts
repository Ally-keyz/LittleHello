import { z } from "zod";
import { LIMITS } from "@littlehello/shared";
import { DEV_APP_SECRET } from "../lib/security.js";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_HOST: z.string().trim().min(1, "API_HOST cannot be empty.").default("127.0.0.1"),
    API_PORT: z.coerce
      .number({ error: "API_PORT must be a number." })
      .int("API_PORT must be a whole number.")
      .min(1, "API_PORT must be between 1 and 65535.")
      .max(65535, "API_PORT must be between 1 and 65535.")
      .default(3001),
    WEB_ORIGIN: z
      .url({ error: "WEB_ORIGIN must be a full URL, e.g. http://localhost:5173." })
      .transform((value) => new URL(value).origin)
      .default("http://localhost:5173"),
    APP_PUBLIC_URL: z
      .url({ error: "APP_PUBLIC_URL must be a full URL, e.g. https://littlehello.example." })
      .transform((value) => value.replace(/\/+$/, ""))
      .optional(),
    RATE_LIMIT_MAX: z.coerce
      .number({ error: "RATE_LIMIT_MAX must be a number." })
      .int()
      .min(1, "RATE_LIMIT_MAX must be at least 1.")
      .default(240),
    RATE_LIMIT_WINDOW: z.string().trim().min(1).default("1 minute"),

    MONGODB_URI: z
      .string()
      .min(1, "MONGODB_URI is required.")
      .refine(
        (value) => /^mongodb(\+srv)?:\/\//.test(value),
        "MONGODB_URI must start with mongodb:// or mongodb+srv://.",
      )
      .optional(),
    // Optional comma-separated DNS servers (IP or IP:port) used to resolve
    // `mongodb+srv://` SRV records when the host resolver refuses them.
    MONGODB_DNS_SERVERS: z.string().trim().min(1).optional(),
    MAX_AUDIO_BYTES: z.coerce
      .number({ error: "MAX_AUDIO_BYTES must be a number." })
      .int("MAX_AUDIO_BYTES must be a whole number.")
      .min(1024, "MAX_AUDIO_BYTES must be at least 1024.")
      .default(LIMITS.uploadBytesMax),

    // Server-side final mix (FFmpeg). If the binary is unavailable, publishing
    // still succeeds and the browser falls back to its live mixer.
    FFMPEG_PATH: z.string().trim().min(1).default("ffmpeg"),
    FFPROBE_PATH: z.string().trim().min(1).default("ffprobe"),
    FINAL_MIX_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),

    // Optional gift photo storage. `auto` uses Cloudinary when all three
    // Cloudinary credentials are present, otherwise falls back to MongoDB
    // GridFS; `gridfs` is used for local/test runs; `disabled` turns photos off.
    IMAGE_PROVIDER: z.enum(["auto", "cloudinary", "gridfs", "disabled"]).default("auto"),
    MAX_IMAGE_BYTES: z.coerce
      .number({ error: "MAX_IMAGE_BYTES must be a number." })
      .int("MAX_IMAGE_BYTES must be a whole number.")
      .min(1024, "MAX_IMAGE_BYTES must be at least 1024.")
      .default(LIMITS.giftImageBytesMax),
    CLOUDINARY_CLOUD_NAME: z.string().trim().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().trim().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().trim().min(1).optional(),
    CLOUDINARY_FOLDER: z.string().trim().min(1).default("littlehello/gifts"),

    // Server-side secret used to pepper PIN hashes, encrypt PINs at rest and
    // sign short-lived audio tokens. Required in production.
    APP_SECRET: z
      .string()
      .min(32, "APP_SECRET must be at least 32 characters.")
      .optional(),
    AUDIO_TOKEN_TTL_SECONDS: z.coerce
      .number({ error: "AUDIO_TOKEN_TTL_SECONDS must be a number." })
      .int()
      .min(60, "AUDIO_TOKEN_TTL_SECONDS must be at least 60.")
      .max(86_400, "AUDIO_TOKEN_TTL_SECONDS cannot exceed 24 hours.")
      .default(7200),
    PIN_MAX_ATTEMPTS: z.coerce
      .number({ error: "PIN_MAX_ATTEMPTS must be a number." })
      .int()
      .min(1, "PIN_MAX_ATTEMPTS must be at least 1.")
      .max(20, "PIN_MAX_ATTEMPTS cannot exceed 20.")
      .default(5),
    PIN_LOCK_MINUTES: z.coerce
      .number({ error: "PIN_LOCK_MINUTES must be a number." })
      .int()
      .min(1, "PIN_LOCK_MINUTES must be at least 1.")
      .max(1440, "PIN_LOCK_MINUTES cannot exceed 24 hours.")
      .default(15),

    PURGE_INTERVAL_MINUTES: z.coerce
      .number({ error: "PURGE_INTERVAL_MINUTES must be a number." })
      .int()
      .min(0, "PURGE_INTERVAL_MINUTES cannot be negative.")
      .default(60),

    EMAIL_PROVIDER: z.enum(["console", "resend", "smtp", "disabled"]).default("console"),
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    EMAIL_FROM: z.string().trim().min(1).default("LittleHello <hello@littlehello.test>"),
    SMTP_HOST: z.string().trim().min(1).optional(),
    SMTP_PORT: z.coerce
      .number({ error: "SMTP_PORT must be a number." })
      .int()
      .min(1)
      .max(65535)
      .default(587),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    SMTP_USER: z.string().trim().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    SMTP_FROM: z.string().trim().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production" && !data.APP_SECRET) {
      ctx.addIssue({
        code: "custom",
        path: ["APP_SECRET"],
        message: "APP_SECRET is required in production.",
      });
    }
    if (data.NODE_ENV === "production") {
      if (!data.MONGODB_URI) {
        ctx.addIssue({
          code: "custom",
          path: ["MONGODB_URI"],
          message:
            "MONGODB_URI is required in production (use your MongoDB Atlas connection string).",
        });
      } else if (
        /^mongodb(\+srv)?:\/\/([^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(
          data.MONGODB_URI,
        )
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["MONGODB_URI"],
          message:
            "MONGODB_URI must point to a remote MongoDB (e.g. MongoDB Atlas), not localhost, in production.",
        });
      }
    }
    if (data.EMAIL_PROVIDER === "resend" && !data.RESEND_API_KEY) {
      ctx.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "RESEND_API_KEY is required when EMAIL_PROVIDER=resend.",
      });
    }
    if (data.EMAIL_PROVIDER === "smtp") {
      if (!data.SMTP_HOST) {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_HOST"],
          message: "SMTP_HOST is required when EMAIL_PROVIDER=smtp.",
        });
      }
      if (!data.SMTP_USER) {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_USER"],
          message: "SMTP_USER is required when EMAIL_PROVIDER=smtp.",
        });
      }
      if (!data.SMTP_PASS) {
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_PASS"],
          message: "SMTP_PASS is required when EMAIL_PROVIDER=smtp.",
        });
      }
    }
    if (data.IMAGE_PROVIDER === "cloudinary") {
      if (!data.CLOUDINARY_CLOUD_NAME) {
        ctx.addIssue({
          code: "custom",
          path: ["CLOUDINARY_CLOUD_NAME"],
          message: "CLOUDINARY_CLOUD_NAME is required when IMAGE_PROVIDER=cloudinary.",
        });
      }
      if (!data.CLOUDINARY_API_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["CLOUDINARY_API_KEY"],
          message: "CLOUDINARY_API_KEY is required when IMAGE_PROVIDER=cloudinary.",
        });
      }
      if (!data.CLOUDINARY_API_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["CLOUDINARY_API_SECRET"],
          message: "CLOUDINARY_API_SECRET is required when IMAGE_PROVIDER=cloudinary.",
        });
      }
    }
  });

type ParsedEnv = z.infer<typeof envSchema>;

export type AppEnv = Omit<ParsedEnv, "APP_SECRET" | "APP_PUBLIC_URL" | "MONGODB_URI"> & {
  APP_SECRET: string;
  APP_PUBLIC_URL: string;
  MONGODB_URI: string;
};

const DEFAULT_LOCAL_MONGODB_URI = "mongodb://127.0.0.1:27017/littlehello";

/**
 * Validate environment variables and return a typed config object.
 * Error messages list variable names only — never values.
 */
export function parseEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  // Hosting platforms such as Render inject PORT and route traffic to it.
  // When PORT is present it wins over API_PORT; locally API_PORT (default
  // 3001) is used. An empty PORT is ignored.
  const platformPort = source.PORT?.trim();
  const input =
    platformPort && platformPort.length > 0
      ? { ...source, API_PORT: platformPort }
      : source;
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  const data = result.data;
  return {
    ...data,
    // Local development defaults to a local MongoDB; production requires an
    // explicit remote URI (validated above).
    MONGODB_URI: data.MONGODB_URI ?? DEFAULT_LOCAL_MONGODB_URI,
    APP_SECRET: data.APP_SECRET ?? DEV_APP_SECRET,
    APP_PUBLIC_URL: data.APP_PUBLIC_URL ?? data.WEB_ORIGIN,
  };
}
