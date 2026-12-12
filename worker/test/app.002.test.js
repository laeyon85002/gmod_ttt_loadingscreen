// Spec 002 through the whole app with fakes: ingest of the new fields, facts, online, map names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, json, A, B, C, U } from "./helpers/setup.js";

const MIN = 60 * 1000;

function id(n) {
  return "765611980" + String(n).padStart(8, "0");
}

const FULL = {
  players: [{ id: A, minutes: 5 }],
  staff: [{ id: A, group: "admin" }],
  stats: [
    {
      id: A,
      firstDeaths: 1,
      deathsFall: 0,
      deathsDrown: 0,
      deathsBlast: 1,
      deathsCrowbar: 0,
      teamkills: 0,
      distanceM: 812,
      weaponHits: [{ class: "weapon_ttt_m16", hits: 14 }],
    },
  ],
  mapMinutes: [{ map: "TTT_Talsperre", minutes: 80 }],
  weapons: [{ class: "weapon_ttt_m16", name: "M16" }],
  online: [A, B],
  maps: [{ name: "ttt_talsperre", displayName: "Talsperre" }],
};

function rows(s, sql) {
  return s.t.db.prepare(sql).all().map((r) => ({ ...r }));
}

// ---- ingest: writing ----

test("ingest with all fields answers 204 and writes everything in one batch", async () => {
  const s = setup();
  const res = await s.ingest(FULL);
  assert.equal(res.status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.deepEqual(rows(s, "SELECT id, total_minutes, first_deaths, deaths_blast, distance_m FROM players"), [
    { id: A, total_minutes: 5, first_deaths: 1, deaths_blast: 1, distance_m: 812 },
  ]);
  assert.deepEqual(rows(s, "SELECT * FROM weapon_hits"), [{ id: A, class: "weapon_ttt_m16", hits: 14 }]);
  assert.deepEqual(rows(s, "SELECT * FROM map_minutes"), [{ map: "ttt_talsperre", month: "2026-12", minutes: 80 }]);
  assert.deepEqual(rows(s, "SELECT * FROM weapons"), [{ class: "weapon_ttt_m16", name: "M16" }]);
  assert.deepEqual(rows(s, "SELECT id FROM online ORDER BY id"), [{ id: A }, { id: B }]);
  assert.deepEqual(rows(s, "SELECT * FROM maps"), [{ name: "ttt_talsperre", display_name: "Talsperre" }]);
  assert.deepEqual(rows(s, "SELECT * FROM meta"), [{ key: "online_at", value: String(s.clock.now()) }]);
  assert.deepEqual(rows(s, "SELECT * FROM activity"), [{ id: A, day: "2026-12-11", minutes: 5 }]);
});

test("ingest: summands add up over reports; hits per id and class, map minutes per month", async () => {
  const s = setup();
  await s.ingest(FULL);
  await s.ingest({ players: [{ id: A, minutes: 3 }], stats: FULL.stats, mapMinutes: [{ map: "ttt_talsperre", minutes: 20 }] });
  assert.deepEqual(rows(s, "SELECT total_minutes, first_deaths, distance_m FROM players"), [
    { total_minutes: 8, first_deaths: 2, distance_m: 1624 },
  ]);
  assert.deepEqual(rows(s, "SELECT hits FROM weapon_hits"), [{ hits: 28 }]);
  assert.deepEqual(rows(s, "SELECT minutes FROM map_minutes"), [{ minutes: 100 }]);
});

test("ingest: stats without minutes create the row with 0 minutes and no activity", async () => {
  const s = setup();
  assert.equal((await s.ingest({ stats: [{ id: B, deathsDrown: 1 }] })).status, 204);
  assert.deepEqual(rows(s, "SELECT id, total_minutes, last_seen, deaths_drown FROM players"), [
    { id: B, total_minutes: 0, last_seen: "2026-12-11", deaths_drown: 1 },
  ]);
  assert.deepEqual(rows(s, "SELECT * FROM activity"), []);
});

test("ingest: {} and an all-zero stats entry answer 204 and write nothing", async () => {
  const s = setup();
  for (const body of [{}, { stats: [{ id: A, firstDeaths: 0, distanceM: 0, weaponHits: {} }] }, { stats: {}, weapons: {}, mapMinutes: {} }]) {
    const res = await s.ingest(body);
    assert.equal(res.status, 204, JSON.stringify(body));
  }
  assert.equal(s.t.stats.batches, 0);
  assert.equal(s.t.stats.runs, 0);
});

test("ingest: each new field alone writes no minutes", async () => {
  const s = setup();
  for (const body of [
    { online: [A] },
    { maps: [{ name: "ttt_x", displayName: "X" }] },
    { stats: [{ id: A, teamkills: 1 }] },
    { weapons: [{ class: "w", name: "W" }] },
  ]) {
    assert.equal((await s.ingest(body)).status, 204, JSON.stringify(body));
  }
  assert.deepEqual(rows(s, "SELECT total_minutes FROM players"), [{ total_minutes: 0 }]);
  assert.deepEqual(rows(s, "SELECT * FROM activity"), []);
});

test("ingest: an invalid part or a bad token writes nothing, minutes included (B18)", async () => {
  const s = setup();
  await s.ingest(FULL);
  const before = s.t.dump();
  s.t.stats.reset();
  const invalid = [
    { ...FULL, stats: [{ id: A, teamkills: 1001 }] },
    { ...FULL, weapons: Array.from({ length: 129 }, (_, i) => ({ class: "w" + i, name: "W" })) },
    { ...FULL, online: [A, A] },
    { ...FULL, maps: [{ name: "ttt_x", displayName: "x\ud800" }] },
  ];
  for (const body of invalid) assert.equal((await s.ingest(body)).status, 400);
  assert.equal((await s.ingest(FULL, { token: "wrong" })).status, 401);
  assert.equal(s.t.dump(), before);
  assert.equal(s.t.stats.batches, 0);
  assert.equal(s.t.stats.reads, 0, "nothing read for rejected reports");
});

test("ingest: a format 001 report behaves as before and reads nothing (B20)", async () => {
  const s = setup();
  const res = await s.ingest({ players: [{ id: A, minutes: 5 }, { id: A, minutes: 2 }], staff: [{ id: B, group: "admin" }] });
  assert.equal(res.status, 204);
  assert.equal(s.t.stats.reads, 0);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 4, "activity + players + staff delete + staff insert");
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.totalMinutes, 7);
  assert.equal(act.days[27], 7);
  const staff = await json(await s.get("/v1/staff"));
  assert.deepEqual(staff.staff.map((x) => x.id), [B]);
});

