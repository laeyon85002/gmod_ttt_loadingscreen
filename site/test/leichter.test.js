"use strict";
// Spec 013: lighter page. Backgrounds at most 150 KB and 1920 px wide, slower rotation, bar grows by transform.
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");
var CONFIG = require("../config.js");
var Core = require("../core.js");

var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");

// Width of a JPEG from its start-of-frame header, no dependency.
function jpegWidth(buf) {
  var i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    var m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return buf.readUInt16BE(i + 7);
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return -1;
}

// Three very detailed images would need quality below 40 at 150 KB; Leon allowed 250 KB for them (2026-12-15).
var LARGER = ["gmod-collection.jpg", "wallpapercave-22.jpg", "wallpapercave-33.jpg"];

test("every background is at most 150 KB (three named ones 250 KB) and 1920 px wide", function () {
  CONFIG.backgrounds.forEach(function (b) {
    var file = path.join(__dirname, "..", Core.backgroundFrame(b).src);
    var buf = fs.readFileSync(file);
    var limit = LARGER.indexOf(path.basename(file)) >= 0 ? 250 : 150;
    assert.ok(buf.length <= limit * 1024, file + " " + buf.length + " bytes");
    var w = jpegWidth(buf);
    assert.ok(w > 0 && w <= 1920, file + " width " + w);
  });
});

test("background rotates every 20 seconds", function () {
  assert.strictEqual(CONFIG.backgroundMs, 20000);
});

test("the bar fill animates transform, not width", function () {
  var rule = css.match(/\n\.fill\s*\{[^}]*\}/);
  assert.ok(rule, ".fill rule");
  assert.ok(!/transition:[^;]*width/.test(rule[0]), "no width transition");
  assert.ok(/transition:\s*transform/.test(rule[0]), "transform transition");
  assert.ok(/transform-origin:\s*left/.test(rule[0]), "origin left");
  assert.ok(/will-change:\s*transform/.test(rule[0]), "will-change");
});
