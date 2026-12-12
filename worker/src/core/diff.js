// Differences between the stored state and a reported list, so only changes are written. Pure.

/** current and next id lists -> { add: ids only in next, remove: ids only in current } */
export function diffIds(current, next) {
  const had = new Set(current);
  const has = new Set(next);
  return { add: next.filter((id) => !had.has(id)), remove: current.filter((id) => !has.has(id)) };
}

/** Map key -> value, current and next -> { upsert: [[key, value]] new or changed, remove: [key] } */
export function diffMap(current, next) {
  return { upsert: changedEntries(current, next), remove: [...current.keys()].filter((k) => !next.has(k)) };
}

/** Entries of next that are new or changed; nothing is ever removed. */
export function changedEntries(current, next) {
  return [...next].filter(([k, v]) => current.get(k) !== v);
}
