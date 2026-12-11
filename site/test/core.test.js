"use strict";
var test = require("node:test");
var assert = require("node:assert");
var Core = require("../core.js");

function progress(steps) {
  var p = Core.createProgress();
  for (var i = 0; i < steps.length; i++) {
    var s = steps[i];
    if (s[0] === "total") p.setTotal(s[1]);
    if (s[0] === "needed") p.setNeeded(s[1]);
    if (s[0] === "status") p.setStatus(s[1]);
  }
  return p.value();
}

test("progress starts at 0", function () {
  assert.strictEqual(Core.createProgress().value(), 0);
});

test("progress follows files with SetFilesTotal", function () {
  assert.strictEqual(progress([["total", 100], ["needed", 100]]), 0);
  assert.strictEqual(progress([["total", 100], ["needed", 50]]), 40);
  assert.strictEqual(progress([["total", 100], ["needed", 0]]), 80);
});

test("progress without SetFilesTotal uses the first needed value as total", function () {
  assert.strictEqual(progress([["needed", 200], ["needed", 100]]), 40);
  assert.strictEqual(progress([["needed", 200], ["needed", 0]]), 80);
});

test("total 0 means no downloads and does not stall at 0 percent", function () {
  assert.strictEqual(progress([["total", 0]]), 0);
  assert.ok(progress([["total", 0], ["status", "Sending client info"]]) > 0);
  assert.ok(progress([["needed", 0], ["status", "Starting Lua..."]]) > 0);
});

test("status steps raise to fixed minimums in order", function () {
  var workshop = progress([["status", "Mounting Workshop addons"]]);
  var lua = progress([["status", "Starting Lua..."]]);
  var sending = progress([["status", "Sending client info..."]]);
  var sent = progress([["status", "Client info sent!"]]);
  assert.ok(workshop > 0);
  assert.ok(workshop < lua);
  assert.ok(lua < sending);
  assert.ok(sending < sent);
  assert.ok(sent < 100);
});

test("unknown status changes nothing", function () {
  assert.strictEqual(progress([["status", "Something else"]]), 0);
});

test("progress never goes backwards", function () {
  var p = Core.createProgress();
  p.setTotal(100);
  p.setNeeded(10);
  var a = p.value();
  p.setNeeded(60);
  assert.strictEqual(p.value(), a);
  p.setStatus("Client info sent!");
  var b = p.value();
  p.setStatus("Mounting Workshop addons");
  p.setNeeded(90);
  assert.strictEqual(p.value(), b);
});

test("progress is never NaN and stays within 0..100", function () {
  var inputs = [undefined, null, NaN, "abc", -5, 1e9, "12"];
  for (var i = 0; i < inputs.length; i++) {
    var p = Core.createProgress();
    p.setTotal(inputs[i]);
    p.setNeeded(inputs[i]);
    p.setStatus(inputs[i]);
    var v = p.value();
    assert.ok(!isNaN(v), "NaN for " + inputs[i]);
    assert.ok(v >= 0 && v <= 100);
  }
  var q = Core.createProgress();
  q.setTotal(10);
  q.setNeeded(-20);
  assert.ok(q.value() <= 100);
});

test("needed larger than total is clamped", function () {
  assert.strictEqual(progress([["total", 10], ["needed", 50]]), 0);
});

test("pickLanguage", function () {
  assert.strictEqual(Core.pickLanguage("de"), "de");
  assert.strictEqual(Core.pickLanguage("de-DE"), "de");
  assert.strictEqual(Core.pickLanguage("DE_at"), "de");
  assert.strictEqual(Core.pickLanguage("german"), "en");
  assert.strictEqual(Core.pickLanguage("en"), "en");
  assert.strictEqual(Core.pickLanguage("fr"), "en");
  assert.strictEqual(Core.pickLanguage(""), "en");
  assert.strictEqual(Core.pickLanguage(undefined), "en");
});

test("format replaces placeholders", function () {
  assert.strictEqual(Core.format("{a} und {b} und {a}", { a: "x", b: 2 }), "x und 2 und x");
  assert.strictEqual(Core.format("{missing}", {}), "");
  assert.strictEqual(Core.format("plain"), "plain");
});

var T = {
  durMinutes: "{n} min",
  durHours: "{n} h",
  today: "heute",
  yesterday: "gestern",
  daysAgo: "vor {n} Tagen"
};

