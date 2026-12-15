"use strict";
// Spec 007, Nachtrag 2026-12-12: Leons Abnahme im Browser. Tests first (A9 for R7 to R9).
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
var htmlSrc = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

// ---------------------------------------------------------------- R7 left louder: 100 percent at the right, 200 at the left

test("A9 R7: left louder runs from 1 (far right) to 2 (far left) and never below 1, whatever minGain says", function () {
  assert.strictEqual(Core.leftLouderGain(1, FLOOR), 1);
  assert.strictEqual(Core.leftLouderGain(0, FLOOR), 2);
  assert.strictEqual(Core.leftLouderGain(0.5, FLOOR), 1.5);
  var last = 3;
  for (var pos = -0.5; pos <= 1.5001; pos += 0.01) {
    var g = Core.leftLouderGain(pos, FLOOR);
    assert.ok(g >= 1 - 1e-12 && g <= 2 + 1e-12, "pos " + pos + ": " + g);
    assert.ok(g <= last + 1e-12, "louder to the left");
    last = g;
  }
  assert.strictEqual(Core.leftLouderPos(1, FLOOR), 1);
  assert.strictEqual(Core.leftLouderPos(2, FLOOR), 0);
  assert.strictEqual(Core.leftLouderPos(0.2, FLOOR), 1, "a stored value below 1 sits at the far right");
  var s = Core.leftLouderStart(0.1, FLOOR);
  assert.strictEqual(Core.percentText(s.gain), "100 %");
  assert.strictEqual(s.pos, 1);
});

// ---------------------------------------------------------------- R8 jitter: about +-15 percent

test("A9 R8: the jitter swings by at least 0.12 each way, also at base 0 and base 1, never below minGain or above 1", function () {
  assert.ok(Core.JITTER_AMP >= 0.12 && Core.JITTER_AMP <= 0.2, "amplitude " + Core.JITTER_AMP);
  [0, 1, FLOOR, 0.5, 0.97].forEach(function (base) {
    var lo = Core.jitterValue(base, function () { return 0; }, FLOOR, Core.JITTER_AMP);
    var hi = Core.jitterValue(base, function () { return 0.999999; }, FLOOR, Core.JITTER_AMP);
    var mid = Core.jitterValue(base, function () { return 0.5; }, FLOOR, Core.JITTER_AMP);
    assert.ok(hi - mid >= 0.12 - 1e-6, "base " + base + " up: " + (hi - mid));
    assert.ok(mid - lo >= 0.12 - 1e-6, "base " + base + " down: " + (mid - lo));
    assert.ok(lo >= FLOOR - 1e-12 && hi <= 1 + 1e-12, "within minGain..1");
  });
  var j = Core.createJitter({ rnd: lcg(5), min: FLOOR, intervalMs: 60 });
  [0, 1].forEach(function (base) {
    j.setBase(base);
    var lo = 2;
    var hi = -1;
    for (var k = 0; k < 600; k++) {
      var v = j.step(0.07, false);
      if (v === null) continue;
      assert.ok(v >= FLOOR - 1e-12 && v <= 1 + 1e-12);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    assert.ok(hi - lo >= 0.24, "createJitter without amp swings " + (hi - lo) + " at base " + base);
  });
  assert.ok(/amp:\s*Core\.JITTER_AMP/.test(appSrc), "the page uses the amplitude");
});

// ---------------------------------------------------------------- R9 mute is loading

function runTo99(bar) {
  for (var ms = 0; ms <= 120000; ms += 50) if (bar.tick(ms) >= 99) return ms;
  return -1;
}

test("A9 R9: the bar needs about 20 s to 99 percent on a stand-in clock (18 to 23 s)", function () {
  for (var seed = 1; seed <= 20; seed++) {
    var bar = Core.createLoadingBar({ rnd: lcg(seed * 7919), says: 9 });
    var ms = runTo99(bar);
    assert.ok(ms >= 18000 && ms <= 23000, "seed " + seed + ": " + ms + " ms");
  }
  assert.strictEqual(Core.loadingPercent(0), 0);
  assert.ok(Core.loadingPercent(1e9) === 99, "never above 99");
});

function barTroll(seed, gain) {
  var r = makePlayer({});
  r.player.start();
  if (typeof gain === "number") r.player.setGain(gain, true);
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(seed || 2), t: LANG.de, minGain: FLOOR });
  troll.click();
  return { troll: troll, r: r };
}

