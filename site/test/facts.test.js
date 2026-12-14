"use strict";
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");
var LANG = require("../lang.js");
var CONFIG = require("../config.js");

var NB = " ";

function build(opts) {
  var lang = opts.lang || "de";
  return Core.buildFacts({ activity: opts.activity, facts: opts.facts, lang: lang, t: LANG[lang], config: CONFIG });
}

var stats = {
  firstDeaths: 37, deathsFall: 12, deathsDrown: 2, deathsBlast: 5, deathsCrowbar: 3, teamkills: 4,
  distanceM: 140250, favoriteWeapon: { class: "weapon_ttt_m16", name: "M16", hits: 312 }
};
var activity = { totalMinutes: 2520, lastSeen: "2026-12-09", days: [], stats: stats };
var facts = {
  totals: { players: 214, minutes: 386400, firstDeaths: 2210, deathsFall: 1204, deathsDrown: 88, deathsBlast: 431,
    deathsCrowbar: 157, teamkills: 302, distanceM: 9120000 },
  topMap: { month: "2026-12", name: "ttt_nuketown", displayName: "Nuketown", minutes: 9120 },
  topWeapon: { class: "weapon_ttt_m16", name: "M16", hits: 18800 }
};

// ---------------------------------------------------------------- mapTitle, formatNumber

test("mapTitle shows display name large and the technical name in brackets", function () {
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", "Talsperre"), { main: "Talsperre", tech: "(ttt_talsperre)" });
});

test("mapTitle without a usable display name derives one from the technical name (Leon 2026-12-14)", function () {
  var derived = { main: "Talsperre", tech: "(ttt_talsperre)" };
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", null), derived);
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", undefined), derived);
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", ""), derived);
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", "   "), derived);
  assert.deepStrictEqual(Core.mapTitle("ttt_talsperre", 5), derived);
  assert.deepStrictEqual(Core.mapTitle("ttt_testlab", null), { main: "Testlab", tech: "(ttt_testlab)" });
});

test("prettyMapName drops prefix and version endings and capitalises the words", function () {
  var cases = {
    ttt_testlab: "Testlab",
    ttt_clue_2018_b7: "Clue 2018",
    ttt_auskeld_v1_1: "Auskeld",
    ttt_kakariko_v4a: "Kakariko",
    ttt_community_pool_2017_b19: "Community Pool 2017",
    ttt_dust2: "Dust2",
    ttt_some_map_v2_final: "Some Map",
    "ttt2_rooftops-night_rc3": "Rooftops Night",
    gm_flatgrass: "Flatgrass",
    "TTT_Lego": "Lego"
  };
  Object.keys(cases).forEach(function (k) { assert.strictEqual(Core.prettyMapName(k), cases[k], k); });
  assert.strictEqual(Core.prettyMapName("ttt_"), "");
  assert.strictEqual(Core.prettyMapName(""), "");
  assert.strictEqual(Core.prettyMapName(null), "");
});

test("mapTitle without anything to derive shows only the technical name", function () {
  assert.deepStrictEqual(Core.mapTitle("ttt_", null), { main: "ttt_", tech: "" });
  assert.deepStrictEqual(Core.mapTitle("", null), { main: "", tech: "" });
});

test("mapTitle ignores case when display name equals the technical name", function () {
  assert.deepStrictEqual(Core.mapTitle("TTT_Talsperre", "ttt_talsperre"), { main: "Talsperre", tech: "(TTT_Talsperre)" });
});

test("mapSizeClass follows the main title", function () {
  var t = Core.mapTitle("ttt_some_really_long_map_name_v2_final", "Kurz");
  assert.strictEqual(Core.mapSizeClass(t.main), "");
});

test("formatNumber groups thousands per language", function () {
  assert.strictEqual(Core.formatNumber(0, "de"), "0");
  assert.strictEqual(Core.formatNumber(999, "de"), "999");
  assert.strictEqual(Core.formatNumber(1204, "de"), "1" + NB + "204");
  assert.strictEqual(Core.formatNumber(1000000, "de"), "1" + NB + "000" + NB + "000");
  assert.strictEqual(Core.formatNumber(0, "en"), "0");
  assert.strictEqual(Core.formatNumber(999, "en"), "999");
  assert.strictEqual(Core.formatNumber(1204, "en"), "1,204");
  assert.strictEqual(Core.formatNumber(1000000, "en"), "1,000,000");
});

