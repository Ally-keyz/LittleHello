import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 5173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const API_PORT = 3001;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const E2E_MONGODB_URI =
  process.env.E2E_MONGODB_URI ?? "mongodb://127.0.0.1:27017/littlehello_e2e";

// Use FFmpeg from PATH by default; on Windows also pick up the standard local
// install when the current shell's PATH has not picked it up yet.
const localFfmpegBin = join(process.env.LOCALAPPDATA ?? "", "Programs", "ffmpeg", "bin");
const ffmpegPath =
  process.env.FFMPEG_PATH ??
  (existsSync(join(localFfmpegBin, "ffmpeg.exe"))
    ? join(localFfmpegBin, "ffmpeg.exe")
    : undefined);
const ffprobePath =
  process.env.FFPROBE_PATH ??
  (existsSync(join(localFfmpegBin, "ffprobe.exe"))
    ? join(localFfmpegBin, "ffprobe.exe")
    : undefined);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
    viewport: { width: 390, height: 844 },
    locale: "en-GB",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    permissions: ["microphone"],
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "--autoplay-policy=no-user-gesture-required",
      ],
    },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Use the locally installed Google Chrome by default so the suite can
        // run without downloading Playwright's browser bundle. In CI with
        // Playwright browsers installed, set PLAYWRIGHT_CHANNEL=chromium.
        channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        permissions: ["microphone", "clipboard-read", "clipboard-write"],
      },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @littlehello/api exec tsx src/server.ts",
      url: `${API_URL}/api/v1/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        NODE_ENV: "test",
        API_HOST: "127.0.0.1",
        API_PORT: String(API_PORT),
        WEB_ORIGIN: BASE_URL,
        MONGODB_URI: E2E_MONGODB_URI,
        RATE_LIMIT_MAX: "10000",
        APP_SECRET: "littlehello-e2e-secret-that-is-32-chars-long",
        APP_PUBLIC_URL: BASE_URL,
        EMAIL_PROVIDER: "console",
        PURGE_INTERVAL_MINUTES: "0",
        IMAGE_PROVIDER: "gridfs",
        ...(ffmpegPath ? { FFMPEG_PATH: ffmpegPath } : {}),
        ...(ffprobePath ? { FFPROBE_PATH: ffprobePath } : {}),
      },
    },
    {
      command: `pnpm exec vite --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        VITE_API_BASE_URL: API_URL,
      },
    },
  ],
});
