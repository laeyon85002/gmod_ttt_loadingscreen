"use strict";
// Spec 007: the pranks sharpened after Leon's test. Tests first (A1 to A6).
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
var cssSrc = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
var htmlSrc = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

// ---------------------------------------------------------------- A1 the flight never ends

// The areas of the real page at two window sizes (map name, percent, status, loading bar), roughly.
var WINDOWS = [
  { vw: 1920, vh: 1080, locked: [{ x: 96, y: 500, w: 900, h: 260 }, { x: 96, y: 800, w: 260, h: 70 }, { x: 800, y: 810, w: 440, h: 50 }, { x: 96, y: 880, w: 1100, h: 12 }] },
  { vw: 1280, vh: 720, locked: [{ x: 64, y: 330, w: 600, h: 175 }, { x: 64, y: 535, w: 175, h: 48 }, { x: 540, y: 540, w: 300, h: 34 }, { x: 64, y: 590, w: 730, h: 8 }] }
];

test("A1: the flight goes on after any number of jumps (no maximum any more)", function () {
  var flee = Core.createFlee({ near: 80, edge: 16, rnd: lcg(4) });
  assert.strictEqual(flee.finished, undefined, "no end of the flight");
  var win = WINDOWS[0];
  var pill = { x: 1639, y: 69, w: 196, h: 43 };
  for (var i = 0; i < 1000; i++) {
    var mouse = { x: pill.x + 20, y: pill.y + 10 };
    var res = flee.move(mouse, { vw: win.vw, vh: win.vh, x: pill.x, y: pill.y, w: pill.w, h: pill.h, locked: win.locked });
    assert.strictEqual(res.fled, true, "jump " + i);
    pill.x = res.x;
    pill.y = res.y;
  }
  assert.strictEqual(flee.count(), 1000);
});

test("A1: the target is at least fleeNear times two from the pointer, inside the window and off the locked areas", function () {
  var near = CONFIG.troll.fleeNear;
  assert.strictEqual(near, 80);
  WINDOWS.forEach(function (win) {
    var rnd = lcg(win.vw);
    var flee = Core.createFlee({ near: near, edge: 16, rnd: rnd });
    for (var i = 0; i < 600; i++) {
      var mouse = { x: Math.floor(rnd() * win.vw), y: Math.floor(rnd() * win.vh) };
      var pill = { x: Math.max(0, mouse.x - 30), y: Math.max(0, mouse.y - 10), w: 196, h: 43 };
      var res = flee.move(mouse, { vw: win.vw, vh: win.vh, x: pill.x, y: pill.y, w: pill.w, h: pill.h, locked: win.locked });
      assert.strictEqual(res.fled, true);
      var rect = { x: res.x, y: res.y, w: pill.w, h: pill.h };
      assert.ok(Core.rectDistance(rect, mouse) >= near * 2, win.vw + " distance " + Core.rectDistance(rect, mouse) + " at " + JSON.stringify([mouse, res]));
      assert.ok(res.x >= 16 && res.y >= 16 && res.x + pill.w <= win.vw - 16 && res.y + pill.h <= win.vh - 16, "inside");
      win.locked.forEach(function (a) {
        var overlap = rect.x < a.x + a.w && rect.x + rect.w > a.x && rect.y < a.y + a.h && rect.y + rect.h > a.y;
        assert.ok(!overlap, "locked area at " + JSON.stringify(res));
      });
    }
  });
});

test("A1: fleeTarget always finds a free spot far from the mouse, even when the random picks are bad", function () {
  // Always the same bad pick (top left corner): the grid search has to find the spot.
  var win = WINDOWS[1];
  var mouse = { x: 40, y: 40 };
  var p = Core.fleeTarget({ vw: win.vw, vh: win.vh, w: 196, h: 43, edge: 16, near: 160, locked: win.locked, mouse: mouse }, function () { return 0; });
  assert.ok(Core.rectDistance({ x: p.x, y: p.y, w: 196, h: 43 }, mouse) >= 160, JSON.stringify(p));
});

