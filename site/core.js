/* Pure logic of the loading screen: no DOM, no network, no clock. ES5 only (GMod CEF 86 / Awesomium). */
var Core = (function () {
  "use strict";

  var FILES_FROM = 25;
  var FILES_TO = 85;
  var WORKSHOP_FROM = 3;
  var WORKSHOP_TO = 20;
  var DEBUG_ARG_MAX = 60;
  var PALETTE = ["#e2683c", "#c99a3a", "#6b4a3a", "#3c8fb0", "#7a3fd1", "#3f9a6b", "#b04a7c", "#5b6fd6"];

  function num(x) {
    if (x === null || x === undefined || x === "") return null;
    var n = Number(x);
    return isFinite(n) ? n : null;
  }

  // Status text of GMod (normalized: lower case, letters and digits only) -> minimum percentage.
  // Usual order: server info, Workshop downloads, client info, FastDL files (25..85 %), Lua.
  // FastDL files may also come before "Client info sent"; the bar then simply keeps its value.
  // The more specific text comes first.
  var STATUS_STEPS = [
    ["client info sent", 25],
    ["sending client info", 22],
    ["workshop complete", 20],
    ["starting lua", 90],
    ["lua", 93],
    ["workshop", WORKSHOP_FROM],
    ["retrieving", 2]
  ];

  function normalizeStatus(text) {
    return String(text === null || text === undefined ? "" : text)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/^\s+|\s+$/g, "");
  }

  // "Downloading workshop addon 5/10" -> share between WORKSHOP_FROM and WORKSHOP_TO
  function workshopCount(raw, s) {
    if (!/workshop|addon|download/.test(s)) return 0;
    var m = /(\d+)\s*\/\s*(\d+)/.exec(String(raw));
    if (!m) return 0;
    var done = Number(m[1]);
    var all = Number(m[2]);
    if (!(all > 0)) return 0;
    return WORKSHOP_FROM + (WORKSHOP_TO - WORKSHOP_FROM) * Math.min(done / all, 1);
  }

  function createProgress() {
    var total = null;
    var needed = null;
    var firstNeeded = null;
    var floor = 0;
    var best = 0;

    function filesPart() {
      var t = total !== null ? total : firstNeeded;
      if (t === null || t <= 0 || needed === null) return 0;
      var done = (t - Math.min(Math.max(needed, 0), t)) / t;
      return FILES_FROM + (FILES_TO - FILES_FROM) * done;
    }

    return {
      setTotal: function (value) {
        total = num(value);
      },
      setNeeded: function (value) {
        var n = num(value);
        if (n === null) return;
        if (firstNeeded === null) firstNeeded = n;
        needed = n;
      },
      setStatus: function (text) {
        var s = normalizeStatus(text);
        floor = Math.max(floor, workshopCount(text, s));
        for (var i = 0; i < STATUS_STEPS.length; i++) {
          if (s.indexOf(STATUS_STEPS[i][0]) !== -1) {
            floor = Math.max(floor, STATUS_STEPS[i][1]);
            return;
          }
        }
      },
      value: function () {
        best = Math.max(best, Math.round(Math.max(filesPart(), floor)));
        return Math.min(best, 100);
      }
    };
  }

  function pickLanguage(lang) {
    return /^de([-_]|$)/i.test(String(lang || "")) ? "de" : "en";
  }

  function format(template, vars) {
    return String(template).replace(/\{(\w+)\}/g, function (m, key) {
      var v = vars ? vars[key] : undefined;
      return v === undefined || v === null ? "" : String(v);
    });
  }

  function formatDuration(minutes, t) {
    var m = num(minutes);
    if (m === null || m < 0) m = 0;
    if (m >= 60) return format(t.durHours, { n: Math.floor(m / 60) });
    return format(t.durMinutes, { n: Math.floor(m) });
  }

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function todayString(date) {
    return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
  }

  function dayNumber(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
  }

  function formatLastSeen(lastSeen, today, t) {
    var a = dayNumber(lastSeen);
    var b = dayNumber(today);
    if (a === null || b === null) return "";
    var diff = Math.round(b - a);
    if (diff <= 0) return t.today;
    if (diff === 1) return t.yesterday;
    return format(t.daysAgo, { n: diff });
  }

  function round1(x) {
    return Math.round(x * 10) / 10;
  }

  function sparkPath(days, width, height) {
    if (!days || !days.length) return { line: "", area: "" };
    var pad = 4;
    var values = [];
    var max = 0;
    var i;
    for (i = 0; i < days.length; i++) {
      var v = num(days[i]);
      v = v === null || v < 0 ? 0 : v;
      values.push(v);
      if (v > max) max = v;
    }
    if (max <= 0) max = 1;
    var parts = [];
    for (i = 0; i < values.length; i++) {
      var x = values.length > 1 ? (i * width) / (values.length - 1) : 0;
      var y = height - (values[i] / max) * (height - pad);
      parts.push((i === 0 ? "M" : "L") + round1(x) + "," + round1(y));
    }
    var line = parts.join("");
    var area = line + "L" + width + "," + height + "L0," + height + "Z";
    return { line: line, area: area };
  }

  function nextIndex(i, n) {
    return n > 0 ? (i + 1) % n : 0;
  }

  function pickStart(n, rnd) {
    if (n <= 0) return 0;
    return Math.min(Math.floor(rnd() * n), n - 1);
  }

  function initials(name) {
    var s = String(name === null || name === undefined ? "" : name).replace(/^\s+/, "");
    if (!s) return "?";
    var code = s.charCodeAt(0);
    var first = code >= 0xd800 && code <= 0xdbff ? s.substr(0, 2) : s.charAt(0);
    return first.toUpperCase();
  }

  function colorFor(id) {
    var s = String(id === null || id === undefined ? "" : id);
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003;
    return PALETTE[h % PALETTE.length];
  }

  function safeDecode(s) {
    try {
      return decodeURIComponent(s.replace(/\+/g, " "));
    } catch (e) {
      return s;
    }
  }

  function parseQuery(search) {
    var out = {};
    var s = String(search || "").replace(/^\?/, "");
    if (!s) return out;
    var pairs = s.split("&");
    for (var i = 0; i < pairs.length; i++) {
      if (!pairs[i]) continue;
      var eq = pairs[i].indexOf("=");
      var key = safeDecode(eq === -1 ? pairs[i] : pairs[i].slice(0, eq));
      var value = eq === -1 ? "" : safeDecode(pairs[i].slice(eq + 1));
      if (key !== "__proto__") out[key] = value;
    }
    return out;
  }

  function isSteamId64(s) {
    return /^7656119\d{10}$/.test(String(s === undefined || s === null ? "" : s));
  }

  function isHttps(url) {
    return /^https:\/\//i.test(String(url === undefined || url === null ? "" : url));
  }

  // groups: { ulxGroup: roleKey }, order of the keys is the order on the page
  function selectStaff(list, groups) {
    var out = [];
    if (!list || !list.length) return out;
    for (var key in groups) {
      if (!Object.prototype.hasOwnProperty.call(groups, key)) continue;
      for (var i = 0; i < list.length; i++) {
        var entry = list[i];
        if (entry && entry.group === key) {
          out.push({ id: entry.id, name: entry.name, avatar: entry.avatar, group: key, role: groups[key] });
        }
      }
    }
    return out;
  }

  function normalizeActivity(data) {
    if (!data || typeof data !== "object" || typeof data.totalMinutes !== "number" || !isFinite(data.totalMinutes)) {
      return null;
    }
    var days = [];
    if (data.days && typeof data.days.length === "number" && typeof data.days !== "string") {
      for (var i = 0; i < data.days.length; i++) {
        var v = num(data.days[i]);
        days.push(v === null ? 0 : v);
      }
    }
    return {
      totalMinutes: data.totalMinutes,
      lastSeen: typeof data.lastSeen === "string" && dayNumber(data.lastSeen) !== null ? data.lastSeen : null,
      days: days
    };
  }

  function shortFileName(name, max) {
    var s = String(name === null || name === undefined ? "" : name);
    if (s.length <= max) return s;
    return "…" + s.slice(s.length - (max - 1));
  }

  // CSS class that keeps long map names inside the hero area
  function mapSizeClass(name) {
    var n = String(name === null || name === undefined ? "" : name).length;
    if (n > 24) return "xlong";
    return n > 16 ? "long" : "";
  }

  function debugArg(a) {
    var s;
    if (typeof a === "string") s = JSON.stringify(a);
    else if (a === undefined) s = "undefined";
    else s = String(a);
    return s.length > DEBUG_ARG_MAX ? s.slice(0, DEBUG_ARG_MAX - 1) + "…" : s;
  }

  // One line of the ?debug=1 hook list: "1.234 s SetStatusChanged("Client info sent!")"
  function debugLine(ms, name, args) {
    var parts = [];
    for (var i = 0; i < (args ? args.length : 0); i++) parts.push(debugArg(args[i]));
    var secs = (Math.max(Number(ms) || 0, 0) / 1000).toFixed(3);
    return secs + " s " + name + "(" + parts.join(", ") + ")";
  }

  return {
    debugLine: debugLine,
    mapSizeClass: mapSizeClass,
    createProgress: createProgress,
    pickLanguage: pickLanguage,
    format: format,
    formatDuration: formatDuration,
    formatLastSeen: formatLastSeen,
    todayString: todayString,
    sparkPath: sparkPath,
    nextIndex: nextIndex,
    pickStart: pickStart,
    initials: initials,
    colorFor: colorFor,
    parseQuery: parseQuery,
    isSteamId64: isSteamId64,
    isHttps: isHttps,
    selectStaff: selectStaff,
    normalizeActivity: normalizeActivity,
    shortFileName: shortFileName
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = Core;
}
