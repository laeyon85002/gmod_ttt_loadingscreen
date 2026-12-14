// Smoke tests for the GMod glue (autorun and the parts under lua/loadingscreen_report/) against a
// fake GMod: hooks, timers, HTTP and files are recorded, nothing leaves the process. They catch typos
// and wrong wiring; the rules themselves are tested in logic.test.js. Real GMod (LuaJIT) is only
// reached by the run on the test server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createLogic, utf8 } from "./lua.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "lua");

const FAKE_GMOD = String.raw`
  SERVER = true
  _files, _json, _hooks, _timers, _simple, _http, _log = {}, {}, {}, {}, {}, {}, {}
  _humans, _weapons, _tick, _now, _round = {}, {}, 1, 1000, 0
  ROUND_ACTIVE = 3
  DMG_CRUSH, DMG_BULLET, DMG_SLASH, DMG_BURN, DMG_FALL, DMG_BLAST, DMG_CLUB, DMG_DROWN, DMG_BLAST_SURFACE = 1, 2, 4, 8, 32, 64, 128, 16384, 134217728
  MOVETYPE_WALK = 2
  function MsgN(s) _log[#_log + 1] = s end
  function isstring(v) return type(v) == "string" end
  function istable(v) return type(v) == "table" end
  function isnumber(v) return type(v) == "number" end
  function IsValid(e) return e ~= nil and e ~= false and e.invalid ~= true end
  function GetRoundState() return _round end
  function string.TrimRight(s, c) return (s:gsub(c .. "+$", "")) end
  os.time = function() return _now end
  hook = { Add = function(ev, name, fn) _hooks[ev] = _hooks[ev] or {}; _hooks[ev][name] = fn end }
  function callHook(ev, ...) for _, fn in pairs(_hooks[ev] or {}) do fn(...) end end
  timer = {
    Create = function(name, delay, reps, fn) _timers[name] = { delay = delay, fn = fn } end,
    Simple = function(delay, fn) _simple[#_simple + 1] = { delay = delay, fn = fn } end,
  }
  file = {
    Exists = function(p) return _files[p] ~= nil end,
    -- The language files of TTT2 live in the LUA path; a call without it or with another path reads nothing in GMod.
    Read = function(p, path)
      if p:find("^terrortown/") and path ~= "LUA" then error("file.Read(" .. p .. "): the path must be LUA, not " .. tostring(path)) end
      return _files[p]
    end,
    Write = function(p, c) _files[p] = c end,
    Delete = function(p) _files[p] = nil end,
    CreateDir = function() end,
  }
  util = { TableToJSON = json, JSONToTable = function(s) return _json[s] end }
  -- Like GMod, HTTP() answers false when the request cannot even be started (then neither callback runs).
  _httpFail = false
  HTTP = function(req)
    if _httpFail then return false end
    _http[#_http + 1] = req
    return true
  end
  game = { GetMap = function() return "ttt_test" end }
  player = { GetHumans = function() return _humans end, GetAll = function() return _humans end }
  engine = { TickCount = function() return _tick end }
  weapons = { GetStored = function(c) return _weapons[c] end }

  function pid(i) return "7656119" .. string.format("%010d", 8000000000 + i) end
  function mkPlayer(id, o)
    o = o or {}
    local p = { team = o.team, weapon = o.weapon, bot = o.bot or false }
    function p.IsPlayer() return true end
    function p.IsBot() return p.bot end
    function p.EntIndex() return o.index or 1 end
    function p.IsWeapon() return false end
    function p.GetClass() return "player" end
    function p.SteamID64() return id end
    function p.GetActiveWeapon() return p.weapon end
    function p.IsInTeam(self, other) return self.team ~= nil and self.team == other.team end
    return p
  end
  function mkWeapon(class)
    return { IsPlayer = function() return false end, IsWeapon = function() return true end, GetClass = function() return class end }
  end
  WORLD = { IsPlayer = function() return false end, IsWeapon = function() return false end, GetClass = function() return "worldspawn" end }
  function mkDamage(mask, attacker, inflictor)
    return { GetDamageType = function() return mask end, GetAttacker = function() return attacker end, GetInflictor = function() return inflictor end }
  end

  function include(path)
    local name = path:match("([%w_]+)%.lua$")
    return assert(load(_G["SRC_" .. name], "@" .. name))()
  end
  -- The module under test sits in the global "logic" of the harness; include() hands it out again.
  SRC_logic = LOGIC_SOURCE
  _files["loadingscreen/config.json"] = "CFG"
  _json["CFG"] = { url = "https://service.example/", token = "secret" }
  function startAddon()
    assert(load(SRC_autorun, "@autorun"))()
    callHook("InitPostEntity")
  end
  function tick() _timers["loadingscreen_report"].fn() end
  function bodies()
    local out = {}
    for i, req in ipairs(_http) do out[i] = req.body end
    return out
  end

  -- Spec 005: TTT2 roles. Nothing of it exists until setupRoles() runs (the other tests have no TTT2).
  _cv, _cvcb, _find = {}, {}, {}
  function file.Find(pattern, path)
    if path ~= "LUA" then error("file.Find(" .. pattern .. "): the path must be LUA, not " .. tostring(path)) end
    return _find[pattern] or {}, {}
  end
  function GetConVar(name)
    if _cv[name] == nil then return nil end
    return { GetBool = function() return _cv[name] == true end, GetInt = function() return tonumber(_cv[name]) or 0 end }
  end
  cvars = { AddChangeCallback = function(name, fn, id)
    _cvcb[name] = _cvcb[name] or {}
    _cvcb[name][#_cvcb[name] + 1] = fn
  end }
  -- Changes a ConVar like the F1 menu does: the value first, then the callbacks.
  function setCv(name, value)
    local old = _cv[name]
    _cv[name] = value
    for _, fn in ipairs(_cvcb[name] or {}) do fn(name, old and "1" or "0", value and "1" or "0") end
  end
  -- o: team, base (name of the base role), notSelectable, fail (IsSelectable throws), color
  function mkRole(name, index, o)
    o = o or {}
    local role = { name = name, index = index, defaultTeam = o.team, notSelectable = o.notSelectable, color = o.color or { r = 10, g = 20, b = 30, a = 255 } }
    if o.base then role.baserole = o.base end
    function role.IsSelectable(self, avoidHook)
      -- Without avoidHook the role would ask the hook of other addons, which differs per round.
      if avoidHook ~= true then error("IsSelectable must be called with avoidHook = true") end
      if o.fail then error("IsSelectable failed") end
      if name == "innocent" or name == "traitor" then return true end
      if name ~= "detective" and not GetConVar("ttt_newroles_enabled"):GetBool() then return false end
      if self.notSelectable then return false end
      return GetConVar("ttt_" .. name .. "_enabled"):GetBool()
    end
    return role
  end
  -- A TTT2 with the built-in roles, jester, vampire, hitman (sub role of traitor) and sidekick
  -- (never selectable). extra: more roles by name, mutate: a function that gets the list.
  function setupRoles(extra, mutate)
    TTT2 = true
    GAMEMODE = { Name = "TTT2" }
    _cv["ttt_newroles_enabled"] = true
    local list = {
      mkRole("none", 0, { team = "nones", notSelectable = true }),
      mkRole("innocent", 1, { team = "innocents", color = { r = 80, g = 173, b = 59, a = 255 } }),
      mkRole("traitor", 2, { team = "traitors", color = { r = 209, g = 43, b = 39, a = 255 } }),
      mkRole("detective", 3, { team = "innocents", color = { r = 31, g = 77, b = 191, a = 255 } }),
      mkRole("jester", 4, { team = "jesters" }),
      mkRole("hitman", 5, { team = "traitors", base = 2 }),
      mkRole("sidekick", 6, { team = "nones", notSelectable = true }),
      mkRole("vampire", 7, { team = "vampires" }),
    }
    for i, name in ipairs(extra or {}) do list[#list + 1] = mkRole(name, 100 + i, { team = "extras" }) end
    if mutate then mutate(list) end
    roles = {
      GetList = function() return list end,
      GetByIndex = function(i)
        for _, r in ipairs(list) do if r.index == i then return r end end
        return list[1]
      end,
    }
    for _, r in ipairs(list) do
      if r.name ~= "innocent" and r.name ~= "traitor" and r.name ~= "none" and not r.notSelectable then _cv["ttt_" .. r.name .. "_enabled"] = true end
    end
  end
  function mapStart() for _, s in ipairs(_simple) do if s.delay == 20 then s.fn() end end end
  function rolesHttp()
    local out = {}
    for _, r in ipairs(_http) do if string.find(r.body, '"roles"', 1, true) then out[#out + 1] = r end end
    return out
  end
`;

