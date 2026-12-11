import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestD1 } from "./helpers/fakes.js";

const A = "76561198000000001";

test("worker entry wires env bindings and global fetch", async (t) => {
  const d1 = createTestD1();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(String(url));
    return Response.json({
      response: { players: [{ steamid: A, personaname: "Ann", avatarfull: "https://a/a_full.jpg" }] },
    });
  });
  const env = { DB: d1.d1, STEAM_API_KEY: "k", INGEST_TOKEN: "tok" };
  const ctx = { waitUntil() {}, passThroughOnException() {} };

  const ing = await worker.fetch(
    new Request("https://w.test/v1/ingest", {
      method: "POST",
      headers: { authorization: "Bearer tok" },
      body: JSON.stringify({ players: [{ id: A, minutes: 3 }], staff: [{ id: A, group: "superadmin" }] }),
    }),
    env,
    ctx,
  );
  assert.equal(ing.status, 204);

  const staff = await (await worker.fetch(new Request("https://w.test/v1/staff"), env, ctx)).json();
  assert.deepEqual(staff, { staff: [{ id: A, group: "superadmin", name: "Ann", avatar: "https://a/a_full.jpg" }] });
  assert.equal(calls.length, 1);

  const act = await (await worker.fetch(new Request(`https://w.test/v1/activity/${A}`), env, ctx)).json();
  assert.equal(act.totalMinutes, 3);
});

test("worker entry uses caches.default when present", async (t) => {
  const d1 = createTestD1();
  const puts = [];
  globalThis.caches = { default: { match: async () => undefined, put: async (k) => puts.push(String(k.url ?? k)) } };
  t.after(() => delete globalThis.caches);
  t.mock.method(globalThis, "fetch", async () => Response.json({ response: { players: [] } }));
  const res = await worker.fetch(
    new Request("https://w.test/v1/profiles?ids=76561198000000055"),
    { DB: d1.d1, STEAM_API_KEY: "k" },
    {},
  );
  assert.equal(res.status, 200);
  assert.equal(puts.length, 1);
  assert.ok(!puts[0].includes("k="), "cache key holds no key");
});
