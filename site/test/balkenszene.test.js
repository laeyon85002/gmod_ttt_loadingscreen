"use strict";
// Spec 008: counter and roll of the bar events, the event runner (acceptance A3b).
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var rig = require("./rig.js");

var CFG = { base: 0.1, step: 0.15, max: 0.9, storageKey: "k" };
var SCENE = { idleMs: 3000, walkMs: 700, punchAt: 90, gapMax: 12, gapMin: 3 };
var NAMES = ["rueckwaerts", "rueckschlag", "falschesende", "ueberlauf", "restzeit", "schnitt", "stolpern"];

function near(a, b) { assert.ok(Math.abs(a - b) < 1e-9, a + " != " + b); }

test("constants", function () {
  assert.deepStrictEqual(Core.EVENT_NAMES, NAMES);
  assert.strictEqual(Core.EVENT_MAX_MS, 5500);
});

test("config has the defaults of the events", function () {
  assert.strictEqual(CONFIG.events.base, 0.1);
  assert.strictEqual(CONFIG.events.step, 0.15);
  assert.strictEqual(CONFIG.events.max, 0.9);
  assert.strictEqual(CONFIG.events.storageKey, "loadingscreen.events");
});

test("eventChance follows base + step * n up to max", function () {
  [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.9, 0.9].forEach(function (p, n) {
    near(Core.eventChance(n, CFG), p);
  });
  [-1, 1.5, NaN, "2", undefined].forEach(function (n) { near(Core.eventChance(n, CFG), 0.4); });
});

test("event store reads defaults for missing or broken values", function () {
  var def = { n: 2, last: "" };
  [undefined, "x", '{"n":-3}', '{"n":"2"}', '{"n":1.5}', "null", '{"last":"stolpern"}'].forEach(function (raw) {
    var init = raw === undefined ? {} : { k: raw };
    assert.deepStrictEqual(Core.createEventStore(rig.memoryStorage(init), "k").read(), def, String(raw));
  });
  assert.deepStrictEqual(Core.createEventStore(rig.memoryStorage({ k: '{"n":3,"last":"nope"}' }), "k").read(), { n: 3, last: "" });
  assert.deepStrictEqual(Core.createEventStore(rig.memoryStorage({ k: '{"n":0,"last":"schnitt"}' }), "k").read(), { n: 0, last: "schnitt" });
});

test("event store writes JSON and survives a throwing storage", function () {
  var st = rig.memoryStorage();
  var store = Core.createEventStore(st, "k");
  store.write({ n: 4, last: "restzeit" });
  assert.deepStrictEqual(JSON.parse(st.data.k), { n: 4, last: "restzeit" });
  assert.deepStrictEqual(store.read(), { n: 4, last: "restzeit" });
  var bad = { getItem: function () { throw new Error("x"); }, setItem: function () { throw new Error("y"); } };
  var b = Core.createEventStore(bad, "k");
  b.write({ n: 1, last: "" });
  assert.deepStrictEqual(b.read(), { n: 2, last: "" });
});

test("event store without storage works in memory", function () {
  var s = Core.createEventStore(null, "k");
  assert.deepStrictEqual(s.read(), { n: 2, last: "" });
  s.write({ n: 5, last: "schnitt" });
  assert.deepStrictEqual(s.read(), { n: 5, last: "schnitt" });
});

