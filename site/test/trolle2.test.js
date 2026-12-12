"use strict";
// Spec 006: fun sliders for everybody, real pranks for the list. Tests first (A1 to A5).
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");

var ID = "76561198000000001";
var OTHER = "76561198000000002";
var LIST = [ID];

function seq(values) {
  var i = 0;
  return function () { return values[i++ % values.length]; };
}

// A small deterministic random generator for property loops.
function lcg(seed) {
  var s = seed;
  return function () {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// Timers with a clock: advance(ms) runs everything that is due, in order.
function clockTimers() {
  var now = 0;
  var queue = [];
  var nextId = 1;
  return {
    set: function (fn, ms) { var id = nextId++; queue.push({ id: id, at: now + ms, fn: fn }); return id; },
    clear: function (id) { queue = queue.filter(function (q) { return q.id !== id; }); },
    now: function () { return now; },
    pending: function () { return queue.length; },
    advance: function (ms) {
      var end = now + ms;
      for (;;) {
        queue.sort(function (a, b) { return a.at - b.at || a.id - b.id; });
        if (!queue.length || queue[0].at > end) break;
        var q = queue.shift();
        now = q.at;
        q.fn();
      }
      now = end;
    }
  };
}

function fakeAudio() {
  return { src: "", volume: 1, preload: "", onended: null, onerror: null, onplaying: null, play: function () {}, pause: function () {} };
}

function memoryStorage(initial) {
  var data = {};
  Object.keys(initial || {}).forEach(function (k) { data[k] = initial[k]; });
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    data: data
  };
}

function makePlayer(storageInit, tracks) {
  var storage = memoryStorage(storageInit);
  var timers = clockTimers();
  var audio = fakeAudio();
  var player = Core.createMusicPlayer({
    audio: audio,
    tracks: tracks || [
      { file: "a.ogg", title: "A", artist: "X", license: "CC0" },
      { file: "b.ogg", title: "B", artist: "X", license: "CC0" },
      { file: "c.ogg", title: "C", artist: "X", license: "CC0" }
    ],
    rnd: lcg(7),
    store: Core.createMusicStore(storage, "m"),
    volumeStore: Core.createVolumeStore(storage, "v"),
    damping: 0.3,
    fadeMs: 500,
    timers: timers
  });
  player.setVolume(1);
  return { player: player, audio: audio, storage: storage, timers: timers };
}

var FLOOR = CONFIG.troll.minGain;

// ---------------------------------------------------------------- A1 selection

test("A1: config has minGain 0.4, the list keeps Eclipse, the old way out is gone", function () {
  assert.strictEqual(FLOOR, 0.4);
  assert.ok(CONFIG.troll.steamIds.indexOf("76561198142177237") >= 0);
  assert.strictEqual(CONFIG.troll.giveUpMs, undefined);
  assert.strictEqual(Core.createEscape, undefined);
});

test("A1: normal players never get a prank, only regler, binaer or wurf", function () {
  var seen = {};
  [0, 0.2, 0.34, 0.5, 0.67, 0.8, 0.999, 1].forEach(function (r) {
    var p = Core.funPlan({ steamid: OTHER, steamIds: LIST, rnd: function () { return r; } });
    assert.strictEqual(p.troll, false);
    assert.strictEqual(p.button, "");
    assert.ok(Core.NORMAL_SLIDERS.indexOf(p.slider) >= 0, p.slider);
    seen[p.slider] = true;
  });
  assert.deepStrictEqual(Object.keys(seen).sort(), ["binaer", "regler", "wurf"]);
});

test("A1: listed players always get a button prank and a slider prank", function () {
  var buttons = {};
  var sliders = {};
  [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.999, 1].forEach(function (r) {
    var p = Core.funPlan({ steamid: ID, steamIds: LIST, rnd: function () { return r; } });
    assert.strictEqual(p.troll, true);
    assert.ok(Core.BUTTON_TROLLS.indexOf(p.button) >= 0, p.button);
    assert.ok(Core.SLIDER_TROLLS.indexOf(p.slider) >= 0, p.slider);
    buttons[p.button] = true;
    sliders[p.slider] = true;
  });
  assert.strictEqual(Object.keys(buttons).length, Core.BUTTON_TROLLS.length);
  assert.strictEqual(Object.keys(sliders).length, Core.SLIDER_TROLLS.length);
});

test("A1: the kinds are the six button pranks and the four slider pranks", function () {
  assert.deepStrictEqual(Core.BUTTON_TROLLS.slice().sort(), ["ablauf", "bestaetigung", "captcha", "falsch", "flucht", "laden"]);
  assert.deepStrictEqual(Core.SLIDER_TROLLS.slice().sort(), ["gummi", "rutsch", "umgekehrt", "wuerfel"]);
  assert.deepStrictEqual(Core.NORMAL_SLIDERS.slice().sort(), ["binaer", "regler", "wurf"]);
});

test("A1: no SteamID, empty or broken list, wrong format: nobody is trolled", function () {
  [
    { steamid: "", steamIds: LIST },
    { steamid: ID, steamIds: [] },
    { steamid: ID, steamIds: null },
    { steamid: ID, steamIds: "76561198000000001" },
    { steamid: "1234", steamIds: ["1234"] },
    { steamid: undefined, steamIds: LIST }
  ].forEach(function (o) {
    o.rnd = function () { return 0; };
    assert.strictEqual(Core.funPlan(o).troll, false);
  });
});

test("A1: demo parameters only count with demo=1 (through trollForced)", function () {
  var q = Core.parseQuery("?troll=1&fun=wurf&s=" + OTHER);
  var off = Core.funPlan({ steamid: OTHER, steamIds: LIST, troll: Core.trollForced(false, q.troll), fun: Core.trollForced(false, q.fun), rnd: function () { return 0; } });
  assert.strictEqual(off.troll, false);
  assert.notStrictEqual(off.slider, "wurf", "rnd 0 picks the first normal slider, the lock keeps ?fun out");
  var on = Core.funPlan({ steamid: OTHER, steamIds: LIST, troll: Core.trollForced(true, q.troll), fun: Core.trollForced(true, q.fun), rnd: function () { return 0; } });
  assert.strictEqual(on.troll, true);
});

test("A1: ?troll=<button>,<slider> forces a pairing, a single known name forces that one", function () {
  var p = Core.funPlan({ steamid: "", steamIds: LIST, troll: "flucht,gummi", rnd: function () { return 0.5; } });
  assert.deepStrictEqual([p.troll, p.button, p.slider], [true, "flucht", "gummi"]);
  var b = Core.funPlan({ steamid: "", steamIds: LIST, troll: "captcha", rnd: function () { return 0; } });
  assert.strictEqual(b.troll, true);
  assert.strictEqual(b.button, "captcha");
  assert.ok(Core.SLIDER_TROLLS.indexOf(b.slider) >= 0);
  var s = Core.funPlan({ steamid: "", steamIds: LIST, troll: "umgekehrt", rnd: function () { return 0; } });
  assert.strictEqual(s.slider, "umgekehrt");
  assert.ok(Core.BUTTON_TROLLS.indexOf(s.button) >= 0);
});

test("A1: ?fun=<normal slider> picks that slider for a normal player", function () {
  ["regler", "binaer", "wurf"].forEach(function (k) {
    var p = Core.funPlan({ steamid: OTHER, steamIds: LIST, fun: k, rnd: function () { return 0.5; } });
    assert.deepStrictEqual([p.troll, p.slider], [false, k]);
  });
});

test("A1: invalid demo values give the normal case", function () {
  ["", "0", "x", "flucht,flucht", "rutsch,flucht", "flucht,regler", "flucht,rutsch,gummi", ",", "FLUCHT", "wurf"].forEach(function (v) {
    var p = Core.funPlan({ steamid: OTHER, steamIds: LIST, troll: v, rnd: function () { return 0; } });
    assert.strictEqual(p.troll, false, "troll=" + v);
  });
  var f = Core.funPlan({ steamid: OTHER, steamIds: LIST, fun: "rutsch", rnd: function () { return 0; } });
  assert.strictEqual(f.troll, false);
  assert.ok(Core.NORMAL_SLIDERS.indexOf(f.slider) >= 0);
  var listed = Core.funPlan({ steamid: ID, steamIds: LIST, fun: "wurf", rnd: function () { return 0; } });
  assert.strictEqual(listed.troll, true, "the list wins over ?fun");
});

test("A1: ?troll=1 rolls a prank for anybody", function () {
  var p = Core.funPlan({ steamid: OTHER, steamIds: LIST, troll: "1", rnd: lcg(3) });
  assert.strictEqual(p.troll, true);
  assert.ok(Core.BUTTON_TROLLS.indexOf(p.button) >= 0 && Core.SLIDER_TROLLS.indexOf(p.slider) >= 0);
});

// ---------------------------------------------------------------- A2 no switching off

test("A2: a prankee's music never stays below minGain times the damped volume (all button pranks)", function () {
  Core.BUTTON_TROLLS.forEach(function (kind) {
    var rig = makePlayer({ "m": "off", "v": "0" });
    rig.player.start();
    rig.player.setReadOnly(true);
    rig.player.setFloor(FLOOR);
    var base = 0.3;
    var limit = base * FLOOR - 1e-9;
    var troll = Core.createButtonTroll(kind, { player: rig.player, timers: rig.timers, rnd: lcg(11), t: LANG.de, muteMs: 5000 });
    var total = 0;
    for (var step = 0; step < 400; step++) {
      var i = step % 9;
      if (i === 0) troll.click();
      if (i === 1) troll.answer(true);
      if (i === 2) troll.pick([0, 1, 2]);
      if (i === 3) troll.click();
      if (i === 4) troll.answer(false);
      if (i === 5) troll.barClick();
      if (i === 6) rig.player.setGain(0);
      if (i === 7) rig.player.toggle();
      rig.timers.advance(250);
      if (rig.audio.volume < limit) total += 250;
    }
    // Review finding 1/3: the share below the limit over the whole time counts, not the longest stretch.
    assert.ok(total <= 5000, kind + " below the limit for " + total + " ms in all (100 s of clicking)");
    assert.strictEqual(rig.player.state().on, true, kind + " music still on");
  });
});

test("A2: the slider can be pushed to 0, the music stays at the floor", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.player.setFloor(FLOOR);
  rig.timers.advance(1000);
  [0, 0.1, 0.39, 0.4].forEach(function (g) {
    rig.player.setGain(g);
    assert.ok(Math.abs(rig.audio.volume - 0.3 * FLOOR) < 1e-9, "gain " + g + ": " + rig.audio.volume);
  });
  rig.player.setGain(0.8);
  assert.ok(Math.abs(rig.audio.volume - 0.3 * 0.8) < 1e-9);
});

