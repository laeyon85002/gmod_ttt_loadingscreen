// Spec 005 through the whole app with fakes: roles in the ingest, stored state in meta, GET /v1/roles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setup, json, A, B } from "./helpers/setup.js";
import { MAX_ROLES, MAX_ROLE_LABEL_CHARS, MAX_MODE_CHARS, MAX_BODY_BYTES } from "../src/core/limits.js";

const SEC = 1000;

const EXAMPLE = {
  mode: "TTT2",
  list: [
    { name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [245, 48, 155] },
    { name: "serialkiller", team: "serialkillers", color: [49, 105, 109] },
    { name: "innocent", team: "innocents", de: "Unschuldiger", en: "Innocent", color: [80, 173, 59] },
  ],
};
const SORTED = [EXAMPLE.list[2], EXAMPLE.list[0], EXAMPLE.list[1]];

const entry = (over = {}) => ({ name: "jester", team: "jesters", de: "Narr", en: "Jester", color: [245, 48, 155], ...over });
const one = (over) => ({ roles: { mode: "TTT2", list: [entry(over)] } });
const LABEL_32 = "Ä".repeat(16) + "😀".repeat(16);

function rows(s, sql) {
  return s.t.db.prepare(sql).all().map((r) => ({ ...r }));
}
const storedRoles = (s) => rows(s, "SELECT value FROM meta WHERE key = 'roles'");
// A fresh view of /v1/roles past the 15 s answer cache.
async function rolesNow(s) {
  s.clock.advance(15 * SEC);
  return json(await s.get("/v1/roles"));
}
function largest() {
  const list = Array.from({ length: MAX_ROLES }, (_, i) => ({
    name: String(i).padStart(2, "0") + "n".repeat(30),
    team: String(i).padStart(2, "0") + "t".repeat(30),
    de: LABEL_32,
    en: LABEL_32,
    color: [i, 255 - i, 128],
  }));
  return { roles: { mode: "M".repeat(MAX_MODE_CHARS), list } };
}

// ---- ingest ----

test("valid list -> 204; /v1/roles returns it under `roles`, sorted by name", async () => {
  const s = setup();
  assert.equal((await s.ingest({ roles: EXAMPLE })).status, 204);
  const res = await s.get("/v1/roles");
  assert.equal(res.status, 200);
  const body = await json(res);
  assert.deepEqual(body, { mode: "TTT2", roles: SORTED });
  assert.equal("list" in body, false);
});

test("each limit just inside answers 204, just outside 400", async () => {
  const s = setup();
  const many = (n) => ({ roles: { mode: "TTT2", list: Array.from({ length: n }, (_, i) => entry({ name: "r" + i })) } });
  const cases = [
    [many(MAX_ROLES), many(MAX_ROLES + 1)],
    [one({ name: "a".repeat(32) }), one({ name: "a".repeat(33) })],
    [one({ team: "t".repeat(32) }), one({ team: "t".repeat(33) })],
    [one({ de: LABEL_32 }), one({ de: LABEL_32 + "ü" })],
    [one({ en: LABEL_32 }), one({ en: LABEL_32 + "ü" })],
    [{ roles: { ...EXAMPLE, mode: "M".repeat(MAX_MODE_CHARS) } }, { roles: { ...EXAMPLE, mode: "M".repeat(MAX_MODE_CHARS + 1) } }],
  ];
  assert.equal(LABEL_32.length, 48, "emoji count as one code point each");
  assert.equal(MAX_ROLE_LABEL_CHARS, 32);
  for (const [inside, outside] of cases) {
    assert.equal((await s.ingest(inside)).status, 204, JSON.stringify(inside).slice(0, 100));
    assert.equal((await s.ingest(outside)).status, 400, JSON.stringify(outside).slice(0, 100));
  }
});

test("broken colors, foreign characters, bad teams, duplicates and wrong shapes answer 400", async () => {
  const s = setup();
  const invalid = [
    ...[[1, 2], [1, 2, 3, 4], [256, 0, 0], [-1, 0, 0], [1.5, 0, 0], ["255", 0, 0], [null, 0, 0], null, { r: 1, g: 2, b: 3 }].map((color) =>
      one({ color }),
    ),
    ...["Jester", "a-b", "a.b", "a b", "jäster"].flatMap((v) => [one({ name: v }), one({ team: v })]),
    ...["a\u0001", "a\u007f", "a\u0085", "a‮", "   "].map((de) => one({ de })),
    ...["", 5, null].map((team) => one({ team })),
    { roles: { mode: "TTT2", list: [entry(), entry({ de: "Anders" })] } },
    { roles: [] },
    { roles: null },
    { roles: "TTT2" },
    { roles: {} },
    { roles: { mode: "TTT2", roles: [entry()] } },
    { roles: { list: [entry()] } },
    { roles: { mode: "", list: [entry()] } },
  ];
  for (const body of invalid) assert.equal((await s.ingest(body)).status, 400, JSON.stringify(body));
  // A lone surrogate cannot pass JSON.stringify as such; send the escaped text.
  const raw = '{"roles":{"mode":"TTT2","list":[{"name":"jester","de":"a\\ud800","color":[1,2,3]}]}}';
  assert.equal((await s.ingest(null, { raw })).status, 400);
  const bidi = '{"roles":{"mode":"TTT2","list":[{"name":"jester","en":"a\\u2066b","color":[1,2,3]}]}}';
  assert.equal((await s.ingest(null, { raw: bidi })).status, 400);
  assert.equal(s.t.stats.batches, 0);
  assert.equal(s.t.stats.reads, 0, "rejected reports read nothing");
  assert.deepEqual(storedRoles(s), []);
});

