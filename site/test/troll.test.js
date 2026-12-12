"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");

var root = path.join(__dirname, "..");
var ID = "76561198000000001";
var OTHER = "76561198000000002";

function fakeAudio() {
  return {
    src: "", volume: 1, preload: "", onended: null, onerror: null, onplaying: null,
    play: function () {},
    pause: function () {}
  };
}

function fakeTimers() {
  var queue = [];
  return {
    set: function (fn, ms) { queue.push({ fn: fn, ms: ms }); return queue.length; },
    clear: function () { queue = []; },
    flush: function () {
      var guard = 0;
      while (queue.length && guard++ < 100) queue.shift().fn();
    },
    pending: function () { return queue.length; }
  };
}

function memoryVolume(v) {
  return { get: function () { return v; }, set: function (x) { v = x; }, value: function () { return v; } };
}

function makePlayer(over) {
  var o = {
    audio: fakeAudio(),
    tracks: [{ file: "a.ogg", title: "A", artist: "X", license: "CC0" }],
    rnd: function () { return 0; },
    store: { isOn: function () { return true; }, set: function () {} },
    damping: 0.3,
    fadeMs: 500,
    timers: fakeTimers()
  };
  Object.keys(over || {}).forEach(function (k) { o[k] = over[k]; });
  return { player: Core.createMusicPlayer(o), opts: o };
}

// ---------------------------------------------------------------- A1 who gets trolled

test("A1: a SteamID in the list is trolled, one outside is not", function () {
  assert.strictEqual(Core.trollPlan(ID, [ID], "", Math.random).troll, true);
  assert.strictEqual(Core.trollPlan(OTHER, [ID], "", Math.random).troll, false);
});

test("A1: no SteamID, an empty list or a broken list trolls nobody", function () {
  assert.strictEqual(Core.trollPlan("", [ID], "", Math.random).troll, false);
  assert.strictEqual(Core.trollPlan(undefined, [ID], "", Math.random).troll, false);
  assert.strictEqual(Core.trollPlan(ID, [], "", Math.random).troll, false);
  assert.strictEqual(Core.trollPlan(ID, undefined, "", Math.random).troll, false);
  assert.strictEqual(Core.trollPlan(ID, "76561198000000001", "", Math.random).troll, false);
});

test("A1: the kind is rolled from the four kinds, the random value picks it", function () {
  assert.deepStrictEqual(Core.TROLL_KINDS, ["wurf", "rutsch", "binaer", "wuerfel"]);
  Core.TROLL_KINDS.forEach(function (kind, i) {
    var plan = Core.trollPlan(ID, [ID], "", function () { return (i + 0.5) / 4; });
    assert.strictEqual(plan.kind, kind);
  });
  assert.strictEqual(Core.trollPlan(ID, [ID], "", function () { return 0.999999; }).kind, "wuerfel");
  assert.strictEqual(Core.trollPlan(ID, [ID], "", function () { return 1; }).kind, "wuerfel");
});

test("A1: ?troll=1 forces the prank, ?troll=<kind> a kind, even without SteamID", function () {
  var plan = Core.trollPlan("", [], "1", function () { return 0; });
  assert.strictEqual(plan.troll, true);
  assert.strictEqual(plan.kind, "wurf");
  Core.TROLL_KINDS.forEach(function (kind) {
    var p = Core.trollPlan("", [], kind, Math.random);
    assert.strictEqual(p.troll, true);
    assert.strictEqual(p.kind, kind);
  });
  assert.strictEqual(Core.trollPlan("", [], "unsinn", Math.random).troll, false);
  assert.strictEqual(Core.trollPlan("", [], "0", Math.random).troll, false);
});

test("A1: a plan without a prank has no kind", function () {
  assert.strictEqual(Core.trollPlan(OTHER, [ID], "", Math.random).kind, "");
});

// ---------------------------------------------------------------- A2 volume chain and storage

test("A2: the volume store defaults to 1 and keeps what was saved", function () {
  var data = {};
  var storage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); }
  };
  var store = Core.createVolumeStore(storage, "k");
  assert.strictEqual(store.get(), 1);
  store.set(0.35);
  assert.strictEqual(store.get(), 0.35);
});

