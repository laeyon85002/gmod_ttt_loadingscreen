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

  // One entry of CONFIG.backgrounds: a path, or { src, x, zoom }. x is the horizontal position in percent
  // (0 = left edge of the picture, 100 = right edge), zoom enlarges the picture around that point (1 or more).
  function backgroundFrame(entry) {
    var obj = typeof entry === "object" && entry !== null;
    var x = obj && typeof entry.x === "number" && isFinite(entry.x) ? entry.x : 50;
    var zoom = obj && typeof entry.zoom === "number" && entry.zoom > 1 ? entry.zoom : 1;
    var pos = x + "% 50%";
    return { src: obj ? entry.src : entry, position: pos, origin: pos, transform: zoom > 1 ? "scale(" + zoom + ")" : "none" };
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

  function isList(x) {
    return Object.prototype.toString.call(x) === "[object Array]";
  }

  function isObject(x) {
    return !!x && typeof x === "object" && !isList(x);
  }

  function trim(s) {
    return String(s).replace(/^\s+|\s+$/g, "");
  }

  // Map title: display name large, technical name small in brackets; only the technical name without a display name.
  // Trailing parts of a map name that only number its builds: v2, v4a, b7, a13, rc3, 1, final, fix.
  var MAP_VERSION = /^(v\d+[a-z]?|[ab]\d+[a-z]?|rc\d+|\d{1,2}|final|fixed|fix|beta|alpha)$/;

  // ttt_clue_2018_b7 -> "Clue 2018": without prefix and version endings, words capitalised (Leon 2026-12-14).
  function prettyMapName(technical) {
    if (technical === null || technical === undefined) return "";
    var parts = String(technical).toLowerCase().split(/[_\-\s]+/);
    if (parts.length > 1) parts.shift();
    var words = [];
    for (var i = 0; i < parts.length; i++) if (parts[i]) words.push(parts[i]);
    while (words.length > 1 && MAP_VERSION.test(words[words.length - 1])) words.pop();
    for (var j = 0; j < words.length; j++) words[j] = words[j].charAt(0).toUpperCase() + words[j].slice(1);
    return words.join(" ");
  }

  function mapTitle(technical, displayName) {
    var tech = String(technical === null || technical === undefined ? "" : technical);
    var name = typeof displayName === "string" ? trim(displayName) : "";
    if (!name || name.toLowerCase() === tech.toLowerCase()) name = prettyMapName(tech);
    if (!name || name.toLowerCase() === tech.toLowerCase()) return { main: tech, tech: "" };
    return { main: name, tech: "(" + tech + ")" };
  }

  // 1204 -> "1 204" (de, no-break space) or "1,204" (en)
  function formatNumber(n, lang) {
    var v = Math.round(Number(n));
    if (!isFinite(v)) v = 0;
    var sep = lang === "de" ? " " : ",";
    var s = String(Math.abs(v));
    var out = "";
    while (s.length > 3) {
      out = sep + s.slice(s.length - 3) + out;
      s = s.slice(0, s.length - 3);
    }
    return (v < 0 ? "-" : "") + s + out;
  }

  // Only finite numbers above zero count; text, negative values and null count 0.
  function count(x) {
    return typeof x === "number" && isFinite(x) && x > 0 ? x : 0;
  }

  function shorten(s, max) {
    s = String(s);
    if (s.length <= max) return s;
    var cut = s.slice(0, max - 1);
    var code = cut.charCodeAt(cut.length - 1);
    if (code >= 0xd800 && code <= 0xdbff) cut = cut.slice(0, cut.length - 1);
    return cut + "…";
  }

  // Page list (de/en) before the name the server reports before the class name.
  function weaponLabel(cls, serverName, lang, names) {
    var entry = names && Object.prototype.hasOwnProperty.call(names, cls) ? names[cls] : null;
    if (entry && entry[lang]) return entry[lang];
    var name = typeof serverName === "string" ? trim(serverName) : "";
    return name || String(cls);
  }

  // "once from Hamburg to Bremen", "once ... and half way back" from 1.5 times, "2 times ..." from twice.
  function routePhrase(meters, routes, t) {
    var m = num(meters);
    if (m === null || !(m > 0) || !routes) return "";
    var best = null;
    for (var i = 0; i < routes.length; i++) {
      if (routes[i].meters <= m && (!best || routes[i].meters > best.meters)) best = routes[i];
    }
    if (!best) return "";
    var ratio = m / best.meters;
    var name = t["route_" + best.key];
    if (ratio < 1.5) return format(t.route_once, { route: name });
    if (ratio < 2) return format(t.route_half, { route: name });
    return format(t.route_times, { n: Math.floor(ratio), route: name });
  }

  var NAME_MAX = 32;
  var MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

  // Text for the value n; the singular form (key + "_one") for exactly 1.
  function factText(t, key, n, vars) {
    var k = n === 1 && t[key + "_one"] ? key + "_one" : key;
    return format(t[k], vars);
  }

  function playtimeFacts(minutes, lang, t, config, out) {
    var list = config.playtimeFacts || [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var key = "fact_" + p.key;
      var n;
      if (p.kmPerHour) {
        n = Math.round((minutes / 60) * p.kmPerHour);
        if (n >= 1) out.push(factText(t, key, n, { km: formatNumber(n, lang) }));
      } else if (p.perMinute) {
        n = Math.round(minutes * p.perMinute);
        if (n >= 1) out.push(factText(t, key, n, { n: formatNumber(n, lang) }));
      } else if (p.share) {
        if (minutes >= p.minutes) {
          n = Math.floor(minutes / p.minutes);
          out.push(factText(t, key + "_moon", n, { n: formatNumber(n, lang) }));
        } else {
          n = Math.floor((minutes / p.minutes) * 100);
          if (n >= 1) out.push(factText(t, key, n, { pct: formatNumber(n, lang) }));
        }
      } else if (p.minutes) {
        n = Math.round(minutes / p.minutes);
        if (n >= 1) out.push(factText(t, key, n, { n: formatNumber(n, lang), h: formatNumber(minutes / 60, lang) }));
      }
    }
  }

  var MISHAPS = [
    ["firstDeaths", "stat_first"], ["deathsFall", "stat_fall"], ["deathsDrown", "stat_drown"],
    ["deathsBlast", "stat_blast"], ["deathsCrowbar", "stat_crowbar"], ["teamkills", "stat_teamkills"]
  ];

  function playerFacts(activity, lang, t, config, out) {
    var minutes = count(activity.totalMinutes);
    playtimeFacts(minutes, lang, t, config, out);
    var stats = isObject(activity.stats) ? activity.stats : {};
    var i;
    for (i = 0; i < MISHAPS.length; i++) {
      var n = Math.round(count(stats[MISHAPS[i][0]]));
      if (n >= 1) out.push(factText(t, MISHAPS[i][1], n, { n: formatNumber(n, lang) }));
    }
    var m = Math.round(count(stats.distanceM));
    if (m >= 1) {
      var dist = m < 1000 ? formatNumber(m, lang) + " m" : formatNumber(m / 1000, lang) + " km";
      var route = routePhrase(m, config.routes, t);
      out.push(route ? format(t.walk, { dist: dist, route: route }) : format(t.walk_short, { dist: dist }));
    }
    var fw = stats.favoriteWeapon;
    if (isObject(fw) && typeof fw.class === "string" && fw.class && Math.round(count(fw.hits)) >= 1) {
      var hits = Math.round(count(fw.hits));
      var label = shorten(weaponLabel(fw.class, fw.name, lang, config.weaponNames), NAME_MAX);
      out.push(factText(t, "weapon_fav", hits, { weapon: label, n: formatNumber(hits, lang) }));
    }
  }

  var SERVER_COUNTS = [
    ["deathsFall", "srv_fall"], ["deathsDrown", "srv_drown"], ["deathsBlast", "srv_blast"],
    ["deathsCrowbar", "srv_crowbar"], ["teamkills", "srv_teamkills"]
  ];

  function serverFacts(facts, lang, t, config, out) {
    var totals = isObject(facts.totals) ? facts.totals : {};
    var i;
    var n;
    for (i = 0; i < SERVER_COUNTS.length; i++) {
      n = Math.round(count(totals[SERVER_COUNTS[i][0]]));
      if (n >= 1) out.push(factText(t, SERVER_COUNTS[i][1], n, { n: formatNumber(n, lang) }));
    }
    n = Math.round(count(totals.distanceM) / 1000);
    if (n >= 1) out.push(factText(t, "srv_distance", n, { km: formatNumber(n, lang) }));
    n = Math.round(count(totals.minutes) / 60);
    if (n >= 1) out.push(factText(t, "srv_hours", n, { h: formatNumber(n, lang) }));
    var tm = facts.topMap;
    if (isObject(tm) && typeof tm.name === "string" && tm.name && typeof tm.month === "string" && MONTH_RE.test(tm.month)) {
      var shown = typeof tm.displayName === "string" && trim(tm.displayName) ? trim(tm.displayName) : tm.name;
      out.push(format(t.srv_map, { month: t["month_" + Number(tm.month.slice(5))], map: shorten(shown, NAME_MAX) }));
    }
    var tw = facts.topWeapon;
    if (isObject(tw) && typeof tw.class === "string" && tw.class && Math.round(count(tw.hits)) >= 1) {
      out.push(format(t.srv_weapon, { weapon: shorten(weaponLabel(tw.class, tw.name, lang, config.weaponNames), NAME_MAX) }));
    }
  }

  // Finished sentences for the "useless facts" card. Only values of at least 1 after rounding; without
  // activity only server facts; without both an empty list.
  function buildFacts(opts) {
    var out = [];
    if (!opts) return out;
    var lang = opts.lang;
    var t = opts.t;
    var config = opts.config;
    if (isObject(opts.activity)) playerFacts(opts.activity, lang, t, config, out);
    if (isObject(opts.facts)) serverFacts(opts.facts, lang, t, config, out);
    return out;
  }

  var PER_ROW = 5;

  // Rows to start with: five places per row, at most maxSlots places.
  function onlineRows(n, maxSlots) {
    var c = Math.min(count(n), maxSlots);
    return c > 0 ? Math.ceil(c / PER_ROW) : 0;
  }

  // Places shown and the rest; when not everyone fits, the last place becomes the "+N" place.
  function onlineSlots(n, rows) {
    var c = Math.floor(count(n));
    if (c < 1 || !(rows >= 1)) return null;
    var slots = Math.floor(rows) * PER_ROW;
    if (c <= slots) return { shown: c, more: 0 };
    return { shown: slots - 1, more: c - (slots - 1) };
  }

  function onlineView(data, rows) {
    if (!isObject(data) || !isList(data.players)) return null;
    var tiles = [];
    for (var i = 0; i < data.players.length; i++) {
      var p = data.players[i];
      if (!isObject(p) || typeof p.name !== "string" || !trim(p.name)) continue;
      tiles.push({ name: trim(p.name), avatar: isHttps(p.avatar) ? p.avatar : "", staff: p.staff === true });
    }
    var total = typeof data.count === "number" && isFinite(data.count) && data.count >= 0 ? Math.floor(data.count) : tiles.length;
    if (total < 1 || !tiles.length) return null;
    // The places follow the real count; players without a profile have no tile but still count in "+N".
    var slots = onlineSlots(Math.max(total, tiles.length), rows);
    if (!slots) return null;
    var shown = Math.min(slots.shown, tiles.length);
    return { count: total, tiles: tiles.slice(0, shown), more: Math.max(total - shown, 0) };
  }

  // ---------------------------------------------------------------- roles tile (spec 005)

  var ROLE_NAME_RE = /^[a-z0-9_]{1,32}$/;
  var ROLE_MAX = 64;
  var ROLE_SCAN = 512; // roles read at most, so a broken answer stays small; the 64 shown are cut after sorting
  var MODE_MAX = 16;
  var ROLE_GROUPS = ["innocents", "traitors", "others"];

  // "serialkiller" -> "Serialkiller", "pirate_captain" -> "Pirate Captain".
  function humanizeRole(name) {
    var words = String(name).split("_");
    var out = [];
    for (var i = 0; i < words.length; i++) {
      if (words[i]) out.push(words[i].charAt(0).toUpperCase() + words[i].slice(1));
    }
    return out.join(" ");
  }

  // The name in the page language; without one the readable internal name.
  function roleLabel(role, lang) {
    var text = role && typeof role[lang] === "string" ? trim(role[lang]) : "";
    if (text) return text;
    var name = role ? role.name : "";
    return humanizeRole(name) || String(name);
  }

  function roleGroup(team) {
    if (team === "innocents" || team === "traitors") return team;
    return "others";
  }

  function channelLight(v) {
    var c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  // WCAG 2.x relative luminance of [r, g, b] (0..255).
  function relativeLuminance(rgb) {
    return 0.2126 * channelLight(rgb[0]) + 0.7152 * channelLight(rgb[1]) + 0.0722 * channelLight(rgb[2]);
  }

  function contrastRatio(a, b) {
    var x = relativeLuminance(a);
    var y = relativeLuminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  // Pure black or pure white text, whichever has the higher contrast on the (opaque) colour: at least 4.58:1 for any colour.
  function roleTextColor(rgb) {
    return contrastRatio(rgb, [0, 0, 0]) > contrastRatio(rgb, [255, 255, 255]) ? "#000" : "#fff";
  }

  function isColor(c) {
    if (!isList(c) || c.length !== 3) return false;
    for (var i = 0; i < 3; i++) {
      if (typeof c[i] !== "number" || !isFinite(c[i]) || Math.floor(c[i]) !== c[i] || c[i] < 0 || c[i] > 255) return false;
    }
    return true;
  }

  // Sort key of a label: lower case, umlauts like their base letter.
  function foldLabel(s) {
    return s.toLowerCase().replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u").replace(/ß/g, "ss");
  }

  function baseRank(name, base) {
    for (var i = 0; i < base.length; i++) if (base[i] === name) return i;
    return base.length;
  }

  // View of the answer of /v1/roles for the page: { mode, groups: [{ key, roles: [{ name, label, bg, fg }] }] }, or null
  // when there is nothing to show. Everything is checked again: the colours reach the page only as three whole numbers.
  function rolesView(data, lang, base) {
    if (!isObject(data) || !isList(data.roles)) return null;
    var order = isList(base) ? base : [];
    var seen = {};
    var found = [];
    for (var i = 0; i < data.roles.length && found.length < ROLE_SCAN; i++) {
      var r = data.roles[i];
      if (!isObject(r) || typeof r.name !== "string" || !ROLE_NAME_RE.test(r.name) || !isColor(r.color)) continue;
      if (Object.prototype.hasOwnProperty.call(seen, r.name)) continue;
      seen[r.name] = true;
      var team = typeof r.team === "string" && ROLE_NAME_RE.test(r.team) ? r.team : "";
      found.push({
        name: r.name,
        group: roleGroup(team),
        rank: baseRank(r.name, order),
        key: foldLabel(roleLabel(r, "en")),
        label: roleLabel(r, "en"), // Leon 2026-12-14: role names always in English
        bg: "rgb(" + r.color[0] + ", " + r.color[1] + ", " + r.color[2] + ")",
        fg: roleTextColor(r.color)
      });
    }
    found.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.key !== b.key) return a.key < b.key ? -1 : 1;
      return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
    });
    if (found.length > ROLE_MAX) found.length = ROLE_MAX;
    var groups = [];
    for (var g = 0; g < ROLE_GROUPS.length; g++) {
      var roles = [];
      for (var j = 0; j < found.length; j++) {
        if (found[j].group === ROLE_GROUPS[g]) roles.push({ name: found[j].name, label: found[j].label, bg: found[j].bg, fg: found[j].fg });
      }
      if (roles.length) groups.push({ key: ROLE_GROUPS[g], roles: roles });
    }
    if (!groups.length) return null;
    var mode = typeof data.mode === "string" ? trim(data.mode) : "";
    return { mode: mode.length >= 1 && mode.length <= MODE_MAX ? mode : null, groups: groups };
  }

  // How many pills of a group are shown (the rest becomes the "+x" pill). widths: outer width of every pill with its margin,
  // rowWidth: width of the pill column, rows: rows allowed, moreWidth: outer width of the "+x" pill. A row counts as full
  // at rowWidth + 0.05 (the measure is not rounded); a pill wider than the row takes a row for itself.
  function fitPills(widths, rowWidth, rows, moreWidth) {
    if (!(rowWidth > 0) || !(rows >= 1) || !widths.length) return 0;
    function rowsNeeded(list) {
      var used = 1;
      var sum = 0;
      for (var i = 0; i < list.length; i++) {
        if (sum > 0 && sum + list[i] > rowWidth + 0.05) {
          used++;
          sum = 0;
        }
        sum += list[i];
      }
      return used;
    }
    if (rowsNeeded(widths) <= rows) return widths.length;
    for (var k = widths.length - 1; k >= 1; k--) {
      if (rowsNeeded(widths.slice(0, k).concat([moreWidth])) <= rows) return k;
    }
    return 0;
  }

  // Plan of the right column (S1, spec 005, Leon 2026-12-14): the roles come first, the online list keeps at least one row.
  // Order: one online row, then as many pill rows as fit (at most roleRowsMax), what is left goes to the online list (at most
  // onlineWanted). Fallbacks: the roles tile folds up
  // to its heading, then is hidden.
  // fits(roleRows, onlineRows) says whether the column fits: roleRows 0 = folded (heading and "+x"), -1 = tile hidden.
  // Returns { roleRows, onlineRows }; the tile is hidden only when the online list cannot keep a row beside the heading.
  function planColumn(fits, onlineWanted, roleRowsMax) {
    var wanted = onlineWanted >= 1 ? Math.floor(onlineWanted) : 0;
    var top = roleRowsMax >= 1 ? Math.floor(roleRowsMax) : 0;
    var first = wanted >= 1 ? 1 : 0;
    var rows = 0;
    while (rows < top && fits(rows + 1, first)) rows++;
    if (rows < 1) {
      if (fits(0, first)) {
        rows = 0;
      } else if (fits(-1, first)) {
        rows = -1;
      } else {
        return { roleRows: -1, onlineRows: 0 };
      }
    }
    var online = first;
    while (online < wanted && fits(rows, online + 1)) online++;
    return { roleRows: rows, onlineRows: online };
  }

  // Random order in rounds: every index once per round, never the same index twice in a row.
  // avoid: the index shown just before a new list was set; it does not come first.
  function createShuffle(n, rnd, avoid) {
    var order = [];
    var pos = 0;
    var last = typeof avoid === "number" ? avoid : -1;

    function reshuffle() {
      var i;
      order = [];
      for (i = 0; i < n; i++) order.push(i);
      for (i = n - 1; i > 0; i--) {
        var k = Math.min(Math.floor(rnd() * (i + 1)), i);
        var tmp = order[i];
        order[i] = order[k];
        order[k] = tmp;
      }
      if (n > 1 && order[0] === last) {
        order[0] = order[n - 1];
        order[n - 1] = last;
      }
      pos = 0;
    }

    return {
      next: function () {
        if (!(n > 0)) return -1;
        if (pos >= order.length) reshuffle();
        last = order[pos];
        pos++;
        return last;
      }
    };
  }

  // ---------------------------------------------------------------- waiting music

  // Index of the next track: random, never the one just played (last, -1 for none).
  function pickTrack(n, rnd, last) {
    if (!(n > 0)) return -1;
    if (n === 1) return 0;
    if (typeof last !== "number" || last < 0 || last >= n) return Math.min(Math.floor(rnd() * n), n - 1);
    var k = Math.min(Math.floor(rnd() * (n - 1)), n - 2);
    return k >= last ? k + 1 : k;
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  // Volume of the music: the player's GMod music volume (0..1) times the damping. Unknown volume counts as 0.5.
  function musicVolume(volume, damping) {
    var v = volume === undefined || volume === null || volume === "" ? NaN : Number(volume);
    if (!isFinite(v)) v = 0.5;
    var d = typeof damping === "number" && isFinite(damping) ? damping : 0.3;
    return clamp01(clamp01(v) * d);
  }

  function musicTitle(track) {
    if (!track) return "";
    return track.title + " – " + track.artist;
  }

  // What the music button shows. The card carries no song title (Leon, 2026-12-12); only the
  // blocked hint appears as text. No song title anywhere, not even in the tooltip (Leon, 2026-12-12);
  // the attribution lives in site/audio/CREDITS.md.
  function musicView(s, t) {
    if (s.blocked) return { text: t.music_blocked, label: t.music_blocked };
    var label = s.on && !s.muted ? t.music_label_off : t.music_label_on;
    return { text: "", label: label };
  }

  // The hint lines (blocked music, prank note) take the place of the slogan: it is hidden while one of them shows.
  function sloganHidden(title, note) {
    return !!(title || note);
  }

  // Which speaker the music button draws: "off" (struck through), "mute" (slider at 0), "low", "high".
  function speakerIcon(s, gain) {
    if (!s.on || s.blocked || s.muted) return "off";
    var g = typeof gain === "number" && isFinite(gain) ? gain : 1;
    if (g < 0.005) return "mute";
    return g < 0.5 ? "low" : "high";
  }

  // The saved on/off choice. Anything that goes wrong with the storage means "on" and no error.
  function createMusicStore(storage, key) {
    return {
      isOn: function () {
        try {
          return storage.getItem(key) !== "off";
        } catch (e) {
          return true;
        }
      },
      set: function (on) {
        try {
          storage.setItem(key, on ? "on" : "off");
        } catch (e) {
          // the choice is lost, the page goes on
        }
      }
    };
  }

  // The saved slider value (0..1). Anything that goes wrong with the storage means 1 and no error.
  function createVolumeStore(storage, key) {
    return {
      get: function () {
        try {
          var raw = storage.getItem(key);
          if (raw === null || raw === undefined || raw === "") return 1;
          var n = Number(raw);
          return isFinite(n) ? clamp01(n) : 1;
        } catch (e) {
          return 1;
        }
      },
      set: function (v) {
        try {
          storage.setItem(key, String(clamp01(v)));
        } catch (e) {
          // the value is lost, the page goes on
        }
      }
    };
  }

  // ---------------------------------------------------------------- troll sliders (spec 004)

  var NORMAL_SLIDERS = ["regler", "binaer", "wurf"];
  var BUTTON_TROLLS = ["flucht", "bestaetigung", "ablauf", "laden", "captcha", "falsch"];
  var SLIDER_TROLLS = ["rutsch", "wuerfel", "gummi", "linkslauter", "kaugummi", "zitter", "schuechtern"];
  var TROLL_BITS = 7;
  var THROW_G = 4;
  var THROW_K = 4;
  var THROW_MAX_PULL = 0.5;
  var THROW_MAX_V = THROW_K * THROW_MAX_PULL;

  function pickFrom(list, rnd) {
    var i = Math.min(Math.floor(rnd() * list.length), list.length - 1);
    return list[i < 0 ? 0 : i];
  }

  // What a player gets (spec 006). o: steamid, steamIds (the list), troll and fun (the demo parameters, already
  // locked by trollForced), rnd. Normal players roll one of three real sliders; listed players (or ?troll=) get
  // a button prank and a slider prank.
  function funPlan(o) {
    var rnd = o.rnd || Math.random;
    var forced = typeof o.troll === "string" ? o.troll : "";
    function trolled(button, slider) {
      return { troll: true, button: button || pickFrom(BUTTON_TROLLS, rnd), slider: slider || pickFrom(SLIDER_TROLLS, rnd) };
    }
    if (forced === "1") return trolled("", "");
    if (BUTTON_TROLLS.indexOf(forced) >= 0) return trolled(forced, "");
    if (SLIDER_TROLLS.indexOf(forced) >= 0) return trolled("", forced);
    var pair = forced.split(",");
    if (pair.length === 2 && BUTTON_TROLLS.indexOf(pair[0]) >= 0 && SLIDER_TROLLS.indexOf(pair[1]) >= 0) return trolled(pair[0], pair[1]);
    if (isList(o.steamIds) && isSteamId64(o.steamid) && o.steamIds.indexOf(o.steamid) >= 0) return trolled("", "");
    var slider = NORMAL_SLIDERS.indexOf(o.fun) >= 0 ? o.fun : pickFrom(NORMAL_SLIDERS, rnd);
    return { troll: false, button: "", slider: slider };
  }

  // Landing point (0..1) of a ball thrown from x0 with speed v at the angle (radians): range = v^2 sin(2a) / g.
  function throwLanding(x0, v, angle) {
    return clamp01(x0 + v * v * Math.sin(2 * angle) / THROW_G);
  }

  // Speed and angle from the pull of the pointer relative to the ball (bar widths, y up): the ball flies the other way.
  function throwPull(px, py) {
    var len = Math.sqrt(px * px + py * py);
    if (len === 0) return { v: 0, angle: 0 };
    var f = len > THROW_MAX_PULL ? THROW_MAX_PULL / len : 1;
    var vx = -px * f;
    var vy = Math.max(-py * f, 0);
    return { v: Math.sqrt(vx * vx + vy * vy) * THROW_K, angle: Math.atan2(vy, vx) };
  }

  function throwDuration(v, angle) {
    return Math.max(0, 2 * v * Math.sin(angle) / THROW_G);
  }

  // Ball position t seconds after the throw: x in 0..1 along the bar, y the height above it.
  function throwPosition(x0, v, angle, t) {
    var T = throwDuration(v, angle);
    var tt = t < 0 ? 0 : t > T ? T : t;
    return {
      x: clamp01(x0 + v * Math.cos(angle) * tt),
      y: Math.max(0, v * Math.sin(angle) * tt - THROW_G * tt * tt / 2)
    };
  }

  // Slide toward the middle: speed in value per second, never past 0.5.
  function slideStep(value, dt, speed) {
    return approach(value, 0.5, dt, speed);
  }

  // Seven boxes (most significant first) as a binary number 0..127, mapped to 0..1.
  function binaryValue(bits) {
    if (!isList(bits)) return 0;
    var n = 0;
    for (var i = 0; i < TROLL_BITS; i++) n = n * 2 + (bits[i] ? 1 : 0);
    return n / (Math.pow(2, TROLL_BITS) - 1);
  }

  function binaryBits(value) {
    var n = Math.round(clamp01(value) * (Math.pow(2, TROLL_BITS) - 1));
    var bits = [];
    for (var i = TROLL_BITS - 1; i >= 0; i--) bits.push(Math.floor(n / Math.pow(2, i)) % 2 === 1);
    return bits;
  }

  // A random volume in whole percent, from min (0..1, standard 0) up to 1.
  function diceValue(rnd, min) {
    var lo = typeof min === "number" && isFinite(min) ? clamp01(min) : 0;
    return Math.round((lo + clamp01(rnd()) * (1 - lo)) * 100) / 100;
  }

  // +10 percent of the full scale, never above 1 (the wrong button).
  function louder(gain, step) {
    var g = typeof gain === "number" && isFinite(gain) ? gain : 1;
    return clamp01(Math.round((g + (typeof step === "number" ? step : 0.1)) * 100) / 100);
  }

  // The rubber band slider snaps back to 1 after letting go: t in seconds since the release, from the value at the
  // release. It rises fast (ease out) and stops dead at the top: no overshoot, no bouncing back (spec 007).
  var RUBBER_MS = 300;
  function rubberBand(from, t) {
    var f = clamp01(from);
    if (!(t < RUBBER_MS / 1000)) return 1;
    if (!(t > 0)) return f;
    var rest = 1 - t / (RUBBER_MS / 1000);
    return f + (1 - f) * (1 - rest * rest * rest);
  }

  // ---------------------------------------------------------------- the four slider pranks of spec 007

  // Left louder: the position (0 far left .. 1 far right) maps to 200 percent of the normal volume down to 100 percent,
  // always the same way round, never below 100 percent (spec 007, addendum R7). The effective volume stays capped at 1
  // by the player. minGain is not needed any more; the argument stays so the callers do not change.
  var LEFT_LOUDER_MAX = 2;
  var LEFT_LOUDER_MIN = 1;
  function leftLouderGain(pos, minGain) {
    return LEFT_LOUDER_MAX - clamp01(pos) * (LEFT_LOUDER_MAX - LEFT_LOUDER_MIN);
  }

  function leftLouderPos(gain, minGain) {
    var g = typeof gain === "number" && isFinite(gain) ? gain : 1;
    return clamp01((LEFT_LOUDER_MAX - g) / (LEFT_LOUDER_MAX - LEFT_LOUDER_MIN));
  }

  // The start of the left-louder slider: the knob position of a stored volume and the gain that position stands for
  // (a stored value below 100 percent shows as 100 percent).
  function leftLouderStart(gain, minGain) {
    var pos = leftLouderPos(gain, minGain);
    return { pos: pos, gain: leftLouderGain(pos, minGain) };
  }

  // The shown value: 1.8 -> "180 %".
  function percentText(gain) {
    return Math.round((typeof gain === "number" && isFinite(gain) ? gain : 0) * 100) + " %";
  }

  // Moves value toward target by speed per second and stops exactly at it: no overshoot from either side.
  function approach(value, target, dt, speed) {
    if (!(dt > 0)) return value;
    var d = target - value;
    var step = speed * dt;
    if (Math.abs(d) <= step) return target;
    return value + (d > 0 ? step : -step);
  }

  // Chewing gum: the knob follows the mouse with a tenth of the movement; after the release it is drawn back slowly to
  // the value before the drag, but at least to min. move(dx): dx = mouse movement since the grab in bar widths.
  var GUM_FACTOR = 0.1;
  var GUM_SPEED = 0.1;
  function createGum(o) {
    var min = o && typeof o.min === "number" && isFinite(o.min) ? clamp01(o.min) : 0;
    var factor = o && typeof o.factor === "number" ? o.factor : GUM_FACTOR;
    var speed = o && typeof o.speed === "number" ? o.speed : GUM_SPEED;
    var value = 0;
    var before = 0;
    var anchor = 0;
    var target = 0;
    var held = false;
    return {
      // Grabbed again while it is still being drawn back: the value to return to stays the one from before the first grab.
      grab: function (v) {
        var returning = !held && value !== target;
        held = true;
        anchor = clamp01(v);
        if (!returning) before = anchor;
        value = anchor;
        target = before;
        return value;
      },
      move: function (dx) {
        if (!held) return value;
        value = clamp01(anchor + dx * factor);
        return value;
      },
      release: function () {
        held = false;
        target = Math.max(before, min);
        return target;
      },
      step: function (dt) {
        if (held) return value;
        value = approach(value, target, dt, speed);
        return value;
      },
      value: function () {
        return value;
      },
      done: function () {
        return !held && value === target;
      }
    };
  }

  // The shaking knob: the base value plus or minus amp, never below min and never above 1.
  // The base is clamped to min + amp .. 1 - amp first, so the knob still moves at a quiet or a full base (spec 007, review).
  var JITTER_AMP = 0.15;
  function jitterValue(base, rnd, min, amp) {
    var lo = typeof min === "number" && isFinite(min) ? clamp01(min) : 0;
    var a = typeof amp === "number" ? amp : JITTER_AMP;
    var b = typeof base === "number" && isFinite(base) ? clamp01(base) : 1;
    var top = 1 - a;
    var bottom = Math.min(lo + a, top);
    b = Math.min(top, Math.max(bottom, b));
    var v = b + (clamp01(rnd()) * 2 - 1) * a;
    return Math.min(1, Math.max(lo, v));
  }

  // The jitter clock: step(dt seconds, hidden) gives a new value about every intervalMs, null in between. While the page is
  // hidden it computes nothing and collects no time (the page does not even ask for a frame).
  function createJitter(o) {
    var rnd = (o && o.rnd) || Math.random;
    var interval = (o && typeof o.intervalMs === "number" ? o.intervalMs : 60) / 1000;
    var min = o && typeof o.min === "number" ? o.min : 0;
    var amp = o && typeof o.amp === "number" ? o.amp : JITTER_AMP;
    var base = 1;
    var acc = 0;
    return {
      setBase: function (b) {
        base = typeof b === "number" && isFinite(b) ? clamp01(b) : 1;
      },
      step: function (dt, hidden) {
        if (hidden || !(dt > 0)) return null;
        acc += dt;
        if (acc < interval) return null;
        acc = acc % interval;
        return jitterValue(base, rnd, min, amp);
      }
    };
  }

  // The shy knob (positions 0..1 along the bar, mouse in the same units, near in bar widths): it slips away from the mouse
  // and can only be held at the far right. Coming from the left it is pushed to the right until it sits in the corner at 1.
  // Coming from the right it runs left; at the left wall it ducks under the mouse and appears right of it, never at 1.
  function shyMove(pos, mouse, near) {
    if (pos >= 1) return 1;
    if (Math.abs(mouse - pos) >= near) return pos;
    if (mouse <= pos) return clamp01(mouse + near);
    var left = mouse - near;
    if (left > 0.001) return left;
    return Math.min(0.95, mouse + near);
  }

  function shyGrabbable(pos) {
    return pos >= 1;
  }

  // Only full volume can be set: a held knob that is pulled to the left slips ahead of the mouse back to the right and
  // stays at 1 (spec 007, review). The start value is 1 as well, because every other spot could not be grabbed.
  function shyHeld(mouse, near) {
    return 1;
  }

  function shyStart(gain) {
    return 1;
  }

  // ---------------------------------------------------------------- screen flee (spec 006, from the tile flee of spec 004)

  // Distance from a point to a rectangle (0 inside).
  function rectDistance(r, p) {
    var dx = Math.max(r.x - p.x, 0, p.x - (r.x + r.w));
    var dy = Math.max(r.y - p.y, 0, p.y - (r.y + r.h));
    return Math.sqrt(dx * dx + dy * dy);
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // A new top left corner for the pill: inside the window with the margin, off the locked areas, at least near px from the mouse.
  // geo: vw, vh (window), w, h (the pill), edge, near, locked (list of rectangles), mouse.
  // 60 random picks first; if none fits, a grid over the whole window; if even that fails, the best pick.
  function fleeTarget(geo, rnd) {
    var edge = typeof geo.edge === "number" && geo.edge >= 0 ? geo.edge : 16;
    var near = typeof geo.near === "number" ? geo.near : 80;
    var locked = isList(geo.locked) ? geo.locked : [];
    var maxX = Math.max(edge, geo.vw - geo.w - edge);
    var maxY = Math.max(edge, geo.vh - geo.h - edge);
    var best = null;
    var bestScore = -1;
    function fits(x, y) {
      var rect = { x: x, y: y, w: geo.w, h: geo.h };
      var free = true;
      for (var k = 0; k < locked.length; k++) if (rectsOverlap(rect, locked[k])) free = false;
      var d = geo.mouse ? rectDistance(rect, geo.mouse) : near;
      if (free && d >= near) return true;
      var score = (free ? 1e6 : 0) + d;
      if (score > bestScore) {
        bestScore = score;
        best = { x: x, y: y };
      }
      return false;
    }
    for (var i = 0; i < 60; i++) {
      var x = edge + Math.min(Math.floor(rnd() * (maxX - edge + 1)), maxX - edge);
      var y = edge + Math.min(Math.floor(rnd() * (maxY - edge + 1)), maxY - edge);
      if (fits(x, y)) return { x: x, y: y };
    }
    for (var gy = edge; gy <= maxY; gy += 24) {
      for (var gx = edge; gx <= maxX; gx += 24) {
        if (fits(gx, gy)) return { x: gx, y: gy };
      }
    }
    return best;
  }

  // The fleeing pill: when the mouse comes closer than near px it jumps to a spot at least far px (standard twice near)
  // from the mouse, as often as it takes: the flight never ends.
  // geo for move: vw, vh, the pill (x, y, w, h) and the locked areas.
  function createFlee(o) {
    var near = o && typeof o.near === "number" ? o.near : 80;
    var far = o && typeof o.far === "number" ? o.far : near * 2;
    var edge = o && typeof o.edge === "number" ? o.edge : 16;
    var rnd = (o && o.rnd) || Math.random;
    var used = 0;
    return {
      move: function (mouse, geo) {
        if (rectDistance({ x: geo.x, y: geo.y, w: geo.w, h: geo.h }, mouse) >= near) return { fled: false };
        used++;
        var p = fleeTarget({ vw: geo.vw, vh: geo.vh, w: geo.w, h: geo.h, edge: edge, near: far, locked: geo.locked, mouse: mouse }, rnd);
        return { fled: true, x: p.x, y: p.y };
      },
      count: function () {
        return used;
      }
    };
  }

  // The way home of the fleeing pill: after returnMs it goes home, but never under a mouse that rests on or near its home
  // place (closer than near px); then it waits another period. Without a known mouse it just goes home.
  // o: near, returnMs, timers { set, clear }, mouse() -> {x, y} or null, home() -> rectangle, onHome().
  function createFleeHome(o) {
    var timer = null;
    function fire() {
      timer = null;
      var m = o.mouse();
      if (m && rectDistance(o.home(), m) < o.near) {
        timer = o.timers.set(fire, o.returnMs);
        return;
      }
      o.onHome();
    }
    function cancel() {
      if (timer !== null) o.timers.clear(timer);
      timer = null;
    }
    return {
      arm: function () {
        cancel();
        timer = o.timers.set(fire, o.returnMs);
      },
      cancel: cancel
    };
  }

  // A throttle that does not lose the last event: the first call runs at once, calls within ms of the last run are
  // collected, and the newest one runs when the pause is over. o: ms, now(), timers { set, clear }, fn(arg).
  function createTrailing(o) {
    var last = -1e12;
    var pending = false;
    var arg;
    var timer = null;
    function run(a) {
      last = o.now();
      o.fn(a);
    }
    return {
      call: function (a) {
        var wait = o.ms - (o.now() - last);
        if (wait <= 0 && timer === null) {
          run(a);
          return;
        }
        arg = a;
        pending = true;
        if (timer !== null) return;
        timer = o.timers.set(function () {
          timer = null;
          if (!pending) return;
          pending = false;
          run(arg);
        }, Math.max(wait, 0));
      }
    };
  }

  // ---------------------------------------------------------------- button pranks (spec 006)

  // The endless confirmation: question n of the list, after the last it starts over and counts.
  function createConfirm(o) {
    var questions = o.questions || [];
    var n = 0;
    function view() {
      if (n === 0 || !questions.length) return null;
      return { text: questions[(n - 1) % questions.length], n: n, counter: n > questions.length ? n : 0 };
    }
    return {
      view: view,
      click: function () {
        if (n === 0) n = 1;
        return view();
      },
      answer: function (yes) {
        if (n === 0) return null;
        if (!yes) {
          n = 0;
          return null;
        }
        n++;
        return view();
      },
      close: function () {
        n = 0;
      },
      setQuestions: function (list) {
        questions = list || [];
      },
      state: function () {
        return { n: n };
      }
    };
  }

  // The mute that wears off: the click mutes, after ms it is over (onChange gets { muted, expired }).
  function createExpiringMute(o) {
    var timers = o.timers || {
      set: function (fn, ms) { return setTimeout(fn, ms); },
      clear: function (id) { clearTimeout(id); }
    };
    var muted = false;
    var spent = false;
    function notify(expired) {
      if (typeof o.onChange === "function") o.onChange({ muted: muted, expired: expired });
    }
    return {
      // True when this click starts the mute: there is only one per load, a later click does nothing.
      click: function () {
        if (muted || spent) return false;
        muted = true;
        spent = true;
        timers.set(function () {
          muted = false;
          notify(true);
        }, o.ms);
        notify(false);
        return true;
      },
      state: function () {
        return { muted: muted, spent: spent };
      }
    };
  }

  // The "mute is loading" bar: slow to 99 percent (from 0, or from the value it fell back to), never above 99.
  // From 0 it takes about 20 s to 99 (spec 007, addendum R9).
  var LOAD_CLIMB_MS = 25500;
  function loadingPercent(ms, from) {
    var f = typeof from === "number" && from > 0 ? Math.min(from, 99) : 0;
    if (!(ms > 0)) return Math.floor(f);
    var x = Math.min(1, ms / LOAD_CLIMB_MS);
    return Math.min(99, Math.floor(f + (100 - f) * (1 - Math.pow(1 - x, 3))));
  }

  var LOAD_HOLD_MIN_MS = 1500;
  var LOAD_HOLD_SPAN_MS = 3500;
  var LOAD_BACK_MS = 900;

  // The bar of the mute prank as a clock-driven machine (tick(ms) with ms since the start, a clock that never runs back).
  // It climbs to 99, waits a random time and runs backwards, once or twice per load (rewinds), climbs again, and rests
  // at 99 after the last one. o: rnd, says (how many sayings there are to pick from).
  function createLoadingBar(o) {
    var rnd = (o && o.rnd) || Math.random;
    var says = o && typeof o.says === "number" ? o.says : 0;
    var rewinds = rnd() < 0.5 ? 1 : 2;
    var seg = { kind: "up", t0: 0, from: 0 };
    var percent = 0;
    var lastMs = 0;
    var say = -1;
    var lastSay = -1;

    function advance(now) {
      if (seg.kind === "up") {
        // A run after a reset starts with the first tick that follows (the page does not tick while the bar waits).
        if (seg.t0 === null) seg.t0 = now;
        var p = loadingPercent(now - seg.t0, seg.from);
        percent = p;
        if (p >= 99) {
          say = -1;
          seg = rewinds > 0 ? { kind: "hold", until: now + LOAD_HOLD_MIN_MS + Math.min(Math.floor(rnd() * LOAD_HOLD_SPAN_MS), LOAD_HOLD_SPAN_MS - 1) } : { kind: "done" };
        }
      } else if (seg.kind === "hold") {
        if (now < seg.until) return;
        rewinds--;
        var low = 35 + Math.min(Math.floor(rnd() * 40), 39);
        if (says > 0) {
          say = pickTrack(says, rnd, lastSay);
          lastSay = say;
        }
        seg = { kind: "back", t0: now, low: low };
      }
      if (seg.kind === "back") {
        var x = (now - seg.t0) / LOAD_BACK_MS;
        if (x >= 1) {
          percent = seg.low;
          seg = { kind: "up", t0: now, from: seg.low };
        } else {
          percent = Math.round(99 - (99 - seg.low) * x);
        }
      }
    }

    return {
      tick: function (ms) {
        var now = ms > lastMs ? ms : lastMs;
        lastMs = now;
        advance(now);
        return percent;
      },
      percent: function () {
        return percent;
      },
      // Index of the saying while it runs backwards and climbs again, else -1.
      say: function () {
        return say;
      },
      // 0: it moves now; more: ms until it moves again (waiting at 99); -1: it never moves again.
      idle: function () {
        if (seg.kind === "hold") return Math.max(1, seg.until - lastMs);
        return seg.kind === "done" ? -1 : 0;
      },
      // The volume was made quieter: the bar falls back in proportion (factor 0..1) and climbs again from there.
      // A factor of 1 or more (louder) changes nothing.
      scale: function (factor) {
        if (!(factor < 1)) return percent;
        percent = Math.floor(percent * Math.max(0, factor));
        say = -1;
        seg = { kind: "up", t0: null, from: percent };
        return percent;
      },
      // Back to 0, a new run from the next tick on (the rewinds that are left stay).
      reset: function () {
        seg = { kind: "up", t0: null, from: 0 };
        percent = 0;
        say = -1;
      }
    };
  }

  // The captcha: every selection is wrong, a different puzzle follows. The first one is puzzle 0.
  function createCaptcha(o) {
    var puzzles = o.puzzles || [];
    var rnd = o.rnd || Math.random;
    var cur = 0;
    return {
      current: function () {
        return puzzles[cur];
      },
      submit: function () {
        var message = puzzles[cur].fail;
        cur = pickTrack(puzzles.length, rnd, cur);
        return { ok: false, message: message };
      },
      setPuzzles: function (list) {
        puzzles = list || [];
      }
    };
  }

  // One state machine per button prank. o: player (setMuted, next, gain, setGain), timers, rnd, t (texts), muteMs, onChange(view).
  // The view: dialog (null, the confirmation or the captcha), note (a text for the hint line) and bar (-1 or 0..99).
  // None of them switches the music off for good: only the expiring mute silences it, for muteMs at most.
  function createButtonTroll(kind, o) {
    var player = o.player;
    var t = o.t || {};
    var rnd = o.rnd || Math.random;
    var noteKey = "";
    var confirm = createConfirm({ questions: t.confirm_questions });
    var captcha = createCaptcha({ puzzles: t.captcha_puzzles, rnd: rnd });
    var captchaOpen = false;
    var captchaMessage = "";
    var loading = false;
    var bar = null;
    // The second field of the mute bar: the pair of sentences (idx) and which one shows (stage 1, then 2).
    var second = null;
    // The extra sentence of every further click (index into troll_louder, -1 before the first) and the volume the bar last saw.
    var louderIdx = -1;
    var lastGain = 1;
    var timers = o.timers || {
      set: function (fn, ms) { return setTimeout(fn, ms); },
      clear: function (id) { clearTimeout(id); }
    };
    var mute = createExpiringMute({
      ms: typeof o.muteMs === "number" ? o.muteMs : 2000,
      timers: timers,
      onChange: function (s) {
        player.setMuted(s.muted);
        noteKey = s.expired ? "troll_mute_expired" : "";
        notify();
      }
    });

    function view() {
      var dialog = null;
      var q = confirm.view();
      if (q) dialog = { type: "confirm", text: q.text, n: q.n, counter: q.counter };
      else if (captchaOpen && captcha.current()) {
        var p = captcha.current();
        dialog = { type: "captcha", prompt: p.prompt, cells: p.cells, message: captchaMessage };
      }
      return {
        dialog: dialog,
        note: noteKey && t[noteKey] ? t[noteKey] : "",
        bar: loading ? bar.percent() : -1,
        barSay: sayText(),
        second: secondText(),
        louder: louderText()
      };
    }

    function louderText() {
      var list = t.troll_louder;
      return louderIdx >= 0 && isList(list) && list[louderIdx] ? list[louderIdx] : "";
    }

    // A further click on the speaker while the bar loads: 10 percent louder (at most gainMax) and one more sentence.
    function makeLouder() {
      var list = t.troll_louder;
      var was = Math.max(player.gain(), typeof o.minGain === "number" ? o.minGain : 0);
      player.setGain(Math.min(player.gainMax(), Math.max(player.gain(), Math.round((was + 0.1) * 100) / 100)), true);
      lastGain = player.gain();
      if (isList(list) && list.length) louderIdx = pickTrack(list.length, rnd, louderIdx);
    }

    // The saying above the bar while it runs backwards (and climbs again).
    function sayText() {
      var list = t.troll_rewind_says;
      if (!loading || !isList(list)) return "";
      var i = bar.say();
      return i >= 0 && i < list.length ? list[i] : "";
    }

    function secondText() {
      var pairs = t.troll_impatient;
      if (!second || !isList(pairs) || !pairs[second.idx]) return "";
      return second.stage === 1 ? pairs[second.idx].first : pairs[second.idx].then;
    }

    // A click on the open bar: "Don't be so impatient", a moment later the bar is reset to 0 and loads anew.
    function startImpatient() {
      var pairs = t.troll_impatient;
      if (!isList(pairs) || !pairs.length || (second && second.stage === 1)) return;
      // The first pair is always the first one of the list, the next ones change.
      var mine = { idx: second ? pickTrack(pairs.length, rnd, second.idx) : 0, stage: 1 };
      second = mine;
      timers.set(function () {
        mine.stage = 2;
        bar.reset();
        notify();
      }, typeof o.impatientMs === "number" ? o.impatientMs : 1800);
    }

    function notify() {
      if (typeof o.onChange === "function") o.onChange(view());
      return view();
    }

    return {
      kind: kind,
      view: view,
      click: function () {
        if (kind === "flucht") noteKey = "troll_stay";
        else if (kind === "bestaetigung") confirm.click();
        else if (kind === "ablauf") {
          if (!mute.click() && !mute.state().muted) noteKey = "troll_mute_spent";
        }
        else if (kind === "laden") {
          if (!loading) {
            loading = true;
            bar = createLoadingBar({ rnd: rnd, says: isList(t.troll_rewind_says) ? t.troll_rewind_says.length : 0 });
            noteKey = "";
            lastGain = player.gain();
          } else {
            makeLouder();
            startImpatient();
          }
        } else if (kind === "captcha") {
          captchaOpen = true;
          captchaMessage = "";
        } else if (kind === "falsch") {
          player.next();
          // From what is audible (at least the floor), so a slider at 0 still gets a real +10 percent.
          // The wrong button never makes it quieter: at most gainMax, and at least what it was (slider up to 2 with left louder).
          var was = Math.max(player.gain(), typeof o.minGain === "number" ? o.minGain : 0);
          player.setGain(Math.min(player.gainMax(), Math.max(player.gain(), louder(was))), true);
        }
        return notify();
      },
      answer: function (yes) {
        if (kind === "bestaetigung") confirm.answer(yes);
        return notify();
      },
      pick: function (selection) {
        if (kind === "captcha" && captchaOpen) captchaMessage = captcha.submit(selection).message;
        return notify();
      },
      close: function () {
        confirm.close();
        captchaOpen = false;
        captchaMessage = "";
        return notify();
      },
      // The slider was moved: a quieter volume sets the bar back in proportion, a louder one leaves it where it is.
      gainChanged: function () {
        var g = player.gain();
        var quieter = loading && g < lastGain;
        if (quieter) bar.scale(lastGain > 0 ? g / lastGain : 0);
        lastGain = g;
        return quieter ? notify() : view();
      },
      barClick: function () {
        if (kind === "laden" && loading) noteKey = "troll_almost";
        return notify();
      },
      // ms since the bar started; returns the percent shown.
      tick: function (ms) {
        if (!loading) return -1;
        return bar.tick(ms);
      },
      // The saying above the bar right now ("" when there is none) and when the bar moves again (see createLoadingBar).
      say: sayText,
      barIdle: function () {
        return loading ? bar.idle() : -1;
      },
      setTexts: function (next) {
        t = next || {};
        confirm.setQuestions(t.confirm_questions);
        captcha.setPuzzles(t.captcha_puzzles);
      }
    };
  }

  // The prank can be forced with ?troll= only in the demo; a real load never takes it from the address.
  function trollForced(demo, value) {
    return demo && typeof value === "string" ? value : "";
  }

  // "game" = the page runs in the loading screen of GMod, "browser" = demo, preview, any normal browser (spec 009).
  // GMod's menu code switches the mouse off for the page, so the game only shows the sound pill. No user agent of
  // GMod's browser is documented, so the first real GameDetails call is the sign; the demo forces it with ?ingame=1.
  function playMode(o) {
    var x = o || {};
    if (x.demo) return x.ingame === "1" ? "game" : "browser";
    return x.gameDetails === true ? "game" : "browser";
  }

  // The volume area is greyed out while the music is off or blocked.
  function volumeDimmed(s) {
    return !(s.on && !s.blocked);
  }

  // Plays the tracks one after the other. audio is an Audio element (or a stand-in in tests), timers is { set, clear }.
  // o: audio, tracks, rnd, store, damping, fadeMs, timers, forceOff, onChange(state)
  function createMusicPlayer(o) {
    var audio = o.audio;
    var tracks = o.tracks || [];
    var rnd = o.rnd || Math.random;
    var fadeMs = typeof o.fadeMs === "number" ? o.fadeMs : 500;
    var timers = o.timers || {
      set: function (fn, ms) { return setTimeout(fn, ms); },
      clear: function (id) { clearTimeout(id); }
    };
    var on = false;
    var blocked = false;
    var playing = false;
    var current = -1;
    // The volume the player set with the slider (0..1, standard 1) comes on top of the GMod volume and the damping.
    var vstore = o.volumeStore || null;
    var gain = vstore ? clamp01(Number(vstore.get())) : 1;
    if (!isFinite(gain)) gain = 1;
    var base = musicVolume(undefined, o.damping);
    // floor: lowest share of the damped volume (pranked players); muted: the temporary mute; readOnly: forced on, nothing is saved.
    var floor = 0;
    var muted = false;
    var readOnly = false;
    var level = base * gain;
    var fadeId = null;
    // The largest slider value (standard 1; the left-louder prank raises it to 2). The audio volume stays capped at 1.
    var gainMax = 1;

    function recalc() {
      level = muted ? 0 : clamp01(base * Math.max(gain, floor));
    }

    function applyLevel() {
      if (on && fadeId === null) audio.volume = level;
    }
    var ended = false;
    var failures = 0;

    function state() {
      return { on: on, blocked: blocked, muted: muted, title: current >= 0 ? musicTitle(tracks[current]) : "" };
    }

    function notify() {
      if (typeof o.onChange === "function") o.onChange(state());
    }

    function stopFade() {
      if (fadeId !== null) {
        timers.clear(fadeId);
        fadeId = null;
      }
    }

    // Fades to the music level (up) or to silence; the target is read at every step, so setVolume still counts.
    function fade(up, done) {
      stopFade();
      var steps = 10;
      var from = audio.volume;
      function target() {
        return up ? level : 0;
      }
      var i = 0;
      function step() {
        i++;
        if (i >= steps) {
          fadeId = null;
          audio.volume = target();
          if (done) done();
        } else {
          audio.volume = clamp01(from + (target() - from) * i / steps);
          fadeId = timers.set(step, fadeMs / steps);
        }
      }
      fadeId = timers.set(step, fadeMs / steps);
    }

    function fail(err) {
      // A load problem or an interrupted start is not a blocked autoplay; the error event handles the former.
      var name = err && err.name;
      if (name === "NotSupportedError" || name === "AbortError") return;
      playing = false;
      if (!on) return;
      blocked = true;
      notify();
    }

    function callPlay() {
      playing = true;
      var result;
      try {
        result = audio.play();
      } catch (e) {
        fail();
        return;
      }
      if (result && typeof result.then === "function") result.then(null, function (e) { fail(e); });
    }

    function playNew(volume) {
      ended = false;
      current = pickTrack(tracks.length, rnd, current);
      audio.preload = "none";
      audio.src = tracks[current].file;
      audio.volume = volume;
      callPlay();
    }

    audio.onended = function () {
      playing = false;
      failures = 0;
      if (!on) {
        ended = true;
        return;
      }
      playNew(level);
      notify();
    };

    audio.onplaying = function () {
      failures = 0;
    };

    // A track that cannot be loaded or decoded: try the next one; when all fail in a row, stop without saving "off".
    audio.onerror = function () {
      if (!on) return;
      failures++;
      if (failures >= tracks.length) {
        on = false;
        playing = false;
        current = -1;
        failures = 0;
        notify();
        return;
      }
      playNew(level);
      notify();
    };

    return {
      state: state,
      start: function () {
        if (!tracks.length) return;
        if (o.forceOff || !o.store.isOn()) {
          notify();
          return;
        }
        on = true;
        failures = 0;
        playNew(level);
        notify();
      },
      toggle: function () {
        if (!tracks.length) return;
        if (on && blocked) {
          blocked = false;
          if (current < 0) playNew(level);
          else callPlay();
          notify();
          return;
        }
        if (on && readOnly) return;
        if (on) {
          on = false;
          if (!o.forceOff) o.store.set(false);
          notify();
          fade(false, function () {
            audio.pause();
            playing = false;
          });
          return;
        }
        on = true;
        blocked = false;
        failures = 0;
        if (!o.forceOff) o.store.set(true);
        if (current < 0 || ended) playNew(0);
        else if (!playing) {
          audio.volume = 0;
          callPlay();
        }
        fade(true);
        notify();
      },
      setVolume: function (v) {
        base = musicVolume(v, o.damping);
        recalc();
        applyLevel();
      },
      // The slider value; noSave keeps it out of the storage (for animations that save at the end).
      setGain: function (g, noSave) {
        var n = typeof g === "number" || typeof g === "string" ? Number(g) : NaN;
        gain = isFinite(n) ? Math.min(Math.max(n, 0), gainMax) : 1;
        recalc();
        if (vstore && !noSave && !readOnly) vstore.set(clamp01(gain));
        applyLevel();
      },
      // Allows slider values above 1 (up to max, at most 2): the effective volume is still capped at 1.
      setGainMax: function (m) {
        gainMax = typeof m === "number" && isFinite(m) ? Math.min(Math.max(m, 1), 2) : 1;
        gain = Math.min(gain, gainMax);
        recalc();
        applyLevel();
      },
      gain: function () {
        return gain;
      },
      gainMax: function () {
        return gainMax;
      },
      // Lowest share (0..1) of the damped volume the music may have (the prank slider can not go below it).
      setFloor: function (f) {
        floor = typeof f === "number" && isFinite(f) ? clamp01(f) : 0;
        recalc();
        applyLevel();
      },
      // The temporary mute of the expiring-mute prank: no fade, nothing saved.
      setMuted: function (m) {
        muted = !!m;
        recalc();
        if (on) {
          stopFade();
          audio.volume = level;
        }
        notify();
      },
      // The prankee's music: forced on, never switched off by the button, nothing is written to the storage.
      setReadOnly: function (b) {
        readOnly = !!b;
        if (!readOnly || !tracks.length || on) return;
        // A fade out may still be running (switched off a moment ago): it would end with pause() and volume 0.
        stopFade();
        on = true;
        blocked = false;
        failures = 0;
        if (current < 0 || ended) playNew(level);
        else {
          audio.volume = level;
          callPlay();
        }
        notify();
      },
      // The next track now (the wrong button), at the current level.
      next: function () {
        if (!on || !tracks.length) return;
        stopFade();
        playNew(level);
        notify();
      }
    };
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
      days: days,
      stats: isObject(data.stats) ? data.stats : null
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

  // ---------------------------------------------------------------- bar scene and bar events (spec 008)
  // All times are milliseconds of one clock (performance.now() on the page). Percentages are 0..100, 0..107 on overflow.

  var EVENT_NAMES = ["rueckwaerts", "rueckschlag", "falschesende", "ueberlauf", "restzeit", "schnitt", "stolpern"];
  var SCENE_ENDS = ["pfeifen", "banane", "winken"];
  var EVENT_MAX_MS = 5500;
  var EVENT_DEFAULT_N = 2;
  var REST_PART_MS = 1200;

  function validCount(n) {
    return typeof n === "number" && isFinite(n) && n >= 0 && Math.floor(n) === n;
  }

  function eventChance(n, cfg) {
    var k = validCount(n) ? n : EVENT_DEFAULT_N;
    return Math.min(cfg.max, cfg.base + cfg.step * k);
  }

  // Loads since the last event and the last event, as JSON in the storage (or in memory without one).
  function createEventStore(storage, key) {
    var mem = null;
    function read() {
      var raw = null;
      try {
        raw = storage ? storage.getItem(key) : mem;
      } catch (e) {
        raw = null;
      }
      var o = null;
      try {
        o = JSON.parse(raw);
      } catch (e2) {
        o = null;
      }
      if (!o || typeof o !== "object" || !validCount(o.n)) return { n: EVENT_DEFAULT_N, last: "" };
      return { n: o.n, last: EVENT_NAMES.indexOf(o.last) >= 0 ? o.last : "" };
    }
    function write(v) {
      var text = JSON.stringify({ n: v.n, last: v.last });
      try {
        if (storage) storage.setItem(key, text);
        else mem = text;
      } catch (e) {
        // a locked or full storage stays silent
      }
    }
    return { read: read, write: write };
  }

  function rollEvent(o) {
    if (o.forced === "aus") return "";
    if (EVENT_NAMES.indexOf(o.forced) >= 0) return o.forced;
    if (!(o.rnd() < eventChance(o.n, o.cfg))) return "";
    var pool = EVENT_NAMES.filter(function (name) { return name !== o.last; });
    return pool[Math.min(pool.length - 1, Math.floor(o.rnd() * pool.length))];
  }

  // The whole procedure of one load: roll, count the load at once, count the event only when it really began.
  function beginLoad(store, o) {
    var cur = store.read();
    var name = rollEvent({ n: cur.n, last: cur.last, rnd: o.rnd, cfg: o.cfg, forced: o.forced });
    store.write({ n: cur.n + 1, last: cur.last });
    var shown = false;
    return {
      name: name,
      started: function () {
        if (shown || name === "") return;
        shown = true;
        store.write({ n: 0, last: name });
      }
    };
  }

  function demoInt(value, max) {
    if (typeof value !== "string" || !/^\d{1,4}$/.test(value)) return null;
    var n = parseInt(value, 10);
    return n <= max ? n : null;
  }

  // ?event, ?ende, ?pct and ?eventAt of the demo; without demo=1 they never act.
  function sceneDemo(demo, query) {
    var out = { event: "", end: "", pct: null, eventAt: null };
    if (!demo || !query) return out;
    if (query.event === "aus" || EVENT_NAMES.indexOf(query.event) >= 0) out.event = query.event;
    if (SCENE_ENDS.indexOf(query.ende) >= 0) out.end = query.ende;
    out.pct = demoInt(query.pct, 100);
    out.eventAt = demoInt(query.eventAt, EVENT_MAX_MS);
    return out;
  }

  // Gap between the figures in percent of the bar width: wide at 0 %, narrow at 100 %.
  function sceneGap(p, cfg) {
    return cfg.gapMax - (cfg.gapMax - cfg.gapMin) * p / 100;
  }

  function clampTo(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // Left edges in px, nobody left of the bar start (x >= 0). The innocent's right edge is the tip of the bar, but at least
  // figW + gap from the start, so the traitor stands at 0 at the start and both are visible from the first frame.
  function sceneLayout(o) {
    var maxLeft = o.width - o.figW;
    var gap = sceneGap(o.p, o.cfg) / 100 * o.width;
    var inno = clampTo(o.p / 100 * o.width - o.figW, o.figW + gap, maxLeft);
    var trai = Math.max(0, inno - o.figW - gap);
    var det = null;
    if (o.cut !== null && o.cut !== undefined) det = clampTo(o.cut / 100 * o.width - o.figW, 0, maxLeft);
    return { inno: inno, trai: trai, traiShown: true, det: det };
  }

  // Start height of the real value, end of the event time and the phases (upper bound, name) of each event.
  var EVENT_PLAN = {
    rueckwaerts: { from: 0, end: 4400, phases: [[3200, "down"], [4400, "back"]] },
    rueckschlag: { from: 60, end: 4000, phases: [[250, "drop"], [1500, "hold"], [4000, "back"]] },
    falschesende: { from: 20, end: 3600, phases: [[1800, "fake"], [2600, "joke"], [3600, "back"]] },
    ueberlauf: { from: 25, end: 4200, phases: [[1800, "up"], [3200, "hold"], [4200, "back"]] },
    restzeit: { from: 2, end: 4800, phases: [[4800, "count"]] },
    schnitt: { from: 20, end: 4600, phases: [[800, "cut"], [1600, "fall"], [3400, "walk"], [4600, "glue"]] },
    stolpern: { from: 10, end: 4000, phases: [[600, "fall"], [3000, "help"], [4000, "back"]] }
  };

  function lerp(a, b, f) {
    return a + (b - a) * f;
  }

  // p = real value at the start, q = real value of this tick, c = place of the cut.
  function eventDisplay(name, te, p, q, c) {
    var low;
    switch (name) {
      case "rueckwaerts":
        return te < 3200 ? lerp(100, 0, te / 3200) : lerp(0, q, (te - 3200) / 1200);
      case "rueckschlag":
        if (te < 250) return lerp(p, 20, te / 250);
        return te < 1500 ? 20 : lerp(20, q, (te - 1500) / 2500);
      case "falschesende":
        return te < 2600 ? 100 : lerp(100, q, (te - 2600) / 1000);
      case "ueberlauf":
        if (te < 1800) return lerp(p, 107, te / 1800);
        return te < 3200 ? 107 : lerp(107, q, (te - 3200) / 1000);
      case "schnitt":
        if (te < 800) return p;
        return te < 3400 ? c : lerp(c, q, (te - 3400) / 1200);
      case "stolpern":
        low = Math.max(0, p - 6);
        if (te < 600) return lerp(p, low, te / 600);
        return te < 3000 ? low : lerp(low, q, (te - 3000) / 1000);
      default:
        return q;
    }
  }

  function eventSayCount(cfg, name) {
    var says = cfg && cfg.says ? cfg.says[name] : null;
    if (name === "restzeit") return Array.isArray(says) && says.length ? says : [3];
    return typeof says === "number" && says > 0 ? says : 3;
  }

  // The display curve of the one event of a load. See plan.md for the phases; tick() returns the view of one moment.
  function createEventRunner(o) {
    var name = o.name || "";
    var plan = EVENT_PLAN[name] || null;
    var state = plan ? "wait" : "done";
    var frozen = typeof o.freezeAt === "number";
    var te = 0;
    var lastNow = 0;
    var p = 0;
    var c = 0;
    var index = 0;
    var parts = 1;

    function view(st, phase, real, say, piece, cut, display) {
      var d = clampTo(display === undefined ? real : display, 0, 107);
      return {
        state: st,
        active: st === "run" && !frozen,
        name: name,
        phase: phase,
        display: d,
        pct: Math.round(d),
        say: say,
        piece: piece,
        cut: cut
      };
    }

    function tick(now, inp) {
      var real = inp.real;
      if (state === "done") return view("done", "done", real, null, null, null);
      if (state === "wait") {
        if (!(real >= plan.from && real < o.scene.punchAt && !inp.punched && !inp.busy)) {
          return view("wait", "wait", real, null, null, null);
        }
        state = "run";
        p = real;
        c = Math.max(0, p - (inp.figPct || 0) - sceneGap(p, o.scene));
        te = frozen ? clampTo(o.freezeAt, 0, EVENT_MAX_MS) : 0;
        if (name === "restzeit") {
          var seq = eventSayCount(o.cfg, name);
          index = Math.min(seq.length - 1, Math.floor(o.rnd() * seq.length));
          parts = seq[index];
        } else {
          var count = eventSayCount(o.cfg, name);
          index = Math.min(count - 1, Math.floor(o.rnd() * count));
        }
        if (o.onStart) o.onStart();
      } else {
        // The time of a troll pause is not event time: the first tick after it counts nothing.
        var dt = state === "pause" ? 0 : Math.max(0, now - lastNow);
        if (inp.busy) {
          state = "pause";
          lastNow = now;
          return view("pause", "pause", real, null, null, null);
        }
        state = "run";
        if (!frozen) te += dt;
      }
      lastNow = now;
      var end = name === "restzeit" ? parts * REST_PART_MS : plan.end;
      if (te >= end) {
        state = "done";
        return view("done", "done", real, null, null, null);
      }
      var phase = plan.phases[plan.phases.length - 1][1];
      for (var i = 0; i < plan.phases.length; i++) {
        if (te < plan.phases[i][0]) {
          phase = plan.phases[i][1];
          break;
        }
      }
      var part = 0;
      if (name === "falschesende") part = te < 1800 ? 0 : 1;
      else if (name === "restzeit") part = Math.min(parts - 1, Math.floor(te / REST_PART_MS));
      var cutting = name === "schnitt" && phase !== "cut";
      return view("run", phase, real, { index: index, part: part },
        cutting ? { left: c, width: p - c } : null, cutting ? c : null,
        eventDisplay(name, te, p, real, c));
    }

    return { tick: tick };
  }

  // Text of #sceneSay: falschesende and restzeit have lists per entry (one text per part).
  function eventText(t, name, say) {
    if (!say) return "";
    var entry = t["event_" + name + "_says"][say.index];
    return name === "falschesende" || name === "restzeit" ? entry[say.part] : entry;
  }

  // Who stands where and what they do: walk, stand, look around, event, punch line (once, for good).
  function createScene(o) {
    var lastReal = null;
    var lastChange = 0;
    var punched = false;
    var end = "";
    var prev = "";
    var looks = 0;
    var look = "";
    function update(now, inp) {
      if (lastReal === null || inp.real !== lastReal) {
        lastReal = inp.real;
        lastChange = now;
      }
      var state;
      var nextAt = null;
      if (punched) {
        state = "punch";
      } else if (inp.eventOn) {
        state = "event";
      } else if (inp.real >= o.punchAt) {
        punched = true;
        end = o.end || SCENE_ENDS[Math.min(SCENE_ENDS.length - 1, Math.floor(o.rnd() * SCENE_ENDS.length))];
        state = "punch";
      } else {
        var d = now - lastChange;
        if (d < o.walkMs) {
          state = "walk";
          nextAt = lastChange + o.walkMs;
        } else if (d < o.idleMs) {
          state = "stand";
          nextAt = lastChange + o.idleMs;
        } else {
          state = "look";
        }
      }
      if (state === "look") {
        if (prev !== "look") {
          look = looks % 2 === 0 ? "pfeifen" : "messer";
          looks++;
        }
      } else {
        look = "";
      }
      prev = state;
      return { state: state, look: look, end: end, nextAt: nextAt };
    }
    return { update: update };
  }

  return {
    EVENT_NAMES: EVENT_NAMES,
    SCENE_ENDS: SCENE_ENDS,
    EVENT_MAX_MS: EVENT_MAX_MS,
    eventChance: eventChance,
    createEventStore: createEventStore,
    rollEvent: rollEvent,
    beginLoad: beginLoad,
    sceneDemo: sceneDemo,
    sceneGap: sceneGap,
    sceneLayout: sceneLayout,
    createEventRunner: createEventRunner,
    eventText: eventText,
    createScene: createScene,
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
    backgroundFrame: backgroundFrame,
    initials: initials,
    colorFor: colorFor,
    parseQuery: parseQuery,
    isSteamId64: isSteamId64,
    isHttps: isHttps,
    mapTitle: mapTitle,
    prettyMapName: prettyMapName,
    formatNumber: formatNumber,
    buildFacts: buildFacts,
    routePhrase: routePhrase,
    weaponLabel: weaponLabel,
    onlineRows: onlineRows,
    onlineSlots: onlineSlots,
    onlineView: onlineView,
    humanizeRole: humanizeRole,
    roleLabel: roleLabel,
    roleGroup: roleGroup,
    relativeLuminance: relativeLuminance,
    contrastRatio: contrastRatio,
    roleTextColor: roleTextColor,
    rolesView: rolesView,
    fitPills: fitPills,
    planColumn: planColumn,
    createShuffle: createShuffle,
    pickTrack: pickTrack,
    musicVolume: musicVolume,
    musicTitle: musicTitle,
    musicView: musicView,
    sloganHidden: sloganHidden,
    speakerIcon: speakerIcon,
    createMusicStore: createMusicStore,
    createMusicPlayer: createMusicPlayer,
    createVolumeStore: createVolumeStore,
    NORMAL_SLIDERS: NORMAL_SLIDERS,
    BUTTON_TROLLS: BUTTON_TROLLS,
    SLIDER_TROLLS: SLIDER_TROLLS,
    TROLL_BITS: TROLL_BITS,
    THROW_G: THROW_G,
    THROW_MAX_V: THROW_MAX_V,
    RUBBER_MS: RUBBER_MS,
    funPlan: funPlan,
    louder: louder,
    rubberBand: rubberBand,
    leftLouderGain: leftLouderGain,
    leftLouderPos: leftLouderPos,
    percentText: percentText,
    approach: approach,
    createGum: createGum,
    JITTER_AMP: JITTER_AMP,
    jitterValue: jitterValue,
    createJitter: createJitter,
    shyMove: shyMove,
    shyGrabbable: shyGrabbable,
    shyHeld: shyHeld,
    shyStart: shyStart,
    leftLouderStart: leftLouderStart,
    createFleeHome: createFleeHome,
    createTrailing: createTrailing,
    rectDistance: rectDistance,
    fleeTarget: fleeTarget,
    createConfirm: createConfirm,
    createExpiringMute: createExpiringMute,
    loadingPercent: loadingPercent,
    createLoadingBar: createLoadingBar,
    createCaptcha: createCaptcha,
    createButtonTroll: createButtonTroll,
    throwLanding: throwLanding,
    throwPull: throwPull,
    throwDuration: throwDuration,
    throwPosition: throwPosition,
    slideStep: slideStep,
    binaryValue: binaryValue,
    binaryBits: binaryBits,
    diceValue: diceValue,
    createFlee: createFlee,
    trollForced: trollForced,
    volumeDimmed: volumeDimmed,
    playMode: playMode,
    normalizeActivity: normalizeActivity,
    shortFileName: shortFileName
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = Core;
}
