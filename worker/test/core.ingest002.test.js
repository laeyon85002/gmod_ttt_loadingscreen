// Spec 002: optional players, new report fields, all-or-nothing, write plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BODY_BYTES, parseIngest, ingestReads, planIngest } from "../src/core/ingest.js";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";
const NOW = Date.parse("2026-12-12T19:00:00Z");
const ZERO = { firstDeaths: 0, deathsFall: 0, deathsDrown: 0, deathsBlast: 0, deathsCrowbar: 0, teamkills: 0, distanceM: 0 };

function ok(body) {
  const r = parseIngest(JSON.stringify(body));
  assert.equal(r.ok, true, JSON.stringify(body).slice(0, 120));
  return r;
}

function bad(body) {
  const r = parseIngest(typeof body === "string" ? body : JSON.stringify(body));
  assert.equal(r.ok, false, "expected rejection: " + JSON.stringify(body).slice(0, 120));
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
  mapMinutes: [{ map: "ttt_talsperre", minutes: 80 }],
  weapons: [{ class: "weapon_ttt_m16", name: "M16" }],
  online: [A, B],
  maps: [{ name: "ttt_talsperre", displayName: "Talsperre" }],
};

test("parseIngest accepts the full example of the plan", () => {
  const r = ok(FULL);
  assert.deepEqual(r.players, [{ id: A, minutes: 5 }]);
  assert.equal(r.stats.length, 1);
  assert.deepEqual(r.mapMinutes, [{ map: "ttt_talsperre", minutes: 80 }]);
  assert.deepEqual(r.weapons, [{ class: "weapon_ttt_m16", name: "M16" }]);
  assert.deepEqual(r.online, [A, B]);
  assert.deepEqual(r.maps, [{ name: "ttt_talsperre", displayName: "Talsperre" }]);
});

test("parseIngest: players optional; each new field alone is a valid report", () => {
  assert.deepEqual(ok({}).players, []);
  assert.deepEqual(ok({ online: [A] }).online, [A]);
  assert.equal(ok({ maps: [{ name: "ttt_x", displayName: "X" }] }).maps.length, 1);
  assert.equal(ok({ stats: [{ id: A, teamkills: 1 }] }).stats.length, 1);
  assert.equal(ok({ weapons: [{ class: "w", name: "W" }] }).weapons.length, 1);
  assert.equal(ok({ mapMinutes: [{ map: "ttt_x", minutes: 1 }] }).mapMinutes.length, 1);
  const empty = ok({});
  for (const k of ["stats", "mapMinutes", "weapons", "online", "maps"]) assert.equal(empty[k], null, k);
});

test("parseIngest: {} counts as an empty list for every list", () => {
  const r = ok({ players: {}, staff: {}, stats: {}, mapMinutes: {}, weapons: {}, online: {}, maps: {} });
  for (const k of ["players", "staff", "stats", "mapMinutes", "weapons", "online", "maps"]) assert.deepEqual(r[k], [], k);
  assert.deepEqual(ok({ stats: [{ id: A, weaponHits: {} }] }).stats[0].weaponHits, []);
});

test("parseIngest: one invalid part rejects the whole report, valid players included", () => {
  const parts = [
    { stats: [{ id: A, teamkills: -1 }] },
    { mapMinutes: [{ map: "ttt x", minutes: 1 }] },
    { weapons: [{ class: "w", name: "" }] },
    { online: [A, A] },
    { maps: [{ name: "ttt_x", displayName: "a\u0000" }] },
    { maps: [{ name: "TTT_X", displayName: "X" }, { name: "ttt_x", displayName: "Y" }] },
    { stats: null },
    { online: null },
    { maps: "x" },
  ];
  for (const p of parts) bad({ players: [{ id: A, minutes: 5 }], ...p });
});

test("parseIngest: 128 KB is the limit, counted in bytes", () => {
  const base = JSON.stringify({ pad: "" });
  assert.equal(parseIngest(JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES - base.length) })).ok, true);
  bad(JSON.stringify({ pad: "x".repeat(MAX_BODY_BYTES - base.length + 1) }));
});

test("parseIngest: a format 001 report gives null for every new field", () => {
  const r = ok({ players: [{ id: A, minutes: 5 }], staff: [{ id: B, group: "admin" }] });
  assert.deepEqual(r, {
    ok: true,
    players: [{ id: A, minutes: 5 }],
    staff: [{ id: B, group: "admin" }],
    stats: null,
    mapMinutes: null,
    weapons: null,
    online: null,
    maps: null,
    roles: null,
  });
});

// ---- what to read before writing ----

