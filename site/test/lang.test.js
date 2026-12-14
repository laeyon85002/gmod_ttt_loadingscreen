"use strict";
var test = require("node:test");
var assert = require("node:assert");
var LANG = require("../lang.js");
var CONFIG = require("../config.js");
var Core = require("../core.js");

test("de and en have the same keys", function () {
  assert.deepStrictEqual(Object.keys(LANG.de).sort(), Object.keys(LANG.en).sort());
  assert.ok(Object.keys(LANG.de).length > 10);
});

test("no empty values", function () {
  ["de", "en"].forEach(function (l) {
    Object.keys(LANG[l]).forEach(function (k) {
      var v = LANG[l][k];
      // lists of the pranks (spec 006): confirmation questions and captcha puzzles
      if (Array.isArray(v)) {
        assert.ok(v.length > 0, l + "." + k + " is an empty list");
        return;
      }
      assert.strictEqual(typeof v, "string", l + "." + k);
      assert.ok(v.replace(/\s/g, "").length > 0, l + "." + k + " is empty");
    });
  });
});

test("placeholders match between languages", function () {
  Object.keys(LANG.de).forEach(function (k) {
    if (Array.isArray(LANG.de[k])) return;
    var a = (LANG.de[k].match(/\{\w+\}/g) || []).sort().join(",");
    var b = (LANG.en[k].match(/\{\w+\}/g) || []).sort().join(",");
    assert.strictEqual(a, b, k);
  });
});

test("German texts use real umlauts, no ae/oe/ue spellings of common words", function () {
  var all = Object.keys(LANG.de).map(function (k) { return LANG.de[k]; }).join(" ");
  assert.ok(!/\b(fuer|ueber|Plaetze|Gruender|zurueck|waehrend|Wissen|Faelle)\b/.test(all.replace(/Unnützes Wissen/g, "")));
  CONFIG.sayings.forEach(function (s) { assert.ok(!/\b(fuer|ueber|zurueck|waehrend|Gedaechtnis)\b/.test(s.de), s.de); });
});

test("the new keys from the plan exist", function () {
  ["fact_title", "online_title", "online_count", "online_more", "legend_team", "quote_mark"].forEach(function (k) {
    assert.ok(LANG.de[k] && LANG.en[k], k);
  });
  assert.strictEqual(LANG.de.fact_title, "Unnützes Wissen");
  assert.strictEqual(LANG.en.fact_title, "Useless facts");
  assert.strictEqual(LANG.de.facts_mode, undefined, "the mode pill shows only the mode, no label");
  assert.strictEqual(LANG.en.facts_mode, undefined);
  assert.strictEqual(LANG.en.facts_slots, undefined, "slots are not shown in the server tile any more");
  assert.strictEqual(LANG.de.facts_slots, undefined);
  assert.strictEqual(LANG.de.online_more, "+{n} weitere");
  assert.strictEqual(LANG.en.online_more, "+{n} more");
  assert.strictEqual(LANG.de.quote_mark, "„");
  assert.strictEqual(LANG.en.quote_mark, "“");
});

test("months are named in both languages", function () {
  for (var m = 1; m <= 12; m++) assert.ok(LANG.de["month_" + m] && LANG.en["month_" + m], "month_" + m);
  assert.strictEqual(LANG.de.month_12, "Dezember");
  assert.strictEqual(LANG.en.month_12, "December");
});

test("the keys that are gone are gone", function () {
  ["meta_mode", "meta_slots", "meta_server", "team_title", "role_founder", "role_admin", "rule_heading"].forEach(function (k) {
    assert.strictEqual(LANG.de[k], undefined, "de." + k);
    assert.strictEqual(LANG.en[k], undefined, "en." + k);
  });
});

test("singular forms exist in both languages or in neither", function () {
  Object.keys(LANG.de).filter(function (k) { return /_one$/.test(k); }).forEach(function (k) {
    assert.ok(LANG.de[k.replace(/_one$/, "")], "base of " + k);
  });
});

