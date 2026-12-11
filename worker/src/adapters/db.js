// D1 adapter. All SQL lives here; values are always bound, never interpolated.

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
     * Stores profiles only for ids that are players or staff (A11): requests with random ids
     * must not use up the daily D1 write limit. Rows of other ids write nothing.
     */
    async upsertProfiles(rows) {
      if (rows.length === 0) return;
      const stmt = d1.prepare(
        "INSERT INTO profiles (id, name, avatar, fetched_at) SELECT ?1, ?2, ?3, ?4 " +
          "WHERE EXISTS (SELECT 1 FROM players WHERE id = ?1) OR EXISTS (SELECT 1 FROM staff WHERE id = ?1) " +
          "ON CONFLICT(id) DO UPDATE SET name = excluded.name, avatar = excluded.avatar, fetched_at = excluded.fetched_at",
      );
      await d1.batch(rows.map((r) => stmt.bind(r.id, r.name, r.avatar, r.fetched_at)));
    },

    /** -> { total_minutes, last_seen } or null */
    async getPlayer(id) {
      const row = await d1.prepare("SELECT total_minutes, last_seen FROM players WHERE id = ?").bind(id).first();
      return row ? { total_minutes: row.total_minutes, last_seen: row.last_seen } : null;
    },

    /** -> [{ day, minutes }] from `fromDay` on */
    async getActivity(id, fromDay) {
      const { results } = await d1
        .prepare("SELECT day, minutes FROM activity WHERE id = ? AND day >= ? ORDER BY day")
        .bind(id, fromDay)
        .all();
      return results.map((r) => ({ day: r.day, minutes: r.minutes }));
    },

    /** -> [{ id, grp }] in reported order */
    async getStaff() {
      const { results } = await d1.prepare("SELECT id, grp FROM staff ORDER BY pos").all();
      return results.map((r) => ({ id: r.id, grp: r.grp }));
    },

    /**
     * Books a validated report in one batch (D1 runs a batch as one transaction).
     * staff null keeps the current list; an array replaces it.
     */
    async applyIngest({ today, players, staff }) {
      const stmts = [];
      const act = d1.prepare(
        "INSERT INTO activity (id, day, minutes) VALUES (?, ?, ?) " +
          "ON CONFLICT(id, day) DO UPDATE SET minutes = minutes + excluded.minutes",
      );
      const tot = d1.prepare(
        "INSERT INTO players (id, total_minutes, last_seen) VALUES (?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET total_minutes = total_minutes + excluded.total_minutes, last_seen = excluded.last_seen",
      );
      for (const p of players) {
        stmts.push(act.bind(p.id, today, p.minutes));
        stmts.push(tot.bind(p.id, p.minutes, today));
      }
      if (staff) {
        stmts.push(d1.prepare("DELETE FROM staff"));
        const ins = d1.prepare("INSERT INTO staff (pos, id, grp) VALUES (?, ?, ?)");
        staff.forEach((s, i) => stmts.push(ins.bind(i, s.id, s.group)));
      }
      if (stmts.length > 0) await d1.batch(stmts);
    },
  };
}
