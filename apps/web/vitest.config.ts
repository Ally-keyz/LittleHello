import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const lottieMock = fileURLToPath(new URL("./src/test/mocks/lottieReact.tsx", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // jsdom has no canvas; lottie-web's module init crashes there. The real
      // player is covered end-to-end in Playwright.
      "lottie-react": lottieMock,
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    clearMocks: true,
    restoreMocks: true,
    // Route-level lazy loading + Motion transitions make UI tests slower on
    // loaded CI machines. Keep generous individual timeouts.
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