test("rollEvent: chance, choice, last excluded, forced", function () {
  assert.strictEqual(Core.rollEvent({ n: 2, last: "", rnd: rig.seq([0.4]), cfg: CFG }), "");
  assert.strictEqual(Core.rollEvent({ n: 2, last: "", rnd: rig.seq([0.99]), cfg: CFG }), "");
  var seen = {};
  [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.95].forEach(function (r) {
    seen[Core.rollEvent({ n: 2, last: "", rnd: rig.seq([0.1, r]), cfg: CFG })] = true;
  });
  assert.deepStrictEqual(Object.keys(seen).sort(), NAMES.slice().sort());
  var rnd = rig.lcg(5);
  for (var i = 0; i < 1000; i++) {
    var got = Core.rollEvent({ n: 7, last: "schnitt", rnd: rnd, cfg: CFG });
    assert.notStrictEqual(got, "schnitt");
  }
  assert.strictEqual(Core.rollEvent({ n: 0, last: "", rnd: rig.seq([0.99]), cfg: CFG, forced: "stolpern" }), "stolpern");
  assert.strictEqual(Core.rollEvent({ n: 7, last: "", rnd: rig.seq([0]), cfg: CFG, forced: "aus" }), "");
});

test("beginLoad counts loads and resets on a shown event", function () {
  var store = Core.createEventStore(rig.memoryStorage(), "k");
  var load = Core.beginLoad(store, { rnd: rig.seq([0.99]), cfg: CFG });
  assert.strictEqual(load.name, "");
  assert.deepStrictEqual(store.read(), { n: 3, last: "" });
  load.started();
  assert.deepStrictEqual(store.read(), { n: 3, last: "" });

  var l2 = Core.beginLoad(store, { rnd: rig.seq([0, 0]), cfg: CFG });
  assert.strictEqual(l2.name, "rueckwaerts");
  assert.deepStrictEqual(store.read(), { n: 4, last: "" }, "rolled but not shown yet");
  l2.started();
  assert.deepStrictEqual(store.read(), { n: 0, last: "rueckwaerts" });
  store.write({ n: 9, last: "x" });
  l2.started();
  assert.deepStrictEqual(store.read(), { n: 9, last: "" }, "a second started() does nothing");
});

test("beginLoad: rolled but never started keeps n + 1, and the chance rises 10, 25, 40 %", function () {
  var store = Core.createEventStore(rig.memoryStorage({ k: '{"n":0,"last":"schnitt"}' }), "k");
  var chances = [];
  for (var i = 0; i < 4; i++) {
    chances.push(Core.eventChance(store.read().n, CFG));
    Core.beginLoad(store, { rnd: rig.seq([0.99]), cfg: CFG });
  }
  near(chances[0], 0.1);
  near(chances[1], 0.25);
  near(chances[2], 0.4);
  near(chances[3], 0.55);
  assert.strictEqual(store.read().last, "schnitt");
});

test("beginLoad with forced demo values", function () {
  var store = Core.createEventStore(null, "k");
  assert.strictEqual(Core.beginLoad(store, { rnd: rig.seq([0.99]), cfg: CFG, forced: "ueberlauf" }).name, "ueberlauf");
  assert.strictEqual(Core.beginLoad(store, { rnd: rig.seq([0]), cfg: CFG, forced: "aus" }).name, "");
});

test("sceneDemo only works with demo", function () {
  var empty = { event: "", end: "", pct: null, eventAt: null };
  assert.deepStrictEqual(Core.sceneDemo(false, { event: "schnitt", ende: "pfeifen", pct: "5", eventAt: "100" }), empty);
  assert.deepStrictEqual(Core.sceneDemo(true, {}), empty);
  assert.deepStrictEqual(Core.sceneDemo(true, undefined), empty);
  assert.deepStrictEqual(Core.sceneDemo(true, { event: "schnitt", ende: "pfeifen", pct: "50", eventAt: "1200" }),
    { event: "schnitt", end: "pfeifen", pct: 50, eventAt: 1200 });
  assert.strictEqual(Core.sceneDemo(true, { event: "aus" }).event, "aus");
  assert.strictEqual(Core.sceneDemo(true, { event: "nope" }).event, "");
  assert.strictEqual(Core.sceneDemo(true, { ende: "nope" }).end, "");
  ["-1", "101", "x", "1.5", "", "5e1"].forEach(function (v) { assert.strictEqual(Core.sceneDemo(true, { pct: v }).pct, null, v); });
  assert.strictEqual(Core.sceneDemo(true, { pct: "0" }).pct, 0);
  assert.strictEqual(Core.sceneDemo(true, { pct: "100" }).pct, 100);
  ["-1", "5501", "x"].forEach(function (v) { assert.strictEqual(Core.sceneDemo(true, { eventAt: v }).eventAt, null, v); });
  assert.strictEqual(Core.sceneDemo(true, { eventAt: "5500" }).eventAt, 5500);
});

