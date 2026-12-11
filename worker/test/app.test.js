import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createApp } from "../src/app.js";
import { createDb } from "../src/adapters/db.js";
import { createSteam } from "../src/adapters/steam.js";
import { createMissCache, createProfileCache } from "../src/adapters/cache.js";
import { createTestD1, createClock, createFakeCache, createFakeSteam } from "./helpers/fakes.js";

const TOKEN = "test-ingest-token-0123456789abcdef";
const STEAM_KEY = "STEAMKEY0123456789ABCDEF01234567";
const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";
const U = "76561198000000099"; // unknown to Steam
const HOUR = 3600 * 1000;

const sha256 = async (t) => new Uint8Array(createHash("sha256").update(t, "utf8").digest());

function setup({ known, steamKey = STEAM_KEY, ingestToken = TOKEN, start = "2026-12-11T18:00:00Z" } = {}) {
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
  const build = () =>
    createApp({
      db: createDb(t.d1),
      steam: createSteam({ fetchFn: steam.fetchFn, apiKey: steamKey }),
      missCache: createMissCache({ memory, cache, now: clock.now }),
      profileCache: createProfileCache({ memory: profileMemory, cache, now: clock.now }),
      now: clock.now,
      sha256,
      ingestToken,
    });
  const ctx = { clock, t, steam, cache, app: build() };
  // Simulates a fresh isolate: the in-memory caches are gone, the Cache API stays.
  ctx.restartIsolate = () => {
    memory = new Map();
    profileMemory = new Map();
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

async function json(res) {
  return JSON.parse(await res.text());
}

// ---- Ingest: authentication (A10) ----

test("ingest with the right token books minutes and answers 204 without body", async () => {
  const s = setup();
  const res = await s.ingest({ players: [{ id: A, minutes: 5 }] });
  assert.equal(res.status, 204);
  assert.equal(await res.text(), "");
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.totalMinutes, 5);
  assert.equal(act.lastSeen, "2026-12-11");
  assert.equal(act.days[27], 5);
});

test("ingest without, with wrong or with non-bearer token answers 401 and writes nothing", async () => {
  const s = setup();
  const before = s.t.dump();
  const body = JSON.stringify({ players: [{ id: A, minutes: 5 }], staff: [] });
  const cases = [
    { token: null },
    { token: "wrong-token" },
    { token: TOKEN + "x" },
    { token: null, headers: { authorization: "Basic " + TOKEN } },
    { token: null, headers: { authorization: TOKEN } },
  ];
  for (const c of cases) {
    const res = await s.ingest(null, { raw: body, ...c });
    assert.equal(res.status, 401, JSON.stringify(c));
    const text = await res.text();
    assert.ok(!text.includes(TOKEN), "token never echoed");
  }
  assert.equal(s.t.dump(), before);
  assert.equal(s.t.stats.batches + s.t.stats.runs, 0);
});

test("ingest is closed when the server has no token configured", async () => {
  for (const ingestToken of [undefined, ""]) {
    const s = setup({ ingestToken });
    assert.equal((await s.ingest({ players: [{ id: A, minutes: 5 }] }, { token: "anything" })).status, 401);
    const res = await s.app(
      new Request("https://worker.test/v1/ingest", {
        method: "POST",
        headers: { authorization: "Bearer " },
        body: "{}",
      }),
    );
    assert.equal(res.status, 401);
    assert.equal(s.t.stats.batches, 0);
  }
});

test("authentication is checked before the body: bad body with bad token is 401", async () => {
  const s = setup();
  assert.equal((await s.ingest(null, { raw: "not json", token: "wrong" })).status, 401);
});

// ---- Ingest: validation before writing ----

test("invalid ingest bodies answer 400 and write nothing", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }], staff: [{ id: A, group: "admin" }] });
  const before = s.t.dump();
  const batches = s.t.stats.batches;
  const bodies = [
    "not json",
    "[]",
    JSON.stringify({ players: [{ id: A, minutes: 5 }, { id: "123", minutes: 5 }] }),
    JSON.stringify({ players: [{ id: A, minutes: 61 }] }),
    JSON.stringify({ players: [{ id: A, minutes: 5 }], staff: [{ id: B, group: "Bad Group" }] }),
    JSON.stringify({ players: Array.from({ length: 65 }, (_, i) => ({ id: "765611980" + String(i).padStart(8, "0"), minutes: 1 })) }),
  ];
  for (const raw of bodies) {
    const res = await s.ingest(null, { raw });
    assert.equal(res.status, 400, raw.slice(0, 60));
    assert.deepEqual(await json(res), { error: "bad_request" });
  }
  assert.equal(s.t.dump(), before, "a valid first player does not get booked when a later entry is invalid");
  assert.equal(s.t.stats.batches, batches);
});

