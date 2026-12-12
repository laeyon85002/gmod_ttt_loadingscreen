"use strict";
// Spec 007, review findings (see specs/007-trolle-3/review.md). Tests first: each one was red before its fix.
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");
var rig = require("./rig.js");

var lcg = rig.lcg;
var makePlayer = rig.makePlayer;
var FLOOR = CONFIG.troll.minGain;

var appSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

// ---------------------------------------------------------------- finding 1: the flight stays reachable-proof

test("F1a: a return under the resting mouse is postponed, the pill comes home once the mouse is away", function () {
  var near = CONFIG.troll.fleeNear;
  var home = { x: 1600, y: 60, w: 196, h: 43 };
  var mouse = { x: 1650, y: 80 };
  var timers = rig.clockTimers();
  var homeCount = 0;
  var fh = Core.createFleeHome({
    near: near,
    returnMs: CONFIG.troll.fleeReturnMs,
    timers: timers,
    mouse: function () { return mouse; },
    home: function () { return home; },
    onHome: function () { homeCount++; }
  });
  fh.arm();
  timers.advance(CONFIG.troll.fleeReturnMs);
  assert.strictEqual(homeCount, 0, "the mouse rests on the home place: the pill stays away");
  timers.advance(CONFIG.troll.fleeReturnMs * 5);
  assert.strictEqual(homeCount, 0, "still waiting after many periods");
  // A mouse within near of the home place also keeps it away.
  mouse = { x: home.x - near + 5, y: 80 };
  timers.advance(CONFIG.troll.fleeReturnMs);
  assert.strictEqual(homeCount, 0, "just inside near");
  mouse = { x: home.x - near - 5, y: 80 };
  timers.advance(CONFIG.troll.fleeReturnMs);
  assert.strictEqual(homeCount, 1, "the mouse left: home");
  timers.advance(CONFIG.troll.fleeReturnMs * 3);
  assert.strictEqual(homeCount, 1, "and only once");
});

test("F1a: arm() again restarts the wait, an unknown mouse does not keep the pill away, cancel() stops it", function () {
  var timers = rig.clockTimers();
  var count = 0;
  var fh = Core.createFleeHome({
    near: 80, returnMs: 4000, timers: timers,
    mouse: function () { return null; },
    home: function () { return { x: 0, y: 0, w: 10, h: 10 }; },
    onHome: function () { count++; }
  });
  fh.arm();
  timers.advance(3000);
  fh.arm();
  timers.advance(3000);
  assert.strictEqual(count, 0, "restarted");
  timers.advance(1000);
  assert.strictEqual(count, 1, "no known mouse: home after the time");
  fh.arm();
  fh.cancel();
  timers.advance(10000);
  assert.strictEqual(count, 1);
  assert.strictEqual(timers.pending(), 0);
});

test("F1b: the throttle catches up: the last discarded event is handled at the end of the pause", function () {
  var timers = rig.clockTimers();
  var seen = [];
  var th = Core.createTrailing({
    ms: 40,
    now: function () { return timers.now(); },
    timers: timers,
    fn: function (v) { seen.push(v); }
  });
  th.call("a");
  assert.deepStrictEqual(seen, ["a"], "the first one runs at once");
  timers.advance(10);
  th.call("b");
  timers.advance(10);
  th.call("c");
  assert.deepStrictEqual(seen, ["a"], "discarded for now");
  timers.advance(19);
  assert.deepStrictEqual(seen, ["a"], "not yet at 39 ms");
  timers.advance(1);
  assert.deepStrictEqual(seen, ["a", "c"], "the last one runs at the end of the pause, the middle one is dropped");
  timers.advance(500);
  assert.deepStrictEqual(seen, ["a", "c"], "nothing more without a new event");
  // A call after a long pause runs at once again.
  th.call("d");
  assert.deepStrictEqual(seen, ["a", "c", "d"]);
  assert.strictEqual(timers.pending(), 0);
});