// ---------------------------------------------------------------- buildFacts

test("buildFacts with all counters yields every kind of fact", function () {
  var list = build({ activity: activity, facts: facts });
  assert.strictEqual(list.length, 10 + 6 + 2 + 9);
  assert.strictEqual(new Set(list).size, list.length);
  list.forEach(function (s) { assert.ok(s.length > 10 && !/\{\w+\}/.test(s), s); });
});

test("buildFacts playtime conversions", function () {
  var list = build({ activity: activity });
  assert.ok(list.indexOf("Deine 42 h entsprechen 4 Mal Herr der Ringe (Extended). Eine Pinkelpause war nicht drin.") !== -1);
  assert.ok(list.indexOf("Eine Schnecke wäre in der Zeit 2 km weit gekommen. Sie hätte dabei weniger geschrien.") !== -1);
  assert.ok(list.indexOf("Dein Herz hat dabei etwa 176" + NB + "400 Mal geschlagen. In manchen Runden schlug es schneller.") !== -1);
  var en = build({ activity: activity, lang: "en" });
  assert.ok(en.indexOf("Your 42 h equal 4 runs of The Lord of the Rings (Extended). No bathroom break included.") !== -1);
});

test("buildFacts mishap counters", function () {
  var list = build({ activity: activity });
  assert.ok(list.indexOf("37 Mal als Erster gestorben. Respekt für die Konstanz.") !== -1);
  assert.ok(list.indexOf("12 Mal an der Schwerkraft gescheitert. Sie gewinnt immer.") !== -1);
  assert.ok(list.indexOf("2 Mal ertrunken. Schwimmen bleibt freiwillig.") !== -1);
  assert.ok(list.indexOf("5 Mal in die Luft geflogen. Meistens nicht freiwillig.") !== -1);
  assert.ok(list.indexOf("3 Mal von einer Brechstange erledigt. Gordon Freeman lässt grüßen.") !== -1);
  assert.ok(list.indexOf("4 Teamkills. Dein Team hat dich trotzdem lieb. Vermutlich.") !== -1);
  var en = build({ activity: activity, lang: "en" });
  assert.ok(en.indexOf("Lost to gravity 12 times. Gravity always wins.") !== -1);
});

test("buildFacts walking and favourite weapon", function () {
  var list = build({ activity: activity });
  assert.ok(list.indexOf("Du bist hier 140 km gelaufen. Das ist einmal von Hamburg nach Bremen.") !== -1);
  assert.ok(list.indexOf("Deine Lieblingswaffe ist M16. 312 Treffer, die Wände nicht mitgezählt.") !== -1);
  var en = build({ activity: activity, lang: "en" });
  assert.ok(en.indexOf("Your favourite weapon is M16. 312 hits, not counting the walls.") !== -1);
});

test("buildFacts walking in metres and without a matching route", function () {
  var a = { totalMinutes: 0, stats: { distanceM: 50 } };
  assert.deepStrictEqual(build({ activity: a }), ["Du bist hier 50 m gelaufen."]);
  var b = { totalMinutes: 0, stats: { distanceM: 812 } };
  assert.deepStrictEqual(build({ activity: b }), ["Du bist hier 812 m gelaufen. Das ist 7 Mal über ein Fußballfeld."]);
  assert.deepStrictEqual(build({ activity: a, lang: "en" }), ["You have walked 50 m here."]);
});

test("buildFacts server facts", function () {
  var list = build({ facts: facts });
  assert.strictEqual(list.length, 9);
  assert.ok(list.indexOf("Auf diesem Server starben schon 1" + NB + "204 Leute durch Fallschaden.") !== -1);
  assert.ok(list.indexOf("Auf diesem Server sind schon 88 Leute ertrunken.") !== -1);
  assert.ok(list.indexOf("Hier ist schon 431 Mal jemand in die Luft geflogen.") !== -1);
  assert.ok(list.indexOf("Die Brechstange hat hier schon 157 Leute erledigt.") !== -1);
  assert.ok(list.indexOf("Auf diesem Server gab es schon 302 Teamkills. Wir reden nicht darüber.") !== -1);
  assert.ok(list.indexOf("Zusammen sind hier schon 9" + NB + "120 km gelaufen worden.") !== -1);
  assert.ok(list.indexOf("Zusammen wurden hier schon 6" + NB + "440 Stunden gespielt.") !== -1);
  assert.ok(list.indexOf("Meistgespielte Map im Dezember: Nuketown.") !== -1);
  assert.ok(list.indexOf("Die beliebteste Waffe auf diesem Server: M16.") !== -1);
  var en = build({ facts: facts, lang: "en" });
  assert.ok(en.indexOf("1,204 people have died of fall damage on this server.") !== -1);
  assert.ok(en.indexOf("Most played map in December: Nuketown.") !== -1);
});

