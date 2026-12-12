// Spec 005: role list of a report, canonical stored text, answer of /v1/roles. Pure core.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_BODY_BYTES,
  MAX_ROLES,
  MAX_ROLE_LABEL_CHARS,
  MAX_MODE_CHARS,
  ROLE_NAME_PATTERN,
  ROLE_TEAM_PATTERN,
  parseIngest,
  ingestReads,
  planIngest,
} from "../src/core/ingest.js";
import { parseRoles, canonicalRoles, buildRolesAnswer, EMPTY_ROLES } from "../src/core/roles.js";

const A = "76561198000000001";
const NOW = Date.parse("2026-12-12T19:00:00Z");
const STATE = { today: "2026-12-12", now: NOW, onlineIds: [], maps: new Map(), weaponNames: new Map() };

// The example of plan.md, "POST /v1/ingest".
const EXAMPLE = {
  mode: "TTT2",
  list: [
    { name: "innocent", team: "innocents", de: "Unschuldiger", en: "Innocent", color: [80, 173, 59] },
    { name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [245, 48, 155] },
    { name: "serialkiller", team: "serialkillers", color: [49, 105, 109] },
  ],
};

const entry = (over = {}) => ({ name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [245, 48, 155], ...over });
const withEntry = (over) => ({ mode: "TTT2", list: [entry(over)] });
const ok = (value) => {
  const r = parseRoles(value);
  assert.notEqual(r, null, "expected valid: " + JSON.stringify(value).slice(0, 160));
  return r;
};
const bad = (value) => assert.equal(parseRoles(value), null, "expected rejection: " + JSON.stringify(value).slice(0, 160));

// 32 code points with umlauts and emoji (an emoji is two UTF-16 units but one code point).
const LABEL_32 = "Ä".repeat(16) + "😀".repeat(16);
const LABEL_33 = LABEL_32 + "ü";

test("limits of spec 005 are the values of the plan", () => {
  assert.equal(MAX_ROLES, 64);
  assert.equal(MAX_ROLE_LABEL_CHARS, 32);
  assert.equal(MAX_MODE_CHARS, 16);
  assert.equal(ROLE_NAME_PATTERN.test("a".repeat(32)), true);
  assert.equal(ROLE_NAME_PATTERN.test("a".repeat(33)), false);
  assert.equal(ROLE_TEAM_PATTERN.test("a".repeat(32)), true);
  assert.equal(ROLE_TEAM_PATTERN.test("a".repeat(33)), false);
});

test("parseRoles: the plan's example gives { mode, roles } sorted by name, list read from `list`", () => {
  const r = ok({ ...EXAMPLE, list: [...EXAMPLE.list].reverse() });
  assert.equal(r.mode, "TTT2");
  assert.deepEqual(
    r.roles.map((x) => x.name),
    ["innocent", "jester", "serialkiller"],
  );
  assert.deepEqual(r.roles[2], { name: "serialkiller", team: "serialkillers", color: [49, 105, 109] });
  assert.equal("list" in r, false);
});

test("parseRoles: each limit just inside is valid, just outside is rejected", () => {
  const many = (n) => ({ mode: "TTT2", list: Array.from({ length: n }, (_, i) => entry({ name: "r" + i })) });
  assert.equal(ok(many(MAX_ROLES)).roles.length, MAX_ROLES);
  bad(many(MAX_ROLES + 1));
  ok(withEntry({ name: "a".repeat(32) }));
  bad(withEntry({ name: "a".repeat(33) }));
  ok(withEntry({ team: "t".repeat(32) }));
  bad(withEntry({ team: "t".repeat(33) }));
  for (const key of ["de", "en"]) {
    assert.equal(ok(withEntry({ [key]: LABEL_32 })).roles[0][key], LABEL_32);
    bad(withEntry({ [key]: LABEL_33 }));
  }
  assert.equal(ok({ ...EXAMPLE, mode: "M".repeat(MAX_MODE_CHARS) }).mode, "M".repeat(16));
  bad({ ...EXAMPLE, mode: "M".repeat(MAX_MODE_CHARS + 1) });
});