// ---------------------------------------------------------------- runner

var FROM = { rueckwaerts: 0, rueckschlag: 60, falschesende: 20, ueberlauf: 25, restzeit: 2, schnitt: 20, stolpern: 10 };
var PHASES = {
  rueckwaerts: ["down", "back"],
  rueckschlag: ["drop", "hold", "back"],
  falschesende: ["fake", "joke", "back"],
  ueberlauf: ["up", "hold", "back"],
  restzeit: ["count"],
  schnitt: ["cut", "fall", "walk", "glue"],
  stolpern: ["fall", "help", "back"]
};

function runner(name, extra) {
  var o = { name: name, rnd: rig.seq([0]), cfg: CONFIG.events, scene: SCENE, onStart: function () {} };
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  return Core.createEventRunner(o);
}

function drive(r, real, step, input) {
  var out = [];
  for (var t = 0; t <= 8000; t += step) {
    var inp = { real: typeof real === "function" ? real(t) : real, busy: false, punched: false };
    Object.keys(input || {}).forEach(function (k) { inp[k] = input[k]; });
    var v = r.tick(t, inp);
    out.push({ t: t, v: v });
  }
  return out;
}

test("runner: every event waits for from, runs, ends within 5500 ms and then shows the real value", function () {
  NAMES.forEach(function (name) {
    var starts = 0;
    var r = runner(name, { onStart: function () { starts++; } });
    var below = Math.max(0, FROM[name] - 1);
    if (FROM[name] > 0) {
      var w = r.tick(0, { real: below, busy: false, punched: false });
      assert.strictEqual(w.state, "wait", name);
      assert.strictEqual(w.active, false);
      assert.strictEqual(w.display, below);
      assert.strictEqual(starts, 0);
    }
    var base = 1000;
    var seen = {};
    var first = null;
    var last = null;
    for (var te = 0; te <= 6500; te += 50) {
      var v = r.tick(base + te, { real: 80, busy: false, punched: false });
      if (first === null) first = base + te;
      assert.ok(v.display >= 0 && v.display <= 107, name + " display " + v.display);
      assert.strictEqual(v.pct, Math.round(v.display));
      assert.ok(Math.floor(v.pct) === v.pct);
      assert.strictEqual(v.name, name);
      if (v.state === "run") {
        assert.strictEqual(v.active, true);
        assert.ok(PHASES[name].indexOf(v.phase) >= 0, name + " phase " + v.phase);
        seen[v.phase] = true;
      }
      if (te > 5500) assert.strictEqual(v.state, "done", name + " te " + te);
      last = v;
    }
    PHASES[name].forEach(function (ph) { assert.ok(seen[ph], name + " never in phase " + ph); });
    assert.strictEqual(last.display, 80);
    assert.strictEqual(last.phase, "done");
    assert.strictEqual(last.active, false);
    assert.strictEqual(last.say, null);
    assert.strictEqual(starts, 1, name + " onStart once");
  });
});

