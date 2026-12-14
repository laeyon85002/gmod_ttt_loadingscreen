// Tests for addon/lua/loadingscreen_report/logic.lua, run in wasmoon (Lua 5.4).
// Rules and limits: specs/002-bilanz-online/plan.md ("Gemeinsame Grenzen", "Melden und Fehler").
import { test } from "node:test";
import assert from "node:assert/strict";
import { createLogic, utf8 } from "./lua.js";

/** One test with a fresh Lua state. */
function lt(name, fn) {
  test(name, async () => {
    const L = await createLogic();
    try {
      await fn(L);
    } finally {
      L.close();
    }
  });
}

// Lua helpers shared by the chunks: the i-th valid SteamID64 and a state.
const P = `
  local function pid(i) return "7656119" .. string.format("%010d", 8000000000 + i) end
  local state = logic.newState()
`;

const near = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} is not ${expected}`);

// ---------------------------------------------------------------------------------------------
// Loading (Delta D5)

lt("the module loads without GMod globals and without Lua 5.4 only functions", async (L) => {
  assert.equal(
    await L.run(
      `return { table.unpack == nil, utf8 == nil, math.type == nil, math.tointeger == nil, string.pack == nil, MsgN == nil, CurTime == nil, bit == nil }`
    ).then((r) => r.every(Boolean)),
    true
  );
  assert.equal(await L.run(`return type(logic)`), "table");
});

lt("loading the module defines no new globals", async (L) => {
  const added = await L.run(`
    local before = {}
    for k in pairs(_G) do before[k] = true end
    assert(load(LOGIC_SOURCE, "@logic.lua"))()
    local added = {}
    for k in pairs(_G) do if not before[k] then added[#added + 1] = k end end
    return added
  `);
  assert.deepEqual(added, []);
});

lt("GLua syntax makes the load fail", async (L) => {
  assert.equal(await L.run(`return load("local a = 1 if a != 2 then a = 3 end") == nil`), true);
  assert.equal(await L.run(`return load("for i = 1, 3 do if i == 2 then continue end end") == nil`), true);
});

// ---------------------------------------------------------------------------------------------
// deathKind

lt("deathKind: crowbar swing, fall after a push, blast, drowning, bullet", async (L) => {
  const kind = (mask, cls) => L.run(`return logic.deathKind(${mask}, ${cls}, F)`);
  assert.equal(await kind("F.CLUB", `"weapon_zm_improvised"`), "crowbar");
  // A push with the crowbar in the pusher's hand ends as fall damage, never as a crowbar kill.
  assert.equal(await kind("F.FALL", `"weapon_zm_improvised"`), "fall");
  assert.equal(await kind("F.BLAST", `nil`), "blast");
  assert.equal(await kind("F.BLAST_SURFACE", `nil`), "blast");
  assert.equal(await kind("F.DROWN", `nil`), "drown");
  assert.equal(await kind("F.BULLET", `"weapon_ttt_m16"`), null);
  assert.equal(await kind("F.CLUB", `"weapon_ttt_m16"`), null);
  assert.equal(await kind("F.CLUB", `nil`), null);
  assert.equal(await kind("0", `nil`), null);
});

lt("deathKind: several flags follow the order crowbar, blast, fall, drown", async (L) => {
  const kind = (mask, cls) => L.run(`return logic.deathKind(${mask}, ${cls}, F)`);
  assert.equal(await kind("F.CLUB + F.BLAST", `"weapon_zm_improvised"`), "crowbar");
  assert.equal(await kind("F.BLAST + F.FALL", `nil`), "blast");
  assert.equal(await kind("F.FALL + F.DROWN", `nil`), "fall");
  assert.equal(await kind("F.CLUB + F.FALL", `"weapon_ttt_m16"`), "fall");
  assert.equal(await kind("F.BULLET + F.DROWN", `nil`), "drown");
});

// ---------------------------------------------------------------------------------------------
// hitWeapon

lt("hitWeapon: the inflictor is a weapon", async (L) => {
  const hit = (mask, infl, isWeapon, active, isAttacker) =>
    L.run(`return logic.hitWeapon(${mask}, ${infl}, ${isWeapon}, ${active}, ${isAttacker}, F)`);
  assert.equal(await hit("F.BULLET", `"weapon_ttt_m16"`, "true", "nil", "false"), "weapon_ttt_m16");
  // A grenade weapon with blast damage counts.
  assert.equal(await hit("F.BLAST", `"weapon_ttt_frag"`, "true", "nil", "false"), "weapon_ttt_frag");
});

lt("hitWeapon: the inflictor is the attacker, then the active weapon counts for bullets, clubs and slashes", async (L) => {
  const hit = (mask, active) => L.run(`return logic.hitWeapon(${mask}, "player", false, ${active}, true, F)`);
  assert.equal(await hit("F.BULLET", `"weapon_ttt_m16"`), "weapon_ttt_m16");
  assert.equal(await hit("F.CLUB", `"weapon_zm_improvised"`), "weapon_zm_improvised");
  assert.equal(await hit("F.SLASH", `"weapon_ttt_knife"`), "weapon_ttt_knife");
  assert.equal(await hit("0", `"weapon_ttt_m16"`), null);
});

lt("hitWeapon: fall, blast, burn, crush and drown with the attacker as inflictor never count", async (L) => {
  for (const flag of ["F.FALL", "F.BLAST", "F.BURN", "F.CRUSH", "F.DROWN"]) {
    const r = await L.run(`return logic.hitWeapon(${flag}, "player", false, "weapon_zm_improvised", true, F)`);
    assert.equal(r, null, flag);
  }
  // Bullet damage that is also blast damage is an explosion, so it needs a weapon as inflictor.
  assert.equal(await L.run(`return logic.hitWeapon(F.BULLET + F.BLAST, "player", false, "weapon_ttt_m16", true, F)`), null);
});

lt("hitWeapon: fall damage with the crowbar as inflictor does not count (Delta D7)", async (L) => {
  assert.equal(await L.run(`return logic.hitWeapon(F.FALL, "weapon_zm_improvised", true, nil, false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.FALL + F.CLUB, "weapon_zm_improvised", true, nil, false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.BURN, "weapon_ttt_flamer", true, nil, false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.CRUSH, "weapon_x", true, nil, false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.DROWN, "weapon_x", true, nil, false, F)`), null);
});

lt("hitWeapon: classes that do not match the pattern and non-weapon inflictors never count", async (L) => {
  assert.equal(await L.run(`return logic.hitWeapon(F.BULLET, "weapon-x", true, nil, false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.BULLET, "player", false, "weapon-x", true, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.BULLET, "prop_physics", false, "weapon_ttt_m16", false, F)`), null);
  assert.equal(await L.run(`return logic.hitWeapon(F.BULLET, nil, false, nil, true, F)`), null);
});

// ---------------------------------------------------------------------------------------------
// acceptStep

lt("acceptStep: a normal step in meters", async (L) => {
  const step = (a, b) => L.run(`return logic.acceptStep(${a}, ${b})`);
  const ground = (x, y, z) => `{ x = ${x}, y = ${y}, z = ${z}, ground = true }`;
  near(await step(ground(0, 0, 0), ground(100, 0, 0)), 1.905);
  near(await step(ground(0, 0, 0), ground(300, 400, 0)), 9.525);
  near(await step(ground(10, 10, 5), ground(10, 10, 5)), 0);
});

lt("acceptStep: not on the ground, too long, too steep", async (L) => {
  const step = (a, b) => L.run(`return logic.acceptStep(${a}, ${b})`);
  const at = (x, z, ground) => `{ x = ${x}, y = 0, z = ${z}, ground = ${ground} }`;
  assert.equal(await step(at(0, 0, "false"), at(100, 0, "true")), null);
  assert.equal(await step(at(0, 0, "true"), at(100, 0, "false")), null);
  near(await step(at(0, 0, "true"), at(600, 0, "true")), 11.43);
  assert.equal(await step(at(0, 0, "true"), at(601, 0, "true")), null);
  near(await step(at(0, 0, "true"), at(10, 64, "true")), 0.1905);
  assert.equal(await step(at(0, 0, "true"), at(10, 65, "true")), null);
  assert.equal(await step(at(0, 0, "true"), at(10, -65, "true")), null);
  assert.equal(await step(`nil`, at(10, 0, "true")), null);
  assert.equal(await step(at(0, 0, "true"), `nil`), null);
});

lt("acceptStep: stairs and ramps count, a steep jump with no way walked does not (C3)", async (L) => {
  const step = (dx, dz) =>
    L.run(`return logic.acceptStep({ x = 0, y = 0, z = 0, ground = true }, { x = ${dx}, y = 0, z = ${dz}, ground = true })`);
  near(await step(200, 150), 200 * 0.01905); // stairs: 150 up over 200 walked
  near(await step(150, 150), 150 * 0.01905); // 1:1
  assert.equal(await step(100, 150), null); // steeper than 1:1 and over 64
  assert.equal(await step(0, 500), null); // vertical teleport
  assert.equal(await step(200, -150) !== null, true); // downstairs
  assert.equal(await step(200, 600), null); // a ramp that would be taller than the walked way
});

// ---------------------------------------------------------------------------------------------
// Caps and selection

lt("counters stop at 1 000, distance at 100 000, hits at 10 000", async (L) => {
  const r = await L.run(`${P}
    for _ = 1, 1005 do logic.addCount(state, pid(1), "teamkills", 1) end
    logic.addCount(state, pid(1), "deathsFall", 5000)
    logic.addDistance(state, pid(1), 99999.5)
    logic.addDistance(state, pid(1), 10)
    logic.addHit(state, pid(1), "weapon_ttt_m16", 10005)
    local e = state.stats[pid(1)]
    return { e.teamkills, e.deathsFall, e.distance, e.hits.weapon_ttt_m16 }
  `);
  assert.deepEqual(r, [1000, 1000, 100000, 10000]);
});

lt("bots, bad ids, bad classes and unknown counters never enter the state", async (L) => {
  const r = await L.run(`${P}
    logic.addCount(state, "0", "teamkills", 1)
    logic.addCount(state, nil, "teamkills", 1)
    logic.addCount(state, pid(1), "somethingElse", 1)
    logic.addCount(state, pid(2), "teamkills", -3)
    logic.addDistance(state, "0", 5)
    logic.addDistance(state, pid(3), -5)
    logic.addHit(state, pid(4), "weapon-x", 1)
    logic.addHit(state, pid(5), "weapon_ok", 0)
    local n = 0
    for _ in pairs(state.stats) do n = n + 1 end
    return n
  `);
  assert.equal(r, 0);
});

lt("topWeapons keeps the 8 classes with the most hits, ties by class name", async (L) => {
  const r = await L.run(`
    local hits = {}
    for i = 1, 12 do hits["w" .. string.format("%02d", i)] = i end
    hits["w_tie_b"] = 9
    hits["w_tie_a"] = 9
    hits["bad-class"] = 500
    hits["w_zero"] = 0
    return logic.topWeapons(hits, 8)
  `);
  assert.deepEqual(
    r.map((e) => `${e.class}:${e.hits}`),
    ["w12:12", "w11:11", "w10:10", "w09:9", "w_tie_a:9", "w_tie_b:9", "w08:8", "w07:7"]
  );
});

lt("capMapMinutes: the 16 largest maps, minutes capped at 10 000", async (L) => {
  const r = await L.run(`
    local maps = {}
    for i = 1, 20 do maps["ttt_m" .. string.format("%02d", i)] = { minutes = i } end
    maps["ttt_big"] = { minutes = 99999 }
    maps["bad name"] = { minutes = 50 }
    return logic.capMapMinutes(maps, 16)
  `);
  assert.equal(r.length, 16);
  assert.deepEqual(r[0], { map: "ttt_big", minutes: 10000 });
  assert.deepEqual(r[1], { map: "ttt_m20", minutes: 20 });
  assert.equal(r[15].map, "ttt_m06");
});

lt("minutes per map stop at 10 000", async (L) => {
  const r = await L.run(`${P}
    for _ = 1, 200 do logic.bookNewMinutes(state, pid(1), 60, "ttt_a") end
    return { state.maps.ttt_a.minutes, state.pending[pid(1)] }
  `);
  assert.deepEqual(r, [10000, 60]);
});

// ---------------------------------------------------------------------------------------------
// Names and patterns

lt("validName: valid names are returned trimmed", async (L) => {
  const name = (s, max) => L.run(`return logic.validName(${s}, ${max})`);
  assert.equal(await name(`"Talsperre"`, 64), "Talsperre");
  assert.equal(await name(`"  Talsperre  "`, 64), "Talsperre");
  assert.equal(await name(`"Br\\xC3\\xBCcke"`, 64).then(utf8), "Brücke");
  assert.equal(await name(`"\\xC2\\xA0Mitte\\xE3\\x80\\x80"`, 64), "Mitte");
});

lt("validName: empty, blank, too long, wrong type", async (L) => {
  const name = (s, max) => L.run(`return logic.validName(${s}, ${max})`);
  assert.equal(await name(`""`, 64), null);
  assert.equal(await name(`"   "`, 64), null);
  assert.equal(await name(`string.rep("a", 64)`, 64).then((s) => s.length), 64);
  assert.equal(await name(`string.rep("a", 65)`, 64), null);
  assert.equal(await name(`string.rep("a", 48)`, 48).then((s) => s.length), 48);
  assert.equal(await name(`string.rep("a", 49)`, 48), null);
  assert.equal(await name(`nil`, 64), null);
  assert.equal(await name(`42`, 64), null);
  assert.equal(await name(`{}`, 64), null);
});

lt("validName: length counts code points, not bytes", async (L) => {
  const name = (s, max) => L.run(`return logic.validName(${s}, ${max})`);
  assert.notEqual(await name(`string.rep("\\xC3\\xA4", 64)`, 64), null);
  assert.equal(await name(`string.rep("\\xC3\\xA4", 65)`, 64), null);
  assert.notEqual(await name(`string.rep("\\xF0\\x9F\\x98\\x80", 48)`, 48), null);
  assert.equal(await name(`string.rep("\\xF0\\x9F\\x98\\x80", 49)`, 48), null);
});

lt("validName: control characters, DEL, C1 and bidi controls are rejected", async (L) => {
  const name = (s) => L.run(`return logic.validName(${s}, 64)`);
  for (const bad of [
    `"a\\0b"`,
    `"a\\1b"`,
    `"a\\31b"`,
    `"a\\tb"`,
    `"a\\nb"`,
    `"a\\127b"`,
    `"a\\xC2\\x80b"`, // U+0080
    `"a\\xC2\\x85b"`, // U+0085
    `"a\\xC2\\x9Fb"`, // U+009F
    `"a\\xE2\\x80\\xAAb"`, // U+202A
    `"a\\xE2\\x80\\xAEb"`, // U+202E
    `"a\\xE2\\x81\\xA6b"`, // U+2066
    `"a\\xE2\\x81\\xA9b"`, // U+2069
  ]) {
    assert.equal(await name(bad), null, bad);
  }
  // Neighbours of the forbidden ranges are fine.
  for (const good of [`"a\\xC2\\xA0b"`, `"a\\xE2\\x80\\xA9b"`, `"a\\xE2\\x80\\xAFb"`, `"a\\xE2\\x81\\xA5b"`, `"a\\xE2\\x81\\xAAb"`]) {
    assert.notEqual(await name(good), null, good);
  }
});

lt("validName: cut-off UTF-8 at the end is repaired, anything else is dropped", async (L) => {
  const name = (s) => L.run(`return logic.validName(${s}, 64)`);
  assert.equal(await name(`"Caf\\xC3"`), "Caf");
  assert.equal(await name(`"Ab\\xE2\\x82"`), "Ab");
  assert.equal(await name(`"x\\xF0\\x9F\\x98"`), "x");
  assert.equal(await name(`"ab\\xFFcd"`), null);
  assert.equal(await name(`"ab\\xFF\\xFF\\xFF\\xFF"`), null);
  assert.equal(await name(`"a\\xED\\xA0\\x80b"`), null); // a lone surrogate in the middle
  assert.equal(await name(`"\\xC3"`), null); // nothing left
});

lt("repairUtf8 keeps valid strings, shortens at most 3 bytes", async (L) => {
  assert.equal(await L.run(`return logic.repairUtf8("plain")`), "plain");
  assert.equal(await L.run(`return logic.repairUtf8("a\\xC3\\xA4")`).then(utf8), "aä");
  assert.equal(await L.run(`return logic.repairUtf8("ab\\xE2\\x82")`), "ab");
  assert.equal(await L.run(`return logic.repairUtf8("ab\\xFF\\xFF\\xFF\\xFF")`), null);
  assert.equal(await L.run(`return logic.repairUtf8(5)`), null);
  assert.equal(await L.run(`return logic.repairUtf8("")`), "");
});

lt("patterns: class, map and SteamID64", async (L) => {
  const check = (fn, s) => L.run(`return logic.${fn}(${s})`);
  assert.equal(await check("validClass", `"weapon_ttt_m16"`), true);
  assert.equal(await check("validClass", `"weapon-x"`), false);
  assert.equal(await check("validClass", `"a.b"`), false);
  assert.equal(await check("validClass", `""`), false);
  assert.equal(await check("validClass", `string.rep("a", 64)`), true);
  assert.equal(await check("validClass", `string.rep("a", 65)`), false);
  assert.equal(await check("validClass", `nil`), false);
  assert.equal(await check("validMap", `"ttt_talsperre"`), true);
  assert.equal(await check("validMap", `"TTT_X.v2-b"`), true);
  assert.equal(await check("validMap", `"a b"`), false);
  assert.equal(await check("validMap", `"ttt/x"`), false);
  assert.equal(await check("validMap", `""`), false);
  assert.equal(await check("validMap", `string.rep("a", 64)`), true);
  assert.equal(await check("validMap", `string.rep("a", 65)`), false);
  assert.equal(await check("validSteamId", `"76561198000000001"`), true);
  assert.equal(await check("validSteamId", `"0"`), false);
  assert.equal(await check("validSteamId", `"7656118800000000"`), false);
  assert.equal(await check("validSteamId", `"76561198000000001x"`), false);
  assert.equal(await check("validSteamId", `"76561198000000001\\n"`), false);
  assert.equal(await check("validSteamId", `nil`), false);
});

lt("playerId: humans by SteamID64, bots only with countBots as a made-up valid ID", async (L) => {
  const id = (s, bot, index, count) => L.run(`return logic.playerId(${s}, ${bot}, ${index}, ${count})`);
  assert.equal(await id(`"76561198000000001"`, "false", 3, "false"), "76561198000000001");
  assert.equal(await id(`"76561198000000001"`, "false", 3, "true"), "76561198000000001");
  assert.equal(await id(`"0"`, "false", 3, "true"), null);
  assert.equal(await id(`"90071996842377216"`, "true", 3, "false"), null);
  assert.equal(await id(`nil`, "true", 3, "nil"), null);
  assert.equal(await id(`"90071996842377216"`, "true", 3, "true"), "76561190000000003");
  assert.equal(await id(`"90071996842377216"`, "true", 0, "true"), null);
  assert.equal(await L.run(`return logic.validSteamId(logic.playerId("0", true, 31, true))`), true);
});

lt("bot IDs lie below the first real account (C1) and need no %010d (C2)", async (L) => {
  const r = await L.run(`
    return {
      top = logic.playerId("0", true, 99999, true), over = logic.playerId("0", true, 100000, true),
      flags = {
        logic.isBotId("76561197960265727"), logic.isBotId("76561197960265728"), logic.isBotId("76561198000000001"),
        logic.isBotId("76561190000000000"), logic.isBotId("nonsense"), logic.isBotId(nil),
      },
    }
  `);
  assert.deepEqual(r.flags, [true, false, false, true, false, false]);
  assert.equal(r.top, "76561190000099999");
  assert.equal(r.over, undefined);
  // The made-up ID is built by concatenation, so a 32-bit "long" never matters.
  const source = (await import("node:fs")).readFileSync(new URL("../lua/loadingscreen_report/logic.lua", import.meta.url), "utf8");
  assert.ok(!source.includes("%010d"));
});

lt("bot IDs never enter the state or a report unless the state allows bots (C1)", async (L) => {
  const r = await L.run(`${P}
    local bot, human = "76561190000000007", pid(1)
    logic.bookNewMinutes(state, bot, 5, "ttt_a")
    logic.putBackMinutes(state, bot, 5)
    logic.addCount(state, bot, "teamkills", 1)
    logic.addDistance(state, bot, 5)
    logic.addHit(state, bot, "w", 1)
    logic.importExtras(state, { stats = { { id = bot, teamkills = 3 } }, maps = {} })
    state.stats[bot] = { teamkills = 1, firstDeaths = 0, deathsFall = 0, deathsDrown = 0, deathsBlast = 0, deathsCrowbar = 0, distance = 0, hits = {}, tries = 0 }
    logic.addCount(state, human, "teamkills", 1)
    local parts = logic.buildExtras(state, {}, nil)
    local ids = {}
    for _, item in ipairs(parts[1].payload.stats) do ids[#ids + 1] = item.id end
    return {
      pending = state.pending[bot], maps = next(state.maps), sent = ids,
      online = logic.buildOnline({ bot, human }), accepted = logic.acceptId(state, bot), humanOk = logic.acceptId(state, human),
    }
  `);
  assert.equal(r.pending, undefined);
  assert.equal(r.maps, undefined);
  assert.deepEqual(r.sent, ["76561198000000001"]);
  assert.deepEqual(r.online, ["76561198000000001"]);
  assert.equal(r.accepted, false);
  assert.equal(r.humanOk, true);
});

lt("with allowBots the bot is counted, but never in the minutes per map (C1)", async (L) => {
  const r = await L.run(`${P}
    local bot = "76561190000000007"
    state.allowBots = true
    logic.bookNewMinutes(state, bot, 5, "ttt_a")
    logic.addCount(state, bot, "teamkills", 1)
    return { state.pending[bot], next(state.maps) == nil, state.stats[bot].teamkills, logic.buildOnline({ bot }, true) }
  `);
  assert.deepEqual(r, [5, true, 1, ["76561190000000007"]]);
});

// ---------------------------------------------------------------------------------------------
// chunk, online, maps

lt("chunk splits a list", async (L) => {
  const r = await L.run(`
    local list = {}
    for i = 1, 40 do list[i] = i end
    local parts = logic.chunk(list, 16)
    return { #parts, #parts[1], #parts[2], #parts[3], #logic.chunk({}, 16) }
  `);
  assert.deepEqual(r, [3, 16, 16, 8, 0]);
});

lt("buildOnline: valid, unique, sorted, at most 64", async (L) => {
  const r = await L.run(`${P}
    local ids = { pid(3), pid(1), pid(1), "0", "bad", pid(2) }
    local few = logic.buildOnline(ids)
    local many = {}
    for i = 1, 70 do many[i] = pid(100 - i) end
    local cut = logic.buildOnline(many)
    return { few, #cut, cut[1], cut[64], #logic.buildOnline({}) }
  `);
  assert.deepEqual(r[0], ["76561198000000001", "76561198000000002", "76561198000000003"]);
  assert.equal(r[1], 64);
  assert.equal(r[2], "76561198000000030");
  assert.equal(r[3], "76561198000000093");
  assert.equal(r[4], 0);
});

lt("normalizeMaps: lower case, duplicates merged, first after sorting wins (Delta D6)", async (L) => {
  const r = await L.run(`
    return logic.normalizeMaps({
      TTT_X = { displayName = "Upper" },
      ttt_x = { displayName = "Lower" },
      ttt_b = { displayName = "Bravo", excluded = true },
      ttt_empty = { displayName = "" },
      ttt_blank = { displayName = "   " },
      ["bad name"] = { displayName = "Nope" },
      ttt_none = {},
      ttt_text = "text",
    })
  `);
  assert.deepEqual(r, [
    { name: "ttt_b", displayName: "Bravo" },
    { name: "ttt_x", displayName: "Upper" },
  ]);
});

lt("normalizeMaps: names over 64 characters, control characters and cut UTF-8", async (L) => {
  const r = await L.run(`
    return logic.normalizeMaps({
      ttt_ok64 = { displayName = string.rep("a", 64) },
      ttt_long65 = { displayName = string.rep("a", 65) },
      ttt_ctrl = { displayName = "a\\1b" },
      ttt_cut = { displayName = "Tal\\xC3" },
    })
  `);
  assert.deepEqual(
    r.map((e) => e.name),
    ["ttt_cut", "ttt_ok64"]
  );
  assert.equal(r[0].displayName, "Tal");
});

lt("normalizeMaps: at most 256 entries sorted by name, nothing to send without a readable file or without names", async (L) => {
  const r = await L.run(`
    local parsed = {}
    for i = 1, 300 do parsed["ttt_m" .. string.format("%03d", i)] = { displayName = "M" .. i } end
    local list = logic.normalizeMaps(parsed)
    return { #list, list[1].name, list[256].name, logic.normalizeMaps(nil) == nil, logic.normalizeMaps("x") == nil, logic.normalizeMaps({}) == nil }
  `);
  assert.deepEqual(r, [256, "ttt_m001", "ttt_m256", true, true, true]);
});

lt("shrinkList cuts a list until its encoded size fits", async (L) => {
  const r = await L.run(`
    local list = {}
    for i = 1, 256 do list[i] = i end
    local encoded = function(l) return #l * 1000 end
    local cut = logic.shrinkList(list, encoded, 131072)
    local whole = logic.shrinkList({ 1, 2, 3 }, encoded, 131072)
    local none = logic.shrinkList(list, function() return 999999 end, 131072)
    return { #cut, cut[1], cut[#cut], #whole, #none }
  `);
  assert.deepEqual(r, [131, 1, 131, 3, 0]);
});

// ---------------------------------------------------------------------------------------------
// classifyResponse (Delta D2)

lt("classifyResponse: ok, drop and retry", async (L) => {
  const r = await L.run(`
    local out = {}
    for _, code in ipairs({ 200, 204, 299, 400, 413, 199, 300, 301, 401, 403, 404, 405, 422, 429, 500, 503, 0, -1 }) do
      out[#out + 1] = code .. ":" .. logic.classifyResponse(code)
    end
    out[#out + 1] = "nil:" .. logic.classifyResponse(nil)
    out[#out + 1] = "str:" .. logic.classifyResponse("200")
    return out
  `);
  assert.deepEqual(r, [
    "200:ok", "204:ok", "299:ok", "400:drop", "413:drop", "199:retry", "300:retry", "301:retry",
    "401:retry", "403:retry", "404:retry", "405:retry", "422:retry", "429:retry", "500:retry",
    "503:retry", "0:retry", "-1:retry", "nil:retry", "str:retry",
  ]);
});

// ---------------------------------------------------------------------------------------------
// Minutes per map (Delta D4)

lt("bookNewMinutes books the player and the map, lower case", async (L) => {
  const r = await L.run(`${P}
    logic.bookNewMinutes(state, pid(1), 2, "TTT_Map")
    logic.bookNewMinutes(state, pid(2), 3, "ttt_map")
    return { state.pending[pid(1)], state.pending[pid(2)], state.maps.ttt_map.minutes, state.maps.TTT_Map == nil }
  `);
  assert.deepEqual(r, [2, 3, 5, true]);
});

lt("putBackMinutes does not touch the minutes per map, ten times equals once", async (L) => {
  const r = await L.run(`${P}
    logic.bookNewMinutes(state, pid(1), 5, "ttt_map")
    local once = state.maps.ttt_map.minutes
    for _ = 1, 10 do logic.putBackMinutes(state, pid(1), 5) end
    return { once, state.maps.ttt_map.minutes, state.pending[pid(1)] }
  `);
  assert.deepEqual(r, [5, 5, 55]);
});

lt("bookNewMinutes: a bad map name still books the player, nothing for zero minutes or bad ids", async (L) => {
  const r = await L.run(`${P}
    logic.bookNewMinutes(state, pid(1), 4, "bad name")
    logic.bookNewMinutes(state, pid(1), 0, "ttt_a")
    logic.bookNewMinutes(state, "0", 4, "ttt_a")
    logic.bookNewMinutes(state, pid(2), 4, nil)
    logic.putBackMinutes(state, "0", 4)
    local maps = 0
    for _ in pairs(state.maps) do maps = maps + 1 end
    return { a = state.pending[pid(1)], b = state.pending[pid(2)], c = state.pending["0"], maps = maps }
  `);
  assert.deepEqual(r, { a: 4, b: 4, maps: 0 });
});

lt("pending minutes of a player stop at 60", async (L) => {
  const r = await L.run(`${P}
    logic.bookNewMinutes(state, pid(1), 45, "ttt_a")
    logic.bookNewMinutes(state, pid(1), 45, "ttt_a")
    logic.putBackMinutes(state, pid(1), 10)
    return { state.pending[pid(1)], state.maps.ttt_a.minutes }
  `);
  assert.deepEqual(r, [60, 90]);
});

// ---------------------------------------------------------------------------------------------
// buildExtras

lt("buildExtras: nothing in the state gives no part", async (L) => {
  assert.equal(await L.run(`${P} return #logic.buildExtras(state, {}, nil)`), 0);
});

lt("buildExtras: the payload of one player", async (L) => {
  const r = await L.run(`${P}
    logic.addCount(state, pid(1), "firstDeaths", 1)
    logic.addCount(state, pid(1), "deathsBlast", 2)
    logic.addDistance(state, pid(1), 812.6)
    logic.addHit(state, pid(1), "weapon_ttt_m16", 14)
    local parts = logic.buildExtras(state, {}, function(c) return "M16" end)
    return { parts[1].payload, state.stats[pid(1)].distance, state.stats[pid(1)].hits }
  `);
  assert.deepEqual(r[0], {
    stats: [
      {
        id: "76561198000000001", firstDeaths: 1, deathsFall: 0, deathsDrown: 0, deathsBlast: 2,
        deathsCrowbar: 0, teamkills: 0, distanceM: 812, weaponHits: [{ class: "weapon_ttt_m16", hits: 14 }],
      },
    ],
    weapons: [{ class: "weapon_ttt_m16", name: "M16" }],
  });
  near(r[1], 0.6, 1e-6); // the rest below one meter stays
  assert.deepEqual(r[2], []);
});

lt("buildExtras: 40 players give three parts with 16, 16 and 8, each under 128 KB", async (L) => {
  const r = await L.run(`${P}
    for i = 1, 40 do logic.addCount(state, pid(i), "teamkills", 1) end
    local parts = logic.buildExtras(state, {}, nil)
    local out = {}
    for i, part in ipairs(parts) do out[i] = { #part.payload.stats, #json(part.payload) } end
    local left = 0
    for _ in pairs(state.stats) do left = left + 1 end
    return { out, left }
  `);
  assert.deepEqual(
    r[0].map((p) => p[0]),
    [16, 16, 8]
  );
  assert.ok(r[0].every((p) => p[1] < 131072));
  assert.equal(r[1], 0);
});

lt("buildExtras: 16 players with 8 different classes each give 128 names and stay under 128 KB", async (L) => {
  const r = await L.run(`${P}
    local names = {}
    for i = 1, 16 do
      for j = 1, 8 do
        local cls = string.rep("c", 53) .. string.format("%03d", i * 8 + j)
        logic.addHit(state, pid(i), cls, 10000)
        names[cls] = string.rep("\\xC3\\xA4", 48)
      end
    end
    local parts = logic.buildExtras(state, {}, function(cls) return names[cls] end)
    return { #parts, #parts[1].payload.weapons, #json(parts[1].payload) }
  `);
  assert.equal(r[0], 1);
  assert.equal(r[1], 128);
  assert.ok(r[2] < 131072);
});

lt("buildExtras: weapons only for the classes of the part's weaponHits", async (L) => {
  const r = await L.run(`${P}
    for i = 1, 16 do logic.addHit(state, pid(i), "weapon_a", 1) end
    logic.addHit(state, pid(17), "weapon_b", 1)
    local parts = logic.buildExtras(state, {}, function(cls) return "Name " .. cls end)
    return { parts[1].payload.weapons, parts[2].payload.weapons }
  `);
  assert.deepEqual(r[0], [{ class: "weapon_a", name: "Name weapon_a" }]);
  assert.deepEqual(r[1], [{ class: "weapon_b", name: "Name weapon_b" }]);
});

lt("buildExtras: only the 8 most hit classes go, the rest stays for the next report", async (L) => {
  const r = await L.run(`${P}
    for i = 1, 9 do logic.addHit(state, pid(1), "w" .. i, i * 10) end
    local parts = logic.buildExtras(state, {}, function(cls) return "N" .. cls end)
    local sent = {}
    for _, h in ipairs(parts[1].payload.stats[1].weaponHits) do sent[#sent + 1] = h.class end
    local names = {}
    for _, w in ipairs(parts[1].payload.weapons) do names[#names + 1] = w.class end
    return { sent, names, state.stats[pid(1)].hits }
  `);
  assert.equal(r[0].length, 8);
  assert.ok(!r[0].includes("w1"));
  assert.ok(!r[1].includes("w1"));
  assert.deepEqual(r[2], { w1: 10 });
});

lt("buildExtras: a name counts as reported only after 2xx (Delta D1)", async (L) => {
  const r = await L.run(`${P}
    local sentNames = {}
    local resolve = function(cls) return "M16" end
    logic.addHit(state, pid(1), "weapon_ttt_m16", 3)
    local first = logic.buildExtras(state, sentNames, resolve)
    -- the report failed: the values go back, the name is not marked
    logic.putBackExtras(state, first[1])
    local second = logic.buildExtras(state, sentNames, resolve)
    -- now it was accepted
    logic.markNamesSent(sentNames, second[1])
    logic.addHit(state, pid(1), "weapon_ttt_m16", 1)
    local third = logic.buildExtras(state, sentNames, resolve)
    -- a new class still gets its name
    logic.addHit(state, pid(1), "weapon_ttt_new", 1)
    local fourth = logic.buildExtras(state, sentNames, function(cls) return "New" end)
    return { a = first[1].payload.weapons, b = second[1].payload.weapons, c = third[1].payload.weapons, d = fourth[1].payload.weapons }
  `);
  assert.deepEqual(r.a, [{ class: "weapon_ttt_m16", name: "M16" }]);
  assert.deepEqual(r.b, [{ class: "weapon_ttt_m16", name: "M16" }]);
  assert.equal(r.c, undefined);
  assert.deepEqual(r.d, [{ class: "weapon_ttt_new", name: "New" }]);
});

lt("buildExtras: no name for a missing, invalid or class-equal name", async (L) => {
  const r = await L.run(`${P}
    logic.addHit(state, pid(1), "weapon_none", 1)
    logic.addHit(state, pid(1), "weapon_bad", 1)
    logic.addHit(state, pid(1), "weapon_same", 1)
    logic.addHit(state, pid(1), "weapon_long", 1)
    logic.addHit(state, pid(1), "weapon_ok", 1)
    local names = { weapon_bad = "a\\1b", weapon_same = "weapon_same", weapon_long = string.rep("a", 49), weapon_ok = " Fine " }
    local parts = logic.buildExtras(state, {}, function(cls) return names[cls] end)
    return parts[1].payload.weapons
  `);
  assert.deepEqual(r, [{ class: "weapon_ok", name: "Fine" }]);
});

lt("buildExtras: minutes per map go with the first part, the rest after 16 maps stays", async (L) => {
  const r = await L.run(`${P}
    for i = 1, 20 do logic.addCount(state, pid(i), "teamkills", 1) end
    for i = 1, 20 do logic.bookNewMinutes(state, pid(1), 1, "ttt_m" .. string.format("%02d", i)) end
    logic.bookNewMinutes(state, pid(1), 9, "ttt_m20")
    local parts = logic.buildExtras(state, {}, nil)
    local left = {}
    for map in pairs(state.maps) do left[#left + 1] = map end
    table.sort(left)
    return { #parts, #parts[1].payload.mapMinutes, parts[1].payload.mapMinutes[1], parts[2].payload.mapMinutes == nil, left }
  `);
  assert.equal(r[0], 2);
  assert.equal(r[1], 16);
  assert.deepEqual(r[2], { map: "ttt_m20", minutes: 10 });
  assert.equal(r[3], true);
  assert.equal(r[4].length, 4);
});

lt("buildExtras: minutes per map without any player counters still make a part", async (L) => {
  const r = await L.run(`${P}
    logic.bookNewMinutes(state, pid(1), 7, "ttt_a")
    local parts = logic.buildExtras(state, {}, nil)
    return { #parts, parts[1].payload }
  `);
  assert.equal(r[0], 1);
  assert.deepEqual(r[1], { mapMinutes: [{ map: "ttt_a", minutes: 7 }] });
});

lt("buildExtras: an entry with only zeros is not sent", async (L) => {
  const r = await L.run(`${P}
    logic.addDistance(state, pid(1), 0.4)
    logic.addCount(state, pid(2), "teamkills", 0)
    return #logic.buildExtras(state, {}, nil)
  `);
  assert.equal(r, 0);
});

// ---------------------------------------------------------------------------------------------
// putBackExtras (Delta D3)

lt("putBackExtras: the third failure of the same values drops them, new values with them", async (L) => {
  const r = await L.run(`${P}
    local sent = {
      stats = { [pid(1)] = { firstDeaths = 1, distance = 10, hits = { w = 2 }, tries = 0 } },
      maps = { ttt_a = { minutes = 5, tries = 0 } },
    }
    logic.putBackExtras(state, sent)
    local after1 = { state.stats[pid(1)].tries, state.maps.ttt_a.tries, state.stats[pid(1)].firstDeaths }
    logic.addCount(state, pid(1), "firstDeaths", 1) -- new values between the failures
    logic.putBackExtras(state, sent)
    local after2 = { state.stats[pid(1)].tries, state.maps.ttt_a.tries, state.stats[pid(1)].firstDeaths, state.stats[pid(1)].hits.w }
    local dropped = logic.putBackExtras(state, sent)
    return { after1, after2, state.stats[pid(1)] == nil, state.maps.ttt_a == nil, dropped }
  `);
  assert.deepEqual(r[0], [1, 1, 1]);
  assert.deepEqual(r[1], [2, 2, 3, 4]);
  assert.equal(r[2], true);
  assert.equal(r[3], true);
  assert.equal(r[4], 2);
});

lt("putBackExtras: tries are kept per SteamID64 and per map", async (L) => {
  const r = await L.run(`${P}
    -- part one failed twice (two players), then a part with another player failed once
    local part1 = { stats = { [pid(1)] = { teamkills = 1, distance = 0, hits = {}, tries = 0 }, [pid(2)] = { teamkills = 1, distance = 0, hits = {}, tries = 0 } }, maps = {} }
    logic.putBackExtras(state, part1)
    logic.putBackExtras(state, part1)
    logic.addCount(state, pid(3), "teamkills", 1) -- never failed: starts at 0
    local part2 = { stats = { [pid(3)] = state.stats[pid(3)] }, maps = {} }
    state.stats[pid(3)] = nil
    logic.putBackExtras(state, part2)
    return { state.stats[pid(1)].tries, state.stats[pid(2)].tries, state.stats[pid(3)].tries }
  `);
  assert.deepEqual(r, [2, 2, 1]);
});

lt("putBackExtras: values added again are capped like the originals", async (L) => {
  const r = await L.run(`${P}
    logic.addCount(state, pid(1), "teamkills", 900)
    logic.addHit(state, pid(1), "w", 9000)
    logic.putBackExtras(state, { stats = { [pid(1)] = { teamkills = 500, distance = 99999, hits = { w = 5000 }, tries = 0 } }, maps = { ttt_a = { minutes = 9000, tries = 0 } } })
    logic.putBackExtras(state, { stats = {}, maps = { ttt_a = { minutes = 9000, tries = 0 } } })
    return { state.stats[pid(1)].teamkills, state.stats[pid(1)].distance, state.stats[pid(1)].hits.w, state.maps.ttt_a.minutes }
  `);
  assert.deepEqual(r, [1000, 99999, 10000, 10000]);
});

lt("a part taken by buildExtras goes back in whole through putBackExtras", async (L) => {
  const r = await L.run(`${P}
    logic.addCount(state, pid(1), "deathsFall", 3)
    logic.addDistance(state, pid(1), 12.5)
    logic.addHit(state, pid(1), "w1", 4)
    logic.bookNewMinutes(state, pid(1), 6, "ttt_a")
    local parts = logic.buildExtras(state, {}, nil)
    local empty = next(state.stats) == nil or state.stats[pid(1)].distance < 1
    logic.putBackExtras(state, parts[1])
    local e = state.stats[pid(1)]
    return { empty, e.deathsFall, e.distance, e.hits.w1, e.tries, state.maps.ttt_a.minutes, state.maps.ttt_a.tries }
  `);
  assert.equal(r[0], true);
  assert.equal(r[1], 3);
  near(r[2], 12.5, 1e-6);
  assert.deepEqual([r[3], r[4], r[5], r[6]], [4, 1, 6, 1]);
});

// ---------------------------------------------------------------------------------------------
// pending_stats.json: export and import

lt("exportExtras and importExtras: values in flight are kept, tries survive", async (L) => {
  const r = await L.run(`${P}
    logic.addCount(state, pid(1), "teamkills", 2)
    logic.addHit(state, pid(1), "w1", 3)
    logic.bookNewMinutes(state, pid(1), 4, "ttt_a")
    local parts = logic.buildExtras(state, {}, nil)
    logic.putBackExtras(state, parts[1]) -- tries 1
    local again = logic.buildExtras(state, {}, nil) -- on the wire at shutdown
    logic.addCount(state, pid(2), "firstDeaths", 1) -- open
    local saved = logic.exportExtras(state, { again[1] })

    local fresh = logic.newState()
    logic.importExtras(fresh, saved)
    local e1, e2 = fresh.stats[pid(1)], fresh.stats[pid(2)]
    return { saved.stats[1].id, e1.teamkills, e1.hits.w1, e1.tries, e2.firstDeaths, e2.tries, fresh.maps.ttt_a.minutes, fresh.maps.ttt_a.tries }
  `);
  assert.deepEqual(r, ["76561198000000001", 2, 3, 1, 1, 0, 4, 1]);
});

lt("exportExtras: nothing to save gives empty lists", async (L) => {
  const r = await L.run(`${P} local saved = logic.exportExtras(state, {}) return { #saved.stats, #saved.maps }`);
  assert.deepEqual(r, [0, 0]);
});

lt("importExtras: bad entries are dropped, values capped, entries with 3 tries dropped", async (L) => {
  const r = await L.run(`${P}
    logic.importExtras(state, {
      stats = {
        { id = pid(1), teamkills = 5000, deathsFall = -4, distance = 1e9, tries = 1, hits = { { class = "w1", hits = 99999 }, { class = "bad-class", hits = 5 }, { class = "w2", hits = "x" } } },
        { id = "0", teamkills = 1 },
        { id = pid(2), teamkills = 1, tries = 3 },
        "garbage",
        { id = pid(3), teamkills = "many", firstDeaths = 2 },
      },
      maps = {
        { map = "TTT_A", minutes = 99999, tries = 2 },
        { map = "bad name", minutes = 5 },
        { map = "ttt_b", minutes = 5, tries = 3 },
        { map = "ttt_c", minutes = 0 },
      },
    })
    local e = state.stats[pid(1)]
    local keys, maps = 0, 0
    for _ in pairs(state.stats) do keys = keys + 1 end
    for _ in pairs(state.maps) do maps = maps + 1 end
    return { teamkills = e.teamkills, fall = e.deathsFall, distance = e.distance, tries = e.tries, w1 = e.hits.w1, bad = e.hits["bad-class"], w2 = e.hits.w2, keys = keys, first3 = state.stats[pid(3)].firstDeaths, kills3 = state.stats[pid(3)].teamkills, maps = maps, minutes = state.maps.ttt_a.minutes, mapTries = state.maps.ttt_a.tries }
  `);
  assert.deepEqual(r, { teamkills: 1000, fall: 0, distance: 100000, tries: 1, w1: 10000, keys: 2, first3: 2, kills3: 0, maps: 1, minutes: 10000, mapTries: 2 });
});

lt("importExtras: anything that is not a table is ignored", async (L) => {
  const r = await L.run(`${P}
    logic.importExtras(state, nil)
    logic.importExtras(state, "x")
    logic.importExtras(state, { stats = "x", maps = 5 })
    return next(state.stats) == nil and next(state.maps) == nil
  `);
  assert.equal(r, true);
});

// ---------------------------------------------------------------------------------------------
// Roles (Spec 005, plan "Server-Addon"): activeRoles, roleTeam, roleColor, parseLangNames,
// buildRoles, rolesFingerprint, rolesDecision

const entry = (name, selectable = true, base) =>
  `{ name = "${name}", selectable = ${selectable}${base ? `, base = "${base}"` : ""} }`;

lt("validRoleName: lower case letters, digits and underscore, 1 to 32 characters", async (L) => {
  const r = await L.run(`
    local ok = {}
    for i, s in ipairs({ "jester", "a", "pirate_captain", "r2d2", string.rep("a", 32) }) do ok[i] = logic.validRoleName(s) end
    local bad = {}
    for i, s in ipairs({ "", "Jester", "a-b", "a b", "a.b", string.rep("a", 33), "ä" }) do bad[i] = logic.validRoleName(s) end
    return { ok, bad, logic.validRoleName(nil), logic.validRoleName(5) }
  `);
  assert.deepEqual(r[0], [true, true, true, true, true]);
  assert.deepEqual(r[1], [false, false, false, false, false, false, false]);
  assert.deepEqual([r[2], r[3]], [false, false]);
});

lt("activeRoles: enabled stay, disabled and none and invalid names fall away", async (L) => {
  const r = await L.run(`
    return logic.activeRoles({
      ${entry("innocent")}, ${entry("traitor")}, ${entry("detective")},
      ${entry("jester")}, ${entry("vampire", false)}, ${entry("none")}, ${entry("Bad Name")}, ${entry("")},
    }, true)
  `);
  assert.deepEqual(r, ["innocent", "traitor", "detective", "jester"]);
});

lt("activeRoles: innocent and traitor stay even when selectable is false", async (L) => {
  const r = await L.run(`return logic.activeRoles({ ${entry("innocent", false)}, ${entry("traitor", false)}, ${entry("detective", false)} }, true)`);
  assert.deepEqual(r, ["innocent", "traitor"]);
});

lt("activeRoles: a sub role of traitor or innocent hangs only on itself", async (L) => {
  const r = await L.run(`
    return logic.activeRoles({
      ${entry("traitor", false)}, ${entry("hitman", true, "traitor")}, ${entry("bodyguard", true, "innocent")}, ${entry("ninja", false, "traitor")},
    }, true)
  `);
  assert.deepEqual(r, ["traitor", "hitman", "bodyguard"]);
});

lt("activeRoles: a sub role of a switched-off base role falls away, of an active own base role stays", async (L) => {
  const r = await L.run(`
    local off = logic.activeRoles({ ${entry("detective", false)}, ${entry("sheriff", true, "detective")} }, true)
    local on = logic.activeRoles({ ${entry("sheriff", true, "detective")}, ${entry("detective", true)} }, true)
    local own = logic.activeRoles({ ${entry("jackal")}, ${entry("sidekick", true, "jackal")} }, true)
    local ownOff = logic.activeRoles({ ${entry("jackal", false)}, ${entry("sidekick", true, "jackal")} }, true)
    return { off, on, own, ownOff }
  `);
  assert.deepEqual(r[0], []);
  assert.deepEqual(r[1].sort(), ["detective", "sheriff"]);
  assert.deepEqual(r[2].sort(), ["jackal", "sidekick"]);
  assert.deepEqual(r[3], []);
});

lt("activeRoles: new roles switched off leaves only innocent, traitor and detective", async (L) => {
  const ten = ["jester", "vampire", "jackal", "hitman", "sidekick", "bodyguard", "amnesiac", "clown", "marker", "pirate"];
  const r = await L.run(`
    local list = { ${entry("innocent")}, ${entry("traitor")}, ${entry("detective")} }
    for _, n in ipairs({ ${ten.map((n) => `"${n}"`).join(", ")} }) do list[#list + 1] = { name = n, selectable = true } end
    local noDetective = { ${entry("innocent")}, ${entry("traitor")}, ${entry("detective", false)}, ${entry("jester")} }
    return { logic.activeRoles(list, false), logic.activeRoles(noDetective, false), logic.activeRoles(list, true) }
  `);
  assert.deepEqual(r[0], ["innocent", "traitor", "detective"]);
  assert.deepEqual(r[1], ["innocent", "traitor"]);
  assert.equal(r[2].length, 13);
});

lt("activeRoles: duplicate names count once, anything but a list gives an empty list", async (L) => {
  const r = await L.run(`
    return { logic.activeRoles({ ${entry("jester")}, ${entry("jester")} }, true), logic.activeRoles(nil, true), (logic.activeRoles({ "x", 5, {} }, true)) }
  `);
  assert.deepEqual(r, [["jester"], [], []]);
});

lt("activeRoles: the second result counts the roles that would be on but have an invalid name", async (L) => {
  const r = await L.run(`
    local _, bad = logic.activeRoles({
      ${entry("jester")}, ${entry("Bad Role")}, ${entry("worse-role")}, ${entry("off role", false)}, ${entry("x".repeat(33))}, ${entry("innocent")},
    }, true)
    local _, off = logic.activeRoles({ ${entry("detective")}, ${entry("Bad Role")} }, false)
    local _, none = logic.activeRoles(nil, true)
    return { bad, off, none }
  `);
  assert.deepEqual(r, [3, 0, 0], "a role that is off anyway is not counted, nor one hidden by 'new roles off'");
});

lt("roleTeam: known teams stay, upper case is lowered, anything else is nil", async (L) => {
  const r = await L.run(`
    return {
      logic.roleTeam("innocents"), logic.roleTeam("traitors"), logic.roleTeam("nones"), logic.roleTeam("jesters"),
      logic.roleTeam("Traitors"), logic.roleTeam("serialkillers_2"),
      logic.roleTeam("team jester") == nil, logic.roleTeam("a-b") == nil, logic.roleTeam(string.rep("a", 33)) == nil,
      logic.roleTeam(string.rep("a", 32)) == string.rep("a", 32), logic.roleTeam(5) == nil, logic.roleTeam(nil) == nil, logic.roleTeam("") == nil,
    }
  `);
  assert.deepEqual(r, ["innocents", "traitors", "nones", "jesters", "traitors", "serialkillers_2", true, true, true, true, true, true, true]);
});

lt("roleColor: rounds, limits to 0 to 255, gray for anything incomplete", async (L) => {
  const r = await L.run(`
    return {
      logic.roleColor(80, 173, 59), logic.roleColor(79.5, 172.4, 58.6), logic.roleColor(-5, 300, 255.4),
      logic.roleColor(nil, 1, 2), logic.roleColor(1, "2", 3), logic.roleColor(1, 2), logic.roleColor(0 / 0, 1, 2),
    }
  `);
  assert.deepEqual(r, [[80, 173, 59], [80, 172, 59], [0, 255, 255], [91, 94, 99], [91, 94, 99], [91, 94, 99], [91, 94, 99]]);
});

const LANG_KNOWN = `{ jester = true, serialkiller = true, traitor = true, detective = true, hitman = true }`;
const langNames = (L, text) => L.run(`return logic.parseLangNames(${JSON.stringify(text)}, ${LANG_KNOWN})`);

lt("parseLangNames: the four forms with double and single quotes", async (L) => {
  const text = [
    `L[roles.JESTER.name] = "Narr"`,
    `L[SERIALKILLER.name] = 'Serienkiller'`,
    `L.traitor = "Verräter"`,
    `L["detective"] = 'Detektiv'`,
    `L['hitman'] = "Auftragskiller"`,
  ].join("\n");
  const r = await langNames(L, text);
  assert.deepEqual(
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k, utf8(v)])),
    { jester: "Narr", serialkiller: "Serienkiller", traitor: "Verräter", detective: "Detektiv", hitman: "Auftragskiller" }
  );
});

lt("parseLangNames: a name not in known, a concatenated key and other keys are skipped", async (L) => {
  const text = [
    `L[roles.PIRATE.name] = "Pirat"`,
    `L[UNKNOWN.name] = "Fremd"`,
    `L.pirate = "Pirat"`,
    `L["target_" .. JESTER.name] = "Narr als Ziel"`,
    `L["ttt2_desc_" .. JESTER.name] = [[Beschreibung]]`,
    `L.jester_desc = "Text"`,
    `L.lang_name = "Deutsch"`,
  ].join("\n");
  assert.deepEqual(await langNames(L, text), []);
});

lt("parseLangNames: values with a backslash, a long string or a concatenation are skipped", async (L) => {
  const text = [
    `L.jester = "Na\\rr"`,
    `L.hitman = [[Auftragskiller]]`,
    `L.traitor = "Ver" .. "räter"`,
    `L.detective = "Detektiv" .. suffix`,
    `L[SERIALKILLER.name] = "Serien\\"killer"`,
  ].join("\n");
  assert.deepEqual(await langNames(L, text), []);
});

lt("parseLangNames: a comment or a semicolon after the value counts", async (L) => {
  const text = [`L.jester = "Narr" -- Rolle`, `L.traitor = 'Verräter';`, `L.detective = "Detektiv" ; -- fertig`, `L.hitman = "Killer"   `].join("\n");
  const r = await langNames(L, text);
  assert.deepEqual(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, utf8(v)])), {
    jester: "Narr",
    traitor: "Verräter",
    detective: "Detektiv",
    hitman: "Killer",
  });
});

lt("parseLangNames: umlauts stay bytes, the first hit wins, comment lines and CRLF are handled", async (L) => {
  const text = [`-- L.jester = "Kommentar"`, `   L.jester = "Narr"\r`, `L.jester = "Zweiter"`, `L[SERIALKILLER.name] = "Serienmörder"\r`].join("\n");
  const raw = await L.run(`return logic.parseLangNames(${JSON.stringify(text)}, ${LANG_KNOWN})`);
  assert.equal(raw.jester, "Narr");
  assert.equal(utf8(raw.serialkiller), "Serienmörder");
  assert.equal(raw.serialkiller.length, "Serienmörder".length + 1, "ö is two bytes, no decoding");
});

const fromBytes = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, utf8(v)]));

