// Worker entry: wires Cloudflare bindings to the app. No logic here.
//
// Bindings (wrangler.toml / secrets, never in the repo):
//   DB              D1 database
//   STEAM_API_KEY   secret, Steam Web API key
//   INGEST_TOKEN    secret, shared with the game server's config.json

import { createApp } from "./app.js";
import { createDb } from "./adapters/db.js";
import { createSteam } from "./adapters/steam.js";
import { createMissCache, createProfileCache, createAnswerCache } from "./adapters/cache.js";
import { now } from "./adapters/clock.js";
import { sha256 } from "./adapters/crypto.js";

// Live as long as the isolate: first layer of the miss and profile caches.
const missMemory = new Map();
const profileMemory = new Map();
const answerMemory = new Map();

export default {
  async fetch(request, env) {
    const app = createApp({
      db: createDb(env.DB),
      steam: createSteam({ fetchFn: (url, init) => fetch(url, init), apiKey: env.STEAM_API_KEY }),
      missCache: createMissCache({ memory: missMemory, cache: globalThis.caches?.default ?? null, now }),
      profileCache: createProfileCache({ memory: profileMemory, cache: globalThis.caches?.default ?? null, now }),
      answers: createAnswerCache({ memory: answerMemory, cache: globalThis.caches?.default ?? null, now }),
      now,
      sha256,
      ingestToken: env.INGEST_TOKEN,
    });
    return app(request);
  },
};
