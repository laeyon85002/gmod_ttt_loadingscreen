import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createSteam } from "../src/adapters/steam.js";
import {
  createMissCache,
  createProfileCache,
  createAnswerCache,
  MISS_MEMORY_LIMIT,
  PROFILE_MEMORY_LIMIT,
} from "../src/adapters/cache.js";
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

test("profile cache: memory, Cache API for a new isolate, expiry after an hour", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const cache = createFakeCache(clock);
  const row = { id: A, name: "Ann", avatar: null, fetched_at: clock.now() };
  await createProfileCache({ memory: new Map(), cache, now: clock.now }).add([row]);
  const fresh = createProfileCache({ memory: new Map(), cache, now: clock.now });
  assert.deepEqual([...(await fresh.lookup([A, B]))], [[A, row]]);
  clock.advance(3600 * 1000);
  assert.equal((await fresh.lookup([A])).size, 0);
});

test("profile cache: works on memory alone and when the Cache API throws or holds junk", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const row = { id: A, name: "Ann", avatar: "https://a", fetched_at: clock.now() };
  const alone = createProfileCache({ memory: new Map(), cache: null, now: clock.now });
  await alone.add([]);
  await alone.add([row]);
  assert.equal((await alone.lookup([A])).get(A).name, "Ann");
  const broken = {
    match: async () => {
      throw new Error("cache down");
    },
    put: async () => {
      throw new Error("cache down");
    },
  };
  const b = createProfileCache({ memory: new Map(), cache: broken, now: clock.now });
  await b.add([row]);
  assert.equal((await b.lookup([A, B])).size, 1);
  const junk = { match: async (k) => new Response(k.endsWith(A) ? '{"id":"x"}' : "{no json"), put: async () => {} };
  assert.equal((await createProfileCache({ memory: new Map(), cache: junk, now: clock.now }).lookup([A, B])).size, 0);
  // An already expired row is kept out of the Cache API.
  const old = { ...row, id: B, fetched_at: clock.now() - 3600 * 1000 };
  const c = createFakeCache(clock);
  await createProfileCache({ memory: new Map(), cache: c, now: clock.now }).add([old]);
  assert.equal(c.ops.put, 0);
});

test("profile cache memory is bounded", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const memory = new Map();
  const pc = createProfileCache({ memory, cache: null, now: clock.now });
  const rows = Array.from({ length: PROFILE_MEMORY_LIMIT + 50 }, (_, i) => ({
    id: "7656119" + String(i).padStart(10, "0"),
    name: "n",
    avatar: null,
    fetched_at: clock.now(),
  }));
  for (let i = 0; i < rows.length; i += 10) await pc.add(rows.slice(i, i + 10));
  assert.ok(memory.size <= PROFILE_MEMORY_LIMIT);
});

test("db adapter: profiles are stored only for players and staff", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  await db.applyIngest({ today: "2026-12-11", players: [{ id: A, minutes: 5 }], staff: null });
  await db.upsertProfiles([
    { id: A, name: "Ann", avatar: null, fetched_at: 1 },
    { id: B, name: "Ben", avatar: null, fetched_at: 1 },
  ]);
  assert.deepEqual([...(await db.getProfiles([A, B])).keys()], [A]);
  await db.upsertProfiles([{ id: A, name: "Ann 2", avatar: "https://a", fetched_at: 2 }]);
  assert.deepEqual((await db.getProfiles([A])).get(A), { id: A, name: "Ann 2", avatar: "https://a", fetched_at: 2 });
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
  const b = await db.getPlayer(B);
  assert.deepEqual([b.total_minutes, b.last_seen, b.first_deaths, b.distance_m], [7, "2026-12-11", 0, 0]);
  assert.equal(await db.getPlayer("76561198000000077"), null);
  assert.deepEqual(await db.getActivity(A, "2026-11-14"), [{ day: "2026-12-11", minutes: 5 }]);
});

// ---- spec 002 ----

