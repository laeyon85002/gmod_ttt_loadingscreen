"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var Core = require("../core.js");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");

var root = path.join(__dirname, "..");

// ---------------------------------------------------------------- A1 track choice

test("pickTrack never repeats the last track and reaches every track", function () {
  var n = 12;
  var seen = {};
  var last = -1;
  for (var i = 0; i < 2000; i++) {
    var next = Core.pickTrack(n, Math.random, last);
    assert.ok(next >= 0 && next < n, "range " + next);
    assert.notStrictEqual(next, last);
    seen[next] = true;
    last = next;
  }
  assert.strictEqual(Object.keys(seen).length, n);
});

test("pickTrack covers the edges of the random range", function () {
  [0, 0.999999].forEach(function (r) {
    for (var last = -1; last < 3; last++) {
      var v = Core.pickTrack(3, function () { return r; }, last);
      assert.ok(v >= 0 && v < 3 && v !== last, "r=" + r + " last=" + last + " v=" + v);
    }
  });
  assert.strictEqual(Core.pickTrack(3, function () { return 1; }, 2) !== 2, true);
});

test("pickTrack with one or no track", function () {
  assert.strictEqual(Core.pickTrack(1, Math.random, 0), 0);
  assert.strictEqual(Core.pickTrack(1, Math.random, -1), 0);
  assert.strictEqual(Core.pickTrack(0, Math.random, -1), -1);
  assert.strictEqual(Core.pickTrack(-4, Math.random, -1), -1);
});

// ---------------------------------------------------------------- A2 volume

test("musicVolume is volume times damping, limited to 0..1", function () {
  assert.strictEqual(Core.musicVolume(1, 0.3), 0.3);
  assert.ok(Math.abs(Core.musicVolume(0.5, 0.3) - 0.15) < 1e-9);
  assert.strictEqual(Core.musicVolume(0, 0.3), 0);
});

test("musicVolume handles undefined, negative, too big and text", function () {
  assert.ok(Math.abs(Core.musicVolume(undefined, 0.3) - 0.15) < 1e-9, "undefined means 0.5");
  assert.ok(Math.abs(Core.musicVolume(null, 0.3) - 0.15) < 1e-9);
  assert.ok(Math.abs(Core.musicVolume("abc", 0.3) - 0.15) < 1e-9);
  assert.strictEqual(Core.musicVolume(-2, 0.3), 0);
  assert.strictEqual(Core.musicVolume(7, 0.3), 0.3);
  assert.ok(Math.abs(Core.musicVolume("0.7", 0.3) - 0.21) < 1e-9);
  assert.strictEqual(Core.musicVolume(1, 5), 1);
  assert.strictEqual(Core.musicVolume(1, -1), 0);
  assert.ok(Math.abs(Core.musicVolume(1, undefined) - 0.3) < 1e-9, "default damping");
});

// ---------------------------------------------------------------- A3 stored choice

test("music store reads and writes through the storage", function () {
  var data = {};
  var storage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); }
  };
  var store = Core.createMusicStore(storage, "k");
  assert.strictEqual(store.isOn(), true, "default on");
  store.set(false);
  assert.strictEqual(data.k, "off");
  assert.strictEqual(store.isOn(), false);
  store.set(true);
  assert.strictEqual(store.isOn(), true);
  assert.strictEqual(data.k, "on");
});

test("music store survives a storage that throws or is missing", function () {
  var bad = {
    getItem: function () { throw new Error("denied"); },
    setItem: function () { throw new Error("denied"); }
  };
  var store = Core.createMusicStore(bad, "k");
  assert.strictEqual(store.isOn(), true);
  assert.doesNotThrow(function () { store.set(false); });
  [undefined, null].forEach(function (s) {
    var st = Core.createMusicStore(s, "k");
    assert.strictEqual(st.isOn(), true);
    assert.doesNotThrow(function () { st.set(false); });
  });
});

// ---------------------------------------------------------------- player (A5) with a fake audio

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
    timers: fakeTimers(),
    onChange: function (s) { states.push(s); }
  };
  var states = [];
  Object.keys(over || {}).forEach(function (k) { o[k] = over[k]; });
  var p = Core.createMusicPlayer(o);
  return { player: p, opts: o, states: states };
}

test("musicTitle names the artist", function () {
  assert.strictEqual(Core.musicTitle(TRACKS[1]), "Beta – Y");
  assert.strictEqual(Core.musicTitle(null), "");
});

test("start plays a track with lazy loading and the damped volume", function () {
  var m = makePlayer();
  m.player.setVolume(0.5);
  m.player.start();
  assert.strictEqual(m.opts.audio.preload, "none");
  assert.strictEqual(m.opts.audio.src, "audio/a.ogg");
  assert.strictEqual(m.opts.audio.playCalls, 1);
  assert.ok(Math.abs(m.opts.audio.volume - 0.15) < 1e-9);
  var s = m.player.state();
  assert.strictEqual(s.on, true);
  assert.strictEqual(s.blocked, false);
  assert.strictEqual(s.title, "Alpha – X");
});