async function glue() {
  const L = await createLogic();
  const sources = { autorun: join(root, "autorun", "server", "sv_loadingscreen_report.lua") };

  for (const file of readdirSync(join(root, "loadingscreen_report"))) {
    if (file !== "logic.lua") sources[file.replace(/\.lua$/, "")] = join(root, "loadingscreen_report", file);
  }

  for (const [name, path] of Object.entries(sources)) L.lua.global.set(`SRC_${name}`, readFileSync(path, "utf8"));
  await L.lua.doString(FAKE_GMOD);

  const parsed = async () => (await L.run(`return bodies()`)).map((b) => JSON.parse(b));
  return { L, parsed };
}

async function gt(name, fn) {
  test(name, async () => {
    const g = await glue();
    try {
      await fn(g);
    } finally {
      g.L.close();
    }
  });
}

gt("the autorun loads every part and a missing config disables reporting", async ({ L }) => {
  const r = await L.run(`
    _files["loadingscreen/config.json"] = nil
    startAddon()
    return { #_http, #_simple, _timers["loadingscreen_report"] == nil, _log[1] }
  `);
  assert.deepEqual(r.slice(0, 3), [0, 0, true]);
  assert.match(r[3], /no config\.json/);
});

gt("Leon 2026-12-14: a server on another port (MapForge smoke run) does not report", async ({ L }) => {
  const r = await L.run(`
    _cv["hostport"] = 27118
    startAddon()
    return { #_http, _timers["loadingscreen_report"] == nil, _log[1] }
  `);
  assert.deepEqual(r.slice(0, 2), [0, true]);
  assert.match(r[2], /port 27118/);
});