test("A2: a prankee cannot switch the music off with the button, even while it is saved off", function () {
  var rig = makePlayer({ "m": "off" });
  rig.player.start();
  assert.strictEqual(rig.player.state().on, false);
  rig.player.setReadOnly(true);
  assert.strictEqual(rig.player.state().on, true, "forced on");
  rig.player.toggle();
  rig.timers.advance(2000);
  assert.strictEqual(rig.player.state().on, true);
});

test("A2: the temporary mute is the only exception and ends by itself", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.timers.advance(1000);
  var before = rig.audio.volume;
  rig.player.setMuted(true);
  assert.strictEqual(rig.audio.volume, 0);
  assert.strictEqual(rig.player.state().muted, true);
  rig.player.setMuted(false);
  assert.strictEqual(rig.audio.volume, before);
  assert.strictEqual(rig.player.state().muted, false);
});

// ---------------------------------------------------------------- A3 per prank

test("A3 confirm: the question after n clicks, No resets, 12+ questions in both languages", function () {
  var c = Core.createConfirm({ questions: ["a", "b", "c"] });
  assert.strictEqual(c.answer(true), null, "nothing open yet");
  var v = c.click();
  assert.deepStrictEqual([v.text, v.n, v.counter], ["a", 1, 0]);
  assert.deepStrictEqual([c.answer(true).text, c.state().n], ["b", 2]);
  assert.strictEqual(c.answer(true).text, "c");
  var wrap = c.answer(true);
  assert.deepStrictEqual([wrap.text, wrap.n, wrap.counter], ["a", 4, 4], "starts over with a count");
  assert.strictEqual(c.answer(true).counter, 5);
  assert.strictEqual(c.answer(false), null, "No closes");
  assert.strictEqual(c.state().n, 0);
  assert.strictEqual(c.click().n, 1, "the next try starts at question 1");
  ["de", "en"].forEach(function (l) {
    assert.ok(LANG[l].confirm_questions.length >= 12, l);
    LANG[l].confirm_questions.forEach(function (q) { assert.ok(/[?]$/.test(q), l + ": " + q); });
  });
  assert.ok(/\{n\}/.test(LANG.de.troll_confirm_counter) && /\{n\}/.test(LANG.en.troll_confirm_counter));
});