test("parseRoles: broken colors are rejected", () => {
  for (const color of [[1, 2], [1, 2, 3, 4], [256, 0, 0], [-1, 0, 0], [1.5, 0, 0], ["255", 0, 0], [null, 0, 0], null, { r: 1, g: 2, b: 3 }, "rgb(1,2,3)", undefined]) {
    bad(withEntry({ color }));
  }
  assert.deepEqual(ok(withEntry({ color: [0, 255, 7] })).roles[0].color, [0, 255, 7]);
});

test("parseRoles: foreign characters in name, team, de and en are rejected", () => {
  for (const name of ["Jester", "a-b", "a.b", "a b", "jäster", "", 5, null, undefined]) bad(withEntry({ name }));
  for (const team of ["Jesters", "a-b", "a.b", "a b", "jästers"]) bad(withEntry({ team }));
  for (const de of ["a\u0001", "a\u007f", "a\u0085", "a‮", "a⁦", "a\ud800", "\udc00a", "   ", "", 5, null]) {
    bad(withEntry({ de }));
    bad(withEntry({ en: de }));
  }
  assert.equal(ok(withEntry({ de: "  Narr  " })).roles[0].de, "Narr", "trimmed like every name");
});

test("parseRoles: team missing is valid and not stored; empty, number, null rejected; nones and own teams valid", () => {
  const e = entry();
  delete e.team;
  const r = ok({ mode: "TTT2", list: [e] });
  assert.equal("team" in r.roles[0], false);
  for (const team of ["", 5, null, true, ["x"]]) bad(withEntry({ team }));
  for (const team of ["nones", "jesters", "innocents", "traitors", "serialkillers"]) {
    assert.equal(ok(withEntry({ team })).roles[0].team, team);
  }
});

test("parseRoles: de and en are optional", () => {
  const e = entry();
  delete e.de;
  delete e.en;
  assert.deepEqual(ok({ mode: "TTT2", list: [e] }).roles[0], { name: "jester", team: "jesters", color: [245, 48, 155] });
});

test("parseRoles: duplicates, wrong shapes, missing mode and the field name `roles` instead of `list`", () => {
  bad({ mode: "TTT2", list: [entry(), entry({ de: "Anders" })] });
  for (const v of [[], null, "TTT2", 5, {}, { mode: "TTT2" }, { list: [] }, { mode: "", list: [] }, { mode: "   ", list: [] }]) bad(v);
  bad({ mode: 5, list: [] });
  bad({ mode: "TTT2", roles: [entry()] });
  bad({ mode: "TTT2", list: "jester" });
  bad({ mode: "TTT2", list: [null] });
  bad({ mode: "TTT2", list: [[1, 2, 3]] });
  assert.deepEqual(ok({ mode: "TTT2", list: {} }), { mode: "TTT2", roles: [] }, "{} from util.TableToJSON is an empty list");
  assert.deepEqual(ok({ mode: "TTT2", list: [] }), { mode: "TTT2", roles: [] });
});

test("parseRoles: unknown keys in roles and in entries are dropped", () => {
  const r = ok({ mode: "TTT2", version: 3, list: [entry({ icon: "x", color: [1, 2, 3], extra: { a: 1 } })] });
  assert.deepEqual(r, { mode: "TTT2", roles: [{ name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [1, 2, 3] }] });
});

test("canonicalRoles: fixed text, keys name, team, de, en, color, missing ones left out, sorted by name", () => {
  const parsed = ok({
    mode: "TTT2",
    list: [
      { color: [1, 2, 3], en: "E", de: "D", team: "t", name: "b", x: 1 },
      { name: "a", color: [0, 0, 0] },
      { de: "Nur", name: "c", color: [9, 9, 9] },
    ],
  });
  assert.equal(
    canonicalRoles(parsed),
    '{"mode":"TTT2","roles":[{"name":"a","color":[0,0,0]},{"name":"b","team":"t","de":"D","en":"E","color":[1,2,3]},' +
      '{"name":"c","de":"Nur","color":[9,9,9]}]}',
  );
});

test("canonicalRoles: same list in another order gives the same text", () => {
  const a = canonicalRoles(ok(EXAMPLE));
  const b = canonicalRoles(ok({ ...EXAMPLE, list: [EXAMPLE.list[2], EXAMPLE.list[0], EXAMPLE.list[1]] }));
  assert.equal(a, b);
});