lt("parseLangNames: block comments and long strings hide what stands inside them (B5)", async (L) => {
  const text = [
    `--[[`,
    `L.jester = "Kommentar"`,
    `]]`,
    `L.traitor = "Verräter"`,
    `--[==[ L.detective = "Kommentar" ]==]`,
    `local text = [[`,
    `L.hitman = "Falsch"`,
    `]]`,
    `local more = [=[ L.serialkiller = "Falsch" ]=]`,
    `L.hitman = "Killer"`,
    `L.detective = "Detektiv" --[[ am Ende ]]`,
    `--[[ offen`,
    `L.serialkiller = "Nie"`,
  ].join("\n");
  assert.deepEqual(fromBytes(await langNames(L, text)), { traitor: "Verräter", hitman: "Killer", detective: "Detektiv" });
});

lt("parseLangNames: a quote or a comment sign inside a value does not start anything (B5)", async (L) => {
  const text = [`L.jester = "A -- B [[ C"`, `L.traitor = 'It"s'`, `L.detective = "Detektiv"`].join("\n");
  assert.deepEqual(fromBytes(await langNames(L, text)), { jester: "A -- B [[ C", traitor: 'It"s', detective: "Detektiv" });
});

lt("parseLangNames: spaces inside the brackets are allowed in every form (B5)", async (L) => {
  const text = [
    `L[ roles.JESTER.name ] = "Narr"`,
    `L[ SERIALKILLER.name  ] = 'Serienkiller'`,
    `L[ "detective" ] = "Detektiv"`,
    `L[  'hitman'  ] = "Killer"`,
  ].join("\n");
  assert.deepEqual(fromBytes(await langNames(L, text)), { jester: "Narr", serialkiller: "Serienkiller", detective: "Detektiv", hitman: "Killer" });
});

