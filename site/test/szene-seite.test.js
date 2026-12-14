"use strict";
// Spec 008, Paket B (Seite): Markup und CSS der Balkenszene. Die Verdrahtung in app.js hat eigene Tests (spaeter).
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");

// Phase names word for word from plan.md ("Phasen").
var PHASES = {
  rueckwaerts: ["down", "back"],
  rueckschlag: ["drop", "hold", "back"],
  falschesende: ["fake", "joke", "back"],
  ueberlauf: ["up", "hold", "back"],
  restzeit: ["count"],
  schnitt: ["cut", "fall", "walk", "glue"],
  stolpern: ["fall", "help", "back"]
};

function slice(from, to) {
  var a = html.indexOf(from);
  var b = html.indexOf(to, a);
  assert.ok(a >= 0 && b > a, from + " .. " + to);
  return html.slice(a, b);
}

test("cache version 021 on all five files, no 020 left", function () {
  ["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) {
    assert.ok(html.indexOf('<script src="' + f + '?v=021"></script>') >= 0, f);
  });
  assert.ok(html.indexOf('<link rel="stylesheet" href="style.css?v=021">') >= 0);
  assert.ok(!/\?v=020/.test(html));
});

test("the scene track, the say line and the piece exist in the order of the plan", function () {
  var prog = slice('<div class="prog">', '<div class="side"');
  var order = ['class="top"', 'id="scene"', 'class="barwrap"', 'class="track"', 'id="fill"', 'id="piece"', 'id="sceneSay"']
    .map(function (s) { return prog.indexOf(s); });
  order.forEach(function (pos, i) { assert.ok(pos >= 0, "missing " + i); });
  for (var i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], "order at " + i);
  assert.ok(/<div id="scene" class="scene" aria-hidden="true">/.test(prog));
  assert.ok(/<div id="piece" class="piece"/.test(prog));
  assert.ok(/id="sceneSay" class="scenesay"/.test(prog));
  var wrap = slice('class="barwrap"', 'id="sceneSay"');
  assert.ok(/class="track"[^>]*><div class="fill" id="fill"><\/div><\/div>/.test(wrap), "fill stays inside the track");
  assert.ok(wrap.indexOf('id="piece"') > wrap.indexOf('class="track"'), "piece after the track");
});

test("three figures as inline SVG with their props", function () {
  var scene = slice('id="scene"', 'class="barwrap"');
  var figs = scene.match(/<div class="fig [a-z]+">/g) || [];
  assert.deepStrictEqual(figs, ['<div class="fig inno">', '<div class="fig trai">', '<div class="fig det">']);
  assert.strictEqual((scene.match(/<svg /g) || []).length, 3);
  var inno = slice('class="fig inno"', 'class="fig trai"');
  var trai = slice('class="fig trai"', 'class="fig det"');
  var det = scene.slice(scene.indexOf('class="fig det"'));
  ["banana", "wave"].forEach(function (c) { assert.ok(new RegExp('class="[^"]*\\b' + c + '\\b').test(inno), "inno " + c); });
  ["knife", "cake", "note"].forEach(function (c) { assert.ok(new RegExp('class="[^"]*\\b' + c + '\\b').test(trai), "trai " + c); });
  assert.ok(/class="[^"]*\btape\b/.test(det), "det tape");
  assert.ok(/#3fb950|#2fa84f|green/i.test(inno), "innocent is green");
  assert.ok(/#e5484d|red/i.test(trai), "traitor is red");
  assert.ok(/#3b82f6|blue/i.test(det), "detective is blue");
});

test("style: figure size, reduced motion, stepped walk frames", function () {
  assert.ok(/--fig:\s*min\(2\.3vw,\s*4vh\)/.test(css));
  assert.ok(/@media \(prefers-reduced-motion: reduce\)/.test(css));
  assert.ok(/@keyframes[^{]+\{[\s\S]*?\}\s*\}/.test(css), "keyframes exist");
  assert.ok(/steps\(\d/.test(css), "walk frames use steps()");
  assert.ok(/var\(--fig\)/.test(css.replace(/--fig:[^;]+;/, "")), "the layout uses --fig");
});

test("style: state classes and every event and phase name of the plan", function () {
  ["\\.scene\\.walk", "\\.scene\\.stand", "\\.scene\\.look\\b", "look-pfeifen", "look-messer", "\\.scene\\.punch", "end-kuchen", "end-banane", "end-winken", "\\.scene\\.event"]
    .forEach(function (s) { assert.ok(new RegExp(s).test(css), s); });
  Object.keys(PHASES).forEach(function (ev) {
    assert.ok(css.indexOf("ev-" + ev) >= 0, "ev-" + ev);
    PHASES[ev].forEach(function (ph) { assert.ok(css.indexOf("ph-" + ph) >= 0, "ph-" + ph); });
  });
  assert.ok(/animation-play-state:\s*paused/.test(css), "frames pause while nothing moves");
});

test("style: over track, fill without transition, say line, detective and piece", function () {
  assert.ok(/\.track\.over\s*\{[^}]*overflow:\s*visible/.test(css));
  assert.ok(/\.fill\.ev\s*\{[^}]*transition:\s*none/.test(css));
  var say = css.match(/\.scenesay\s*\{[^}]*\}/);
  assert.ok(say, ".scenesay rule");
  assert.ok(/white-space:\s*nowrap/.test(say[0]) && /overflow:\s*hidden/.test(say[0]) && /text-overflow:\s*ellipsis/.test(say[0]));
  assert.ok(/\.det\s*\{[^}]*transition:[^;}]*1\.8s/.test(css), "detective walks over 1800 ms");
  assert.ok(/\.piece\b/.test(css) && /\.piece\.on\b/.test(css), "piece is shown by .on");
  assert.ok(/ph-fall[^{]*\.piece[^{]*\{[^}]*translateY/.test(css) || /\.piece[^{]*ph-fall/.test(css), "piece falls in ph-fall");
});

test("style: nothing the game browser (CEF 86) cannot do", function () {
  assert.ok(!/accent-color/.test(css));
  assert.ok(!/(^|[\s;{])inset\s*:/m.test(css));
  assert.ok(!/(^|[\s;{])(row-|column-)?gap\s*:/m.test(css));
});