test("A2: the volume store clamps and ignores garbage", function () {
  var data = { k: "7" };
  var storage = { getItem: function (k) { return data[k]; }, setItem: function (k, v) { data[k] = String(v); } };
  var store = Core.createVolumeStore(storage, "k");
  assert.strictEqual(store.get(), 1);
  data.k = "-3";
  assert.strictEqual(store.get(), 0);
  ["abc", "", "NaN", undefined, null].forEach(function (bad) {
    data.k = bad;
    assert.strictEqual(store.get(), 1, String(bad));
  });
  store.set(9);
  assert.strictEqual(data.k, "1");
  store.set(-1);
  assert.strictEqual(data.k, "0");
});

test("A2: a throwing or missing storage means 1 and no error", function () {
  var broken = {
    getItem: function () { throw new Error("denied"); },
    setItem: function () { throw new Error("denied"); }
  };
  var store = Core.createVolumeStore(broken, "k");
  assert.strictEqual(store.get(), 1);
  assert.doesNotThrow(function () { store.set(0.5); });
  var none = Core.createVolumeStore(null, "k");
  assert.strictEqual(none.get(), 1);
  assert.doesNotThrow(function () { none.set(0.5); });
});

test("A2: effective volume is GMod volume times damping times the slider", function () {
  var m = makePlayer({ volumeStore: memoryVolume(0.5) });
  m.player.start();
  m.player.setVolume(0.8);
  m.opts.timers.flush();
  assert.ok(Math.abs(m.opts.audio.volume - 0.8 * 0.3 * 0.5) < 1e-9, String(m.opts.audio.volume));
});

test("A2: the slider starts at the saved value", function () {
  var m = makePlayer({ volumeStore: memoryVolume(0.25) });
  assert.strictEqual(m.player.gain(), 0.25);
  m.player.start();
  assert.ok(Math.abs(m.opts.audio.volume - 0.5 * 0.3 * 0.25) < 1e-9);
});

test("A2: setGain clamps to 0..1 and saves unless told not to", function () {
  var vs = memoryVolume(1);
  var m = makePlayer({ volumeStore: vs });
  m.player.setGain(3);
  assert.strictEqual(m.player.gain(), 1);
  assert.strictEqual(vs.value(), 1);
  m.player.setGain(-2);
  assert.strictEqual(m.player.gain(), 0);
  assert.strictEqual(vs.value(), 0);
  m.player.setGain(0.4, true);
  assert.strictEqual(m.player.gain(), 0.4);
  assert.strictEqual(vs.value(), 0);
  m.player.setGain("x");
  assert.strictEqual(m.player.gain(), 1);
});

test("A2: without a volume store the slider still works", function () {
  var m = makePlayer();
  assert.strictEqual(m.player.gain(), 1);
  m.player.start();
  m.player.setGain(0.5);
  assert.ok(Math.abs(m.opts.audio.volume - 0.5 * 0.3 * 0.5) < 1e-9);
});

test("A2: a change during a fade counts at the next step", function () {
  var m = makePlayer({ volumeStore: memoryVolume(1) });
  m.player.start();
  m.player.toggle(); // off, fade out
  m.opts.timers.flush();
  m.player.toggle(); // on, fade in
  m.player.setGain(0.5);
  m.opts.timers.flush();
  assert.ok(Math.abs(m.opts.audio.volume - 0.5 * 0.3 * 0.5) < 1e-9, String(m.opts.audio.volume));
});

test("A2: dragging the slider while the music is off does not switch it on", function () {
  var m = makePlayer({ volumeStore: memoryVolume(1), store: { isOn: function () { return false; }, set: function () {} } });
  m.player.start();
  m.player.setGain(0.7);
  assert.strictEqual(m.player.state().on, false);
  assert.strictEqual(m.opts.audio.volume, 1, "audio untouched while off");
});

