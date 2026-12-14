"use strict";
// Spec 005, S1 (Leon, 2026-12-14, corrected): the roles come first, the online list keeps at least one row. Order: one online
// row, then as many pill rows as fit, then what is left goes to the online list. Fallbacks: folded to the heading ("+x"), hidden.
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
  assert.deepStrictEqual(Core.planColumn(model(10000), 4, 3), { roleRows: 3, onlineRows: 4 });
});

test("planColumn: roles first, the online list gets only what is left over", function () {
  assert.deepStrictEqual(Core.planColumn(model(300), 4, 3), { roleRows: 3, onlineRows: 2 });
  assert.deepStrictEqual(Core.planColumn(model(210), 4, 3), { roleRows: 3, onlineRows: 1 });
  assert.deepStrictEqual(Core.planColumn(model(190), 4, 3), { roleRows: 2, onlineRows: 1 });
  assert.deepStrictEqual(Core.planColumn(model(170), 4, 3), { roleRows: 1, onlineRows: 1 });
});

test("planColumn: no room for one online row beside a pill row folds the roles up", function () {
  assert.deepStrictEqual(Core.planColumn(model(150), 4, 3), { roleRows: 0, onlineRows: 1 });
  assert.deepStrictEqual(Core.planColumn(model(199), 4, 3), { roleRows: 2, onlineRows: 1 });
});

test("planColumn: not even beside the heading hides the roles tile; nothing fits: no online list", function () {
  assert.deepStrictEqual(Core.planColumn(model(125), 4, 3), { roleRows: -1, onlineRows: 1 });
  assert.deepStrictEqual(Core.planColumn(model(100), 4, 3), { roleRows: -1, onlineRows: 0 });
});

test("planColumn: fewer wanted online rows or none", function () {
  assert.deepStrictEqual(Core.planColumn(model(10000), 2, 1), { roleRows: 1, onlineRows: 2 });
  assert.deepStrictEqual(Core.planColumn(model(10000), 0, 2), { roleRows: 2, onlineRows: 0 });
});

test("planColumn: the plan always fits, the online list keeps a row where one fits at all (property)", function () {
  for (var h = 80; h < 600; h += 7) {
    var p = Core.planColumn(model(h), 4, 3);
    assert.ok(model(h)(p.roleRows, p.onlineRows) || p.onlineRows === 0, "fits, h=" + h);
    if (model(h)(-1, 1)) assert.ok(p.onlineRows >= 1, "one online row, h=" + h);
    assert.ok(p.onlineRows <= 4 && p.roleRows <= 3);
  }
});

// Measured with the demo (state=crowded, roles=many) on 2026-12-14; "online" and "roles" are the rows shown.
test("S1: the measured values keep at least one online row", function () {
  var soll = require("./rolesplan.measured.json");
  assert.deepStrictEqual(soll.map(function (m) { return m.size; }),
    ["1920x1080", "1366x768", "2560x1080", "3440x1440", "1920x800", "1600x600"]);
  soll.forEach(function (m) {
    assert.ok(m.online >= 1, "the online list shows at least one row at " + m.size);
    assert.ok(m.roles === "folded" || m.roles === "hidden" || m.roles >= 1);
  });
});