test("ingest reads existing data only for the reported fields", async () => {
  const s = setup();
  s.t.stats.reset();
  await s.ingest({ online: [A] });
  assert.equal(s.t.stats.reads, 1, "online list only");
  s.t.stats.reset();
  await s.ingest({ maps: [{ name: "ttt_x", displayName: "X" }] });
  assert.equal(s.t.stats.reads, 1, "map names only");
  s.t.stats.reset();
  await s.ingest({ weapons: [{ class: "w1", name: "W" }] });
  assert.equal(s.t.stats.reads, 1, "names of the reported classes only");
  s.t.stats.reset();
  await s.ingest({ players: [{ id: A, minutes: 1 }], stats: [{ id: A, teamkills: 1 }], mapMinutes: [{ map: "ttt_x", minutes: 1 }], weapons: {} });
  assert.equal(s.t.stats.reads, 0, "summands and an empty weapon list read nothing");
});

// ---- ingest: largest report per kind (plan table) ----

test("largest minutes report: 161 statements in one batch", async () => {
  const s = setup();
  const players = Array.from({ length: 64 }, (_, i) => ({ id: id(i), minutes: 60 }));
  const staff = Array.from({ length: 32 }, (_, i) => ({ id: id(i), group: "admin" }));
  assert.equal((await s.ingest({ players, staff })).status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 161);
});

test("largest extras report: 288 statements in one batch, under 128 KB", async () => {
  const s = setup();
  const stats = Array.from({ length: 16 }, (_, p) => ({
    id: id(p),
    firstDeaths: 1000,
    deathsFall: 1000,
    deathsDrown: 1000,
    deathsBlast: 1000,
    deathsCrowbar: 1000,
    teamkills: 1000,
    distanceM: 100000,
    weaponHits: Array.from({ length: 8 }, (_, w) => ({ class: `weapon_${p}_${w}`.padEnd(64, "x"), hits: 10000 })),
  }));
  const weapons = stats.flatMap((e) => e.weaponHits.map((h) => ({ class: h.class, name: "Ä".repeat(48) })));
  const mapMinutes = Array.from({ length: 16 }, (_, i) => ({ map: ("ttt_" + i).padEnd(64, "x"), minutes: 10000 }));
  const body = JSON.stringify({ stats, mapMinutes, weapons });
  assert.ok(new TextEncoder().encode(body).length < 128 * 1024, "fits the limit");
  assert.equal((await s.ingest(null, { raw: body })).status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 288);
  // The same report again: names unchanged, so 16 + 128 + 16 summands only.
  s.t.stats.reset();
  assert.equal((await s.ingest(null, { raw: body })).status, 204);
  assert.equal(s.t.stats.lastBatch, 160);
});