test("A3 confirm: the first three questions are the ones from the spec", function () {
  assert.strictEqual(LANG.de.confirm_questions[0], "Musik wirklich aus?");
  assert.strictEqual(LANG.de.confirm_questions[1], "Ganz sicher?");
  assert.strictEqual(LANG.de.confirm_questions[2], "Auch wenn sie traurig ist?");
});

test("A3 expiring mute: back after 5 s with the injected clock and the hint", function () {
  var timers = clockTimers();
  var events = [];
  var m = Core.createExpiringMute({ ms: 5000, timers: timers, onChange: function (s) { events.push(s); } });
  assert.strictEqual(m.state().muted, false);
  m.click();
  assert.strictEqual(m.state().muted, true);
  timers.advance(4999);
  assert.strictEqual(m.state().muted, true);
  m.click();
  assert.strictEqual(timers.pending(), 1, "a second click does not add another timer");
  timers.advance(1);
  assert.strictEqual(m.state().muted, false);
  assert.strictEqual(events[events.length - 1].expired, true);
  assert.strictEqual(events[0].muted, true);
  m.click();
  assert.strictEqual(m.state().muted, false, "one mute per load: after the expiry a click does not mute again");
  assert.strictEqual(m.state().spent, true);
  assert.strictEqual(timers.pending(), 0);
});

