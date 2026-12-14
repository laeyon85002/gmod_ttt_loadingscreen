"use strict";
// Spec 008, review B3/B7: behaviour of the page wiring (renderBar, frame loop, timers, restart, troll pause) in a stand-in DOM
// with a controllable clock. requestAnimationFrame and setTimeout are queues that the test runs by advancing the clock.
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");

var root = path.join(__dirname, "..");
var src = {};
["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) { src[f] = fs.readFileSync(path.join(root, f), "utf8"); });

function fakeEl(id, h) {
  var attrs = {};
  var cls = {};
  var e = {
    id: id, style: {}, children: [], childNodes: [], firstChild: null, parentNode: id === "fill" ? { className: "", offsetWidth: 0 } : null,
    textContent: "", value: "50", attrs: attrs, disabled: false, tabIndex: 0, className: "", offsetWidth: 0,
    classList: {
      add: function (c) { cls[c] = true; },
      remove: function (c) { delete cls[c]; },
      contains: function (c) { return !!cls[c]; }
    },
    setAttribute: function (k, v) { attrs[k] = String(v); },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute: function (k) { delete attrs[k]; },
    appendChild: function (c) { e.children.push(c); e.childNodes = e.children; e.firstChild = e.children[0]; c.parentNode = e; return c; },
    removeChild: function (c) { e.children = e.children.filter(function (x) { return x !== c; }); e.childNodes = e.children; e.firstChild = e.children[0] || null; return c; },
    insertBefore: function (c) { e.appendChild(c); return c; },
    addEventListener: function (type, fn) { h.on[id + ":" + type] = fn; },
    removeEventListener: function () {},
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 100, height: 20 }; },
    querySelector: function () { return fakeEl("fig", h); },
    querySelectorAll: function () { return []; },
    focus: function () {},
    getContext: function () { return null; }
  };
  return e;
}