test("bodies over 32 KB answer 400, by content-length and by actual size", async () => {
  const s = setup();
  const before = s.t.dump();
  const big = JSON.stringify({ players: [{ id: A, minutes: 5 }], pad: "x".repeat(33 * 1024) });
  assert.equal((await s.ingest(null, { raw: big })).status, 400);
  // A streamed body without content-length must be cut off as well.
  const stream = new ReadableStream({
    start(c) {
      for (let i = 0; i < 40; i++) c.enqueue(new TextEncoder().encode("x".repeat(1024)));
      c.close();
    },
  });
  const res = await s.app(
    new Request("https://worker.test/v1/ingest", {
      method: "POST",
      headers: { authorization: "Bearer " + TOKEN },
      body: stream,
      duplex: "half",
    }),
  );
  assert.equal(res.status, 400);
  const lying = await s.ingest(null, { raw: big, headers: { "content-length": "100" } }).catch(() => null);
  if (lying) assert.equal(lying.status, 400);
  assert.equal(s.t.dump(), before);
});

test("invalid UTF-8 in the body answers 400", async () => {
  const s = setup();
  const res = await s.app(
    new Request("https://worker.test/v1/ingest", {
      method: "POST",
      headers: { authorization: "Bearer " + TOKEN },
      body: new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]),
    }),
  );
  assert.equal(res.status, 400);
});

test("empty POST body answers 400", async () => {
  const s = setup();
  const res = await s.app(
    new Request("https://worker.test/v1/ingest", { method: "POST", headers: { authorization: "Bearer " + TOKEN } }),
  );
  assert.equal(res.status, 400);
});

test("duplicate ids in one report are summed", async () => {
  const s = setup();
  assert.equal((await s.ingest({ players: [{ id: A, minutes: 60 }, { id: A, minutes: 60 }] })).status, 204);
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.totalMinutes, 120);
  assert.equal(act.days[27], 120);
});

test("reports add up per day and total; days roll over at Berlin midnight", async () => {
  const s = setup({ start: "2026-12-09T20:00:00Z" });
  await s.ingest({ players: [{ id: A, minutes: 30 }, { id: B, minutes: 10 }] });
  await s.ingest({ players: [{ id: A, minutes: 15 }] });
  s.clock.set("2026-12-10T22:59:00Z"); // 23:59 in Berlin
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  s.clock.set("2026-12-10T23:01:00Z"); // 00:01 on the 11th in Berlin
  await s.ingest({ players: [{ id: A, minutes: 7 }] });
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.totalMinutes, 57);
  assert.equal(act.lastSeen, "2026-12-11");
  assert.deepEqual(act.days.slice(25), [45, 5, 7]);
  const ben = await json(await s.get(`/v1/activity/${B}`));
  assert.equal(ben.lastSeen, "2026-12-09");
  assert.deepEqual(ben.days.slice(25), [10, 0, 0]);
});

test("a report on the night of the clock change is booked on the right day", async () => {
  const s = setup({ start: "2026-03-28T23:30:00Z" }); // 00:30 CET on 2026-03-29
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  s.clock.set("2026-03-29T21:30:00Z"); // 23:30 CEST, same day
  await s.ingest({ players: [{ id: A, minutes: 6 }] });
  s.clock.set("2026-03-29T22:30:00Z"); // 00:30 CEST on the 30th
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.lastSeen, "2026-03-29");
  assert.deepEqual(act.days.slice(26), [11, 0]);
});

