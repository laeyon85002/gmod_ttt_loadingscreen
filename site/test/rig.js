"use strict";
// Shared helpers of the prank tests (not a test file): clocks, stand-in audio and storage, a music player on them.
var Core = require("../core.js");

function seq(values) {
  var i = 0;
  return function () { return values[i++ % values.length]; };
}

// A small deterministic random generator for property loops.
function lcg(seed) {
  var s = seed;
  return function () {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// Timers with a clock: advance(ms) runs everything that is due, in order.
function clockTimers() {
  var now = 0;
  var queue = [];
  var nextId = 1;
  return {
    set: function (fn, ms) { var id = nextId++; queue.push({ id: id, at: now + ms, fn: fn }); return id; },
    clear: function (id) { queue = queue.filter(function (q) { return q.id !== id; }); },
    now: function () { return now; },
    pending: function () { return queue.length; },
    advance: function (ms) {
      var end = now + ms;
      for (;;) {
        queue.sort(function (a, b) { return a.at - b.at || a.id - b.id; });
        if (!queue.length || queue[0].at > end) break;
        var q = queue.shift();
        now = q.at;
        q.fn();
      }
      now = end;
    }
  };
}

function fakeAudio() {
  return { src: "", volume: 1, preload: "", onended: null, onerror: null, onplaying: null, play: function () {}, pause: function () {} };
}

function memoryStorage(initial) {
  var data = {};
  Object.keys(initial || {}).forEach(function (k) { data[k] = initial[k]; });
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    data: data
  };
}

// damping defaults to 0.3 like the page; the GMod volume is 1 (so the damped base is the damping itself).
function makePlayer(storageInit, tracks, damping) {
  var storage = memoryStorage(storageInit);
  var timers = clockTimers();
  var audio = fakeAudio();
  var player = Core.createMusicPlayer({
    audio: audio,
    tracks: tracks || [
      { file: "a.ogg", title: "A", artist: "X", license: "CC0" },
      { file: "b.ogg", title: "B", artist: "X", license: "CC0" },
      { file: "c.ogg", title: "C", artist: "X", license: "CC0" }
    ],
    rnd: lcg(7),
    store: Core.createMusicStore(storage, "m"),
    volumeStore: Core.createVolumeStore(storage, "v"),
    damping: typeof damping === "number" ? damping : 0.3,
    fadeMs: 500,
    timers: timers
  });
  player.setVolume(1);
  return { player: player, audio: audio, storage: storage, timers: timers };
}

module.exports = { seq: seq, lcg: lcg, clockTimers: clockTimers, fakeAudio: fakeAudio, memoryStorage: memoryStorage, makePlayer: makePlayer };