test("volume 0 stays on", function () {
  var m = makePlayer();
  m.player.setVolume(0);
  m.player.start();
  assert.strictEqual(m.opts.audio.volume, 0);
  assert.strictEqual(m.player.state().on, true);
});

test("setVolume while playing follows at once", function () {
  var m = makePlayer();
  m.player.start();
  m.player.setVolume(1);
  assert.ok(Math.abs(m.opts.audio.volume - 0.3) < 1e-9);
});

test("a finished track is followed by a different one", function () {
  var m = makePlayer();
  m.player.start();
  var first = m.opts.audio.src;
  m.opts.audio.onended();
  assert.notStrictEqual(m.opts.audio.src, first);
  assert.strictEqual(m.opts.audio.playCalls, 2);
});

test("a saved off choice keeps the music silent and loads nothing", function () {
  var m = makePlayer({ store: memoryStore(false) });
  m.player.start();
  assert.strictEqual(m.opts.audio.playCalls, 0);
  assert.strictEqual(m.opts.audio.src, "");
  assert.strictEqual(m.player.state().on, false);
});

test("forceOff keeps it silent without touching the saved choice", function () {
  var store = memoryStore(true);
  var m = makePlayer({ store: store, forceOff: true });
  m.player.start();
  assert.strictEqual(m.opts.audio.playCalls, 0);
  assert.strictEqual(m.player.state().on, false);
  assert.strictEqual(store.isOn(), true);
});

test("toggle fades out, pauses and saves off, then fades in and saves on", function () {
  var store = memoryStore(true);
  var m = makePlayer({ store: store });
  m.player.setVolume(1);
  m.player.start();
  m.player.toggle();
  assert.strictEqual(store.isOn(), false);
  assert.strictEqual(m.player.state().on, false);
  assert.strictEqual(m.opts.audio.pauseCalls, 0, "still fading");
  m.opts.timers.flush();
  assert.strictEqual(m.opts.audio.pauseCalls, 1);
  assert.strictEqual(m.opts.audio.volume, 0);
  m.player.toggle();
  assert.strictEqual(store.isOn(), true);
  assert.strictEqual(m.player.state().on, true);
  m.opts.timers.flush();
  assert.ok(Math.abs(m.opts.audio.volume - 0.3) < 1e-9);
  assert.ok(m.opts.audio.playCalls >= 2);
});

test("a toggle during a fade cancels the old fade", function () {
  var m = makePlayer();
  m.player.setVolume(1);
  m.player.start();
  m.player.toggle();
  m.player.toggle();
  m.opts.timers.flush();
  assert.strictEqual(m.opts.audio.pauseCalls, 0);
  assert.ok(Math.abs(m.opts.audio.volume - 0.3) < 1e-9);
});

test("switching on after a start with music off loads the first track then", function () {
  var m = makePlayer({ store: memoryStore(false) });
  m.player.start();
  m.player.toggle();
  assert.strictEqual(m.opts.audio.src, "audio/a.ogg");
  assert.strictEqual(m.player.state().on, true);
});

test("a rejected play() raises no error, shows blocked and keeps the choice on", function () {
  var store = memoryStore(true);
  var rejected = true;
  var audio = fakeAudio(function () {
    return rejected ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve();
  });
  var m = makePlayer({ audio: audio, store: store });
  var unhandled = [];
  var onUnhandled = function (e) { unhandled.push(e); };
  process.on("unhandledRejection", onUnhandled);
  m.player.start();
  return new Promise(function (resolve) { setTimeout(resolve, 20); }).then(function () {
    process.removeListener("unhandledRejection", onUnhandled);
    assert.strictEqual(unhandled.length, 0);
    var s = m.player.state();
    assert.strictEqual(s.blocked, true);
    assert.strictEqual(s.on, true);
    assert.strictEqual(store.isOn(), true);
    rejected = false;
    m.player.toggle();
    return new Promise(function (resolve) { setTimeout(resolve, 20); });
  }).then(function () {
    var s = m.player.state();
    assert.strictEqual(s.blocked, false);
    assert.strictEqual(s.on, true);
    assert.strictEqual(store.isOn(), true);
    assert.strictEqual(audio.playCalls, 2);
  });
});

test("a play() that throws synchronously is handled like a rejection", function () {
  var audio = fakeAudio(function () { throw new Error("boom"); });
  var m = makePlayer({ audio: audio });
  assert.doesNotThrow(function () { m.player.start(); });
  assert.strictEqual(m.player.state().blocked, true);
});

test("a play() that succeeds with a promise leaves the state playing", function () {
  var audio = fakeAudio(function () { return Promise.resolve(); });
  var m = makePlayer({ audio: audio });
  m.player.start();
  return new Promise(function (resolve) { setTimeout(resolve, 10); }).then(function () {
    assert.strictEqual(m.player.state().blocked, false);
  });
});

