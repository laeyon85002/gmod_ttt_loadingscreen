// Smoke run against a running worker (wrangler dev or deployed).
//   node scripts/smoke.mjs <base-url>                 read-only checks
//   SMOKE_INGEST_TOKEN=... node scripts/smoke.mjs <base-url> --write
// --write books test minutes and replaces the staff list: only for local databases.
// Spec 002: also /v1/facts, /v1/online, /v1/maps/ttt_talsperre; --write sends a report with all fields.
// Spec 005: also /v1/roles; --write sends a role report and expects it there (needs an empty answer cache).
// The token is read from the environment and never printed.

const base = (process.argv[2] || "http://127.0.0.1:8799").replace(/\/$/, "");
const write = process.argv.includes("--write");
const token = process.env.SMOKE_INGEST_TOKEN || "";
if (write && !["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) {
  console.error("--write only runs against a local worker (127.0.0.1, localhost or [::1]).");
  process.exit(2);
}
// Above the first real account: smaller IDs count as the addon's bot IDs and are dropped (002, C1).
const ID = "76561198000000901";
const ID2 = "76561198000000902";

let failed = 0;
function check(name, cond, detail = "") {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}${detail ? "  (" + detail + ")" : ""}`);
  if (!cond) failed++;
}

async function call(method, path, { body, auth } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth !== undefined) headers.authorization = auth;
  const res = await fetch(base + path, { method, headers, body });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // not JSON
  }
  return { status: res.status, headers: res.headers, text, json };
}

const before = await call("GET", `/v1/activity/${ID}`);
check("activity answers 200", before.status === 200, `status ${before.status}`);
check("activity has 28 days", Array.isArray(before.json?.days) && before.json.days.length === 28);
check("CORS header", before.headers.get("access-control-allow-origin") === "*");
check("cache header", before.headers.get("cache-control") === "max-age=300");

if (write) {
  const body = JSON.stringify({ players: [{ id: ID, minutes: 5 }, { id: ID, minutes: 2 }], staff: [{ id: ID, group: "superadmin" }, { id: ID2, group: "admin" }] });
  const none = await call("POST", "/v1/ingest", { body });
  check("ingest without token is 401", none.status === 401, `status ${none.status}`);
  const wrong = await call("POST", "/v1/ingest", { body, auth: "Bearer wrong-token" });
  check("ingest with wrong token is 401", wrong.status === 401, `status ${wrong.status}`);
  const invalid = await call("POST", "/v1/ingest", { body: '{"players":[{"id":"1","minutes":5}]}', auth: "Bearer " + token });
  check("invalid ingest is 400", invalid.status === 400, `status ${invalid.status}`);
  const unchanged = await call("GET", `/v1/activity/${ID}`);
  check("rejected reports wrote nothing", unchanged.json?.totalMinutes === before.json?.totalMinutes);

  const good = await call("POST", "/v1/ingest", { body, auth: "Bearer " + token });
  check("ingest with token is 204", good.status === 204, `status ${good.status}`);
  const after = await call("GET", `/v1/activity/${ID}`);
  check(
    "minutes booked and summed",
    after.json?.totalMinutes === (before.json?.totalMinutes ?? 0) + 7 && after.json.days[27] === before.json.days[27] + 7,
    `total ${after.json?.totalMinutes}, today ${after.json?.days?.[27]}`,
  );
  check("lastSeen is set", typeof after.json?.lastSeen === "string", String(after.json?.lastSeen));

  const staff = await call("GET", "/v1/staff");
  check("staff answers 200", staff.status === 200, `status ${staff.status}`);
  check(
    "staff in reported order",
    JSON.stringify(staff.json?.staff?.map((s) => [s.id, s.group])) === JSON.stringify([[ID, "superadmin"], [ID2, "admin"]]),
    staff.text,
  );
}

// ---- spec 002 ----

check("activity has stats", before.json?.stats && typeof before.json.stats.firstDeaths === "number", JSON.stringify(before.json?.stats));

if (write) {
  const full = {
    players: [{ id: ID, minutes: 3 }],
    stats: [
      {
        id: ID,
        firstDeaths: 1,
        deathsFall: 1,
        deathsDrown: 1,
        deathsBlast: 1,
        deathsCrowbar: 1,
        teamkills: 1,
        distanceM: 812,
        weaponHits: [{ class: "weapon_ttt_m16", hits: 14 }],
      },
    ],
    mapMinutes: [{ map: "TTT_Talsperre", minutes: 80 }],
    weapons: [{ class: "weapon_ttt_m16", name: "M16" }],
    online: [ID, ID2],
    maps: [{ name: "ttt_talsperre", displayName: "Talsperre" }],
  };
  const good = await call("POST", "/v1/ingest", { body: JSON.stringify(full), auth: "Bearer " + token });
  check("ingest with all fields is 204", good.status === 204, `status ${good.status}`);
  const bad = await call("POST", "/v1/ingest", {
    body: JSON.stringify({ ...full, stats: [{ id: ID, teamkills: 1001 }] }),
    auth: "Bearer " + token,
  });
  check("ingest with one invalid part is 400", bad.status === 400, `status ${bad.status}`);
  const act = await call("GET", `/v1/activity/${ID}`);
  check(
    "activity stats counted",
    act.json?.stats?.teamkills === (before.json?.stats?.teamkills ?? 0) + 1 && act.json.stats.favoriteWeapon?.class === "weapon_ttt_m16",
    JSON.stringify(act.json?.stats),
  );
}

const facts = await call("GET", "/v1/facts");
check("facts answers 200", facts.status === 200, `status ${facts.status}`);
check("facts has totals", typeof facts.json?.totals?.players === "number", facts.text.slice(0, 120));
check("facts cache header", facts.headers.get("cache-control") === "max-age=300");

const online = await call("GET", "/v1/online");
check("online answers 200", online.status === 200, `status ${online.status}`);
check("online has players and count", Array.isArray(online.json?.players) && typeof online.json?.count === "number", online.text.slice(0, 120));
check("online carries no SteamID", !online.text.includes("7656119"));
check("online cache header", online.headers.get("cache-control") === "max-age=15");

const map = await call("GET", "/v1/maps/ttt_talsperre");
check("map answers 200", map.status === 200, `status ${map.status}`);
check("map has name", map.json?.name === "ttt_talsperre", map.text);
if (write) check("map display name stored", map.json?.displayName === "Talsperre", map.text);
check("400 for bad map name", (await call("GET", "/v1/maps/ttt%20x")).status === 400);

// ---- spec 005: mode and roles ----
// With --write the role report goes out before the first GET, so the 15 s answer cache is still empty.

const ROLES = {
  mode: "TTT2",
  list: [
    { name: "traitor", team: "traitors", de: "Verräter", en: "Traitor", color: [180, 49, 49] },
    { name: "innocent", team: "innocents", de: "Unschuldiger", en: "Innocent", color: [80, 173, 59] },
    { name: "serialkiller", team: "serialkillers", color: [49, 105, 109] },
  ],
};
if (write) {
  const good = await call("POST", "/v1/ingest", { body: JSON.stringify({ roles: ROLES }), auth: "Bearer " + token });
  check("ingest with roles is 204", good.status === 204, `status ${good.status}`);
  const bad = await call("POST", "/v1/ingest", {
    body: JSON.stringify({ roles: { ...ROLES, list: [{ name: "Traitor", color: [1, 2, 3] }] } }),
    auth: "Bearer " + token,
  });
  check("ingest with invalid roles is 400", bad.status === 400, `status ${bad.status}`);
}
const roles = await call("GET", "/v1/roles");
check("roles answers 200", roles.status === 200, `status ${roles.status}`);
check("roles has a list", Array.isArray(roles.json?.roles), roles.text.slice(0, 120));
check("roles cache header", roles.headers.get("cache-control") === "max-age=15");
check("roles CORS header", roles.headers.get("access-control-allow-origin") === "*");
if (write) {
  check(
    "roles stored sorted by name",
    roles.json?.mode === "TTT2" && JSON.stringify(roles.json.roles.map((r) => r.name)) === '["innocent","serialkiller","traitor"]',
    roles.text.slice(0, 200),
  );
}
check("405 for POST /v1/roles", (await call("POST", "/v1/roles", { body: "{}" })).status === 405);

const profiles = await call("GET", `/v1/profiles?ids=${ID},${ID2}`);
check("profiles answers 200", profiles.status === 200, `status ${profiles.status}`);
check("profiles is an object", profiles.json && typeof profiles.json.profiles === "object", profiles.text);
const again = await call("GET", `/v1/profiles?ids=${ID},${ID2}`);
check("profiles answers again", again.status === 200, `status ${again.status}`);

check("400 for bad id list", (await call("GET", "/v1/profiles?ids=1")).status === 400);
check("404 for unknown path", (await call("GET", "/nope")).status === 404);
check("405 for wrong method", (await call("GET", "/v1/ingest")).status === 405);

console.log(failed === 0 ? "SMOKE OK" : `SMOKE FAILED: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