lt("parseLangNames: several assignments in one line, separated by a semicolon (B5)", async (L) => {
  const text = [
    `L.jester = "Narr"; L.traitor = "Verräter"; L[SERIALKILLER.name] = 'Serienkiller' -- Rollen`,
    `L.detective = "Detektiv";L.hitman = "Killer";`,
    `L.unknown = "x"; L.jester = "Zweiter"`,
  ].join("\n");
  assert.deepEqual(fromBytes(await langNames(L, text)), { jester: "Narr", traitor: "Verräter", serialkiller: "Serienkiller", detective: "Detektiv", hitman: "Killer" });
});

lt("parseLangNames: a second statement that is no name or a value with a concatenation stops the line (B5)", async (L) => {
  const text = [`L.jester = "Narr"; local x = 1; L.traitor = "Nie"`, `L.detective = "Det" .. "ektiv"; L.hitman = "Nie"`].join("\n");
  assert.deepEqual(fromBytes(await langNames(L, text)), { jester: "Narr" });
});

lt("parseLangNames: empty text and anything but a string give an empty table", async (L) => {
  assert.deepEqual(await langNames(L, ""), []);
  assert.deepEqual(await L.run(`return logic.parseLangNames(nil, ${LANG_KNOWN})`), []);
  assert.deepEqual(await L.run(`return logic.parseLangNames("L.jester = 'x'", nil)`), []);
});

