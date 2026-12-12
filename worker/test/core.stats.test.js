import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COUNTER_KEYS,
  parseStats,
  parseMapMinutes,
  parseWeapons,
  mergePlayers,
  weaponHitRows,
  buildStats,
} from "../src/core/stats.js";
import {
  MAX_STATS,
  MAX_COUNTER,
  MAX_DISTANCE_M,
  MAX_WEAPON_HITS,
  MIN_HITS,
  MAX_HITS,
  MAX_MAP_ENTRIES,
  MIN_MAP_MINUTES,
  MAX_MAP_MINUTES,
  MAX_WEAPONS,
  MAX_WEAPON_NAME_CHARS,
} from "../src/core/ingest.js";

const A = "76561198000000001";
const B = "76561198000000002";

function id(n) {
  return "765611980" + String(n).padStart(8, "0");
}

const ZERO = { firstDeaths: 0, deathsFall: 0, deathsDrown: 0, deathsBlast: 0, deathsCrowbar: 0, teamkills: 0, distanceM: 0 };

test("limits for stats match the plan table", () => {
  assert.equal(MAX_STATS, 16);
  assert.equal(MAX_COUNTER, 1000);
  assert.equal(MAX_DISTANCE_M, 100000);
  assert.equal(MAX_WEAPON_HITS, 8);
  assert.equal(MIN_HITS, 1);
  assert.equal(MAX_HITS, 10000);
  assert.equal(MAX_MAP_ENTRIES, 16);
  assert.equal(MIN_MAP_MINUTES, 1);
  assert.equal(MAX_MAP_MINUTES, 10000);
  assert.equal(MAX_WEAPONS, 128);
  assert.deepEqual(COUNTER_KEYS, ["firstDeaths", "deathsFall", "deathsDrown", "deathsBlast", "deathsCrowbar", "teamkills"]);
});

// ---- stats ----

test("parseStats: missing counters are 0, weaponHits optional, {} is an empty list", () => {
  assert.deepEqual(parseStats({}), []);
  assert.deepEqual(parseStats([{ id: A }]), [{ id: A, ...ZERO, weaponHits: [] }]);
  assert.deepEqual(parseStats([{ id: A, deathsFall: 2, weaponHits: {} }]), [{ id: A, ...ZERO, deathsFall: 2, weaponHits: [] }]);
  assert.deepEqual(parseStats([{ id: A, weaponHits: [{ class: "weapon_ttt_m16", hits: 14 }] }]), [
    { id: A, ...ZERO, weaponHits: [{ class: "weapon_ttt_m16", hits: 14 }] },
  ]);
});

test("parseStats: 16 entries valid, 17 invalid; each id once; id pattern", () => {
  const sixteen = Array.from({ length: MAX_STATS }, (_, i) => ({ id: id(i), teamkills: 1 }));
  assert.equal(parseStats(sixteen).length, 16);
  assert.equal(parseStats([...sixteen, { id: id(16) }]), null);
  assert.equal(parseStats([{ id: A }, { id: A }]), null);
  assert.equal(parseStats([{ id: "123" }]), null);
  assert.equal(parseStats([{ id: 76561198000000001 }]), null);
  assert.equal(parseStats([{}]), null);
  assert.equal(parseStats([null]), null);
  assert.equal(parseStats("x"), null);
  assert.equal(parseStats({ a: 1 }), null);
});

test("parseStats: every counter 0 to 1000, integers only", () => {
  for (const key of COUNTER_KEYS) {
    assert.equal(parseStats([{ id: A, [key]: MAX_COUNTER }])[0][key], 1000, key);
    assert.equal(parseStats([{ id: A, [key]: 0 }])[0][key], 0, key);
    for (const v of [-1, MAX_COUNTER + 1, 1.5, "5", null, true]) {
      assert.equal(parseStats([{ id: A, [key]: v }]), null, `${key} ${JSON.stringify(v)}`);
    }
  }
});

test("parseStats: distanceM 0 to 100000", () => {
  assert.equal(parseStats([{ id: A, distanceM: MAX_DISTANCE_M }])[0].distanceM, 100000);
  for (const v of [MAX_DISTANCE_M + 1, -1, 2.5, "812"]) assert.equal(parseStats([{ id: A, distanceM: v }]), null, String(v));
});

