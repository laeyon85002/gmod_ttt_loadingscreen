"use strict";
var test = require("node:test");
var assert = require("node:assert");
var LANG = require("../lang.js");
var CONFIG = require("../config.js");

test("de and en have the same keys", function () {
  assert.deepStrictEqual(Object.keys(LANG.de).sort(), Object.keys(LANG.en).sort());
  assert.ok(Object.keys(LANG.de).length > 10);
});

test("no empty values and no values that equal their key", function () {
  ["de", "en"].forEach(function (l) {
    Object.keys(LANG[l]).forEach(function (k) {
      var v = LANG[l][k];
      assert.strictEqual(typeof v, "string", l + "." + k);
      assert.ok(v.replace(/\s/g, "").length > 0, l + "." + k + " is empty");
      assert.notStrictEqual(v, k);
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
  assert.ok(!/\b(fuer|ueber|Plaetze|Gruender|zurueck|waehrend)\b/.test(all));
});

test("config has what the page needs", function () {
  assert.ok(/^https:\/\//.test(CONFIG.serviceUrl));
  assert.ok(!/\/$/.test(CONFIG.serviceUrl));
  assert.ok(CONFIG.rules.length >= 5);
  assert.ok(CONFIG.slogan.length > 10);
  assert.ok(CONFIG.backgrounds.length >= 2);
  CONFIG.backgrounds.forEach(function (b) { assert.ok(/^img\/bg\/[\w.-]+\.jpg$/.test(b)); });
  Object.keys(CONFIG.staffGroups).forEach(function (g) {
    var key = "role_" + CONFIG.staffGroups[g];
    assert.ok(LANG.de[key] && LANG.en[key], "missing " + key);
  });
});