gt("Leon 2026-12-14: the server on 27015 or on the port of config.json reports", async ({ L }) => {
  const plain = await L.run(`
    _cv["hostport"] = 27015
    startAddon()
    return _timers["loadingscreen_report"] ~= nil
  `);
  assert.equal(plain, true);
});

gt("Leon 2026-12-14: port in config.json moves the reporting server", async ({ L }) => {
  const r = await L.run(`
    _json["CFG"].port = 27020
    _cv["hostport"] = 27020
    startAddon()
    return _timers["loadingscreen_report"] ~= nil
  `);
  assert.equal(r, true);
});

gt("a tick sends the play time first, then the extras with the minutes per map", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    callHook("PlayerInitialSpawn", mkPlayer(pid(1)))
    callHook("PlayerInitialSpawn", mkPlayer("90071996842377216", { bot = true }))
    _now = _now + 6 * 60
    tick()
  `);
  const bodies = await parsed();
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[0], { players: [{ id: "76561198000000001", minutes: 6 }] });
  assert.deepEqual(bodies[1], { mapMinutes: [{ map: "ttt_test", minutes: 6 }] });
  const req = await L.run(`return { _http[1].url, _http[1].headers["Authorization"], _http[1].method }`);
  assert.deepEqual(req, ["https://service.example/v1/ingest", "Bearer secret", "POST"]);
});

gt("a rejected play time report drops the minutes, a failed one keeps them", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    callHook("PlayerInitialSpawn", mkPlayer(pid(1)))
    _now = _now + 3 * 60
    tick()
    _http[1].success(503) -- play time: stays buffered
    _http[2].failed() -- extras: stays buffered, try 1
    tick()
  `);
  let bodies = await parsed();
  assert.equal(bodies.length, 4);
  assert.deepEqual(bodies[2], { players: [{ id: "76561198000000001", minutes: 3 }] });
  assert.deepEqual(bodies[3], { mapMinutes: [{ map: "ttt_test", minutes: 3 }] });

  await L.run(`
    _http[3].success(400) -- play time: dropped
    _http[4].success(400) -- extras: dropped
    tick()
  `);
  bodies = await parsed();
  assert.equal(bodies.length, 4, "nothing is sent again after 400");
  const log = await L.run(`return _log`);
  assert.ok(log.some((l) => /player report rejected \(400\)/.test(l)));
  assert.ok(log.some((l) => /extras report rejected \(400\)/.test(l)));
});

gt("counters: death kinds, first death, teamkills, hits once per tick, weapon names", async ({ L, parsed }) => {
  await L.run(`
    _weapons.weapon_ttt_m16 = { PrintName = "M16" }
    _weapons.weapon_zm_improvised = { PrintName = "crowbar_name" }
    startAddon()
    _round = ROUND_ACTIVE
    callHook("TTTBeginRound")
    local a, b, c = mkPlayer(pid(1), { team = "inno" }), mkPlayer(pid(2), { team = "inno" }), mkPlayer(pid(3), { team = "traitor" })
    local m16 = mkWeapon("weapon_ttt_m16")
    -- a is pushed off a ledge by b with the crowbar in hand: a fall, first death of the round
    b.weapon = mkWeapon("weapon_zm_improvised")
    callHook("DoPlayerDeath", a, b, mkDamage(DMG_FALL, b, WORLD))
    -- c shoots b with the m16 twice in one tick, then once more in the next tick
    callHook("PostEntityTakeDamage", b, mkDamage(DMG_BULLET, c, m16), true)
    callHook("PostEntityTakeDamage", b, mkDamage(DMG_BULLET, c, m16), true)
    _tick = 2
    callHook("PostEntityTakeDamage", b, mkDamage(DMG_BULLET, c, m16), true)
    callHook("PostEntityTakeDamage", b, mkDamage(DMG_BULLET, c, m16), false) -- no damage taken
    callHook("PostEntityTakeDamage", b, mkDamage(DMG_FALL, c, c), true) -- fall never counts as a hit
    -- b drowns, c kills a teammate? no: b was killed by c (other team), then a bot kills c
    callHook("DoPlayerDeath", b, c, mkDamage(DMG_BULLET, c, m16))
    local bot = mkPlayer("90071996842377216", { bot = true })
    callHook("DoPlayerDeath", c, bot, mkDamage(DMG_BLAST, bot, WORLD))
    -- a teamkill: c's teammate d is shot by c
    local d = mkPlayer(pid(4), { team = "traitor" })
    callHook("DoPlayerDeath", d, c, mkDamage(DMG_BULLET, c, m16))
    -- outside the round nothing counts
    _round = 0
    callHook("DoPlayerDeath", b, WORLD, mkDamage(DMG_DROWN, WORLD, WORLD))
    tick()
  `);
  const bodies = await parsed();
  const extras = bodies.find((b) => b.stats);
  assert.ok(extras, "an extras report was sent");
  const byId = Object.fromEntries(extras.stats.map((s) => [s.id.slice(-1), s]));
  assert.equal(byId["1"].deathsFall, 1);
  assert.equal(byId["1"].firstDeaths, 1);
  assert.equal(byId["2"].deathsFall, 0);
  assert.equal(byId["2"].firstDeaths, 0);
  assert.equal(byId["3"].teamkills, 1);
  assert.deepEqual(byId["3"].weaponHits, [{ class: "weapon_ttt_m16", hits: 2 }]);
  assert.equal(byId["3"].deathsBlast, 0, "a death with a bot involved counts no kind");
  assert.deepEqual(extras.weapons, [{ class: "weapon_ttt_m16", name: "M16" }]);
});