test("Review 1: with endless clicking the mute prank silences at most 5 s of 60 s, the second click shows the spent hint", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.player.setFloor(FLOOR);
  var troll = Core.createButtonTroll("ablauf", { player: rig.player, timers: rig.timers, rnd: lcg(1), t: LANG.de, muteMs: 5000 });
  var silent = 0;
  for (var i = 0; i < 600; i++) {
    troll.click();
    rig.timers.advance(100);
    if (rig.audio.volume < 0.3 * FLOOR - 1e-9) silent += 100;
  }
  assert.ok(silent <= 5000, "muted " + silent + " ms of 60 s");
  assert.strictEqual(troll.view().note, LANG.de.troll_mute_spent);
  assert.ok(LANG.de.troll_mute_spent && LANG.en.troll_mute_spent && LANG.de.troll_mute_spent !== LANG.en.troll_mute_spent);
});

test("Review 2: switching off, then the plan turns the player into a prankee during the fade: the music keeps playing", function () {
  var rig = makePlayer({});
  var paused = false;
  rig.audio.play = function () { paused = false; };
  rig.audio.pause = function () { paused = true; };
  rig.player.start();
  rig.timers.advance(1000);
  rig.player.toggle();
  rig.timers.advance(200);
  rig.player.setReadOnly(true);
  rig.player.setFloor(FLOOR);
  rig.timers.advance(2000);
  assert.strictEqual(rig.player.state().on, true);
  assert.strictEqual(paused, false, "not paused");
  assert.ok(Math.abs(rig.audio.volume - 0.3) < 1e-9, "volume back at the level, was " + rig.audio.volume);
});

test("Review 2: the same when the fade has already ended (paused): the prankee gets the music back", function () {
  var rig = makePlayer({});
  var paused = false;
  rig.audio.play = function () { paused = false; };
  rig.audio.pause = function () { paused = true; };
  rig.player.start();
  rig.timers.advance(1000);
  rig.player.toggle();
  rig.timers.advance(1000);
  assert.strictEqual(paused, true);
  rig.player.setReadOnly(true);
  rig.timers.advance(1000);
  assert.strictEqual(paused, false);
  assert.strictEqual(rig.player.state().on, true);
});

test("Review 6: the wrong button raises from the effective gain (at least minGain), not from the raw slider", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.player.setFloor(FLOOR);
  rig.player.setGain(0);
  var troll = Core.createButtonTroll("falsch", { player: rig.player, timers: rig.timers, rnd: lcg(1), t: LANG.de, minGain: FLOOR });
  troll.click();
  assert.ok(Math.abs(rig.player.gain() - 0.5) < 1e-9, "gain " + rig.player.gain());
});

test("Review 7: the English second question reads Absolutely sure, not Quite sure", function () {
  assert.strictEqual(LANG.en.confirm_questions[1], "Absolutely sure?");
});

test("A3 expiring mute: through the button prank the player is muted and comes back with the hint text", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.timers.advance(1000);
  var views = [];
  var troll = Core.createButtonTroll("ablauf", { player: rig.player, timers: rig.timers, rnd: lcg(1), t: LANG.de, muteMs: 5000, onChange: function (v) { views.push(v); } });
  troll.click();
  assert.strictEqual(rig.audio.volume, 0);
  rig.timers.advance(5000);
  assert.ok(rig.audio.volume > 0);
  assert.strictEqual(troll.view().note, "Ihre Stummschaltung ist abgelaufen.");
  assert.ok(views.length >= 2);
});

test("A3 loading mute: the bar runs fast to 99 percent and stays there", function () {
  assert.strictEqual(Core.loadingPercent(0), 0);
  var last = -1;
  for (var ms = 0; ms <= 20000; ms += 100) {
    var p = Core.loadingPercent(ms);
    assert.ok(p >= last && p <= 99 && p === Math.floor(p), ms + " " + p);
    last = p;
  }
  assert.strictEqual(Core.loadingPercent(4000), 99);
  assert.strictEqual(Core.loadingPercent(1e9), 99);
  assert.ok(Core.loadingPercent(1000) > 50, "fast at the start");
  assert.strictEqual(Core.loadingPercent(-5), 0);
  assert.strictEqual(Core.loadingPercent(NaN), 0);
});

