"use strict";
// Spec 005, S1 (Leon, 2026-12-14): the online list comes first and keeps at least one row; the roles tile folds up to its
// heading ("+x") when the room is short, and gets as many rows as fit in what is left.
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");

// A column model: fixed part 100, every online row 50, every pill row 20; roles folded (0) cost nothing extra,
// roles hidden (-1) give 30 back (the heading).
function model(height) {
  return function (roleRows, onlineRows) {
    var used = 100 + onlineRows * 50 + (roleRows > 0 ? roleRows * 20 : 0) - (roleRows < 0 ? 30 : 0);
    return used <= height;
  };
}

test("planColumn: plenty of room, every wanted online row and as many pill rows as allowed", function () {
  var p = Core.planColumn(model(10000), 4, 3);
  assert.deepStrictEqual(p, { roleRows: 3, onlineRows: 4 });
});

test("planColumn: the online list comes first, the roles get only what is left over", function () {
  assert.deepStrictEqual(Core.planColumn(model(300), 4, 3), { roleRows: 0, onlineRows: 4 }, "no room for a pill row: folded");
  assert.deepStrictEqual(Core.planColumn(model(320), 4, 3), { roleRows: 1, onlineRows: 4 });
  assert.deepStrictEqual(Core.planColumn(model(345), 4, 3), { roleRows: 2, onlineRows: 4 });
});

test("planColumn: too little room cuts the online list down, never below one row while the heading fits", function () {
  assert.deepStrictEqual(Core.planColumn(model(250), 4, 3), { roleRows: 0, onlineRows: 3 });
  assert.deepStrictEqual(Core.planColumn(model(150), 4, 3), { roleRows: 0, onlineRows: 1 });
});

test("planColumn: the online list keeps its row, the roles tile goes only when even that needs the heading's room", function () {
  assert.deepStrictEqual(Core.planColumn(model(125), 4, 3), { roleRows: -1, onlineRows: 1 });
  assert.deepStrictEqual(Core.planColumn(model(100), 4, 3), { roleRows: -1, onlineRows: 0 }, "nothing fits: no online list either");
});

test("planColumn: fewer wanted online rows or none", function () {
  assert.deepStrictEqual(Core.planColumn(model(10000), 2, 1), { roleRows: 1, onlineRows: 2 });
  assert.deepStrictEqual(Core.planColumn(model(10000), 0, 2), { roleRows: 2, onlineRows: 0 });
});

test("planColumn: online rows never shrink because of the roles (property over many heights)", function () {
  for (var h = 80; h < 600; h += 7) {
    var p = Core.planColumn(model(h), 4, 3);
    var alone = 0;
    for (var o = 4; o >= 1; o--) if (model(h)(-1, o)) { alone = o; break; }
    assert.ok(p.onlineRows >= Math.min(alone, 1), "at least one row where the list fits at all, h=" + h);
    if (p.roleRows >= 0) assert.ok(model(h)(p.roleRows, p.onlineRows), "the plan fits, h=" + h);
  }
});

// Measured with the demo (state=crowded, 16 players, roles=none) on 2026-12-14: rows of the online list without the roles
// tile. Every row of this table must keep at least one row with roles=many. Filled in by the measurement of S1.
test("S1: the measured values (state=crowded) keep at least one online row with the roles tile, never more than without it", function () {
  var soll = require("./rolesplan.measured.json");
  assert.deepStrictEqual(soll.map(function (m) { return m.size; }),
    ["1920x1080", "1366x768", "2560x1080", "3440x1440", "1920x800", "1600x600"]);
  soll.forEach(function (m) {
    assert.ok(m.none >= 1, "without the roles tile: " + m.size);
    assert.ok(m.many >= 1, "the online list shows at least one row at " + m.size);
    assert.ok(m.many <= m.none, "the roles never add rows: " + m.size);
    assert.ok(m.roles === "folded" || m.roles === "hidden");
    // the tile is hidden only where the online list keeps all its rows that way
    if (m.roles === "hidden") assert.strictEqual(m.many, m.none, m.size);
  });
});
