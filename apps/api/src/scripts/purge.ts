import { parseEnv } from "../config/env.js";
import { loadRootEnvFiles } from "../config/loadRootEnv.js";
import { MongoStore, parseDnsServerList } from "../db/mongo.js";
import { purgeExpiredGifts } from "../jobs/purgeExpired.js";
import { createImageStore } from "../lib/imageStore.js";

loadRootEnvFiles();

const env = parseEnv();
const store = new MongoStore(env.MONGODB_URI, undefined, {
  dnsServers: parseDnsServerList(env.MONGODB_DNS_SERVERS),
});
const imageStore = createImageStore(env, store, console);
try {
  const result = await purgeExpiredGifts(store, { imageStore, logger: console });
  console.log(
    `Purged ${result.gifts} expired gift(s), ${result.replies} reply(ies) and ${result.audioFiles} audio file(s).`,
  );
} finally {
  await store.close();
}