const roleEntry = (name, extra = "") => `{ name = "${name}", team = "${name}s", color = { 10, 20, 30 }${extra} }`;

lt("buildRoles: fills mode and list, sorted with the base roles first", async (L) => {
  const r = await L.run(`
    local p = logic.buildRoles("TTT2", {
      { name = "vampire", team = "vampires", color = { 1, 2, 3 }, de = "Vampir", en = "Vampire" },
      { name = "traitor", team = "traitors", color = { 209, 43, 39 } },
      { name = "jester", team = "jesters", color = { 245, 48, 155 }, en = "Jester" },
      { name = "innocent", team = "innocents", color = { 80, 173, 59 }, de = "Unschuldiger", en = "Innocent" },
      { name = "detective", team = "innocents", color = { 31, 77, 191 } },
    })
    return p
  `);
  assert.equal(r.mode, "TTT2");
  assert.deepEqual(r.list.map((e) => e.name), ["innocent", "detective", "traitor", "jester", "vampire"]);
  assert.deepEqual(r.list[0], { name: "innocent", team: "innocents", de: "Unschuldiger", en: "Innocent", color: [80, 173, 59] });
  assert.deepEqual(r.list[3], { name: "jester", team: "jesters", en: "Jester", color: [245, 48, 155] });
});