test("db adapter: upsertProfiles also stores ids that are online", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  await db.applyIngest({ today: "2026-12-11", players: [], staff: null, online: { add: [B], remove: [], at: 1 } });
  await db.upsertProfiles([{ id: B, name: "Ben", avatar: null, fetched_at: 1 }]);
  assert.deepEqual([...(await db.getProfiles([B])).keys()], [B]);
  assert.ok(t.stats.sql.some((s) => s.includes("FROM online WHERE id")), "condition on the online table");
});

test("db adapter: getWeaponNames reads up to 128 classes with one bound value", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  const weapons = Array.from({ length: 128 }, (_, i) => ({ class: "w" + i, name: "W" + i }));
  await db.applyIngest({ today: "2026-12-11", month: "2026-12", players: [], staff: null, weapons });
  t.stats.reset();
  const names = await db.getWeaponNames(weapons.map((w) => w.class).concat(["unknown"]));
  assert.equal(names.size, 128);
  assert.equal(names.get("w127"), "W127");
  assert.equal(t.stats.reads, 1);
  assert.equal((await db.getWeaponNames([])).size, 0);
  assert.equal(t.stats.reads, 1, "no query for an empty list");
});

test("db adapter: online list, online_at, map names", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  assert.deepEqual(await db.getOnlineIds(), []);
  assert.equal(await db.getOnlineAt(), null);
  await db.applyIngest({
    today: "2026-12-11",
    players: [],
    staff: [{ id: B, group: "admin" }],
    online: { add: [A, B], remove: [], at: 1234 },
    maps: { upsert: [{ name: "ttt_a", displayName: "A" }], remove: [] },
  });
  assert.deepEqual((await db.getOnlineIds()).sort(), [A, B]);
  assert.equal(await db.getOnlineAt(), 1234);
  assert.deepEqual(await db.getOnline(), [
    { id: A, staff: false },
    { id: B, staff: true },
  ]);
  assert.deepEqual([...(await db.getMaps())], [["ttt_a", "A"]]);
  assert.equal(await db.getMap("ttt_a"), "A");
  assert.equal(await db.getMap("ttt_b"), null);
  t.db.exec("UPDATE meta SET value = 'junk' WHERE key = 'online_at'");
  assert.equal(await db.getOnlineAt(), null);
});

test("db adapter: an empty plan writes nothing", async () => {
  const t = createTestD1();
  const db = createDb(t.d1);
  await db.applyIngest({
    today: "2026-12-11",
    month: "2026-12",
    players: [],
    staff: null,
    weaponHits: [],
    mapMinutes: [],
    weapons: [],
    online: null,
    maps: { upsert: [], remove: [] },
  });
  assert.equal(t.stats.batches, 0);
});

test("answer cache: memory first, Cache API for a new isolate, expiry by max-age", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const cache = createFakeCache(clock);
  const a = createAnswerCache({ memory: new Map(), cache, now: clock.now });
  assert.equal(await a.get("facts"), null);
  await a.put("facts", '{"x":1}', 600);
  assert.equal(await a.get("facts"), '{"x":1}');
  const fresh = createAnswerCache({ memory: new Map(), cache, now: clock.now });
  assert.equal(await fresh.get("facts"), '{"x":1}');
  assert.equal(await fresh.get("online"), null);
  clock.advance(600 * 1000);
  assert.equal(await a.get("facts"), null);
  assert.equal(await fresh.get("facts"), null);
});

test("answer cache: works on memory alone and when the Cache API throws", async () => {
  const clock = createClock("2026-12-11T00:00:00Z");
  const alone = createAnswerCache({ memory: new Map(), cache: null, now: clock.now });
  await alone.put("online", "[]", 15);
  assert.equal(await alone.get("online"), "[]");
  clock.advance(15 * 1000);
  assert.equal(await alone.get("online"), null);
  const broken = {
    async match() {
      throw new Error("down");
    },
    async put() {
      throw new Error("down");
    },
  };
  const b = createAnswerCache({ memory: new Map(), cache: broken, now: clock.now });
  await b.put("online", "[1]", 15);
  assert.equal(await b.get("online"), "[1]");
  const c = createAnswerCache({ memory: new Map(), cache: broken, now: clock.now });
  assert.equal(await c.get("online"), null);
});