test("buildFacts top map without display name uses the technical name", function () {
  var f = { topMap: { month: "2026-12", name: "ttt_nuketown", displayName: null } };
  assert.deepStrictEqual(build({ facts: f }), ["Meistgespielte Map im Dezember: ttt_nuketown."]);
  f = { topMap: { month: "2026-01", name: "ttt_x", displayName: "" } };
  assert.deepStrictEqual(build({ facts: f }), ["Meistgespielte Map im Januar: ttt_x."]);
  assert.deepStrictEqual(build({ facts: f, lang: "en" }), ["Most played map in January: ttt_x."]);
  assert.deepStrictEqual(build({ facts: { topMap: null, topWeapon: null } }), []);
});

test("buildFacts weapon name falls back from page list to server name to class", function () {
  var f = { topWeapon: { class: "weapon_unknown_x", name: "Server Name", hits: 5 } };
  assert.deepStrictEqual(build({ facts: f }), ["Die beliebteste Waffe auf diesem Server: Server Name."]);
  f = { topWeapon: { class: "weapon_unknown_x", name: null, hits: 5 } };
  assert.deepStrictEqual(build({ facts: f }), ["Die beliebteste Waffe auf diesem Server: weapon_unknown_x."]);
  f = { topWeapon: { class: "weapon_zm_improvised", name: "crowbar_name", hits: 5 } };
  assert.deepStrictEqual(build({ facts: f }), ["Die beliebteste Waffe auf diesem Server: Brechstange."]);
  assert.deepStrictEqual(build({ facts: f, lang: "en" }), ["The most popular weapon on this server: Crowbar."]);
});

test("buildFacts without activity shows server facts only, without anything it is empty", function () {
  assert.strictEqual(build({ activity: null, facts: facts }).length, 9);
  assert.deepStrictEqual(build({ activity: null, facts: null }), []);
  assert.deepStrictEqual(build({}), []);
});

test("buildFacts omits zero values and values that round below one", function () {
  var a = { totalMinutes: 2, stats: { firstDeaths: 0, deathsFall: 0, deathsDrown: 0, deathsBlast: 0, deathsCrowbar: 0,
    teamkills: 0, distanceM: 0, favoriteWeapon: null } };
  var list = build({ activity: a });
  assert.deepStrictEqual(list, ["Dein Herz hat dabei etwa 140 Mal geschlagen. In manchen Runden schlug es schneller."]);
  var f = { totals: { players: 1, minutes: 20, firstDeaths: 0, deathsFall: 0, deathsDrown: 0, deathsBlast: 0,
    deathsCrowbar: 0, teamkills: 0, distanceM: 400 }, topMap: null, topWeapon: null };
  assert.deepStrictEqual(build({ facts: f }), []);
});

test("buildFacts counts invalid values as zero", function () {
  var a = { totalMinutes: "x", stats: { firstDeaths: "7", deathsFall: -3, deathsDrown: null, deathsBlast: NaN,
    deathsCrowbar: Infinity, teamkills: {}, distanceM: undefined,
    favoriteWeapon: { class: "weapon_ttt_m16", name: "M16", hits: -1 } } };
  assert.deepStrictEqual(build({ activity: a }), []);
  assert.deepStrictEqual(build({ activity: { totalMinutes: -5, stats: "no" }, facts: { totals: "no", topMap: 5, topWeapon: "x" } }), []);
  assert.deepStrictEqual(build({ activity: { totalMinutes: null }, facts: { topMap: { month: "bad", name: "ttt_x" } } }), []);
});

