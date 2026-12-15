"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
var config = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8");
var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");

function fnBody(src, name) {
  var start = src.indexOf("function " + name + "(");
  assert.ok(start >= 0, "function " + name);
  var open = src.indexOf("{", start);
  var depth = 0;
  for (var i = open; i < src.length; i++) {
    if (src.charAt(i) === "{") depth++;
    else if (src.charAt(i) === "}" && --depth === 0) return src.slice(open, i + 1);
  }
  throw new Error("unclosed " + name);
}

test("spec 012: makeRotator has no timer, so the text never changes by time", function () {
  var body = fnBody(app, "makeRotator");
  assert.ok(!/setInterval|setTimeout/.test(body));
});

test("spec 012: the rotator is created without a period and the periods are gone from the config", function () {
  assert.ok(/makeRotator\(\$\("saying"\)\)/.test(app) && /makeRotator\(\$\("fact"\)\)/.test(app));
  assert.ok(!/sayingMs|factMs|fadeTextMs/.test(app + config));
});

test("spec 012: the fade-out rule for saying and fact is gone", function () {
  assert.ok(!/\.fact p\.out|\.saying b\.out/.test(css));
});
