import { test } from "node:test";
import assert from "node:assert/strict";
import { diffIds, diffMap, changedEntries } from "../src/core/diff.js";

const A = "76561198000000001";
const B = "76561198000000002";
const C = "76561198000000003";

test("diffIds: equal lists give nothing", () => {
  assert.deepEqual(diffIds([A, B], [B, A]), { add: [], remove: [] });
  assert.deepEqual(diffIds([], []), { add: [], remove: [] });
});

test("diffIds: arrivals, departures, all new, all gone", () => {
  assert.deepEqual(diffIds([A, B], [B, C]), { add: [C], remove: [A] });
  assert.deepEqual(diffIds([], [A, B]), { add: [A, B], remove: [] });
  assert.deepEqual(diffIds([A, B], []), { add: [], remove: [A, B] });
  assert.deepEqual(diffIds([A], [B, C]), { add: [B, C], remove: [A] });
});

test("diffMap: new, changed, removed and unchanged entries", () => {
  const current = new Map([
    ["ttt_a", "A"],
    ["ttt_b", "B"],
    ["ttt_c", "C"],
  ]);
  const next = new Map([
    ["ttt_a", "A"],
    ["ttt_b", "Bee"],
    ["ttt_d", "D"],
  ]);
  assert.deepEqual(diffMap(current, next), {
    upsert: [
      ["ttt_b", "Bee"],
      ["ttt_d", "D"],
    ],
    remove: ["ttt_c"],
  });
  assert.deepEqual(diffMap(current, new Map(current)), { upsert: [], remove: [] });
  assert.deepEqual(diffMap(current, new Map()), { upsert: [], remove: ["ttt_a", "ttt_b", "ttt_c"] });
});

test("changedEntries: only new or changed, never removals", () => {
  const current = new Map([
    ["w1", "One"],
    ["w2", "Two"],
  ]);
  assert.deepEqual(
    changedEntries(
      current,
      new Map([
        ["w1", "One"],
        ["w2", "Zwei"],
        ["w3", "Three"],
      ]),
    ),
    [
      ["w2", "Zwei"],
      ["w3", "Three"],
    ],
  );
  assert.deepEqual(changedEntries(current, new Map([["w1", "One"]])), []);
});
