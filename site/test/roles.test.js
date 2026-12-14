"use strict";
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");

var BASE = ["innocent", "detective", "traitor"];

function role(name, team, color, de, en) {
  var r = { name: name, color: color || [100, 100, 100] };
  if (team !== undefined) r.team = team;
  if (de !== undefined) r.de = de;
  if (en !== undefined) r.en = en;
  return r;
}

function names(group) {
  return group.roles.map(function (r) { return r.name; });
}

// ---------------------------------------------------------------- names

test("humanizeRole makes the internal name readable", function () {
  assert.strictEqual(Core.humanizeRole("serialkiller"), "Serialkiller");
  assert.strictEqual(Core.humanizeRole("pirate_captain"), "Pirate Captain");
  assert.strictEqual(Core.humanizeRole("a"), "A");
  assert.strictEqual(Core.humanizeRole("sk_2nd"), "Sk 2nd");
  assert.strictEqual(Core.humanizeRole("a__b"), "A B", "no double spaces");
});

test("roleLabel takes the name of the page language, else the readable internal name", function () {
  var r = { name: "serialkiller", de: "Serienmörder", en: "Serial Killer" };
  assert.strictEqual(Core.roleLabel(r, "de"), "Serienmörder");
  assert.strictEqual(Core.roleLabel(r, "en"), "Serial Killer");
  assert.strictEqual(Core.roleLabel({ name: "serialkiller", en: "Serial Killer" }, "de"), "Serialkiller", "not the other language");
  assert.strictEqual(Core.roleLabel({ name: "serialkiller", de: "" }, "de"), "Serialkiller");
  assert.strictEqual(Core.roleLabel({ name: "serialkiller", de: "   " }, "de"), "Serialkiller");
  assert.strictEqual(Core.roleLabel({ name: "serialkiller", de: 5 }, "de"), "Serialkiller");
  assert.strictEqual(Core.roleLabel({ name: "pirate_captain" }, "en"), "Pirate Captain");
});

test("S3: a name of underscores only never gives an empty pill, the raw name is shown", function () {
  assert.strictEqual(Core.roleLabel({ name: "_" }, "en"), "_");
  assert.strictEqual(Core.roleLabel({ name: "__" }, "de"), "__");
  var v = Core.rolesView({ mode: "TTT2", roles: [role("_", "innocents", [1, 2, 3])] }, "en", BASE);
  assert.strictEqual(v.groups[0].roles[0].label, "_");
});

test("S4: the roles are sorted first and cut to 64 after that, so a base role late in the list stays", function () {
  var list = [];
  for (var i = 0; i < 70; i++) list.push(role("r" + i, "innocents"));
  list.push(role("innocent", "innocents"));
  list.push(role("traitor", "traitors"));
  var v = Core.rolesView({ mode: "TTT2", roles: list }, "en", BASE);
  var total = 0;
  v.groups.forEach(function (g) { total += g.roles.length; });
  assert.strictEqual(total, 64);
  assert.strictEqual(v.groups[0].roles[0].name, "innocent");
  assert.strictEqual(v.groups[1].roles[0].name, "traitor");
});

test("roleGroup: innocents and traitors, everything else is others", function () {
  assert.strictEqual(Core.roleGroup("innocents"), "innocents");
  assert.strictEqual(Core.roleGroup("traitors"), "traitors");
  ["nones", "jesters", "serialkillers", "", undefined, null, 5, "Innocents", "innocents ", {}].forEach(function (x) {
    assert.strictEqual(Core.roleGroup(x), "others", String(x));
  });
});

// ---------------------------------------------------------------- contrast

test("relativeLuminance and contrastRatio follow WCAG", function () {
  assert.strictEqual(Core.relativeLuminance([0, 0, 0]), 0);
  assert.ok(Math.abs(Core.relativeLuminance([255, 255, 255]) - 1) < 1e-9);
  assert.ok(Math.abs(Core.contrastRatio([0, 0, 0], [255, 255, 255]) - 21) < 1e-9);
  assert.ok(Math.abs(Core.contrastRatio([255, 255, 255], [0, 0, 0]) - 21) < 1e-9, "order does not matter");
  assert.strictEqual(Core.contrastRatio([12, 34, 56], [12, 34, 56]), 1);
});

test("contrast of the three TTT2 base roles to white", function () {
  var white = [255, 255, 255];
  assert.strictEqual(Core.contrastRatio([80, 173, 59], white).toFixed(2), "2.84");
  assert.strictEqual(Core.contrastRatio([209, 43, 39], white).toFixed(2), "5.14");
  assert.strictEqual(Core.contrastRatio([31, 77, 191], white).toFixed(2), "7.31");
  assert.strictEqual(Core.contrastRatio([80, 173, 59], [0, 0, 0]).toFixed(2), "7.38");
});

