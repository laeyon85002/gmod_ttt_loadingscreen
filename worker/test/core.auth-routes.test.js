import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { tokenMatches } from "../src/core/auth.js";
import { matchRoute, allowedMethod } from "../src/core/routes.js";

test("allowedMethod names the method of a known path", () => {
  assert.equal(allowedMethod("/v1/staff"), "GET");
  assert.equal(allowedMethod("/v1/ingest"), "POST");
  assert.equal(allowedMethod("/v1/activity/x"), "GET");
  assert.equal(allowedMethod("/nope"), null);
});

function countingHash() {
  const calls = [];
  const fn = async (text) => {
    calls.push(text);
    return new Uint8Array(createHash("sha256").update(text, "utf8").digest());
  };
  return { fn, calls };
}

test("tokenMatches accepts the right token", async () => {
  const h = countingHash();
  assert.equal(await tokenMatches("s3cret-token", "s3cret-token", h.fn), true);
  assert.deepEqual(h.calls, ["s3cret-token", "s3cret-token"]);
});

test("tokenMatches rejects wrong tokens, hashing both values every time", async () => {
  for (const presented of ["s3cret-tokeN", "s3cret-token ", "s3cret", "", "x".repeat(500)]) {
    const h = countingHash();
    assert.equal(await tokenMatches(presented, "s3cret-token", h.fn), false, presented);
    assert.equal(h.calls.length, 2, "both values hashed, no early exit");
  }
});

test("tokenMatches rejects a missing token and an unconfigured server token", async () => {
  const h = countingHash();
  assert.equal(await tokenMatches(null, "s3cret-token", h.fn), false);
  assert.equal(await tokenMatches("s3cret-token", undefined, h.fn), false);
  assert.equal(await tokenMatches("", "", h.fn), false);
  assert.equal(h.calls.length, 0);
});

test("tokenMatches rejects digests of different length", async () => {
  let n = 0;
  const odd = async () => (n++ === 0 ? new Uint8Array(32) : new Uint8Array(31));
  assert.equal(await tokenMatches("a", "a", odd), false);
});

test("matchRoute maps the four endpoints", () => {
  assert.deepEqual(matchRoute("GET", "/v1/profiles"), { route: "profiles" });
  assert.deepEqual(matchRoute("GET", "/v1/activity/76561198000000001"), {
    route: "activity",
    id: "76561198000000001",
  });
  assert.deepEqual(matchRoute("GET", "/v1/activity/abc"), { route: "activity", id: "abc" });
  assert.deepEqual(matchRoute("GET", "/v1/staff"), { route: "staff" });
  assert.deepEqual(matchRoute("POST", "/v1/ingest"), { route: "ingest" });
});

test("matchRoute: unknown paths 404, wrong methods 405", () => {
  for (const p of ["/", "/v1", "/v1/", "/v1/activity", "/v1/activity/", "/v1/activity/a/b", "/v1/staff/", "/v2/staff", "/v1/profilesx"]) {
    assert.deepEqual(matchRoute("GET", p), { status: 404 }, p);
  }
  assert.deepEqual(matchRoute("POST", "/v1/profiles"), { status: 405 });
  assert.deepEqual(matchRoute("DELETE", "/v1/activity/76561198000000001"), { status: 405 });
  assert.deepEqual(matchRoute("PUT", "/v1/staff"), { status: 405 });
  assert.deepEqual(matchRoute("GET", "/v1/ingest"), { status: 405 });
  assert.deepEqual(matchRoute("OPTIONS", "/v1/ingest"), { status: 405 });
  assert.deepEqual(matchRoute("POST", "/nope"), { status: 404 });
});

test("matchRoute knows the endpoints of spec 002", () => {
  assert.deepEqual(matchRoute("GET", "/v1/facts"), { route: "facts" });
  assert.deepEqual(matchRoute("GET", "/v1/online"), { route: "online" });
  assert.deepEqual(matchRoute("GET", "/v1/maps/ttt_talsperre"), { route: "map", id: "ttt_talsperre" });
  for (const p of ["/v1/maps", "/v1/maps/", "/v1/maps/a/b", "/v1/facts/", "/v1/onlinex"]) {
    assert.deepEqual(matchRoute("GET", p), { status: 404 }, p);
  }
  assert.deepEqual(matchRoute("POST", "/v1/facts"), { status: 405 });
  assert.deepEqual(matchRoute("POST", "/v1/online"), { status: 405 });
  assert.deepEqual(matchRoute("POST", "/v1/maps/ttt_x"), { status: 405 });
  assert.equal(allowedMethod("/v1/maps/ttt_x"), "GET");
});
