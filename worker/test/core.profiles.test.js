import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROFILE_TTL_MS,
  isFresh,
  normalizePlayer,
  planProfiles,
  mergeSteamResult,
  buildStaff,
} from "../src/core/profiles.js";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";
const HOUR = 3600 * 1000;
const T = 1_800_000_000_000;

const row = (id, fetchedAt, name = "n" + id.slice(-1)) => ({
  id,
  name,
  avatar: `https://avatars.example/${id}_full.jpg`,
  fetched_at: fetchedAt,
});

test("isFresh: younger than one hour", () => {
  assert.equal(PROFILE_TTL_MS, HOUR);
  assert.equal(isFresh(row(A, T), T), true);
  assert.equal(isFresh(row(A, T - HOUR + 1), T), true);
  assert.equal(isFresh(row(A, T - HOUR), T), false);
  assert.equal(isFresh(undefined, T), false);
  assert.equal(isFresh(row(A, T + 5 * HOUR), T), false, "clock skew into the future counts as stale");
});

test("normalizePlayer keeps name and https avatar only", () => {
  assert.deepEqual(normalizePlayer({ steamid: A, personaname: "Ann", avatarfull: "https://x/a_full.jpg" }), {
    id: A,
    name: "Ann",
    avatar: "https://x/a_full.jpg",
  });
  assert.deepEqual(normalizePlayer({ steamid: A, personaname: "Ann", avatarfull: "http://x/a.jpg" }), {
    id: A,
    name: "Ann",
    avatar: null,
  });
  assert.equal(normalizePlayer({ steamid: A, personaname: "" }), null);
  assert.equal(normalizePlayer({ steamid: "1", personaname: "Ann" }), null);
  assert.equal(normalizePlayer(null), null);
  assert.equal(normalizePlayer({ steamid: A, personaname: "x".repeat(200) }).name.length, 64);
});

test("planProfiles serves fresh rows without refreshing them", () => {
  const stored = new Map([[A, row(A, T - HOUR / 2)]]);
  const p = planProfiles({ ids: [A], stored, missed: new Set(), now: T });
  assert.deepEqual(p.refresh, []);
  assert.deepEqual(p.profiles, { [A]: { name: "n1", avatar: `https://avatars.example/${A}_full.jpg` } });
});

test("planProfiles refreshes stale and unknown ids, but not cached misses", () => {
  const stored = new Map([[A, row(A, T - 2 * HOUR)]]);
  const p = planProfiles({ ids: [A, B, C], stored, missed: new Set([C]), now: T });
  assert.deepEqual(p.refresh, [A, B]);
  assert.deepEqual(Object.keys(p.profiles), [A], "stale row is served until replaced");
});

test("planProfiles serves a stale row for a cached miss without refreshing", () => {
  const stored = new Map([[A, row(A, T - 2 * HOUR)]]);
  const p = planProfiles({ ids: [A], stored, missed: new Set([A]), now: T });
  assert.deepEqual(p.refresh, []);
  assert.deepEqual(Object.keys(p.profiles), [A]);
});

test("planProfiles omits the avatar when none is stored", () => {
  const stored = new Map([[A, { id: A, name: "Ann", avatar: null, fetched_at: T }]]);
  assert.deepEqual(planProfiles({ ids: [A], stored, missed: new Set(), now: T }).profiles, { [A]: { name: "Ann" } });
});

test("mergeSteamResult: found ids are stored, missing ids become misses", () => {
  const players = [
    { steamid: A, personaname: "Ann", avatarfull: "https://x/a_full.jpg" },
    { steamid: C, personaname: "Not asked", avatarfull: "https://x/c_full.jpg" },
  ];
  const m = mergeSteamResult({ refresh: [A, B], players, now: T });
  assert.deepEqual(m.upserts, [{ id: A, name: "Ann", avatar: "https://x/a_full.jpg", fetched_at: T }]);
  assert.deepEqual(m.misses, [B]);
  assert.deepEqual(m.profiles, { [A]: { name: "Ann", avatar: "https://x/a_full.jpg" } });
});

test("mergeSteamResult: a Steam failure turns every refreshed id into a miss", () => {
  const m = mergeSteamResult({ refresh: [A, B], players: null, now: T });
  assert.deepEqual(m, { profiles: {}, upserts: [], misses: [A, B] });
});

test("mergeSteamResult skips malformed Steam entries", () => {
  const m = mergeSteamResult({ refresh: [A], players: [null, { steamid: A }], now: T });
  assert.deepEqual(m.misses, [A]);
  assert.deepEqual(m.upserts, []);
});

test("buildStaff keeps order and adds name and avatar where known", () => {
  const staff = buildStaff(
    [
      { id: A, grp: "superadmin" },
      { id: B, grp: "admin" },
      { id: C, grp: "admin" },
    ],
    { [A]: { name: "Ann", avatar: "https://x/a.jpg" }, [C]: { name: "Cid" } },
  );
  assert.deepEqual(staff, [
    { id: A, group: "superadmin", name: "Ann", avatar: "https://x/a.jpg" },
    { id: B, group: "admin" },
    { id: C, group: "admin", name: "Cid" },
  ]);
});