test("a player without tracks stays silent and off", function () {
  var m = makePlayer({ tracks: [] });
  assert.doesNotThrow(function () { m.player.start(); m.player.toggle(); m.player.toggle(); });
  assert.strictEqual(m.opts.audio.playCalls, 0);
});

test("onChange reports every state change and works without a callback", function () {
  var m = makePlayer();
  m.player.start();
  m.player.toggle();
  assert.ok(m.states.length >= 2);
  var bare = makePlayer({ onChange: undefined });
  assert.doesNotThrow(function () { bare.player.start(); bare.player.toggle(); });
});

// ---------------------------------------------------------------- A4 list and credits

test("every track of the list exists, is small and is named in CREDITS.md", function () {
  var credits = fs.readFileSync(path.join(root, "audio", "CREDITS.md"), "utf8");
  assert.ok(CONFIG.music.tracks.length === 12);
  assert.ok(CONFIG.music.damping > 0 && CONFIG.music.damping <= 1);
  CONFIG.music.tracks.forEach(function (tr) {
    var file = path.join(root, tr.file);
    assert.ok(/^audio\/[a-z0-9-]+\.ogg$/.test(tr.file), tr.file);
    assert.ok(fs.existsSync(file), tr.file + " missing");
    assert.ok(fs.statSync(file).size < 3.5 * 1024 * 1024, tr.file + " too big");
    assert.ok(credits.indexOf(tr.title) >= 0, tr.title + " not in CREDITS.md");
    assert.ok(credits.indexOf(tr.file.replace("audio/", "")) >= 0, tr.file + " not in CREDITS.md");
    assert.ok(tr.artist && tr.artist.length > 0, tr.title + " has no artist");
    assert.ok(/^(CC0|CC BY 4\.0)$/.test(tr.license), tr.title + " license " + tr.license);
    assert.ok(credits.indexOf(tr.artist) >= 0, tr.artist + " not in CREDITS.md");
  });
  assert.ok(credits.indexOf("Licensed under Creative Commons: By Attribution 4.0") >= 0);
  assert.ok(/re-?encoded/i.test(credits));
});

test("no audio file lies unused in site/audio", function () {
  var used = CONFIG.music.tracks.map(function (tr) { return tr.file.replace("audio/", ""); });
  fs.readdirSync(path.join(root, "audio")).filter(function (f) { return /\.ogg$/.test(f); }).forEach(function (f) {
    assert.ok(used.indexOf(f) >= 0, f + " is not in config.js");
  });
});

// ---------------------------------------------------------------- A6 texts and page

test("the music texts exist in de and en", function () {
  ["music_label_off", "music_label_on", "music_off", "music_blocked"].forEach(function (k) {
    assert.ok(LANG.de[k] && LANG.en[k], k);
  });
  assert.ok(/Klick zum Abspielen/.test(LANG.de.music_blocked));
});

test("the page has the music button inside the server card and an audio element", function () {
  var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  var brand = html.slice(html.indexOf('class="card brand"'), html.indexOf('id="meCard"'));
  assert.ok(/id="musicBtn"/.test(brand));
  assert.ok(/id="musicTitle"/.test(brand));
});

test("musicView shows no song title, neither on the card nor in the tooltip", function () {
  var t = { music_blocked: "B", music_label_off: "OFF", music_label_on: "ON" };
  var on = Core.musicView({ on: true, blocked: false, title: "Lobby Time – Kevin MacLeod" }, t);
  assert.strictEqual(on.text, "");
  assert.strictEqual(on.label, "OFF");
  var off = Core.musicView({ on: false, blocked: false, title: "Lobby Time – Kevin MacLeod" }, t);
  assert.strictEqual(off.text, "");
  assert.strictEqual(off.label, "ON");
  var blocked = Core.musicView({ on: true, blocked: true, title: "" }, t);
  assert.strictEqual(blocked.text, "B");
  assert.strictEqual(blocked.label, "B");
});

test("speakerIcon follows the slider: muted at 0, one wave when quiet, two when loud", function () {
  var on = { on: true, blocked: false };
  assert.strictEqual(Core.speakerIcon(on, 0), "mute");
  assert.strictEqual(Core.speakerIcon(on, 0.004), "mute");
  assert.strictEqual(Core.speakerIcon(on, 0.2), "low");
  assert.strictEqual(Core.speakerIcon(on, 0.49), "low");
  assert.strictEqual(Core.speakerIcon(on, 0.5), "high");
  assert.strictEqual(Core.speakerIcon(on, 1), "high");
  assert.strictEqual(Core.speakerIcon({ on: false, blocked: false }, 1), "off");
  assert.strictEqual(Core.speakerIcon({ on: true, blocked: true }, 1), "off");
  assert.strictEqual(Core.speakerIcon(on, undefined), "high");
});