test("runner: phase boundaries per table", function () {
  var bounds = {
    rueckwaerts: [[0, "down"], [3199, "down"], [3200, "back"], [4399, "back"], [4400, "done"]],
    rueckschlag: [[0, "drop"], [249, "drop"], [250, "hold"], [1500, "back"], [3999, "back"], [4000, "done"]],
    falschesende: [[0, "fake"], [1799, "fake"], [1800, "joke"], [2600, "back"], [3600, "done"]],
    ueberlauf: [[0, "up"], [1800, "hold"], [3200, "back"], [4200, "done"]],
    schnitt: [[0, "cut"], [800, "fall"], [1600, "walk"], [3400, "glue"], [4600, "done"]],
    stolpern: [[0, "fall"], [600, "help"], [3000, "back"], [4000, "done"]]
  };
  Object.keys(bounds).forEach(function (name) {
    bounds[name].forEach(function (b) {
      var r = runner(name);
      r.tick(0, { real: 70, busy: false, punched: false });
      var v = r.tick(b[0], { real: 70, busy: false, punched: false });
      assert.strictEqual(v.phase, b[1], name + " at " + b[0]);
    });
  });
});

test("runner: curves of rueckwaerts, rueckschlag, falschesende, ueberlauf, stolpern", function () {
  function at(name, p, t, q) {
    var r = runner(name);
    r.tick(0, { real: p, busy: false, punched: false });
    return r.tick(t, { real: q === undefined ? p : q, busy: false, punched: false });
  }
  assert.strictEqual(at("rueckwaerts", 40, 0).display, 100);
  near(at("rueckwaerts", 40, 1600).display, 50);
  assert.strictEqual(at("rueckwaerts", 40, 3200).display, 0);
  near(at("rueckschlag", 80, 0).display, 80);
  near(at("rueckschlag", 80, 125).display, 50);
  assert.strictEqual(at("rueckschlag", 80, 800).display, 20);
  assert.strictEqual(at("falschesende", 40, 100).display, 100);
  assert.strictEqual(at("falschesende", 40, 2000).display, 100);
  near(at("ueberlauf", 25, 900).display, 66);
  assert.strictEqual(at("ueberlauf", 25, 2500).display, 107);
  near(at("stolpern", 50, 300).display, 47);
  assert.strictEqual(at("stolpern", 50, 1000).display, 44);
});

test("runner: a new real value in the middle gives the new value at the end", function () {
  NAMES.forEach(function (name) {
    var r = runner(name);
    var end;
    for (var t = 0; t <= 6000; t += 50) {
      end = r.tick(t, { real: t < 1500 ? 62 : 77, busy: false, punched: false });
    }
    assert.strictEqual(end.display, 77, name);
    assert.strictEqual(end.pct, 77);
  });
});

test("runner: last phase approaches the real value of the tick", function () {
  var r = runner("rueckwaerts");
  r.tick(0, { real: 30, busy: false, punched: false });
  var v = r.tick(3800, { real: 30, busy: false, punched: false });
  assert.strictEqual(v.phase, "back");
  near(v.display, 30 * 600 / 1200);
});

test("runner: restzeit parts follow the config, one part per 1200 ms", function () {
  var parts = CONFIG.events.says.restzeit[0];
  var r = runner("restzeit");
  var v;
  for (var t = 0; t < parts * 1200; t += 100) {
    v = r.tick(t, { real: 40, busy: false, punched: false });
    assert.strictEqual(v.state, "run");
    assert.strictEqual(v.say.index, 0);
    assert.strictEqual(v.say.part, Math.floor(t / 1200));
    assert.strictEqual(v.display, 40);
  }
  v = r.tick(parts * 1200, { real: 40, busy: false, punched: false });
  assert.strictEqual(v.state, "done");
  assert.ok(parts * 1200 <= 4800);
});

test("runner: say index chosen at start, part only for falschesende and restzeit", function () {
  var r = runner("stolpern", { rnd: rig.seq([0.99]) });
  var v = r.tick(0, { real: 50, busy: false, punched: false });
  assert.deepStrictEqual(v.say, { index: CONFIG.events.says.stolpern - 1, part: 0 });
  var f = runner("falschesende", { rnd: rig.seq([0.5]) });
  var a = f.tick(0, { real: 50, busy: false, punched: false });
  var b = f.tick(2000, { real: 50, busy: false, punched: false });
  var c = f.tick(3000, { real: 50, busy: false, punched: false });
  assert.strictEqual(a.say.part, 0);
  assert.strictEqual(b.say.part, 1);
  assert.strictEqual(c.say.part, 1);
  assert.strictEqual(a.say.index, b.say.index);
  var d = runner("rueckwaerts").tick(0, { real: 50, busy: false, punched: false });
  assert.strictEqual(d.say.part, 0);
});

