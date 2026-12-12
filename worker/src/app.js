// Request handling: routes, CORS and cache headers, error mapping. Ports come in via `deps`.

import { matchRoute, allowedMethod } from "./core/routes.js";
import { MAX_BODY_BYTES, isSteamId, parseIdList, parseIngest, parseBearer, ingestReads, planIngest } from "./core/ingest.js";
import { tokenMatches } from "./core/auth.js";
import { berlinDay } from "./core/time.js";
import { buildActivity, historyStart } from "./core/activity.js";
import { isFresh, planProfiles, mergeSteamResult, buildStaff } from "./core/profiles.js";
import { berlinMonth, buildFacts } from "./core/facts.js";
import { isOnlineFresh, buildOnline, EMPTY_ONLINE } from "./core/online.js";
import { parseMapPath } from "./core/names.js";
import { buildRolesAnswer } from "./core/roles.js";

// Lifetimes (plan 002): stored copy of /v1/facts 10 min, delivered 5 min; /v1/online 15 s both.
// Plan 005: /v1/roles 15 s both.
const FACTS_STORE_S = 600;
const ONLINE_S = 15;
const ROLES_S = 15;

const JSON_TYPE = "application/json; charset=utf-8";

function json(status, body, { cors = false, cache = false, extra = {} } = {}) {
  const headers = {
    "content-type": JSON_TYPE,
    "cache-control": cache ? `max-age=${cache === true ? 300 : cache}` : "no-store",
    "x-content-type-options": "nosniff",
    ...extra,
  };
  if (cors) headers["access-control-allow-origin"] = "*";
  return new Response(JSON.stringify(body), { status, headers });
}

const ok = (body, cache = true) => json(200, body, { cors: true, cache });
// An answer kept as JSON text in the answer cache.
const okText = (text, cache) =>
  new Response(text, {
    status: 200,
    headers: {
      "content-type": JSON_TYPE,
      "cache-control": `max-age=${cache}`,
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*",
    },
  });
const badRequest = (cors) => json(400, { error: "bad_request" }, { cors });