test("formatDuration", function () {
  assert.strictEqual(Core.formatDuration(0, T), "0 min");
  assert.strictEqual(Core.formatDuration(45, T), "45 min");
  assert.strictEqual(Core.formatDuration(59, T), "59 min");
  assert.strictEqual(Core.formatDuration(60, T), "1 h");
  assert.strictEqual(Core.formatDuration(2520, T), "42 h");
  assert.strictEqual(Core.formatDuration(125, T), "2 h");
  assert.strictEqual(Core.formatDuration(-3, T), "0 min");
  assert.strictEqual(Core.formatDuration(NaN, T), "0 min");
});

test("formatLastSeen", function () {
  assert.strictEqual(Core.formatLastSeen("2026-12-11", "2026-12-11", T), "heute");
  assert.strictEqual(Core.formatLastSeen("2026-12-10", "2026-12-11", T), "gestern");
  assert.strictEqual(Core.formatLastSeen("2026-12-09", "2026-12-11", T), "vor 2 Tagen");
  assert.strictEqual(Core.formatLastSeen("2026-11-30", "2026-12-11", T), "vor 11 Tagen");
  assert.strictEqual(Core.formatLastSeen("2025-12-11", "2026-12-11", T), "vor 365 Tagen");
  assert.strictEqual(Core.formatLastSeen(null, "2026-12-11", T), "");
  assert.strictEqual(Core.formatLastSeen("garbage", "2026-12-11", T), "");
  assert.strictEqual(Core.formatLastSeen("2026-12-12", "2026-12-11", T), "heute");
});

test("todayString formats local date", function () {
  assert.strictEqual(Core.todayString(new Date(2026, 0, 5)), "2026-01-05");
  assert.strictEqual(Core.todayString(new Date(2026, 11, 31)), "2026-12-31");
});

test("sparkPath builds line and area from 28 values", function () {
  var days = [];
  for (var i = 0; i < 28; i++) days.push(i === 27 ? 60 : 0);
  var p = Core.sparkPath(days, 300, 60);
  assert.ok(/^M0,/.test(p.line));
  assert.strictEqual(p.line.split("L").length, 28);
  assert.ok(/^M0,60/.test(p.line));
  assert.ok(/300,\d/.test(p.line.split("L")[27]));
  assert.ok(/Z$/.test(p.area));
  assert.ok(p.area.indexOf("L300,60") !== -1);
  assert.ok(p.area.indexOf("L0,60") !== -1);
});

test("sparkPath handles flat, empty and bad input", function () {
  var flat = Core.sparkPath([0, 0, 0], 300, 60);
  assert.ok(flat.line.indexOf("NaN") === -1);
  assert.ok(Core.sparkPath([], 300, 60).line === "");
  assert.ok(Core.sparkPath(null, 300, 60).line === "");
  var one = Core.sparkPath([5], 300, 60);
  assert.ok(one.line.indexOf("NaN") === -1);
  var bad = Core.sparkPath([1, "x", -4, 3], 300, 60);
  assert.ok(bad.line.indexOf("NaN") === -1);
});

test("nextIndex wraps", function () {
  assert.strictEqual(Core.nextIndex(0, 5), 1);
  assert.strictEqual(Core.nextIndex(4, 5), 0);
  assert.strictEqual(Core.nextIndex(0, 1), 0);
  assert.strictEqual(Core.nextIndex(0, 0), 0);
});

test("pickStart is within range", function () {
  assert.strictEqual(Core.pickStart(4, function () { return 0; }), 0);
  assert.strictEqual(Core.pickStart(4, function () { return 0.99; }), 3);
  assert.strictEqual(Core.pickStart(4, function () { return 1; }), 3);
  assert.strictEqual(Core.pickStart(0, function () { return 0.5; }), 0);
});

test("initials", function () {
  assert.strictEqual(Core.initials("iTz_ElKay"), "I");
  assert.strictEqual(Core.initials("  safe lose"), "S");
  assert.strictEqual(Core.initials(""), "?");
  assert.strictEqual(Core.initials(null), "?");
  assert.strictEqual(Core.initials("_"), "_");
  assert.strictEqual(Core.initials("😀 smile"), "😀");
});

