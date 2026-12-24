import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Integration tests exercise real MongoDB, FFmpeg mixing and Socket.IO;
    // give the slowest full publish/open flow headroom under parallel load.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
