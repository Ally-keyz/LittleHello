import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const validEnv: Record<string, string> = {
  NODE_ENV: "test",
  MONGODB_URI: "mongodb://127.0.0.1:27017/littlehello_test",
};

describe("parseEnv", () => {
  it("applies safe defaults for local development", () => {
    const env = parseEnv(validEnv);

    expect(env.NODE_ENV).toBe("test");
    expect(env.API_HOST).toBe("127.0.0.1");
    expect(env.API_PORT).toBe(3001);
    expect(env.WEB_ORIGIN).toBe("http://localhost:5173");
    expect(env.APP_PUBLIC_URL).toBe("http://localhost:5173");
    expect(env.RATE_LIMIT_MAX).toBe(240);
    expect(env.MONGODB_URI).toBe("mongodb://127.0.0.1:27017/littlehello_test");
    expect(env.MAX_AUDIO_BYTES).toBe(10 * 1024 * 1024);
    expect(env.APP_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(env.AUDIO_TOKEN_TTL_SECONDS).toBe(7200);
    expect(env.PIN_MAX_ATTEMPTS).toBe(5);
    expect(env.PIN_LOCK_MINUTES).toBe(15);
    expect(env.PURGE_INTERVAL_MINUTES).toBe(60);
    expect(env.EMAIL_PROVIDER).toBe("console");
    expect(env.EMAIL_FROM).toBe("LittleHello <hello@littlehello.test>");
    expect(env.SMTP_HOST).toBeUndefined();
    expect(env.SMTP_PORT).toBe(587);
    expect(env.SMTP_SECURE).toBe(false);
    expect(env.SMTP_USER).toBeUndefined();
    expect(env.SMTP_PASS).toBeUndefined();
    expect(env.SMTP_FROM).toBeUndefined();
    expect(env.FFMPEG_PATH).toBe("ffmpeg");
    expect(env.FFPROBE_PATH).toBe("ffprobe");
    expect(env.FINAL_MIX_ENABLED).toBe(true);
    expect(env.IMAGE_PROVIDER).toBe("auto");
    expect(env.MAX_IMAGE_BYTES).toBe(8 * 1024 * 1024);
    expect(env.CLOUDINARY_FOLDER).toBe("littlehello/gifts");
    expect(env.CLOUDINARY_CLOUD_NAME).toBeUndefined();
  });

  it("uses the local MongoDB default when MONGODB_URI is omitted", () => {
    const env = parseEnv({});
    expect(env.MONGODB_URI).toBe("mongodb://127.0.0.1:27017/littlehello");
  });

  it("coerces numbers and normalises URLs", () => {
    const env = parseEnv({
      ...validEnv,
      API_PORT: "8080",
      WEB_ORIGIN: "https://littlehello.example/some/path",
      APP_PUBLIC_URL: "https://littlehello.example/app/",
      RATE_LIMIT_MAX: "30",
      MAX_AUDIO_BYTES: "2048",
      APP_SECRET: "a".repeat(40),
      AUDIO_TOKEN_TTL_SECONDS: "900",
      PIN_MAX_ATTEMPTS: "7",
      PIN_LOCK_MINUTES: "30",
      PURGE_INTERVAL_MINUTES: "0",
      EMAIL_PROVIDER: "resend",
      RESEND_API_KEY: "re_test_key",
    });

    expect(env.API_PORT).toBe(8080);
    expect(env.WEB_ORIGIN).toBe("https://littlehello.example");
    expect(env.APP_PUBLIC_URL).toBe("https://littlehello.example/app");
    expect(env.RATE_LIMIT_MAX).toBe(30);
    expect(env.MAX_AUDIO_BYTES).toBe(2048);
    expect(env.AUDIO_TOKEN_TTL_SECONDS).toBe(900);
    expect(env.PIN_MAX_ATTEMPTS).toBe(7);
    expect(env.PIN_LOCK_MINUTES).toBe(30);
    expect(env.PURGE_INTERVAL_MINUTES).toBe(0);
    expect(env.EMAIL_PROVIDER).toBe("resend");
  });

  it("requires APP_SECRET in production", () => {
    expect(() =>
      parseEnv({ ...validEnv, NODE_ENV: "production" }),
    ).toThrowError("APP_SECRET");
    const env = parseEnv({
      ...validEnv,
      NODE_ENV: "production",
      APP_SECRET: "p".repeat(48),
    });
    expect(env.APP_SECRET).toBe("p".repeat(48));
  });

  it("requires RESEND_API_KEY when the resend email provider is selected", () => {
    expect(() =>
      parseEnv({ ...validEnv, EMAIL_PROVIDER: "resend" }),
    ).toThrowError("RESEND_API_KEY");
    expect(
      parseEnv({ ...validEnv, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_test" }).RESEND_API_KEY,
    ).toBe("re_test");
  });

  it("accepts the smtp email provider with Gmail settings and parses SMTP flags", () => {
    const env = parseEnv({
      ...validEnv,
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: "465",
      SMTP_SECURE: "true",
      SMTP_USER: "sender@gmail.com",
      SMTP_PASS: "app password with spaces",
      SMTP_FROM: "LittleHello <noreply@littlehello.com>",
    });
    expect(env.EMAIL_PROVIDER).toBe("smtp");
    expect(env.SMTP_HOST).toBe("smtp.gmail.com");
    expect(env.SMTP_PORT).toBe(465);
    expect(env.SMTP_SECURE).toBe(true);
    expect(env.SMTP_USER).toBe("sender@gmail.com");
    expect(env.SMTP_PASS).toBe("app password with spaces");
    expect(env.SMTP_FROM).toBe("LittleHello <noreply@littlehello.com>");
  });

  it("requires SMTP_HOST, SMTP_USER and SMTP_PASS when the smtp provider is selected", () => {
    const smtp = {
      ...validEnv,
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "smtp.gmail.com",
      SMTP_USER: "sender@gmail.com",
      SMTP_PASS: "app-password",
    };
    expect(() => parseEnv({ ...smtp, SMTP_HOST: undefined })).toThrowError("SMTP_HOST");
    expect(() => parseEnv({ ...smtp, SMTP_USER: undefined })).toThrowError("SMTP_USER");
    expect(() => parseEnv({ ...smtp, SMTP_PASS: undefined })).toThrowError("SMTP_PASS");
    expect(parseEnv(smtp).EMAIL_PROVIDER).toBe("smtp");
  });

  it("requires all Cloudinary credentials when the cloudinary image provider is selected", () => {
    expect(() =>
      parseEnv({ ...validEnv, IMAGE_PROVIDER: "cloudinary" }),
    ).toThrowError("CLOUDINARY_CLOUD_NAME");
    expect(() =>
      parseEnv({ ...validEnv, IMAGE_PROVIDER: "cloudinary", CLOUDINARY_CLOUD_NAME: "demo" }),
    ).toThrowError("CLOUDINARY_API_KEY");
    const env = parseEnv({
      ...validEnv,
      IMAGE_PROVIDER: "cloudinary",
      CLOUDINARY_CLOUD_NAME: "demo",
      CLOUDINARY_API_KEY: "key",
      CLOUDINARY_API_SECRET: "secret",
      MAX_IMAGE_BYTES: "4096",
    });
    expect(env.IMAGE_PROVIDER).toBe("cloudinary");
    expect(env.CLOUDINARY_API_SECRET).toBe("secret");
    expect(env.MAX_IMAGE_BYTES).toBe(4096);
  });

  it.each([
    ["MONGODB_URI", "https://example.com/db", "MONGODB_URI"],
    ["MONGODB_URI", "postgresql://localhost/db", "MONGODB_URI"],
    ["API_PORT", "70000", "API_PORT"],
    ["MAX_AUDIO_BYTES", "10", "MAX_AUDIO_BYTES"],
    ["APP_SECRET", "too-short", "APP_SECRET"],
    ["AUDIO_TOKEN_TTL_SECONDS", "30", "AUDIO_TOKEN_TTL_SECONDS"],
    ["AUDIO_TOKEN_TTL_SECONDS", "999999", "AUDIO_TOKEN_TTL_SECONDS"],
    ["PIN_MAX_ATTEMPTS", "0", "PIN_MAX_ATTEMPTS"],
    ["PIN_LOCK_MINUTES", "0", "PIN_LOCK_MINUTES"],
    ["PURGE_INTERVAL_MINUTES", "-1", "PURGE_INTERVAL_MINUTES"],
    ["APP_PUBLIC_URL", "not-a-url", "APP_PUBLIC_URL"],
    ["MAX_IMAGE_BYTES", "10", "MAX_IMAGE_BYTES"],
    ["IMAGE_PROVIDER", "s3", "IMAGE_PROVIDER"],
    ["EMAIL_PROVIDER", "mailgun", "EMAIL_PROVIDER"],
    ["SMTP_SECURE", "maybe", "SMTP_SECURE"],
    ["SMTP_PORT", "70000", "SMTP_PORT"],
    ["SMTP_PORT", "not-a-number", "SMTP_PORT"],
  ])("rejects invalid %s and names the variable", (key, value, expectedName) => {
    expect(() => parseEnv({ ...validEnv, [key]: value })).toThrowError(expectedName);
  });
});