test("A1: the config has no flight maximum, the wiring has no end of the listener, the areas are measured only when the mouse is near", function () {
  assert.strictEqual(CONFIG.troll.fleeMax, undefined);
  assert.ok(!/fleeMax/.test(appSrc), "app.js does not read fleeMax");
  assert.ok(!/flee\.finished/.test(appSrc), "no finished() check");
  assert.ok(!/removeEventListener\("mousemove", onMouseMove/.test(appSrc), "the listener stays");
  assert.ok(/now - lastMove < 40/.test(appSrc), "mousemove is still throttled");
  var fn = appSrc.slice(appSrc.indexOf("function onMouseMove"), appSrc.indexOf("function startButtonTroll"));
  assert.ok(fn.indexOf("Core.rectDistance(") >= 0 && fn.indexOf("Core.rectDistance(") < fn.indexOf("lockedRects()"), "distance first, then the measuring");
});

// ---------------------------------------------------------------- A2 hint instead of slogan

test("A2: the slogan is hidden while the music hint or the prank note is visible", function () {
  assert.strictEqual(Core.sloganHidden("", ""), false);
  assert.strictEqual(Core.sloganHidden("Musik aus, Klick zum Abspielen", ""), true);
  assert.strictEqual(Core.sloganHidden("", "Die Musik bleibt an. Sie ist eben beliebt."), true);
  assert.strictEqual(Core.sloganHidden("a", "b"), true);
  assert.strictEqual(Core.sloganHidden(undefined, null), false);
});

test("A2: the hints lie left over the slogan line and wrap, the slogan is hidden by visibility, the tile keeps its height", function () {
  var hints = cssSrc.match(/\.brand \.hints \{[^}]*\}/)[0];
  assert.ok(/position: absolute/.test(hints) && /left: 0/.test(hints) && /top: 0/.test(hints) && /right: 0/.test(hints), hints);
  assert.ok(/text-align: left/.test(hints), "left aligned");
  var gone = cssSrc.match(/#slogan\.gone \{[^}]*\}/)[0];
  assert.ok(/visibility: hidden/.test(gone) && !/display:/.test(gone), "the height stays: " + gone);
  ["trollnote", "musictitle"].forEach(function (cls) {
    var rule = cssSrc.match(new RegExp("\\." + cls + " \\{[^}]*\\}"))[0];
    assert.ok(!/white-space: nowrap/.test(rule) && !/text-overflow/.test(rule) && !/text-align: right/.test(rule), cls + " wraps and is left aligned: " + rule);
    assert.ok(!/position: absolute/.test(rule), cls + " sits in the box");
  });
  assert.ok(/\.musictitle:not\(\.hide\) \+ \.trollnote/.test(cssSrc), "the music hint still has priority");
  assert.ok(/Core\.sloganHidden\(/.test(appSrc) && /"gone"/.test(appSrc), "app.js sets the class");
  assert.ok(/id="slogan"/.test(htmlSrc));
});

// ---------------------------------------------------------------- A3 rubber band without swinging

test("A3: the rubber band ends at 1 without overshoot and without falling back", function () {
  [0, 0.05, 0.2, 0.5, 0.9, 0.999, 1].forEach(function (from) {
    assert.strictEqual(Core.rubberBand(from, 0), from, "start " + from);
    var last = from;
    var reached = false;
    for (var ms = 0; ms <= Core.RUBBER_MS + 600; ms += 5) {
      var v = Core.rubberBand(from, ms / 1000);
      assert.ok(v <= 1, "never above 1: " + v + " at " + ms);
      assert.ok(v >= last - 1e-12, "never falls back from " + last + " to " + v + " at " + ms + " (from " + from + ")");
      if (v === 1) reached = true;
      else assert.ok(!reached, "once at 1 it stays at 1");
      last = v;
    }
    assert.strictEqual(last, 1, "ends at 1 from " + from);
  });
  assert.ok(Core.RUBBER_MS <= 500, "it snaps");
  assert.strictEqual(Core.rubberBand(0.3, Core.RUBBER_MS / 1000), 1);
  assert.strictEqual(Core.rubberBand(0.3, 1e9), 1);
  assert.strictEqual(Core.rubberBand(2, 0.1), 1);
  assert.strictEqual(Core.rubberBand(-1, 1e9), 1);
});

test("A3: the glide of the slide slider reaches the middle without passing it", function () {
  [0, 0.2, 0.49, 0.5, 0.51, 0.8, 1].forEach(function (from) {
    var v = from;
    var side = from === 0.5 ? 0 : (from < 0.5 ? -1 : 1);
    for (var i = 0; i < 400; i++) {
      v = Core.slideStep(v, 0.016, 0.1);
      if (side < 0) assert.ok(v <= 0.5 + 1e-12, "from the left never past the middle: " + v);
      if (side > 0) assert.ok(v >= 0.5 - 1e-12, "from the right never past the middle: " + v);
    }
    assert.strictEqual(v, 0.5);
  });
});

// ---------------------------------------------------------------- A4 the mute lasts two seconds

test("A4: the config says 2000 ms, the mute prank is back after exactly 2000 ms on the stand-in clock", function () {
  assert.strictEqual(CONFIG.troll.muteMs, 2000);
  var r = makePlayer({});
  r.player.start();
  r.player.setReadOnly(true);
  r.player.setFloor(FLOOR);
  r.timers.advance(1000);
  var before = r.audio.volume;
  assert.ok(before > 0);
  // Once with the value of the config, once without a value (the default of the prank is the same).
  [{ muteMs: CONFIG.troll.muteMs }, {}].forEach(function (extra) {
    var rg = makePlayer({});
    rg.player.start();
    rg.player.setReadOnly(true);
    rg.timers.advance(1000);
    var o = { player: rg.player, timers: rg.timers, rnd: lcg(1), t: LANG.de };
    Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    var troll = Core.createButtonTroll("ablauf", o);
    troll.click();
    assert.strictEqual(rg.audio.volume, 0, "muted");
    rg.timers.advance(1999);
    assert.strictEqual(rg.audio.volume, 0, "still muted after 1999 ms");
    rg.timers.advance(1);
    assert.ok(rg.audio.volume > 0, "back after 2000 ms");
    assert.strictEqual(troll.view().note, LANG.de.troll_mute_expired);
  });
});

test("A4: endless clicking silences the music for at most 2 s in a minute (and far below the 5 s limit)", function () {
  var r = makePlayer({});
  r.player.start();
  r.player.setReadOnly(true);
  r.player.setFloor(FLOOR);
  var troll = Core.createButtonTroll("ablauf", { player: r.player, timers: r.timers, rnd: lcg(1), t: LANG.de, muteMs: CONFIG.troll.muteMs });
  var silent = 0;
  for (var i = 0; i < 600; i++) {
    troll.click();
    r.timers.advance(100);
    if (r.audio.volume < 0.3 * FLOOR - 1e-9) silent += 100;
  }
  assert.ok(silent <= 2000, "muted " + silent + " ms");
});

// ---------------------------------------------------------------- A5 the mute that is loading

// Runs the bar machine on the stand-in clock and returns the percent every step.
function runBar(bar, ms, step) {
  var out = [];
  for (var t = 0; t <= ms; t += step) out.push({ t: t, p: bar.tick(t), say: bar.say() });
  return out;
}

// How often the series goes down (a run of falling values counts once).
function drops(series) {
  var n = 0;
  var falling = false;
  for (var i = 1; i < series.length; i++) {
    if (series[i].p < series[i - 1].p) {
      if (!falling) n++;
      falling = true;
    } else if (series[i].p > series[i - 1].p) falling = false;
  }
  return n;
}

test("A5: the percent curve starts from any value and still ends at 99", function () {
  assert.strictEqual(Core.loadingPercent(0), 0);
  assert.strictEqual(Core.loadingPercent(1000, 0), Core.loadingPercent(1000), "from 0 as before");
  [30, 60, 90].forEach(function (from) {
    assert.strictEqual(Core.loadingPercent(0, from), from);
    var last = from;
    for (var ms = 0; ms <= 8000; ms += 50) {
      var p = Core.loadingPercent(ms, from);
      assert.ok(p >= last && p <= 99, from + " at " + ms + ": " + p);
      last = p;
    }
    assert.strictEqual(last, 99);
  });
});

test("A5: at 99 percent the bar runs backwards once or twice per load, at a random time, and then climbs to 99 again", function () {
  var counts = {};
  var firstDrop = {};
  for (var seed = 1; seed <= 60; seed++) {
    var bar = Core.createLoadingBar({ rnd: lcg(seed * 99991 + 1), says: 9 });
    var series = runBar(bar, 60000, 50);
    var d = drops(series);
    assert.ok(d === 1 || d === 2, "seed " + seed + ": " + d + " drops");
    counts[d] = true;
    // never above 99, starts at 0, rises monotonically up to the first 99
    var first99 = -1;
    series.forEach(function (s, i) {
      assert.ok(s.p >= 0 && s.p <= 99, "range " + s.p);
      if (first99 < 0 && s.p === 99) first99 = i;
    });
    assert.ok(first99 > 0, "reaches 99 first");
    for (var i = 1; i <= first99; i++) assert.ok(series[i].p >= series[i - 1].p, "monotone up to 99");
    var dropAt = -1;
    for (var k = first99 + 1; k < series.length; k++) if (series[k].p < 99) { dropAt = series[k].t; break; }
    assert.ok(dropAt > series[first99].t, "falls back later");
    firstDrop[dropAt - series[first99].t] = true;
    assert.strictEqual(series[series.length - 1].p, 99, "ends at 99");
    assert.strictEqual(bar.say(), -1, "no saying at rest");
    assert.strictEqual(bar.idle(), -1, "nothing moves any more");
    // every fall shows a saying
    series.forEach(function (s, j) { if (j > 0 && s.p < series[j - 1].p) assert.ok(s.say >= 0 && s.say < 9, "saying while falling"); });
  }
  assert.ok(counts[1] && counts[2], "one and two drops both occur");
  assert.ok(Object.keys(firstDrop).length >= 5, "the time of the drop varies");
});

test("A5: the extremes of the random values: one drop at 1.5 s after 99, two drops later than that", function () {
  var lo = Core.createLoadingBar({ rnd: function () { return 0; }, says: 9 });
  var sLo = runBar(lo, 30000, 25);
  assert.strictEqual(drops(sLo), 1);
  var hi = Core.createLoadingBar({ rnd: function () { return 0.999; }, says: 9 });
  var sHi = runBar(hi, 60000, 25);
  assert.strictEqual(drops(sHi), 2);
  var at = function (series) {
    var i99 = series.findIndex(function (s) { return s.p === 99; });
    var j = series.findIndex(function (s, k) { return k > i99 && s.p < 99; });
    return series[j].t - series[i99].t;
  };
  assert.ok(at(sLo) >= 1500 && at(sLo) <= 1600, "waits 1.5 s at least: " + at(sLo));
  assert.ok(at(sHi) > at(sLo) + 2000, "waits longer with a larger random value: " + at(sHi));
});

test("A5: idle() says when the bar moves again, reset() starts over from 0 and the clock never runs back", function () {
  var bar = Core.createLoadingBar({ rnd: function () { return 0; }, says: 9 });
  assert.strictEqual(bar.idle(), 0, "moving");
  assert.strictEqual(bar.tick(10000), 99);
  var wait = bar.idle();
  assert.ok(wait > 0 && wait <= 5000, "waiting " + wait);
  assert.strictEqual(bar.tick(10000 + wait - 1), 99);
  assert.ok(bar.tick(10000 + wait + 10) <= 99);
  assert.strictEqual(bar.idle(), 0, "moving backwards");
  bar.tick(30000);
  bar.reset();
  assert.strictEqual(bar.percent(), 0);
  assert.strictEqual(bar.say(), -1);
  assert.strictEqual(bar.tick(30000), 0, "the new run starts at the last clock value");
  assert.ok(bar.tick(30500) > 0, "loads anew");
  var p = bar.tick(32000);
  assert.strictEqual(bar.tick(1000), p, "an older clock value changes nothing");
});

test("A5: through the prank the bar shows a saying while it runs backwards, the music keeps playing", function () {
  var r = makePlayer({});
  r.player.start();
  r.player.setReadOnly(true);
  r.timers.advance(1000);
  var v0 = r.audio.volume;
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(5), t: LANG.de });
  troll.click();
  var said = {};
  var minAfter99 = 99;
  var reached = false;
  for (var ms = 0; ms <= 30000; ms += 50) {
    var p = troll.tick(ms);
    var v = troll.view();
    assert.strictEqual(v.bar, p);
    if (p === 99) reached = true;
    if (reached && p < minAfter99) minAfter99 = p;
    if (v.barSay) said[v.barSay] = true;
    else assert.strictEqual(troll.say(), "");
  }
  assert.ok(minAfter99 < 99, "it fell back");
  var texts = Object.keys(said);
  assert.ok(texts.length >= 1);
  texts.forEach(function (s) { assert.ok(LANG.de.troll_rewind_says.indexOf(s) >= 0, s); });
  assert.strictEqual(r.audio.volume, v0);
});

