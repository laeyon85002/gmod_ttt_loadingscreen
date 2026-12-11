// Smoke run against a running worker (wrangler dev or deployed).
//   node scripts/smoke.mjs <base-url>                 read-only checks
//   SMOKE_INGEST_TOKEN=... node scripts/smoke.mjs <base-url> --write
// --write books test minutes and replaces the staff list: only for local databases.
// The token is read from the environment and never printed.

const base = (process.argv[2] || "http://127.0.0.1:8799").replace(/\/$/, "");
const write = process.argv.includes("--write");
const token = process.env.SMOKE_INGEST_TOKEN || "";
const ID = "76561190000000001";
const ID2 = "76561190000000002";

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