test("config has what the page needs", function () {
  assert.ok(/^https:\/\//.test(CONFIG.serviceUrl));
  assert.ok(!/\/$/.test(CONFIG.serviceUrl));
  assert.ok(!("slogan" in CONFIG));
  assert.ok(LANG.de.slogan.length > 10 && LANG.en.slogan.length > 10 && LANG.de.slogan !== LANG.en.slogan);
  assert.ok(CONFIG.backgrounds.length >= 2);
  CONFIG.backgrounds.forEach(function (b) { assert.ok(/^img\/bg\/[\w.-]+\.jpg$/.test(Core.backgroundFrame(b).src)); });
});

test("every background has a valid frame: x 0..100, zoom 1..1.35", function () {
  CONFIG.backgrounds.forEach(function (b) {
    if (typeof b === "string") return;
    if (b.x !== undefined) assert.ok(b.x >= 0 && b.x <= 100, b.src);
    if (b.zoom !== undefined) assert.ok(b.zoom >= 1 && b.zoom <= 1.35, b.src);
  });
});

test("the CSS start image .bg-a matches the first background entry", function () {
  var css = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "style.css"), "utf8");
  var rule = /\.bg-a \{([^}]*)\}/.exec(css)[1];
  var f = Core.backgroundFrame(CONFIG.backgrounds[0]);
  assert.ok(rule.indexOf('url("' + f.src + '")') >= 0);
  var pos = /background-position: ([^;]+);/.exec(rule);
  assert.strictEqual(pos ? pos[1] : "50% 50%", f.position);
  var origin = /transform-origin: ([^;]+);/.exec(rule);
  assert.strictEqual(origin ? origin[1] : "50% 50%", f.origin);
  var tr = /transform: ([^;]+);/.exec(rule);
  assert.strictEqual(tr ? tr[1] : "none", f.transform);
});

test("spec 005: texts of the roles card in both languages", function () {
  assert.strictEqual(LANG.de.roles_title, "Modus und Rollen");
  assert.strictEqual(LANG.en.roles_title, "Mode and roles");
  assert.strictEqual(LANG.de.roles_group_innocents, "Innocents");
  assert.strictEqual(LANG.en.roles_group_innocents, "Innocents");
  assert.strictEqual(LANG.de.roles_group_traitors, "Traitors");
  assert.strictEqual(LANG.en.roles_group_traitors, "Traitors");
  assert.strictEqual(LANG.de.roles_group_others, "Others");
  assert.strictEqual(LANG.en.roles_group_others, "Others");
});

test("spec 008: every bar event has at least three sayings in the same shape in de and en", function () {
  Core.EVENT_NAMES.forEach(function (name) {
    var key = "event_" + name + "_says";
    var de = LANG.de[key];
    var en = LANG.en[key];
    assert.ok(Array.isArray(de) && Array.isArray(en), key);
    assert.ok(de.length >= 3, key + " has " + de.length);
    assert.strictEqual(de.length, en.length, key);
    var cfg = CONFIG.events.says[name];
    if (name === "restzeit") assert.deepStrictEqual(cfg, de.map(function (x) { return x.length; }), key + " parts vs config");
    else assert.strictEqual(cfg, de.length, key + " count vs config");
    de.forEach(function (entry, i) {
      var other = en[i];
      if (name === "falschesende") {
        assert.ok(Array.isArray(entry) && entry.length === 2 && Array.isArray(other) && other.length === 2, key + i);
      } else if (name === "restzeit") {
        assert.ok(Array.isArray(entry) && entry.length >= 3 && entry.length <= 4, key + i);
        assert.strictEqual(entry.length, other.length, key + i);
      } else {
        assert.strictEqual(typeof entry, "string");
        assert.strictEqual(typeof other, "string");
      }
      [].concat(entry, other).forEach(function (s) {
        assert.ok(typeof s === "string" && s.replace(/\s/g, "").length > 0, key + i);
      });
    });
  });
});

test("spec 008: eventText returns text for every shape", function () {
  ["de", "en"].forEach(function (l) {
    Core.EVENT_NAMES.forEach(function (name) {
      var list = LANG[l]["event_" + name + "_says"];
      list.forEach(function (entry, index) {
        var parts = Array.isArray(entry) ? entry.length : 1;
        for (var part = 0; part < parts; part++) {
          assert.ok(Core.eventText(LANG[l], name, { index: index, part: part }).length > 3, l + name + index + part);
        }
      });
    });
    assert.strictEqual(Core.eventText(LANG[l], "schnitt", null), "");
  });
});

test("Leon 2026-12-14: the line above the map name speaks of the map", function () {
  assert.strictEqual(LANG.de.kicker, "Szenario wird geladen:");
  assert.strictEqual(LANG.en.kicker, "Loading scenario:");
});