test("A5: the sayings above the bar: 8 or more in both languages, the two from the spec first", function () {
  assert.ok(LANG.de.troll_rewind_says.length >= 8);
  assert.strictEqual(LANG.de.troll_rewind_says.length, LANG.en.troll_rewind_says.length);
  assert.strictEqual(LANG.de.troll_rewind_says[0], "Das war so nicht geplant.");
  assert.strictEqual(LANG.de.troll_rewind_says[1], "Moment, da ist was schiefgelaufen.");
  ["de", "en"].forEach(function (l) {
    LANG[l].troll_rewind_says.forEach(function (s) { assert.ok(/[.!?]$/.test(s) && s.length > 10, l + ": " + s); });
  });
});

test("A5: a second click opens the second field: first the impatient sentence, then the reset text, the bar jumps to 0 and loads anew", function () {
  var r = makePlayer({});
  r.player.start();
  r.player.setReadOnly(true);
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(8), t: LANG.de });
  assert.strictEqual(troll.view().second, "");
  troll.click();
  assert.strictEqual(troll.view().second, "", "the first click opens only the bar");
  assert.strictEqual(troll.tick(10000), 99);
  var pending = r.timers.pending();
  var v = troll.click();
  assert.strictEqual(v.second, "Sei nicht so ungeduldig.");
  assert.strictEqual(v.bar, 99, "the bar waits for the second sentence");
  assert.strictEqual(r.timers.pending(), pending + 1);
  troll.click();
  assert.strictEqual(r.timers.pending(), pending + 1, "a click while the first sentence shows adds nothing");
  r.timers.advance(1000);
  assert.strictEqual(troll.view().second, "Sei nicht so ungeduldig.", "still the first sentence after a second");
  r.timers.advance(3000);
  v = troll.view();
  assert.strictEqual(v.second, "Aus diesem Grund haben wir den Ladefortschritt zurückgesetzt.");
  assert.strictEqual(v.bar, 0, "the bar is at 0");
  assert.ok(troll.tick(10010) < 10, "it starts to load again");
  assert.ok(troll.tick(12000) > 50);
});

