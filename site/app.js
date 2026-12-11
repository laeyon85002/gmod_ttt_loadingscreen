/* DOM, GMod loading hooks, requests to the service and fallbacks. ES5 only. Data from the service is written with textContent only. */
(function () {
  "use strict";

  var DEMO_ID = "76561198000000001";
  var query = Core.parseQuery(window.location.search);
  var demo = query.demo === "1";
  // Demo never talks to the real service; "api" may point it to a local fake service.
  var serviceBase = demo ? (/^https?:\/\//i.test(query.api || "") ? query.api.replace(/\/+$/, "") : "") : CONFIG.serviceUrl;

  var lang = Core.pickLanguage(query.lang || (typeof navigator !== "undefined" ? navigator.language : ""));
  var t = LANG[lang];
  var progress = Core.createProgress();
  var statusSet = false;
  var steamId = Core.isSteamId64(query.s) ? query.s : "";
  var loaded = false;
  var fetchedPlayer = false;
  var state = { profile: null, activity: null, staff: [] };
  var ruleIndex = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function show(id, visible) {
    var el = $(id);
    var cls = (" " + el.className + " ").replace(" hide ", " ").replace(/^\s+|\s+$/g, "");
    el.className = visible ? cls : (cls ? cls + " hide" : "hide");
  }

  // ---------------------------------------------------------------- texts

  function applyLanguage() {
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = t[nodes[i].getAttribute("data-i18n")] || "";
    }
    document.documentElement.setAttribute("lang", lang);
    document.title = t.page_title;
    if (!statusSet) $("status").textContent = t.status_waiting;
    renderRule();
    renderMe();
    renderTeam();
  }

  function setLanguage(value) {
    var next = Core.pickLanguage(value);
    if (next === lang) return;
    lang = next;
    t = LANG[lang];
    applyLanguage();
  }

  // ---------------------------------------------------------------- progress

  function renderProgress() {
    var v = progress.value();
    $("pct").textContent = v + " %";
    $("fill").style.width = v + "%";
  }

  window.GameDetails = function (servername, serverurl, mapname, maxplayers, steamid, gamemode, volume, language) {
    if (language) setLanguage(language);
    if (mapname) setMap(mapname);
    $("server").textContent = servername || CONFIG.serverName;
    if (maxplayers) {
      $("slots").textContent = String(maxplayers);
      show("metaSlots", true);
    }
    if (gamemode) {
      $("mode").textContent = CONFIG.gamemodeNames[gamemode] || String(gamemode);
      show("metaMode", true);
    }
    if (!steamId && Core.isSteamId64(steamid)) {
      steamId = steamid;
      if (loaded) fetchPlayer();
    }
  };

  window.SetFilesTotal = function (total) {
    progress.setTotal(total);
    renderProgress();
  };

  window.SetFilesNeeded = function (needed) {
    progress.setNeeded(needed);
    renderProgress();
  };

  window.DownloadingFile = function (fileName) {
    $("file").textContent = Core.shortFileName(fileName, 70);
  };

  window.SetStatusChanged = function (status) {
    statusSet = true;
    $("status").textContent = status ? String(status) : t.status_waiting;
    progress.setStatus(status);
    renderProgress();
  };

  function setMap(name) {
    var el = $("map");
    el.textContent = name;
    el.className = ("mapname " + Core.mapSizeClass(name)).replace(/\s+$/, "");
  }

  // ---------------------------------------------------------------- avatars

  function setAvatar(el, url, name, id) {
    el.textContent = Core.initials(name);
    el.style.background = Core.colorFor(id || name);
    if (!Core.isHttps(url)) return;
    var img = new Image();
    img.onload = function () {
      el.textContent = "";
      el.appendChild(img);
    };
    img.alt = "";
    img.src = url;
  }

  // ---------------------------------------------------------------- player card

  function renderMe() {
    var profile = state.profile;
    var activity = state.activity;
    if (!profile && !activity) {
      show("meCard", false);
      return;
    }
    var name = (profile && profile.name) || t.player_fallback;
    var title = name;
    var sub = "";
    var spark = false;
    if (activity && activity.totalMinutes > 0) {
      title = Core.format(t.welcome_back, { name: name });
      var time = Core.formatDuration(activity.totalMinutes, t);
      var last = Core.formatLastSeen(activity.lastSeen, Core.todayString(new Date()), t);
      sub = last ? Core.format(t.played, { time: time, last: last }) : Core.format(t.played_only, { time: time });
      var path = Core.sparkPath(activity.days, 300, 60);
      $("sparkLine").setAttribute("d", path.line);
      $("sparkArea").setAttribute("d", path.area);
      spark = path.line !== "";
    } else if (activity) {
      title = Core.format(t.welcome_new, { name: name });
    }
    $("meTitle").textContent = title;
    $("meSub").textContent = sub;
    show("spark", spark);
    show("meCard", true);
  }

  // ---------------------------------------------------------------- team

  function renderTeam() {
    var box = $("team");
    box.textContent = "";
    var members = Core.selectStaff(state.staff, CONFIG.staffGroups);
    var shown = 0;
    for (var i = 0; i < members.length && shown < 6; i++) {
      var m = members[i];
      if (!m.name) continue;
      var cell = document.createElement("div");
      cell.className = "t";
      var pav = document.createElement("div");
      pav.className = "pav";
      setAvatar(pav, m.avatar, m.name, m.id);
      var nameEl = document.createElement("b");
      nameEl.textContent = m.name;
      var role = document.createElement("span");
      role.textContent = t["role_" + m.role] || "";
      cell.appendChild(pav);
      cell.appendChild(nameEl);
      cell.appendChild(role);
      box.appendChild(cell);
      shown++;
    }
    show("teamCard", shown > 0);
  }

  // ---------------------------------------------------------------- rules

  function renderRule() {
    var rules = CONFIG.rules;
    $("ruleHeading").textContent = Core.format(t.rule_heading, { n: ruleIndex + 1, total: rules.length });
    $("ruleNum").textContent = String(ruleIndex + 1);
    $("ruleText").textContent = rules[ruleIndex];
    var dots = $("dots").children;
    for (var i = 0; i < dots.length; i++) dots[i].className = i === ruleIndex ? "on" : "";
  }

  function startRules() {
    var dots = $("dots");
    for (var i = 0; i < CONFIG.rules.length; i++) dots.appendChild(document.createElement("span"));
    renderRule();
    setInterval(function () {
      ruleIndex = Core.nextIndex(ruleIndex, CONFIG.rules.length);
      renderRule();
    }, CONFIG.ruleMs);
  }

  // ---------------------------------------------------------------- backgrounds

  function startBackgrounds() {
    var list = CONFIG.backgrounds;
    var layers = [$("bgA"), $("bgB")];
    var front = 0;
    var current = 0;
    var busy = false;
    if (list.length < 2) return;
    layers[0].style.transitionDuration = layers[1].style.transitionDuration = CONFIG.fadeMs + "ms";

    function setOn(el, on) {
      el.className = "bgl " + (el === layers[0] ? "bg-a" : "bg-b") + (on ? " on" : "");
    }

    function crossTo(next) {
      if (busy) return;
      busy = true;
      var img = new Image();
      img.onload = function () {
        var back = layers[1 - front];
        var old = layers[front];
        back.style.backgroundImage = 'url("' + list[next] + '")';
        old.style.zIndex = "1";
        back.style.zIndex = "2";
        setOn(back, true);
        front = 1 - front;
        current = next;
        setTimeout(function () {
          setOn(old, false);
          busy = false;
        }, CONFIG.fadeMs + 100);
      };
      img.onerror = function () {
        busy = false;
      };
      img.src = list[next];
    }

    var start = Core.pickStart(list.length, Math.random);
    if (start !== 0) crossTo(start);
    setInterval(function () {
      crossTo(Core.nextIndex(current, list.length));
    }, CONFIG.backgroundMs);
  }

  // ---------------------------------------------------------------- service

  // cb(data) gets the parsed JSON, or null on any failure (timeout, status, bad JSON, no service).
  function getJson(path, cb) {
    if (!serviceBase) {
      cb(null);
      return;
    }
    var done = false;
    var xhr = new XMLHttpRequest();
    var timer = setTimeout(function () {
      finish(null);
      try { xhr.abort(); } catch (e) { /* ignore */ }
    }, CONFIG.requestTimeoutMs);

    function finish(data) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(data);
    }

    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || done) return;
      var data = null;
      if (xhr.status === 200) {
        try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; }
      }
      finish(data);
    };
    try {
      xhr.open("GET", serviceBase + path, true);
      xhr.send();
    } catch (e) {
      finish(null);
    }
  }

  function fetchPlayer() {
    if (fetchedPlayer || !steamId) return;
    fetchedPlayer = true;
    getJson("/v1/profiles?ids=" + steamId, function (data) {
      var p = data && data.profiles && data.profiles[steamId];
      if (p && typeof p.name === "string" && p.name) {
        state.profile = { name: p.name, avatar: p.avatar };
        setAvatar($("meAvatar"), p.avatar, p.name, steamId);
      }
      renderMe();
    });
    getJson("/v1/activity/" + steamId, function (data) {
      state.activity = Core.normalizeActivity(data);
      if (!state.profile) setAvatar($("meAvatar"), "", "", steamId);
      renderMe();
    });
  }

  function fetchStaff() {
    getJson("/v1/staff", function (data) {
      state.staff = data && data.staff && data.staff.length ? data.staff : [];
      renderTeam();
    });
  }

  function onLoad() {
    loaded = true;
    fetchPlayer();
    fetchStaff();
    if (demo) playDemo();
  }

  // ---------------------------------------------------------------- demo

  function playDemo() {
    window.GameDetails("SuperSport1988", "", query.m || "ttt_talsperre", 16, query.s || DEMO_ID, "terrortown", 0.5, query.lang || "de");
    var files = ["materials/talsperre/beton_01.vtf", "models/props/turbine.mdl", "sound/ttt/alarm.wav", "maps/ttt_talsperre.bsp"];
    var total = 140;
    var needed = total;
    var tick = 0;
    var phase = 0;
    function restart() {
      progress = Core.createProgress();
      statusSet = false;
      needed = total;
      phase = 0;
      tick = 0;
      $("file").textContent = "";
      $("status").textContent = t.status_waiting;
      renderProgress();
    }
    // Usual GMod order: server info, Workshop, client info, FastDL files, Lua.
    setInterval(function () {
      tick++;
      if (phase === 0) {
        if (tick === 1) window.SetStatusChanged("Retrieving server info...");
        if (tick === 3) window.SetStatusChanged("Workshop Complete");
        if (tick === 5) window.SetStatusChanged("Sending client info...");
        if (tick === 7) {
          window.SetStatusChanged("Client info sent!");
          window.SetFilesTotal(total);
          phase = 1;
        }
      } else if (phase === 1) {
        needed = Math.max(0, needed - 4);
        window.SetFilesNeeded(needed);
        window.DownloadingFile(files[needed % files.length]);
        if (needed === 0) { phase = 2; tick = 0; }
      } else {
        window.DownloadingFile("");
        if (tick === 2) window.SetStatusChanged("Starting Lua...");
        if (tick === 20) restart();
      }
    }, 250);
  }

  // ---------------------------------------------------------------- debug

  // ?debug=1 lists every hook call with its time, so the real order of a connect can be read off.
  var DEBUG_MAX_LINES = 400;

  function startDebugLog() {
    var started = new Date().getTime();
    var box = document.createElement("ol");
    box.className = "debuglog";
    document.body.appendChild(box);
    var names = ["GameDetails", "SetFilesTotal", "SetFilesNeeded", "DownloadingFile", "SetStatusChanged"];
    for (var i = 0; i < names.length; i++) wrapHook(names[i]);

    function wrapHook(name) {
      var inner = window[name];
      window[name] = function () {
        if (box.childNodes.length < DEBUG_MAX_LINES) {
          var line = document.createElement("li");
          line.textContent = Core.debugLine(new Date().getTime() - started, name, Array.prototype.slice.call(arguments));
          box.appendChild(line);
          box.scrollTop = box.scrollHeight;
        }
        return inner.apply(window, arguments);
      };
    }
  }

  // ---------------------------------------------------------------- start

  if (query.debug === "1") startDebugLog();

  $("brandName").textContent = CONFIG.serverName;
  $("slogan").textContent = CONFIG.slogan;
  $("server").textContent = CONFIG.serverName;
  $("logo").setAttribute("src", CONFIG.logo);
  if (query.m) setMap(query.m); else setMap(CONFIG.serverName);
  applyLanguage();
  startRules();
  startBackgrounds();
  renderProgress();

  if (document.readyState === "complete") onLoad();
  else window.addEventListener("load", onLoad, false);
})();