test("R5: a troll slider never sets more than the damped GMod volume", function () {
  var m = makePlayer({ volumeStore: memoryVolume(1) });
  m.player.start();
  m.player.setVolume(0.6);
  [0, 0.3, 1, 1.5, 99].forEach(function (g) {
    m.player.setGain(g);
    assert.ok(m.opts.audio.volume <= 0.6 * 0.3 + 1e-9, "gain " + g);
  });
});

// ---------------------------------------------------------------- A3 troll cores

test("A3 throw: landing point from speed and angle, clamped to 0..1", function () {
  // range = v^2 * sin(2a) / G with G = THROW_G
  var g = Core.THROW_G;
  var v = 1;
  var expected = v * v / g;
  assert.ok(Math.abs(Core.throwLanding(0, v, Math.PI / 4) - expected) < 1e-9);
  assert.ok(Math.abs(Core.throwLanding(0.2, v, Math.PI / 4) - (0.2 + expected)) < 1e-9);
  assert.strictEqual(Core.throwLanding(0.5, 50, Math.PI / 4), 1);
  assert.strictEqual(Core.throwLanding(0.5, 50, 3 * Math.PI / 4), 0, "to the left");
  assert.strictEqual(Core.throwLanding(0.5, 0, Math.PI / 4), 0.5, "no speed, no flight");
  assert.ok(Math.abs(Core.throwLanding(0, v, Math.PI / 2)) < 1e-9, "straight up lands where it started");
});

test("A3 throw: pulling back to the left and down launches to the right", function () {
  var p = Core.throwPull(-0.3, -0.3);
  assert.ok(p.v > 0);
  assert.ok(Math.abs(p.angle - Math.PI / 4) < 1e-9);
  assert.ok(Core.throwLanding(0, p.v, p.angle) > 0);
  var left = Core.throwPull(0.3, -0.3);
  assert.ok(left.angle > Math.PI / 2);
  var none = Core.throwPull(0, 0);
  assert.strictEqual(none.v, 0);
});

test("A3 throw: the pull is limited, so one long pull cannot fly farther than the bar", function () {
  var p = Core.throwPull(-50, -50);
  assert.ok(p.v <= Core.THROW_MAX_V + 1e-9);
  assert.ok(Core.throwLanding(0, p.v, p.angle) <= 1);
});

test("A3 throw: the arc starts at the ball and ends at the landing point", function () {
  var v = 1.2;
  var a = Math.PI / 4;
  var start = Core.throwPosition(0.1, v, a, 0);
  assert.strictEqual(start.x, 0.1);
  assert.strictEqual(start.y, 0);
  var T = Core.throwDuration(v, a);
  assert.ok(T > 0);
  var end = Core.throwPosition(0.1, v, a, T);
  assert.ok(Math.abs(end.y) < 1e-9);
  assert.ok(Math.abs(end.x - Core.throwLanding(0.1, v, a)) < 1e-9 || end.x >= 1 || end.x <= 0);
  var mid = Core.throwPosition(0.1, v, a, T / 2);
  assert.ok(mid.y > 0, "an arc, not a line");
  var past = Core.throwPosition(0.1, v, a, T * 3);
  assert.ok(past.x >= 0 && past.x <= 1);
});

test("A3 slide: moves toward 0.5 over time and never overshoots", function () {
  assert.ok(Core.slideStep(1, 1, 0.1) < 1);
  assert.ok(Math.abs(Core.slideStep(1, 1, 0.1) - 0.9) < 1e-9);
  assert.ok(Math.abs(Core.slideStep(0, 1, 0.1) - 0.1) < 1e-9);
  assert.strictEqual(Core.slideStep(0.5, 1, 0.1), 0.5);
  var v = 0.93;
  for (var i = 0; i < 400; i++) {
    var next = Core.slideStep(v, 0.05, 0.1);
    assert.ok(next >= 0.5 && next <= v, "step " + i);
    v = next;
  }
  assert.strictEqual(v, 0.5);
  v = 0.04;
  for (i = 0; i < 400; i++) {
    next = Core.slideStep(v, 0.05, 0.1);
    assert.ok(next <= 0.5 && next >= v);
    v = next;
  }
  assert.strictEqual(v, 0.5);
  assert.strictEqual(Core.slideStep(0.9, 1000, 0.1), 0.5, "a huge step stops at the middle");
  assert.strictEqual(Core.slideStep(0.9, -1, 0.1), 0.9, "no time travel");
});

