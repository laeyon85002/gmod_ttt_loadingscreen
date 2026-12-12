// Names in reports: display names of maps, weapon names, map names and weapon classes. Pure.
import { MAP_NAME_PATTERN, WEAPON_CLASS_PATTERN, MAX_MAPS, MAX_DISPLAY_NAME_CHARS, asList, isPlainObject } from "./limits.js";

// C0, DEL, C1, the bidi embedding/override/isolate controls, zero-width and direction marks,
// the Arabic letter mark, line/paragraph separators and the word joiner.
const FORBIDDEN = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u200b-\u200f\u061c\u2028\u2029\u2060]/;
// A high surrogate not followed by a low one, or a low one not preceded by a high one.
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

/** Trimmed name with 1..maxChars code points and no forbidden characters, else null. */
export function validName(value, maxChars) {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (s === "" || FORBIDDEN.test(s) || LONE_SURROGATE.test(s)) return null;
  let count = 0;
  for (const _ of s) {
    if (++count > maxChars) return null;
  }
  return s;
}

export function isWeaponClass(value) {
  return typeof value === "string" && WEAPON_CLASS_PATTERN.test(value);
}

/** Map names are stored and looked up in lower case. -> lower-case name or null */
export function normalizeMapName(value) {
  return typeof value === "string" && MAP_NAME_PATTERN.test(value) ? value.toLowerCase() : null;
}

/** Path segment of /v1/maps/<name> -> lower-case name or null. */
export function parseMapPath(raw) {
  let name;
  try {
    name = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return normalizeMapName(name);
}

/** `maps` of a report -> [{ name, displayName }] or null; names unique after lower-casing. */
export function parseMaps(value) {
  const list = asList(value);
  if (list === null || list.length > MAX_MAPS) return null;
  const seen = new Set();
  const out = [];
  for (const m of list) {
    if (!isPlainObject(m)) return null;
    const name = normalizeMapName(m.name);
    const displayName = validName(m.displayName, MAX_DISPLAY_NAME_CHARS);
    if (name === null || displayName === null || seen.has(name)) return null;
    seen.add(name);
    out.push({ name, displayName });
  }
  return out;
}