test("roleTextColor: black or white, whichever reads better (A4)", function () {
  assert.strictEqual(Core.roleTextColor([255, 230, 0]), "#000");
  assert.strictEqual(Core.roleTextColor([31, 77, 191]), "#fff");
  assert.strictEqual(Core.roleTextColor([80, 173, 59]), "#000", "the Innocent green is bright");
  assert.strictEqual(Core.roleTextColor([209, 43, 39]), "#fff");
  assert.strictEqual(Core.roleTextColor([0, 0, 0]), "#fff");
  assert.strictEqual(Core.roleTextColor([255, 255, 255]), "#000");
});

test("roleTextColor: every colour of the 16 x 16 x 16 grid gets a text with contrast >= 4.5", function () {
  var worst = 99;
  for (var r = 0; r <= 255; r += 17) {
    for (var g = 0; g <= 255; g += 17) {
      for (var b = 0; b <= 255; b += 17) {
        var bg = [r, g, b];
        var fg = Core.roleTextColor(bg);
        assert.ok(fg === "#000" || fg === "#fff", "only black or white");
        var c = Core.contrastRatio(bg, fg === "#000" ? [0, 0, 0] : [255, 255, 255]);
        if (c < worst) worst = c;
        assert.ok(c >= 4.5, "contrast " + c + " for " + bg.join(","));
      }
    }
  }
  assert.ok(worst >= 4.58 - 0.01, "worst case near the proven 4.58, got " + worst);
});

// ---------------------------------------------------------------- rolesView

var SAMPLE = {
  mode: "TTT2",
  roles: [
    role("jester", "jesters", [245, 48, 155], "Narr", "Jester"),
    role("traitor", "traitors", [209, 43, 39], "Verräter", "Traitor"),
    role("detective", "innocents", [31, 77, 191], "Detektiv", "Detective"),
    role("innocent", "innocents", [80, 173, 59], "Unschuldiger", "Innocent"),
    role("serialkiller", "serialkillers", [49, 105, 109], "Serienmörder", "Serial Killer")
  ]
};

test("rolesView: groups in the order innocents, traitors, others; base roles first", function () {
  var v = Core.rolesView(SAMPLE, "de", BASE);
  assert.strictEqual(v.mode, "TTT2");
  assert.deepStrictEqual(v.groups.map(function (g) { return g.key; }), ["innocents", "traitors", "others"]);
  assert.deepStrictEqual(names(v.groups[0]), ["innocent", "detective"], "Innocent before Detective though they stand last in the list");
  assert.deepStrictEqual(names(v.groups[1]), ["traitor"]);
  assert.deepStrictEqual(names(v.groups[2]), ["jester", "serialkiller"], "Narr before Serienmörder");
});

test("rolesView: a role has name, label, background and text colour", function () {
  var v = Core.rolesView(SAMPLE, "en", BASE);
  assert.deepStrictEqual(v.groups[0].roles[0], { name: "innocent", label: "Innocent", bg: "rgb(80, 173, 59)", fg: "#000" });
  assert.deepStrictEqual(v.groups[1].roles[0], { name: "traitor", label: "Traitor", bg: "rgb(209, 43, 39)", fg: "#fff" });
  var d = Core.rolesView(SAMPLE, "de", BASE);
  assert.strictEqual(d.groups[0].roles[1].label, "Detective", "Leon 2026-12-14: role names always in English");
  assert.strictEqual(Core.rolesView({ mode: "TTT2", roles: [role("pirate", "pirates", [1, 2, 3], "Pirat")] }, "de", BASE).groups[0].roles[0].label, "Pirate", "without an English name the technical name, never the German one");
});

test("rolesView: empty groups are dropped", function () {
  var v = Core.rolesView({ mode: "TTT2", roles: [role("innocent", "innocents"), role("traitor", "traitors")] }, "en", BASE);
  assert.deepStrictEqual(v.groups.map(function (g) { return g.key; }), ["innocents", "traitors"]);
  var w = Core.rolesView({ mode: "TTT2", roles: [role("jester", "jesters")] }, "en", BASE);
  assert.deepStrictEqual(w.groups.map(function (g) { return g.key; }), ["others"]);
});

test("rolesView: after the base roles by label, folded (umlauts like their base letter), a tie by name", function () {
  var v = Core.rolesView({
    mode: "TTT2",
    roles: [
      role("vampire", "innocents", null, "Vampire", "Vampir"),
      role("deserter", "innocents", null, "Deserter", "Überläufer"),
      role("zed", "innocents", null, "Medic", "Ärztin"),
      role("sheriff", "innocents", null, "Sheriff", "Sheriff"),
      role("a_second", "innocents", null, "Sheriff", "Sheriff"),
      role("lower", "innocents", null, "sheriff", "sheriff")
    ]
  }, "de", BASE);
  assert.deepStrictEqual(names(v.groups[0]), ["zed", "a_second", "lower", "sheriff", "deserter", "vampire"]);
});

