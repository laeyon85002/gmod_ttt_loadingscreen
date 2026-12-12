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