gt("a bot as the first victim means nobody is first this round; a human killed by a bot can be first", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    _round = ROUND_ACTIVE
    callHook("TTTBeginRound")
    local bot = mkPlayer("90071996842377216", { bot = true })
    local a = mkPlayer(pid(1))
    callHook("DoPlayerDeath", bot, WORLD, mkDamage(DMG_FALL, WORLD, WORLD))
    callHook("DoPlayerDeath", a, WORLD, mkDamage(DMG_FALL, WORLD, WORLD))
    callHook("TTTBeginRound")
    callHook("DoPlayerDeath", a, bot, mkDamage(DMG_BULLET, bot, WORLD))
    tick()
  `);
  const extras = (await parsed()).find((b) => b.stats);
  assert.equal(extras.stats[0].firstDeaths, 1);
  assert.equal(extras.stats[0].deathsFall, 1);
});

gt("distance: one sample per second counts a walked step, not a jump", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    local p = mkPlayer(pid(1))
    local x, ground = 0, true
    p.IsTerror = function() return true end
    p.GetMoveType = function() return MOVETYPE_WALK end
    p.InVehicle = function() return false end
    p.OnGround = function() return ground end
    p.GetPos = function() return { x = x, y = 0, z = 0 } end
    _humans = { p }
    local sample = _timers["loadingscreen_report_distance"].fn
    sample() -- reference point
    x = 1000; sample() -- 1000 units = 19.05 m
    x = 1100; ground = false; sample() -- in the air: no count
    x = 1200; ground = true; sample() -- previous sample was in the air: no count
    x = 1300; sample() -- 100 units = 1.905 m
    tick()
  `);
  const extras = (await parsed()).find((b) => b.stats);
  assert.equal(extras.stats[0].distanceM, 1);
});

gt("online: first report after 120 s even when empty, changes after 15 s, sign of life with players", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    callHook("PlayerInitialSpawn", mkPlayer(pid(2))) -- before the first report: ignored as a trigger
  `);
  assert.equal(await L.run(`return _timers["loadingscreen_report_online_change"] == nil`), true);
  await L.run(`
    local first
    for _, s in ipairs(_simple) do if s.delay == 120 then first = s end end
    first.fn()
    callHook("PlayerInitialSpawn", mkPlayer(pid(1)))
    callHook("PlayerInitialSpawn", mkPlayer("90071996842377216", { bot = true }))
    _timers["loadingscreen_report_online_change"].fn()
    tick()
  `);
  const online = (await parsed()).filter((b) => b.online);
  assert.deepEqual(online[0], { online: ["76561198000000002"] });
  assert.deepEqual(online[1], { online: ["76561198000000001", "76561198000000002"] });
  assert.deepEqual(online[2], online[1]);
  assert.equal(await L.run(`return _timers["loadingscreen_report_online_change"].delay`), 15);
});

gt("maps: the display names go out once, nothing without a usable file", async ({ L, parsed }) => {
  await L.run(`
    _files["enhancedmapvote/maps.json"] = "MAPS"
    _json["MAPS"] = { TTT_B = { displayName = "Bravo" }, ttt_a = { displayName = "Alpha" }, ttt_none = {} }
    startAddon()
    for _, s in ipairs(_simple) do if s.delay == 15 then s.fn() end end
    _http[#_http].failed() -- retried after 60 s
  `);
  assert.equal(await L.run(`return #_simple`), 4); // 5 s play time, 120 s online, 15 s maps, 60 s retry
  assert.deepEqual((await parsed()).filter((b) => b.maps)[0], {
    maps: [
      { name: "ttt_a", displayName: "Alpha" },
      { name: "ttt_b", displayName: "Bravo" },
    ],
  });
});