test("parseStats: weaponHits 0 to 8, class once and by pattern, hits 1 to 10000", () => {
  const eight = Array.from({ length: MAX_WEAPON_HITS }, (_, i) => ({ class: "weapon_" + i, hits: 1 }));
  assert.equal(parseStats([{ id: A, weaponHits: eight }])[0].weaponHits.length, 8);
  assert.equal(parseStats([{ id: A, weaponHits: [...eight, { class: "weapon_8", hits: 1 }] }]), null);
  assert.equal(parseStats([{ id: A, weaponHits: [{ class: "w", hits: 1 }, { class: "w", hits: 2 }] }]), null);
  assert.equal(parseStats([{ id: A, weaponHits: [{ class: "w", hits: MAX_HITS }] }])[0].weaponHits[0].hits, 10000);
  for (const hits of [0, MAX_HITS + 1, 1.5, "3", null]) {
    assert.equal(parseStats([{ id: A, weaponHits: [{ class: "w", hits }] }]), null, String(hits));
  }
  for (const cls of ["weapon-x", "weapon.x", "", "x".repeat(65), null]) {
    assert.equal(parseStats([{ id: A, weaponHits: [{ class: cls, hits: 1 }] }]), null, String(cls));
  }
  assert.equal(parseStats([{ id: A, weaponHits: "x" }]), null);
  assert.equal(parseStats([{ id: A, weaponHits: [null] }]), null);
});

// ---- mapMinutes ----

test("parseMapMinutes: {} is empty, names lower-cased, duplicates summed after lower-casing", () => {
  assert.deepEqual(parseMapMinutes({}), []);
  assert.deepEqual(parseMapMinutes([{ map: "TTT_Talsperre", minutes: 80 }]), [{ map: "ttt_talsperre", minutes: 80 }]);
  assert.deepEqual(
    parseMapMinutes([
      { map: "ttt_a", minutes: 5 },
      { map: "ttt_b", minutes: 1 },
      { map: "ttt_a", minutes: 7 },
      { map: "TTT_A", minutes: 3 },
    ]),
    [
      { map: "ttt_a", minutes: 15 },
      { map: "ttt_b", minutes: 1 },
    ],
  );
});

test("parseMapMinutes: 16 entries valid, 17 invalid; minutes 1 to 10000; name pattern", () => {
  const sixteen = Array.from({ length: MAX_MAP_ENTRIES }, (_, i) => ({ map: "ttt_" + i, minutes: 1 }));
  assert.equal(parseMapMinutes(sixteen).length, 16);
  assert.equal(parseMapMinutes([...sixteen, { map: "ttt_16", minutes: 1 }]), null);
  assert.equal(parseMapMinutes([{ map: "ttt_x", minutes: MAX_MAP_MINUTES }])[0].minutes, 10000);
  for (const minutes of [0, MAX_MAP_MINUTES + 1, 1.5, "5", null]) {
    assert.equal(parseMapMinutes([{ map: "ttt_x", minutes }]), null, String(minutes));
  }
  for (const map of ["ttt x", "", "a".repeat(65), null]) assert.equal(parseMapMinutes([{ map, minutes: 1 }]), null, String(map));
  assert.equal(parseMapMinutes([null]), null);
  assert.equal(parseMapMinutes("x"), null);
});

// ---- weapons ----

test("parseWeapons: {} is empty; 128 valid, 129 invalid; class once; name trimmed", () => {
  assert.deepEqual(parseWeapons({}), []);
  const many = Array.from({ length: MAX_WEAPONS }, (_, i) => ({ class: "weapon_" + i, name: "W " + i }));
  assert.equal(parseWeapons(many).length, 128);
  assert.equal(parseWeapons([...many, { class: "weapon_128", name: "W" }]), null);
  assert.equal(parseWeapons([{ class: "w", name: "A" }, { class: "w", name: "B" }]), null);
  assert.deepEqual(parseWeapons([{ class: "weapon_ttt_m16", name: " M16 " }]), [{ class: "weapon_ttt_m16", name: "M16" }]);
});

