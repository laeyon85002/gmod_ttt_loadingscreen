// D1 adapter. All SQL lives here; values are always bound, never interpolated.
// Column names come only from the fixed table in core/stats.js.
import { COLUMNS } from "../core/stats.js";

// Summands of the players row (spec 002): [report key, column].
const SUMMANDS = Object.entries(COLUMNS);
const SUMMAND_COLUMNS = SUMMANDS.map(([, c]) => c);

export function createDb(d1) {
  const placeholders = (n) => new Array(n).fill("?").join(",");

  return {
    /** ids -> Map id -> { id, name, avatar, fetched_at } */
    async getProfiles(ids) {
      if (ids.length === 0) return new Map();
      const { results } = await d1
        .prepare(`SELECT id, name, avatar, fetched_at FROM profiles WHERE id IN (${placeholders(ids.length)})`)
        .bind(...ids)
        .all();
      return new Map(results.map((r) => [r.id, r]));
    },

    /**
     * Stores profiles only for ids that are players, staff or online (A11): requests with random
     * ids must not use up the daily D1 write limit. Rows of other ids write nothing.
     */
    async upsertProfiles(rows) {
      if (rows.length === 0) return;
      const stmt = d1.prepare(
        "INSERT INTO profiles (id, name, avatar, fetched_at) SELECT ?1, ?2, ?3, ?4 " +
          "WHERE EXISTS (SELECT 1 FROM players WHERE id = ?1) OR EXISTS (SELECT 1 FROM staff WHERE id = ?1) " +
          "OR EXISTS (SELECT 1 FROM online WHERE id = ?1) " +
          "ON CONFLICT(id) DO UPDATE SET name = excluded.name, avatar = excluded.avatar, fetched_at = excluded.fetched_at",
      );
      await d1.batch(rows.map((r) => stmt.bind(r.id, r.name, r.avatar, r.fetched_at)));
    },

    /** -> { total_minutes, last_seen, <counter columns>, distance_m } or null */
    async getPlayer(id) {
      const row = await d1
        .prepare(`SELECT total_minutes, last_seen, ${SUMMAND_COLUMNS.join(", ")} FROM players WHERE id = ?`)
        .bind(id)
        .first();
      return row ? { ...row } : null;
    },

    /** -> [{ day, minutes }] from `fromDay` on */
    async getActivity(id, fromDay) {
      const { results } = await d1
        .prepare("SELECT day, minutes FROM activity WHERE id = ? AND day >= ? ORDER BY day")
        .bind(id, fromDay)
        .all();
      return results.map((r) => ({ day: r.day, minutes: r.minutes }));
    },

    /** Most hits of one player; tie -> smaller class. -> { class, hits, name|null } or null */
    async getFavoriteWeapon(id) {
      return d1
        .prepare(
          "SELECT h.class AS class, h.hits AS hits, w.name AS name FROM weapon_hits h " +
            "LEFT JOIN weapons w ON w.class = h.class WHERE h.id = ? ORDER BY h.hits DESC, h.class ASC LIMIT 1",
        )
        .bind(id)
        .first();
    },

    /** Sums over all players. -> { players, minutes, <counter columns>, distance_m } (SUMs null when empty) */
    async getTotals() {
      const sums = SUMMAND_COLUMNS.map((c) => `SUM(${c}) AS ${c}`).join(", ");
      return d1.prepare(`SELECT COUNT(*) AS players, SUM(total_minutes) AS minutes, ${sums} FROM players`).first();
    },

    /** Most hits over all players; tie -> smaller class. -> { class, hits, name|null } or null */
    async getTopWeapon() {
      return d1
        .prepare(
          "SELECT h.class AS class, SUM(h.hits) AS hits, w.name AS name FROM weapon_hits h " +
            "LEFT JOIN weapons w ON w.class = h.class GROUP BY h.class ORDER BY hits DESC, h.class ASC LIMIT 1",
        )
        .first();
    },

    /** Most player minutes in `month`; tie -> smaller name. -> { map, minutes, display_name|null } or null */
    async getTopMap(month) {
      return d1
        .prepare(
          "SELECT m.map AS map, m.minutes AS minutes, x.display_name AS display_name FROM map_minutes m " +
            "LEFT JOIN maps x ON x.name = m.map WHERE m.month = ? ORDER BY m.minutes DESC, m.map ASC LIMIT 1",
        )
        .bind(month)
        .first();
    },

    /** -> epoch ms of the last online report, or null */
    async getOnlineAt() {
      const row = await d1.prepare("SELECT value FROM meta WHERE key = 'online_at'").first();
      return row && /^\d+$/.test(row.value) ? Number(row.value) : null;
    },

    /** -> stored role list as JSON text (spec 005), or null */
    async getRoles() {
      const row = await d1.prepare("SELECT value FROM meta WHERE key = 'roles'").first();
      return row && typeof row.value === "string" ? row.value : null;
    },

    /** -> ids of the stored online list (for the diff on ingest) */
    async getOnlineIds() {
      const { results } = await d1.prepare("SELECT id FROM online").all();
      return results.map((r) => r.id);
    },

    /** -> [{ id, staff }] of the online list, staff from the staff table */
    async getOnline() {
      const { results } = await d1
        .prepare("SELECT o.id AS id, EXISTS (SELECT 1 FROM staff s WHERE s.id = o.id) AS staff FROM online o ORDER BY o.id")
        .all();
      return results.map((r) => ({ id: r.id, staff: Boolean(r.staff) }));
    },

    /** -> Map name -> display name (for the diff on ingest) */
    async getMaps() {
      const { results } = await d1.prepare("SELECT name, display_name FROM maps").all();
      return new Map(results.map((r) => [r.name, r.display_name]));
    },

    /** lower-case map name -> display name or null */
    async getMap(name) {
      const row = await d1.prepare("SELECT display_name FROM maps WHERE name = ?").bind(name).first();
      return row ? row.display_name : null;
    },

    /** classes -> Map class -> name for the known ones; one bound value however many classes. */
    async getWeaponNames(classes) {
      if (classes.length === 0) return new Map();
      const { results } = await d1
        .prepare("SELECT class, name FROM weapons WHERE class IN (SELECT value FROM json_each(?))")
        .bind(JSON.stringify(classes))
        .all();
      return new Map(results.map((r) => [r.class, r.name]));
    },

    /** -> [{ id, grp }] in reported order */
    async getStaff() {
      const { results } = await d1.prepare("SELECT id, grp FROM staff ORDER BY pos").all();
      return results.map((r) => ({ id: r.id, grp: r.grp }));
    },

    /**
     * Books a write plan (core/ingest.js planIngest) in one batch; D1 runs a batch as one
     * transaction. staff/online/maps/roles null keep the stored data. Nothing to write -> no batch.
     */
    async applyIngest({
      today,
      month,
      players = [],
      staff = null,
      weaponHits = [],
      mapMinutes = [],
      weapons = [],
      online = null,
      maps = null,
      roles = null,
    }) {
      const stmts = [];
      const act = d1.prepare(
        "INSERT INTO activity (id, day, minutes) VALUES (?, ?, ?) " +
          "ON CONFLICT(id, day) DO UPDATE SET minutes = minutes + excluded.minutes",
      );
      const tot = d1.prepare(
        `INSERT INTO players (id, total_minutes, last_seen, ${SUMMAND_COLUMNS.join(", ")}) ` +
          `VALUES (?, ?, ?, ${placeholders(SUMMANDS.length)}) ` +
          "ON CONFLICT(id) DO UPDATE SET total_minutes = total_minutes + excluded.total_minutes, " +
          "last_seen = excluded.last_seen, " +
          SUMMAND_COLUMNS.map((c) => `${c} = ${c} + excluded.${c}`).join(", "),
      );
      for (const p of players) {
        if (p.minutes > 0) stmts.push(act.bind(p.id, today, p.minutes));
        stmts.push(tot.bind(p.id, p.minutes, today, ...SUMMANDS.map(([k]) => p[k] ?? 0)));
      }
      if (staff) {
        stmts.push(d1.prepare("DELETE FROM staff"));
        const ins = d1.prepare("INSERT INTO staff (pos, id, grp) VALUES (?, ?, ?)");
        staff.forEach((s, i) => stmts.push(ins.bind(i, s.id, s.group)));
      }
      const hit = d1.prepare(
        "INSERT INTO weapon_hits (id, class, hits) VALUES (?, ?, ?) " +
          "ON CONFLICT(id, class) DO UPDATE SET hits = hits + excluded.hits",
      );
      for (const h of weaponHits) stmts.push(hit.bind(h.id, h.class, h.hits));
      const mm = d1.prepare(
        "INSERT INTO map_minutes (map, month, minutes) VALUES (?, ?, ?) " +
          "ON CONFLICT(map, month) DO UPDATE SET minutes = minutes + excluded.minutes",
      );
      for (const m of mapMinutes) stmts.push(mm.bind(m.map, month, m.minutes));
      const wpn = d1.prepare(
        "INSERT INTO weapons (class, name) VALUES (?, ?) ON CONFLICT(class) DO UPDATE SET name = excluded.name",
      );
      for (const w of weapons) stmts.push(wpn.bind(w.class, w.name));
      if (online) {
        const del = d1.prepare("DELETE FROM online WHERE id = ?");
        for (const id of online.remove) stmts.push(del.bind(id));
        const ins = d1.prepare("INSERT INTO online (id) VALUES (?) ON CONFLICT(id) DO NOTHING");
        for (const id of online.add) stmts.push(ins.bind(id));
        stmts.push(
          d1
            .prepare("INSERT INTO meta (key, value) VALUES ('online_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
            .bind(String(online.at)),
        );
      }
      if (maps) {
        const del = d1.prepare("DELETE FROM maps WHERE name = ?");
        for (const name of maps.remove) stmts.push(del.bind(name));
        const up = d1.prepare(
          "INSERT INTO maps (name, display_name) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET display_name = excluded.display_name",
        );
        for (const m of maps.upsert) stmts.push(up.bind(m.name, m.displayName));
      }
      // Spec 005: the whole role list as one canonical text, replaced as a whole.
      if (roles !== null) {
        stmts.push(
          d1
            .prepare("INSERT INTO meta (key, value) VALUES ('roles', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
            .bind(roles),
        );
      }
      if (stmts.length > 0) await d1.batch(stmts);
    },
  };
}
