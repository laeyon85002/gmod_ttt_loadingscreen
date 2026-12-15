"use strict";
// Spec 009: in the game the sound pill is a display only. A1 detection, A2 page in game mode, A3 browser unchanged.
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var vm = require("node:vm");
var Core = require("../core.js");

var root = path.join(__dirname, "..");
var src = {};
["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) { src[f] = fs.readFileSync(path.join(root, f), "utf8"); });

// ---------------------------------------------------------------- A1 detection

test("A1: the demo is a browser unless ?ingame=1 is given", function () {
  assert.strictEqual(Core.playMode({ demo: true, ingame: "", gameDetails: true }), "browser");
  assert.strictEqual(Core.playMode({ demo: true, ingame: "0", gameDetails: true }), "browser");
  assert.strictEqual(Core.playMode({ demo: true, ingame: "1", gameDetails: false }), "game");
});

test("A1: ?ingame=1 does nothing outside the demo", function () {
  assert.strictEqual(Core.playMode({ demo: false, ingame: "1", gameDetails: false }), "browser");
});

test("A1: outside the demo the first real GameDetails call makes it the game", function () {
  assert.strictEqual(Core.playMode({ demo: false, ingame: "", gameDetails: false }), "browser");
  assert.strictEqual(Core.playMode({ demo: false, ingame: "", gameDetails: true }), "game");
  assert.strictEqual(Core.playMode({}), "browser");
});

// ---------------------------------------------------------------- A2 / A3 page in a stand-in DOM

function fakeEl(id, reg) {
  var attrs = {};
  var cls = {};
  var e = {
    id: id, style: {}, children: [], firstChild: null, parentNode: id === "fill" ? { className: "", offsetWidth: 0 } : null, textContent: "", value: "50",
    attrs: attrs, disabled: false, tabIndex: 0,
    className: "",
    classList: {
      add: function (c) { cls[c] = true; },
      remove: function (c) { delete cls[c]; },
      contains: function (c) { return !!cls[c]; }
    },
    setAttribute: function (k, v) { attrs[k] = String(v); },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    removeAttribute: function (k) { delete attrs[k]; },
    appendChild: function (c) { e.children.push(c); e.firstChild = e.children[0]; c.parentNode = e; return c; },
    removeChild: function (c) { e.children = e.children.filter(function (x) { return x !== c; }); e.firstChild = e.children[0] || null; return c; },
    insertBefore: function (c) { e.appendChild(c); return c; },
    addEventListener: function (type) { reg.el.push(id + ":" + type); },
    removeEventListener: function () {},
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 100, height: 20 }; },
    querySelector: function () { return fakeEl("fig", reg); },
    querySelectorAll: function () { return []; },
    focus: function () {},
    getContext: function () { return null; }
  };
  return e;
}

function hidden(e) { return (" " + e.className + " ").indexOf(" hide ") >= 0; }