test("parseWeapons: invalid names and classes", () => {
  assert.equal(parseWeapons([{ class: "w", name: "x".repeat(MAX_WEAPON_NAME_CHARS) }]).length, 1);
  const bad = [
    { class: "w", name: "x".repeat(MAX_WEAPON_NAME_CHARS + 1) },
    { class: "w", name: "" },
    { class: "w", name: "  " },
    { class: "w", name: "a\u0007b" },
    { class: "w", name: "a⁧b" },
    { class: "w-x", name: "A" },
    { class: "w" },
    { name: "A" },
  ];
  for (const w of bad) assert.equal(parseWeapons([w]), null, JSON.stringify(w));
  assert.equal(parseWeapons([null]), null);
  assert.equal(parseWeapons("x"), null);
});

// ---- merging with players ----

test("mergePlayers: players and stats of one id give one row with all summands", () => {
  const stats = parseStats([{ id: A, firstDeaths: 1, deathsBlast: 2, teamkills: 3, distanceM: 812 }]);
  assert.deepEqual(mergePlayers([{ id: A, minutes: 5 }], stats), [
    { id: A, minutes: 5, ...ZERO, firstDeaths: 1, deathsBlast: 2, teamkills: 3, distanceM: 812 },
  ]);
});

test("mergePlayers: stats without minutes give a row with 0 minutes; players without stats keep zeros", () => {
  const stats = parseStats([{ id: B, deathsDrown: 1 }]);
  assert.deepEqual(mergePlayers([{ id: A, minutes: 5 }], stats), [
    { id: A, minutes: 5, ...ZERO },
    { id: B, minutes: 0, ...ZERO, deathsDrown: 1 },
  ]);
  assert.deepEqual(mergePlayers([{ id: A, minutes: 5 }], null), [{ id: A, minutes: 5, ...ZERO }]);
});

test("mergePlayers: an entry of only zeros writes nothing; one with hits only still touches the row", () => {
  assert.deepEqual(mergePlayers([], parseStats([{ id: A, ...ZERO, weaponHits: [] }])), []);
  assert.deepEqual(mergePlayers([], parseStats([{ id: A, weaponHits: [{ class: "w", hits: 2 }] }])), [
    { id: A, minutes: 0, ...ZERO },
  ]);
});

test("weaponHitRows flattens hits per id and class", () => {
  const stats = parseStats([
    { id: A, weaponHits: [{ class: "w1", hits: 2 }, { class: "w2", hits: 1 }] },
    { id: B, weaponHits: {} },
  ]);
  assert.deepEqual(weaponHitRows(stats), [
    { id: A, class: "w1", hits: 2 },
    { id: A, class: "w2", hits: 1 },
  ]);
  assert.deepEqual(weaponHitRows(null), []);
});

// ---- answer part of /v1/activity ----

test("buildStats: all counters from the row, favorite weapon with name or null", () => {
  const row = {
    total_minutes: 10,
    last_seen: "2026-12-11",
    first_deaths: 37,
    deaths_fall: 12,
    deaths_drown: 2,
    deaths_blast: 5,
    deaths_crowbar: 3,
    teamkills: 4,
    distance_m: 140250,
  };
  assert.deepEqual(buildStats(row, { class: "weapon_ttt_m16", name: "M16", hits: 312 }), {
    firstDeaths: 37,
    deathsFall: 12,
    deathsDrown: 2,
    deathsBlast: 5,
    deathsCrowbar: 3,
    teamkills: 4,
    distanceM: 140250,
    favoriteWeapon: { class: "weapon_ttt_m16", name: "M16", hits: 312 },
  });
  assert.deepEqual(buildStats(row, { class: "weapon_x", name: null, hits: 1 }).favoriteWeapon, {
    class: "weapon_x",
    name: null,
    hits: 1,
  });
  assert.equal(buildStats(row, null).favoriteWeapon, null);
});

test("buildStats: unknown player gives zeros and no favorite weapon", () => {
  assert.deepEqual(buildStats(null, null), { ...ZERO, favoriteWeapon: null });
});
