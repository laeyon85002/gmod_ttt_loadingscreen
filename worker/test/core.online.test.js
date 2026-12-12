import { test } from "node:test";
import assert from "node:assert/strict";
import { ONLINE_STALE_MS, parseOnline, isOnlineFresh, buildOnline, EMPTY_ONLINE } from "../src/core/online.js";
import { MAX_ONLINE } from "../src/core/ingest.js";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";
const D = "76561198000000004";
const MIN = 60 * 1000;

function id(n) {
  return "765611980" + String(n).padStart(8, "0");
}

test("limits for online match the plan", () => {
  assert.equal(MAX_ONLINE, 64);
  assert.equal(ONLINE_STALE_MS, 15 * MIN);
});

test("parseOnline: {} and [] are empty; 64 ids valid, 65 invalid", () => {
  assert.deepEqual(parseOnline({}), []);
  assert.deepEqual(parseOnline([]), []);
  const ids = Array.from({ length: MAX_ONLINE }, (_, i) => id(i));
  assert.deepEqual(parseOnline(ids), ids);
  assert.equal(parseOnline([...ids, id(64)]), null);
});

test("parseOnline rejects duplicates, invalid ids and other shapes", () => {
  assert.equal(parseOnline([A, A]), null);
  assert.equal(parseOnline([A, "123"]), null);
  assert.equal(parseOnline([76561198000000001]), null);
  assert.equal(parseOnline([{ id: A }]), null);
  assert.equal(parseOnline("x"), null);
  assert.equal(parseOnline({ a: A }), null);
  assert.equal(parseOnline(null), null);
});

test("isOnlineFresh: 14:59 old is fresh, 15:00 is stale, missing is stale", () => {
  const now = Date.parse("2026-12-12T20:00:00Z");
  assert.equal(isOnlineFresh(now - 15 * MIN + 1000, now), true);
  assert.equal(isOnlineFresh(now - 15 * MIN, now), false);
  assert.equal(isOnlineFresh(now, now), true);
  assert.equal(isOnlineFresh(null, now), false);
  assert.equal(isOnlineFresh(undefined, now), false);
  assert.equal(isOnlineFresh(Number.NaN, now), false);
});

test("buildOnline: count includes ids without profile; no ids in the answer", () => {
  const out = buildOnline(
    [
      { id: A, staff: 0 },
      { id: B, staff: 1 },
      { id: C, staff: 0 },
    ],
    { [A]: { name: "ann", avatar: "https://a/a_full.jpg" }, [B]: { name: "Zed" } },
  );
  assert.equal(out.count, 3);
  assert.deepEqual(out.players, [
    { name: "Zed", staff: true },
    { name: "ann", avatar: "https://a/a_full.jpg", staff: false },
  ]);
  assert.ok(!JSON.stringify(out).includes("7656119"));
});

test("buildOnline sorts staff first, then by name ignoring case", () => {
  const rows = [A, B, C, D].map((id, i) => ({ id, staff: i === 3 ? 1 : 0 }));
  const profiles = { [A]: { name: "bob" }, [B]: { name: "Alice" }, [C]: { name: "carl" }, [D]: { name: "zoe" } };
  assert.deepEqual(
    buildOnline(rows, profiles).players.map((p) => p.name),
    ["zoe", "Alice", "bob", "carl"],
  );
});

test("EMPTY_ONLINE is the answer for a stale list", () => {
  assert.deepEqual(EMPTY_ONLINE, { players: [], count: 0 });
  assert.ok(Object.isFrozen(EMPTY_ONLINE));
});
