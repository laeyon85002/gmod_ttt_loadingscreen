import { test } from "node:test";
import assert from "node:assert/strict";
import { berlinMonth, buildFacts } from "../src/core/facts.js";

const TOTALS = {
  players: 214,
  minutes: 386400,
  first_deaths: 2210,
  deaths_fall: 1204,
  deaths_drown: 88,
  deaths_blast: 431,
  deaths_crowbar: 157,
  teamkills: 302,
  distance_m: 9120000,
};

test("berlinMonth switches at Berlin midnight, not UTC", () => {
  // 2026-11-30 23:30 UTC is already 2026-12-01 00:30 in Berlin (winter time, UTC+1).
  assert.equal(berlinMonth(Date.parse("2026-11-30T22:59:00Z")), "2026-11");
  assert.equal(berlinMonth(Date.parse("2026-11-30T23:00:00Z")), "2026-12");
  // Summer time (UTC+2): 2026-06-30 22:00 UTC is 2026-07-01 00:00 in Berlin.
  assert.equal(berlinMonth(Date.parse("2026-06-30T21:59:00Z")), "2026-06");
  assert.equal(berlinMonth(Date.parse("2026-06-30T22:00:00Z")), "2026-07");
});

test("buildFacts: totals, top map with display name, top weapon with name", () => {
  const f = buildFacts({
    totals: TOTALS,
    topMap: { map: "ttt_nuketown", minutes: 9120, display_name: "Nuketown" },
    topWeapon: { class: "weapon_ttt_m16", hits: 18800, name: "M16" },
    month: "2026-12",
  });
  assert.deepEqual(f, {
    totals: {
      players: 214,
      minutes: 386400,
      firstDeaths: 2210,
      deathsFall: 1204,
      deathsDrown: 88,
      deathsBlast: 431,
      deathsCrowbar: 157,
      teamkills: 302,
      distanceM: 9120000,
    },
    topMap: { month: "2026-12", name: "ttt_nuketown", displayName: "Nuketown", minutes: 9120 },
    topWeapon: { class: "weapon_ttt_m16", name: "M16", hits: 18800 },
  });
});

test("buildFacts: top map and top weapon without names carry null", () => {
  const f = buildFacts({
    totals: TOTALS,
    topMap: { map: "ttt_x", minutes: 3, display_name: null },
    topWeapon: { class: "weapon_x", hits: 2, name: null },
    month: "2026-12",
  });
  assert.equal(f.topMap.displayName, null);
  assert.equal(f.topWeapon.name, null);
});

test("buildFacts without data: zeros and nulls", () => {
  const f = buildFacts({
    totals: { players: 0, minutes: null, first_deaths: null },
    topMap: null,
    topWeapon: null,
    month: "2026-12",
  });
  assert.deepEqual(f, {
    totals: {
      players: 0,
      minutes: 0,
      firstDeaths: 0,
      deathsFall: 0,
      deathsDrown: 0,
      deathsBlast: 0,
      deathsCrowbar: 0,
      teamkills: 0,
      distanceM: 0,
    },
    topMap: null,
    topWeapon: null,
  });
  assert.deepEqual(buildFacts({ totals: null, topMap: null, topWeapon: null, month: "2026-12" }).totals.players, 0);
});