test("A9 R9: lowering the slider sets the bar back in proportion, raising it does not lower it", function () {
  var x = barTroll(2);
  var p0 = x.troll.tick(10000);
  assert.ok(p0 > 20 && p0 < 99, "somewhere on the way: " + p0);
  x.r.player.setGain(0.5, true);
  x.troll.gainChanged();
  var p1 = x.troll.tick(10000);
  assert.ok(Math.abs(p1 - p0 * 0.5) <= 1, "halved: " + p0 + " -> " + p1);
  assert.strictEqual(x.troll.view().bar, p1);
  x.r.player.setGain(0.25, true);
  x.troll.gainChanged();
  var p2 = x.troll.tick(10000);
  assert.ok(Math.abs(p2 - p0 * 0.25) <= 1, "quartered: " + p2);
  x.r.player.setGain(0.9, true);
  x.troll.gainChanged();
  assert.ok(x.troll.tick(10000) >= p2, "louder does not push it back");
  assert.ok(x.troll.view().bar >= p2, "and not the shown value either");
  // From the new level it climbs again, never above 99.
  var later = x.troll.tick(40000);
  assert.ok(later > p2 && later <= 99, "climbs again: " + later);
  // Silence sets it to zero.
  x.r.player.setGain(0, true);
  x.troll.gainChanged();
  assert.strictEqual(x.troll.tick(40000), 0);
});

test("A9 R9: the bar set back while it waits at 99 percent wakes up and loads again", function () {
  var x = barTroll(3);
  var t = 0;
  for (; t < 80000 && x.troll.barIdle() === 0; t += 50) x.troll.tick(t);
  assert.ok(x.troll.barIdle() !== 0, "it waits or rests at 99");
  assert.strictEqual(x.troll.view().bar, 99);
  x.r.player.setGain(0.5, true);
  x.troll.gainChanged();
  assert.strictEqual(x.troll.barIdle(), 0, "moving again");
  assert.ok(Math.abs(x.troll.tick(t + 10) - 49) <= 2, "half of 99");
});

test("A9 R9: every further click on the speaker makes it 10 percent louder up to gainMax and adds a sentence", function () {
  var x = barTroll(4, 0.5);
  var seen = {};
  assert.strictEqual(x.troll.view().louder, "", "the first click only starts the bar");
  assert.strictEqual(x.r.player.gain(), 0.5, "the first click changes nothing");
  var g = 0.5;
  for (var i = 0; i < 4; i++) {
    var v = x.troll.click();
    g = Math.round((g + 0.1) * 100) / 100;
    assert.ok(Math.abs(x.r.player.gain() - g) < 1e-9, "click " + i + ": " + x.r.player.gain());
    assert.ok(v.louder && LANG.de.troll_louder.indexOf(v.louder) >= 0, "a sentence from the list: " + v.louder);
    seen[v.louder] = true;
    x.r.timers.advance(5000);
  }
  assert.ok(Object.keys(seen).length >= 2, "the sentences change");
  for (var k = 0; k < 20; k++) x.troll.click();
  assert.strictEqual(x.r.player.gain(), 1, "capped at gainMax");
  x.r.player.setGainMax(2);
  x.troll.click();
  assert.ok(Math.abs(x.r.player.gain() - 1.1) < 1e-9, "gainMax 2 allows more: " + x.r.player.gain());
  // A louder click does not set the bar back.
  var before = x.troll.tick(30000);
  x.troll.click();
  assert.ok(x.troll.tick(30000) >= before - 0, "bar not lowered by louder");
});

test("A9 R9: the sentences exist at least three times in de and en, are whole sentences, and follow the language", function () {
  ["de", "en"].forEach(function (l) {
    var list = LANG[l].troll_louder;
    assert.ok(Array.isArray(list) && list.length >= 3, l + " has " + (list && list.length));
    list.forEach(function (s) {
      assert.ok(/[.!?]$/.test(s) && s.indexOf("  ") < 0 && s.length >= 20, l + ": " + s);
    });
    assert.strictEqual(new Set(list).size, list.length, "no duplicates");
  });
  assert.strictEqual(LANG.de.troll_louder.length, LANG.en.troll_louder.length);
  var x = barTroll(5, 0.5);
  var v = x.troll.click();
  var idx = LANG.de.troll_louder.indexOf(v.louder);
  assert.ok(idx >= 0);
  x.troll.setTexts(LANG.en);
  assert.strictEqual(x.troll.view().louder, LANG.en.troll_louder[idx]);
});

test("A9 R9: the page wires it: the slider calls gainChanged, the extra sentence is drawn, the cache version is 017", function () {
  assert.ok(/button\.gainChanged\(/.test(appSrc), "the page tells the prank about the slider");
  assert.ok(/v\.louder/.test(appSrc), "the page draws the extra sentence");
  ["style.css", "config.js", "lang.js", "core.js", "app.js"].forEach(function (f) {
    assert.ok(htmlSrc.indexOf(f + "?v=023") >= 0, f);
  });
  assert.ok(htmlSrc.indexOf("?v=016") < 0);
});