lt("buildRoles: 65 roles become 64 with the base roles first, the dropped ones are counted", async (L) => {
  const r = await L.run(`
    local entries = {}
    for i = 1, 62 do entries[#entries + 1] = { name = string.format("a%02d", i), color = { 1, 2, 3 } } end
    entries[#entries + 1] = { name = "traitor", color = { 1, 2, 3 } }
    entries[#entries + 1] = { name = "innocent", color = { 1, 2, 3 } }
    entries[#entries + 1] = { name = "zzz", color = { 1, 2, 3 } }
    local p, dropped = logic.buildRoles("TTT2", entries)
    local names = {}
    for i, e in ipairs(p.list) do names[i] = e.name end
    return { #p.list, names[1], names[2], names[3], names[64], dropped }
  `);
  assert.deepEqual(r, [64, "innocent", "traitor", "a01", "a62", 1]);
});

lt("buildRoles: invalid names, duplicates, bad labels, bad teams and bad colors are cleaned", async (L) => {
  const r = await L.run(`
    local long = string.rep("x", 33)
    local bidi = "A" .. string.char(0xE2, 0x80, 0xAE) .. "B"
    local p, dropped = logic.buildRoles("TTT2", {
      { name = string.rep("a", 33), color = { 1, 2, 3 } },
      { name = "Bad Name", color = { 1, 2, 3 } },
      { name = "jester", team = "team jester", de = bidi, en = long, color = { 1, 2, 3 } },
      { name = "jester", team = "jesters", color = { 9, 9, 9 } },
      { name = "vampire", team = 5, de = 7, en = "  Vampire  ", color = { 300, -4, 7.6 } },
      { name = "ghost", color = "red" },
    })
    return { p, dropped }
  `);
  const [p, dropped] = r;
  assert.deepEqual(p.list, [
    { name: "ghost", color: [91, 94, 99] },
    { name: "jester", color: [1, 2, 3] },
    { name: "vampire", en: "Vampire", color: [255, 0, 8] },
  ]);
  assert.equal(dropped, 3, "two invalid names and one duplicate");
});

