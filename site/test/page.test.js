"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("script and stylesheet links carry the version suffix", function () {
  ["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) {
    assert.ok(new RegExp('<script src="' + f.replace(".", "\\.") + '\\?v=011"></script>').test(html), f);
  });
  assert.ok(/<link rel="stylesheet" href="style\.css\?v=011">/.test(html));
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

test("the server tile shows only the mode, no slots and no separator", function () {
  assert.ok(/id="metaMode"/.test(html));
  assert.ok(!/id="metaSlots"|id="slots"|id="factsSep"|facts_slots/.test(html));
  var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(!/metaSlots|factsSep|haveSlots/.test(app));
  assert.ok(/online_count/.test(app), "the x / max count of the online card stays");
});