test("ingestReads: only for reported fields, weapons only the reported classes", () => {
  assert.deepEqual(ingestReads(ok({ players: [{ id: A, minutes: 5 }] })), { online: false, maps: false, roles: false, weaponClasses: [] });
  assert.deepEqual(ingestReads(ok(FULL)), { online: true, maps: true, roles: false, weaponClasses: ["weapon_ttt_m16"] });
  assert.deepEqual(ingestReads(ok({ online: {}, weapons: {} })), { online: true, maps: false, roles: false, weaponClasses: [] });
});

// ---- write plan ----

const EMPTY_STATE = { onlineIds: [], maps: new Map(), weaponNames: new Map() };

test("planIngest: format 001 report keeps day, players and staff; nothing else", () => {
  const p = planIngest(ok({ players: [{ id: A, minutes: 5 }], staff: [{ id: B, group: "admin" }] }), {
    today: "2026-12-12",
    now: NOW,
    ...EMPTY_STATE,
  });
  assert.deepEqual(p, {
    today: "2026-12-12",
    month: "2026-12",
    players: [{ id: A, minutes: 5, ...ZERO }],
    staff: [{ id: B, group: "admin" }],
    weaponHits: [],
    mapMinutes: [],
    weapons: [],
    online: null,
    maps: null,
    roles: null,
  });
});

test("planIngest: players and stats of one id merge; stats-only id gets 0 minutes", () => {
  const p = planIngest(ok({ players: [{ id: A, minutes: 5 }], stats: [{ id: A, teamkills: 2 }, { id: B, deathsFall: 1 }] }), {
    today: "2026-12-12",
    now: NOW,
    ...EMPTY_STATE,
  });
  assert.deepEqual(p.players, [
    { id: A, minutes: 5, ...ZERO, teamkills: 2 },
    { id: B, minutes: 0, ...ZERO, deathsFall: 1 },
  ]);
});

test("planIngest: online diff against the current list; always stamps online_at", () => {
  const plan = (online, onlineIds) => planIngest(ok({ online }), { today: "2026-12-12", now: NOW, ...EMPTY_STATE, onlineIds }).online;
  assert.deepEqual(plan([A, B], [B, A]), { add: [], remove: [], at: NOW });
  assert.deepEqual(plan([A, B, C], [A, B]), { add: [C], remove: [], at: NOW });
  assert.deepEqual(plan([A], [A, B]), { add: [], remove: [B], at: NOW });
  assert.deepEqual(plan([A, B], []), { add: [A, B], remove: [], at: NOW });
  assert.deepEqual(plan({}, [A, B]), { add: [], remove: [A, B], at: NOW });
});

test("planIngest: maps diff (new, renamed, removed, unchanged); maps {} removes all", () => {
  const maps = new Map([
    ["ttt_a", "A"],
    ["ttt_b", "B"],
    ["ttt_c", "C"],
  ]);
  const p = planIngest(
    ok({
      maps: [
        { name: "TTT_A", displayName: "A" },
        { name: "ttt_b", displayName: "Bee" },
        { name: "ttt_d", displayName: "D" },
      ],
    }),
    { today: "2026-12-12", now: NOW, ...EMPTY_STATE, maps },
  );
  assert.deepEqual(p.maps, {
    upsert: [
      { name: "ttt_b", displayName: "Bee" },
      { name: "ttt_d", displayName: "D" },
    ],
    remove: ["ttt_c"],
  });
  const none = planIngest(ok({ maps: {} }), { today: "2026-12-12", now: NOW, ...EMPTY_STATE, maps });
  assert.deepEqual(none.maps, { upsert: [], remove: ["ttt_a", "ttt_b", "ttt_c"] });
});

test("planIngest: weapons only added or changed; unchanged name gives nothing", () => {
  const weaponNames = new Map([
    ["w1", "One"],
    ["w2", "Two"],
  ]);
  const p = planIngest(
    ok({
      weapons: [
        { class: "w1", name: "One" },
        { class: "w2", name: "Zwei" },
        { class: "w3", name: "Three" },
      ],
    }),
    { today: "2026-12-12", now: NOW, ...EMPTY_STATE, weaponNames },
  );
  assert.deepEqual(p.weapons, [
    { class: "w2", name: "Zwei" },
    { class: "w3", name: "Three" },
  ]);
});

test("planIngest: hits per id and class, map minutes booked on the Berlin month", () => {
  const p = planIngest(
    ok({
      stats: [{ id: A, weaponHits: [{ class: "w1", hits: 3 }] }],
      mapMinutes: [{ map: "TTT_X", minutes: 4 }],
    }),
    { today: "2026-12-01", now: Date.parse("2026-11-30T23:30:00Z"), ...EMPTY_STATE },
  );
  assert.deepEqual(p.weaponHits, [{ id: A, class: "w1", hits: 3 }]);
  assert.deepEqual(p.mapMinutes, [{ map: "ttt_x", minutes: 4 }]);
  assert.equal(p.month, "2026-12");
});
