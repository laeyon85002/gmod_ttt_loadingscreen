"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var Core = require("../core.js");
var CONFIG = require("../config.js");

var root = path.join(__dirname, "..");

// Review findings of spec 003 (waiting music).

function fakeAudio(playResult) {
  var a = {
    src: "", volume: 1, preload: "", playCalls: 0, pauseCalls: 0, onended: null, onerror: null, onplaying: null,
    play: function () {
      a.playCalls++;
      return playResult ? playResult() : undefined;
    },
    pause: function () { a.pauseCalls++; }
  };
  return a;
}

function fakeTimers() {
  var queue = [];
  return {
    set: function (fn) { queue.push(fn); return queue.length; },
    clear: function () { queue = []; },
    flush: function () {
      var guard = 0;
      while (queue.length && guard++ < 100) queue.shift()();
    }
  };
}

var TRACKS = [
  { file: "audio/a.ogg", title: "Alpha", artist: "X", license: "CC0" },
  { file: "audio/b.ogg", title: "Beta", artist: "Y", license: "CC BY 4.0" },
  { file: "audio/c.ogg", title: "Gamma", artist: "Z", license: "CC0" }
];

function memoryStore(on) {
  var v = on;
  return { isOn: function () { return v; }, set: function (x) { v = x; } };
}

function makePlayer(over) {
  var o = {
    audio: fakeAudio(),
    tracks: TRACKS,
    rnd: function () { return 0; },
    store: memoryStore(true),
    damping: 0.3,
    fadeMs: 500,
    timers: fakeTimers()
  };
  Object.keys(over || {}).forEach(function (k) { o[k] = over[k]; });
  return { player: Core.createMusicPlayer(o), opts: o };
}

function rejecting(name) {
  return fakeAudio(function () {
    var e = new Error(name);
    e.name = name;
    return Promise.reject(e);
  });
}

function later() {
  return new Promise(function (resolve) { setTimeout(resolve, 20); });
}

test("finding 2: a load error while on moves to the next track and is not blocked", function () {
  var m = makePlayer();
  m.player.start();
  m.opts.audio.onerror();
  assert.strictEqual(m.opts.audio.src, "audio/b.ogg");
  assert.strictEqual(m.opts.audio.playCalls, 2);
  assert.strictEqual(m.player.state().blocked, false);
  assert.strictEqual(m.player.state().on, true);
});

test("finding 2: a load error while off is ignored", function () {
  var m = makePlayer({ store: memoryStore(false) });
  m.player.start();
  m.opts.audio.onerror();
  assert.strictEqual(m.opts.audio.playCalls, 0);
});

test("finding 2: when every track fails in a row the music stops and shows off", function () {
  var store = memoryStore(true);
  var m = makePlayer({ store: store });
  m.player.start();
  m.opts.audio.onerror();
  m.opts.audio.onerror();
  m.opts.audio.onerror();
  assert.strictEqual(m.opts.audio.playCalls, 3, "no loop");
  assert.strictEqual(m.player.state().on, false);
  assert.strictEqual(m.player.state().blocked, false);
  assert.strictEqual(store.isOn(), true, "a failure does not save off");
  m.opts.audio.onerror();
  assert.strictEqual(m.opts.audio.playCalls, 3);
});

test("finding 2: a track that plays resets the failure count", function () {
  var m = makePlayer();
  m.player.start();
  for (var i = 0; i < 5; i++) {
    m.opts.audio.onerror();
    m.opts.audio.onplaying();
  }
  assert.strictEqual(m.player.state().on, true);
  assert.strictEqual(m.opts.audio.playCalls, 6);
});

test("finding 2: after a total failure the next click tries again", function () {
  var m = makePlayer();
  m.player.start();
  m.opts.audio.onerror();
  m.opts.audio.onerror();
  m.opts.audio.onerror();
  var calls = m.opts.audio.playCalls;
  m.player.toggle();
  assert.strictEqual(m.player.state().on, true);
  assert.strictEqual(m.opts.audio.playCalls, calls + 1);
});

test("finding 2: NotAllowedError is blocked, NotSupportedError and AbortError are not", function () {
  var m = makePlayer({ audio: rejecting("NotAllowedError") });
  m.player.start();
  var n = makePlayer({ audio: rejecting("NotSupportedError") });
  n.player.start();
  var q = makePlayer({ audio: rejecting("AbortError") });
  q.player.start();
  return later().then(function () {
    assert.strictEqual(m.player.state().blocked, true);
    assert.strictEqual(n.player.state().blocked, false);
    assert.strictEqual(n.player.state().on, true);
    assert.strictEqual(q.player.state().blocked, false);
  });
});

test("finding 3: a track ending during the fade-out does not break the next click", function () {
  var m = makePlayer();
  m.player.start();
  var first = m.opts.audio.src;
  m.player.toggle();
  m.opts.audio.onended();
  m.player.toggle();
  assert.strictEqual(m.player.state().on, true);
  assert.strictEqual(m.opts.audio.playCalls, 2);
  assert.notStrictEqual(m.opts.audio.src, first);
});

test("finding 3: a track ending after the fade-out starts a new track on the next click", function () {
  var m = makePlayer();
  m.player.start();
  var first = m.opts.audio.src;
  m.player.toggle();
  m.opts.timers.flush();
  m.opts.audio.onended();
  m.player.toggle();
  assert.strictEqual(m.opts.audio.playCalls, 2);
  assert.notStrictEqual(m.opts.audio.src, first);
});

test("finding 5: the fade reads its target from the current volume at every step", function () {
  var m = makePlayer();
  m.player.setVolume(0.5);
  m.player.start();
  m.player.toggle();
  m.opts.timers.flush();
  m.player.toggle();
  m.player.setVolume(1);
  m.opts.timers.flush();
  assert.ok(Math.abs(m.opts.audio.volume - 0.3) < 1e-9, "volume " + m.opts.audio.volume);
});

test("finding 6: with forceOff a click never writes the saved choice", function () {
  var writes = 0;
  var store = { isOn: function () { return true; }, set: function () { writes++; } };
  var m = makePlayer({ store: store, forceOff: true });
  m.player.start();
  m.player.toggle();
  m.opts.timers.flush();
  m.player.toggle();
  assert.strictEqual(writes, 0);
  assert.strictEqual(m.player.state().on, false);
});

test("finding 7: .brandtext keeps a gap to the music button", function () {
  var css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(/\.brandtext\s*\{[^}]*padding-right:\s*[\d.]+vw/.test(css));
});

test("finding 8: title, artist and license of every track match its row in CREDITS.md", function () {
  var credits = fs.readFileSync(path.join(root, "audio", "CREDITS.md"), "utf8").split("\n");
  CONFIG.music.tracks.forEach(function (tr) {
    var name = tr.file.replace("audio/", "");
    var row = credits.filter(function (l) { return l.indexOf("| " + name + " |") === 0; });
    assert.strictEqual(row.length, 1, name + " row");
    var cells = row[0].split("|").map(function (c) { return c.trim(); });
    assert.strictEqual(cells[2], tr.title, name + " title");
    assert.strictEqual(cells[3], tr.artist, name + " artist");
    var lic = tr.license === "CC0" ? /^CC0 1\.0,/ : /^CC BY 4\.0,/;
    assert.ok(lic.test(cells[5]), name + " license " + cells[5]);
  });
});

test("finding 4: every ?v= suffix in index.html is the same", function () {
  var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  var versions = html.match(/\?v=[0-9]+/g) || [];
  assert.ok(versions.length >= 5);
  versions.forEach(function (v) { assert.strictEqual(v, versions[0]); });
});
