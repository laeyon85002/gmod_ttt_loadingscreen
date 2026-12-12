"use strict";
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");

function people(n, staffCount) {
  var out = [];
  for (var i = 0; i < n; i++) {
    out.push({ name: "P" + i, avatar: "https://example.test/a" + i + ".jpg", staff: i < (staffCount || 0) });
  }
  return out;
}

test("onlineSlots: all fit, or the last place becomes the +N place", function () {
  assert.deepStrictEqual(Core.onlineSlots(7, 2), { shown: 7, more: 0 });
  assert.deepStrictEqual(Core.onlineSlots(16, 4), { shown: 16, more: 0 });
  assert.deepStrictEqual(Core.onlineSlots(20, 4), { shown: 20, more: 0 });
  assert.deepStrictEqual(Core.onlineSlots(21, 4), { shown: 19, more: 2 });
  assert.deepStrictEqual(Core.onlineSlots(24, 4), { shown: 19, more: 5 });
  assert.deepStrictEqual(Core.onlineSlots(7, 1), { shown: 4, more: 3 });
  assert.deepStrictEqual(Core.onlineSlots(5, 1), { shown: 5, more: 0 });
  assert.deepStrictEqual(Core.onlineSlots(6, 1), { shown: 4, more: 2 });
});

test("onlineSlots: no rows or nobody means no card", function () {
  assert.strictEqual(Core.onlineSlots(7, 0), null);
  assert.strictEqual(Core.onlineSlots(7, -1), null);
  assert.strictEqual(Core.onlineSlots(0, 3), null);
});

test("onlineRows: five places per row, capped by the maximum", function () {
  assert.strictEqual(Core.onlineRows(0, 20), 0);
  assert.strictEqual(Core.onlineRows(1, 20), 1);
  assert.strictEqual(Core.onlineRows(5, 20), 1);
  assert.strictEqual(Core.onlineRows(7, 20), 2);
  assert.strictEqual(Core.onlineRows(16, 20), 4);
  assert.strictEqual(Core.onlineRows(24, 20), 4);
  assert.strictEqual(Core.onlineRows(64, 20), 4);
});

test("onlineView with seven players", function () {
  var v = Core.onlineView({ players: people(7, 2), count: 7 }, 2);
  assert.strictEqual(v.count, 7);
  assert.strictEqual(v.tiles.length, 7);
  assert.strictEqual(v.more, 0);
  assert.deepStrictEqual(v.tiles[0], { name: "P0", avatar: "https://example.test/a0.jpg", staff: true });
  assert.strictEqual(v.tiles[2].staff, false);
});

test("onlineView with 16 players in four rows shows all, no +N", function () {
  var v = Core.onlineView({ players: people(16), count: 16 }, 4);
  assert.strictEqual(v.tiles.length, 16);
  assert.strictEqual(v.more, 0);
});

test("onlineView with 24 players in four rows shows 19 and +5", function () {
  var v = Core.onlineView({ players: people(24), count: 24 }, 4);
  assert.strictEqual(v.count, 24);
  assert.strictEqual(v.tiles.length, 19);
  assert.strictEqual(v.more, 5);
});

test("onlineView with one row", function () {
  var v = Core.onlineView({ players: people(7), count: 7 }, 1);
  assert.strictEqual(v.tiles.length, 4);
  assert.strictEqual(v.more, 3);
});

test("onlineView with zero rows drops the card", function () {
  assert.strictEqual(Core.onlineView({ players: people(7), count: 7 }, 0), null);
});

test("onlineView drops entries without a name", function () {
  var list = [{ name: "A" }, { name: "" }, { name: "   " }, { avatar: "https://x.test/a.jpg" }, null, "x", { name: 5 }, { name: "B" }];
  var v = Core.onlineView({ players: list, count: 2 }, 2);
  assert.deepStrictEqual(v.tiles.map(function (x) { return x.name; }), ["A", "B"]);
});

test("onlineView count 0 or missing data gives null", function () {
  assert.strictEqual(Core.onlineView({ players: [], count: 0 }, 2), null);
  assert.strictEqual(Core.onlineView({ players: people(3), count: 0 }, 2), null);
  assert.strictEqual(Core.onlineView(null, 2), null);
  assert.strictEqual(Core.onlineView("x", 2), null);
  assert.strictEqual(Core.onlineView({ players: "no", count: 4 }, 2), null);
});

