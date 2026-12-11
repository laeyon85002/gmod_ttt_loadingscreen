// Steam profile rules: refresh each id at most once per hour, hits and misses alike.
import { isSteamId } from "./ingest.js";

export const PROFILE_TTL_MS = 3600 * 1000;
export const MAX_NAME_LENGTH = 64;

/** A stored profile is fresh for one hour after it was fetched. */
export function isFresh(row, now) {
  if (!row) return false;
  const age = now - row.fetched_at;
  return age >= 0 && age < PROFILE_TTL_MS;
}

function toPublic(p) {
  return p.avatar ? { name: p.name, avatar: p.avatar } : { name: p.name };
}

/** One entry of GetPlayerSummaries -> { id, name, avatar|null } or null if unusable. */
export function normalizePlayer(raw) {
  if (raw === null || typeof raw !== "object") return null;
  if (!isSteamId(raw.steamid) || typeof raw.personaname !== "string" || raw.personaname === "") return null;
  const avatar = typeof raw.avatarfull === "string" && raw.avatarfull.startsWith("https://") ? raw.avatarfull : null;
  return { id: raw.steamid, name: raw.personaname.slice(0, MAX_NAME_LENGTH), avatar };
}

/**
 * ids: requested ids; stored: Map id -> row; missed: Set of ids Steam did not know within the hour.
 * -> { profiles: what can be answered now, refresh: ids to ask Steam for (one call) }.
 * A stale row is served until a refresh replaces it.
 */
export function planProfiles({ ids, stored, missed, now }) {
  const profiles = {};
  const refresh = [];
  for (const id of ids) {
    const row = stored.get(id);
    if (row) profiles[id] = toPublic(row);
    if (!isFresh(row, now) && !missed.has(id)) refresh.push(id);
  }
  return { profiles, refresh };
}

/**
 * players: the Steam answer, or null when the call failed.
 * -> { profiles: refreshed entries, upserts: rows for the database, misses: ids to cache as unknown }.
 * A failed call marks every refreshed id as a miss, so Steam is not asked again within the hour.
 */
export function mergeSteamResult({ refresh, players, now }) {
  const wanted = new Set(refresh);
  const found = new Map();
  for (const raw of players ?? []) {
    const p = normalizePlayer(raw);
    if (p && wanted.has(p.id)) found.set(p.id, p);
  }
  const profiles = {};
  const upserts = [];
  const misses = [];
  for (const id of refresh) {
    const p = found.get(id);
    if (!p) {
      misses.push(id);
      continue;
    }
    profiles[id] = toPublic(p);
    upserts.push({ id, name: p.name, avatar: p.avatar, fetched_at: now });
  }
  return { profiles, upserts, misses };
}

/** staff rows [{ id, grp }] in reported order, plus known profiles -> public staff list. */
export function buildStaff(rows, profiles) {
  return rows.map((r) => ({ id: r.id, group: r.grp, ...(profiles[r.id] ?? {}) }));
}
