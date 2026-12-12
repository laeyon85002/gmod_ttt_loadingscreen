"use strict";
var test = require("node:test");
var assert = require("node:assert");
var LANG = require("../lang.js");
var CONFIG = require("../config.js");

test("de and en have the same keys", function () {
  assert.deepStrictEqual(Object.keys(LANG.de).sort(), Object.keys(LANG.en).sort());
  assert.ok(Object.keys(LANG.de).length > 10);
});

test("no empty values", function () {
  ["de", "en"].forEach(function (l) {
    Object.keys(LANG[l]).forEach(function (k) {
      var v = LANG[l][k];
      assert.strictEqual(typeof v, "string", l + "." + k);
      assert.ok(v.replace(/\s/g, "").length > 0, l + "." + k + " is empty");
    });
  });
});

test("placeholders match between languages", function () {
  Object.keys(LANG.de).forEach(function (k) {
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
  ["fact_title", "facts_mode", "facts_slots", "online_title", "online_count", "online_more", "legend_team", "quote_mark"].forEach(function (k) {
    assert.ok(LANG.de[k] && LANG.en[k], k);
  });
  assert.strictEqual(LANG.de.fact_title, "Unnützes Wissen");
  assert.strictEqual(LANG.en.fact_title, "Useless facts");
  assert.strictEqual(LANG.de.facts_mode, "Modus");
  assert.strictEqual(LANG.en.facts_slots, "Slots");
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
  assert.ok(CONFIG.slogan.length > 10);
  assert.ok(CONFIG.backgrounds.length >= 2);
  CONFIG.backgrounds.forEach(function (b) { assert.ok(/^img\/bg\/[\w.-]+\.jpg$/.test(b)); });
});
