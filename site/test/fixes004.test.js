"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var Core = require("../core.js");
var CONFIG = require("../config.js");

var root = path.join(__dirname, "..");
var OTHER = "76561198000000002";
var app = fs.readFileSync(path.join(root, "app.js"), "utf8");
var css = fs.readFileSync(path.join(root, "style.css"), "utf8");
var html = fs.readFileSync(path.join(root, "index.html"), "utf8");

test("review 3: the flee area keeps the corner radius as margin", function () {
  var b = { w: 300, h: 80, bw: 24, bh: 24, edge: 20 };
  [0, 0.5, 1].forEach(function (value) {
    var r = Core.createFlee({ rnd: function () { return value; } }).click(false, b);
    assert.ok(r.x >= 20 && r.x <= 300 - 20 - 24, "x " + r.x);
    assert.ok(r.y >= 20 && r.y <= 80 - 20 - 24, "y " + r.y);
  });
});

test("review 3: the flee target never covers the sound pill", function () {
  var avoid = { x: 150, y: 5, w: 140, h: 40 };
  var b = { w: 300, h: 100, bw: 24, bh: 24, edge: 10, avoid: avoid };
  for (var i = 0; i <= 20; i++) {
    for (var j = 0; j <= 20; j++) {
      var seq = [i / 20, j / 20];
      var n = 0;
      var r = Core.createFlee({ rnd: function () { return seq[n++ % 2]; } }).click(false, b);
      var overlap = r.x < avoid.x + avoid.w && r.x + 24 > avoid.x && r.y < avoid.y + avoid.h && r.y + 24 > avoid.y;
      assert.ok(!overlap, "overlap at " + seq + " -> " + r.x + "," + r.y);
      assert.ok(r.x >= 10 && r.y >= 10 && r.x <= 300 - 10 - 24 && r.y <= 100 - 10 - 24, "inside " + r.x + "," + r.y);
    }
  }
});

test("review 3: the page measures the inner size, not the bounding box", function () {
  var fn = app.slice(app.indexOf("function onMusicClick"), app.indexOf("function startMusic"));
  assert.ok(/clientWidth/.test(fn) && /clientHeight/.test(fn));
  assert.ok(!/getBoundingClientRect/.test(fn));
  assert.ok(/Core\.isKeyboardClick\(e\)/.test(fn));
});

test("review 5: the volume area is dimmed whenever the music is off or blocked", function () {
  assert.strictEqual(Core.volumeDimmed({ on: true, blocked: false }), false);
  assert.strictEqual(Core.volumeDimmed({ on: false, blocked: false }), true);
  assert.strictEqual(Core.volumeDimmed({ on: true, blocked: true }), true);
  assert.ok(/dimNodes = \[vol, \$\("troll"\)\]/.test(app), "app.js dims #troll too");
  assert.ok(/\.troll\.dim/.test(css));
});

test("review 7: ?troll= only counts with demo=1", function () {
  assert.strictEqual(Core.trollForced(false, "1"), "");
  assert.strictEqual(Core.trollForced(false, "wurf"), "");
  assert.strictEqual(Core.trollForced(true, "wurf"), "wurf");
  assert.strictEqual(Core.trollForced(true, undefined), "");
  var q = Core.parseQuery("?troll=1&s=" + OTHER);
  var plan = Core.trollPlan(OTHER, CONFIG.troll.steamIds, Core.trollForced(false, q.troll), function () { return 0; });
  assert.strictEqual(plan.troll, false);
  assert.ok(/Core\.trollForced\(demo,/.test(app), "app.js uses the lock");
});

test("review 7: only a click without position (detail 0) counts as keyboard", function () {
  assert.strictEqual(Core.isKeyboardClick({ detail: 0 }), true);
  assert.strictEqual(Core.isKeyboardClick({ detail: 1 }), false);
  assert.strictEqual(Core.isKeyboardClick({ detail: 2 }), false);
  assert.strictEqual(Core.isKeyboardClick({}), false);
  assert.strictEqual(Core.isKeyboardClick(null), false);
});

test("review 4: a cancelled glide stores the audible value", function () {
  assert.ok(/function settleGain\(\)/.test(app));
  var stop = app.slice(app.indexOf("stopAnimation = function"), app.indexOf("function clearBox"));
  assert.ok(/settleGain\(\)/.test(stop), "stopAnimation settles");
  assert.ok(/if \(s\.normal\) \{\s*if \(stopAnimation\) stopAnimation\(\);\s*settleGain\(\);/.test(app), "onChange settles before the normal slider");
});

test("review 1/2/8: hint under the sound pill, no accent-color, no dead rule", function () {
  assert.ok(!/accent-color/.test(css), "CEF 86 ignores accent-color");
  assert.ok(/-webkit-slider-thumb/.test(css) && /-webkit-slider-runnable-track/.test(css));
  assert.ok(/-webkit-appearance: none/.test(css));
  var rule = css.match(/\.musictitle \{[^}]*\}/)[0];
  assert.ok(!/position:\s*absolute/.test(rule) && /margin-left: auto/.test(rule), "right-aligned in the flow under the pill");
  var hints = html.match(/<div class="hints">[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.ok(/id="musicTitle"/.test(hints) && /id="trollOut"/.test(hints), "hint and way out share one box");
  assert.ok(/\.musictitle:not\(\.hide\) \+ \.trollout/.test(css), "hint has priority over the way out");
});