test("runner: schnitt gives piece and cut only in fall, walk, glue", function () {
  var r = runner("schnitt");
  var gap = Core.sceneGap(60, SCENE);
  var c = 60 - gap;
  [[0, false], [799, false], [800, true], [1600, true], [3400, true], [4599, true], [4600, false]].forEach(function (x) {
    var v = r.tick(x[0], { real: 60, busy: false, punched: false });
    if (x[1]) {
      near(v.cut, c);
      near(v.piece.left, c);
      near(v.piece.width, 60 - c);
    } else {
      assert.strictEqual(v.cut, null, "t " + x[0]);
      assert.strictEqual(v.piece, null);
    }
  });
  var fall = runner("schnitt");
  fall.tick(0, { real: 60, busy: false, punched: false });
  near(fall.tick(1000, { real: 60, busy: false, punched: false }).display, c);
  near(fall.tick(2000, { real: 60, busy: false, punched: false }).display, c);
  var low = runner("schnitt");
  low.tick(0, { real: 20, busy: false, punched: false });
  assert.ok(low.tick(1000, { real: 20, busy: false, punched: false }).cut >= 0);
});

test("runner: onStart exactly once, not before the start", function () {
  var n = 0;
  var r = runner("ueberlauf", { onStart: function () { n++; } });
  r.tick(0, { real: 10, busy: false, punched: false });
  assert.strictEqual(n, 0);
  for (var t = 100; t < 7000; t += 100) r.tick(t, { real: 30, busy: false, punched: false });
  assert.strictEqual(n, 1);
});

test("runner: no event name is done at once", function () {
  var r = runner("");
  var v = r.tick(0, { real: 33.4, busy: false, punched: false });
  assert.strictEqual(v.state, "done");
  assert.strictEqual(v.name, "");
  assert.strictEqual(v.display, 33.4);
  assert.strictEqual(v.pct, 33);
  assert.strictEqual(v.active, false);
  assert.strictEqual(v.say, null);
});

test("punch: no start from punchAt, after the punch, or after a jump 25 to 90", function () {
  var n = 0;
  var r = runner("ueberlauf", { onStart: function () { n++; } });
  assert.strictEqual(r.tick(0, { real: 90, busy: false, punched: false }).state, "wait");
  assert.strictEqual(r.tick(500, { real: 93, busy: false, punched: false }).state, "wait");
  assert.strictEqual(n, 0);
  var r2 = runner("rueckwaerts", { onStart: function () { n++; } });
  assert.strictEqual(r2.tick(0, { real: 50, busy: false, punched: true }).state, "wait");
  assert.strictEqual(n, 0);
  var r3 = runner("ueberlauf", { onStart: function () { n++; } });
  r3.tick(0, { real: 22, busy: false, punched: false });
  assert.strictEqual(r3.tick(4000, { real: 90, busy: false, punched: false }).state, "wait");
  assert.strictEqual(n, 0);
  assert.strictEqual(r3.tick(4100, { real: 90, busy: false, punched: false }).display, 90);
});

test("troll: busy before the start blocks it, busy in the middle pauses", function () {
  var n = 0;
  var r = runner("rueckwaerts", { onStart: function () { n++; } });
  var w = r.tick(0, { real: 40, busy: true, punched: false });
  assert.strictEqual(w.state, "wait");
  assert.strictEqual(n, 0);
  r.tick(100, { real: 40, busy: false, punched: false });
  var before = r.tick(600, { real: 40, busy: false, punched: false });
  assert.strictEqual(before.state, "run");
  var p = r.tick(1000, { real: 41, busy: true, punched: false });
  assert.strictEqual(p.state, "pause");
  assert.strictEqual(p.phase, "pause");
  assert.strictEqual(p.active, false);
  assert.strictEqual(p.display, 41);
  assert.strictEqual(p.say, null);
  assert.strictEqual(p.piece, null);
  r.tick(5000, { real: 41, busy: true, punched: false });
  var after = r.tick(5100, { real: 40, busy: false, punched: false });
  assert.strictEqual(after.state, "run");
  assert.strictEqual(after.phase, "down");
  near(after.display, 100 - 100 * 500 / 3200);
});