gt("maps: a missing file sends nothing", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    for _, s in ipairs(_simple) do if s.delay == 15 then s.fn() end end
  `);
  assert.equal((await parsed()).filter((b) => b.maps).length, 0);
});

gt("countBots in config.json lets bots count in counters, distance and online", async ({ L, parsed }) => {
  await L.run(`
    _json["CFG"].countBots = true
    startAddon()
    _round = ROUND_ACTIVE
    callHook("TTTBeginRound")
    local bot = mkPlayer("90071996842377216", { bot = true })
    callHook("PlayerInitialSpawn", bot)
    callHook("DoPlayerDeath", bot, WORLD, mkDamage(DMG_DROWN, WORLD, WORLD))
    local first
    for _, s in ipairs(_simple) do if s.delay == 120 then first = s end end
    first.fn()
    tick()
  `);
  const bodies = await parsed();
  const extras = bodies.find((b) => b.stats);
  assert.equal(extras.stats[0].id, "76561190000000001");
  assert.equal(extras.stats[0].deathsDrown, 1);
  assert.equal(extras.stats[0].firstDeaths, 1);
  assert.deepEqual(bodies.find((b) => b.online), { online: ["76561190000000001"] });
});

gt("without countBots, bot IDs in pending.json and pending_stats.json are dropped and never sent (C1)", async ({ L, parsed }) => {
  await L.run(`
    local bot = "76561190000000007"
    _files["loadingscreen/pending.json"] = "PENDING"
    _json["PENDING"] = { { id = bot, minutes = 5 }, { id = pid(1), minutes = 2 } }
    _files["loadingscreen/pending_stats.json"] = "PSTATS"
    _json["PSTATS"] = { stats = { { id = bot, teamkills = 3 }, { id = pid(1), teamkills = 1 } }, maps = {} }
    startAddon()
    for _, s in ipairs(_simple) do if s.delay == 5 then s.fn() end end
    tick()
  `);
  const bodies = await parsed();
  assert.deepEqual(bodies[0], { players: [{ id: "76561198000000001", minutes: 2 }] });
  const extras = bodies.find((b) => b.stats);
  assert.deepEqual(extras.stats.map((s) => s.id), ["76561198000000001"]);
  assert.ok(!JSON.stringify(bodies).includes("76561190000000007"));
});

gt("shutdown saves minutes and extras, nothing else is sent", async ({ L }) => {
  const r = await L.run(`
    startAddon()
    _round = ROUND_ACTIVE
    local p = mkPlayer(pid(1))
    callHook("PlayerInitialSpawn", p)
    callHook("DoPlayerDeath", p, WORLD, mkDamage(DMG_DROWN, WORLD, WORLD))
    _now = _now + 90
    callHook("ShutDown")
    return { #_http, _files["loadingscreen/pending.json"], _files["loadingscreen/pending_stats.json"] }
  `);
  assert.equal(r[0], 0);
  assert.deepEqual(JSON.parse(r[1]), [{ id: "76561198000000001", minutes: 2 }]);
  const saved = JSON.parse(r[2]);
  assert.equal(saved.stats[0].deathsDrown, 1);
  assert.deepEqual(saved.maps, [{ map: "ttt_test", minutes: 2, tries: 0 }]);
});

// ---------------------------------------------------------------------------------------------
// Roles (Spec 005, A3 and the findings D1 to D3 of the delta review)

/** The bodies of the roles reports so far, parsed. */
const rolesBodies = async (L) =>
  (await L.run(`local out = {} for i, r in ipairs(rolesHttp()) do out[i] = r.body end return out`)).map((b) => JSON.parse(b));
const roleNames = (body) => body.roles.list.map((r) => r.name);
const LANG_FILES = String.raw`
  _find["terrortown/lang/de/*.lua"] = { "jester.lua" }
  _files["terrortown/lang/de/jester.lua"] = 'local L = LANG.CreateLanguage("de")\nL[JESTER.name] = "Narr"\nL["target_" .. JESTER.name] = "Narr als Ziel"'
  _find["terrortown/lang/en/*.lua"] = { "jester.lua" }
  _files["terrortown/lang/en/jester.lua"] = 'L[JESTER.name] = "Jester"'
  _files["terrortown/lang/de.lua"] = 'L.traitor = "Verräter"\nL.innocent = "Unschuldiger"\nL.detective = "Detektiv"'
  _files["terrortown/lang/en.lua"] = 'L.traitor = "Traitor"\nL.innocent = "Innocent"'
`;

gt("roles: a map start sends one report after 20 s with team, color and names, nothing else", async ({ L }) => {
  await L.run(`${LANG_FILES}
    setupRoles()
    startAddon()
    assert(#rolesHttp() == 0, "nothing before the 20 s")
    mapStart()
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 1);
  assert.deepEqual(Object.keys(bodies[0]), ["roles"]);
  assert.equal(bodies[0].roles.mode, "TTT2");
  assert.deepEqual(roleNames(bodies[0]), ["innocent", "detective", "traitor", "hitman", "jester", "vampire"]);
  const byName = Object.fromEntries(bodies[0].roles.list.map((r) => [r.name, r]));
  assert.deepEqual(byName.innocent, { name: "innocent", team: "innocents", de: "Unschuldiger", en: "Innocent", color: [80, 173, 59] });
  assert.equal(utf8(byName.traitor.de), "Verräter");
  assert.equal(byName.detective.team, "innocents");
  assert.equal(byName.hitman.team, "traitors");
  assert.deepEqual(byName.jester, { name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [10, 20, 30] });
  assert.deepEqual(byName.vampire, { name: "vampire", team: "vampires", color: [10, 20, 30] }, "no language file: no names");
  const req = await L.run(`return { _http[1].url, _http[1].headers["Authorization"], _http[1].method }`);
  assert.deepEqual(req, ["https://service.example/v1/ingest", "Bearer secret", "POST"]);
});