test("history keeps 28 days with gaps; older minutes count only in the total", async () => {
  const s = setup({ start: "2026-11-01T12:00:00Z" });
  await s.ingest({ players: [{ id: A, minutes: 40 }] });
  s.clock.set("2026-11-20T12:00:00Z");
  await s.ingest({ players: [{ id: A, minutes: 20 }] });
  s.clock.set("2026-12-11T12:00:00Z");
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.totalMinutes, 60);
  assert.equal(act.lastSeen, "2026-11-20");
  assert.equal(act.days.length, 28);
  assert.equal(act.days[6], 20, "2026-11-20 is index 6 when today is 2026-12-11");
  assert.equal(act.days.reduce((a, b) => a + b, 0), 20);
});

test("unknown player activity is all zeros", async () => {
  const s = setup();
  const res = await s.get(`/v1/activity/${U}`);
  assert.equal(res.status, 200);
  assert.deepEqual(await json(res), { totalMinutes: 0, lastSeen: null, days: new Array(28).fill(0) });
});

test("activity with an invalid id answers 400", async () => {
  const s = setup();
  for (const p of ["/v1/activity/123", "/v1/activity/abc", "/v1/activity/%20", "/v1/activity/%ZZ", `/v1/activity/${A}%00`]) {
    const res = await s.get(p);
    assert.equal(res.status, 400, p);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
  }
});

// ---- Staff ----

test("staff list replaces on report, keeps order, survives reports without staff", async () => {
  const s = setup();
  await s.ingest({ players: [], staff: [{ id: B, group: "admin" }, { id: A, group: "superadmin" }, { id: U, group: "admin" }] });
  let st = await json(await s.get("/v1/staff"));
  assert.deepEqual(st, {
    staff: [
      { id: B, group: "admin", name: "Ben", avatar: "https://avatars.example/b_full.jpg" },
      { id: A, group: "superadmin", name: "Ann", avatar: "https://avatars.example/a_full.jpg" },
      { id: U, group: "admin" },
    ],
  });
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  assert.equal((await json(await s.get("/v1/staff"))).staff.length, 3, "no staff field keeps the list");
  await s.ingest({ players: [], staff: [{ id: A, group: "superadmin" }] });
  st = await json(await s.get("/v1/staff"));
  assert.deepEqual(st.staff.map((x) => x.id), [A]);
  await s.ingest({ players: [], staff: [] });
  assert.deepEqual(await json(await s.get("/v1/staff")), { staff: [] });
});

test("staff without any profile data lists only id and group", async () => {
  const s = setup({ steamKey: "" });
  await s.ingest({ staff: [{ id: A, group: "superadmin" }] });
  assert.deepEqual(await json(await s.get("/v1/staff")), { staff: [{ id: A, group: "superadmin" }] });
  assert.equal(s.steam.calls.length, 0, "no key, no Steam call");
});

// ---- Profiles: Steam at most once per hour per id (A11) ----

test("profiles: known ids return name and https avatar, unknown ids are absent", async () => {
  const s = setup();
  const res = await s.get(`/v1/profiles?ids=${A},${U},${C}`);
  assert.equal(res.status, 200);
  assert.deepEqual(await json(res), {
    profiles: {
      [A]: { name: "Ann", avatar: "https://avatars.example/a_full.jpg" },
      [C]: { name: "Cid" },
    },
  });
});

test("profiles: all ids needing a refresh go into a single Steam call", async () => {
  const s = setup();
  await s.get(`/v1/profiles?ids=${A},${B},${U}`);
  assert.equal(s.steam.calls.length, 1);
  assert.equal(s.steam.calls[0].url.searchParams.get("steamids"), `${A},${B},${U}`);
  assert.equal(s.steam.calls[0].url.searchParams.get("key"), STEAM_KEY);
  assert.equal(s.steam.calls[0].url.origin + s.steam.calls[0].url.pathname, "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/");
});

