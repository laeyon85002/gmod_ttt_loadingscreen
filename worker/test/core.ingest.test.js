import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_BODY_BYTES,
  isSteamId,
  parseIdList,
  parseIngest,
  parseBearer,
} from "../src/core/ingest.js";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";

function id(n) {
  return "765611980" + String(n).padStart(8, "0");
}

test("isSteamId accepts SteamID64 only", () => {
  assert.equal(isSteamId(A), true);
  assert.equal(isSteamId("76561190000000000"), true);
  assert.equal(isSteamId("7656119800000000"), false, "16 digits");
  assert.equal(isSteamId("765611980000000011"), false, "18 digits");
  assert.equal(isSteamId("86561198000000001"), false, "wrong prefix");
  assert.equal(isSteamId("7656119800000000a"), false);
  assert.equal(isSteamId(" " + A), false);
  assert.equal(isSteamId(76561198000000001), false, "number, not string");
  assert.equal(isSteamId(null), false);
});

test("parseIdList accepts 1 to 10 ids and drops duplicates", () => {
  assert.deepEqual(parseIdList(A), { ok: true, ids: [A] });
  assert.deepEqual(parseIdList(`${A},${B},${A}`), { ok: true, ids: [A, B] });
  const ten = Array.from({ length: 10 }, (_, i) => id(i));
  assert.deepEqual(parseIdList(ten.join(",")), { ok: true, ids: ten });
});

test("parseIdList rejects empty, too many and invalid ids", () => {
  const eleven = Array.from({ length: 11 }, (_, i) => id(i));
  for (const raw of [null, undefined, "", ",", `${A},`, `${A},,${B}`, `${A},123`, eleven.join(",")]) {
    assert.deepEqual(parseIdList(raw), { ok: false }, String(raw));
  }
});

test("parseBearer extracts the token", () => {
  assert.equal(parseBearer("Bearer abc"), "abc");
  assert.equal(parseBearer("bearer abc"), "abc");
  assert.equal(parseBearer("Bearer  abc "), "abc");
  assert.equal(parseBearer("Bearer "), null);
  assert.equal(parseBearer("Basic abc"), null);
  assert.equal(parseBearer(""), null);
  assert.equal(parseBearer(null), null);
});

function ok(body) {
  const r = parseIngest(JSON.stringify(body));
  assert.equal(r.ok, true, JSON.stringify(r));
  return r;
}

function bad(text) {
  const r = parseIngest(typeof text === "string" ? text : JSON.stringify(text));
  assert.equal(r.ok, false, "expected rejection: " + String(typeof text === "string" ? text : JSON.stringify(text)).slice(0, 80));
}

test("parseIngest accepts a valid report", () => {
  const r = ok({ players: [{ id: A, minutes: 5 }, { id: B, minutes: 60 }], staff: [{ id: C, group: "superadmin" }] });
  assert.deepEqual(r.players, [{ id: A, minutes: 5 }, { id: B, minutes: 60 }]);
  assert.deepEqual(r.staff, [{ id: C, group: "superadmin" }]);
});

test("parseIngest: missing staff keeps the staff list (null), empty staff clears it", () => {
  assert.equal(ok({ players: [] }).staff, null);
  assert.deepEqual(ok({ players: [], staff: [] }).staff, []);
});

test("parseIngest tolerates GMod JSON quirks: empty object as empty list, missing players", () => {
  assert.deepEqual(ok({ players: {}, staff: {} }), {
    ok: true,
    players: [],
    staff: [],
    stats: null,
    mapMinutes: null,
    weapons: null,
    online: null,
    maps: null,
    roles: null,
  });
  assert.deepEqual(ok({ staff: [{ id: A, group: "admin" }] }).players, []);
});

test("parseIngest sums duplicate ids up to 120 minutes", () => {
  const r = ok({ players: [{ id: A, minutes: 60 }, { id: B, minutes: 1 }, { id: A, minutes: 60 }] });
  assert.deepEqual(r.players, [{ id: A, minutes: 120 }, { id: B, minutes: 1 }]);
  bad({ players: [{ id: A, minutes: 60 }, { id: A, minutes: 60 }, { id: A, minutes: 1 }] });
});

test("parseIngest accepts 64 players and rejects 65", () => {
  const players = Array.from({ length: 64 }, (_, i) => ({ id: id(i), minutes: 1 }));
  assert.equal(ok({ players }).players.length, 64);
  bad({ players: [...players, { id: id(64), minutes: 1 }] });
});

test("parseIngest rejects minutes outside 1 to 60 and non-integers", () => {
  for (const minutes of [0, -1, 61, 1.5, "5", null, true]) {
    bad({ players: [{ id: A, minutes }] });
  }
  ok({ players: [{ id: A, minutes: 1 }] });
});

test("parseIngest rejects invalid ids and malformed entries", () => {
  bad({ players: [{ id: "123", minutes: 5 }] });
  bad({ players: [{ id: 76561198000000001, minutes: 5 }] });
  bad({ players: [{ minutes: 5 }] });
  bad({ players: [null] });
  bad({ players: [[A, 5]] });
  bad({ players: "x" });
  bad({ players: { a: 1 } });
});

test("parseIngest rejects invalid staff", () => {
  bad({ players: [], staff: [{ id: A, group: "Admin" }] });
  bad({ players: [], staff: [{ id: A, group: "a b" }] });
  bad({ players: [], staff: [{ id: A, group: "" }] });
  bad({ players: [], staff: [{ id: A, group: "a".repeat(33) }] });
  bad({ players: [], staff: [{ id: "x", group: "admin" }] });
  bad({ players: [], staff: [{ id: A }] });
  bad({ players: [], staff: [null] });
  bad({ players: [], staff: "admin" });
  bad({ players: [], staff: null });
  const staff = Array.from({ length: 33 }, (_, i) => ({ id: id(i), group: "admin" }));
  bad({ players: [], staff });
  assert.equal(ok({ players: [], staff: staff.slice(0, 32) }).staff.length, 32);
  assert.equal(ok({ players: [], staff: [{ id: A, group: "a".repeat(32) }] }).staff.length, 1);
});

test("parseIngest rejects non-JSON, non-object roots and oversize bodies", () => {
  bad("not json");
  bad("");
  bad("[]");
  bad("null");
  bad("5");
  const big = JSON.stringify({ players: [], pad: "x".repeat(MAX_BODY_BYTES) });
  bad(big);
});

test("parseIngest counts bytes, not characters", () => {
  assert.equal(MAX_BODY_BYTES, 128 * 1024);
  const base = JSON.stringify({ players: [], pad: "" });
  const fitting = JSON.stringify({ players: [], pad: "x".repeat(MAX_BODY_BYTES - base.length) });
  assert.equal(parseIngest(fitting).ok, true);
  // "ä" is two bytes in UTF-8: same character count, twice the bytes.
  const umlauts = JSON.stringify({ players: [], pad: "ä".repeat(MAX_BODY_BYTES - base.length) });
  assert.equal(parseIngest(umlauts).ok, false);
});
