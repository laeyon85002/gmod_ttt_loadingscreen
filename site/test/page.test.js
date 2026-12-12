"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("script and stylesheet links carry the version suffix", function () {
  ["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) {
    assert.ok(new RegExp('<script src="' + f.replace(".", "\\.") + '\\?v=014"></script>').test(html), f);
  });
  assert.ok(/<link rel="stylesheet" href="style\.css\?v=014">/.test(html));
});

test("the team card and the meta line are gone, the new cards exist in order", function () {
  assert.ok(!/id="teamCard"/.test(html));
  assert.ok(!/class="meta"/.test(html));
  assert.ok(!/ruleHeading|id="dots"/.test(html));
  var order = ["brand", "meCard", "onlineCard", "factCard", "sayingCard"].map(function (id) {
    return html.search(new RegExp('(id="' + id + '"|class="card ' + id + '")'));
  });
  order.forEach(function (pos, i) { assert.ok(pos >= 0, "card " + i); });
  for (var i = 1; i < order.length; i++) assert.ok(order[i] > order[i - 1], "order at " + i);
  assert.ok(/id="mapMain"/.test(html) && /id="mapTech"/.test(html));
});

test("the server tile has no mode pill; the sound pill sits in the header row of the name (variant B)", function () {
  assert.ok(!/id="facts"|id="metaMode"|id="mode"|id="metaSlots"|id="slots"|id="factsSep"|facts_slots/.test(html));
  var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(!/metaSlots|factsSep|haveSlots|haveMode|\$\("mode"\)|"metaMode"|\$\("facts"\)/.test(app));
  assert.ok(/online_count/.test(app), "the x / max count of the online card stays");
  var head = html.match(/<div class="head">[\s\S]*?<div class="sub">/)[0];
  assert.ok(/id="brandName"/.test(head) && /id="soundChip"/.test(head), "pill and name share the header row");
  ["volume", "troll", "musicBtn"].forEach(function (id) {
    assert.ok(new RegExp('id="' + id + '"').test(head.slice(head.indexOf('id="soundChip"'))), id + " inside the pill");
  });
  assert.ok(html.indexOf('id="slogan"') > html.indexOf('<div class="sub">'), "the slogan sits below the header row");
  assert.ok(!/class="soundchip"|class="volbox"/.test(html));
});

test("the sound pill is a box in the flow, not absolutely placed", function () {
  var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  var rule = css.match(/\.soundpill \{[^}]*\}/)[0];
  assert.ok(/display: flex/.test(rule) && !/position:\s*absolute/.test(rule));
  assert.ok(!/\.soundchip|\.volbox|\.facts/.test(css));
});
