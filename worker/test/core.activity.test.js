import { test } from "node:test";
import assert from "node:assert/strict";
import { HISTORY_DAYS, buildActivity, historyStart } from "../src/core/activity.js";

test("historyStart is the oldest day of the window", () => {
  assert.equal(historyStart("2026-12-11"), "2026-11-14");
});

test("unknown player: zero total, no last seen, 28 zeros", () => {
  const a = buildActivity({ today: "2026-12-11", player: null, rows: [] });
  assert.deepEqual(a, {
    totalMinutes: 0,
    lastSeen: null,
    days: new Array(28).fill(0),
    stats: {
      firstDeaths: 0,
      deathsFall: 0,
      deathsDrown: 0,
      deathsBlast: 0,
      deathsCrowbar: 0,
      teamkills: 0,
      distanceM: 0,
      favoriteWeapon: null,
    },
  });
});

test("activity carries the counters and the favorite weapon (spec 002)", () => {
  const a = buildActivity({
    today: "2026-12-11",
    player: { total_minutes: 5, last_seen: "2026-12-11", first_deaths: 2, teamkills: 1, distance_m: 900 },
    rows: [],
    favorite: { class: "weapon_ttt_m16", name: "M16", hits: 4 },
  });
  assert.equal(a.stats.firstDeaths, 2);
  assert.equal(a.stats.teamkills, 1);
  assert.equal(a.stats.distanceM, 900);
  assert.equal(a.stats.deathsFall, 0);
  assert.deepEqual(a.stats.favoriteWeapon, { class: "weapon_ttt_m16", name: "M16", hits: 4 });
  assert.equal(HISTORY_DAYS, 28);
});

test("history fills gaps with zeros and puts today last", () => {
  const a = buildActivity({
    today: "2026-12-11",
    player: { total_minutes: 2520, last_seen: "2026-12-09" },
    rows: [
      { day: "2026-11-14", minutes: 7 },
      { day: "2026-12-09", minutes: 90 },
      { day: "2026-12-11", minutes: 5 },
    ],
  });
  assert.equal(a.totalMinutes, 2520);
  assert.equal(a.lastSeen, "2026-12-09");
  assert.equal(a.days.length, 28);
  assert.equal(a.days[0], 7, "2026-11-14 is the oldest day of the window");
  assert.equal(a.days[25], 90);
  assert.equal(a.days[27], 5);
  assert.equal(a.days.reduce((s, m) => s + m, 0), 102);
});

test("rows outside the window are ignored", () => {
  const a = buildActivity({
    today: "2026-12-11",
    player: { total_minutes: 30, last_seen: "2026-12-12" },
    rows: [
      { day: "2026-11-13", minutes: 10 },
      { day: "2026-12-12", minutes: 20 },
    ],
  });
  assert.deepEqual(a.days, new Array(28).fill(0));
  assert.equal(a.totalMinutes, 30);
});

test("missing or broken player fields fall back to zero and null", () => {
  const a = buildActivity({ today: "2026-12-11", player: { total_minutes: null, last_seen: "" }, rows: [] });
  assert.equal(a.totalMinutes, 0);
  assert.equal(a.lastSeen, null);
});