test("onlineView without count uses the number of entries, a larger count stays", function () {
  assert.strictEqual(Core.onlineView({ players: people(3) }, 2).count, 3);
  var v = Core.onlineView({ players: people(7), count: 10 }, 2);
  assert.strictEqual(v.count, 10);
  assert.strictEqual(v.tiles.length, 7);
  assert.strictEqual(Core.onlineView({ players: people(3), count: "x" }, 2).count, 3);
});

test("onlineView takes avatars only from https and staff only when true", function () {
  var v = Core.onlineView({ players: [
    { name: "A", avatar: "http://x.test/a.jpg", staff: true },
    { name: "B", avatar: "javascript:alert(1)", staff: "yes" },
    { name: "C", avatar: null },
    { name: "D", avatar: "https://x.test/d.jpg" }
  ], count: 4 }, 2);
  assert.deepStrictEqual(v.tiles.map(function (x) { return x.avatar; }), ["", "", "", "https://x.test/d.jpg"]);
  assert.deepStrictEqual(v.tiles.map(function (x) { return x.staff; }), [true, false, false, false]);
});

// ---------------------------------------------------------------- createShuffle

function seeded(seed) {
  var s = seed;
  return function () {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

test("createShuffle is deterministic for a fixed rnd", function () {
  var a = Core.createShuffle(8, seeded(7));
  var b = Core.createShuffle(8, seeded(7));
  for (var i = 0; i < 40; i++) assert.strictEqual(a.next(), b.next());
});

test("createShuffle: every round has every index exactly once", function () {
  var n = 19;
  var s = Core.createShuffle(n, seeded(3));
  for (var round = 0; round < 20; round++) {
    var seen = {};
    for (var i = 0; i < n; i++) {
      var v = s.next();
      assert.ok(v >= 0 && v < n);
      assert.ok(!seen[v], "index " + v + " twice in round " + round);
      seen[v] = true;
    }
    assert.strictEqual(Object.keys(seen).length, n);
  }
});

test("createShuffle never repeats the same index back to back, also across rounds", function () {
  [2, 3, 5, 19].forEach(function (n) {
    [0, 0.999999, 0.5].forEach(function (constant) {
      var s = Core.createShuffle(n, function () { return constant; });
      var last = -1;
      for (var i = 0; i < n * 50; i++) {
        var v = s.next();
        assert.notStrictEqual(v, last, "n=" + n + " rnd=" + constant + " step " + i);
        last = v;
      }
    });
    var t = Core.createShuffle(n, seeded(11));
    var prev = -1;
    for (var j = 0; j < 50 * n; j++) {
      var w = t.next();
      assert.notStrictEqual(w, prev);
      prev = w;
    }
  });
});

test("createShuffle with one or no entries does not break", function () {
  var one = Core.createShuffle(1, Math.random);
  assert.strictEqual(one.next(), 0);
  assert.strictEqual(one.next(), 0);
  var none = Core.createShuffle(0, Math.random);
  assert.strictEqual(none.next(), -1);
  assert.strictEqual(none.next(), -1);
});

// ---------------------------------------------------------------- code review C4, C5

test("onlineView: +N counts the players without a profile too (C4)", function () {
  var v = Core.onlineView({ players: people(20), count: 24 }, 4);
  assert.strictEqual(v.count, 24);
  assert.strictEqual(v.tiles.length, 19);
  assert.strictEqual(v.more, 5);
  var few = Core.onlineView({ players: people(10), count: 24 }, 4);
  assert.strictEqual(few.tiles.length, 10);
  assert.strictEqual(few.more, 14);
  var gap = Core.onlineView({ players: people(14), count: 16 }, 4);
  assert.strictEqual(gap.tiles.length, 14);
  assert.strictEqual(gap.more, 2);
  assert.strictEqual(Core.onlineView({ players: people(16), count: 16 }, 4).more, 0);
});

test("createShuffle: the first index of the first round avoids the one shown before (C5)", function () {
  for (var seed = 1; seed <= 40; seed++) {
    for (var avoid = 0; avoid < 5; avoid++) {
      var s = Core.createShuffle(5, seeded(seed), avoid);
      assert.notStrictEqual(s.next(), avoid, "seed " + seed + ", avoid " + avoid);
    }
  }
  assert.ok(Core.createShuffle(5, seeded(3), -1).next() >= 0);
  assert.strictEqual(Core.createShuffle(1, seeded(3), 0).next(), 0);
});