test("A5: further clicks repeat it with changing pairs, 4 or more in both languages, the first pair is Leon's wording", function () {
  assert.ok(LANG.de.troll_impatient.length >= 4);
  assert.strictEqual(LANG.de.troll_impatient.length, LANG.en.troll_impatient.length);
  assert.strictEqual(LANG.de.troll_impatient[0].first, "Sei nicht so ungeduldig.");
  assert.strictEqual(LANG.de.troll_impatient[0].then, "Aus diesem Grund haben wir den Ladefortschritt zurückgesetzt.");
  ["de", "en"].forEach(function (l) {
    LANG[l].troll_impatient.forEach(function (p) {
      assert.ok(/[.!?]$/.test(p.first) && /[.!?]$/.test(p.then), l + ": " + p.first);
    });
  });
  var r = makePlayer({});
  r.player.start();
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(3), t: LANG.de });
  troll.click();
  troll.tick(10000);
  var firsts = {};
  var last = "";
  for (var i = 0; i < 12; i++) {
    var first = troll.click().second;
    assert.notStrictEqual(first, last, "another pair than the one before");
    firsts[first] = true;
    r.timers.advance(5000);
    assert.strictEqual(troll.view().bar, 0, "reset " + i);
    last = first;
    troll.tick(10000 + i * 20000);
    troll.tick(30000 + i * 20000);
  }
  assert.ok(Object.keys(firsts).length >= 4, "the pairs change");
});

