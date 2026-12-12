// Code review C6: /v1/online with many stale profiles must stay far below the 50 subrequests of a
// free-tier invocation. Profiles that have a D1 row are refreshed in D1; the profile cache is only for
// ids without a row, so it is neither read nor written for them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, json, HOUR } from "./helpers/setup.js";

function id(n) {
  return "765611980" + String(n).padStart(8, "0");
}

test("online: 16 stale profiles with a D1 row use few Cache API calls (C6)", async () => {
  const ids = Array.from({ length: 16 }, (_, i) => id(i + 1));
  const known = Object.fromEntries(ids.map((x, i) => [x, { name: "P" + i, avatar: "https://avatars.example/" + i + "_full.jpg" }]));
  const s = setup({ known });
  const first = await s.ingest({ players: ids.map((x) => ({ id: x, minutes: 5 })), online: ids });
  assert.equal(first.status, 204);
  const warm = await json(await s.get("/v1/online"));
  assert.equal(warm.players.length, 16);

  s.clock.advance(HOUR + 60 * 1000);
  s.restartIsolate();
  await s.ingest({ online: ids }); // the sign of life keeps the list fresh
  s.cache.ops.match = 0;
  s.cache.ops.put = 0;
  const calls = s.steam.calls.length;

  const stale = await json(await s.get("/v1/online"));
  assert.equal(stale.players.length, 16);
  assert.equal(s.steam.calls.length, calls + 1, "one Steam call for all ids");
  const ops = s.cache.ops.match + s.cache.ops.put;
  assert.ok(ops <= 20, "Cache API calls: " + ops);
});