// opts: search, random (value of Math.random), ready (document complete)
function boot(search, random) {
  var h = { on: {}, now: 1000, rafId: 0, raf: {}, rafCalls: 0, timerId: 0, timers: {}, intervals: [], els: {} };
  var document = {
    readyState: "complete", documentElement: null, body: fakeEl("body", h), fonts: null,
    getElementById: function (id) { return h.els[id] || (h.els[id] = fakeEl(id, h)); },
    createElement: function (tag) { return fakeEl(tag, h); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
    removeEventListener: function () {}
  };
  document.documentElement = fakeEl("html", h);
  document.documentElement.clientWidth = 1920;
  document.documentElement.clientHeight = 1080;
  function setT(fn, ms) {
    var id = ++h.timerId;
    h.timers[id] = { at: h.now + (ms || 0), fn: fn };
    return id;
  }
  var window = {
    location: { search: search },
    getComputedStyle: function () { return { getPropertyValue: function () { return ""; } }; },
    addEventListener: function () {},
    setTimeout: setT,
    clearTimeout: function (id) { delete h.timers[id]; },
    requestAnimationFrame: function (cb) { h.rafCalls++; var id = ++h.rafId; h.raf[id] = cb; return id; },
    cancelAnimationFrame: function (id) { delete h.raf[id]; },
    performance: { now: function () { return h.now; } },
    localStorage: { getItem: function () { return null; }, setItem: function () {} }
  };
  var fixedMath = Object.create(Math);
  fixedMath.random = function () { return random; };
  var ctx = {
    window: window, document: document, navigator: { language: "de" },
    Image: function () { return { onload: null, onerror: null }; },
    Audio: function () { return { src: "", volume: 1, play: function () { return null; }, pause: function () {}, load: function () {} }; },
    XMLHttpRequest: function () { return { open: function () {}, send: function () {}, setRequestHeader: function () {} }; },
    setTimeout: setT, clearTimeout: window.clearTimeout,
    setInterval: function (fn, ms) { h.intervals.push({ fn: fn, ms: ms }); return h.intervals.length; }, clearInterval: function () {},
    console: console, Math: fixedMath, Date: Date, JSON: JSON
  };
  window.document = document;
  window.navigator = ctx.navigator;
  vm.createContext(ctx);
  ctx.window.window = ctx.window;
  vm.runInContext(src["config.js"] + "\n" + src["lang.js"] + "\n" + src["core.js"], ctx);
  Object.keys(window).forEach(function (k) { if (!(k in ctx)) ctx[k] = window[k]; });
  vm.runInContext(src["app.js"], ctx);
  h.ctx = ctx;
  h.pendingRaf = function () { return Object.keys(h.raf).length; };
  h.cls = function () { return h.els.scene.className; };
  // Moves the clock by ms and runs what is due: the timers first, then all frame callbacks that are queued.
  h.advance = function (ms) {
    h.now += ms;
    Object.keys(h.timers).forEach(function (id) {
      var t = h.timers[id];
      if (t && t.at <= h.now) {
        delete h.timers[id];
        t.fn();
      }
    });
    var cbs = h.raf;
    h.raf = {};
    Object.keys(cbs).forEach(function (id) { cbs[id](h.now); });
  };
  h.run = function (ms, step) {
    for (var t = 0; t < ms; t += step) h.advance(step);
  };
  return h;
}

var DEMO = "?demo=1&music=0&pct=40&event=rueckwaerts";

test("B3: an event runs on the frame loop and ends at done: no frame after it, classes and fill cleaned", function () {
  var h = boot(DEMO, 0.5);
  assert.strictEqual(h.pendingRaf(), 1, "the event starts the frame loop");
  assert.ok(/ev-rueckwaerts/.test(h.cls()), h.cls());
  assert.strictEqual(h.els.fill.className, "fill ev");
  h.run(1000, 16);
  assert.ok(h.pendingRaf() === 1 && /ev-rueckwaerts/.test(h.cls()), "still running after 1 s: " + h.cls());
  h.run(6000, 16);
  assert.strictEqual(h.pendingRaf(), 0, "no frame loop after the event");
  assert.ok(!/ev-|event/.test(h.cls()), "event classes gone: " + h.cls());
  assert.strictEqual(h.els.fill.className, "fill");
  assert.strictEqual(h.els.piece.className, "piece");
  var calls = h.rafCalls;
  h.run(8000, 16);
  assert.strictEqual(h.rafCalls, calls, "no frame is requested after done");
  assert.strictEqual(h.els.pct.textContent, "40 %");
});

test("B3: the frame loop of the schnitt event ends with its piece taken off the page", function () {
  var h = boot("?demo=1&music=0&pct=40&event=schnitt", 0.5);
  var sawPiece = false;
  for (var i = 0; i < 400; i++) {
    h.advance(16);
    if (/piece on/.test(h.els.piece.className)) sawPiece = true;
  }
  assert.ok(sawPiece, "the piece was shown");
  assert.strictEqual(h.els.piece.className, "piece");
  assert.strictEqual(h.pendingRaf(), 0);
});

test("B3: the troll pause stops the frame loop and the event goes on at the same place", function () {
  var h = boot(DEMO + "&troll=laden", 0.5);
  h.run(500, 16);
  assert.ok(/ev-rueckwaerts ph-down/.test(h.cls()), h.cls());
  var click = h.on["musicBtn:click"];
  assert.ok(click, "the prank button is wired");
  click();
  h.advance(16);
  assert.ok(/ph-pause/.test(h.cls()), "the bar of the prank pauses the scene: " + h.cls());
  for (var i = 0; i < 6000 && /ph-pause/.test(h.cls()); i++) h.advance(50);
  assert.ok(!/ph-pause/.test(h.cls()), "the pause is over: " + h.cls());
  assert.ok(/ev-rueckwaerts ph-down/.test(h.cls()), "the event goes on where it stood, not done: " + h.cls());
  assert.ok(h.pendingRaf() <= 1);
  h.run(8000, 16);
  assert.strictEqual(h.pendingRaf(), 0, "the event ended in the end");
  assert.ok(!/ev-/.test(h.cls()));
});

test("B3: a restart of the demo leaves exactly one frame or timer of the scene behind", function () {
  var h = boot("?demo=1&music=0&event=rueckwaerts", 0.5);
  var run = h.intervals.filter(function (i) { return i.ms === 250; });
  assert.strictEqual(run.length, 1, "the demo run is an interval");
  var tick = run[0].fn;
  var restarted = false;
  var maxRaf = 0;
  for (var i = 0; i < 400 && !restarted; i++) {
    h.advance(250);
    tick();
    maxRaf = Math.max(maxRaf, h.pendingRaf());
    if (h.els.status.textContent === h.ctx.LANG.de.status_waiting) {
      if (i > 60) restarted = true;
    }
  }
  assert.ok(restarted, "the demo came round to its restart");
  assert.ok(h.pendingRaf() <= 1, "at most one frame loop after the restart, got " + h.pendingRaf());
  assert.ok(maxRaf <= 1, "never two frame loops at once, got " + maxRaf);
  assert.ok(/ev-rueckwaerts/.test(h.cls()), "the event runs again: " + h.cls());
});

test("B7: in the game an event uses frames only until done", function () {
  var h = boot("?demo=1&ingame=1&music=0&pct=40", 0);
  assert.strictEqual(h.pendingRaf(), 1, "the forced random starts an event");
  h.run(7000, 16);
  assert.strictEqual(h.pendingRaf(), 0, "no frame after the event");
  var calls = h.rafCalls;
  h.run(8000, 50);
  assert.strictEqual(h.rafCalls, calls, "no frame loop later");
});

test("B7: in the game without an event no frame is ever requested", function () {
  var h = boot("?demo=1&ingame=1&music=0&pct=40", 0.99);
  assert.strictEqual(h.rafCalls, 0);
  h.run(10000, 50);
  assert.strictEqual(h.rafCalls, 0);
});