gt("roles: a second check without a change sends nothing, also after two ticks and a ConVar callback", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    tick()
    setCv("ttt_jester_enabled", true)
    tick()
  `);
  assert.equal((await rolesBodies(L)).length, 1);
});

// Spec 010: the service holds one list for every reporting server. Another server from the same install
// (a MapForge smoke run uses the same addons and data/loadingscreen/config.json) may overwrite it, so the
// list accepted earlier says nothing about the stand of the service.
gt("roles: a new round sends the unchanged list again, so the service is right at the latest by then (010)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    callHook("TTTPrepareRound")
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[1], bodies[0]);
});

gt("roles: the first human joining sends the unchanged list again, a bot or a second human does not (010)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    local p, q = mkPlayer(pid(1)), mkPlayer(pid(2))
    local bot = mkPlayer("90071996842377216", { bot = true })
    _humans = { p }
    callHook("PlayerInitialSpawn", p)
  `);
  assert.equal((await rolesBodies(L)).length, 2, "the first human");
  await L.run(`
    rolesHttp()[2].success(204)
    callHook("PlayerInitialSpawn", mkPlayer("90071996842377216", { bot = true }))
    _humans = { _humans[1], mkPlayer(pid(2)) }
    callHook("PlayerInitialSpawn", _humans[2])
  `);
  assert.equal((await rolesBodies(L)).length, 2, "no report for a bot or a second human");
});

gt("roles: a forced report noted during a flight is still forced after a 503 of that flight (010)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    callHook("TTTPrepareRound") -- report 2, open
    callHook("TTTPrepareRound") -- noted
    rolesHttp()[2].success(503)
  `);
  assert.equal((await rolesBodies(L)).length, 3, "the noted round start sends although the list was accepted before");
  await L.run(`rolesHttp()[3].success(204)`);
  assert.equal((await rolesBodies(L)).length, 3, "nothing is left to send");
});

gt("roles: a rejected list stays unsent at a new round and at the first join (010)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(400)
    callHook("TTTPrepareRound")
    local p = mkPlayer(pid(1))
    _humans = { p }
    callHook("PlayerInitialSpawn", p)
  `);
  assert.equal((await rolesBodies(L)).length, 1);
});

gt("roles: a changed ConVar with players on the server sends after the 2 s timer, one new report", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    _humans = { mkPlayer(pid(1)) }
    setCv("ttt_jester_enabled", false)
    setCv("ttt_vampire_enabled", false)
  `);
  assert.equal((await rolesBodies(L)).length, 1, "the timer has not run yet");
  assert.equal(await L.run(`return _timers["loadingscreen_report_roles_change"].delay`), 2);
  await L.run(`_timers["loadingscreen_report_roles_change"].fn()`);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2);
  assert.deepEqual(roleNames(bodies[1]), ["innocent", "detective", "traitor", "hitman"]);
});

gt("roles: a changed ConVar on a server without players sends at once and starts no timer", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    setCv("ttt_jester_enabled", false)
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2);
  assert.ok(!roleNames(bodies[1]).includes("jester"));
  assert.equal(await L.run(`return _timers["loadingscreen_report_roles_change"] == nil`), true);
});

gt("roles: callbacks hang on ttt_newroles_enabled and every existing _enabled ConVar, registered at init", async ({ L }) => {
  assert.deepEqual(
    await L.run(`
      setupRoles()
      assert(next(_cvcb) == nil, "nothing is registered before the init")
      startAddon()
      local names = {}
      for name in pairs(_cvcb) do names[#names + 1] = name end
      table.sort(names)
      return names
    `),
    ["ttt_detective_enabled", "ttt_hitman_enabled", "ttt_jester_enabled", "ttt_newroles_enabled", "ttt_vampire_enabled"]
  );
});

gt("roles: ttt_newroles_enabled off leaves innocent, traitor and detective", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    setCv("ttt_newroles_enabled", false)
  `);
  const bodies = await rolesBodies(L);
  assert.deepEqual(roleNames(bodies[1]), ["innocent", "detective", "traitor"]);
});

gt("roles: the last human leaving sends at once, even while he is still in player.GetHumans() (D1)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    local p = mkPlayer(pid(1))
    _humans = { p }
    _cv["ttt_jester_enabled"] = false -- changed while a timer still ran; the timer never fires in hibernation
    callHook("PlayerDisconnected", p) -- GMod calls the hook while p is still in the list
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2);
  assert.ok(!roleNames(bodies[1]).includes("jester"));
});

