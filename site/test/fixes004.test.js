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
  var plan = Core.funPlan({ steamid: OTHER, steamIds: CONFIG.troll.steamIds, troll: Core.trollForced(false, q.troll), rnd: function () { return 0; } });
  assert.strictEqual(plan.troll, false);
  assert.ok(/Core\.trollForced\(demo,/.test(app), "app.js uses the lock");
});

test("review 4: a cancelled glide stores the audible value", function () {
  assert.ok(/function settleGain\(\)/.test(app));
  var stop = app.slice(app.indexOf("stopAnimation = function"), app.indexOf("function clearBox"));
  assert.ok(/settleGain\(\)/.test(stop), "stopAnimation settles");
});

test("review 1/2/8: hint under the sound pill, no accent-color, no dead rule", function () {
  assert.ok(!/accent-color/.test(css), "CEF 86 ignores accent-color");
  assert.ok(/-webkit-slider-thumb/.test(css) && /-webkit-slider-runnable-track/.test(css));
  assert.ok(/-webkit-appearance: none/.test(css));
  var rule = css.match(/\.musictitle \{[^}]*\}/)[0];
  assert.ok(!/position:\s*absolute/.test(rule) && !/text-align: right/.test(rule), "spec 007: left aligned in the hint box over the slogan line");
  var hints = html.match(/<div class="hints">[\s\S]*?<\/div>\s*<\/div>/)[0];
  assert.ok(/id="musicTitle"/.test(hints) && /id="trollNote"/.test(hints), "hint and prank note share one box");
  assert.ok(/\.musictitle:not\(\.hide\) \+ \.trollnote/.test(css), "hint has priority over the prank note");
});