test("troll: total event time stays within 5500 ms even with pauses", function () {
  var r = runner("restzeit");
  var running = 0;
  var prev = 0;
  for (var t = 0; t < 30000; t += 50) {
    var busy = t >= 1000 && t < 4000;
    var v = r.tick(t, { real: 40, busy: busy, punched: false });
    if (v.state === "run") running += t - prev;
    prev = t;
  }
  assert.ok(running <= 5500, "ran " + running);
});

test("freezeAt holds the event time and the view is inactive", function () {
  var r = runner("ueberlauf", { freezeAt: 900 });
  var a = r.tick(0, { real: 25, busy: false, punched: false });
  var b = r.tick(4000, { real: 25, busy: false, punched: false });
  assert.strictEqual(a.state, "run");
  assert.strictEqual(a.active, false);
  assert.strictEqual(b.active, false);
  assert.strictEqual(a.display, b.display);
  near(a.display, 25 + (107 - 25) * 900 / 1800);
  assert.strictEqual(a.phase, "up");
});

test("eventText picks the right form", function () {
  var t = { event_stolpern_says: ["a", "b"], event_falschesende_says: [["x", "y"], ["z", "w"]], event_restzeit_says: [["1", "2", "3"]] };
  assert.strictEqual(Core.eventText(t, "stolpern", { index: 1, part: 0 }), "b");
  assert.strictEqual(Core.eventText(t, "falschesende", { index: 1, part: 1 }), "w");
  assert.strictEqual(Core.eventText(t, "restzeit", { index: 0, part: 2 }), "3");
  assert.strictEqual(Core.eventText(t, "stolpern", null), "");
});

test("runner: property loop with random reals never leaves 0..107 and always ends on the real value", function () {
  var rnd = rig.lcg(11);
  for (var k = 0; k < 40; k++) {
    var name = NAMES[k % 7];
    var r = runner(name, { rnd: rnd });
    var real = 30 + rnd() * 30;
    var v;
    for (var t = 0; t <= 14000; t += 37) {
      real = Math.min(89, real + rnd() * 0.05);
      v = r.tick(t, { real: real, busy: false, punched: false });
      assert.ok(v.display >= 0 && v.display <= 107, name + " " + v.display);
    }
    assert.strictEqual(v.display, real);
  }
});

test("B1: a troll pause is not event time: after 8 s the event continues where it stood", function () {
  var r = runner("rueckwaerts");
  r.tick(0, { real: 40, busy: false, punched: false });
  var before = r.tick(500, { real: 40, busy: false, punched: false });
  assert.strictEqual(before.state, "run");
  assert.strictEqual(r.tick(600, { real: 40, busy: true, punched: false }).state, "pause");
  var after = r.tick(8600, { real: 40, busy: false, punched: false });
  assert.strictEqual(after.state, "run");
  assert.strictEqual(after.phase, "down");
  near(after.display, 100 - 100 * 500 / 3200);
});

test("B5: the cut sits at the tip of the traitor, one figure width before the gap", function () {
  var r = runner("schnitt");
  r.tick(0, { real: 60, busy: false, punched: false, figPct: 3 });
  var v = r.tick(1000, { real: 60, busy: false, punched: false, figPct: 3 });
  near(v.cut, 60 - Core.sceneGap(60, SCENE) - 3);
  near(v.piece.left, v.cut);
  near(v.piece.width, 60 - v.cut);
});