test("A5: the second field follows a language change and the bar keeps its place", function () {
  var r = makePlayer({});
  r.player.start();
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(2), t: LANG.de });
  troll.click();
  troll.tick(5000);
  troll.click();
  var idx = LANG.de.troll_impatient.map(function (p) { return p.first; }).indexOf(troll.view().second);
  assert.ok(idx >= 0);
  troll.setTexts(LANG.en);
  assert.strictEqual(troll.view().second, LANG.en.troll_impatient[idx].first);
  r.timers.advance(5000);
  assert.strictEqual(troll.view().second, LANG.en.troll_impatient[idx].then);
});

test("A5: the page draws the second field below the bar and runs the bar by rAF only while it moves", function () {
  var fn = appSrc.slice(appSrc.indexOf("function barFrame"), appSrc.indexOf("function buildConfirm"));
  assert.ok(/button\.barIdle\(\)/.test(fn) && /requestAnimationFrame/.test(fn) && /setTimeout/.test(fn), "waits with a timer, not with a loop");
  assert.ok(!/setInterval/.test(appSrc.slice(appSrc.indexOf("volume slider and pranks"), appSrc.indexOf("function startMusic"))));
  assert.ok(/class="tfield|"tfield/.test(appSrc) && /\.trolldlg \.tfield/.test(cssSrc), "two fields");
  assert.ok(/loadsay/.test(appSrc) && /\.trolldlg \.loadsay/.test(cssSrc), "the saying over the bar");
});
