// The app wired to fakes: D1 on node:sqlite, fake Cache API, fake Steam, settable clock.
import { createHash } from "node:crypto";
import { createApp } from "../../src/app.js";
import { createDb } from "../../src/adapters/db.js";
import { createSteam } from "../../src/adapters/steam.js";
import { createMissCache, createProfileCache, createAnswerCache } from "../../src/adapters/cache.js";
import { createTestD1, createClock, createFakeCache, createFakeSteam } from "./fakes.js";

export const TOKEN = "test-ingest-token-0123456789abcdef";
export const STEAM_KEY = "STEAMKEY0123456789ABCDEF01234567";
export const A = "76561198000000001";
export const B = "76561198000000002";
export const C = "76561198000000003";
export const U = "76561198000000099"; // unknown to Steam
export const HOUR = 3600 * 1000;

const sha256 = async (t) => new Uint8Array(createHash("sha256").update(t, "utf8").digest());

export function setup({ known, steamKey = STEAM_KEY, ingestToken = TOKEN, start = "2026-12-11T18:00:00Z" } = {}) {
  const clock = createClock(start);
  const t = createTestD1();
  const steam = createFakeSteam(
    known ?? {
      [A]: { name: "Ann", avatar: "https://avatars.example/a_full.jpg" },
      [B]: { name: "Ben", avatar: "https://avatars.example/b_full.jpg" },
      [C]: { name: "Cid", avatar: "http://insecure.example/c_full.jpg" },
    },
  );
  const cache = createFakeCache(clock);
  let memory = new Map();
  let profileMemory = new Map();
  let answerMemory = new Map();
  const build = () =>
    createApp({
      db: createDb(t.d1),
      steam: createSteam({ fetchFn: steam.fetchFn, apiKey: steamKey }),
      missCache: createMissCache({ memory, cache, now: clock.now }),
      profileCache: createProfileCache({ memory: profileMemory, cache, now: clock.now }),
      answers: createAnswerCache({ memory: answerMemory, cache, now: clock.now }),
      now: clock.now,
      sha256,
      ingestToken,
    });
  const ctx = { clock, t, steam, cache, app: build() };
  // Simulates a fresh isolate: the in-memory caches are gone, the Cache API stays.
  ctx.restartIsolate = () => {
    memory = new Map();
    profileMemory = new Map();
    answerMemory = new Map();
    ctx.app = build();
  };
  ctx.get = (path) => ctx.app(new Request("https://worker.test" + path));
  ctx.ingest = (body, { token = TOKEN, raw, headers = {} } = {}) =>
    ctx.app(
      new Request("https://worker.test/v1/ingest", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}), ...headers },
        body: raw ?? JSON.stringify(body),
      }),
    );
  return ctx;
}

export async function json(res) {
  return JSON.parse(await res.text());
}
