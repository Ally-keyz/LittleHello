import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const configDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(configDir, "../../../..");
const apiDir = resolve(configDir, "../..");

/**
 * Load `.env` files for CLI/server entry points. Real environment variables
 * always win; missing files are ignored. Works from both `src/` (tsx) and
 * `dist/` (compiled).
 *
 * Order (first match wins): `.env.<NODE_ENV>` in the repo root, then `.env`
 * in the repo root, then the same pair under `apps/api`. In production,
 * `.env.production` (or platform environment variables) supplies the MongoDB
 * Atlas URI; local development keeps using `.env`.
 */
export function loadRootEnvFiles(envName: string = process.env.NODE_ENV ?? "development"): void {
  const safeName = envName.replace(/[^A-Za-z0-9_-]/g, "");
  const files = [
    resolve(rootDir, `.env.${safeName}`),
    resolve(rootDir, ".env"),
    resolve(apiDir, `.env.${safeName}`),
    resolve(apiDir, ".env"),
  ];
  for (const path of files) {
    loadDotenv({ path, quiet: true });
  }
}
