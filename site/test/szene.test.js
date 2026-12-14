"use strict";
// Spec 008: layout and state machine of the bar scene (A1, A2, A3).
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");
var rig = require("./rig.js");

var S = CONFIG.scene;

test("config has the scene defaults", function () {
  assert.deepStrictEqual(S, { idleMs: 3000, walkMs: 700, punchAt: 90, gapMax: 12, gapMin: 3 });
  assert.deepStrictEqual(Core.SCENE_ENDS, ["pfeifen", "banane", "winken"]);
});

test("sceneGap falls strictly from gapMax to gapMin", function () {
  assert.strictEqual(Core.sceneGap(0, S), 12);
  assert.strictEqual(Core.sceneGap(100, S), 3);
  var prev = Infinity;
  for (var p = 0; p <= 100; p += 5) {
    var g = Core.sceneGap(p, S);
    assert.ok(g < prev);
    prev = g;
  }
});

test("sceneLayout keeps everybody on the bar, never left of its start", function () {
  [0, 1, 40, 90, 100].forEach(function (p) {
    [[300, 24], [1200, 48], [1200, 24], [1920, 44]].forEach(function (wf) {
      var width = wf[0];
      var figW = wf[1];
      var l = Core.sceneLayout({ p: p, width: width, figW: figW, cfg: S, cut: null });
      assert.ok(l.inno >= 0 && l.inno <= width - figW + 1e-9);
      assert.ok(l.trai >= 0, "trai >= 0 at p " + p);
      assert.ok(l.trai + figW <= l.inno + 1e-9, "no overlap at p " + p);
      assert.strictEqual(l.traiShown, true);
      assert.strictEqual(l.det, null);
    });
  });
  var mid = Core.sceneLayout({ p: 50, width: 1200, figW: 48, cfg: S, cut: null });
  assert.ok(Math.abs(mid.inno + 48 - 600) < 1e-9, "the innocent stands at the tip");
});

test("sceneLayout start: traitor at 0, innocent in front with the gap", function () {
  var l = Core.sceneLayout({ p: 0, width: 1920, figW: 44, cfg: S, cut: null });
  assert.strictEqual(l.trai, 0);
  assert.ok(Math.abs(l.inno - (44 + S.gapMax / 100 * 1920)) < 1e-9);
  assert.strictEqual(l.traiShown, true);
});

test("sceneLayout property loop", function () {
  var rnd = rig.lcg(3);
  for (var i = 0; i < 500; i++) {
    var width = 300 + rnd() * 2000;
    var figW = 10 + rnd() * 60;
    var p = rnd() * 100;
    var l = Core.sceneLayout({ p: p, width: width, figW: figW, cfg: S, cut: rnd() * 100 });
    assert.ok(l.inno >= 0 && l.inno <= width - figW + 1e-9);
    assert.ok(l.det >= 0 && l.det <= width - figW + 1e-9);
    assert.ok(l.trai >= 0 && l.trai + figW <= l.inno + 1e-9);
  }
});

test("no cake any more: lang, html and css", function () {
  var fs = require("node:fs");
  var path = require("node:path");
  ["lang.js", "index.html", "style.css"].forEach(function (f) {
    var src = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    assert.ok(!/kuchen|cake/i.test(src), f + " still mentions cake");
  });
  ["de", "en"].forEach(function (l) {
    assert.ok(LANG[l].scene_end_pfeifen, l + " scene_end_pfeifen");
    assert.strictEqual(LANG[l].scene_end_kuchen, undefined);
  });
  assert.strictEqual(LANG.de.scene_end_pfeifen, "Der Traitor pfeift ein Liedchen. Völlig unverdächtig.");
  assert.strictEqual(LANG.en.scene_end_pfeifen, "The traitor whistles a little tune. Totally unsuspicious.");
  assert.strictEqual(LANG.de.event_schnitt_says[0], "Der Traitor wollte nur kurz etwas abschneiden. Leider war es der Ladebalken.");
  assert.strictEqual(LANG.en.event_schnitt_says[0], "The traitor only wanted to cut something off. Sadly, it was the loading bar.");
});