test("rolesView: ß sorts as ss", function () {
  var v = Core.rolesView({
    mode: "TTT2",
    roles: [role("a", "traitors", null, null, "Strasse"), role("b", "traitors", null, null, "Straße"), role("c", "traitors", null, null, "Strand")]
  }, "de", BASE);
  assert.deepStrictEqual(names(v.groups[0]), ["c", "a", "b"], "Strand before Strasse = Straße (tie by name)");
});

test("rolesView: a role without a team or with a broken team lands in others", function () {
  var v = Core.rolesView({
    mode: "TTT2",
    roles: [role("a"), role("b", "Bad Team!"), role("c", 7), role("d", "nones"), role("e", "innocents")]
  }, "en", BASE);
  assert.deepStrictEqual(v.groups.map(function (g) { return g.key; }), ["innocents", "others"]);
  assert.deepStrictEqual(names(v.groups[1]), ["a", "b", "c", "d"]);
});

test("rolesView: broken entries drop out", function () {
  var bad = [
    { name: "Upper", color: [1, 2, 3] },
    { name: "", color: [1, 2, 3] },
    { name: "with space", color: [1, 2, 3] },
    { name: "x".repeat(33), color: [1, 2, 3] },
    { name: 5, color: [1, 2, 3] },
    { name: "two", color: [1, 2] },
    { name: "four", color: [1, 2, 3, 4] },
    { name: "big", color: [1, 2, 256] },
    { name: "negative", color: [-1, 2, 3] },
    { name: "fraction", color: [1.5, 2, 3] },
    { name: "text", color: ["1", 2, 3] },
    { name: "nan", color: [NaN, 2, 3] },
    { name: "nocolor" },
    { name: "objcolor", color: { 0: 1, 1: 2, 2: 3 } },
    null,
    "innocent",
    7,
    [1]
  ];
  var good = role("good", "innocents", [1, 2, 3]);
  var v = Core.rolesView({ mode: "TTT2", roles: bad.concat([good]) }, "en", BASE);
  assert.deepStrictEqual(names(v.groups[0]), ["good"]);
  assert.strictEqual(v.groups.length, 1);
});

test("rolesView: the colour can only reach the page as three checked numbers", function () {
  var v = Core.rolesView({ mode: "TTT2", roles: [role("x", "innocents", [0, 255, 7])] }, "en", BASE);
  assert.strictEqual(v.groups[0].roles[0].bg, "rgb(0, 255, 7)");
  assert.ok(/^rgb\(\d{1,3}, \d{1,3}, \d{1,3}\)$/.test(v.groups[0].roles[0].bg));
});

test("rolesView: doubled names, the first counts; at most 64 roles", function () {
  var v = Core.rolesView({
    mode: "TTT2",
    roles: [role("same", "innocents", [1, 1, 1], null, "Erster"), role("same", "traitors", [2, 2, 2], null, "Zweiter")]
  }, "de", BASE);
  assert.strictEqual(v.groups.length, 1);
  assert.strictEqual(v.groups[0].roles[0].label, "Erster");
  var many = [];
  for (var i = 0; i < 80; i++) many.push(role("r" + i, "innocents"));
  var w = Core.rolesView({ mode: "TTT2", roles: many }, "en", BASE);
  assert.strictEqual(w.groups[0].roles.length, 64);
});

test("rolesView: the mode is a string of 1 to 16 characters, else null; the roles stay", function () {
  var one = [role("innocent", "innocents")];
  assert.strictEqual(Core.rolesView({ mode: "TTT2", roles: one }, "en", BASE).mode, "TTT2");
  assert.strictEqual(Core.rolesView({ mode: "x".repeat(16), roles: one }, "en", BASE).mode, "x".repeat(16));
  [null, undefined, "", "   ", "x".repeat(17), 5, {}, ["TTT2"]].forEach(function (m) {
    var v = Core.rolesView({ mode: m, roles: one }, "en", BASE);
    assert.strictEqual(v.mode, null, String(m));
    assert.strictEqual(v.groups.length, 1);
  });
});

test("rolesView: no card without data (A4)", function () {
  var one = [role("innocent", "innocents")];
  [null, undefined, "x", 5, [], [one], {}, { mode: "TTT2" }, { mode: "TTT2", roles: [] }, { mode: "TTT2", roles: {} },
    { mode: "TTT2", roles: "x" }, { mode: "TTT2", roles: [null, 5, { name: "BAD", color: [1, 2, 3] }] },
    { mode: null, roles: [] }].forEach(function (d) {
    assert.strictEqual(Core.rolesView(d, "en", BASE), null, JSON.stringify(d));
  });
});

