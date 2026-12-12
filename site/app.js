/* DOM, GMod loading hooks, requests to the service and fallbacks. ES5 only. Data from the service is written with textContent only. */
(function () {
  "use strict";

  var DEMO_ID = "76561198000000001";
  var DEMO_STATES = { full: true, crowded: true, partial: true, offline: true };
  var MAP_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;
  var query = Core.parseQuery(window.location.search);
  var demo = query.demo === "1";
  var demoState = demo && DEMO_STATES[query.state] === true ? query.state : "full";
  // Demo never talks to the real service; "api" may point it to a local fake service. Without "api" the
  // demo answers from its own sample data (see demoData).
  var serviceBase = demo ? (/^https?:\/\//i.test(query.api || "") ? query.api.replace(/\/+$/, "") : "") : CONFIG.serviceUrl;
  var useSamples = demo && !serviceBase;
  // ?demo=1&pin=1 stops the rotation on the tallest saying and fact (for the preview pictures).
  var pin = demo && query.pin === "1";

  var lang = Core.pickLanguage(query.lang || (typeof navigator !== "undefined" ? navigator.language : ""));
  var t = LANG[lang];
  var progress = Core.createProgress();
  var statusSet = false;
  var steamId = Core.isSteamId64(query.s) ? query.s : "";
  var loaded = false;
  var fetchedPlayer = false;
  var state = { profile: null, activity: null, facts: null, online: null };
  var mapTechnical = CONFIG.serverName;
  var mapKnown = false;
  var mapDisplay = null;
  var mapFetchedFor = "";
  var maxPlayers = 0;
  var haveMode = false;
  var layoutTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function show(id, visible) {
    var el = $(id);
    var cls = (" " + el.className + " ").replace(" hide ", " ").replace(/^\s+|\s+$/g, "");
    el.className = visible ? cls : (cls ? cls + " hide" : "hide");
  }

  // ---------------------------------------------------------------- rotating texts

  // Shows the entries of a list one after the other in random rounds with a soft fade.
  function makeRotator(el, ms) {
    var list = [];
    var shuffle = Core.createShuffle(0, Math.random);
    var pinned = false;

    function showNext(fade) {
      if (!list.length) return;
      var text = list[shuffle.next()];
      if (!fade) {
        el.textContent = text;
        return;
      }
      el.className = "out";
      setTimeout(function () {
        el.textContent = text;
        el.className = "";
      }, CONFIG.fadeTextMs);
    }

    setInterval(function () {
      if (!pinned && list.length > 1) showNext(true);
    }, ms);

    return {
      set: function (next) {
        list = next;
        shuffle = Core.createShuffle(list.length, Math.random, list.indexOf(el.textContent));
        el.className = "";
        showNext(false);
      },
      texts: function () {
        return list;
      },
      pin: function (index) {
        pinned = true;
        if (index >= 0 && index < list.length) el.textContent = list[index];
      }
    };
  }

  var sayings = makeRotator($("saying"), CONFIG.sayingMs);
  var factList = makeRotator($("fact"), CONFIG.factMs);

  // Sets the element to the height of its tallest text so that nothing below it moves when the text changes.
  // Returns the index of the tallest text.
  function fixHeight(el, texts) {
    el.style.height = "";
    var previous = el.textContent;
    var max = 0;
    var tallest = 0;
    for (var i = 0; i < texts.length; i++) {
      el.textContent = texts[i];
      var h = el.getBoundingClientRect().height;
      if (h > max) {
        max = h;
        tallest = i;
      }
    }
    el.textContent = previous;
    if (max > 0) el.style.height = Math.ceil(max) + "px";
    return tallest;
  }

  // ---------------------------------------------------------------- texts

  function sayingTexts() {
    var out = [];
    for (var i = 0; i < CONFIG.sayings.length; i++) out.push(CONFIG.sayings[i][lang]);
    return out;
  }

  function rebuildFacts() {
    var list = Core.buildFacts({ activity: state.activity, facts: state.facts, lang: lang, t: t, config: CONFIG });
    factList.set(list);
    show("factCard", list.length > 0);
    layout();
  }

  function applyLanguage() {
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = t[nodes[i].getAttribute("data-i18n")] || "";
    }
    document.documentElement.setAttribute("lang", lang);
    document.title = t.page_title;
    if (!statusSet) $("status").textContent = t.status_waiting;
    $("saying").setAttribute("data-open", t.quote_mark);
    $("saying").setAttribute("data-close", t.quote_close);
    sayings.set(sayingTexts());
    renderMe();
    rebuildFacts();
    renderMusic();
  }

  // ---------------------------------------------------------------- waiting music

  var music = null;

  function renderMusic() {
    if (!music) return;
    var s = music.state();
    var view = Core.musicView(s, t);
    var text = view.text;
    var label = view.label;
    var btn = $("musicBtn");
    var icon = Core.speakerIcon(s, music.gain());
    btn.className = "musicbtn" + (icon === "high" ? "" : " " + icon);
    btn.setAttribute("aria-pressed", s.on && !s.blocked ? "true" : "false");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    $("musicTitle").textContent = text;
    $("musicTitle").setAttribute("title", text);
    show("musicTitle", text !== "");
    var vol = $("volume");
    var dimNodes = [vol, $("troll")];
    for (var di = 0; di < dimNodes.length; di++) {
      if (Core.volumeDimmed(s)) dimNodes[di].classList.add("dim");
      else dimNodes[di].classList.remove("dim");
    }
    vol.setAttribute("aria-label", t.volume_label);
    vol.setAttribute("title", t.volume_label);
    renderTrollTexts();
  }

  // ---------------------------------------------------------------- volume slider and pranks (spec 004)

  var TROLL_TEXT = { wurf: "troll_throw", rutsch: "troll_slide", binaer: "troll_binary", wuerfel: "troll_dice" };
  var trollKind = "";
  var trollOn = false;
  var flee = null;
  var trollEscape = null;
  var stopAnimation = null;

  function setGain(v, noSave) {
    if (music) music.setGain(v, noSave);
    renderMusic();
  }

  // Stores the value that is audible right now (a cancelled glide would otherwise leave an older one saved).
  function settleGain() {
    if (music) music.setGain(music.gain());
  }

  function renderTrollTexts() {
    if (!trollKind) return;
    var text = t[TROLL_TEXT[trollKind]];
    $("troll").setAttribute("title", text);
    $("troll").setAttribute("aria-label", text);
    $("trollOut").textContent = t.troll_out;
  }

  // One animation at a time, driven by requestAnimationFrame only while something moves (R7).
  // step(dtSeconds, nowMs) returns true while it goes on.
  function animate(step) {
    if (stopAnimation) stopAnimation();
    var last = 0;
    var id = 0;
    var active = true;
    function frame(now) {
      if (!active) return;
      var dt = last ? (now - last) / 1000 : 0;
      last = now;
      if (step(dt, now)) id = window.requestAnimationFrame(frame);
      else active = false;
    }
    stopAnimation = function () {
      active = false;
      if (id) window.cancelAnimationFrame(id);
      stopAnimation = null;
      settleGain();
    };
    id = window.requestAnimationFrame(frame);
  }

  function clearBox(box) {
    while (box.firstChild) box.removeChild(box.firstChild);
  }

  function el(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  }

  // Throw slider: pull the ball back and let go, the landing point is the volume.
  function buildThrow(box) {
    var bar = el("div", "tbar");
    var ball = el("div", "tball");
    box.appendChild(bar);
    box.appendChild(ball);
    var x = music.gain();
    var drag = null;
    function place(px, py) {
      ball.style.left = (px * 100) + "%";
      ball.style.transform = "translateY(" + (-py) + "px)";
    }
    place(x, 0);
    ball.addEventListener("mousedown", function (e) {
      if (stopAnimation) stopAnimation();
      drag = { sx: e.clientX, sy: e.clientY, w: bar.getBoundingClientRect().width || 1 };
      e.preventDefault();
    }, false);
    document.addEventListener("mousemove", function (e) {
      if (!drag) return;
      var dx = (e.clientX - drag.sx) / drag.w;
      var dy = (e.clientY - drag.sy) / drag.w;
      var len = Math.sqrt(dx * dx + dy * dy);
      var f = len > 0.5 ? 0.5 / len : 1;
      place(Math.min(1, Math.max(0, x + dx * f)), -dy * f * drag.w);
    }, false);
    document.addEventListener("mouseup", function (e) {
      if (!drag) return;
      var w = drag.w;
      var pull = Core.throwPull((e.clientX - drag.sx) / w, -(e.clientY - drag.sy) / w);
      drag = null;
      if (pull.v < 0.05) {
        place(x, 0);
        return;
      }
      var T = Core.throwDuration(pull.v, pull.angle);
      var elapsed = 0;
      var from = x;
      animate(function (dt) {
        elapsed += dt;
        var pos = Core.throwPosition(from, pull.v, pull.angle, elapsed);
        place(pos.x, pos.y * w * 0.5);
        if (elapsed < T) return true;
        x = Core.throwLanding(from, pull.v, pull.angle);
        place(x, 0);
        setGain(x);
        return false;
      });
    }, false);
  }

  // Slide slider: after letting go it glides to the middle; the value where it stands is what counts.
  function buildSlide(box) {
    var input = el("input", "slide");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "1";
    input.value = String(Math.round(music.gain() * 100));
    box.appendChild(input);
    input.addEventListener("input", function () {
      if (stopAnimation) stopAnimation();
      setGain(Number(input.value) / 100);
    }, false);
    input.addEventListener("change", function () {
      var v = Number(input.value) / 100;
      var saved = 0;
      animate(function (dt, now) {
        v = Core.slideStep(v, dt, 0.1);
        input.value = String(Math.round(v * 100));
        var done = v === 0.5;
        setGain(v, !done && now - saved < 500);
        if (!done && now - saved >= 500) saved = now;
        return !done;
      });
    }, false);
  }

  // Binary slider: seven boxes, the volume is the binary number they show.
  function buildBinary(box) {
    var wrap = el("div", "bits");
    var bits = Core.binaryBits(music.gain());
    var boxes = [];
    function read() {
      var b = [];
      for (var i = 0; i < boxes.length; i++) b.push(boxes[i].checked);
      setGain(Core.binaryValue(b));
    }
    for (var i = 0; i < Core.TROLL_BITS; i++) {
      var c = el("input");
      c.type = "checkbox";
      c.checked = bits[i];
      c.addEventListener("change", read, false);
      boxes.push(c);
      wrap.appendChild(c);
    }
    box.appendChild(wrap);
  }

  // Dice slider: a click rolls a volume.
  function buildDice(box) {
    var wrap = el("div", "dice");
    var btn = el("button");
    btn.type = "button";
    var NS = "http://www.w3.org/2000/svg";
    function svgEl(name, attrs) {
      var n = document.createElementNS(NS, name);
      for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
      return n;
    }
    var svg = svgEl("svg", { viewBox: "0 0 24 24", width: "100%", height: "100%", "aria-hidden": "true" });
    svg.appendChild(svgEl("rect", { x: "3.5", y: "3.5", width: "17", height: "17", rx: "3.5", fill: "none", stroke: "currentColor", "stroke-width": "1.8" }));
    var dots = [[8.5, 8.5], [15.5, 8.5], [12, 12], [8.5, 15.5], [15.5, 15.5]];
    for (var d = 0; d < dots.length; d++) svg.appendChild(svgEl("circle", { cx: String(dots[d][0]), cy: String(dots[d][1]), r: "1.7", fill: "currentColor" }));
    btn.appendChild(svg);
    var out = el("span");
    out.textContent = Math.round(music.gain() * 100) + " %";
    btn.addEventListener("click", function () {
      var v = Core.diceValue(Math.random);
      out.textContent = Math.round(v * 100) + " %";
      setGain(v);
    }, false);
    wrap.appendChild(btn);
    wrap.appendChild(out);
    box.appendChild(wrap);
  }

  function showTroll() {
    var es = trollEscape.state();
    var pranked = trollOn && !es.normal;
    show("volume", !pranked);
    show("troll", pranked);
    show("trollOut", pranked && es.link);
  }

  function startTroll(plan) {
    if (trollOn || !plan.troll || !music) return;
    trollOn = true;
    trollKind = plan.kind;
    var box = $("troll");
    clearBox(box);
    if (plan.kind === "wurf") buildThrow(box);
    else if (plan.kind === "rutsch") buildSlide(box);
    else if (plan.kind === "binaer") buildBinary(box);
    else buildDice(box);
    flee = Core.createFlee({ max: CONFIG.troll.fleeMax, rnd: Math.random });
    trollEscape = Core.createEscape({
      ms: CONFIG.troll.giveUpMs,
      onChange: function (s) {
        if (s.normal) {
          if (stopAnimation) stopAnimation();
          settleGain();
          $("volume").value = String(Math.round(music.gain() * 100));
        }
        showTroll();
      }
    });
    trollEscape.start();
    showTroll();
    renderTrollTexts();
  }

  function maybeTroll() {
    startTroll(Core.trollPlan(steamId, CONFIG.troll.steamIds, Core.trollForced(demo, query.troll), Math.random));
  }

  // The music button runs away from the mouse a few times; the keyboard (click without a position) never does.
  function onMusicClick(e) {
    if (trollOn && flee && !trollEscape.state().normal) {
      var btn = $("musicBtn");
      var card = btn.parentNode;
      var chip = $("soundChip");
      var r = flee.click(Core.isKeyboardClick(e), {
        w: card.clientWidth,
        h: card.clientHeight,
        bw: btn.offsetWidth,
        bh: btn.offsetHeight,
        edge: 20,
        avoid: { x: chip.offsetLeft, y: chip.offsetTop, w: chip.offsetWidth, h: chip.offsetHeight }
      });
      if (r.fled) {
        btn.style.right = "auto";
        btn.style.left = r.x + "px";
        btn.style.top = r.y + "px";
        return;
      }
    }
    music.toggle();
  }

  function startMusic() {
    var storage = null;
    try {
      storage = window.localStorage;
    } catch (e) {
      storage = null;
    }
    var audio = new Audio();
    music = Core.createMusicPlayer({
      audio: audio,
      tracks: CONFIG.music.tracks,
      store: Core.createMusicStore(storage, CONFIG.music.storageKey),
      volumeStore: Core.createVolumeStore(storage, CONFIG.music.volumeKey),
      damping: CONFIG.music.damping,
      fadeMs: CONFIG.music.fadeMs,
      forceOff: query.music === "0",
      onChange: renderMusic
    });
    // Without GameDetails (browser, demo) the volume counts as 0.5.
    music.setVolume(undefined);
    $("musicBtn").addEventListener("click", onMusicClick, false);
    var vol = $("volume");
    vol.value = String(Math.round(music.gain() * 100));
    vol.addEventListener("input", function () { music.setGain(Number(vol.value) / 100); renderMusic(); }, false);
    $("trollOut").addEventListener("click", function () { if (trollEscape) trollEscape.choose(); }, false);
    music.start();
    renderMusic();
    maybeTroll();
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

  function renderFactsLine() {
    show("metaMode", haveMode);
    show("facts", haveMode);
  }

  window.GameDetails = function (servername, serverurl, mapname, maxplayers, steamid, gamemode, volume, language) {
    if (language) setLanguage(language);
    if (music && volume !== undefined && volume !== null) music.setVolume(volume);
    if (mapname) {
      setMap(mapname, true);
      if (loaded) fetchMap();
    }
    if (maxplayers) {
      maxPlayers = Number(maxplayers) > 0 ? Number(maxplayers) : 0;
    }
    if (gamemode) {
      $("mode").textContent = CONFIG.gamemodeNames[gamemode] || String(gamemode);
      haveMode = true;
    }
    renderFactsLine();
    if (!steamId && Core.isSteamId64(steamid)) {
      steamId = steamid;
      maybeTroll();
      if (loaded) fetchPlayer();
    }
    layout();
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

  // ---------------------------------------------------------------- map name

  function renderMap() {
    var title = Core.mapTitle(mapTechnical, mapDisplay);
    $("mapMain").textContent = title.main;
    $("mapTech").textContent = title.tech;
    $("map").className = ("mapname " + Core.mapSizeClass(title.main)).replace(/\s+$/, "");
  }

  // known is false for the placeholder (server name) shown before GameDetails names the map.
  function setMap(name, known) {
    var next = String(name);
    if (next !== mapTechnical) mapDisplay = null;
    mapTechnical = next;
    mapKnown = !!known;
    renderMap();
  }

  function fetchMap() {
    if (!mapKnown || mapFetchedFor === mapTechnical || !MAP_NAME_RE.test(mapTechnical)) return;
    var name = mapTechnical;
    mapFetchedFor = name;
    getJson("/v1/maps/" + encodeURIComponent(name.toLowerCase()), function (data) {
      if (name !== mapTechnical) return;
      mapDisplay = data && typeof data.displayName === "string" ? data.displayName : null;
      renderMap();
    });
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
      layout();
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
    layout();
  }

  // ---------------------------------------------------------------- online list

  function lastVisibleCard() {
    var cards = $("side").children;
    for (var i = cards.length - 1; i >= 0; i--) {
      if ((" " + cards[i].className + " ").indexOf(" hide ") === -1) return cards[i];
    }
    return null;
  }

  // True when the last visible card ends inside the column (it never extends past the window).
  function columnFits() {
    var last = lastVisibleCard();
    if (!last) return true;
    return last.getBoundingClientRect().bottom <= $("side").getBoundingClientRect().bottom + 0.5;
  }

  function drawOnline(view) {
    var list = $("onlineList");
    list.textContent = "";
    for (var i = 0; i < view.tiles.length; i++) {
      var tile = view.tiles[i];
      var cell = document.createElement("div");
      cell.className = tile.staff ? "p staff" : "p";
      var pav = document.createElement("div");
      pav.className = "pav";
      setAvatar(pav, tile.avatar, tile.name, tile.name);
      var nameEl = document.createElement("span");
      nameEl.textContent = tile.name;
      cell.appendChild(pav);
      cell.appendChild(nameEl);
      list.appendChild(cell);
    }
    if (view.more > 0) {
      var more = document.createElement("div");
      more.className = "p more";
      more.setAttribute("title", Core.format(t.online_more, { n: view.more }));
      var mpav = document.createElement("div");
      mpav.className = "pav";
      mpav.textContent = "+" + view.more;
      var word = document.createElement("span");
      word.textContent = t.online_more_word;
      more.appendChild(mpav);
      more.appendChild(word);
      list.appendChild(more);
    }
    $("onlineCount").textContent = maxPlayers > 0 ? Core.format(t.online_count, { n: view.count, max: maxPlayers }) : String(view.count);
  }

  // Shows as many rows as fit below the other cards; the last place becomes "+N more". When not even one
  // row fits, the card disappears.
  function renderOnline() {
    var first = Core.onlineView(state.online, CONFIG.onlineMax);
    if (!first) {
      show("onlineCard", false);
      return;
    }
    var rows = Core.onlineRows(first.tiles.length + first.more, CONFIG.onlineMax);
    show("onlineCard", true);
    while (rows >= 1) {
      var view = Core.onlineView(state.online, rows);
      if (!view) break;
      drawOnline(view);
      if (columnFits()) return;
      rows--;
    }
    show("onlineCard", false);
  }

  // Fixes the height of the changing cards, then fits the online list. Called whenever something changes.
  function layout() {
    if (!factList || !sayings) return;
    var sayIdx = fixHeight($("saying"), sayings.texts());
    var texts = factList.texts();
    var factIdx = 0;
    if ((" " + $("factCard").className + " ").indexOf(" hide ") === -1 && texts.length) factIdx = fixHeight($("fact"), texts);
    renderOnline();
    if (pin) {
      sayings.pin(sayIdx);
      factList.pin(factIdx);
    }
  }

  function scheduleLayout() {
    if (layoutTimer) clearTimeout(layoutTimer);
    layoutTimer = setTimeout(layout, 60);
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
        var frame = Core.backgroundFrame(list[next]);
        back.style.backgroundImage = 'url("' + frame.src + '")';
        back.style.backgroundPosition = frame.position;
        back.style.transformOrigin = frame.origin;
        back.style.transform = frame.transform;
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
      img.src = Core.backgroundFrame(list[next]).src;
    }

    // ?demo=1&bg=<index> holds one picture (for the preview pictures).
    var held = demo && /^\d+$/.test(query.bg || "") ? parseInt(query.bg, 10) : -1;
    if (held >= 0 && held < list.length) {
      crossTo(held);
      return;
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
    if (useSamples) {
      setTimeout(function () {
        cb(demoData(path));
      }, 0);
      return;
    }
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
      rebuildFacts();
    });
  }

  function fetchOnline() {
    getJson("/v1/online", function (data) {
      state.online = data;
      layout();
    });
  }

  function fetchFacts() {
    getJson("/v1/facts", function (data) {
      state.facts = data && typeof data === "object" ? data : null;
      rebuildFacts();
    });
  }

  function onLoad() {
    loaded = true;
    fetchPlayer();
    fetchMap();
    fetchOnline();
    fetchFacts();
    if (demo) playDemo();
    layout();
  }

  // ---------------------------------------------------------------- demo

  var DEMO_NAMES = ["Descent", "Micha", "Kekskrümel", "TraitorTom", "SafeLose", "Bananenbrot", "Jumpy", "Melonenmann",
    "Prophunter", "Crowbarella", "Kistenkönig", "Fallobst", "Detektivchen", "C4rlos", "Leise", "Schubser",
    "Tonne", "Zebra", "Karpfen", "Wolke", "Erdbeere", "Nudel", "Flosse", "Kaktus"];

  function demoOnline(n) {
    var players = [];
    for (var i = 0; i < n; i++) players.push({ name: DEMO_NAMES[i], avatar: "", staff: i === 0 || i === 4 });
    return { players: players, count: n };
  }

  // Sample answers of the service for ?demo=1 (state: full, crowded, partial, offline).
  function demoData(path) {
    if (demoState === "offline") return null;
    var withPlayer = demoState === "full" || demoState === "crowded";
    if (path.indexOf("/v1/profiles") === 0) {
      if (!withPlayer) return null;
      var profiles = {};
      profiles[steamId || DEMO_ID] = { name: "iTz_ElKay", avatar: "" };
      return { profiles: profiles };
    }
    if (path.indexOf("/v1/activity/") === 0) {
      if (!withPlayer) return null;
      var days = [];
      for (var i = 0; i < 28; i++) days.push(((i * 37) % 11) * 6);
      return {
        totalMinutes: 2520,
        lastSeen: Core.todayString(new Date(new Date().getTime() - 2 * 86400000)),
        days: days,
        stats: { firstDeaths: 37, deathsFall: 12, deathsDrown: 2, deathsBlast: 5, deathsCrowbar: 3, teamkills: 4, distanceM: 140250,
          favoriteWeapon: { "class": "weapon_ttt_m16", name: "M16", hits: 312 } }
      };
    }
    if (path.indexOf("/v1/maps/") === 0) {
      return { name: "ttt_talsperre", displayName: path === "/v1/maps/ttt_talsperre" ? "Talsperre" : null };
    }
    if (path === "/v1/online") {
      return demoState === "crowded" ? demoOnline(24) : demoState === "full" ? demoOnline(16) : { players: [], count: 0 };
    }
    if (path === "/v1/facts") {
      var now = new Date();
      return {
        totals: { players: 214, minutes: 386400, firstDeaths: 2210, deathsFall: 1204, deathsDrown: 88, deathsBlast: 431,
          deathsCrowbar: 157, teamkills: 302, distanceM: 9120000 },
        topMap: { month: now.getFullYear() + "-" + (now.getMonth() < 9 ? "0" : "") + (now.getMonth() + 1), name: "ttt_nuketown",
          displayName: "Nuketown", minutes: 9120 },
        topWeapon: { "class": "weapon_ttt_m16", name: "M16", hits: 18800 }
      };
    }
    return null;
  }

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
  $("logo").setAttribute("src", CONFIG.logo);
  if (query.m) setMap(query.m, true); else setMap(CONFIG.serverName, false);
  applyLanguage();
  startBackgrounds();
  startMusic();
  renderProgress();
  window.addEventListener("resize", scheduleLayout, false);
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(layout);

  if (document.readyState === "complete") onLoad();
  else window.addEventListener("load", onLoad, false);
})();
