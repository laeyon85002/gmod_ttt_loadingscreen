// Mishap counters, distance, weapon hits, minutes per map and weapon names. Pure.
import {
  MAX_STATS,
  MAX_COUNTER,
  MAX_DISTANCE_M,
  MAX_WEAPON_HITS,
  MIN_HITS,
  MAX_HITS,
  MAX_MAP_ENTRIES,
  MIN_MAP_MINUTES,
  MAX_MAP_MINUTES,
  MAX_WEAPONS,
  MAX_WEAPON_NAME_CHARS,
  isSteamId,
  isPlainObject,
  asList,
  isIntIn,
} from "./limits.js";
import { validName, isWeaponClass, normalizeMapName } from "./names.js";

export const COUNTER_KEYS = ["firstDeaths", "deathsFall", "deathsDrown", "deathsBlast", "deathsCrowbar", "teamkills"];
// Report key -> column of the players table.
export const COLUMNS = {
  firstDeaths: "first_deaths",
  deathsFall: "deaths_fall",
  deathsDrown: "deaths_drown",
  deathsBlast: "deaths_blast",
  deathsCrowbar: "deaths_crowbar",
  teamkills: "teamkills",
  distanceM: "distance_m",
};
const SUMMANDS = [...COUNTER_KEYS, "distanceM"];

function parseWeaponHits(value) {
  const list = value === undefined ? [] : asList(value);
  if (list === null || list.length > MAX_WEAPON_HITS) return null;
  const seen = new Set();
  const out = [];
  for (const h of list) {
    if (!isPlainObject(h) || !isWeaponClass(h.class) || seen.has(h.class) || !isIntIn(h.hits, MIN_HITS, MAX_HITS)) return null;
    seen.add(h.class);
    out.push({ class: h.class, hits: h.hits });
  }
  return out;
}

/** `stats` of a report -> [{ id, <counters>, distanceM, weaponHits }] or null. Missing counters are 0. */
export function parseStats(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_STATS) return null;
  const seen = new Set();
  const out = [];
  for (const e of list) {
    if (!isPlainObject(e) || !isSteamId(e.id) || seen.has(e.id)) return null;
    seen.add(e.id);
    const entry = { id: e.id };
    for (const key of SUMMANDS) {
      const v = e[key] === undefined ? 0 : e[key];
      if (!isIntIn(v, 0, key === "distanceM" ? MAX_DISTANCE_M : MAX_COUNTER)) return null;
      entry[key] = v;
    }
    entry.weaponHits = parseWeaponHits(e.weaponHits);
    if (entry.weaponHits === null) return null;
    out.push(entry);
  }
  return out;
}

/** `mapMinutes` -> [{ map (lower case), minutes }] with duplicates summed, or null. */
export function parseMapMinutes(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_MAP_ENTRIES) return null;
  const sums = new Map();
  for (const m of list) {
    if (!isPlainObject(m)) return null;
    const map = normalizeMapName(m.map);
    if (map === null || !isIntIn(m.minutes, MIN_MAP_MINUTES, MAX_MAP_MINUTES)) return null;
    sums.set(map, (sums.get(map) ?? 0) + m.minutes);
  }
  return [...sums].map(([map, minutes]) => ({ map, minutes }));
}

/** `weapons` -> [{ class, name (trimmed) }] or null; each class once. */
export function parseWeapons(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_WEAPONS) return null;
  const seen = new Set();
  const out = [];
  for (const w of list) {
    if (!isPlainObject(w) || !isWeaponClass(w.class) || seen.has(w.class)) return null;
    const name = validName(w.name, MAX_WEAPON_NAME_CHARS);
    if (name === null) return null;
    seen.add(w.class);
    out.push({ class: w.class, name });
  }
  return out;
}

function isEmptyStats(e) {
  return e.weaponHits.length === 0 && SUMMANDS.every((k) => e[k] === 0);
}

function zeroRow(id, minutes) {
  const row = { id, minutes };
  for (const k of SUMMANDS) row[k] = 0;
  return row;
}

/**
 * players [{ id, minutes }] and stats (or null) -> one row per id with minutes and all summands.
 * A stats entry of only zeros writes nothing; stats without minutes give 0 minutes.
 */
export function mergePlayers(players, stats) {
  const rows = new Map(players.map((p) => [p.id, zeroRow(p.id, p.minutes)]));
  for (const e of stats ?? []) {
    if (isEmptyStats(e)) continue;
    const row = rows.get(e.id) ?? zeroRow(e.id, 0);
    for (const k of SUMMANDS) row[k] += e[k];
    rows.set(e.id, row);
  }
  return [...rows.values()];
}

/** stats (or null) -> [{ id, class, hits }] */
export function weaponHitRows(stats) {
  return (stats ?? []).flatMap((e) => e.weaponHits.map((h) => ({ id: e.id, class: h.class, hits: h.hits })));
}

/** players row (or null) and favorite weapon row (or null) -> `stats` of /v1/activity. */
export function buildStats(player, favorite) {
  const out = {};
  for (const k of SUMMANDS) out[k] = Number(player?.[COLUMNS[k]]) || 0;
  out.favoriteWeapon = favorite
    ? { class: favorite.class, name: favorite.name ?? null, hits: Number(favorite.hits) || 0 }
    : null;
  return out;
}