test("team missing is valid and not stored; nones and own teams are valid", async () => {
  const s = setup();
  const e = entry();
  delete e.team;
  assert.equal((await s.ingest({ roles: { mode: "TTT2", list: [e, entry({ name: "a", team: "nones" })] } })).status, 204);
  const body = await json(await s.get("/v1/roles"));
  assert.deepEqual(body.roles, [entry({ name: "a", team: "nones" }), e]);
  assert.equal("team" in body.roles[1], false);
});

test("list {} is a valid empty list", async () => {
  const s = setup();
  assert.equal((await s.ingest({ roles: { mode: "TTT2", list: {} } })).status, 204);
  assert.deepEqual(await json(await s.get("/v1/roles")), { mode: "TTT2", roles: [] });
});

test("unknown keys in roles and entries are dropped and not stored", async () => {
  const s = setup();
  await s.ingest({ roles: { mode: "TTT2", version: 2, list: [entry({ icon: "vgui/x", weight: 3 })] } });
  const [{ value }] = storedRoles(s);
  assert.doesNotMatch(value, /version|icon|weight/);
  assert.deepEqual(JSON.parse(value), { mode: "TTT2", roles: [entry()] });
});

test("an invalid roles part rejects the whole report, valid players included", async () => {
  const s = setup();
  const res = await s.ingest({ players: [{ id: A, minutes: 5 }], online: [A], roles: { mode: "TTT2", list: [entry({ color: [1, 2] })] } });
  assert.equal(res.status, 400);
  assert.deepEqual(rows(s, "SELECT * FROM players"), []);
  assert.deepEqual(rows(s, "SELECT * FROM meta"), []);
});

test("old reporter without roles (A2): 204, stored roles unchanged, roles not read", async () => {
  const s = setup();
  await s.ingest({ roles: EXAMPLE });
  const before = storedRoles(s);
  s.t.stats.reset();
  const res = await s.ingest({ players: [{ id: A, minutes: 5 }], staff: [{ id: B, group: "admin" }] });
  assert.equal(res.status, 204);
  assert.equal(s.t.stats.reads, 0, "getRoles not read");
  assert.ok(!s.t.stats.sql.some((q) => q.includes("meta")), "meta not written");
  assert.deepEqual(storedRoles(s), before);
  assert.deepEqual((await rolesNow(s)).roles, SORTED);
});

test("roles alone: 204, no minutes, no activity, one statement", async () => {
  const s = setup();
  s.t.stats.reset();
  assert.equal((await s.ingest({ roles: EXAMPLE })).status, 204);
  assert.deepEqual(rows(s, "SELECT * FROM players"), []);
  assert.deepEqual(rows(s, "SELECT * FROM activity"), []);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 1);
  assert.match(s.t.stats.sql[0], /^INSERT INTO meta \(key, value\) VALUES \('roles', \?\)/);
});

test("storing replaces the old state (A2): removed role is gone afterwards", async () => {
  const s = setup();
  await s.ingest({ roles: EXAMPLE });
  const next = { mode: "TTT2", list: [EXAMPLE.list[0], entry({ name: "vampire", team: "vampires", de: "Vampir", en: "Vampire" })] };
  assert.equal((await s.ingest({ roles: next })).status, 204);
  assert.equal(storedRoles(s).length, 1, "one row in meta");
  const body = await rolesNow(s);
  assert.deepEqual(
    body.roles.map((r) => r.name),
    ["jester", "vampire"],
  );
});

