// Route table of the public interface (plan.md, "Schnittstelle Seite <-> Dienst <-> Server").

const ROUTES = [
  { pattern: /^\/v1\/profiles$/, method: "GET", route: "profiles" },
  { pattern: /^\/v1\/activity\/([^/]+)$/, method: "GET", route: "activity" },
  { pattern: /^\/v1\/staff$/, method: "GET", route: "staff" },
  { pattern: /^\/v1\/facts$/, method: "GET", route: "facts" },
  { pattern: /^\/v1\/online$/, method: "GET", route: "online" },
  { pattern: /^\/v1\/maps\/([^/]+)$/, method: "GET", route: "map" },
  { pattern: /^\/v1\/roles$/, method: "GET", route: "roles" },
  { pattern: /^\/v1\/ingest$/, method: "POST", route: "ingest" },
];

/** -> { route, id? } or { status: 404 | 405, allow? } */
export function matchRoute(method, pathname) {
  for (const r of ROUTES) {
    const m = r.pattern.exec(pathname);
    if (!m) continue;
    if (method !== r.method) return { status: 405 };
    return m[1] === undefined ? { route: r.route } : { route: r.route, id: m[1] };
  }
  return { status: 404 };
}

/** The method a path accepts, for the Allow header of a 405. */
export function allowedMethod(pathname) {
  const r = ROUTES.find((x) => x.pattern.test(pathname));
  return r ? r.method : null;
}