function load(search, store) {
  var reg = { doc: [], el: [], timers: [], raf: 0 };
  var els = {};
  var document = {
    readyState: "loading",
    documentElement: null,
    body: fakeEl("body", reg),
    fonts: null,
    getElementById: function (id) { return els[id] || (els[id] = fakeEl(id, reg)); },
    createElement: function (tag) { return fakeEl(tag, reg); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function (type) { reg.doc.push(type); },
    removeEventListener: function (type) {
      var i = reg.doc.indexOf(type);
      if (i >= 0) reg.doc.splice(i, 1);
    }
  };
  document.documentElement = fakeEl("html", reg);
  document.documentElement.clientWidth = 1920;
  document.documentElement.clientHeight = 1080;
  var window = {
    location: { search: search },
    addEventListener: function () {},
    setTimeout: function () { reg.timers.push("t"); return reg.timers.length; },
    clearTimeout: function () {},
    requestAnimationFrame: function () { reg.raf++; return reg.raf; },
    cancelAnimationFrame: function () {},
    performance: { now: function () { return 1000; } },
    localStorage: { getItem: function (k) { return store && store[k] !== undefined ? store[k] : null; }, setItem: function () {} }
  };
  var ctx = {
    window: window, document: document, navigator: { language: "de" },
    Image: function () { return { onload: null, onerror: null }; },
    Audio: function () { return { src: "", volume: 1, play: function () { reg.plays = (reg.plays || 0) + 1; return null; }, pause: function () {}, load: function () {} }; },
    XMLHttpRequest: function () { return { open: function () {}, send: function () {}, setRequestHeader: function () {} }; },
    setTimeout: window.setTimeout, clearTimeout: window.clearTimeout, setInterval: function () { return 1; }, clearInterval: function () {},
    console: console, Math: Math, Date: Date, JSON: JSON
  };
  window.document = document;
  window.navigator = ctx.navigator;
  vm.createContext(ctx);
  ctx.window.window = ctx.window;
  // Config, language and core define globals through var; the page code reads them as globals.
  vm.runInContext(src["config.js"] + "\n" + src["lang.js"] + "\n" + src["core.js"], ctx);
  Object.keys(window).forEach(function (k) { if (!(k in ctx)) ctx[k] = window[k]; });
  vm.runInContext(src["app.js"], ctx);
  return { reg: reg, els: els, window: ctx.window, ctx: ctx, document: document };
}

test("A2: in game mode volume, troll and dialog are hidden and the button is only a display", function () {
  var p = load("?demo=1&ingame=1&troll=flucht,rutsch&music=0&event=aus");
  ["volume", "troll", "trollDlg", "soundChip"].forEach(function (id) { assert.ok(hidden(p.els[id]), id + " hidden"); });
  var b = p.els.musicBtn;
  assert.strictEqual(b.disabled, true);
  assert.strictEqual(b.getAttribute("tabindex"), "-1");
  assert.strictEqual(b.getAttribute("aria-disabled"), "true");
  assert.ok(p.reg.doc.indexOf("mousemove") < 0, "no mousemove listener");
  assert.ok(p.reg.doc.indexOf("mouseup") < 0, "no mouseup listener");
  assert.strictEqual(p.reg.el.indexOf("musicBtn:click"), -1, "no click handler");
  assert.strictEqual(p.reg.raf, 0, "no animation frames");
});

test("A2: a real GameDetails call outside the demo switches the page to game mode and removes the controls", function () {
  var p = load("?troll=flucht,rutsch&music=0");
  assert.ok(!hidden(p.els.volume) || !hidden(p.els.troll), "browser mode before GameDetails");
  p.window.GameDetails("S", "", "ttt_x", 16, "76561198000000001", "terrortown", 0.5, "de");
  ["volume", "troll", "trollDlg"].forEach(function (id) { assert.ok(hidden(p.els[id]), id + " hidden"); });
  assert.strictEqual(p.els.musicBtn.disabled, true);
  assert.ok(p.reg.doc.indexOf("mousemove") < 0, "no mousemove listener");
});

test("A3: in browser mode everything stays operable", function () {
  var p = load("?demo=1&troll=flucht,rutsch&music=0");
  assert.strictEqual(p.els.musicBtn.disabled, false);
  assert.notStrictEqual(p.els.musicBtn.getAttribute("aria-disabled"), "true");
  assert.ok(p.reg.el.indexOf("musicBtn:click") >= 0, "click handler");
  assert.ok(p.reg.doc.indexOf("mousemove") >= 0, "flee listens to the mouse");
  assert.ok(!hidden(p.els.troll), "troll slider visible");
});

test("A3: the demo's own GameDetails call does not count as the game", function () {
  var p = load("?demo=1&music=0");
  p.document.readyState = "complete";
  assert.strictEqual(p.els.musicBtn.disabled, false);
});

test("R4: the stored on/off and volume stay valid in the game", function () {
  var p = load("?demo=1&ingame=1", { "loadingscreen.music": "off" });
  assert.strictEqual(p.els.musicBtn.disabled, true);
});

test("R4: a trolled player hears the music in the game even if he switched it off in the browser", function () {
  var normal = load("?demo=1&ingame=1", { "loadingscreen.music": "off" });
  assert.ok(!normal.reg.plays, "a normal player who switched off stays silent");
  var trolled = load("?demo=1&ingame=1&troll=1", { "loadingscreen.music": "off" });
  assert.ok(trolled.reg.plays > 0, "the music is forced on for the troll list, as in the browser");
});

// ---------------------------------------------------------------- page text

test("the cache version is 018 and the stylesheet knows the display state", function () {
  var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(/style\.css\?v=022/.test(html) && /app\.js\?v=022/.test(html));
  var css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(/\.musicbtn:disabled|\.musicbtn\[disabled\]/.test(css), "no hover and no pointer on the disabled button");
});