test("same list in another order writes nothing; one changed name or only a team writes one statement", async () => {
  const s = setup();
  await s.ingest({ roles: EXAMPLE });
  s.t.stats.reset();
  assert.equal((await s.ingest({ roles: { ...EXAMPLE, list: SORTED } })).status, 204);
  assert.equal(s.t.stats.batches, 0, "no statement for an equal state");
  assert.equal(s.t.stats.reads, 1, "only the stored roles were read");

  s.t.stats.reset();
  await s.ingest({ roles: { ...EXAMPLE, list: [{ ...EXAMPLE.list[0], de: "Hofnarr" }, ...EXAMPLE.list.slice(1)] } });
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 1);

  s.t.stats.reset();
  await s.ingest({ roles: { ...EXAMPLE, list: [{ ...EXAMPLE.list[0], de: "Hofnarr", team: "nones" }, ...EXAMPLE.list.slice(1)] } });
  assert.equal(s.t.stats.batches, 1, "team only");
  assert.equal(s.t.stats.lastBatch, 1);
  assert.equal(JSON.parse(storedRoles(s)[0].value).roles.find((r) => r.name === "jester").team, "nones");
});

test("equal roles with minutes: the batch carries no roles statement", async () => {
  const s = setup();
  await s.ingest({ roles: EXAMPLE });
  s.t.stats.reset();
  await s.ingest({ players: [{ id: A, minutes: 5 }], roles: EXAMPLE });
  assert.equal(s.t.stats.batches, 1);
  assert.ok(!s.t.stats.sql.some((q) => q.includes("meta")));
  assert.deepEqual(rows(s, "SELECT id, total_minutes FROM players"), [{ id: A, total_minutes: 5 }]);
});

test("largest report: 64 roles at full length, one statement with one bound value, at most 2 queries", async () => {
  const s = setup();
  const body = largest();
  const text = JSON.stringify(body);
  assert.ok(new TextEncoder().encode(text).length < MAX_BODY_BYTES);
  s.t.stats.reset();
  assert.equal((await s.ingest(null, { raw: text })).status, 204);
  assert.equal(s.t.stats.batches, 1);
  assert.equal(s.t.stats.lastBatch, 1);
  assert.equal(s.t.stats.sql[0].match(/\?/g).length, 1, "one bound value");
  assert.ok(s.t.stats.reads + s.t.stats.batches <= 2, `queries ${s.t.stats.reads + s.t.stats.batches}`);
  const answer = await json(await s.get("/v1/roles"));
  assert.equal(answer.roles.length, MAX_ROLES);
  assert.equal(answer.roles[0].de, LABEL_32);
});

// ---- GET /v1/roles (A3) ----

test("roles without a stored state: 200 with mode null and an empty list, cache and CORS headers", async () => {
  const s = setup();
  const res = await s.get("/v1/roles");
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "max-age=15");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.deepEqual(await json(res), { mode: null, roles: [] });
});

test("roles: unreadable or invalid stored values count as no state", async () => {
  for (const value of [
    "not json",
    "[]",
    '{"mode":"TTT2","list":[]}',
    '{"mode":"TTT2","roles":[{"name":"a","team":"A B","color":[0,0,0]}]}',
    '{"mode":"TTT2","roles":[{"name":"a","team":"","color":[0,0,0]}]}',
    '{"mode":"TTT2","roles":[{"name":"a","color":[0,0]}]}',
  ]) {
    const s = setup();
    s.t.db.prepare("INSERT INTO meta (key, value) VALUES ('roles', ?)").run(value);
    const res = await s.get("/v1/roles");
    assert.equal(res.status, 200);
    assert.deepEqual(await json(res), { mode: null, roles: [] }, value);
  }
});

test("roles are cached for 15 s: second call reads no D1, stored copy max-age=15", async () => {
  const s = setup();
  await s.ingest({ roles: EXAMPLE });
  s.t.stats.reset();
  await s.get("/v1/roles");
  assert.equal(s.t.stats.reads, 1, "one query for the answer");
  const stored = [...s.cache.store.entries()].find(([k]) => k.endsWith("/roles"));
  assert.ok(stored, "answer stored in the Cache API");
  assert.equal(stored[1].headers["cache-control"], "max-age=15");
  s.t.stats.reset();
  s.clock.advance(14 * SEC);
  const second = await s.get("/v1/roles");
  assert.equal(second.headers.get("cache-control"), "max-age=15");
  assert.deepEqual((await json(second)).roles, SORTED);
  assert.equal(s.t.stats.reads, 0);
  s.restartIsolate();
  await s.get("/v1/roles");
  assert.equal(s.t.stats.reads, 0, "the stored copy carries a new isolate");
  s.clock.advance(1 * SEC);
  await s.get("/v1/roles");
  assert.equal(s.t.stats.reads, 1, "expired after 15 s");
});

test("roles: a database failure answers 503 with CORS and is not cached", async () => {
  const s = setup();
  s.t.db.exec("DROP TABLE meta");
  const res = await s.get("/v1/roles");
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal([...s.cache.store.keys()].some((k) => k.endsWith("/roles")), false);
});

test("POST /v1/roles answers 405 with Allow GET", async () => {
  const s = setup();
  const res = await s.app(new Request("https://worker.test/v1/roles", { method: "POST", body: "{}" }));
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "GET");
  assert.equal((await s.get("/v1/roles/x")).status, 404);
});