test("buildFacts uses the singular where the plural would sound wrong", function () {
  var one = { totalMinutes: 0, stats: { firstDeaths: 1, deathsFall: 1, deathsDrown: 1, deathsBlast: 1, deathsCrowbar: 1, teamkills: 1 } };
  var list = build({ activity: one });
  assert.ok(list.indexOf("Einmal als Erster gestorben. Respekt für die Konstanz.") !== -1);
  assert.ok(list.indexOf("Einmal an der Schwerkraft gescheitert. Sie gewinnt immer.") !== -1);
  assert.ok(list.indexOf("Einmal ertrunken. Schwimmen bleibt freiwillig.") !== -1);
  assert.ok(list.indexOf("Einmal in die Luft geflogen. Meistens nicht freiwillig.") !== -1);
  assert.ok(list.indexOf("Einmal von einer Brechstange erledigt. Gordon Freeman lässt grüßen.") !== -1);
  assert.ok(list.indexOf("Ein Teamkill. Dein Team hat dich trotzdem lieb. Vermutlich.") !== -1);
  var en = build({ activity: one, lang: "en" });
  assert.ok(en.indexOf("Died first once. Respect for the consistency.") !== -1);
  assert.ok(en.indexOf("One teamkill. Your team still loves you. Probably.") !== -1);
  var srv = build({ facts: { totals: { deathsFall: 1, deathsDrown: 1, deathsBlast: 1, deathsCrowbar: 1, teamkills: 1, minutes: 60, distanceM: 1000 } } });
  assert.ok(srv.indexOf("Auf diesem Server ist schon eine Person durch Fallschaden gestorben.") !== -1);
  assert.ok(srv.indexOf("Auf diesem Server gab es schon einen Teamkill. Wir reden nicht darüber.") !== -1);
  assert.ok(srv.indexOf("Zusammen wurde hier schon eine Stunde gespielt.") !== -1);
  var conv = build({ activity: { totalMinutes: 194 } });
  assert.ok(conv.indexOf("Du hättest einmal Titanic schauen können. Das Ende bleibt gleich.") !== -1);
});

test("buildFacts Apollo: share below 76 h, trips to the moon from 76 h", function () {
  function apollo(minutes, lang) {
    return build({ activity: { totalMinutes: minutes }, lang: lang }).filter(function (s) { return /Apollo/.test(s); });
  }
  assert.deepStrictEqual(apollo(3000), ["Apollo 11 brauchte 76 h bis zum Mond. Du hast 65 % davon geschafft, nur ohne Mond."]);
  assert.deepStrictEqual(apollo(4559), ["Apollo 11 brauchte 76 h bis zum Mond. Du hast 99 % davon geschafft, nur ohne Mond."]);
  assert.deepStrictEqual(apollo(4560), ["In der Zeit wärst du einmal zum Mond geflogen. Apollo 11 lässt grüßen."]);
  assert.deepStrictEqual(apollo(9120), ["In der Zeit wärst du 2 Mal zum Mond geflogen. Apollo 11 lässt grüßen."]);
  assert.deepStrictEqual(apollo(9120, "en"), ["In that time you could have flown to the moon 2 times. Apollo 11 says hi."]);
  assert.deepStrictEqual(apollo(10), []);
});

test("buildFacts shortens long map and weapon names to 32 characters", function () {
  var long = "Abcdefghij Abcdefghij Abcdefghij Abcdefghij";
  var f = { topMap: { month: "2026-12", name: "ttt_x", displayName: long }, topWeapon: { class: "weapon_x", name: long, hits: 3 } };
  var list = build({ facts: f });
  assert.strictEqual(list.length, 2);
  var short = long.slice(0, 31) + "…";
  assert.strictEqual(short.length, 32);
  assert.ok(list[0].indexOf(short + ".") !== -1 && list[0].indexOf(long) === -1);
  assert.ok(list[1].indexOf(short + ".") !== -1);
  var a = { stats: { favoriteWeapon: { class: "weapon_x", name: long, hits: 3 } } };
  assert.ok(build({ activity: a })[0].indexOf(short + ".") !== -1);
});

test("every fact stays within 140 characters with seven digit numbers and 32 character names", function () {
  var name = "Abcdefghij Abcdefghij Abcdefghij Abcdefghij";
  var big = 9999999;
  var a = { totalMinutes: big * 60, stats: { firstDeaths: big, deathsFall: big, deathsDrown: big, deathsBlast: big,
    deathsCrowbar: big, teamkills: big, distanceM: big * 1000, favoriteWeapon: { class: "weapon_x", name: name, hits: big } } };
  var f = { totals: { players: big, minutes: big * 60, firstDeaths: big, deathsFall: big, deathsDrown: big, deathsBlast: big,
    deathsCrowbar: big, teamkills: big, distanceM: big * 1000 },
    topMap: { month: "2026-09", name: "ttt_x", displayName: name }, topWeapon: { class: "weapon_x", name: name, hits: big } };
  ["de", "en"].forEach(function (lang) {
    var list = build({ activity: a, facts: f, lang: lang });
    assert.strictEqual(list.length, 27);
    list.forEach(function (s) { assert.ok(s.length <= 140, lang + " " + s.length + ": " + s); });
    var m = build({ activity: { totalMinutes: 3 * 60, stats: { distanceM: 150 } }, lang: lang });
    m.forEach(function (s) { assert.ok(s.length <= 140, s); });
  });
});