test("profiles: a hit is not refreshed within the hour, but after it", async () => {
  const s = setup();
  await s.get(`/v1/profiles?ids=${A}`);
  s.clock.advance(HOUR - 1000);
  await s.get(`/v1/profiles?ids=${A}`);
  assert.equal(s.steam.calls.length, 1);
  s.steam.known[A] = { name: "Ann Renamed", avatar: "https://avatars.example/a2_full.jpg" };
  s.clock.advance(1000);
  const p = await json(await s.get(`/v1/profiles?ids=${A}`));
  assert.equal(s.steam.calls.length, 2);
  assert.equal(p.profiles[A].name, "Ann Renamed");
});

test("profiles: a miss is cached for an hour without writing to D1", async () => {
  const s = setup();
  await s.get(`/v1/profiles?ids=${U}`);
  const runs = s.t.stats.runs;
  const batches = s.t.stats.batches;
  s.clock.advance(HOUR - 1000);
  await s.get(`/v1/profiles?ids=${U}`);
  assert.equal(s.steam.calls.length, 1);
  assert.equal(s.t.stats.runs + s.t.stats.batches, runs + batches, "misses never touch D1");
  assert.equal(s.t.db.prepare("SELECT COUNT(*) AS n FROM profiles").get().n, 0);
  s.clock.advance(1000);
  await s.get(`/v1/profiles?ids=${U}`);
  assert.equal(s.steam.calls.length, 2);
});

test("profiles: the miss cache survives a new isolate through the Cache API", async () => {
  const s = setup();
  await s.get(`/v1/profiles?ids=${U}`);
  s.restartIsolate();
  s.clock.advance(10 * 60 * 1000);
  await s.get(`/v1/profiles?ids=${U}`);
  assert.equal(s.steam.calls.length, 1);
  assert.ok(s.cache.ops.put >= 1);
});

test("profiles: only the stale ids of a request are refreshed", async () => {
  const s = setup();
  await s.get(`/v1/profiles?ids=${A}`);
  s.clock.advance(HOUR / 2);
  await s.get(`/v1/profiles?ids=${A},${B}`);
  assert.equal(s.steam.calls.length, 2);
  assert.equal(s.steam.calls[1].url.searchParams.get("steamids"), B);
});

test("profiles: Steam failures give empty profiles, no crash, and count as one call per hour", async () => {
  for (const mode of ["403", "throw", "garbage"]) {
    const s = setup();
    s.steam.setMode(mode);
    const res = await s.get(`/v1/profiles?ids=${A},${B}`);
    assert.equal(res.status, 200, mode);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { profiles: {} });
    assert.ok(!text.includes(STEAM_KEY), "Steam key never leaks");
    await s.get(`/v1/profiles?ids=${A},${B}`);
    assert.equal(s.steam.calls.length, 1, mode + ": no second call within the hour");
  }
});

test("profiles: ids that never played are served but not written to D1 (A11)", async () => {
  const s = setup();
  const p = await json(await s.get(`/v1/profiles?ids=${A},${B}`));
  assert.equal(p.profiles[A].name, "Ann");
  assert.equal(s.t.db.prepare("SELECT COUNT(*) AS n FROM profiles").get().n, 0, "no D1 rows for strangers");
  s.clock.advance(HOUR - 60 * 1000);
  await s.get(`/v1/profiles?ids=${A},${B}`);
  assert.equal(s.steam.calls.length, 1, "served from isolate memory within the hour");
  s.restartIsolate();
  const q = await json(await s.get(`/v1/profiles?ids=${A}`));
  assert.equal(s.steam.calls.length, 1, "served from the Cache API in a new isolate");
  assert.deepEqual(q.profiles[A], { name: "Ann", avatar: "https://avatars.example/a_full.jpg" });
  s.clock.advance(60 * 1000);
  await s.get(`/v1/profiles?ids=${A}`);
  assert.equal(s.steam.calls.length, 2, "refreshed after the hour");
});

test("profiles: only players and staff are stored in D1", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }], staff: [{ id: B, group: "admin" }] });
  await s.get(`/v1/profiles?ids=${A},${B},${C}`);
  const ids = s.t.db.prepare("SELECT id FROM profiles ORDER BY id").all().map((r) => r.id);
  assert.deepEqual(ids, [A, B]);
});