test("A3 loading mute: the click shows the bar, a click on the bar says almost there, the music keeps playing", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.timers.advance(1000);
  var v0 = rig.audio.volume;
  var troll = Core.createButtonTroll("laden", { player: rig.player, timers: rig.timers, rnd: lcg(1), t: LANG.de });
  assert.strictEqual(troll.view().bar, -1);
  troll.click();
  assert.strictEqual(troll.view().bar, 0);
  assert.strictEqual(troll.tick(10000), 99);
  assert.strictEqual(troll.view().bar, 99);
  troll.barClick();
  assert.strictEqual(troll.view().note, "Fast geschafft.");
  assert.strictEqual(rig.audio.volume, v0);
  troll.click();
  assert.strictEqual(troll.view().bar, 99, "a second click does not restart the bar");
});

test("A3 reverse slider: the direction flips after each release, the arrow lies", function () {
  var r = Core.createReverse();
  assert.strictEqual(r.gain(0.2), 0.8, "pushing to the left makes it louder");
  assert.strictEqual(r.gain(1), 0);
  var arrow = r.arrow();
  assert.ok(arrow === "left" || arrow === "right");
  var trueDir = r.inverted() ? "left" : "right";
  assert.notStrictEqual(arrow, trueDir, "the arrow shows the wrong direction");
  r.release();
  assert.strictEqual(r.gain(0.2), 0.2);
  assert.notStrictEqual(r.arrow(), r.inverted() ? "left" : "right");
  assert.notStrictEqual(r.arrow(), arrow, "the arrow flips with it");
  r.release();
  assert.strictEqual(r.gain(0.2), 0.8);
  assert.strictEqual(r.gain(-3), 1);
  assert.strictEqual(r.gain(9), 0);
});

test("A3 rubber band: ends at 1, swings back a little, always within 0..1", function () {
  assert.strictEqual(Core.rubberBand(0.2, 0), 0.2);
  assert.strictEqual(Core.rubberBand(0.2, Core.RUBBER_MS), 1);
  assert.strictEqual(Core.rubberBand(0, 1e9), 1);
  var reached = false;
  var swung = false;
  for (var t = 0; t <= Core.RUBBER_MS; t += 10) {
    var v = Core.rubberBand(0.2, t / 1000);
    assert.ok(v >= 0 && v <= 1, t + " " + v);
    if (v >= 0.999) reached = true;
    else if (reached) swung = true;
  }
  assert.ok(reached && swung, "reaches the top and then dips below it");
});

test("A3 dice: only values from minGain up when a minimum is given", function () {
  [0, 0.001, 0.25, 0.5, 0.999, 1].forEach(function (r) {
    var v = Core.diceValue(function () { return r; }, FLOOR);
    assert.ok(v >= FLOOR - 1e-9 && v <= 1, r + " " + v);
  });
  assert.strictEqual(Core.diceValue(function () { return 0; }, FLOOR), FLOOR);
  assert.strictEqual(Core.diceValue(function () { return 1; }, FLOOR), 1);
  assert.strictEqual(Core.diceValue(function () { return 0.5; }), 0.5, "no minimum: as before");
});

test("A3 captcha: every selection is wrong and a new puzzle follows", function () {
  var puzzles = LANG.de.captcha_puzzles;
  var cap = Core.createCaptcha({ puzzles: puzzles, rnd: lcg(5) });
  var first = cap.current();
  assert.strictEqual(first.cells.length, 9);
  var tries = 0;
  for (var mask = 0; mask < 512; mask += 17) {
    var sel = [];
    for (var b = 0; b < 9; b++) if (mask & (1 << b)) sel.push(b);
    var before = cap.current();
    var r = cap.submit(sel);
    assert.strictEqual(r.ok, false, "mask " + mask);
    assert.strictEqual(r.message, before.fail);
    assert.notStrictEqual(cap.current().prompt, before.prompt, "a different puzzle follows");
    tries++;
  }
  assert.ok(tries > 20);
  assert.strictEqual(Core.createCaptcha({ puzzles: [puzzles[0]], rnd: lcg(5) }).submit([1]).ok, false);
});

test("A3 captcha: the first puzzle is the traitor one with its failure line", function () {
  var traitor = LANG.de.captcha_puzzles.filter(function (p) { return /Traitorn/.test(p.prompt); })[0];
  assert.ok(traitor);
  assert.strictEqual(traitor.prompt, "Wähle alle Bilder mit Traitorn.");
  assert.strictEqual(traitor.fail, "Leider falsch. Einer davon war der Detektiv.");
});