gt("roles: a player leaving while others stay does not check", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    local p, q = mkPlayer(pid(1)), mkPlayer(pid(2))
    _humans = { p, q }
    _cv["ttt_jester_enabled"] = false
    callHook("PlayerDisconnected", p)
  `);
  assert.equal((await rolesBodies(L)).length, 1);
});

gt("roles: a new round checks and sends a changed list", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    _cv["ttt_vampire_enabled"] = false
    callHook("TTTPrepareRound")
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2);
  assert.ok(!roleNames(bodies[1]).includes("vampire"));
});

gt("roles: only one report in flight; the changes meanwhile make one more report with the newest state", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart() -- report 1, no answer yet
    setCv("ttt_jester_enabled", false)
    setCv("ttt_vampire_enabled", false)
    tick()
  `);
  assert.equal((await rolesBodies(L)).length, 1, "no second HTTP while the first is open");
  await L.run(`rolesHttp()[1].success(204)`);
  let bodies = await rolesBodies(L);
  assert.equal(bodies.length, 2, "exactly one more after the answer");
  assert.deepEqual(roleNames(bodies[1]), ["innocent", "detective", "traitor", "hitman"]);
  await L.run(`rolesHttp()[2].success(204)`);
  assert.equal((await rolesBodies(L)).length, 2, "nothing is left to send");
});

gt("roles: 400 is not sent again with the same list, a changed list is sent", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(400)
    tick()
    mapStart()
    callHook("TTTPrepareRound")
  `);
  assert.equal((await rolesBodies(L)).length, 1);
  assert.ok((await L.run(`return _log`)).some((l) => /roles report rejected \(400\)/.test(l)));
  await L.run(`setCv("ttt_jester_enabled", false)`);
  assert.equal((await rolesBodies(L)).length, 2);
});

gt("roles: 503 and a failed request mean exactly one HTTP until the next tick (D2)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(503)
  `);
  assert.equal((await rolesBodies(L)).length, 1, "no send loop after an outage");
  await L.run(`tick()`);
  assert.equal((await rolesBodies(L)).length, 2, "the next tick sends again");
  await L.run(`rolesHttp()[2].failed()`);
  assert.equal((await rolesBodies(L)).length, 2);
  await L.run(`tick()`);
  assert.equal((await rolesBodies(L)).length, 3);
  assert.ok((await L.run(`return _log`)).some((l) => /roles report failed \(503\)/.test(l)));
});

gt("roles: a check during the flight repeats once after a 503, the second 503 ends it (D2)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    tick() -- recheck is noted
    rolesHttp()[1].success(503)
  `);
  assert.equal((await rolesBodies(L)).length, 2, "the noted check ran once");
  await L.run(`rolesHttp()[2].success(503)`);
  assert.equal((await rolesBodies(L)).length, 2, "a 503 without a noted check ends it");
});

gt("roles: without TTT2 or without roles.GetList nothing is sent and nothing fails", async ({ L }) => {
  await L.run(`
    startAddon() -- no TTT2 at all
    mapStart()
    tick()
    callHook("TTTPrepareRound")
    callHook("PlayerDisconnected", mkPlayer(pid(1)))
  `);
  assert.equal((await rolesBodies(L)).length, 0);
  await L.run(`
    TTT2 = true
    roles = {}
    mapStart()
    tick()
    callHook("TTTPrepareRound")
  `);
  assert.equal((await rolesBodies(L)).length, 0);
});

gt("roles: a role whose IsSelectable throws counts as off, the others go along", async ({ L }) => {
  await L.run(`
    setupRoles(nil, function(list) list[#list + 1] = mkRole("clown", 50, { team = "clowns", fail = true }) end)
    startAddon()
    mapStart()
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies.length, 1);
  assert.deepEqual(roleNames(bodies[0]), ["innocent", "detective", "traitor", "hitman", "jester", "vampire"]);
});

gt("roles: a sub role of a switched-off base role is not reported (hitman needs only traitor)", async ({ L }) => {
  await L.run(`
    setupRoles(nil, function(list)
      list[#list + 1] = mkRole("sheriff", 60, { team = "innocents", base = 3 })
    end)
    startAddon()
    _cv["ttt_detective_enabled"] = false
    mapStart()
  `);
  const names = roleNames((await rolesBodies(L))[0]);
  assert.ok(!names.includes("detective") && !names.includes("sheriff"));
  assert.ok(names.includes("hitman"));
});

gt("roles: without a config the hooks do nothing and nothing fails (D3)", async ({ L }) => {
  const r = await L.run(`
    _files["loadingscreen/config.json"] = nil
    setupRoles()
    startAddon()
    local p = mkPlayer(pid(1))
    _humans = { p }
    callHook("TTTPrepareRound")
    callHook("PlayerDisconnected", p)
    return { #_http, next(_cvcb) == nil }
  `);
  assert.deepEqual(r, [0, true]);
});