test("F1: the page uses the return check and the trailing throttle, and remembers the mouse before it throttles", function () {
  assert.ok(/Core\.createFleeHome\(/.test(appSrc), "the return goes through createFleeHome");
  assert.ok(/Core\.createTrailing\(/.test(appSrc), "the move handler is throttled with a trailing call");
  var fn = appSrc.slice(appSrc.indexOf("function onMouseMove"), appSrc.indexOf("function startButtonTroll"));
  assert.ok(/lastMouse\s*=/.test(fn), "the mouse is stored for every event");
  assert.ok(!/now - lastMove < 40/.test(fn), "no plain throttle that drops events");
});

// ---------------------------------------------------------------- finding 2: jitter with a quiet base

test("F2: the knob also moves at base 0 and base 1 (the base is clamped to minGain + amp .. 1 - amp first)", function () {
  var amp = 0.05;
  [0, 1, FLOOR, 0.98, 0.5].forEach(function (base) {
    var seen = {};
    var lo = 2;
    var hi = -1;
    var rnd = lcg(33 + Math.round(base * 100));
    for (var i = 0; i < 400; i++) {
      var v = Core.jitterValue(base, rnd, FLOOR, amp);
      assert.ok(v >= FLOOR - 1e-12 && v <= 1 + 1e-12, "base " + base + ": " + v);
      seen[Math.round(v * 1000)] = true;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    assert.ok(Object.keys(seen).length > 20, "base " + base + " gives many different values, not one fixed one");
    assert.ok(hi - lo > 0.08, "base " + base + " spans nearly twice amp: " + (hi - lo));
  });
  var j = Core.createJitter({ rnd: lcg(8), min: FLOOR, amp: amp, intervalMs: 60 });
  [0, 1].forEach(function (base) {
    j.setBase(base);
    var values = [];
    for (var k = 0; k < 300; k++) {
      var s = j.step(0.07, false);
      if (s !== null) values.push(s);
    }
    var distinct = {};
    values.forEach(function (x) { distinct[Math.round(x * 1000)] = true; });
    assert.ok(Object.keys(distinct).length > 10, "createJitter at base " + base + " shakes");
  });
});

// ---------------------------------------------------------------- finding 3: wrong button never makes it quieter

test("F3: the wrong button never lowers the volume, also with the left-louder range up to 2", function () {
  var r = makePlayer({});
  r.player.start();
  r.player.setGainMax(2);
  r.player.setGain(1.8, true);
  var troll = Core.createButtonTroll("falsch", { player: r.player, timers: r.timers, rnd: lcg(3), t: LANG.de, minGain: FLOOR });
  troll.click();
  assert.ok(r.player.gain() >= 1.8 - 1e-9, "from 1.8 not below 1.8: " + r.player.gain());
  assert.ok(r.player.gain() <= 2, "and not above gainMax");
  r.player.setGain(2, true);
  troll.click();
  assert.strictEqual(r.player.gain(), 2, "at the top it stays");
  // The normal range is as before: +10 percent, at most 1.
  var r2 = makePlayer({});
  r2.player.start();
  r2.player.setGain(0.5, true);
  var t2 = Core.createButtonTroll("falsch", { player: r2.player, timers: r2.timers, rnd: lcg(3), t: LANG.de, minGain: FLOOR });
  t2.click();
  assert.ok(Math.abs(r2.player.gain() - 0.6) < 1e-9, "0.5 -> 0.6: " + r2.player.gain());
  r2.player.setGain(0.95, true);
  t2.click();
  assert.strictEqual(r2.player.gain(), 1);
  r2.player.setGain(0, true);
  t2.click();
  assert.ok(Math.abs(r2.player.gain() - (FLOOR + 0.1)) < 1e-9, "from silence it starts at minGain: " + r2.player.gain());
});

// ---------------------------------------------------------------- finding 4: the shy knob

test("F4: only full volume can be set: a held knob pulled to the left slips back to 1, the start value is 1", function () {
  var near = 0.15;
  for (var m = -0.5; m <= 1.5; m += 0.01) {
    assert.strictEqual(Core.shyHeld(m, near), 1, "mouse at " + m);
  }
  [0, 0.2, 0.5, 0.9999, 1, undefined, NaN].forEach(function (g) {
    assert.strictEqual(Core.shyStart(g), 1, "start from " + g);
  });
  assert.strictEqual(Core.shyGrabbable(Core.shyStart(0.3)), true, "the start value is grabbable");
  var fn = appSrc.slice(appSrc.indexOf("function buildShy"), appSrc.indexOf("function buildBinary"));
  assert.ok(/Core\.shyStart\(/.test(fn) && /Core\.shyHeld\(/.test(fn), "the page uses both");
  assert.ok(!/pos = Math\.min\(1, Math\.max\(0, x\)\)/.test(fn), "a held knob no longer follows the mouse to any value");
});

// ---------------------------------------------------------------- finding 5: left louder display at the start

test("F5: the start display of left louder comes from the knob position, never below 100 percent (spec 007, addendum R7)", function () {
  var s = Core.leftLouderStart(0.1, FLOOR);
  assert.strictEqual(Core.percentText(s.gain), "100 %", "a stored 10 percent shows as 100 percent");
  assert.ok(Math.abs(s.pos - 1) < 1e-9, "the knob sits at the far right");
  var s2 = Core.leftLouderStart(1.8, FLOOR);
  assert.strictEqual(Core.percentText(s2.gain), "180 %");
  var s3 = Core.leftLouderStart(1, FLOOR);
  assert.strictEqual(Core.percentText(s3.gain), "100 %");
  [0, 0.2, 0.4, 0.75, 1, 1.5, 2].forEach(function (g) {
    var st = Core.leftLouderStart(g, FLOOR);
    assert.strictEqual(st.gain, Core.leftLouderGain(st.pos, FLOOR), "gain " + g + " is read from the position");
    assert.ok(st.gain >= 1 - 1e-12 && st.gain <= 2);
  });
  var fn = appSrc.slice(appSrc.indexOf("function buildLeftLouder"), appSrc.indexOf("function ballPlace"));
  assert.ok(/Core\.leftLouderStart\(/.test(fn), "the page uses it");
});

// ---------------------------------------------------------------- finding 8: the mute text

test("F8: the spent-mute hint is one whole sentence with a verb, at most 48 characters", function () {
  assert.strictEqual(LANG.de.troll_mute_spent, "Deine Stummschaltung ist leider aufgebraucht.");
  assert.strictEqual(LANG.en.troll_mute_spent, "Sorry, your one mute is used up.");
  ["de", "en"].forEach(function (l) {
    assert.ok(LANG[l].troll_mute_spent.length <= 48, l + " " + LANG[l].troll_mute_spent.length);
  });
});