// ---------------------------------------------------------------- routePhrase, weaponLabel

test("routePhrase is empty below the shortest route", function () {
  assert.strictEqual(Core.routePhrase(0, CONFIG.routes, LANG.de), "");
  assert.strictEqual(Core.routePhrase(104, CONFIG.routes, LANG.de), "");
  assert.strictEqual(Core.routePhrase(-5, CONFIG.routes, LANG.de), "");
  assert.strictEqual(Core.routePhrase("x", CONFIG.routes, LANG.de), "");
  assert.strictEqual(Core.routePhrase(105, CONFIG.routes, LANG.de), "einmal über ein Fußballfeld");
});

test("routePhrase picks the longest route that fits", function () {
  assert.strictEqual(Core.routePhrase(140000, CONFIG.routes, LANG.de), "einmal von Hamburg nach Bremen");
  assert.strictEqual(Core.routePhrase(120000, CONFIG.routes, LANG.de), "einmal von Hamburg nach Bremen");
  assert.strictEqual(Core.routePhrase(290000, CONFIG.routes, LANG.de), "einmal von Berlin nach Hamburg");
  assert.strictEqual(Core.routePhrase(42195, CONFIG.routes, LANG.de), "einmal die Länge eines Marathons");
});

test("routePhrase adds half way back from 1.5 times and counts from twice", function () {
  assert.strictEqual(Core.routePhrase(179000, CONFIG.routes, LANG.de), "einmal von Hamburg nach Bremen");
  assert.strictEqual(Core.routePhrase(180000, CONFIG.routes, LANG.de), "einmal von Hamburg nach Bremen und halb zurück");
  assert.strictEqual(Core.routePhrase(239000, CONFIG.routes, LANG.de), "einmal von Hamburg nach Bremen und halb zurück");
  assert.strictEqual(Core.routePhrase(240000, CONFIG.routes, LANG.de), "2 Mal von Hamburg nach Bremen");
  assert.strictEqual(Core.routePhrase(240000, CONFIG.routes, LANG.en), "2 times from Hamburg to Bremen");
  assert.strictEqual(Core.routePhrase(180000, CONFIG.routes, LANG.en), "once from Hamburg to Bremen and half way back");
});

test("routePhrase around the Earth", function () {
  assert.strictEqual(Core.routePhrase(40075000, CONFIG.routes, LANG.de), "einmal um die Erde");
  assert.strictEqual(Core.routePhrase(80150000, CONFIG.routes, LANG.de), "2 Mal um die Erde");
  assert.strictEqual(Core.routePhrase(9999999000, CONFIG.routes, LANG.de), "249 Mal um die Erde");
});

test("weaponLabel: page list before server name before class name", function () {
  var names = CONFIG.weaponNames;
  assert.strictEqual(Core.weaponLabel("weapon_ttt_m16", "Server M16", "de", names), "M16");
  assert.strictEqual(Core.weaponLabel("weapon_zm_improvised", null, "de", names), "Brechstange");
  assert.strictEqual(Core.weaponLabel("weapon_zm_improvised", null, "en", names), "Crowbar");
  assert.strictEqual(Core.weaponLabel("weapon_other", "Server Name", "de", names), "Server Name");
  assert.strictEqual(Core.weaponLabel("weapon_other", "  ", "de", names), "weapon_other");
  assert.strictEqual(Core.weaponLabel("weapon_other", null, "en", names), "weapon_other");
  assert.strictEqual(Core.weaponLabel("constructor", null, "en", names), "constructor");
  assert.strictEqual(Core.weaponLabel("weapon_other", "x", "de", null), "x");
});

test("normalizeActivity passes the stats object on, or null", function () {
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5, stats: { teamkills: 2 } }).stats.teamkills, 2);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5 }).stats, null);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5, stats: "no" }).stats, null);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5, stats: [1] }).stats, null);
});
