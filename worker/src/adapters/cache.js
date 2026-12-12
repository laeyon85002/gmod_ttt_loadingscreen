// Short-lived lookups that must not write to D1, kept for one hour, and finished answers:
//   createMissCache    ids Steam did not return
//   createProfileCache profiles of ids that are neither players, staff nor online (A11: random ids
//                      must not use up the daily D1 write limit)
//   createAnswerCache  JSON answers of /v1/facts (600 s) and /v1/online (15 s), spec 002, and
//                      /v1/roles (15 s), spec 005
// Two layers: a Map per isolate (cheap, also where the Cache API does nothing, e.g. on
// workers.dev) and the Cache API of the data center (survives new isolates; works on the
// custom domain ls.klabz.de). Cache failures are ignored.

import { PROFILE_TTL_MS } from "../core/profiles.js";

export const MISS_MEMORY_LIMIT = 5000;
export const PROFILE_MEMORY_LIMIT = 5000;
const KEY_BASE = "https://loadingscreen-cache.invalid/v1/profile-miss/";
const PROFILE_KEY_BASE = "https://loadingscreen-cache.invalid/v1/profile/";

// memory: Map id -> value with `expires`; drops expired, then the oldest entries until `room` fits.
function pruneMemory(memory, limit, t, room, expiresOf) {
  for (const [id, v] of memory) if (expiresOf(v) <= t) memory.delete(id);
  // Still too full: drop the oldest entries (Map keeps insertion order).
  for (const id of memory.keys()) {
    if (memory.size + room <= limit) break;
    memory.delete(id);
  }
}

export function createMissCache({ memory, cache, now, ttlMs = PROFILE_TTL_MS }) {
  const prune = (t, room) => pruneMemory(memory, MISS_MEMORY_LIMIT, t, room, (expires) => expires);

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

const ANSWER_KEY_BASE = "https://loadingscreen-cache.invalid/v1/answer/";
// Expiry (epoch ms) stored with the copy, so a new isolate's memory copy ends with the original.
const EXPIRES_HEADER = "x-expires-at";

/**
 * Finished JSON answers with their own lifetime (spec 002): /v1/facts 600 s, /v1/online 15 s.
 * memory: Map name -> { text, expires }; only a handful of fixed names, so no size limit.
 */
export function createAnswerCache({ memory, cache, now }) {
  return {
    /** name -> JSON text, or null when not cached or expired */
    async get(name) {
      const t = now();
      const m = memory.get(name);
      if (m && m.expires > t) return m.text;
      if (!cache) return null;
      try {
        const res = await cache.match(ANSWER_KEY_BASE + name);
        if (!res) return null;
        const expires = Number(res.headers.get(EXPIRES_HEADER));
        if (!(expires > t)) return null;
        const text = await res.text();
        memory.set(name, { text, expires });
        return text;
      } catch {
        return null; // cache unavailable or entry unreadable: compute anew
      }
    },

    async put(name, text, maxAgeSeconds) {
      const expires = now() + maxAgeSeconds * 1000;
      memory.set(name, { text, expires });
      if (!cache) return;
      try {
        await cache.put(
          ANSWER_KEY_BASE + name,
          new Response(text, {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": `max-age=${maxAgeSeconds}`,
              [EXPIRES_HEADER]: String(expires),
            },
          }),
        );
      } catch {
        // cache unavailable: the memory copy still serves this isolate
      }
    },
  };
}

function isProfileRow(r, id) {
  return (
    r !== null &&
    typeof r === "object" &&
    r.id === id &&
    typeof r.name === "string" &&
    (r.avatar === null || typeof r.avatar === "string") &&
    Number.isFinite(r.fetched_at)
  );
}

export function createProfileCache({ memory, cache, now, ttlMs = PROFILE_TTL_MS }) {
  const expiresOf = (row) => row.fetched_at + ttlMs;

  return {
    /** ids -> Map id -> { id, name, avatar, fetched_at } for rows younger than the TTL */
    async lookup(ids) {
      const t = now();
      const hits = new Map();
      const rest = [];
      for (const id of ids) {
        const row = memory.get(id);
        if (row && expiresOf(row) > t) hits.set(id, row);
        else rest.push(id);
      }
      if (cache && rest.length > 0) {
        await Promise.all(
          rest.map(async (id) => {
            try {
              const res = await cache.match(PROFILE_KEY_BASE + id);
              if (!res) return;
              const row = await res.json();
              if (isProfileRow(row, id) && expiresOf(row) > t) hits.set(id, row);
            } catch {
              // cache unavailable or entry unreadable: treat as not cached
            }
          }),
        );
      }
      return hits;
    },

    /** rows [{ id, name, avatar, fetched_at }] */
    async add(rows) {
      if (rows.length === 0) return;
      const t = now();
      for (const r of rows) memory.delete(r.id);
      pruneMemory(memory, PROFILE_MEMORY_LIMIT, t, rows.length, expiresOf);
      for (const r of rows) memory.set(r.id, r);
      if (!cache) return;
      await Promise.all(
        rows.map(async (r) => {
          const maxAge = Math.floor((expiresOf(r) - t) / 1000);
          if (maxAge <= 0) return;
          try {
            await cache.put(
              PROFILE_KEY_BASE + r.id,
              new Response(JSON.stringify(r), {
                headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${maxAge}` },
              }),
            );
          } catch {
            // cache unavailable: memory layer still holds the profile
          }
        }),
      );
    },
  };
}
