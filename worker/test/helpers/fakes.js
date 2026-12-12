// Test doubles: a D1 database on node:sqlite, a Cache API store, a Steam endpoint, a clock.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const MIGRATIONS = [
  new URL("../../migrations/0001_init.sql", import.meta.url),
  new URL("../../migrations/0002_facts_online_maps.sql", import.meta.url),
];
export const TABLES = ["profiles", "activity", "players", "staff", "weapon_hits", "map_minutes", "online", "maps", "weapons", "meta"];

export function createTestD1({ migrations = MIGRATIONS.length } = {}) {
  const db = new DatabaseSync(":memory:");
  for (const m of MIGRATIONS.slice(0, migrations)) db.exec(readFileSync(m, "utf8"));
  // runs: statements written; reads: queries answered; lastBatch: statements of the latest batch.
  const stats = { batches: 0, runs: 0, reads: 0, lastBatch: 0, sql: [] };

  const plain = (r) => (r == null ? r : { ...r });

  class Stmt {
    constructor(sql, args = []) {
      this.sql = sql;
      this.args = args;
    }
    bind(...args) {
      return new Stmt(this.sql, args);
    }
    async all() {
      stats.reads++;
      return { success: true, results: db.prepare(this.sql).all(...this.args).map(plain) };
    }
    async first() {
      stats.reads++;
      return plain(db.prepare(this.sql).get(...this.args)) ?? null;
    }
    async run() {
      stats.runs++;
      stats.sql.push(this.sql);
      const r = db.prepare(this.sql).run(...this.args);
      return { success: true, meta: { changes: Number(r.changes) } };
    }
  }

  const d1 = {
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      stats.batches++;
      stats.lastBatch = stmts.length;
      db.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };

  // All rows of a table, ordered by every column (deterministic for any key).
  const rowsOf = (t) => {
    const n = db.prepare(`SELECT COUNT(*) AS n FROM pragma_table_info(?)`).get(t).n;
    const order = Array.from({ length: n }, (_, i) => i + 1).join(", ");
    return db.prepare(`SELECT * FROM ${t} ORDER BY ${order}`).all().map(plain);
  };

  const dump = () =>
    JSON.stringify(
      TABLES.map((t) => rowsOf(t)),
    );
  // Same as dump, without meta (online_at changes on every online report).
  const dumpData = () =>
    JSON.stringify(
      TABLES.filter((t) => t !== "meta").map((t) => rowsOf(t)),
    );
  stats.reset = () => {
    stats.batches = 0;
    stats.runs = 0;
    stats.reads = 0;
    stats.lastBatch = 0;
    stats.sql = [];
  };

  return { d1, db, stats, dump, dumpData };
}

export function createClock(iso) {
  let t = Date.parse(iso);
  return {
    now: () => t,
    set: (s) => {
      t = Date.parse(s);
    },
    advance: (ms) => {
      t += ms;
    },
  };
}

// Mimics caches.default: entries expire after the max-age given in Cache-Control.
export function createFakeCache(clock) {
  const store = new Map();
  const ops = { match: 0, put: 0 };
  return {
    ops,
    store,
    async match(key) {
      ops.match++;
      const url = typeof key === "string" ? key : key.url;
      const e = store.get(url);
      if (!e || e.expires <= clock.now()) return undefined;
      return new Response(e.body, { headers: e.headers });
    },
    async put(key, response) {
      ops.put++;
      const url = typeof key === "string" ? key : key.url;
      const cc = response.headers.get("cache-control") || "";
      const m = /max-age=(\d+)/.exec(cc);
      const ttl = m ? Number(m[1]) * 1000 : 0;
      store.set(url, {
        body: await response.text(),
        headers: Object.fromEntries(response.headers),
        expires: clock.now() + ttl,
      });
    },
  };
}

// Fake GetPlayerSummaries. `known` maps SteamID64 to { name, avatar }.
export function createFakeSteam(known = {}) {
  const calls = [];
  let mode = "ok";
  const fetchFn = async (url, init) => {
    const u = new URL(url);
    calls.push({ url: u, init });
    if (mode === "throw") throw new Error("network down " + u.searchParams.get("key"));
    if (mode === "403") return new Response("<html>Forbidden key=" + u.searchParams.get("key") + "</html>", { status: 403 });
    if (mode === "garbage") return new Response("{not json", { status: 200 });
    const ids = (u.searchParams.get("steamids") || "").split(",");
    const players = ids
      .filter((id) => known[id])
      .map((id) => ({ steamid: id, personaname: known[id].name, avatarfull: known[id].avatar }));
    return Response.json({ response: { players } });
  };
  return {
    fetchFn,
    calls,
    known,
    setMode: (m) => {
      mode = m;
    },
  };
}
