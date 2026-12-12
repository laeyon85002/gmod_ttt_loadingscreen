import { test } from "node:test";
import assert from "node:assert/strict";
import { validName, isWeaponClass, normalizeMapName, parseMapPath, parseMaps } from "../src/core/names.js";
import { MAX_MAPS, MAX_DISPLAY_NAME_CHARS, MAX_WEAPON_NAME_CHARS } from "../src/core/ingest.js";

test("limits for names match the plan table", () => {
  assert.equal(MAX_MAPS, 256);
  assert.equal(MAX_DISPLAY_NAME_CHARS, 64);
  assert.equal(MAX_WEAPON_NAME_CHARS, 48);
});

test("validName trims and accepts 1 to max code points", () => {
  assert.equal(validName("Talsperre", 64), "Talsperre");
  assert.equal(validName("  Talsperre \t", 64), "Talsperre");
  assert.equal(validName("x".repeat(64), 64), "x".repeat(64));
  assert.equal(validName("x".repeat(65), 64), null);
  assert.equal(validName("  " + "x".repeat(64) + "  ", 64), "x".repeat(64), "trimmed before counting");
});

test("validName rejects empty, blank and non-strings", () => {
  for (const v of ["", "   ", "\t", null, undefined, 5, {}, []]) assert.equal(validName(v, 64), null, JSON.stringify(v));
});

test("validName counts code points: umlauts and emoji are one character each", () => {
  assert.equal(validName("Ä".repeat(48), 48), "Ä".repeat(48));
  assert.equal(validName("Ä".repeat(49), 48), null);
  assert.equal(validName("🎯".repeat(48), 48), "🎯".repeat(48), "48 emoji are 96 UTF-16 units");
  assert.equal(validName("🎯".repeat(49), 48), null);
  assert.equal(validName("Müllhalde 🗑", 64), "Müllhalde 🗑");
});

test("validName rejects control characters, bidi controls and lone surrogates", () => {
  const bad = [
    "a\u0000b",
    "a\u001fb",
    "a\nb",
    "a\u007fb",
    "a\u0080b",
    "a\u009fb",
    "a‪b",
    "a‮b",
    "a⁦b",
    "a⁩b",
    "a\ud800b",
    "a\udc00b",
    "a\ud800",
  ];
  for (const v of bad) assert.equal(validName(v, 64), null, JSON.stringify(v));
  assert.equal(validName("a b", 64), "a b", "no-break space is no control character");
  assert.equal(validName("a b", 64), null, "paragraph separator is rejected since the 005 review");
});

test("validName from JSON: an escaped lone surrogate is rejected", () => {
  const parsed = JSON.parse('{"n":"x\\ud800"}').n;
  assert.equal(validName(parsed, 64), null);
});

test("isWeaponClass follows ^[A-Za-z0-9_]{1,64}$", () => {
  assert.equal(isWeaponClass("weapon_ttt_m16"), true);
  assert.equal(isWeaponClass("A".repeat(64)), true);
  for (const v of ["", "A".repeat(65), "weapon-x", "weapon.x", "weapon x", "wäffe", null, 5]) {
    assert.equal(isWeaponClass(v), false, String(v));
  }
});

test("normalizeMapName lower-cases valid names and rejects others", () => {
  assert.equal(normalizeMapName("TTT_Talsperre"), "ttt_talsperre");
  assert.equal(normalizeMapName("gm_con-struct.v2"), "gm_con-struct.v2");
  assert.equal(normalizeMapName("a".repeat(64)), "a".repeat(64));
  for (const v of ["", "a".repeat(65), "ttt talsperre", "ttt/x", "ttt_ä", null, 3]) {
    assert.equal(normalizeMapName(v), null, String(v));
  }
});

test("parseMapPath decodes, checks the pattern and lower-cases", () => {
  assert.equal(parseMapPath("ttt_talsperre"), "ttt_talsperre");
  assert.equal(parseMapPath("TTT_Talsperre"), "ttt_talsperre");
  assert.equal(parseMapPath("ttt%5Ftalsperre"), "ttt_talsperre");
  assert.equal(parseMapPath("ttt%20x"), null);
  assert.equal(parseMapPath("ttt%2Fx"), null);
  assert.equal(parseMapPath("%E0%A4%A"), null, "broken escape");
  assert.equal(parseMapPath("a".repeat(65)), null);
});

test("parseMaps accepts {} and up to 256 entries, rejects 257", () => {
  assert.deepEqual(parseMaps({}), []);
  assert.deepEqual(parseMaps([]), []);
  const maps = Array.from({ length: MAX_MAPS }, (_, i) => ({ name: "ttt_m" + i, displayName: "Map " + i }));
  assert.equal(parseMaps(maps).length, 256);
  assert.equal(parseMaps([...maps, { name: "ttt_more", displayName: "More" }]), null);
});

test("parseMaps lower-cases names, trims display names and rejects duplicates after lower-casing", () => {
  assert.deepEqual(parseMaps([{ name: "TTT_Talsperre", displayName: " Talsperre " }]), [
    { name: "ttt_talsperre", displayName: "Talsperre" },
  ]);
  assert.equal(
    parseMaps([
      { name: "TTT_X", displayName: "X" },
      { name: "ttt_x", displayName: "Y" },
    ]),
    null,
  );
});

test("parseMaps rejects invalid entries", () => {
  const bad = [
    [{ name: "ttt x", displayName: "X" }],
    [{ name: "ttt_x" }],
    [{ name: "ttt_x", displayName: "" }],
    [{ name: "ttt_x", displayName: "   " }],
    [{ name: "ttt_x", displayName: "x".repeat(65) }],
    [{ name: "ttt_x", displayName: "a‮b" }],
    [{ displayName: "X" }],
    [null],
    ["ttt_x"],
    "ttt_x",
    { ttt_x: "X" },
    null,
  ];
  for (const v of bad) assert.equal(parseMaps(v), null, JSON.stringify(v));
  assert.equal(parseMaps([{ name: "ttt_x", displayName: "x".repeat(64) }]).length, 1);
});

test("validName rejects zero-width, direction marks, separators and the word joiner (005 review W3)", () => {
  for (const c of ["​", "‌", "‍", "‎", "‏", "؜", " ", " ", "⁠"]) {
    assert.equal(validName(c, 64), null, "U+" + c.charCodeAt(0).toString(16));
    assert.equal(validName("TTT" + c + "2", 64), null, "inside U+" + c.charCodeAt(0).toString(16));
  }
  assert.equal(validName("Verräter", 32), "Verräter");
});