lt("buildRoles: an invalid mode gives nil", async (L) => {
  const r = await L.run(`
    local e = { { name = "innocent", color = { 1, 2, 3 } } }
    return { logic.buildRoles(nil, e) == nil, logic.buildRoles("", e) == nil, logic.buildRoles(string.rep("m", 17), e) == nil, logic.buildRoles(5, e) == nil, logic.buildRoles(string.rep("m", 16), e) ~= nil }
  `);
  assert.deepEqual(r, [true, true, true, true, true]);
});

lt("buildRoles: every color is three whole numbers, a Color-like table works too", async (L) => {
  const r = await L.run(`
    local p = logic.buildRoles("TTT2", {
      { name = "a", color = { 1.4, 2.5, 3.6 } },
      { name = "b", color = { r = 10, g = 20, b = 30, a = 255 } },
      { name = "c", color = { 1, 2 } },
      { name = "d" },
    })
    return p.list
  `);
  assert.deepEqual(r.map((e) => e.color), [[1, 3, 4], [10, 20, 30], [91, 94, 99], [91, 94, 99]]);
  for (const e of r) for (const v of e.color) assert.ok(Number.isInteger(v) && v >= 0 && v <= 255);
});

lt("buildRoles: 64 roles with the longest values stay far below 128 KB", async (L) => {
  const bytes = await L.run(`
    local emoji32 = string.rep(string.char(0xF0, 0x9F, 0x98, 0x80), 32)
    local entries = {}
    for i = 1, 64 do
      entries[i] = { name = string.format("%02d", i) .. string.rep("n", 30), team = string.format("%02d", i) .. string.rep("t", 30), de = emoji32, en = emoji32, color = { 255, 255, 255 } }
    end
    local p = logic.buildRoles("TTT2", entries)
    local total = #p.mode + 40
    for _, e in ipairs(p.list) do
      -- every key, quote, comma and bracket counted generously, every byte of a label as a 6 byte escape
      total = total + #e.name + #e.team + 6 * #e.de + 6 * #e.en + 120
    end
    return { #p.list, total }
  `);
  assert.equal(bytes[0], 64);
  assert.ok(bytes[1] < 131072, `${bytes[1]} bytes`);
});

