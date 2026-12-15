"use strict";
var test = require("node:test");
var assert = require("node:assert");
var CONFIG = require("../config.js");
var LANG = require("../lang.js");

var OLD_SAYINGS = [
  "Melons are delicious.",
  "Why is he dancing?",
  "Elevators, stairs and doorbusters.",
  "Wtf happened to..?",
  "Omg, what are you doing Micha..?"
];

test("config has 88 sayings, each with German and English text", function () {
  assert.strictEqual(CONFIG.sayings.length, 88);
  CONFIG.sayings.forEach(function (s, i) {
    assert.strictEqual(typeof s.de, "string", "de " + i);
    assert.strictEqual(typeof s.en, "string", "en " + i);
    assert.ok(s.de.replace(/\s/g, "").length > 0, "de " + i);
    assert.ok(s.en.replace(/\s/g, "").length > 0, "en " + i);
  });
});

test("the five old sayings stay word for word and equal in both languages", function () {
  OLD_SAYINGS.forEach(function (text) {
    var found = CONFIG.sayings.filter(function (s) { return s.de === text && s.en === text; });
    assert.strictEqual(found.length, 1, text);
  });
});

test("no saying appears twice", function () {
  ["de", "en"].forEach(function (l) {
    var texts = CONFIG.sayings.map(function (s) { return s[l]; });
    assert.strictEqual(new Set(texts).size, texts.length, l);
  });
});

test("the 83 new sayings (14 earlier, 69 for spec 011) are German and English texts, not copies", function () {
  var fresh = CONFIG.sayings.filter(function (s) { return OLD_SAYINGS.indexOf(s.de) === -1; });
  assert.strictEqual(fresh.length, 83);
  fresh.forEach(function (s) { assert.notStrictEqual(s.de, s.en); });
  assert.ok(CONFIG.sayings.some(function (s) { return s.de === "GMod lädt gerade ein paar Gigabyte. Genug Zeit für ein Alibi."; }));
  assert.ok(CONFIG.sayings.some(function (s) { return s.en === "There are no accidents in TTT. Only bad excuses."; }));
});

test("no saying mentions a role that does not run on the server", function () {
  var de = ["Jester", "Swapper", "Infiziert\\w*", "Nekromant\\w*", "Spion\\w*", "Drunk", "Amnesiac", "Vampir\\w*", "Serienkiller\\w*", "Medic", "Survivalist", "Sniffer", "Pirat\\w*", "Clown\\w*", "Marker"];
  var en = ["jester", "swapper", "infected", "necromancer", "spy", "drunk", "amnesiac", "vampire", "serial killer", "medic", "survivalist", "sniffer", "pirate", "clown", "marker"];
  function re(list) { return new RegExp("(^|[^A-Za-zÄÖÜäöüß])(" + list.join("|") + ")(?![A-Za-zÄÖÜäöüß])", "i"); }
  var reDe = re(de);
  var reEn = re(en);
  CONFIG.sayings.forEach(function (s) {
    assert.ok(!reDe.test(s.de), s.de);
    assert.ok(!reEn.test(s.en), s.en);
  });
});

test("every saying stays within 105 characters (one spec 011 saying has 102)", function () {
  CONFIG.sayings.forEach(function (s) {
    assert.ok(s.de.length <= 105, s.de);
    assert.ok(s.en.length <= 105, s.en);
  });
});

test("ten playtime conversions with positive factors and texts", function () {
  assert.strictEqual(CONFIG.playtimeFacts.length, 10);
  CONFIG.playtimeFacts.forEach(function (p) {
    var factor = p.minutes || p.kmPerHour || p.perMinute;
    assert.ok(factor > 0, p.key);
    assert.ok(LANG.de["fact_" + p.key] && LANG.en["fact_" + p.key], "text for " + p.key);
  });
  assert.ok(LANG.de.fact_apollo_moon && LANG.en.fact_apollo_moon);
});

test("eight routes with positive lengths, ascending, and texts", function () {
  assert.strictEqual(CONFIG.routes.length, 8);
  var last = 0;
  CONFIG.routes.forEach(function (r) {
    assert.ok(r.meters > last, r.key);
    last = r.meters;
    assert.ok(LANG.de["route_" + r.key] && LANG.en["route_" + r.key], "text for " + r.key);
  });
  assert.strictEqual(CONFIG.routes[0].meters, 105);
  assert.strictEqual(CONFIG.routes[7].meters, 40075000);
});

test("timings and limits from the plan", function () {
  assert.strictEqual(CONFIG.onlineMax, 20);
  assert.strictEqual(CONFIG.sayingMs, 6000);
  assert.strictEqual(CONFIG.factMs, 7000);
  assert.strictEqual(CONFIG.fadeTextMs, 400);
});

test("removed settings are gone", function () {
  assert.strictEqual(CONFIG.rules, undefined);
  assert.strictEqual(CONFIG.staffGroups, undefined);
  assert.strictEqual(CONFIG.ruleMs, undefined);
});

test("weapon names of the standard weapons exist in both languages", function () {
  var names = CONFIG.weaponNames;
  ["weapon_zm_improvised", "weapon_ttt_m16", "weapon_zm_revolver", "weapon_ttt_glock", "weapon_zm_mac10",
    "weapon_zm_shotgun", "weapon_zm_rifle", "weapon_zm_sledge", "weapon_ttt_knife", "weapon_ttt_c4"].forEach(function (c) {
    assert.ok(names[c] && names[c].de && names[c].en, c);
  });
});

test("spec 005: gamemodeNames is gone, roleBase lists the base roles in order", function () {
  assert.strictEqual(CONFIG.gamemodeNames, undefined);
  assert.deepStrictEqual(CONFIG.roleBase, ["innocent", "detective", "traitor"]);
});