gt("roles: an unusable game mode name falls back to TTT2", async ({ L }) => {
  await L.run(`
    setupRoles()
    GAMEMODE = { Name = "Bad" .. string.char(1) }
    startAddon()
    mapStart()
  `);
  assert.equal((await rolesBodies(L))[0].roles.mode, "TTT2");
});

gt("roles: more than 64 roles are cut with one log line per map start", async ({ L }) => {
  await L.run(`
    local extra = {}
    for i = 1, 62 do extra[i] = string.format("extra%02d", i) end
    setupRoles(extra)
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    setCv("ttt_extra01_enabled", false)
    setCv("ttt_extra02_enabled", true)
  `);
  const bodies = await rolesBodies(L);
  assert.equal(bodies[0].roles.list.length, 64);
  assert.deepEqual(roleNames(bodies[0]).slice(0, 3), ["innocent", "detective", "traitor"]);
  const logs = (await L.run(`return _log`)).filter((l) => /roles/.test(l) && /not reported/.test(l));
  assert.equal(logs.length, 1);
});

// ---------------------------------------------------------------------------------------------
// Review Paket A (Spec 005): errors in the hooks (B2), HTTP() answering false (B3), dropped names (B4)

gt("roles: an error in the check never leaves the hooks, the timer or the ConVar callback, and nothing stays in flight", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    _humans = {}
    local real = HTTP
    HTTP = function() error("boom") end
    local p = mkPlayer(pid(1))
    setCv("ttt_jester_enabled", false) -- nobody there: at once; the list differs from now on, every check wants to send
    callHook("TTTPrepareRound")
    _humans = { p }
    callHook("PlayerDisconnected", p)
    setCv("ttt_vampire_enabled", false) -- a human is there: the 2 s timer
    _timers["loadingscreen_report_roles_change"].fn()
    _humans = {}
    setCv("ttt_vampire_enabled", true) -- nobody there: at once
    HTTP = real
  `);
  const failed = (await L.run(`return _log`)).filter((l) => /roles check failed.*boom/.test(l));
  assert.equal(failed.length, 5, "one log line per failed check");
  await L.run(`tick()`);
  assert.equal((await rolesBodies(L)).length, 2, "after the error the next tick sends again, nothing stuck in flight");
});

gt("roles: an error in the fingerprint leaves the hook and is logged", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    mapStart()
    rolesHttp()[1].success(204)
    local real = string.format
    string.format = function() error("no format") end
    local ok, err = pcall(callHook, "TTTPrepareRound")
    string.format = real
    assert(ok, tostring(err))
  `);
  assert.ok((await L.run(`return _log`)).some((l) => /roles check failed.*no format/.test(l)));
});

gt("roles: HTTP() answering false counts as a failed request, nothing stays in flight until the map changes (B3)", async ({ L }) => {
  await L.run(`
    setupRoles()
    startAddon()
    _httpFail = true
    mapStart()
  `);
  assert.equal((await rolesBodies(L)).length, 0);
  assert.ok((await L.run(`return _log`)).some((l) => /roles report failed \(0\)/.test(l)));
  await L.run(`_httpFail = false tick()`);
  assert.equal((await rolesBodies(L)).length, 1, "the next tick sends: nothing stuck in flight");
});

gt("HTTP() answering false keeps the play time minutes for the next tick, like a failed request (B3)", async ({ L, parsed }) => {
  await L.run(`
    startAddon()
    callHook("PlayerInitialSpawn", mkPlayer(pid(1)))
    _now = _now + 6 * 60
    _httpFail = true
    tick()
  `);
  assert.equal((await parsed()).length, 0);
  const logs = await L.run(`return _log`);
  assert.ok(logs.some((l) => /player report failed \(0\), minutes stay buffered/.test(l)));
  await L.run(`_httpFail = false tick()`);
  const bodies = await parsed();
  assert.deepEqual(bodies[0], { players: [{ id: "76561198000000001", minutes: 6 }] });
});

gt("roles: a selectable role with an invalid name is counted in the log line, once per map start (B4)", async ({ L }) => {
  await L.run(`
    setupRoles(nil, function(list)
      list[#list + 1] = mkRole("Bad Role", 70, { team = "bads" })
      list[#list + 1] = mkRole("worse-role", 71, { team = "bads" })
      list[#list + 1] = mkRole("off role", 72, { team = "bads", notSelectable = true })
    end)
    _cv["ttt_Bad Role_enabled"] = true
    _cv["ttt_worse-role_enabled"] = true
    startAddon()
    mapStart()
  `);
  const bodies = await rolesBodies(L);
  assert.deepEqual(roleNames(bodies[0]), ["innocent", "detective", "traitor", "hitman", "jester", "vampire"]);
  const logs = (await L.run(`return _log`)).filter((l) => /roles/.test(l) && /not reported/.test(l));
  assert.equal(logs.length, 1);
  assert.match(logs[0], /^\[loadingscreen\] 2 roles not reported/);
});