const fp = (L, mode, entries) => L.run(`return logic.rolesFingerprint(logic.buildRoles(${mode}, ${entries}))`);

lt("rolesFingerprint: equal for the same roles in another order, different for color, name, mode or only the team", async (L) => {
  const a = `{ { name = "jester", team = "jesters", de = "Narr", en = "Jester", color = { 245, 48, 155 } }, { name = "traitor", team = "traitors", color = { 209, 43, 39 } } }`;
  const reordered = `{ { name = "traitor", team = "traitors", color = { 209, 43, 39 } }, { name = "jester", team = "jesters", de = "Narr", en = "Jester", color = { 245, 48, 155 } } }`;
  const color = a.replace("245, 48, 155", "245, 48, 156");
  const name = a.replace('"jester"', '"jesterx"');
  const team = a.replace('"jesters"', '"fools"');
  const label = a.replace('"Narr"', '"Narr2"');
  const base = await fp(L, '"TTT2"', a);
  assert.equal(typeof base, "string");
  assert.equal(await fp(L, '"TTT2"', reordered), base);
  for (const [what, other] of [["color", await fp(L, '"TTT2"', color)], ["name", await fp(L, '"TTT2"', name)], ["team", await fp(L, '"TTT2"', team)], ["label", await fp(L, '"TTT2"', label)], ["mode", await fp(L, '"TTT3"', a)]]) {
    assert.notEqual(other, base, `${what} must change the fingerprint`);
  }
});

lt("rolesDecision: the same as the accepted or the rejected list skips, a new one sends", async (L) => {
  const r = await L.run(`
    return {
      logic.rolesDecision("A", "A", nil), logic.rolesDecision("A", nil, "A"), logic.rolesDecision("A", "B", "C"),
      logic.rolesDecision("A", nil, nil), logic.rolesDecision("B", "A", "B"),
    }
  `);
  assert.deepEqual(r, ["skip", "skip", "send", "send", "skip"]);
});

lt("rolesDecision: forced (round start, first join) sends the accepted list again, never the rejected one", async (L) => {
  const r = await L.run(`
    return {
      logic.rolesDecision("A", "A", nil, true), logic.rolesDecision("A", nil, "A", true),
      logic.rolesDecision("A", "A", "A", true), logic.rolesDecision("A", "B", "C", true),
      logic.rolesDecision("A", "A", nil, false),
    }
  `);
  assert.deepEqual(r, ["send", "skip", "skip", "send", "skip"]);
});
