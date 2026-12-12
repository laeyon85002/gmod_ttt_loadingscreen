// Mode and active roles of the server (spec 005): report check, canonical stored text, public answer. Pure.
import {
  MAX_ROLES,
  MAX_ROLE_LABEL_CHARS,
  MAX_MODE_CHARS,
  ROLE_NAME_PATTERN,
  ROLE_TEAM_PATTERN,
  isPlainObject,
  isIntIn,
  asList,
} from "./limits.js";
import { validName } from "./names.js";

export const EMPTY_ROLES = Object.freeze({ mode: null, roles: Object.freeze([]) });

const isRoleName = (v) => typeof v === "string" && ROLE_NAME_PATTERN.test(v);
const isColor = (v) => Array.isArray(v) && v.length === 3 && v.every((c) => isIntIn(c, 0, 255));

/** One entry -> copy with the known keys in the order name, team, de, en, color; or null. */
function parseRole(e) {
  if (!isPlainObject(e) || !isRoleName(e.name) || !isColor(e.color)) return null;
  const out = { name: e.name };
  if (e.team !== undefined) {
    if (typeof e.team !== "string" || !ROLE_TEAM_PATTERN.test(e.team)) return null;
    out.team = e.team;
  }
  for (const key of ["de", "en"]) {
    if (e[key] === undefined) continue;
    const label = validName(e[key], MAX_ROLE_LABEL_CHARS);
    if (label === null) return null;
    out[key] = label;
  }
  out.color = [e.color[0], e.color[1], e.color[2]];
  return out;
}

/** { mode, <listKey>: [...] } -> { mode, roles } sorted by name, or null when anything is invalid. */
function parseRoleSet(value, listKey) {
  if (!isPlainObject(value)) return null;
  const mode = validName(value.mode, MAX_MODE_CHARS);
  const list = asList(value[listKey]);
  if (mode === null || list === null || list.length > MAX_ROLES) return null;
  const seen = new Set();
  const roles = [];
  for (const e of list) {
    const role = parseRole(e);
    if (role === null || seen.has(role.name)) return null;
    seen.add(role.name);
    roles.push(role);
  }
  // Names are [a-z0-9_]: code unit order is stable and locale-free.
  roles.sort((a, b) => (a.name < b.name ? -1 : 1));
  return { mode, roles };
}

/** `roles` of a report ({ mode, list }) -> { mode, roles } or null. Unknown keys are dropped. */
export function parseRoles(value) {
  return parseRoleSet(value, "list");
}

/** Result of parseRoles -> the JSON text stored in meta (key `roles`); equal states give equal text. */
export function canonicalRoles(parsed) {
  return JSON.stringify({ mode: parsed.mode, roles: parsed.roles });
}

/** Stored text (or null) -> answer of /v1/roles. Missing, unreadable or invalid -> EMPTY_ROLES. */
export function buildRolesAnswer(storedText) {
  if (typeof storedText !== "string") return EMPTY_ROLES;
  let value;
  try {
    value = JSON.parse(storedText);
  } catch {
    return EMPTY_ROLES;
  }
  return parseRoleSet(value, "roles") ?? EMPTY_ROLES;
}
