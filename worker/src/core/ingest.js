// Input validation for all routes. Pure: no I/O.

export const MAX_BODY_BYTES = 32 * 1024;
export const MAX_PROFILE_IDS = 10;
export const MAX_PLAYERS = 64;
export const MAX_STAFF = 32;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 60;
export const MAX_SUMMED_MINUTES = 120;

const STEAM_ID = /^7656119\d{10}$/;
const GROUP = /^[a-z0-9_]{1,32}$/;
const BEARER = /^Bearer\s+(\S+)\s*$/i;

const FAIL = Object.freeze({ ok: false });

export function isSteamId(value) {
  return typeof value === "string" && STEAM_ID.test(value);
}

/** "a,b,c" -> { ok, ids } with 1..10 valid ids, duplicates dropped (first wins). */
export function parseIdList(raw) {
  if (typeof raw !== "string" || raw === "") return FAIL;
  const parts = raw.split(",");
  if (parts.length > MAX_PROFILE_IDS || !parts.every(isSteamId)) return FAIL;
  return { ok: true, ids: [...new Set(parts)] };
}

/** "Bearer <token>" -> token, anything else -> null. */
export function parseBearer(header) {
  if (typeof header !== "string") return null;
  const m = BEARER.exec(header);
  return m ? m[1] : null;
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// GMod's util.TableToJSON may turn an empty Lua table into {} instead of [].
function asList(v) {
  if (Array.isArray(v)) return v;
  if (isPlainObject(v) && Object.keys(v).length === 0) return [];
  return null;
}

function parsePlayers(value) {
  const list = value === undefined ? [] : asList(value);
  if (list === null || list.length > MAX_PLAYERS) return null;
  const sums = new Map();
  for (const p of list) {
    if (!isPlainObject(p) || !isSteamId(p.id)) return null;
    const m = p.minutes;
    if (!Number.isInteger(m) || m < MIN_MINUTES || m > MAX_MINUTES) return null;
    const total = (sums.get(p.id) ?? 0) + m;
    if (total > MAX_SUMMED_MINUTES) return null;
    sums.set(p.id, total);
  }
  return [...sums].map(([id, minutes]) => ({ id, minutes }));
}

function parseStaff(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_STAFF) return null;
  const out = [];
  for (const s of list) {
    if (!isPlainObject(s) || !isSteamId(s.id) || typeof s.group !== "string" || !GROUP.test(s.group)) return null;
    out.push({ id: s.id, group: s.group });
  }
  return out;
}

/**
 * Validates an ingest body completely before anything is written.
 * -> { ok: true, players: [{id, minutes}], staff: null | [{id, group}] } or { ok: false }.
 * staff null means "not reported, keep the current list".
 */
export function parseIngest(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > MAX_BODY_BYTES) return FAIL;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return FAIL;
  }
  if (!isPlainObject(body)) return FAIL;
  const players = parsePlayers(body.players);
  if (players === null) return FAIL;
  let staff = null;
  if (body.staff !== undefined) {
    staff = parseStaff(body.staff);
    if (staff === null) return FAIL;
  }
  return { ok: true, players, staff };
}
