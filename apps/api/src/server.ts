import { buildApp } from "./app.js";
import { parseEnv } from "./config/env.js";
import { loadRootEnvFiles } from "./config/loadRootEnv.js";

loadRootEnvFiles();

const env = parseEnv();
const app = await buildApp({ env });

const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  app.log.info({ signal }, "Shutting down LittleHello API");
  try {
    await app.close();
    process.exit(0);
  } catch (error) {
    app.log.error(error, "Error while shutting down");
    process.exit(1);
  }
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({ host: env.API_HOST, port: env.API_PORT });
} catch (error) {
  app.log.error(error, "Failed to start LittleHello API");
  process.exit(1);
}