test("A3 captcha: 8+ puzzles with nine symbols each, same count in both languages", function () {
  assert.strictEqual(LANG.de.captcha_puzzles.length, LANG.en.captcha_puzzles.length);
  assert.ok(LANG.de.captcha_puzzles.length >= 8);
  ["de", "en"].forEach(function (l) {
    LANG[l].captcha_puzzles.forEach(function (p) {
      assert.strictEqual(p.cells.length, 9, l + " " + p.prompt);
      assert.ok(p.prompt && p.fail, l);
      assert.ok(/[.!?]$/.test(p.prompt) && /[.!?…]$/.test(p.fail), l + " sentences: " + p.prompt);
    });
  });
});

test("A3 captcha: through the button prank the dialog shows the puzzle, a pick gives the message and a new puzzle", function () {
  var rig = makePlayer({});
  rig.player.start();
  var troll = Core.createButtonTroll("captcha", { player: rig.player, timers: rig.timers, rnd: lcg(2), t: LANG.de });
  assert.strictEqual(troll.view().dialog, null);
  var v = troll.click();
  assert.strictEqual(v.dialog.type, "captcha");
  assert.strictEqual(v.dialog.cells.length, 9);
  var prompt = v.dialog.prompt;
  var v2 = troll.pick([0, 4]);
  assert.strictEqual(v2.dialog.type, "captcha");
  assert.ok(/^Leider falsch/.test(v2.dialog.message));
  assert.notStrictEqual(v2.dialog.prompt, prompt);
  assert.strictEqual(troll.close().dialog, null);
});

test("A3 wrong button: next track, +10 percent, capped", function () {
  assert.strictEqual(Core.louder(0.3), 0.4);
  assert.strictEqual(Core.louder(0.95), 1);
  assert.strictEqual(Core.louder(1), 1);
  assert.strictEqual(Core.louder(0), 0.1);
  assert.strictEqual(Core.louder(NaN), 1);
  var rig = makePlayer({ "m": "on", "v": "0.3" });
  rig.player.start();
  rig.player.setReadOnly(true);
  var troll = Core.createButtonTroll("falsch", { player: rig.player, timers: rig.timers, rnd: lcg(2), t: LANG.de });
  var src = rig.audio.src;
  troll.click();
  assert.notStrictEqual(rig.audio.src, src, "the next track plays");
  assert.ok(Math.abs(rig.player.gain() - 0.4) < 1e-9);
  for (var i = 0; i < 12; i++) troll.click();
  assert.strictEqual(rig.player.gain(), 1);
  assert.ok(rig.audio.volume <= 0.3 + 1e-9, "never above the full damped volume");
  assert.strictEqual(rig.player.state().on, true);
});

test("A3 flee: the target is inside the window with the margin and never on the locked areas", function () {
  var rnd = lcg(42);
  var locked = [{ x: 96, y: 500, w: 900, h: 260 }, { x: 96, y: 800, w: 260, h: 70 }, { x: 96, y: 880, w: 1100, h: 12 }];
  for (var i = 0; i < 400; i++) {
    var mouse = { x: Math.floor(rnd() * 1920), y: Math.floor(rnd() * 1080) };
    var geo = { vw: 1920, vh: 1080, w: 140, h: 40, edge: 16, near: 80, locked: locked, mouse: mouse };
    var p = Core.fleeTarget(geo, rnd);
    assert.ok(p.x >= 16 && p.y >= 16, "margin");
    assert.ok(p.x + 140 <= 1920 - 16 && p.y + 40 <= 1080 - 16, "inside");
    locked.forEach(function (a) {
      var overlap = p.x < a.x + a.w && p.x + 140 > a.x && p.y < a.y + a.h && p.y + 40 > a.y;
      assert.ok(!overlap, "locked area at " + JSON.stringify(p));
    });
  }
});

test("A3 flee: the target keeps its distance from the mouse", function () {
  var rnd = lcg(9);
  for (var i = 0; i < 200; i++) {
    var mouse = { x: 200 + Math.floor(rnd() * 800), y: 100 + Math.floor(rnd() * 600) };
    var p = Core.fleeTarget({ vw: 1280, vh: 720, w: 140, h: 40, edge: 16, near: 80, locked: [], mouse: mouse }, rnd);
    assert.ok(Core.rectDistance({ x: p.x, y: p.y, w: 140, h: 40 }, mouse) >= 80, JSON.stringify([p, mouse]));
  }
});

test("A3 flee: tiny window still gives a target inside it", function () {
  var p = Core.fleeTarget({ vw: 100, vh: 60, w: 140, h: 40, edge: 16, near: 80, locked: [], mouse: { x: 0, y: 0 } }, function () { return 0.5; });
  assert.ok(isFinite(p.x) && isFinite(p.y) && p.x >= 0 && p.y >= 0);
});

