"use strict";
var test = require("node:test");
var assert = require("node:assert");
var fs = require("node:fs");
var path = require("node:path");

var html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("script and stylesheet links carry the version suffix", function () {
  ["config.js", "lang.js", "core.js", "app.js"].forEach(function (f) {
    assert.ok(new RegExp('<script src="' + f.replace(".", "\\.") + '\\?v=020"></script>').test(html), f);
  });
  assert.ok(/<link rel="stylesheet" href="style\.css\?v=020">/.test(html));
});

test("the team card and the meta line are gone, the new cards exist in order", function () {
  assert.ok(!/id="teamCard"/.test(html));
  assert.ok(!/class="meta"/.test(html));
  assert.ok(!/ruleHeading|id="dots"/.test(html));
  var order = ["brand", "rolesCard", "meCard", "onlineCard", "factCard", "sayingCard"].map(function (id) {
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

test("spec 005: the roles card sits right below the server tile with heading, mode pill and group container", function () {
  var card = html.match(/<div class="card roles hide" id="rolesCard">[\s\S]*?<div id="roleGroups"><\/div>\s*<\/div>/);
  assert.ok(card, "card markup");
  assert.ok(/<h3><span data-i18n="roles_title"><\/span><span class="rolehead"><span class="modepill hide" id="modePill"><\/span><span class="rolepill more hide" id="roleMore"><\/span><\/span><\/h3>/.test(card[0]));
  var side = html.slice(html.indexOf('id="side"'));
  var ids = side.match(/<div class="card[^"]*" id="\w+"/g).map(function (m) { return /id="(\w+)"/.exec(m)[1]; });
  assert.deepStrictEqual(ids, ["brandCard", "rolesCard", "meCard", "onlineCard", "factCard", "sayingCard"]);
  assert.ok(html.indexOf('id="trollDlg"') > html.indexOf('id="sayingCard"'), "the prank dialog stays outside the column");
});

test("spec 005: the page writes role texts with textContent only and measures with getBoundingClientRect", function () {
  var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(app));
  var start = app.indexOf("function renderRoles(");
  assert.ok(start > 0, "renderRoles exists");
  var body = app.slice(start, app.indexOf("\n  }\n", start));
  assert.ok(/textContent/.test(body) && /setAttribute\("title"/.test(body));
  assert.ok(/getBoundingClientRect/.test(body));
  assert.ok(!/offsetWidth|clientWidth|offsetHeight/.test(body), "no rounded measures");
  assert.ok(/Core\.fitPills\(/.test(body) && /Core\.rolesView\(/.test(body));
  assert.ok(/style\.backgroundColor/.test(body) && /style\.color/.test(body));
  assert.ok(/\/v1\/roles/.test(app), "the roles are fetched from /v1/roles");
});

test("spec 005 S1: layout lets Core.planColumn decide: roles first, the online list keeps a row, the tile folds up only when short", function () {
  var app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  var start = app.indexOf("function layout()");
  var body = app.slice(start, app.indexOf("\n  }\n", start));
  assert.ok(/Core\.planColumn\(/.test(body), "the plan is the pure function");
  assert.ok(/renderRoles\(/.test(body) && /renderOnlineRows\(/.test(body));
  assert.ok(!/renderRoles\(1\)[\s\S]*renderOnlineRows\([^)]*\)[\s\S]*renderRoles\(2\)/.test(body), "no more roles first with a fixed one/two rows");
  assert.ok(/columnFits\(\)/.test(body), "columnFits decides about every plan step");
});

test("spec 005 S5: the pills have a thin light rim so dark colours stay visible on the dark card", function () {
  var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  var rule = css.match(/\.rolepill \{[^}]*\}/)[0];
  assert.ok(/box-shadow: inset 0 0 0 1px rgba\(255, 255, 255, \.18\)/.test(rule));
});

test("spec 005: the role pills and the groups have their CSS", function () {
  var css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8");
  ["\\.modepill", "\\.rolegrp", "\\.grpname", "\\.rolelist", "\\.rolepill", "\\.rolepill\\.more"].forEach(function (sel) {
    assert.ok(new RegExp(sel + " \\{").test(css), sel);
  });
  assert.ok(!/accent-color/.test(css));
  assert.ok(!/\bgap\s*:/.test(css), "no flex gap (Awesomium, CEF 86)");
  assert.ok(/\.rolelist \{[^}]*flex-wrap: wrap/.test(css));
});
