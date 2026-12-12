// Code review C1: IDs below the first real Steam account (the made-up IDs of the addon's test switch)
// are dropped from a report without rejecting it, so they never reach D1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isBotId, isSteamId, parseIngest } from "../src/core/ingest.js";

const REAL = "76561198000000001";
const BOT = "76561190000000007";
const FIRST_ACCOUNT = "76561197960265728";
const LAST_BOT_RANGE = "76561197960265727";

function ok(body) {
  const r = parseIngest(JSON.stringify(body));
  assert.equal(r.ok, true, JSON.stringify(body).slice(0, 120));
  return r;
}

test("isBotId: everything below the first real account", () => {
  assert.equal(isBotId(BOT), true);
  assert.equal(isBotId("76561190000000000"), true);
  assert.equal(isBotId(LAST_BOT_RANGE), true);
  assert.equal(isBotId(FIRST_ACCOUNT), false);
  assert.equal(isBotId(REAL), false);
  assert.equal(isBotId("nonsense"), false);
  assert.equal(isBotId(undefined), false);
});

test("the ID pattern itself still matches bot IDs, so such a report is not a 400", () => {
  assert.equal(isSteamId(BOT), true);
  assert.equal(isSteamId(LAST_BOT_RANGE), true);
});

test("bot IDs are dropped from players, staff, stats and online; the report stays valid", () => {
  const r = ok({
    players: [{ id: BOT, minutes: 5 }, { id: REAL, minutes: 3 }],
    staff: [{ id: BOT, group: "admin" }],
    stats: [{ id: BOT, teamkills: 2 }, { id: REAL, teamkills: 1 }],
    online: [BOT, REAL],
  });
  assert.deepEqual(r.players, [{ id: REAL, minutes: 3 }]);
  assert.deepEqual(r.staff, []);
  assert.deepEqual(r.stats.map((s) => s.id), [REAL]);
  assert.deepEqual(r.online, [REAL]);
});

test("a report of bots only is valid and empty; the first real account is kept", () => {
  const r = ok({ players: [{ id: BOT, minutes: 5 }], online: [BOT] });
  assert.deepEqual(r.players, []);
  assert.deepEqual(r.online, []);
  assert.deepEqual(ok({ players: [{ id: FIRST_ACCOUNT, minutes: 1 }] }).players, [{ id: FIRST_ACCOUNT, minutes: 1 }]);
  assert.deepEqual(ok({ players: [{ id: LAST_BOT_RANGE, minutes: 1 }] }).players, []);
});

test("an invalid report is still rejected, bot IDs or not", () => {
  assert.equal(parseIngest(JSON.stringify({ players: [{ id: BOT, minutes: 0 }] })).ok, false);
  assert.equal(parseIngest(JSON.stringify({ online: [BOT, BOT] })).ok, false);
});