test("buildRolesAnswer: stored text -> answer; empty for null, unreadable or invalid values", () => {
  const stored = canonicalRoles(ok(EXAMPLE));
  assert.deepEqual(buildRolesAnswer(stored), JSON.parse(stored));
  assert.deepEqual(buildRolesAnswer('{"mode":"TTT2","roles":[]}'), { mode: "TTT2", roles: [] });
  for (const text of [
    null,
    undefined,
    5,
    "",
    "not json",
    "[]",
    '"x"',
    "null",
    "{}",
    '{"mode":"TTT2","list":[]}',
    '{"mode":"TTT2","roles":[{"name":"a","team":"A B","color":[0,0,0]}]}',
    '{"mode":"TTT2","roles":[{"name":"a","color":[0,0,300]}]}',
    '{"mode":"TTT2","roles":[{"name":"a","color":[0,0,0]},{"name":"a","color":[0,0,0]}]}',
    '{"mode":"","roles":[]}',
  ]) {
    assert.deepEqual(buildRolesAnswer(text), { mode: null, roles: [] }, String(text));
  }
  assert.deepEqual(EMPTY_ROLES, { mode: null, roles: [] });
  assert.ok(Object.isFrozen(EMPTY_ROLES));
});

// ---- through the ingest core ----

test("parseIngest: roles is an optional field; missing -> null, invalid -> whole report rejected", () => {
  const old = parseIngest(JSON.stringify({ players: [{ id: A, minutes: 5 }] }));
  assert.equal(old.ok, true);
  assert.equal(old.roles, null);
  const only = parseIngest(JSON.stringify({ roles: EXAMPLE }));
  assert.equal(only.ok, true);
  assert.deepEqual(only.players, []);
  assert.equal(only.roles.roles.length, 3);
  for (const roles of [[], null, "x", {}, { ...EXAMPLE, list: undefined, roles: EXAMPLE.list }]) {
    assert.equal(parseIngest(JSON.stringify({ players: [{ id: A, minutes: 5 }], roles })).ok, false, JSON.stringify(roles));
  }
});

test("ingestReads: stored roles are read only when roles were reported", () => {
  assert.equal(ingestReads(parseIngest(JSON.stringify({ players: [{ id: A, minutes: 5 }] }))).roles, false);
  assert.equal(ingestReads(parseIngest(JSON.stringify({ roles: EXAMPLE }))).roles, true);
});

test("planIngest: roles is the canonical text when it differs from the stored one, else null", () => {
  const report = parseIngest(JSON.stringify({ roles: EXAMPLE }));
  const text = canonicalRoles(report.roles);
  assert.equal(planIngest(report, STATE).roles, text, "nothing stored");
  assert.equal(planIngest(report, { ...STATE, storedRoles: null }).roles, text);
  assert.equal(planIngest(report, { ...STATE, storedRoles: text }).roles, null, "same state: no write");
  const reordered = parseIngest(JSON.stringify({ roles: { ...EXAMPLE, list: [...EXAMPLE.list].reverse() } }));
  assert.equal(planIngest(reordered, { ...STATE, storedRoles: text }).roles, null, "order has no meaning");
  const teamOnly = parseIngest(
    JSON.stringify({ roles: { ...EXAMPLE, list: [{ ...EXAMPLE.list[0], team: "nones" }, ...EXAMPLE.list.slice(1)] } }),
  );
  assert.notEqual(planIngest(teamOnly, { ...STATE, storedRoles: text }).roles, null, "a team change is written");
  const old = parseIngest(JSON.stringify({ players: [{ id: A, minutes: 5 }] }));
  assert.equal(planIngest(old, { ...STATE, storedRoles: text }).roles, null, "not reported: keep");
  assert.deepEqual(planIngest(report, STATE).players, [], "a roles-only report books no minutes");
});

test("largest roles report stays far below the body limit", () => {
  const list = Array.from({ length: MAX_ROLES }, (_, i) => ({
    name: String(i).padStart(2, "0") + "n".repeat(30),
    team: String(i).padStart(2, "0") + "t".repeat(30),
    de: LABEL_32,
    en: LABEL_32,
    color: [255, 255, 255],
  }));
  const text = JSON.stringify({ roles: { mode: "M".repeat(16), list } });
  assert.ok(new TextEncoder().encode(text).length < MAX_BODY_BYTES / 2, String(text.length));
  const r = parseIngest(text);
  assert.equal(r.ok, true);
  assert.equal(r.roles.roles.length, MAX_ROLES);
});
