// Limits and patterns of the ingest format (plan 002, "Gemeinsame Grenzen"). Pure: no I/O.
// ingest.js re-exports all of them; the add-on keeps the same limits before sending.

export const MAX_BODY_BYTES = 128 * 1024;
export const MAX_PROFILE_IDS = 10;

export const MAX_PLAYERS = 64;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 60;
export const MAX_SUMMED_MINUTES = 120;
export const MAX_STAFF = 32;

export const MAX_STATS = 16;
export const MAX_COUNTER = 1000;
export const MAX_DISTANCE_M = 100000;
export const MAX_WEAPON_HITS = 8;
export const MIN_HITS = 1;
export const MAX_HITS = 10000;

export const MAX_MAP_ENTRIES = 16;
export const MIN_MAP_MINUTES = 1;
export const MAX_MAP_MINUTES = 10000;

export const MAX_WEAPONS = 128;
export const MAX_WEAPON_NAME_CHARS = 48;

export const MAX_ONLINE = 64;

export const MAX_MAPS = 256;
export const MAX_DISPLAY_NAME_CHARS = 64;

// Spec 005: role list of the server (plan 005, "Gemeinsame Grenzen").
export const MAX_ROLES = 64;
export const MAX_ROLE_LABEL_CHARS = 32;
export const MAX_MODE_CHARS = 16;
export const ROLE_NAME_PATTERN = /^[a-z0-9_]{1,32}$/;
export const ROLE_TEAM_PATTERN = /^[a-z0-9_]{1,32}$/;

export const STEAM_ID_PATTERN = /^7656119\d{10}$/;
export const WEAPON_CLASS_PATTERN = /^[A-Za-z0-9_]{1,64}$/;
export const MAP_NAME_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

export function isSteamId(value) {
  return typeof value === "string" && STEAM_ID_PATTERN.test(value);
}

/** The first real Steam account (SteamID64 base). Smaller IDs match the pattern but cannot exist. */
export const FIRST_ACCOUNT_ID = "76561197960265728";

/**
 * True for an ID below the first real account: the made-up IDs of the addon's test switch (countBots).
 * Both sides are 17 digits, so the string comparison is the numeric one.
 */
export function isBotId(value) {
  return isSteamId(value) && value < FIRST_ACCOUNT_ID;
}

export function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** GMod's util.TableToJSON may turn an empty Lua table into {} instead of []. -> array or null */
export function asList(v) {
  if (Array.isArray(v)) return v;
  if (isPlainObject(v) && Object.keys(v).length === 0) return [];
  return null;
}

/** Whole number within [min, max]. */
export function isIntIn(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max;
}