test("A3 binary: all boxes on is 1, none is 0, single bits count by place", function () {
  assert.strictEqual(Core.TROLL_BITS, 7);
  var on = [1, 1, 1, 1, 1, 1, 1].map(Boolean);
  var off = [0, 0, 0, 0, 0, 0, 0].map(Boolean);
  assert.strictEqual(Core.binaryValue(on), 1);
  assert.strictEqual(Core.binaryValue(off), 0);
  // most significant bit first: 64 / 127 for the first box, 1 / 127 for the last
  assert.ok(Math.abs(Core.binaryValue([true, false, false, false, false, false, false]) - 64 / 127) < 1e-9);
  assert.ok(Math.abs(Core.binaryValue([false, false, false, false, false, false, true]) - 1 / 127) < 1e-9);
  assert.ok(Math.abs(Core.binaryValue([false, false, false, false, true, false, true]) - 5 / 127) < 1e-9);
  assert.strictEqual(Core.binaryValue([]), 0);
  assert.strictEqual(Core.binaryValue(undefined), 0);
});

test("A3 binary: a saved value maps back to boxes and forward again", function () {
  assert.deepStrictEqual(Core.binaryBits(0), [false, false, false, false, false, false, false]);
  assert.deepStrictEqual(Core.binaryBits(1), [true, true, true, true, true, true, true]);
  for (var n = 0; n <= 127; n++) {
    assert.strictEqual(Core.binaryValue(Core.binaryBits(n / 127)), n / 127);
  }
  assert.deepStrictEqual(Core.binaryBits(7), Core.binaryBits(7));
  assert.strictEqual(Core.binaryBits(-1).indexOf(true), -1);
});

test("A3 dice: the value is always within 0..1 and follows the random value", function () {
  assert.strictEqual(Core.diceValue(function () { return 0; }), 0);
  assert.strictEqual(Core.diceValue(function () { return 0.5; }), 0.5);
  assert.strictEqual(Core.diceValue(function () { return 1; }), 1);
  assert.strictEqual(Core.diceValue(function () { return 7; }), 1);
  assert.strictEqual(Core.diceValue(function () { return -7; }), 0);
  for (var i = 0; i < 500; i++) {
    var d = Core.diceValue(Math.random);
    assert.ok(d >= 0 && d <= 1);
  }
});

// ---------------------------------------------------------------- A4 fleeing button

var BOUNDS = { w: 300, h: 80, bw: 24, bh: 24 };

test("A4: three escapes, then the button acts normally", function () {
  var flee = Core.createFlee({ max: 3, rnd: function () { return 0.5; } });
  for (var i = 0; i < 3; i++) {
    var r = flee.click(false, BOUNDS);
    assert.strictEqual(r.fled, true, "click " + i);
  }
  assert.strictEqual(flee.click(false, BOUNDS).fled, false);
  assert.strictEqual(flee.click(false, BOUNDS).fled, false);
  assert.strictEqual(flee.count(), 3);
});

test("A4: positions stay inside the tile", function () {
  [0, 0.001, 0.5, 0.999999, 1].forEach(function (value) {
    var flee = Core.createFlee({ max: 3, rnd: function () { return value; } });
    var r = flee.click(false, BOUNDS);
    assert.ok(r.x >= 0 && r.x <= BOUNDS.w - BOUNDS.bw, "x " + r.x);
    assert.ok(r.y >= 0 && r.y <= BOUNDS.h - BOUNDS.bh, "y " + r.y);
  });
  var tiny = Core.createFlee({ rnd: Math.random }).click(false, { w: 10, h: 10, bw: 24, bh: 24 });
  assert.strictEqual(tiny.x, 0);
  assert.strictEqual(tiny.y, 0);
});