test("rolesView works without a base list", function () {
  var v = Core.rolesView(SAMPLE, "en", undefined);
  assert.deepStrictEqual(names(v.groups[0]), ["detective", "innocent"]);
});

// ---------------------------------------------------------------- fitPills

test("fitPills: everything fits", function () {
  assert.strictEqual(Core.fitPills([40, 40, 40], 200, 1, 30), 3);
  assert.strictEqual(Core.fitPills([40, 40, 40], 200, 2, 30), 3);
  assert.strictEqual(Core.fitPills([100, 100], 200, 1, 30), 2, "exactly one full row");
});

test("fitPills: exactly two full rows need no +x", function () {
  assert.strictEqual(Core.fitPills([50, 50, 50, 50], 100, 2, 30), 4);
});

test("fitPills: one pill too many leaves room for +x", function () {
  // rows of 100: 3 pills (50, 50 | 50) and the +x (30) fit in two rows, 4 pills and +x do not.
  assert.strictEqual(Core.fitPills([50, 50, 50, 50, 50], 100, 2, 30), 3);
  // one row: 1 pill and +x (80), 2 pills and +x do not.
  assert.strictEqual(Core.fitPills([50, 50, 50], 100, 1, 30), 1);
});

test("fitPills: +x wider than the rest of the last row costs one pill", function () {
  // widths 40, 40, 40 in rows of 100, one row: 2 pills fill 80, +x of 30 does not fit -> 1 pill + 30
  assert.strictEqual(Core.fitPills([40, 40, 40], 100, 1, 30), 1);
  // with +x of 20: 2 pills (80) + 20 = 100 fit
  assert.strictEqual(Core.fitPills([40, 40, 40], 100, 1, 20), 2);
});

test("fitPills: a pill wider than the row takes a row alone", function () {
  assert.strictEqual(Core.fitPills([150, 40, 40], 100, 2, 30), 3, "150 | 40 40");
  assert.strictEqual(Core.fitPills([150, 40, 40], 100, 1, 30), 0, "one row: not even the first pill and +x");
  assert.strictEqual(Core.fitPills([40, 150, 40], 100, 2, 30), 1, "40 | 150 | 40 needs three rows; the first pill and +x share row 1");
});

test("fitPills: tolerance of 0.05 pixel (S2)", function () {
  assert.strictEqual(Core.fitPills([50.02, 50.02], 100, 1, 30), 2, "sum = row + 0.04 fits");
  assert.strictEqual(Core.fitPills([50.2, 50.2], 100, 1, 30), 1, "sum = row + 0.4 does not fit any more: one pill and +x");
  assert.strictEqual(Core.fitPills([50.3, 50.3], 100, 1, 30), 1, "sum = row + 0.6 does not fit: one pill and +x");
  assert.strictEqual(Core.fitPills([50.3, 50.3], 100, 2, 30), 2, "in two rows both fit");
});

test("fitPills: nothing to show, no room", function () {
  assert.strictEqual(Core.fitPills([], 100, 1, 30), 0);
  assert.strictEqual(Core.fitPills([40, 40], 0, 2, 30), 0, "row width 0");
  assert.strictEqual(Core.fitPills([40, 40], 100, 0, 30), 0, "no rows");
  assert.strictEqual(Core.fitPills([40, 40], NaN, 2, 30), 0);
});

test("fitPills: never more than there are, never negative, +x counted from the rest", function () {
  var widths = [];
  for (var i = 0; i < 30; i++) widths.push(37 + (i % 5) * 9);
  for (var rows = 1; rows <= 3; rows++) {
    var k = Core.fitPills(widths, 220, rows, 28);
    assert.ok(k >= 0 && k <= widths.length, "k " + k);
    if (k < widths.length) {
      var more = widths.length - k;
      assert.ok(more >= 1);
    }
  }
  assert.ok(Core.fitPills(widths, 220, 2, 28) > Core.fitPills(widths, 220, 1, 28), "a second row shows more");
});

test("Leon 2026-12-14: the team headings are English on the German page too", function () {
  var src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "lang.js"), "utf8");
  ["Innocents", "Traitors", "Others"].forEach(function (word) {
    var key = "roles_group_" + word.toLowerCase() + ": ";
    var hits = src.split(key).length - 1;
    assert.strictEqual(hits, 2, key + "in de and en");
    assert.strictEqual(src.split(key + "\"" + word + "\"").length - 1, 2, word + " in both languages");
  });
});
