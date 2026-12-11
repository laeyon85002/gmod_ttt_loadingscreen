// Remembers ids Steam did not return, for one hour, without writing to D1.
// Two layers: a Map per isolate (cheap, also where the Cache API does nothing) and the
// Cache API of the data center (survives new isolates). Cache failures are ignored.

import { PROFILE_TTL_MS } from "../core/profiles.js";

export const MISS_MEMORY_LIMIT = 5000;
const KEY_BASE = "https://loadingscreen-cache.invalid/v1/profile-miss/";

export function createMissCache({ memory, cache, now, ttlMs = PROFILE_TTL_MS }) {
  function prune(t, room) {
    for (const [id, expires] of memory) if (expires <= t) memory.delete(id);
    // Still too full: drop the oldest entries (Map keeps insertion order).
    for (const id of memory.keys()) {
      if (memory.size + room <= MISS_MEMORY_LIMIT) break;
      memory.delete(id);
    }
  }

  return {
    /** ids -> Set of ids cached as unknown */
    async lookup(ids) {
      const t = now();
      const hits = new Set();
      const rest = [];
      for (const id of ids) {
        const expires = memory.get(id);
        if (expires !== undefined && expires > t) hits.add(id);
        else rest.push(id);
      }
      if (cache && rest.length > 0) {
        await Promise.all(
          rest.map(async (id) => {
            try {
              if (await cache.match(KEY_BASE + id)) hits.add(id);
            } catch {
              // cache unavailable: treat as not cached
            }
          }),
        );
      }
      return hits;
    },

    async add(ids) {
      if (ids.length === 0) return;
      const t = now();
      for (const id of ids) memory.delete(id);
      prune(t, ids.length);
      for (const id of ids) {
        memory.set(id, t + ttlMs);
      }
      if (!cache) return;
      const maxAge = Math.floor(ttlMs / 1000);
      await Promise.all(
        ids.map(async (id) => {
          try {
            await cache.put(KEY_BASE + id, new Response("1", { headers: { "Cache-Control": `max-age=${maxAge}` } }));
          } catch {
            // cache unavailable: memory layer still holds the miss
          }
        }),
      );
    },
  };
}
