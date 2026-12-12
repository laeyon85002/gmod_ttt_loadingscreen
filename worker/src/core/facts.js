// Server facts for /v1/facts: sums over all players, top weapon, top map of the month. Pure.
import { berlinDay } from "./time.js";
import { COUNTER_KEYS, COLUMNS } from "./stats.js";

/** Epoch milliseconds -> "YYYY-MM" of the Berlin calendar. */
export function berlinMonth(ms) {
  return berlinDay(ms).slice(0, 7);
}

/**
 * totals: { players, minutes, <columns> } (SUMs may be null); topMap: { map, minutes, display_name }
 * or null; topWeapon: { class, hits, name } or null; month: "YYYY-MM".
 */
export function buildFacts({ totals, topMap, topWeapon, month }) {
  const out = { players: Number(totals?.players) || 0, minutes: Number(totals?.minutes) || 0 };
  for (const k of [...COUNTER_KEYS, "distanceM"]) out[k] = Number(totals?.[COLUMNS[k]]) || 0;
  return {
    totals: out,
    topMap: topMap
      ? { month, name: topMap.map, displayName: topMap.display_name ?? null, minutes: Number(topMap.minutes) || 0 }
      : null,
    topWeapon: topWeapon ? { class: topWeapon.class, name: topWeapon.name ?? null, hits: Number(topWeapon.hits) || 0 } : null,
  };
}
