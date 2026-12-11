import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createSteam } from "../src/adapters/steam.js";
import { createMissCache, MISS_MEMORY_LIMIT } from "../src/adapters/cache.js";
import { now } from "../src/adapters/clock.js";
import { sha256 } from "../src/adapters/crypto.js";
import { createDb } from "../src/adapters/db.js";
import { createTestD1, createClock, createFakeCache, createFakeSteam } from "./helpers/fakes.js";

const A = "76561198000000001";
const B = "76561198000000002";

test("clock returns the current epoch milliseconds", () => {
  const before = Date.now();
  const t = now();
  assert.ok(t >= before && t <= Date.now());
});

test("sha256 matches node:crypto", async () => {
  const d = await sha256("hällo");
  assert.ok(d instanceof Uint8Array);
  assert.deepEqual(Buffer.from(d), createHash("sha256").update("hällo", "utf8").digest());
});

test("steam adapter passes a timeout signal and rejects non-array answers", async () => {
  let seen;
  const steam = createSteam({
    fetchFn: async (url, init) => {
      seen = init;
      return Response.json({ response: {} });
    },
    apiKey: "k",
  });
  await assert.rejects(steam.getPlayerSummaries([A]));
  assert.ok(seen.signal instanceof AbortSignal);
});

test("steam adapter without key refuses without calling", async () => {
  const fake = createFakeSteam({});
  await assert.rejects(createSteam({ fetchFn: fake.fetchFn, apiKey: "" }).getPlayerSummaries([A]));
  assert.equal(fake.calls.length, 0);
});

test("steam adapter returns the players array", async () => {
  const fake = createFakeSteam({ [A]: { name: "Ann", avatar: "https://a" } });
  const players = await createSteam({ fetchFn: fake.fetchFn, apiKey: "k" }).getPlayerSummaries([A, B]);
  assert.deepEqual(players, [{ steamid: A, personaname: "Ann", avatarfull: "https://a" }]);
});

test("steam adapter errors never carry the key", async () => {
  const fake = createFakeSteam({});
  for (const mode of ["403", "throw", "garbage"]) {
    fake.setMode(mode);
    const err = await createSteam({ fetchFn: fake.fetchFn, apiKey: "SECRETKEY" })
      .getPlayerSummaries([A])
      .then(() => null, (e) => e);
    assert.ok(err, mode);
    assert.ok(!String(err.message).includes("SECRETKEY"), mode);
    assert.ok(!String(err.stack).includes("SECRETKEY"), mode);
    assert.equal(err.cause, undefined, mode);
  }
});

test("miss cache works on memory alone and expires after an hour", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const mc = createMissCache({ memory: new Map(), cache: null, now: clock.now });
  await mc.add([A]);
  assert.deepEqual([...(await mc.lookup([A, B]))], [A]);
  clock.advance(3600 * 1000);
  assert.deepEqual([...(await mc.lookup([A, B]))], []);
});

test("miss cache keeps working when the Cache API throws", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const broken = {
    match: async () => {
      throw new Error("cache down");
    },
    put: async () => {
      throw new Error("cache down");
    },
  };
  const mc = createMissCache({ memory: new Map(), cache: broken, now: clock.now });
  await mc.add([A]);
  assert.deepEqual([...(await mc.lookup([A, B]))], [A]);
});

test("miss cache memory is bounded", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const memory = new Map();
  const mc = createMissCache({ memory, cache: null, now: clock.now });
  const ids = Array.from({ length: MISS_MEMORY_LIMIT + 50 }, (_, i) => "7656119" + String(i).padStart(10, "0"));
  for (let i = 0; i < ids.length; i += 10) await mc.add(ids.slice(i, i + 10));
  assert.ok(memory.size <= MISS_MEMORY_LIMIT);
});

test("miss cache reads the Cache API when memory has no entry", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const cache = createFakeCache(clock);
  await createMissCache({ memory: new Map(), cache, now: clock.now }).add([A]);
  const fresh = createMissCache({ memory: new Map(), cache, now: clock.now });
  assert.deepEqual([...(await fresh.lookup([A, B]))], [A]);
});

test("db adapter: empty lookups and empty upserts do not query", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  assert.equal((await db.getProfiles([])).size, 0);
  await db.upsertProfiles([]);
  await db.applyIngest({ today: "2026-12-11", players: [], staff: null });
  assert.equal(t.stats.batches + t.stats.runs, 0);
});

test("db adapter: ingest writes in one batch", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  await db.applyIngest({
    today: "2026-12-11",
    players: [{ id: A, minutes: 5 }, { id: B, minutes: 7 }],
    staff: [{ id: A, group: "superadmin" }],
  });
  assert.equal(t.stats.batches, 1);
  assert.deepEqual(await db.getStaff(), [{ id: A, grp: "superadmin" }]);
  assert.deepEqual(await db.getPlayer(B), { total_minutes: 7, last_seen: "2026-12-11" });
  assert.equal(await db.getPlayer("76561198000000077"), null);
  assert.deepEqual(await db.getActivity(A, "2026-11-14"), [{ day: "2026-12-11", minutes: 5 }]);
});