test("largest online report: 129 statements in one batch", async () => {
  const s = setup();
  await s.ingest({ online: Array.from({ length: 64 }, (_, i) => id(i)) });
  s.t.stats.reset();
  assert.equal((await s.ingest({ online: Array.from({ length: 64 }, (_, i) => id(100 + i)) })).status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 129);
});

test("largest maps report: 512 statements in one batch", async () => {
  const s = setup();
  const maps = (prefix) => Array.from({ length: 256 }, (_, i) => ({ name: (prefix + i).padEnd(64, "x"), displayName: "Ä".repeat(64) }));
  await s.ingest({ maps: maps("ttt_a") });
  s.t.stats.reset();
  assert.equal((await s.ingest({ maps: maps("ttt_b") })).status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 512);
  assert.equal(rows(s, "SELECT COUNT(*) AS n FROM maps")[0].n, 256);
});

// ---- ingest: diffs ----

test("a second equal online report writes only meta; changes write only the difference", async () => {
  const s = setup();
  await s.ingest({ online: [A, B] });
  const data = s.t.dumpData();
  s.clock.advance(5 * MIN);
  s.t.stats.reset();
  await s.ingest({ online: [B, A] });
  assert.equal(s.t.stats.lastBatch, 1);
  assert.equal(s.t.dumpData(), data);
  assert.equal(rows(s, "SELECT value FROM meta WHERE key = 'online_at'")[0].value, String(s.clock.now()));
  s.t.stats.reset();
  await s.ingest({ online: [B, C] });
  assert.equal(s.t.stats.lastBatch, 3, "one removal, one insert, meta");
  assert.deepEqual(rows(s, "SELECT id FROM online ORDER BY id"), [{ id: B }, { id: C }]);
});

test("online: {} empties the list and still stamps online_at", async () => {
  const s = setup();
  await s.ingest({ online: [A, B] });
  s.clock.advance(MIN);
  await s.ingest({ online: {} });
  assert.deepEqual(rows(s, "SELECT * FROM online"), []);
  assert.equal(rows(s, "SELECT value FROM meta WHERE key = 'online_at'")[0].value, String(s.clock.now()));
});

test("a second equal maps report writes nothing; maps {} empties the names", async () => {
  const s = setup();
  const maps = [
    { name: "ttt_a", displayName: "A" },
    { name: "ttt_b", displayName: "B" },
  ];
  await s.ingest({ maps });
  s.t.stats.reset();
  await s.ingest({ maps });
  assert.equal(s.t.stats.batches, 0);
  await s.ingest({ maps: [{ name: "TTT_A", displayName: "Aa" }, { name: "ttt_c", displayName: "C" }] });
  assert.equal(s.t.stats.lastBatch, 3, "renamed, new, removed");
  assert.deepEqual(rows(s, "SELECT * FROM maps ORDER BY name"), [
    { name: "ttt_a", display_name: "Aa" },
    { name: "ttt_c", display_name: "C" },
  ]);
  await s.ingest({ maps: {} });
  assert.deepEqual(rows(s, "SELECT * FROM maps"), []);
});

test("weapons are only added or changed, never deleted; a second equal report writes nothing", async () => {
  const s = setup();
  await s.ingest({ weapons: [{ class: "w1", name: "One" }, { class: "w2", name: "Two" }] });
  s.t.stats.reset();
  await s.ingest({ weapons: [{ class: "w1", name: "One" }, { class: "w2", name: "Two" }] });
  assert.equal(s.t.stats.batches, 0);
  await s.ingest({ weapons: [{ class: "w2", name: "Zwei" }] });
  assert.equal(s.t.stats.lastBatch, 1);
  assert.deepEqual(rows(s, "SELECT * FROM weapons ORDER BY class"), [
    { class: "w1", name: "One" },
    { class: "w2", name: "Zwei" },
  ]);
});

// ---- GET /v1/activity: stats ----

