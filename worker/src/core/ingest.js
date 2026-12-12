// Input validation for all routes and the write plan of a report. Pure: no I/O.
import {
  MAX_BODY_BYTES,
  MAX_PROFILE_IDS,
  MAX_PLAYERS,
  MIN_MINUTES,
  MAX_MINUTES,
  MAX_SUMMED_MINUTES,
  MAX_STAFF,
  isSteamId,
  isBotId,
  isPlainObject,
  asList,
} from "./limits.js";
import { parseStats, parseMapMinutes, parseWeapons, mergePlayers, weaponHitRows } from "./stats.js";
import { parseOnline } from "./online.js";
import { parseMaps } from "./names.js";
import { parseRoles, canonicalRoles } from "./roles.js";
import { diffIds, diffMap, changedEntries } from "./diff.js";

// The limits table lives in limits.js; tests and callers read it from here.
export * from "./limits.js";

const GROUP = /^[a-z0-9_]{1,32}$/;
const BEARER = /^Bearer\s+(\S+)\s*$/i;

const FAIL = Object.freeze({ ok: false });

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

// Optional fields: missing -> null ("not reported, keep the stored data"), present -> parsed or FAIL.
const OPTIONAL = [
  ["staff", parseStaff],
  ["stats", parseStats],
  ["mapMinutes", parseMapMinutes],
  ["weapons", parseWeapons],
  ["online", parseOnline],
  ["maps", parseMaps],
  ["roles", parseRoles],
];

/**
 * Made-up IDs of the addon's test switch never reach the data: dropped after the whole report has been
 * validated, so such a report is neither rejected nor written (code review C1).
 */
function dropBotIds(report) {
  const real = (e) => !isBotId(e.id);
  report.players = report.players.filter(real);
  if (report.staff !== null) report.staff = report.staff.filter(real);
  if (report.stats !== null) report.stats = report.stats.filter(real);
  if (report.online !== null) report.online = report.online.filter((id) => !isBotId(id));
  return report;
}

/**
 * Validates an ingest body completely before anything is written (all or nothing, B18).
 * -> { ok: true, players, staff, stats, mapMinutes, weapons, online, maps, roles } or { ok: false }.
 * players is [] when missing; every other field is null when it was not reported.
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
  const report = { ok: true, players };
  for (const [key, parse] of OPTIONAL) {
    if (body[key] === undefined) {
      report[key] = null;
      continue;
    }
    report[key] = parse(body[key]);
    if (report[key] === null) return FAIL;
  }
  return dropBotIds(report);
}

/** What has to be read before the write plan can be made: only for reported fields. */
export function ingestReads(report) {
  return {
    online: report.online !== null,
    maps: report.maps !== null,
    roles: report.roles !== null,
    weaponClasses: (report.weapons ?? []).map((w) => w.class),
  };
}

/**
 * report: result of parseIngest; current: { onlineIds, maps: Map name -> displayName,
 * weaponNames: Map class -> name, storedRoles: stored text or null } as far as read; today: Berlin day;
 * now: epoch ms.
 * -> everything to write, with online, maps and weapons as differences to the stored state; roles is
 * the canonical text when it differs from storedRoles, else null (spec 005).
 */
export function planIngest(
  report,
  { today, now, onlineIds = [], maps = new Map(), weaponNames = new Map(), storedRoles = null },
) {
  const plan = {
    today,
    month: today.slice(0, 7),
    players: mergePlayers(report.players, report.stats),
    staff: report.staff,
    weaponHits: weaponHitRows(report.stats),
    mapMinutes: report.mapMinutes ?? [],
    weapons: changedEntries(weaponNames, new Map((report.weapons ?? []).map((w) => [w.class, w.name]))).map(
      ([cls, name]) => ({ class: cls, name }),
    ),
    online: null,
    maps: null,
    roles: null,
  };
  if (report.online !== null) plan.online = { ...diffIds(onlineIds, report.online), at: now };
  if (report.maps !== null) {
    const d = diffMap(maps, new Map(report.maps.map((m) => [m.name, m.displayName])));
    plan.maps = { upsert: d.upsert.map(([name, displayName]) => ({ name, displayName })), remove: d.remove };
  }
  if (report.roles !== null) {
    const text = canonicalRoles(report.roles);
    if (text !== storedRoles) plan.roles = text;
  }
  return plan;
}
