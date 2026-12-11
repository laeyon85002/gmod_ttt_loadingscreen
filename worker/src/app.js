// Request handling: routes, CORS and cache headers, error mapping. Ports come in via `deps`.

import { matchRoute, allowedMethod } from "./core/routes.js";
import { MAX_BODY_BYTES, isSteamId, parseIdList, parseIngest, parseBearer } from "./core/ingest.js";
import { tokenMatches } from "./core/auth.js";
import { berlinDay } from "./core/time.js";
import { buildActivity, historyStart } from "./core/activity.js";
import { isFresh, planProfiles, mergeSteamResult, buildStaff } from "./core/profiles.js";

const JSON_TYPE = "application/json; charset=utf-8";

function json(status, body, { cors = false, cache = false, extra = {} } = {}) {
  const headers = {
    "content-type": JSON_TYPE,
    "cache-control": cache ? "max-age=300" : "no-store",
    "x-content-type-options": "nosniff",
    ...extra,
  };
  if (cors) headers["access-control-allow-origin"] = "*";
  return new Response(JSON.stringify(body), { status, headers });
}

const ok = (body) => json(200, body, { cors: true, cache: true });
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
 * deps: { db, steam, missCache, profileCache, now, sha256, ingestToken }
 * -> async (Request) => Response
 */
export function createApp({ db, steam, missCache, profileCache, now, sha256, ingestToken }) {
  async function loadProfiles(ids) {
    const t = now();
    const stored = await db.getProfiles(ids);
    // Profiles of ids that are neither players nor staff live only in the profile cache (A11).
    const cached = await profileCache.lookup(ids.filter((id) => !isFresh(stored.get(id), t)));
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
    await profileCache.add(merged.upserts);
    try {
      await db.upsertProfiles(merged.upserts);
    } catch {
      // e.g. daily write limit reached: the Steam data is still delivered and cached
    }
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
    const [player, rows] = await Promise.all([db.getPlayer(id), db.getActivity(id, historyStart(today))]);
    return ok(buildActivity({ today, player, rows }));
  }

  async function staff() {
    const rows = await db.getStaff();
    const ids = [...new Set(rows.map((r) => r.id))];
    const known = ids.length > 0 ? await loadProfiles(ids) : {};
    return ok({ staff: buildStaff(rows, known) });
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
    await db.applyIngest({ today: berlinDay(now()), players: report.players, staff: report.staff });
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
        default:
          return await ingest(request);
      }
    } catch {
      return json(503, { error: "unavailable" }, { cors: request.method === "GET" });
    }
  };
}