test("activity carries stats; favorite weapon by hits, tie by class, name from weapons or null", async () => {
  const s = setup();
  await s.ingest({
    players: [{ id: A, minutes: 5 }],
    stats: [
      {
        id: A,
        firstDeaths: 1,
        deathsFall: 2,
        deathsDrown: 3,
        deathsBlast: 4,
        deathsCrowbar: 5,
        teamkills: 6,
        distanceM: 700,
        weaponHits: [
          { class: "weapon_b", hits: 9 },
          { class: "weapon_a", hits: 9 },
          { class: "weapon_c", hits: 2 },
        ],
      },
    ],
    weapons: [{ class: "weapon_a", name: "Alpha" }],
  });
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.deepEqual(act.stats, {
    firstDeaths: 1,
    deathsFall: 2,
    deathsDrown: 3,
    deathsBlast: 4,
    deathsCrowbar: 5,
    teamkills: 6,
    distanceM: 700,
    favoriteWeapon: { class: "weapon_a", name: "Alpha", hits: 9 },
  });
  await s.ingest({ stats: [{ id: A, weaponHits: [{ class: "weapon_c", hits: 10 }] }] });
  const again = await json(await s.get(`/v1/activity/${A}`));
  assert.deepEqual(again.stats.favoriteWeapon, { class: "weapon_c", name: null, hits: 12 });
});

test("activity of a player without hits has favoriteWeapon null", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 5 }] });
  const act = await json(await s.get(`/v1/activity/${A}`));
  assert.equal(act.stats.favoriteWeapon, null);
  assert.equal(act.stats.firstDeaths, 0);
});

// ---- GET /v1/facts ----

test("facts: sums over all players, top weapon over all hits, top map of the month", async () => {
  const s = setup();
  await s.ingest({
    players: [{ id: A, minutes: 10 }, { id: B, minutes: 20 }],
    stats: [
      { id: A, deathsFall: 2, distanceM: 100, weaponHits: [{ class: "weapon_x", hits: 5 }] },
      { id: B, deathsFall: 3, teamkills: 1, weaponHits: [{ class: "weapon_y", hits: 4 }, { class: "weapon_x", hits: 1 }] },
    ],
    mapMinutes: [{ map: "ttt_a", minutes: 30 }, { map: "ttt_b", minutes: 50 }],
    weapons: [{ class: "weapon_x", name: "Ex" }],
    maps: [{ name: "ttt_b", displayName: "Bee" }],
  });
  const res = await s.get("/v1/facts");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "max-age=300");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const f = await json(res);
  assert.deepEqual(f.totals, {
    players: 2,
    minutes: 30,
    firstDeaths: 0,
    deathsFall: 5,
    deathsDrown: 0,
    deathsBlast: 0,
    deathsCrowbar: 0,
    teamkills: 1,
    distanceM: 100,
  });
  assert.deepEqual(f.topMap, { month: "2026-12", name: "ttt_b", displayName: "Bee", minutes: 50 });
  assert.deepEqual(f.topWeapon, { class: "weapon_x", name: "Ex", hits: 6 });
});

test("facts without data: zeros and null; top map without display name", async () => {
  const s = setup();
  const empty = await json(await s.get("/v1/facts"));
  assert.equal(empty.totals.players, 0);
  assert.equal(empty.totals.minutes, 0);
  assert.equal(empty.topMap, null);
  assert.equal(empty.topWeapon, null);
  const s2 = setup();
  await s2.ingest({ mapMinutes: [{ map: "ttt_x", minutes: 3 }], stats: [{ id: A, weaponHits: [{ class: "w", hits: 1 }] }] });
  const f = await json(await s2.get("/v1/facts"));
  assert.deepEqual(f.topMap, { month: "2026-12", name: "ttt_x", displayName: null, minutes: 3 });
  assert.deepEqual(f.topWeapon, { class: "w", name: null, hits: 1 });
});

test("facts: top map belongs to the running Berlin month, switching at Berlin midnight", async () => {
  // 22:30 UTC on 30 November is 23:30 in Berlin: still November.
  const s = setup({ start: "2026-11-30T22:30:00Z" });
  await s.ingest({ mapMinutes: [{ map: "ttt_nov", minutes: 100 }] });
  s.clock.set("2026-11-30T23:30:00Z"); // 00:30 on 1 December in Berlin
  await s.ingest({ mapMinutes: [{ map: "ttt_dec", minutes: 1 }] });
  assert.deepEqual(rows(s, "SELECT map, month FROM map_minutes ORDER BY month"), [
    { map: "ttt_nov", month: "2026-11" },
    { map: "ttt_dec", month: "2026-12" },
  ]);
  const f = await json(await s.get("/v1/facts"));
  assert.equal(f.topMap.name, "ttt_dec");
  assert.equal(f.topMap.month, "2026-12");
});

