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
  var state = { profile: null, activity: null, facts: null, online: null, roles: null };
  var mapTechnical = CONFIG.serverName;
  var mapKnown = false;
  var mapDisplay = null;
  var mapFetchedFor = "";
  var maxPlayers = 0;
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
    refreshTrollLanguage();
    renderBar();
  }

  // ---------------------------------------------------------------- waiting music

  var music = null;

  // A hint (blocked music, prank note) takes the place of the slogan: the slogan is hidden, not removed, so the tile keeps its height.
  function syncSlogan() {
    var title = $("musicTitle").className.indexOf("hide") < 0 ? $("musicTitle").textContent : "";
    var note = $("trollNote").className.indexOf("hide") < 0 ? $("trollNote").textContent : "";
    var node = $("slogan");
    var cls = (" " + node.className + " ").replace(" gone ", " ").replace(/^\s+|\s+$/g, "");
    node.className = Core.sloganHidden(title, note) ? (cls ? cls + " gone" : "gone") : cls;
  }

  function renderMusic() {
    if (!music) return;
    var s = music.state();
    var view = Core.musicView(s, t);
    var text = view.text;
    var label = view.label;
    var btn = $("musicBtn");
    var icon = Core.speakerIcon(s, trollOn ? Math.max(music.gain(), CONFIG.troll.minGain) : music.gain());
    btn.className = "musicbtn" + (icon === "high" ? "" : " " + icon);
    btn.setAttribute("aria-pressed", s.on && !s.blocked ? "true" : "false");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    $("musicTitle").textContent = text;
    $("musicTitle").setAttribute("title", text);
    show("musicTitle", text !== "");
    syncSlogan();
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

  // ---------------------------------------------------------------- volume slider and pranks (specs 004 and 006)

  var TROLL_TEXT = { wurf: "troll_throw", rutsch: "troll_slide", binaer: "troll_binary", wuerfel: "troll_dice", gummi: "troll_rubber", linkslauter: "troll_leftlouder", kaugummi: "troll_gum", zitter: "troll_jitter", schuechtern: "troll_shy" };
  var funSlider = "";
  var trollOn = false;
  var planApplied = false;
  var button = null;
  var flee = null;
  var stopAnimation = null;

  // Spec 009: in the game the pill is a display only (GMod switches the mouse off for the page).
  var gameDetailsSeen = false;
  var gameEntered = false;
  var docListeners = [];

  function onDoc(type, fn) {
    document.addEventListener(type, fn, false);
    docListeners.push({ type: type, fn: fn });
  }

  function isGame() {
    return Core.playMode({ demo: demo, ingame: query.ingame, gameDetails: gameDetailsSeen }) === "game";
  }

  // Takes every control away: sliders, pranks, listeners. The music itself stays (stored on/off, volume of GMod, floor).
  function enterGame() {
    if (gameEntered) return;
    gameEntered = true;
    if (stopAnimation) stopAnimation();
    for (var i = 0; i < docListeners.length; i++) document.removeEventListener(docListeners[i].type, docListeners[i].fn, false);
    docListeners = [];
    stopBar();
    if (noteTimer) window.clearTimeout(noteTimer);
    noteTimer = null;
    button = null;
    flee = null;
    pillHome();
    clearBox($("troll"));
    clearBox($("trollDlg"));
    show("volume", false);
    show("troll", false);
    show("trollDlg", false);
    show("trollNote", false);
    var btn = $("musicBtn");
    btn.disabled = true;
    btn.setAttribute("tabindex", "-1");
    btn.setAttribute("aria-disabled", "true");
    btn.setAttribute("aria-pressed", "false");
    $("soundChip").classList.add("display");
    show("soundChip", false);
    if (music) renderMusic();
    // Scene and event keep running in the game (display only); a pause caused by a prank that is gone ends here.
    renderBar();
  }

  // quiet: the jitter shakes the volume all the time, the loading bar of the mute prank does not follow that.
  function setGain(v, noSave, quiet) {
    if (music) music.setGain(v, noSave);
    renderMusic();
    if (button && !quiet) button.gainChanged();
  }

  // Stores the value that is audible right now (a cancelled glide would otherwise leave an older one saved).
  function settleGain() {
    if (music) music.setGain(music.gain());
  }

  function renderTrollTexts() {
    var key = TROLL_TEXT[funSlider];
    if (!key) return;
    $("troll").setAttribute("title", t[key]);
    $("troll").setAttribute("aria-label", t[key]);
  }

  // One animation at a time, driven by requestAnimationFrame only while something moves (R4).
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

  function sliderInput(box) {
    var input = el("input", "slide");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "1";
    box.appendChild(input);
    return input;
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
    onDoc("mousemove", function (e) {
      if (!drag) return;
      var dx = (e.clientX - drag.sx) / drag.w;
      var dy = (e.clientY - drag.sy) / drag.w;
      var len = Math.sqrt(dx * dx + dy * dy);
      var f = len > 0.5 ? 0.5 / len : 1;
      place(Math.min(1, Math.max(0, x + dx * f)), -dy * f * drag.w);
    }, false);
    onDoc("mouseup", function (e) {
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
    var input = sliderInput(box);
    input.value = String(Math.round(music.gain() * 100));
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

  // Rubber band slider: after letting go it snaps back to full volume and stops dead there (no bouncing).
  function buildRubber(box) {
    var input = sliderInput(box);
    input.value = String(Math.round(music.gain() * 100));
    input.addEventListener("input", function () {
      if (stopAnimation) stopAnimation();
      setGain(Number(input.value) / 100);
    }, false);
    input.addEventListener("change", function () {
      var from = Number(input.value) / 100;
      var elapsed = 0;
      animate(function (dt) {
        elapsed += dt;
        var v = Core.rubberBand(from, elapsed);
        input.value = String(Math.round(v * 100));
        setGain(v, true);
        return elapsed < Core.RUBBER_MS / 1000;
      });
    }, false);
  }

  // Left louder: pushing to the left makes it louder (200 percent at the far left, 100 percent at the far right, never below), the display shows the percent.
  // Prankees only (nothing is saved), so the boost above 1 is allowed here and nowhere else.
  function buildLeftLouder(box) {
    var wrap = el("div", "ll");
    var input = sliderInput(wrap);
    var out = el("span", "out");
    wrap.appendChild(out);
    box.appendChild(wrap);
    var min = CONFIG.troll.minGain;
    music.setGainMax(2);
    var start = Core.leftLouderStart(music.gain(), min);
    input.value = String(Math.round(start.pos * 100));
    out.textContent = Core.percentText(start.gain);
    input.addEventListener("input", function () {
      var g = Core.leftLouderGain(Number(input.value) / 100, min);
      out.textContent = Core.percentText(g);
      setGain(g, true);
    }, false);
  }

  function ballPlace(ball, v) {
    ball.style.left = (v * 100) + "%";
  }

  // Chewing gum: the knob follows the mouse with a tenth of the movement; after the release it is drawn back slowly.
  function buildGum(box) {
    var bar = el("div", "tbar");
    var ball = el("div", "tball");
    box.appendChild(bar);
    box.appendChild(ball);
    var gum = Core.createGum({ min: CONFIG.troll.minGain });
    var drag = null;
    ballPlace(ball, music.gain());
    ball.addEventListener("mousedown", function (e) {
      if (stopAnimation) stopAnimation();
      gum.grab(music.gain());
      drag = { sx: e.clientX, w: bar.getBoundingClientRect().width || 1 };
      e.preventDefault();
    }, false);
    onDoc("mousemove", function (e) {
      if (!drag) return;
      var v = gum.move((e.clientX - drag.sx) / drag.w);
      ballPlace(ball, v);
      setGain(v, true);
    }, false);
    onDoc("mouseup", function () {
      if (!drag) return;
      drag = null;
      gum.release();
      animate(function (dt) {
        var v = gum.step(dt);
        ballPlace(ball, v);
        setGain(v, true);
        return !gum.done();
      });
    }, false);
  }

  // Jitter: the knob shakes by a few percent all the time, never below minGain. One requestAnimationFrame loop, only while the page is visible.
  function buildJitter(box) {
    var input = sliderInput(box);
    var jitter = Core.createJitter({ rnd: Math.random, min: CONFIG.troll.minGain, amp: Core.JITTER_AMP, intervalMs: 60 });
    var base = music.gain();
    jitter.setBase(base);
    input.value = String(Math.round(base * 100));
    input.addEventListener("input", function () {
      base = Number(input.value) / 100;
      jitter.setBase(base);
    }, false);
    var id = 0;
    var last = 0;
    function frame(now) {
      id = 0;
      if (document.hidden) return;
      var dt = last ? Math.min((now - last) / 1000, 0.25) : 0;
      last = now;
      var v = jitter.step(dt, false);
      if (v !== null) {
        input.value = String(Math.round(v * 100));
        setGain(v, true, true);
      }
      id = window.requestAnimationFrame(frame);
    }
    function start() {
      if (id || document.hidden) return;
      last = 0;
      id = window.requestAnimationFrame(frame);
    }
    onDoc("visibilitychange", function () {
      if (document.hidden) {
        if (id) window.cancelAnimationFrame(id);
        id = 0;
      } else start();
    }, false);
    start();
  }

  // Shy knob: it slips away from the mouse along the bar; it can only be held at the far right (full volume).
  function buildShy(box) {
    var bar = el("div", "tbar");
    var ball = el("div", "tball shy");
    box.appendChild(bar);
    box.appendChild(ball);
    // Only full volume can be set, so the knob starts there (every other spot could not be grabbed).
    var pos = Core.shyStart(music.gain());
    var held = false;
    var lastShy = 0;
    var slipTimer = 0;
    ballPlace(ball, pos);
    if (music.gain() !== pos) setGain(pos, true);
    ball.addEventListener("mousedown", function (e) {
      e.preventDefault();
      if (Core.shyGrabbable(pos)) held = true;
    }, false);
    onDoc("mousemove", function (e) {
      var now = new Date().getTime();
      if (!held && now - lastShy < 30) return;
      lastShy = now;
      var r = bar.getBoundingClientRect();
      var x = (e.clientX - r.left) / (r.width || 1);
      if (held) {
        // Pulled to the left the knob follows a moment, then slips ahead of the mouse back to the right and stays at 1.
        ballPlace(ball, Math.min(1, Math.max(0, x)));
        if (slipTimer) window.clearTimeout(slipTimer);
        slipTimer = window.setTimeout(function () {
          slipTimer = 0;
          pos = Core.shyHeld(x, 0.15);
          ballPlace(ball, pos);
          setGain(pos, true);
        }, 60);
        return;
      }
      // Only a mouse at the bar counts; a mouse far above or below it leaves the knob alone.
      if (Math.abs(e.clientY - (r.top + r.height / 2)) > 30) return;
      var next = Core.shyMove(pos, x, 0.15);
      if (next === pos) return;
      pos = next;
      ballPlace(ball, pos);
      setGain(pos, true);
    }, false);
    onDoc("mouseup", function () {
      held = false;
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

  // Dice slider: a click rolls a volume (a prankee only gets values from minGain up).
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
      var v = Core.diceValue(Math.random, CONFIG.troll.minGain);
      out.textContent = Math.round(v * 100) + " %";
      setGain(v);
    }, false);
    wrap.appendChild(btn);
    wrap.appendChild(out);
    box.appendChild(wrap);
  }

  // The slider of the plan: the real one (#volume) or one built into #troll.
  function buildSlider(kind) {
    var box = $("troll");
    clearBox(box);
    show("volume", kind === "regler");
    show("troll", kind !== "regler");
    if (kind === "wurf") buildThrow(box);
    else if (kind === "rutsch") buildSlide(box);
    else if (kind === "binaer") buildBinary(box);
    else if (kind === "wuerfel") buildDice(box);
    else if (kind === "gummi") buildRubber(box);
    else if (kind === "linkslauter") buildLeftLouder(box);
    else if (kind === "kaugummi") buildGum(box);
    else if (kind === "zitter") buildJitter(box);
    else if (kind === "schuechtern") buildShy(box);
  }

  // ---------------------------------------------------------------- button pranks (spec 006)

  var noteTimer = null;
  var barId = 0;
  var barTimer = 0;
  var barStart = 0;
  var barFill = null;
  var barPct = null;
  var barSay = null;

  function dlgButton(text, handler) {
    var b = el("button", "tbtn");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", handler, false);
    return b;
  }

  function stopBar() {
    if (barId) window.cancelAnimationFrame(barId);
    barId = 0;
    if (barTimer) window.clearTimeout(barTimer);
    barTimer = 0;
  }

  function paintBar(p, say) {
    if (barFill) barFill.style.width = p + "%";
    if (barPct) barPct.textContent = p + " %";
    if (barSay && barSay.textContent !== say) barSay.textContent = say;
  }

  function barFrame(now) {
    barId = 0;
    if (!button) return;
    if (!barStart) barStart = now;
    paintBar(button.tick(now - barStart), button.say());
    var idle = button.barIdle();
    // Animates only while the bar moves; while it waits at 99 percent a timer wakes it, no frame loop (R4).
    if (idle === 0) barId = window.requestAnimationFrame(barFrame);
    else if (idle > 0) {
      barTimer = window.setTimeout(function () {
        barTimer = 0;
        renderBar(nowMs());
        barId = window.requestAnimationFrame(barFrame);
      }, idle);
    }
    // The main bar waits for the prank bar (pause); when that stops planning frames, the pause is over.
    if (idle === -1) renderBar(nowMs());
  }

  // The loading bar of the mute prank: climbs to 99 percent, waits, runs backwards (twice at most), climbs again.
  // Every change of the view (a reset of the bar) wakes it up again.
  function runBar() {
    if (barTimer) {
      window.clearTimeout(barTimer);
      barTimer = 0;
    }
    if (!barId) barId = window.requestAnimationFrame(barFrame);
  }

  function buildConfirm(box, d) {
    if (d.counter > 0) {
      var cnt = el("div", "cnt");
      cnt.textContent = Core.format(t.troll_confirm_counter, { n: d.counter });
      box.appendChild(cnt);
    }
    var q = el("div", "q");
    q.textContent = d.text;
    box.appendChild(q);
    var row = el("div", "row");
    row.appendChild(dlgButton(t.troll_yes, function () { button.answer(true); }));
    row.appendChild(dlgButton(t.troll_no, function () { button.answer(false); }));
    box.appendChild(row);
  }

  function buildCaptcha(box, d) {
    if (d.message) {
      var msg = el("div", "msg");
      msg.textContent = d.message;
      box.appendChild(msg);
    }
    var q = el("div", "q");
    q.textContent = d.prompt;
    box.appendChild(q);
    var grid = el("div", "cgrid");
    var cells = [];
    for (var i = 0; i < d.cells.length; i++) {
      var c = el("button", "cell");
      c.type = "button";
      c.textContent = d.cells[i];
      c.setAttribute("aria-label", Core.format(t.troll_captcha_cell, { n: i + 1 }));
      c.addEventListener("click", function (e) {
        var node = e.currentTarget;
        node.className = node.className.indexOf(" sel") >= 0 ? "cell" : "cell sel";
      }, false);
      cells.push(c);
      grid.appendChild(c);
    }
    box.appendChild(grid);
    var row = el("div", "row");
    row.appendChild(dlgButton(t.troll_captcha_submit, function () {
      var sel = [];
      for (var k = 0; k < cells.length; k++) if (cells[k].className.indexOf(" sel") >= 0) sel.push(k);
      button.pick(sel);
    }));
    row.appendChild(dlgButton(t.troll_captcha_close, function () { button.close(); }));
    box.appendChild(row);
  }

  // The bar field (text, the saying over the bar, bar, percent) and below it the second field once the speaker was clicked again.
  function buildBar(box, v) {
    var field = el("div", "tfield");
    var text = el("div", "loadtext");
    text.textContent = t.troll_mute_loading;
    barSay = el("div", "loadsay");
    var track = el("div", "loadbar");
    barFill = el("i");
    track.appendChild(barFill);
    barPct = el("div", "loadpct");
    track.addEventListener("click", function () { button.barClick(); }, false);
    field.appendChild(text);
    field.appendChild(barSay);
    field.appendChild(track);
    field.appendChild(barPct);
    box.appendChild(field);
    if (v.second) {
      var more = el("div", "tfield second");
      more.textContent = v.second;
      box.appendChild(more);
    }
    if (v.louder) {
      var extra = el("div", "tfield second");
      extra.textContent = v.louder;
      box.appendChild(extra);
    }
    paintBar(v.bar, v.barSay);
  }

  // Draws what the button prank shows: dialog, loading bar and the note in the slogan line.
  function renderView(v) {
    var box = $("trollDlg");
    clearBox(box);
    barFill = null;
    barPct = null;
    barSay = null;
    if (v.dialog && v.dialog.type === "confirm") buildConfirm(box, v.dialog);
    else if (v.dialog && v.dialog.type === "captcha") buildCaptcha(box, v.dialog);
    else if (v.bar >= 0) buildBar(box, v);
    show("trollDlg", box.firstChild !== null);
    if (v.bar >= 0) runBar();
    else stopBar();
    var note = $("trollNote");
    note.textContent = v.note;
    show("trollNote", v.note !== "");
    syncSlogan();
    if (noteTimer) window.clearTimeout(noteTimer);
    noteTimer = v.note ? window.setTimeout(function () { show("trollNote", false); syncSlogan(); }, 6000) : null;
  }

  // Language change: the prank texts follow.
  function refreshTrollLanguage() {
    if (!button) return;
    button.setTexts(t);
    renderView(button.view());
  }

  // The flee: areas the pill must never cover (map name, percent, status text, loading bar).
  function lockedRects() {
    var out = [];
    var nodes = [$("map"), $("pct"), document.querySelector(".stat"), $("scene"), document.querySelector(".track"), $("sceneSay")];
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i]) continue;
      var r = nodes[i].getBoundingClientRect();
      out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return out;
  }

  var ghost = null;
  var lastMouse = null;
  var winTimers = {
    set: function (fn, ms) { return window.setTimeout(fn, ms); },
    clear: function (id) { window.clearTimeout(id); }
  };

  function pillHome() {
    var chip = $("soundChip");
    chip.className = "soundpill";
    chip.style.left = "";
    chip.style.top = "";
    if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
    ghost = null;
  }

  // The way home never leads under a resting mouse: the ghost marks the home place, the mouse is the last one seen.
  var fleeHome = Core.createFleeHome({
    near: CONFIG.troll.fleeNear,
    returnMs: CONFIG.troll.fleeReturnMs,
    timers: winTimers,
    mouse: function () { return lastMouse; },
    home: function () {
      var r = (ghost || $("soundChip")).getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
    onHome: pillHome
  });

  // Every mouse event is remembered; the throttled handler also runs for the last event of a burst.
  var moveThrottle = Core.createTrailing({
    ms: 40,
    now: function () { return new Date().getTime(); },
    timers: winTimers,
    fn: function (m) { fleeStep(m); }
  });

  function onMouseMove(e) {
    if (!flee) return;
    lastMouse = { x: e.clientX, y: e.clientY };
    moveThrottle.call(lastMouse);
  }

  function fleeStep(mouse) {
    if (!flee) return;
    var chip = $("soundChip");
    var r = chip.getBoundingClientRect();
    // The flight never ends, so the areas are only measured when the mouse is near enough to start a jump.
    if (Core.rectDistance({ x: r.left, y: r.top, w: r.width, h: r.height }, mouse) >= CONFIG.troll.fleeNear) return;
    var res = flee.move(mouse, {
      vw: document.documentElement.clientWidth,
      vh: document.documentElement.clientHeight,
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      locked: lockedRects()
    });
    if (!res.fled) return;
    if (!ghost) {
      ghost = document.createElement("div");
      ghost.className = "soundpill ghost";
      ghost.style.width = r.width + "px";
      ghost.style.height = r.height + "px";
      chip.parentNode.insertBefore(ghost, chip);
    }
    chip.className = "soundpill away";
    chip.style.left = res.x + "px";
    chip.style.top = res.y + "px";
    fleeHome.arm();
  }

  function startButtonTroll(kind) {
    button = Core.createButtonTroll(kind, {
      player: music,
      rnd: Math.random,
      t: t,
      muteMs: CONFIG.troll.muteMs,
      minGain: CONFIG.troll.minGain,
      onChange: renderView
    });
    if (kind === "flucht") {
      flee = Core.createFlee({ near: CONFIG.troll.fleeNear, edge: CONFIG.troll.fleeEdge, rnd: Math.random });
      onDoc("mousemove", onMouseMove, false);
    }
  }

  // Everybody gets a slider; players on the list get a prank slider, a prank button and music that cannot be switched off.
  function applyPlan(plan) {
    if (!music || trollOn || (planApplied && !plan.troll)) return;
    planApplied = true;
    if (stopAnimation) stopAnimation();
    if (isGame()) {
      // Only the music rule stays: the trolled hear at least minGain. No slider, no prank button.
      if (plan.troll) {
        trollOn = true;
        music.setReadOnly(true);
        music.setFloor(CONFIG.troll.minGain);
      }
      enterGame();
      return;
    }
    funSlider = plan.slider;
    buildSlider(plan.slider);
    if (plan.troll) {
      trollOn = true;
      music.setReadOnly(true);
      music.setFloor(CONFIG.troll.minGain);
      startButtonTroll(plan.button);
    }
    renderMusic();
  }

  function maybeTroll() {
    applyPlan(Core.funPlan({
      steamid: steamId,
      steamIds: CONFIG.troll.steamIds,
      troll: Core.trollForced(demo, query.troll),
      fun: Core.trollForced(demo, query.fun),
      rnd: Math.random
    }));
  }

  // The speaker button: a prank button does its trick, the others (and a blocked autoplay) switch on and off.
  function onMusicClick() {
    if (button && !music.state().blocked) {
      button.click();
      return;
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
    var vol = $("volume");
    vol.value = String(Math.round(music.gain() * 100));
    if (!isGame()) {
      $("musicBtn").addEventListener("click", onMusicClick, false);
      vol.addEventListener("input", function () {
        music.setGain(Number(vol.value) / 100);
        renderMusic();
        if (button) button.gainChanged();
      }, false);
    }
    music.start();
    renderMusic();
    maybeTroll();
    // The demo with ?ingame=1 is the game from the start; maybeTroll has taken the controls away then.
    if (isGame()) enterGame();
  }

  function setLanguage(value) {
    var next = Core.pickLanguage(value);
    if (next === lang) return;
    lang = next;
    t = LANG[lang];
    applyLanguage();
  }

  // ---------------------------------------------------------------- progress

  // Bar scene and bar events (spec 008). The core decides (runner, scene); this only draws. The clock is performance.now(),
  // also for the timestamp of requestAnimationFrame. A frame loop runs only while an event moves (v.active).
  var demoScene = Core.sceneDemo(demo, query);
  var sceneStore = null;
  var load = null;
  var runner = null;
  var scene = null;
  var lastScene = { state: "", look: "", end: "", nextAt: null };
  var lastViewState = "";
  var scenePlaced = false; // the first placement of the figures happens without transition (nobody walks in on load)
  var sceneRaf = 0;
  var sceneTimer = 0;
  var lastNow = 0;

  function nowMs() {
    return window.performance.now();
  }

  // localStorage may be missing or locked; the demo and such a browser use the memory of the store (null).
  function eventStorage() {
    if (demo) return null;
    try {
      var s = window.localStorage;
      s.setItem("loadingscreen.probe", "1");
      s.removeItem("loadingscreen.probe");
      return s;
    } catch (e) {
      return null;
    }
  }

  // Every load (page start, demo restart) is one count; started() writes the event when it really begins.
  function startLoad() {
    if (!sceneStore) sceneStore = Core.createEventStore(eventStorage(), CONFIG.events.storageKey);
    load = Core.beginLoad(sceneStore, { rnd: Math.random, cfg: CONFIG.events, forced: demoScene.event });
    runner = Core.createEventRunner({ name: load.name, rnd: Math.random, cfg: CONFIG.events, scene: CONFIG.scene,
      onStart: load.started, freezeAt: demoScene.eventAt });
    scene = Core.createScene({ idleMs: CONFIG.scene.idleMs, walkMs: CONFIG.scene.walkMs, punchAt: CONFIG.scene.punchAt,
      rnd: Math.random, end: demoScene.end });
    lastScene = { state: "", look: "", end: "", nextAt: null };
    lastViewState = "";
  }

  // The main bar is busy while the prank bar in the dialog moves or waits for its way back.
  function trollBusy() {
    return button !== null && button.barIdle() >= 0;
  }

  function setFigTransition(sceneEl, value) {
    var figs = sceneEl.querySelectorAll(".fig");
    for (var i = 0; i < figs.length; i++) figs[i].style.transition = value;
  }

  function moveFig(node, x) {
    node.style.transform = "translateX(" + Math.round(x * 10) / 10 + "px)";
  }

  function stopSceneClock() {
    if (sceneRaf) window.cancelAnimationFrame(sceneRaf);
    sceneRaf = 0;
    if (sceneTimer) window.clearTimeout(sceneTimer);
    sceneTimer = 0;
  }

  // Takes everything of an event off the page: classes, piece, detective, the say line (not during the punch line).
  function resetBarScene(full) {
    stopSceneClock();
    $("fill").className = "fill";
    $("fill").parentNode.className = "track";
    var pieceEl = $("piece");
    pieceEl.className = "piece";
    pieceEl.style.left = "";
    pieceEl.style.width = "";
    if (full || lastScene.state !== "punch") $("sceneSay").textContent = "";
    var sceneEl = $("scene");
    sceneEl.className = full ? "scene" : sceneEl.className.replace(/\s*\b(event|ev-\S+|ph-\S+)/g, "");
    var inno = sceneEl.querySelector(".inno");
    moveFig(sceneEl.querySelector(".det"), 0);
  }

  function sceneClasses(v, s) {
    if (s.state === "event") return "event ev-" + v.name + " ph-" + v.phase;
    if (s.state === "punch") return "punch end-" + s.end;
    if (s.state === "look") return "look look-" + s.look;
    return s.state;
  }

  function renderBar(now) {
    if (!runner) return;
    if (now === undefined) now = nowMs();
    if (now < lastNow) now = lastNow;
    lastNow = now;
    stopSceneClock();
    var real = demoScene.pct !== null ? demoScene.pct : progress.value();
    var figBox = $("scene").querySelector(".inno");
    var barW = $("fill").parentNode.offsetWidth;
    var figPct = figBox && figBox.offsetWidth > 0 && barW > 0 ? figBox.offsetWidth / barW * 100 : 0;
    var v = runner.tick(now, { real: real, busy: trollBusy(), punched: lastScene.state === "punch", figPct: figPct });
    var s = scene.update(now, { real: real, eventOn: v.state === "run" || v.state === "pause" });
    lastScene = s;
    $("pct").textContent = v.pct + " %";
    var fill = $("fill");
    fill.style.width = v.display + "%";
    fill.className = v.state === "run" ? "fill ev" : "fill";
    fill.parentNode.className = v.display > 100 ? "track over" : "track";
    var sceneEl = $("scene");
    sceneEl.className = "scene " + sceneClasses(v, s);
    $("sceneSay").textContent = s.state === "punch" ? t["scene_end_" + s.end] : Core.eventText(t, v.name, v.say);
    var pieceEl = $("piece");
    if (v.piece) {
      pieceEl.className = "piece on";
      pieceEl.style.left = v.piece.left + "%";
      pieceEl.style.width = v.piece.width + "%";
    } else {
      pieceEl.className = "piece";
    }
    var inno = sceneEl.querySelector(".inno");
    var trai = sceneEl.querySelector(".trai");
    var det = sceneEl.querySelector(".det");
    var figW = inno.offsetWidth;
    var width = fill.parentNode.offsetWidth;
    if (figW > 0 && width > 0) {
      var lay = Core.sceneLayout({ p: Math.min(100, v.display), width: width, figW: figW, cfg: CONFIG.scene, cut: v.cut });
      if (!scenePlaced) setFigTransition(sceneEl, "none");
      moveFig(inno, lay.inno);
      moveFig(trai, lay.trai);
      trai.style.visibility = lay.traiShown ? "" : "hidden";
      moveFig(det, lay.det === null ? 0 : lay.det);
      if (!scenePlaced) {
        scenePlaced = true;
        void inno.offsetWidth;
        setFigTransition(sceneEl, "");
      }
    }
    if (v.state === "done" && lastViewState !== "done") resetBarScene(false);
    lastViewState = v.state;
    if (v.active) {
      sceneRaf = window.requestAnimationFrame(function (ts) {
        sceneRaf = 0;
        renderBar(ts);
      });
    }
    if (s.nextAt !== null) {
      sceneTimer = window.setTimeout(function () {
        sceneTimer = 0;
        renderBar(nowMs());
      }, Math.max(0, s.nextAt - now));
    }
  }

  // The hook of GMod. Only a call from outside (the real game) counts for the mode; the demo calls gameDetails directly.
  window.GameDetails = function () {
    gameDetailsSeen = true;
    if (isGame()) enterGame();
    return gameDetails.apply(window, arguments);
  };

  function gameDetails(servername, serverurl, mapname, maxplayers, steamid, gamemode, volume, language) {
    if (language) setLanguage(language);
    if (music && volume !== undefined && volume !== null) music.setVolume(volume);
    if (mapname) {
      setMap(mapname, true);
      if (loaded) fetchMap();
    }
    if (maxplayers) {
      maxPlayers = Number(maxplayers) > 0 ? Number(maxplayers) : 0;
    }
    if (!steamId && Core.isSteamId64(steamid)) {
      steamId = steamid;
      maybeTroll();
      if (loaded) fetchPlayer();
    }
    layout();
  }

  window.SetFilesTotal = function (total) {
    progress.setTotal(total);
    renderBar();
  };

  window.SetFilesNeeded = function (needed) {
    progress.setNeeded(needed);
    renderBar();
  };

  window.DownloadingFile = function (fileName) {
    $("file").textContent = Core.shortFileName(fileName, 70);
  };

  window.SetStatusChanged = function (status) {
    statusSet = true;
    $("status").textContent = status ? String(status) : t.status_waiting;
    progress.setStatus(status);
    renderBar();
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

  // ---------------------------------------------------------------- roles tile (spec 005)

  // Draws the mode pill and one row per group with all role pills, measures them (everything by getBoundingClientRect, so
  // pills and row are rounded alike) and cuts each group to `rows` rows with a "+x" pill whose tooltip names the rest.
  // Returns whether any group was cut. Texts only by textContent, colours only as the checked numbers of Core.rolesView.
  var ROLE_ROWS_MAX = 8;

  function renderRoles(rows) {
    var view = Core.rolesView(state.roles, lang, CONFIG.roleBase);
    if (!view || rows < 0) {
      show("rolesCard", false);
      return false;
    }
    show("rolesCard", true);
    $("modePill").textContent = view.mode === null ? "" : view.mode;
    show("modePill", view.mode !== null);
    var box = $("roleGroups");
    box.textContent = "";
    // rows 0: folded up to the heading, "+x" counts every role, the tooltip names them.
    var foldedMore = $("roleMore");
    show("roleMore", rows === 0);
    show("roleGroups", rows > 0);
    if (rows === 0) {
      var all = [];
      for (var fg = 0; fg < view.groups.length; fg++) {
        for (var fr = 0; fr < view.groups[fg].roles.length; fr++) all.push(view.groups[fg].roles[fr].label);
      }
      foldedMore.textContent = "+" + all.length;
      foldedMore.setAttribute("title", all.join(", "));
      return true;
    }
    var cut = false;
    var margin = 0;
    for (var g = 0; g < view.groups.length; g++) {
      var group = view.groups[g];
      var row = document.createElement("div");
      row.className = "rolegrp";
      var title = document.createElement("b");
      title.className = "grpname";
      title.textContent = t["roles_group_" + group.key];
      var list = document.createElement("div");
      list.className = "rolelist";
      row.appendChild(title);
      row.appendChild(list);
      box.appendChild(row);
      var pills = [];
      for (var i = 0; i < group.roles.length; i++) {
        var pill = document.createElement("span");
        pill.className = "rolepill";
        pill.textContent = group.roles[i].label;
        pill.style.backgroundColor = group.roles[i].bg;
        pill.style.color = group.roles[i].fg;
        list.appendChild(pill);
        pills.push(pill);
      }
      if (!margin) margin = parseFloat(window.getComputedStyle(pills[0]).marginRight) || 0;
      var widths = [];
      for (var w = 0; w < pills.length; w++) widths.push(pills[w].getBoundingClientRect().width + margin);
      var more = document.createElement("span");
      more.className = "rolepill more";
      more.textContent = "+88";
      list.appendChild(more);
      var moreWidth = more.getBoundingClientRect().width + margin;
      var shown = Core.fitPills(widths, list.getBoundingClientRect().width, rows, moreWidth);
      if (shown >= pills.length) {
        list.removeChild(more);
        continue;
      }
      cut = true;
      var rest = [];
      for (var r = shown; r < pills.length; r++) {
        list.removeChild(pills[r]);
        rest.push(group.roles[r].label);
      }
      more.textContent = "+" + rest.length;
      more.setAttribute("title", rest.join(", "));
    }
    return cut;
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
  // Rows the online list would like (all players in the demanded rows), 0 without a list.
  function onlineWanted() {
    var first = Core.onlineView(state.online, CONFIG.onlineMax);
    return first ? Core.onlineRows(first.tiles.length + first.more, CONFIG.onlineMax) : 0;
  }

  // Draws the online list with exactly `rows` rows; 0 hides the card.
  function renderOnlineRows(rows) {
    var view = rows >= 1 ? Core.onlineView(state.online, rows) : null;
    if (!view) {
      show("onlineCard", false);
      return;
    }
    show("onlineCard", true);
    drawOnline(view);
  }

  // Fixes the height of the changing cards, then fits the online list. Called whenever something changes.
  function layout() {
    if (!factList || !sayings) return;
    var sayIdx = fixHeight($("saying"), sayings.texts());
    var texts = factList.texts();
    var factIdx = 0;
    if ((" " + $("factCard").className + " ").indexOf(" hide ") === -1 && texts.length) factIdx = fixHeight($("fact"), texts);
    // The roles come first, the online list keeps at least one row; the roles tile folds up to its heading ("+x") only when the room is
    // short, the rest of the room goes to the online list (Core.planColumn, spec 005 S1).
    var plan = Core.planColumn(function (roleRows, onlineRows) {
      renderRoles(roleRows);
      renderOnlineRows(onlineRows);
      return columnFits();
    }, onlineWanted(), ROLE_ROWS_MAX);
    renderRoles(plan.roleRows);
    renderOnlineRows(plan.onlineRows);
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

  function fetchRoles() {
    getJson("/v1/roles", function (data) {
      state.roles = data && typeof data === "object" ? data : null;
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
    fetchRoles();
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

  // Roles of the demo: ?demo=1&roles=few (default) | many | none. Entry: name, team, de, en (both may be missing), colour.
  function demoRole(name, team, de, en, r, g, b) {
    var role = { name: name, color: [r, g, b] };
    if (team) role.team = team;
    if (de) role.de = de;
    if (en) role.en = en;
    return role;
  }

  function demoRoles() {
    if (query.roles === "none") return null;
    var list = [
      demoRole("innocent", "innocents", "Unschuldiger", "Innocent", 80, 173, 59),
      demoRole("detective", "innocents", "Detektiv", "Detective", 31, 77, 191),
      demoRole("traitor", "traitors", "Verräter", "Traitor", 209, 43, 39),
      demoRole("jester", "jesters", "Narr", "Jester", 245, 48, 155),
      demoRole("serialkiller", "serialkillers", "Serienmörder", "Serial Killer", 49, 105, 109)
    ];
    if (query.roles === "many") {
      list = list.concat([
        demoRole("sheriff", "innocents", "Sheriff", "Sheriff", 170, 120, 60),
        demoRole("medic", "innocents", "Sanitäter", "Medic", 0, 170, 150),
        demoRole("banker", "innocents", "Bankier", "Banker", 255, 230, 0),
        demoRole("sniffer", "innocents", "Schnüffler", "Sniffer", 120, 90, 60),
        demoRole("survivalist", "innocents", "Überlebender", "Survivalist", 60, 140, 90),
        demoRole("paladin", "innocents", "Paladin", "Paladin", 90, 150, 220),
        demoRole("defective", "innocents", "Defektiv", "Defective", 120, 20, 160),
        demoRole("spy", "innocents", "Spion", "Spy", 200, 200, 210),
        demoRole("marshal", "innocents", "Marschall", "Marshal", 40, 60, 110),
        demoRole("hitman", "traitors", "Auftragskiller", "Hitman", 150, 30, 30),
        demoRole("mesmerist", "traitors", "Hypnotiseur", "Mesmerist", 190, 80, 200),
        demoRole("thief", "traitors", "Dieb", "Thief", 60, 60, 70),
        demoRole("ghost", "traitors", "Geist", "Ghost", 15, 15, 20),
        demoRole("jackal", "jackals", "Schakal", "Jackal", 0, 190, 230),
        demoRole("pirate_captain", "pirates", "", "", 230, 120, 20),
        demoRole("amnesiac", "amnesiacs", "Amnesiker", "Amnesiac", 130, 130, 130),
        demoRole("unknown_role", "", "", "", 91, 94, 99),
        demoRole("wildcard", "", "Joker", "Wildcard", 255, 100, 0),
        demoRole("extremely_long_role_name_demo_ab", "bystanders", "Außergewöhnlich langer Rollenname", "Extremely long role name", 100, 180, 120)
      ]);
    }
    return { mode: "TTT2", roles: list };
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
    if (path === "/v1/roles") return demoRoles();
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
    gameDetails("SuperSport1988", "", query.m || "ttt_talsperre", 16, query.s || DEMO_ID, "terrortown", 0.5, query.lang || "de");
    var files = ["materials/talsperre/beton_01.vtf", "models/props/turbine.mdl", "sound/ttt/alarm.wav", "maps/ttt_talsperre.bsp"];
    var total = 140;
    var needed = total;
    var tick = 0;
    var phase = 0;
    // ?pct=<n> holds the real value: no run, only the status line of a loading game.
    if (demoScene.pct !== null) {
      window.SetStatusChanged("Sending client info...");
      return;
    }
    function restart() {
      resetBarScene(true);
      startLoad();
      progress = Core.createProgress();
      statusSet = false;
      needed = total;
      phase = 0;
      tick = 0;
      $("file").textContent = "";
      $("status").textContent = t.status_waiting;
      renderBar();
    }
    // Usual GMod order: server info, Workshop, client info, FastDL files, Lua. A run takes about 22 s: server info 1.5 s,
    // "Sending client info" holds 4 s (the innocent looks around), the files take 12 s, Lua and the punch line 4.5 s.
    setInterval(function () {
      tick++;
      if (phase === 0) {
        if (tick === 1) window.SetStatusChanged("Retrieving server info...");
        if (tick === 6) window.SetStatusChanged("Workshop Complete");
        if (tick === 8) window.SetStatusChanged("Sending client info...");
        if (tick === 24) {
          window.SetStatusChanged("Client info sent!");
          window.SetFilesTotal(total);
          phase = 1;
        }
      } else if (phase === 1) {
        needed = Math.max(0, needed - 3);
        window.SetFilesNeeded(needed);
        window.DownloadingFile(files[needed % files.length]);
        if (needed === 0) { phase = 2; tick = 0; }
      } else {
        window.DownloadingFile("");
        if (tick === 2) window.SetStatusChanged("Starting Lua...");
        if (tick === 18) restart();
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
  startLoad();
  applyLanguage();
  startBackgrounds();
  startMusic();
  renderBar();
  window.addEventListener("resize", scheduleLayout, false);
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(layout);

  if (document.readyState === "complete") onLoad();
  else window.addEventListener("load", onLoad, false);
})();