test("A4: the keyboard never flees and does not use up an escape", function () {
  var flee = Core.createFlee({ max: 3, rnd: Math.random });
  for (var i = 0; i < 10; i++) assert.strictEqual(flee.click(true, BOUNDS).fled, false);
  assert.strictEqual(flee.count(), 0);
  assert.strictEqual(flee.click(false, BOUNDS).fled, true);
});

test("A4: the default is three escapes", function () {
  var flee = Core.createFlee({ rnd: Math.random });
  var n = 0;
  for (var i = 0; i < 10; i++) if (flee.click(false, BOUNDS).fled) n++;
  assert.strictEqual(n, 3);
});

// ---------------------------------------------------------------- A5 way out

test("A5: nothing before the time, the link afterwards, a click brings the normal slider", function () {
  var timers = fakeTimers();
  var changes = 0;
  var esc = Core.createEscape({ ms: 15000, timers: timers, onChange: function () { changes++; } });
  assert.deepStrictEqual(esc.state(), { link: false, normal: false });
  esc.start();
  assert.deepStrictEqual(esc.state(), { link: false, normal: false });
  assert.strictEqual(timers.pending(), 1);
  timers.flush();
  assert.deepStrictEqual(esc.state(), { link: true, normal: false });
  esc.choose();
  assert.deepStrictEqual(esc.state(), { link: false, normal: true });
  assert.ok(changes >= 2);
});

test("A5: the timer waits exactly the configured time and starts once", function () {
  var seen = [];
  var timers = { set: function (fn, ms) { seen.push(ms); return 1; }, clear: function () {} };
  var esc = Core.createEscape({ ms: 15000, timers: timers });
  esc.start();
  esc.start();
  assert.deepStrictEqual(seen, [15000]);
});

test("A5: a click before the link appeared (no way yet) changes nothing, and a late timer stays quiet", function () {
  var timers = fakeTimers();
  var esc = Core.createEscape({ ms: 1000, timers: timers });
  esc.start();
  esc.choose();
  assert.deepStrictEqual(esc.state(), { link: false, normal: false });
  timers.flush();
  esc.choose();
  timers.flush();
  assert.deepStrictEqual(esc.state(), { link: false, normal: true });
});

test("A5: the default wait is 15 seconds", function () {
  assert.strictEqual(CONFIG.troll.giveUpMs, 15000);
  assert.strictEqual(CONFIG.troll.fleeMax, 3);
  CONFIG.troll.steamIds.forEach(function (id) { assert.ok(/^7656119[0-9]{10}$/.test(id), id); });
});

// ---------------------------------------------------------------- A6 texts, version

test("A6: the slider and troll texts exist in German and English as full sentences", function () {
  ["volume_label", "troll_throw", "troll_slide", "troll_binary", "troll_dice", "troll_out"].forEach(function (key) {
    ["de", "en"].forEach(function (l) {
      var s = LANG[l][key];
      assert.ok(typeof s === "string" && s.length > 3, l + " " + key);
    });
  });
  // the way out is a link text; the others are sentences or labels read by a screen reader
  ["troll_throw", "troll_slide", "troll_binary", "troll_dice"].forEach(function (key) {
    assert.ok(/[.!?…]$/.test(LANG.de[key]), "de " + key + " ends like a sentence");
    assert.ok(/[.!?…]$/.test(LANG.en[key]), "en " + key + " ends like a sentence");
  });
  assert.ok(!/\s{2}/.test(LANG.de.troll_out), "no double spaces in the way out");
});

test("A6: all ?v= suffixes are the same and at least 005", function () {
  var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  var versions = html.match(/\?v=\d+/g);
  assert.ok(versions.length >= 5);
  versions.forEach(function (v) { assert.strictEqual(v, versions[0]); });
  assert.ok(parseInt(versions[0].slice(3), 10) >= 5);
});

test("R2: the page has a labelled range input for the volume", function () {
  var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(/<input[^>]*type="range"[^>]*id="volume"/.test(html) || /<input[^>]*id="volume"[^>]*type="range"/.test(html));
});