test("profiles: a failing profile write still delivers the Steam data", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  // Simulates the exhausted daily write limit: reads work, writes fail.
  s.t.db.exec("CREATE TRIGGER no_writes BEFORE INSERT ON profiles BEGIN SELECT RAISE(FAIL, 'limit'); END;");
  const res = await s.get(`/v1/profiles?ids=${A}`);
  assert.equal(res.status, 200);
  assert.equal((await json(res)).profiles[A].name, "Ann");
});

test("profiles: a stale profile is served when the refresh fails", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  await s.get(`/v1/profiles?ids=${A}`);
  s.clock.advance(2 * HOUR);
  s.steam.setMode("403");
  const p = await json(await s.get(`/v1/profiles?ids=${A}`));
  assert.equal(p.profiles[A].name, "Ann");
});

test("profiles without a Steam key: empty, no call", async () => {
  const s = setup({ steamKey: null });
  assert.deepEqual(await json(await s.get(`/v1/profiles?ids=${A}`)), { profiles: {} });
  assert.equal(s.steam.calls.length, 0);
});

test("profiles with invalid id lists answer 400", async () => {
  const s = setup();
  const eleven = Array.from({ length: 11 }, (_, i) => "765611980" + String(i).padStart(8, "0")).join(",");
  for (const q of ["", "?ids=", "?ids=123", `?ids=${A},x`, `?ids=${eleven}`, `?id=${A}`]) {
    assert.equal((await s.get("/v1/profiles" + q)).status, 400, q);
  }
  assert.equal(s.steam.calls.length, 0);
});

// ---- Headers, routes, secrets ----

test("GET answers carry CORS, cache and JSON headers", async () => {
  const s = setup();
  for (const p of [`/v1/profiles?ids=${A}`, `/v1/activity/${A}`, "/v1/staff"]) {
    const res = await s.get(p);
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get("access-control-allow-origin"), "*", p);
    assert.equal(res.headers.get("cache-control"), "max-age=300", p);
    assert.match(res.headers.get("content-type"), /^application\/json/, p);
  }
});

test("errors are not cached", async () => {
  const s = setup();
  for (const res of [await s.get("/v1/profiles"), await s.get("/nope"), await s.ingest({}, { token: "x" })]) {
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
});

test("unknown paths answer 404, wrong methods 405", async () => {
  const s = setup();
  assert.equal((await s.get("/")).status, 404);
  assert.equal((await s.get("/v1/unknown")).status, 404);
  assert.equal((await s.get("/v1/ingest")).status, 405);
  const post = await s.app(new Request("https://worker.test/v1/staff", { method: "POST", body: "{}" }));
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET");
  const del = await s.app(new Request("https://worker.test/v1/ingest", { method: "DELETE" }));
  assert.equal(del.status, 405);
  assert.equal(del.headers.get("allow"), "POST");
});

test("a database failure answers 503 without details", async () => {
  const s = setup();
  s.t.db.exec("DROP TABLE players");
  const res = await s.get(`/v1/activity/${A}`);
  assert.equal(res.status, 503);
  assert.deepEqual(await json(res), { error: "unavailable" });
  const ing = await s.ingest({ players: [{ id: A, minutes: 5 }] });
  assert.equal(ing.status, 503);
  assert.equal(s.t.db.prepare("SELECT COUNT(*) AS n FROM activity").get().n, 0, "batch rolled back");
});

test("no answer ever contains the Steam key or the ingest token", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }], staff: [{ id: A, group: "superadmin" }] });
  const paths = [`/v1/profiles?ids=${A},${U}`, `/v1/activity/${A}`, "/v1/staff", "/v1/profiles", "/x", "/v1/ingest"];
  for (const p of paths) {
    const res = await s.get(p);
    const text = await res.text();
    const headers = JSON.stringify([...res.headers]);
    for (const secret of [STEAM_KEY, TOKEN]) {
      assert.ok(!text.includes(secret) && !headers.includes(secret), p);
    }
  }
});