test("facts are cached: stored copy max-age=600, second call reads no D1, also in a new isolate", async () => {
  const s = setup();
  await s.ingest({ players: [{ id: A, minutes: 10 }] });
  await s.get("/v1/facts");
  const stored = [...s.cache.store.entries()].find(([k]) => k.includes("facts"));
  assert.ok(stored, "copy in the Cache API");
  assert.equal(stored[1].headers["cache-control"], "max-age=600");
  s.t.stats.reset();
  const second = await s.get("/v1/facts");
  assert.equal(second.headers.get("cache-control"), "max-age=300");
  assert.equal((await json(second)).totals.minutes, 10);
  assert.equal(s.t.stats.reads, 0);
  s.restartIsolate();
  await s.get("/v1/facts");
  assert.equal(s.t.stats.reads, 0, "Cache API serves a new isolate");
  s.clock.advance(600 * 1000);
  await s.get("/v1/facts");
  assert.ok(s.t.stats.reads > 0, "read again after 10 minutes");
});

test("facts: a database failure answers 503 and is not cached", async () => {
  const s = setup();
  s.t.db.exec("DROP TABLE weapon_hits");
  const res = await s.get("/v1/facts");
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal([...s.cache.store.keys()].some((k) => k.includes("facts")), false);
});

// ---- GET /v1/online ----

test("online: profiles with staff mark, team first then name, count with ids without profile, no ids", async () => {
  const s = setup({
    known: {
      [A]: { name: "bob", avatar: "https://a/a_full.jpg" },
      [B]: { name: "Alice", avatar: "https://a/b_full.jpg" },
      [C]: { name: "Zed", avatar: "https://a/c_full.jpg" },
    },
  });
  await s.ingest({ staff: [{ id: C, group: "admin" }], online: [A, B, C, U] });
  const res = await s.get("/v1/online");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "max-age=15");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), {
    players: [
      { name: "Zed", avatar: "https://a/c_full.jpg", staff: true },
      { name: "Alice", avatar: "https://a/b_full.jpg", staff: false },
      { name: "bob", avatar: "https://a/a_full.jpg", staff: false },
    ],
    count: 4,
  });
  assert.ok(!text.includes("7656119"), "no SteamID in the answer");
});

test("online: profiles of online ids are stored in D1 (upsertProfiles knows the online table)", async () => {
  const s = setup();
  await s.ingest({ online: [B] });
  await s.get("/v1/online");
  assert.deepEqual(rows(s, "SELECT id FROM profiles"), [{ id: B }]);
});

test("online: stale after 15 minutes, fresh at 14:59, empty without online_at", async () => {
  const s = setup();
  assert.deepEqual(await json(await s.get("/v1/online")), { players: [], count: 0 });
  await s.ingest({ online: [A] });
  s.clock.advance(14 * MIN + 59 * 1000);
  s.restartIsolate();
  assert.equal((await json(await s.get("/v1/online"))).count, 1);
  s.clock.advance(1000);
  s.restartIsolate();
  s.cache.store.clear();
  assert.deepEqual(await json(await s.get("/v1/online")), { players: [], count: 0 });
});

test("online is cached for 15 s: second call reads no D1, stored copy max-age=15", async () => {
  const s = setup();
  await s.ingest({ online: [A] });
  await s.get("/v1/online");
  const stored = [...s.cache.store.entries()].find(([k]) => k.includes("online"));
  assert.equal(stored[1].headers["cache-control"], "max-age=15");
  s.t.stats.reset();
  assert.equal((await json(await s.get("/v1/online"))).count, 1);
  assert.equal(s.t.stats.reads, 0);
  s.clock.advance(15 * 1000);
  await s.get("/v1/online");
  assert.ok(s.t.stats.reads > 0);
});

// ---- GET /v1/maps/<name> ----

test("maps: display name by name, case-insensitive, URL-decoded; unknown null", async () => {
  const s = setup();
  await s.ingest({ maps: [{ name: "TTT_Talsperre", displayName: "Talsperre" }] });
  for (const p of ["ttt_talsperre", "TTT_TALSPERRE", "ttt%5Ftalsperre"]) {
    const res = await s.get("/v1/maps/" + p);
    assert.equal(res.status, 200, p);
    assert.equal(res.headers.get("cache-control"), "max-age=300");
    assert.deepEqual(await json(res), { name: "ttt_talsperre", displayName: "Talsperre" }, p);
  }
  assert.deepEqual(await json(await s.get("/v1/maps/ttt_unknown")), { name: "ttt_unknown", displayName: null });
});

test("maps: invalid names answer 400", async () => {
  const s = setup();
  for (const p of ["ttt%20x", "ttt%2Fx", "%E0%A4%A", "x".repeat(65), "ttt_%C3%A4"]) {
    const res = await s.get("/v1/maps/" + p);
    assert.equal(res.status, 400, p);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");
  }
});