test("A3 flee: counts jumps and ends after max", function () {
  var flee = Core.createFlee({ max: 2, rnd: lcg(3), near: 80, edge: 16 });
  var geo = { vw: 1920, vh: 1080, x: 1700, y: 20, w: 160, h: 40, locked: [] };
  assert.strictEqual(flee.move({ x: 1000, y: 500 }, geo).fled, false, "far away");
  assert.strictEqual(flee.count(), 0);
  var r1 = flee.move({ x: 1750, y: 40 }, geo);
  assert.strictEqual(r1.fled, true);
  assert.strictEqual(flee.finished(), false);
  var r2 = flee.move({ x: r1.x + 10, y: r1.y + 10 }, { vw: 1920, vh: 1080, x: r1.x, y: r1.y, w: 160, h: 40, locked: [] });
  assert.strictEqual(r2.fled, true);
  assert.strictEqual(flee.finished(), true);
  assert.strictEqual(flee.move({ x: r2.x, y: r2.y }, { vw: 1920, vh: 1080, x: r2.x, y: r2.y, w: 160, h: 40, locked: [] }).fled, false);
  assert.strictEqual(flee.count(), 2);
  assert.strictEqual(Core.createFlee({ rnd: lcg(1) }).move({ x: 0, y: 0 }, { vw: 800, vh: 600, x: 0, y: 0, w: 10, h: 10, locked: [] }).fled, true, "default is to flee");
});

test("A3 flee: distance from a point to a rectangle", function () {
  var r = { x: 100, y: 100, w: 50, h: 20 };
  assert.strictEqual(Core.rectDistance(r, { x: 110, y: 110 }), 0);
  assert.strictEqual(Core.rectDistance(r, { x: 90, y: 110 }), 10);
  assert.strictEqual(Core.rectDistance(r, { x: 153, y: 124 }), 5);
});

test("A3: the button pranks without a dialog give a plain view", function () {
  var rig = makePlayer({});
  rig.player.start();
  var troll = Core.createButtonTroll("flucht", { player: rig.player, timers: rig.timers, rnd: lcg(2), t: LANG.de });
  var v = troll.click();
  assert.strictEqual(v.dialog, null);
  assert.strictEqual(v.note, LANG.de.troll_stay);
  assert.strictEqual(troll.answer(true).dialog, null);
  assert.strictEqual(troll.pick([1]).dialog, null);
  troll.setTexts(LANG.en);
  assert.strictEqual(troll.view().note, LANG.en.troll_stay);
  var c = Core.createButtonTroll("bestaetigung", { player: rig.player, timers: rig.timers, rnd: lcg(2), t: LANG.de });
  assert.strictEqual(c.click().dialog.text, "Musik wirklich aus?");
  c.setTexts(LANG.en);
  assert.strictEqual(c.view().dialog.text, LANG.en.confirm_questions[0]);
  assert.strictEqual(c.answer(true).dialog.counter, 0);
  assert.strictEqual(c.close().dialog, null);
});

// ---------------------------------------------------------------- A4 normal sliders

test("A4: normal sliders store like in spec 004 and the speaker follows", function () {
  var rig = makePlayer({});
  rig.player.start();
  rig.player.setGain(0.25);
  assert.strictEqual(rig.storage.data.v, "0.25");
  assert.strictEqual(Core.speakerIcon(rig.player.state(), rig.player.gain()), "low");
  rig.player.setGain(0.8);
  assert.strictEqual(Core.speakerIcon(rig.player.state(), rig.player.gain()), "high");
  rig.player.setGain(0);
  assert.strictEqual(Core.speakerIcon(rig.player.state(), rig.player.gain()), "mute");
  rig.player.toggle();
  assert.strictEqual(rig.storage.data.m, "off", "the speaker button still switches off normally");
  assert.strictEqual(Core.speakerIcon(rig.player.state(), 1), "off");
});

test("A4: a muted player shows the struck-through speaker", function () {
  assert.strictEqual(Core.speakerIcon({ on: true, blocked: false, muted: true }, 1), "off");
  assert.strictEqual(Core.speakerIcon({ on: true, blocked: false, muted: false }, 1), "high");
});

// ---------------------------------------------------------------- A5 saved values of a prankee

test("A5: nothing a prankee does changes the saved on/off choice or the saved volume", function () {
  var rig = makePlayer({ "m": "off", "v": "0.7" });
  rig.player.start();
  rig.player.setReadOnly(true);
  rig.player.setFloor(FLOOR);
  rig.player.setGain(0.1);
  rig.player.setGain(1);
  rig.player.toggle();
  rig.player.setMuted(true);
  rig.player.setMuted(false);
  rig.player.next();
  var troll = Core.createButtonTroll("falsch", { player: rig.player, timers: rig.timers, rnd: lcg(2), t: LANG.de });
  troll.click();
  rig.timers.advance(5000);
  assert.deepStrictEqual(rig.storage.data, { m: "off", v: "0.7" });
});