test("sceneLayout det is clamped", function () {
  assert.strictEqual(Core.sceneLayout({ p: 50, width: 1000, figW: 40, cfg: S, cut: 0 }).det, 0);
  assert.strictEqual(Core.sceneLayout({ p: 50, width: 1000, figW: 40, cfg: S, cut: 100 }).det, 960);
  assert.strictEqual(Core.sceneLayout({ p: 50, width: 1000, figW: 40, cfg: S, cut: 30 }).det, 260);
});

function scene(extra) {
  var o = { idleMs: 3000, walkMs: 700, punchAt: 90, rnd: rig.seq([0]) };
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  return Core.createScene(o);
}

test("scene: walk, stand, look, change, walk, look with the other look", function () {
  var s = scene();
  var u = s.update(1000, { real: 10, eventOn: false });
  assert.strictEqual(u.state, "walk");
  assert.strictEqual(u.nextAt, 1700);
  assert.strictEqual(u.look, "");
  assert.strictEqual(u.end, "");
  u = s.update(1700, { real: 10, eventOn: false });
  assert.strictEqual(u.state, "stand");
  assert.strictEqual(u.nextAt, 4000);
  u = s.update(3999, { real: 10, eventOn: false });
  assert.strictEqual(u.state, "stand");
  u = s.update(4000, { real: 10, eventOn: false });
  assert.strictEqual(u.state, "look");
  assert.strictEqual(u.look, "pfeifen");
  assert.strictEqual(u.nextAt, null);
  u = s.update(5000, { real: 10, eventOn: false });
  assert.strictEqual(u.look, "pfeifen", "stays during one look");
  u = s.update(6000, { real: 11, eventOn: false });
  assert.strictEqual(u.state, "walk");
  assert.strictEqual(u.nextAt, 6700);
  u = s.update(9100, { real: 11, eventOn: false });
  assert.strictEqual(u.state, "look");
  assert.strictEqual(u.look, "messer");
  s.update(9200, { real: 12, eventOn: false });
  u = s.update(13000, { real: 12, eventOn: false });
  assert.strictEqual(u.look, "pfeifen");
});

test("scene: the punch comes once and stays", function () {
  var s = scene({ rnd: rig.seq([0.5, 0.1]) });
  s.update(0, { real: 50, eventOn: false });
  var u = s.update(100, { real: 90, eventOn: false });
  assert.strictEqual(u.state, "punch");
  assert.strictEqual(u.end, "banane");
  assert.strictEqual(u.nextAt, null);
  u = s.update(10000, { real: 91, eventOn: false });
  assert.strictEqual(u.state, "punch");
  assert.strictEqual(u.end, "banane");
  u = s.update(10100, { real: 20, eventOn: true });
  assert.strictEqual(u.state, "punch");
  assert.strictEqual(u.end, "banane");
});

test("scene: an event holds the punch until it is over", function () {
  var s = scene();
  s.update(0, { real: 50, eventOn: false });
  var u = s.update(100, { real: 92, eventOn: true });
  assert.strictEqual(u.state, "event");
  assert.strictEqual(u.end, "");
  assert.strictEqual(u.nextAt, null);
  u = s.update(200, { real: 92, eventOn: false });
  assert.strictEqual(u.state, "punch");
  assert.strictEqual(u.end, "pfeifen");
});

test("scene: all three ends are reachable and forced end wins", function () {
  var seen = {};
  [0, 0.34, 0.67].forEach(function (r) {
    var s = scene({ rnd: rig.seq([r]) });
    seen[s.update(0, { real: 95, eventOn: false }).end] = true;
  });
  assert.deepStrictEqual(Object.keys(seen).sort(), ["banane", "pfeifen", "winken"]);
  var f = scene({ end: "winken", rnd: rig.seq([0]) });
  assert.strictEqual(f.update(0, { real: 95, eventOn: false }).end, "winken");
});

test("scene: a false 100 percent of the display does not matter, only real", function () {
  var s = scene();
  var u = s.update(0, { real: 40, eventOn: true });
  assert.strictEqual(u.state, "event");
  u = s.update(10, { real: 40, eventOn: false });
  assert.notStrictEqual(u.state, "punch");
});

test("scene end texts exist in de and en", function () {
  Core.SCENE_ENDS.forEach(function (e) {
    ["de", "en"].forEach(function (l) {
      assert.ok(LANG[l]["scene_end_" + e].length > 3, l + " " + e);
    });
  });
});
