// Who is on the server right now: report check, staleness and the public answer. Pure.
import { MAX_ONLINE, isSteamId, asList } from "./limits.js";

export const ONLINE_STALE_MS = 15 * 60 * 1000;
export const EMPTY_ONLINE = Object.freeze({ players: Object.freeze([]), count: 0 });

/** `online` -> list of unique SteamID64 or null. */
export function parseOnline(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_ONLINE) return null;
  if (!list.every(isSteamId) || new Set(list).size !== list.length) return null;
  return [...list];
}

/** The list counts while the last online report is younger than 15 minutes. */
export function isOnlineFresh(onlineAt, now) {
  return Number.isFinite(onlineAt) && now - onlineAt < ONLINE_STALE_MS;
}

/**
 * rows [{ id, staff }] and profiles { id: { name, avatar? } } -> { players, count }.
 * count includes ids without a profile; players carry no ids. Staff first, then name ignoring case.
 */
export function buildOnline(rows, profiles) {
  const players = [];
  for (const r of rows) {
    const p = profiles[r.id];
    if (!p) continue;
    players.push(p.avatar ? { name: p.name, avatar: p.avatar, staff: Boolean(r.staff) } : { name: p.name, staff: Boolean(r.staff) });
  }
  players.sort((a, b) => {
    if (a.staff !== b.staff) return a.staff ? -1 : 1;
    const x = a.name.toLowerCase();
    const y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return { players, count: rows.length };
}