test("A5: taken off the list, the player has the old settings back", function () {
  var rig = makePlayer({ "m": "off", "v": "0.7" });
  rig.player.setReadOnly(true);
  rig.player.setGain(0.2);
  var again = makePlayer({ "m": rig.storage.data.m, "v": rig.storage.data.v });
  assert.strictEqual(again.player.gain(), 0.7);
  again.player.start();
  assert.strictEqual(again.player.state().on, false);
});

test("A5: without a prank the player saves as before", function () {
  var rig = makePlayer({});
  rig.player.setReadOnly(false);
  rig.player.setGain(0.5);
  assert.strictEqual(rig.storage.data.v, "0.5");
});

// ---------------------------------------------------------------- wiring (app.js is an IIFE without DOM test, so the source is checked)

var fs = require("node:fs");
var path = require("node:path");
var appSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
var cssSrc = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
var htmlSrc = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("R4/R6: app.js animates only with requestAnimationFrame, throttles mousemove and has no way out", function () {
  var section = appSrc.slice(appSrc.indexOf("volume slider and pranks"), appSrc.indexOf("function startMusic"));
  assert.ok(!/setInterval/.test(section), "no permanent timer in the prank code");
  assert.ok(/now - lastMove < 40/.test(appSrc), "mousemove is throttled");
  assert.ok(/Core\.funPlan\(/.test(appSrc) && /Core\.createButtonTroll\(/.test(appSrc));
  assert.ok(/minGain: CONFIG\.troll\.minGain/.test(appSrc), "the wrong button gets the floor");
  assert.ok(/flee\.finished\(\)/.test(appSrc) && /removeEventListener\("mousemove", onMouseMove/.test(appSrc), "the listener ends with the last flight");
  assert.ok(/music\.setReadOnly\(true\)/.test(appSrc) && /music\.setFloor\(CONFIG\.troll\.minGain\)/.test(appSrc));
  assert.ok(!/trollOut|giveUpMs|createEscape/.test(appSrc + htmlSrc + cssSrc));
});

test("R3 flee: the locked areas are map name, percent, status and loading bar, the margin comes from the config", function () {
  var fn = appSrc.slice(appSrc.indexOf("function lockedRects"), appSrc.indexOf("var ghost"));
  ["$(\"map\")", "$(\"pct\")", ".stat", ".track"].forEach(function (s) { assert.ok(fn.indexOf(s) >= 0, s); });
  assert.ok(/CONFIG\.troll\.fleeEdge/.test(appSrc) && /CONFIG\.troll\.fleeNear/.test(appSrc));
  assert.strictEqual(CONFIG.troll.fleeEdge, 16);
  assert.strictEqual(CONFIG.troll.fleeNear, 80);
});

test("R7: the prank dialog, the ghost of the fleeing pill and the note exist, no accent-color", function () {
  assert.ok(/id="trollDlg"/.test(htmlSrc) && /id="trollNote"/.test(htmlSrc));
  assert.ok(/\.soundpill\.away/.test(cssSrc) && /\.soundpill\.ghost/.test(cssSrc) && /\.trolldlg/.test(cssSrc));
  assert.ok(!/accent-color/.test(cssSrc));
  assert.ok(/\.trollnote \{[^}]*position: absolute/.test(cssSrc), "the note lies over the slogan line, the tile never grows");
});

test("Leon 2026-12-12: the prank dialog sits left of the server tile, outside the clipping side column", function () {
  var side = htmlSrc.indexOf('id="side"');
  var dlg = htmlSrc.indexOf('id="trollDlg"');
  var script = htmlSrc.indexOf("<script");
  assert.ok(dlg > side && dlg < script, "dialog markup after the side column");
  assert.ok(/\n<div class="trolldlg hide" id="trollDlg"/.test(htmlSrc), "top level in body, so the clipping side column cannot cut it");
  // Anchored in CSS to the side column, so it stays flush when the window size changes while it is open.
  assert.ok(/\.side \{[^}]*right: 3vw; top: 4vh;[^}]*width: 25vw; min-width: 290px;/.test(cssSrc), "side column as the dialog expects it");
  assert.ok(/\.trolldlg \{ position: fixed; top: 4vh; right: calc\(3vw \+ max\(25vw, 290px\) \+ 1\.6vh\);/.test(cssSrc));
  assert.ok(!/placeDialog/.test(appSrc), "no placement frozen at open time");
});
