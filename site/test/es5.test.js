"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var root = path.join(__dirname, "..");

function strip(src) {
  // remove block comments, line comments, then string literals (crude but enough for this code base)
  src = src.replace(/\/\*[\s\S]*?\*\//g, "");
  src = src.replace(/(^|[^:\\])\/\/.*$/gm, "$1");
  src = src.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  src = src.replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
  return src;
}

var rules = [
  ["arrow function", /=>/],
  ["let", /\blet\b/],
  ["const", /\bconst\b/],
  ["template literal", /`/],
  ["optional chaining", /\?\.(?!\d)/],
  ["nullish coalescing", /\?\?/],
  ["class", /\bclass\s+\w/],
  ["spread/rest", /\.\.\./],
  ["for-of", /\bfor\s*\([^)]*\bof\b/]
];

fs.readdirSync(root).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
  test("site/" + f + " is ES5", function () {
    var code = strip(fs.readFileSync(path.join(root, f), "utf8"));
    rules.forEach(function (r) {
      assert.ok(!r[1].test(code), f + " uses " + r[0]);
    });
  });
});

test("style.css avoids inset and aspect-ratio", function () {
  var css = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(!/(^|[\s;{])inset\s*:/m.test(css));
  assert.ok(!/aspect-ratio/.test(css));
  assert.ok(!/:(is|where)\(/.test(css));
});

test("app.js never assigns innerHTML, outerHTML or insertAdjacentHTML", function () {
  var code = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(code));
});