test("colorFor is stable and from the palette", function () {
  var a = Core.colorFor("76561198000000001");
  assert.strictEqual(a, Core.colorFor("76561198000000001"));
  assert.ok(/^#[0-9a-f]{6}$/i.test(a));
  assert.ok(/^#[0-9a-f]{6}$/i.test(Core.colorFor(undefined)));
});

test("parseQuery", function () {
  var q = Core.parseQuery("?s=76561198000000001&m=ttt_talsperre&demo=1&x=a%20b&flag");
  assert.strictEqual(q.s, "76561198000000001");
  assert.strictEqual(q.m, "ttt_talsperre");
  assert.strictEqual(q.demo, "1");
  assert.strictEqual(q.x, "a b");
  assert.strictEqual(q.flag, "");
  assert.deepStrictEqual(Core.parseQuery(""), {});
  assert.deepStrictEqual(Core.parseQuery(undefined), {});
  assert.strictEqual(Core.parseQuery("?a=%E0%A4%A").a, "%E0%A4%A");
});

test("isSteamId64 and isHttps", function () {
  assert.ok(Core.isSteamId64("76561198000000001"));
  assert.ok(!Core.isSteamId64("7656119800000000"));
  assert.ok(!Core.isSteamId64("%s"));
  assert.ok(!Core.isSteamId64(undefined));
  assert.ok(Core.isHttps("https://avatars.example/a.jpg"));
  assert.ok(!Core.isHttps("http://avatars.example/a.jpg"));
  assert.ok(!Core.isHttps("javascript:alert(1)"));
  assert.ok(!Core.isHttps(undefined));
});

test("selectStaff keeps configured groups only and maps roles", function () {
  var groups = { superadmin: "founder", admin: "admin" };
  var list = [
    { id: "1", group: "admin", name: "B" },
    { id: "2", group: "superadmin", name: "A" },
    { id: "3", group: "moderator", name: "C" },
    null,
    { id: "4" }
  ];
  var out = Core.selectStaff(list, groups);
  assert.strictEqual(out.length, 2);
  assert.strictEqual(out[0].role, "founder");
  assert.strictEqual(out[1].role, "admin");
  assert.deepStrictEqual(Core.selectStaff(null, groups), []);
  assert.deepStrictEqual(Core.selectStaff([], groups), []);
});

test("selectStaff does not pick up prototype properties as groups", function () {
  assert.deepStrictEqual(Core.selectStaff([{ id: "1", group: "constructor" }], { admin: "admin" }), []);
});

test("normalizeActivity validates the service answer", function () {
  var days = [];
  for (var i = 0; i < 28; i++) days.push(i);
  var ok = Core.normalizeActivity({ totalMinutes: 2520, lastSeen: "2026-12-09", days: days });
  assert.strictEqual(ok.totalMinutes, 2520);
  assert.strictEqual(ok.lastSeen, "2026-12-09");
  assert.strictEqual(ok.days.length, 28);
  var fresh = Core.normalizeActivity({ totalMinutes: 0, lastSeen: null, days: [] });
  assert.strictEqual(fresh.totalMinutes, 0);
  assert.strictEqual(fresh.lastSeen, null);
  assert.strictEqual(Core.normalizeActivity(null), null);
  assert.strictEqual(Core.normalizeActivity("x"), null);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: "a" }), null);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5, days: "no" }).days.length, 0);
  assert.strictEqual(Core.normalizeActivity({ totalMinutes: 5, lastSeen: 7 }).lastSeen, null);
});

test("mapSizeClass", function () {
  assert.strictEqual(Core.mapSizeClass("ttt_talsperre"), "");
  assert.strictEqual(Core.mapSizeClass("ttt_minecraft_b5_final"), "long");
  assert.strictEqual(Core.mapSizeClass("ttt_some_really_long_map_name_v2_final"), "xlong");
  assert.strictEqual(Core.mapSizeClass(null), "");
});

test("shortFileName shortens long paths from the left", function () {
  assert.strictEqual(Core.shortFileName("models/a.mdl", 40), "models/a.mdl");
  var s = Core.shortFileName("materials/talsperre/very/long/path/to/beton_01.vtf", 24);
  assert.strictEqual(s.length, 24);
  assert.strictEqual(s.charAt(0), "…");
  assert.ok(/beton_01\.vtf$/.test(s));
  assert.strictEqual(Core.shortFileName(null, 10), "");
});
