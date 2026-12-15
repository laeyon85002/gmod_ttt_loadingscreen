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
    assert.ok(html.indexOf('<script src="' + f + '?v=024"></script>') >= 0, f);
  });
  assert.ok(html.indexOf('<link rel="stylesheet" href="style.css?v=024">') >= 0);
  assert.ok(!/\?v=020/.test(html));
});

test("the scene track, the say line and the piece exist in the order of the plan", function () {
  var prog = slice('<div class="prog">', '<div class="side"');
  var order = ['id="scene"', 'class="barwrap"', 'class="track"', 'id="fill"', 'id="piece"', 'id="sceneSay"', 'class="top"', 'id="pct"', 'class="stat"']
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
  ["knife", "note"].forEach(function (c) { assert.ok(new RegExp('class="[^"]*\\b' + c + '\\b').test(trai), "trai " + c); });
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
  ["\\.scene\\.walk", "\\.scene\\.stand", "\\.scene\\.look\\b", "look-pfeifen", "look-messer", "\\.scene\\.punch", "end-pfeifen", "end-banane", "end-winken", "\\.scene\\.event"]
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
  assert.ok(/ph-fall[^{]*\.piece[^{]*\{[^}]*piecefall/.test(css), "piece falls in ph-fall");
});

// ---- Verdrahtung in app.js (Quelltextpruefung; das Verhalten im Browser misst B-T6)
var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");

function fnBody(src, name) {
  var start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, "function " + name);
  var open = src.indexOf("{", start);
  var depth = 0;
  for (var i = open; i < src.length; i++) {
    if (src.charAt(i) === "{") depth++;
    else if (src.charAt(i) === "}" && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error("unbalanced " + name);
}

test("renderBar replaces renderProgress, runs on performance.now and drives runner, scene and layout", function () {
  assert.ok(!/renderProgress/.test(app));
  var body = fnBody(app, "renderBar");
  ["runner.tick(", "scene.update(", "Core.sceneLayout(", "Core.eventText(", "v.active", "s.nextAt", "trollBusy()", "resetBarScene("]
    .forEach(function (s) { assert.ok(body.indexOf(s) >= 0, s); });
  assert.ok(!/\bDate\b/.test(body), "no Date in renderBar");
  assert.ok(/window\.performance\.now\(\)/.test(app));
  assert.ok(/punched:\s*lastScene\.state === "punch"/.test(body));
});

test("the page reads the demo parameters only through Core.sceneDemo and counts loads through beginLoad", function () {
  assert.ok(/Core\.sceneDemo\(demo, query\)/.test(app));
  assert.ok(!/query\.(event|ende|pct|eventAt)\b/.test(app));
  assert.ok(/Core\.beginLoad\(/.test(app) && /Core\.createEventStore\(/.test(app));
  assert.ok(/onStart:\s*load\.started/.test(app) && /freezeAt:\s*demoScene\.eventAt/.test(app) && /forced:\s*demoScene\.event/.test(app));
  assert.ok(/end:\s*demoScene\.end/.test(app));
});

test("barFrame ends in renderBar, the troll busy test and the scene reset exist", function () {
  assert.ok(/renderBar\(/.test(fnBody(app, "barFrame")));
  assert.ok(/button !== null && button\.barIdle\(\) >= 0/.test(fnBody(app, "trollBusy")));
  var reset = fnBody(app, "resetBarScene");
  assert.ok(/stopSceneClock\(\)/.test(reset));
  var clock = fnBody(app, "stopSceneClock");
  assert.ok(/cancelAnimationFrame/.test(clock) && /clearTimeout/.test(clock));
  assert.ok(/#piece|"piece"|pieceEl/.test(reset));
});

test("resetBarScene runs when the event is done and on every demo restart, before beginLoad", function () {
  assert.ok(/state === "done"[^}]*resetBarScene\(/.test(fnBody(app, "renderBar")));
  var restart = app.slice(app.indexOf("function restart()"));
  restart = restart.slice(0, restart.indexOf("setInterval"));
  assert.ok(restart.indexOf("resetBarScene(") >= 0 && restart.indexOf("startLoad(") > restart.indexOf("resetBarScene("));
});

test("the flee keeps off the scene and the say line; the game keeps scene and event running", function () {
  var locked = fnBody(app, "lockedRects");
  assert.ok(locked.indexOf('$("scene")') >= 0 && locked.indexOf('$("sceneSay")') >= 0);
  var game = fnBody(app, "enterGame");
  assert.ok(!/resetBarScene|sceneTimer|sceneRaf/.test(game), "enterGame leaves the scene timers alone");
});

test("the demo run: client info holds 4 s, a fixed pct stops the run", function () {
  var demoFn = app.slice(app.indexOf("function playDemo()"));
  assert.ok(/demoScene\.pct !== null/.test(demoFn));
  assert.ok(/Sending client info/.test(demoFn));
});

test("style: nothing the game browser (CEF 86) cannot do", function () {
  assert.ok(!/accent-color/.test(css));
  assert.ok(!/(^|[\s;{])inset\s*:/m.test(css));
  assert.ok(!/(^|[\s;{])(row-|column-)?gap\s*:/m.test(css));
});

test("Leon 2026-12-14: the figures walk right on the bar, no gap between track and bar", function () {
  var rule = /\.barwrap\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, ".barwrap rule");
  var m = /margin-top:\s*([^;]+);/.exec(rule[1]);
  assert.ok(!m || /^0(px|vh)?$/.test(m[1].trim()), "no margin between the figure track and the bar: " + (m && m[1]));
});

test("B4: the legs only run while walking or in an event phase with movement, not in look, punch or the troll pause", function () {
  var rules = css.match(/[^{}]*\.l1[^{}]*\{[^}]*animation-play-state:\s*running[^}]*\}/g) || [];
  assert.ok(rules.length > 0, "a running rule exists");
  rules.forEach(function (r) {
    assert.ok(!/\.scene\.look\b/.test(r) && !/\.scene\.punch\b/.test(r), "look/punch must not run the legs: " + r);
  });
  assert.ok(/\.scene\.ph-pause[^{]*\.l1[^{]*\{[^}]*animation-play-state:\s*paused/.test(css), "the pause stops the legs");
});

test("B2: the piece falls as a keyframe animation, not as a transition from display none", function () {
  assert.ok(/@keyframes\s+piecefall\s*\{[\s\S]*?opacity[\s\S]*?\}\s*\}/i.test(css), "keyframes piecefall");
  var fall = /\.scene\.ev-schnitt\.ph-fall[^{]*\.piece[^{]*\{([^}]*)\}/.exec(css);
  assert.ok(fall, "ph-fall rule for the piece");
  assert.ok(/animation:[^;]*piecefall/i.test(fall[1]), "fall uses the animation");
  assert.ok(/forwards|both/.test(fall[1]), "the end state stays");
});