/** Reads at most `max` bytes as strict UTF-8; null when larger or not UTF-8. */
async function readBody(request, max) {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * deps: { db, steam, missCache, profileCache, answers, now, sha256, ingestToken }
 * -> async (Request) => Response
 */
export function createApp({ db, steam, missCache, profileCache, answers, now, sha256, ingestToken }) {
  async function loadProfiles(ids) {
    const t = now();
    const stored = await db.getProfiles(ids);
    // Ids with a D1 row are refreshed there; keeping them out of the profile cache saves a Cache API call
    // per id (a Worker invocation may make only 50 subrequests, code review C6).
    const inD1 = new Set(stored.keys());
    // Profiles of ids that are neither players nor staff live only in the profile cache (A11).
    const cached = await profileCache.lookup(ids.filter((id) => !inD1.has(id) && !isFresh(stored.get(id), t)));
    for (const [id, row] of cached) stored.set(id, row);
    const missed = await missCache.lookup(ids.filter((id) => !isFresh(stored.get(id), t)));
    const plan = planProfiles({ ids, stored, missed, now: t });
    if (plan.refresh.length === 0) return plan.profiles;
    let players = null;
    try {
      players = await steam.getPlayerSummaries(plan.refresh);
    } catch {
      players = null; // reason stays inside the worker
    }
    const merged = mergeSteamResult({ refresh: plan.refresh, players, now: t });
    let written = true;
    try {
      await db.upsertProfiles(merged.upserts);
    } catch {
      // e.g. daily write limit reached: the Steam data is still delivered and cached
      written = false;
    }
    await profileCache.add(written ? merged.upserts.filter((u) => !inD1.has(u.id)) : merged.upserts);
    await missCache.add(merged.misses);
    return { ...plan.profiles, ...merged.profiles };
  }

  async function profiles(url) {
    const parsed = parseIdList(url.searchParams.get("ids"));
    if (!parsed.ok) return badRequest(true);
    return ok({ profiles: await loadProfiles(parsed.ids) });
  }

  async function activity(rawId) {
    let id;
    try {
      id = decodeURIComponent(rawId);
    } catch {
      return badRequest(true);
    }
    if (!isSteamId(id)) return badRequest(true);
    const today = berlinDay(now());
    const [player, rows, favorite] = await Promise.all([
      db.getPlayer(id),
      db.getActivity(id, historyStart(today)),
      db.getFavoriteWeapon(id),
    ]);
    return ok(buildActivity({ today, player, rows, favorite }));
  }

  async function staff() {
    const rows = await db.getStaff();
    const ids = [...new Set(rows.map((r) => r.id))];
    const known = ids.length > 0 ? await loadProfiles(ids) : {};
    return ok({ staff: buildStaff(rows, known) });
  }

  async function facts() {
    const cached = await answers.get("facts");
    if (cached !== null) return okText(cached, 300);
    const month = berlinMonth(now());
    const [totals, topMap, topWeapon] = await Promise.all([db.getTotals(), db.getTopMap(month), db.getTopWeapon()]);
    const text = JSON.stringify(buildFacts({ totals, topMap, topWeapon, month }));
    await answers.put("facts", text, FACTS_STORE_S);
    return okText(text, 300);
  }

  async function online() {
    const cached = await answers.get("online");
    if (cached !== null) return okText(cached, ONLINE_S);
    let body = EMPTY_ONLINE;
    if (isOnlineFresh(await db.getOnlineAt(), now())) {
      const rows = await db.getOnline();
      const profiles = rows.length > 0 ? await loadProfiles(rows.map((r) => r.id)) : {};
      body = buildOnline(rows, profiles);
    }
    const text = JSON.stringify(body);
    await answers.put("online", text, ONLINE_S);
    return okText(text, ONLINE_S);
  }

  async function roles() {
    const cached = await answers.get("roles");
    if (cached !== null) return okText(cached, ROLES_S);
    const text = JSON.stringify(buildRolesAnswer(await db.getRoles()));
    await answers.put("roles", text, ROLES_S);
    return okText(text, ROLES_S);
  }

  async function map(rawName) {
    const name = parseMapPath(rawName);
    if (name === null) return badRequest(true);
    return ok({ name, displayName: await db.getMap(name) });
  }

  async function ingest(request) {
    const token = parseBearer(request.headers.get("authorization"));
    if (!(await tokenMatches(token, ingestToken, sha256))) {
      return json(401, { error: "unauthorized" }, { extra: { "www-authenticate": "Bearer" } });
    }
    const text = await readBody(request, MAX_BODY_BYTES);
    if (text === null) return badRequest(false);
    const report = parseIngest(text);
    if (!report.ok) return badRequest(false);
    const t = now();
    // Stored data is read only for the reported fields that are diffed (plan 002, "Schreiben").
    const reads = ingestReads(report);
    const [onlineIds, maps, weaponNames, storedRoles] = await Promise.all([
      reads.online ? db.getOnlineIds() : [],
      reads.maps ? db.getMaps() : new Map(),
      db.getWeaponNames(reads.weaponClasses),
      reads.roles ? db.getRoles() : null,
    ]);
    await db.applyIngest(planIngest(report, { today: berlinDay(t), now: t, onlineIds, maps, weaponNames, storedRoles }));
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  }

  return async function handle(request) {
    const url = new URL(request.url);
    const match = matchRoute(request.method, url.pathname);
    if (match.status === 404) return json(404, { error: "not_found" });
    if (match.status === 405) {
      return json(405, { error: "method_not_allowed" }, { extra: { allow: allowedMethod(url.pathname) } });
    }
    try {
      switch (match.route) {
        case "profiles":
          return await profiles(url);
        case "activity":
          return await activity(match.id);
        case "staff":
          return await staff();
        case "facts":
          return await facts();
        case "online":
          return await online();
        case "map":
          return await map(match.id);
        case "roles":
          return await roles();
        default:
          return await ingest(request);
      }
    } catch {
      return json(503, { error: "unavailable" }, { cors: request.method === "GET" });
    }
  };
}
