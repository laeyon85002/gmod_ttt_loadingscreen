// Loads addon/lua/loadingscreen_report/logic.lua into wasmoon (Lua 5.4 as WebAssembly).
// The module must run without GMod globals and without what only Lua 5.4 has (Delta D5).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LuaFactory } from "wasmoon";

const here = dirname(fileURLToPath(import.meta.url));
export const LOGIC_PATH = join(here, "..", "lua", "loadingscreen_report", "logic.lua");

const REMOVE_54_ONLY = `
  table.unpack = nil
  utf8 = nil
  math.type = nil
  math.tointeger = nil
  string.pack = nil
  string.unpack = nil
  string.packsize = nil
`;

// A JSON encoder for results: arrays for sequences (also empty tables), objects otherwise with
// sorted keys; bytes above 0x7F come out as \u00XX so that JS sees the raw bytes of a Lua string.
const PRELUDE = String.raw`
  F = { CRUSH = 1, BULLET = 2, SLASH = 4, BURN = 8, FALL = 32, BLAST = 64, CLUB = 128, DROWN = 16384, BLAST_SURFACE = 134217728 }
  ID1 = "76561198000000001"
  ID2 = "76561198000000002"
  ID3 = "76561198000000003"

  local function esc(s)
    return (s:gsub('[%c"\\\127-\255]', function(c) return string.format("\\u%04x", string.byte(c)) end))
  end

  function json(v)
    local t = type(v)
    if t == "nil" then return "null" end
    if t == "boolean" then return tostring(v) end
    if t == "number" then return string.format("%.14g", v) end
    if t == "string" then return '"' .. esc(v) .. '"' end
    if t ~= "table" then error("cannot encode " .. t) end
    local n, count = #v, 0
    for _ in pairs(v) do count = count + 1 end
    local out = {}
    if count == n then
      for i = 1, n do out[i] = json(v[i]) end
      return "[" .. table.concat(out, ",") .. "]"
    end
    local keys = {}
    for k in pairs(v) do keys[#keys + 1] = { tostring(k), k } end
    table.sort(keys, function(a, b) return a[1] < b[1] end)
    for i, pair in ipairs(keys) do out[i] = '"' .. esc(pair[1]) .. '":' .. json(v[pair[2]]) end
    return "{" .. table.concat(out, ",") .. "}"
  end
`;

/** Raw bytes of a Lua result string (see the encoder above) as a proper JS string. */
export function utf8(s) {
  return Buffer.from(s, "latin1").toString("utf8");
}

/**
 * Creates a fresh Lua state with `logic` loaded. `run(code)` runs a Lua chunk that returns a value;
 * the value comes back as parsed JSON. `fails(code)` returns the error message of a chunk.
 */
export async function createLogic({ strip = true } = {}) {
  const lua = await new LuaFactory().createEngine();
  if (strip) await lua.doString(REMOVE_54_ONLY);
  await lua.doString(PRELUDE);
  lua.global.set("LOGIC_SOURCE", readFileSync(LOGIC_PATH, "utf8"));
  await lua.doString(`logic = assert(load(LOGIC_SOURCE, "@logic.lua"))()`);

  return {
    lua,
    async run(code) {
      const out = await lua.doString(`return json((function() ${code}\nend)())`);
      return JSON.parse(out);
    },
    async fails(code) {
      try {
        await lua.doString(code);
      } catch (error) {
        return String(error.message);
      }
      return null;
    },
    close() {
      lua.global.close();
    },
  };
}
