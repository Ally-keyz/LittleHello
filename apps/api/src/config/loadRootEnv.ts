import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const configDir = dirname(fileURLToPath(import.meta.url));

/**
 * Load `.env` files for CLI/server entry points. Real environment variables
 * always win; missing files are ignored. Works from both `src/` (tsx) and
 * `dist/` (compiled).
 */
export function loadRootEnvFiles(): void {
  loadDotenv({ path: resolve(configDir, "../../../../.env"), quiet: true });
  loadDotenv({ path: resolve(configDir, "../../.env"), quiet: true });
}
