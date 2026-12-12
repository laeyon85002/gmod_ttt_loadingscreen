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
  assert.ok(/Core\.createTrailing\(\{\s*ms: 40,/.test(appSrc), "mousemove is still throttled");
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
    for (var ms = 0; ms <= 30000; ms += 50) {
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
    var series = runBar(bar, 150000, 50);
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
  var sLo = runBar(lo, 90000, 25);
  assert.strictEqual(drops(sLo), 1);
  var hi = Core.createLoadingBar({ rnd: function () { return 0.999; }, says: 9 });
  var sHi = runBar(hi, 150000, 25);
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
  assert.strictEqual(bar.tick(30000), 99);
  var wait = bar.idle();
  assert.ok(wait > 0 && wait <= 5000, "waiting " + wait);
  assert.strictEqual(bar.tick(30000 + wait - 1), 99);
  assert.ok(bar.tick(30000 + wait + 10) <= 99);
  assert.strictEqual(bar.idle(), 0, "moving backwards");
  bar.tick(60000);
  bar.reset();
  assert.strictEqual(bar.percent(), 0);
  assert.strictEqual(bar.say(), -1);
  assert.strictEqual(bar.tick(60000), 0, "the new run starts at the last clock value");
  assert.ok(bar.tick(60500) > 0, "loads anew");
  var p = bar.tick(62000);
  assert.strictEqual(bar.tick(1000), p, "an older clock value changes nothing");
});

test("A2 (found in the browser): every hint fits on one line of the slogan row, so it never reaches the tile border at 1280x720", function () {
  ["troll_stay", "troll_mute_expired", "troll_mute_spent", "troll_almost", "music_blocked"].forEach(function (key) {
    ["de", "en"].forEach(function (l) {
      assert.ok(LANG[l][key].length <= 48, l + " " + key + " has " + LANG[l][key].length + " characters");
    });
  });
});

test("A5 (found in the browser): a reset while the bar waits at 99 percent starts at 0 on the next tick, not at 99 after the gap", function () {
  // The page does not tick while the bar waits (a timer wakes it), so the first tick after the reset comes much later.
  var bar = Core.createLoadingBar({ rnd: function () { return 0; }, says: 9 });
  assert.strictEqual(bar.tick(30000), 99);
  bar.reset();
  assert.strictEqual(bar.percent(), 0);
  assert.strictEqual(bar.tick(34000), 0, "the first tick after a 4 s gap");
  var p = bar.tick(41000);
  assert.ok(p > 20 && p < 80, "loads anew from there: " + p);
  assert.strictEqual(bar.tick(70000), 99);
  var r = makePlayer({});
  r.player.start();
  var troll = Core.createButtonTroll("laden", { player: r.player, timers: r.timers, rnd: lcg(2), t: LANG.de });
  troll.click();
  assert.strictEqual(troll.tick(30000), 99);
  troll.click();
  r.timers.advance(2000);
  assert.strictEqual(troll.view().bar, 0);
  assert.strictEqual(troll.tick(40000), 0, "no jump to 99 after the pause");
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
  for (var ms = 0; ms <= 120000; ms += 50) {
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
  assert.strictEqual(troll.tick(30000), 99);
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
  assert.ok(troll.tick(30010) < 10, "it starts to load again");
  assert.ok(troll.tick(50010) > 50);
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

// ---------------------------------------------------------------- A6 four new slider pranks

test("A6: seven slider pranks, the reverse one is gone and becomes the normal case like any unknown name", function () {
  assert.deepStrictEqual(Core.SLIDER_TROLLS.slice().sort(), ["gummi", "kaugummi", "linkslauter", "rutsch", "schuechtern", "wuerfel", "zitter"]);
  assert.deepStrictEqual(Core.SLIDER_TROLLS.slice(0, 3), ["rutsch", "wuerfel", "gummi"], "order of the spec");
  assert.strictEqual(Core.createReverse, undefined);
  ["umgekehrt", "flucht,umgekehrt", "umgekehrt,flucht"].forEach(function (v) {
    var p = Core.funPlan({ steamid: "76561198000000002", steamIds: [], troll: v, rnd: function () { return 0; } });
    assert.strictEqual(p.troll, false, v);
    assert.ok(Core.NORMAL_SLIDERS.indexOf(p.slider) >= 0);
  });
  ["linkslauter", "kaugummi", "zitter", "schuechtern"].forEach(function (k) {
    var one = Core.funPlan({ steamid: "", steamIds: [], troll: k, rnd: function () { return 0; } });
    assert.deepStrictEqual([one.troll, one.slider], [true, k], k);
    var pair = Core.funPlan({ steamid: "", steamIds: [], troll: "flucht," + k, rnd: function () { return 0.5; } });
    assert.deepStrictEqual([pair.troll, pair.button, pair.slider], [true, "flucht", k], k);
  });
  var seen = {};
  for (var i = 0; i <= 20; i++) seen[Core.funPlan({ steamid: "", steamIds: [], troll: "1", rnd: function () { return i / 20; } }).slider] = true;
  assert.strictEqual(Object.keys(seen).length, 7, "every one of the seven can be rolled");
  assert.ok(!/umgekehrt|createReverse|arrow|troll_reverse/.test(appSrc), "no trace in app.js");
  assert.ok(!/\.rev\b|\.arrow\b/.test(cssSrc), "no trace in the CSS");
  assert.strictEqual(LANG.de.troll_reverse, undefined);
  assert.strictEqual(LANG.en.troll_reverse, undefined);
});

test("A6 left louder: 200 percent at the far left, 100 percent at the far right (spec 007, addendum R7), the effective volume never above 1", function () {
  assert.strictEqual(Core.leftLouderGain(0, FLOOR), 2);
  assert.strictEqual(Core.leftLouderGain(1, FLOOR), 1);
  var last = 3;
  for (var pos = 0; pos <= 1.0001; pos += 0.01) {
    var g = Core.leftLouderGain(pos, FLOOR);
    assert.ok(g <= last + 1e-12, "louder to the left: " + pos);
    assert.ok(g >= 1 - 1e-12 && g <= 2 + 1e-12);
    last = g;
    assert.ok(Math.abs(Core.leftLouderPos(g, FLOOR) - Math.min(pos, 1)) < 1e-9, "inverse at " + pos);
  }
  assert.strictEqual(Core.leftLouderGain(-4, FLOOR), 2, "outside the bar: clamped");
  assert.strictEqual(Core.leftLouderGain(9, FLOOR), 1);
  assert.strictEqual(Core.leftLouderPos(5, FLOOR), 0);
  assert.strictEqual(Core.leftLouderPos(0, FLOOR), 1);
  assert.strictEqual(Core.percentText(1.8), "180 %");
  assert.strictEqual(Core.percentText(2), "200 %");
  assert.strictEqual(Core.percentText(FLOOR), "40 %");
  // The player: with the boost a gain of 2 counts, the audio volume stays within 0..1 even at the loudest damping.
  [0.3, 1].forEach(function (damping) {
    var r = makePlayer({}, null, damping);
    r.player.start();
    r.player.setReadOnly(true);
    r.player.setFloor(FLOOR);
    r.player.setGainMax(2);
    r.timers.advance(1000);
    for (var p2 = 0; p2 <= 1.0001; p2 += 0.05) {
      r.player.setGain(Core.leftLouderGain(p2, FLOOR), true);
      assert.ok(r.audio.volume <= 1 && r.audio.volume >= 0, "volume " + r.audio.volume);
    }
    r.player.setGain(2, true);
    assert.strictEqual(r.player.gain(), 2);
    assert.ok(Math.abs(r.audio.volume - Math.min(1, damping * 2)) < 1e-9, "200 percent of " + damping + ": " + r.audio.volume);
    r.player.setGain(FLOOR, true);
    assert.ok(Math.abs(r.audio.volume - damping * FLOOR) < 1e-9);
    r.player.setGain(0, true);
    assert.ok(Math.abs(r.audio.volume - damping * FLOOR) < 1e-9, "never below the floor");
  });
  var normal = makePlayer({});
  normal.player.start();
  normal.player.setGain(2);
  assert.strictEqual(normal.player.gain(), 1, "without the boost a normal player stays at 1");
});

test("A6 chewing gum: a tenth of the mouse movement, the pull back goes to the value before and not below minGain", function () {
  var gum = Core.createGum({ min: FLOOR });
  assert.strictEqual(gum.grab(0.8), 0.8);
  assert.ok(Math.abs(gum.move(0.5) - 0.85) < 1e-12, "half a bar width of mouse is a twentieth of volume");
  assert.ok(Math.abs(gum.move(-1) - 0.7) < 1e-12);
  assert.strictEqual(gum.move(100), 1, "clamped");
  assert.strictEqual(gum.move(-100), 0);
  gum.move(-1);
  var target = gum.release();
  assert.strictEqual(target, 0.8, "back to the value before the drag");
  var v = gum.value();
  var last = v;
  var t = 0;
  while (!gum.done() && t < 60) {
    v = gum.step(0.016);
    t += 0.016;
    assert.ok(v >= last - 1e-12 && v <= 0.8 + 1e-12, "slowly up, never past the target: " + v);
    last = v;
  }
  assert.strictEqual(v, 0.8);
  assert.ok(t > 0.5, "slow, " + t + " s");
  // Before the drag below minGain: the pull back ends at minGain.
  var low = Core.createGum({ min: FLOOR });
  low.grab(0.1);
  low.move(2);
  assert.strictEqual(low.release(), FLOOR);
  var w = low.value();
  for (var i = 0; i < 4000; i++) w = low.step(0.016);
  assert.strictEqual(w, FLOOR);
  assert.ok(w >= FLOOR);
  assert.strictEqual(Core.createGum({ min: FLOOR }).step(1), 0, "nothing to do before the first grab");
});

test("A6 the generalised glide never passes its target from either side", function () {
  [[0, 0.7], [1, 0.7], [0.3, 0.3], [0.9, 0.2]].forEach(function (c) {
    var v = c[0];
    for (var i = 0; i < 2000; i++) {
      var n = Core.approach(v, c[1], 0.016, 0.1);
      if (c[0] < c[1]) assert.ok(n >= v - 1e-12 && n <= c[1] + 1e-12);
      else assert.ok(n <= v + 1e-12 && n >= c[1] - 1e-12);
      v = n;
    }
    assert.strictEqual(v, c[1]);
  });
  assert.strictEqual(Core.approach(0.2, 0.9, 0, 0.1), 0.2, "no time, no move");
  assert.strictEqual(Core.slideStep(0.2, 0.016, 0.1), Core.approach(0.2, 0.5, 0.016, 0.1), "the slide slider is the same function");
});

test("A6 jitter: the knob always shakes by a few percent and is never below minGain", function () {
  [0, 0.001, 0.4, 0.5, 0.97, 1].forEach(function (base) {
    [0, 0.25, 0.5, 0.75, 1].forEach(function (r) {
      var v = Core.jitterValue(base, function () { return r; }, FLOOR, 0.05);
      assert.ok(v >= FLOOR - 1e-12 && v <= 1 + 1e-12, "base " + base + " rnd " + r + ": " + v);
      // The base is clamped to minGain + amp .. 1 - amp first (review 007), so the value is near that clamped base.
      assert.ok(Math.abs(v - Math.min(0.95, Math.max(FLOOR + 0.05, base))) <= 0.05 + 1e-12, "close to the clamped base");
    });
  });
  var rnd = lcg(21);
  var moved = false;
  for (var i = 0; i < 5000; i++) {
    var b = rnd();
    var v2 = Core.jitterValue(b, rnd, FLOOR, 0.05);
    assert.ok(v2 >= FLOOR - 1e-12 && v2 <= 1);
    if (Math.abs(v2 - Math.max(b, FLOOR)) > 0.01) moved = true;
  }
  assert.ok(moved, "it really shakes");
});

test("A6 jitter: the loop works only while the page is visible, in steps, with no work when hidden", function () {
  var j = Core.createJitter({ rnd: lcg(4), min: FLOOR, amp: 0.05, intervalMs: 60 });
  j.setBase(0.5);
  assert.strictEqual(j.step(0.01, false), null, "not due yet");
  var v = j.step(0.06, false);
  assert.ok(typeof v === "number" && v >= FLOOR && v <= 1);
  // Hidden: nothing is computed and no time piles up.
  for (var i = 0; i < 100; i++) assert.strictEqual(j.step(1, true), null);
  assert.strictEqual(j.step(0.01, false), null, "the hidden time did not count");
  var seen = 0;
  for (var k = 0; k < 500; k++) {
    var s = j.step(0.016, false);
    if (s !== null) {
      seen++;
      assert.ok(s >= FLOOR - 1e-12 && s <= 1 + 1e-12);
    }
  }
  assert.ok(seen > 100 && seen < 200, "about one value per 60 ms: " + seen);
  j.setBase(0);
  for (var m = 0; m < 200; m++) {
    var z = j.step(0.07, false);
    assert.ok(z === null || z >= FLOOR - 1e-12, "a base of 0 still gives at least minGain");
  }
  assert.ok(/document\.hidden/.test(appSrc) && /visibilitychange/.test(appSrc), "app.js asks for the visibility and listens for the change");
  var section = appSrc.slice(appSrc.indexOf("function buildJitter"), appSrc.indexOf("function buildShy"));
  assert.ok(/requestAnimationFrame/.test(section) && !/setInterval/.test(section) && !/setTimeout/.test(section), "rAF only");
});

test("A6 shy knob: only grabbable at the far right, it slips away from the mouse everywhere else", function () {
  var near = 0.15;
  assert.strictEqual(Core.shyGrabbable(1), true);
  [0, 0.5, 0.99, 0.9999].forEach(function (p) { assert.strictEqual(Core.shyGrabbable(p), false, String(p)); });
  assert.strictEqual(Core.shyMove(1, 0.95, near), 1, "at the right end it stays");
  assert.strictEqual(Core.shyMove(1, 1.05, near), 1);
  assert.strictEqual(Core.shyMove(0.5, 0.9, near), 0.5, "a far mouse changes nothing");
  assert.strictEqual(Core.shyMove(0.5, 0.2, near), 0.5);
  for (var p = 0; p < 1; p += 0.01) {
    for (var m = -0.3; m <= 1.3; m += 0.01) {
      var n = Core.shyMove(p, m, near);
      assert.ok(n >= 0 && n <= 1, "inside the bar");
      // After the move the mouse is not on the knob any more, except at the right end where the knob has nowhere to go.
      assert.ok(n === 1 || Math.abs(m - n) >= near - 1e-9 || n === p, "not reachable at " + JSON.stringify([p, m, n]));
      if (m > p && Math.abs(m - p) < near) assert.ok(n < 1, "coming from the right it never ends at the grabbable spot");
      if (m <= p && Math.abs(m - p) < near) assert.ok(n >= p - 1e-12, "coming from the left it is pushed to the right");
    }
  }
  // Chased from the left it ends at the right end and can be held there.
  var pos = 0.3;
  for (var mx = 0; mx <= 1; mx += 0.02) pos = Core.shyMove(pos, mx, near);
  assert.strictEqual(pos, 1);
  assert.strictEqual(Core.shyGrabbable(pos), true);
});

test("A6 wiring: the page builds the four new sliders, only a grabbable shy knob can be held, the boost is only for left louder", function () {
  ["linkslauter", "kaugummi", "zitter", "schuechtern"].forEach(function (k) {
    assert.ok(new RegExp('kind === "' + k + '"').test(appSrc), k + " is built");
  });
  assert.ok(/Core\.createGum\(/.test(appSrc) && /Core\.createJitter\(/.test(appSrc) && /Core\.shyMove\(/.test(appSrc) && /Core\.leftLouderGain\(/.test(appSrc));
  assert.ok(/Core\.shyGrabbable\(/.test(appSrc), "the shy knob is only held at the right end");
  assert.strictEqual((appSrc.match(/setGainMax\(/g) || []).length, 1, "the boost is set in one place");
  assert.ok(/Core\.percentText\(/.test(appSrc), "the left louder slider shows the percent");
  ["troll_leftlouder", "troll_gum", "troll_jitter", "troll_shy"].forEach(function (key) {
    ["de", "en"].forEach(function (l) {
      var s = LANG[l][key];
      assert.ok(typeof s === "string" && /[.!?]$/.test(s), l + " " + key);
    });
    assert.ok(appSrc.indexOf(key) >= 0, key + " is used");
  });
  assert.ok(!/accent-color/.test(cssSrc));
  assert.ok(/\.troll \.tbar/.test(cssSrc), "bar and ball are shared with the throw slider");
});

test("A5: the page draws the second field below the bar and runs the bar by rAF only while it moves", function () {
  var fn = appSrc.slice(appSrc.indexOf("function barFrame"), appSrc.indexOf("function buildConfirm"));
  assert.ok(/button\.barIdle\(\)/.test(fn) && /requestAnimationFrame/.test(fn) && /setTimeout/.test(fn), "waits with a timer, not with a loop");
  assert.ok(!/setInterval/.test(appSrc.slice(appSrc.indexOf("volume slider and pranks"), appSrc.indexOf("function startMusic"))));
  assert.ok(/class="tfield|"tfield/.test(appSrc) && /\.trolldlg \.tfield/.test(cssSrc), "two fields");
  assert.ok(/loadsay/.test(appSrc) && /\.trolldlg \.loadsay/.test(cssSrc), "the saying over the bar");
});
