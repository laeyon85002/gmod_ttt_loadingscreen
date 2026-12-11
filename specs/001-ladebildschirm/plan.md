# Plan 001: Eigener Ladebildschirm

Spec: [`spec.md`](spec.md). Stufe L, Review vor dem Merge durch einen frischen Agenten.
Planprüfung (Opus, 2026-12-11) eingearbeitet, Liste in [`review.md`](review.md).

## Befunde vorab

- **Browser-Engine:** Der Ladebildschirm läuft seit 2025 auf fast allen Builds in CEF 86 (Chromium
  86), auf manchen Linux-Clients noch in Awesomium (altes WebKit). Für Awesomium gilt nur: Seite
  bricht nicht, Fortschritt läuft. Deshalb `site/*.js` in ES5-Syntax (var, function, keine Pfeile,
  kein `?.`/`??`, Abrufe per `XMLHttpRequest`); `core.js` exportiert für Node per
  `if (typeof module !== "undefined")`. CSS nur, was Chrome 86 kann: **kein `inset`, kein
  `aspect-ratio`, kein `:is()`/`:where()`**; geprüft per stylelint mit
  `stylelint-no-unsupported-browser-features` gegen `Chrome 86`.
- **Ladehooks** (globale Funktionen): `GameDetails(servername, serverurl, mapname, maxplayers,
  steamid, gamemode, volume, language)`, `SetFilesTotal(total)`, `SetFilesNeeded(needed)`,
  `DownloadingFile(fileName)`, `SetStatusChanged(status)`. `SetFilesTotal` fehlt beim ersten Laden
  oft (garrysmod-issues #3651). `GameDetails` kommt erst, wenn die Seite fertig geladen hat; alles,
  was vom Dienst kommt, wird deshalb erst nach `load` angefragt. In `sv_loadingurl` ersetzt GMod `%s`
  (SteamID64) und `%m` (Map).
- **Cloudflare Gratis-Stufe:** Workers 100 000 Anfragen je Tag, D1 5 Mio. gelesene und 100 000
  geschriebene Zeilen je Tag. Über dem Limit schlagen Abfragen bis 00:00 UTC fehl (kein
  Kostenrisiko; A7 deckt das ab).
- **Server-HTTP:** `HTTP()` erreicht private Adressen nur mit `-allowlocalhttp`. Das Addon wird
  deshalb gegen den deployten Worker geprüft, nicht gegen `wrangler dev`.
- **Server-Config:** `garrysmod/cfg/server.cfg` des lokalen Servers ist eine Kopie; die Fassung in
  `gmod_ttt_devsetup/server/cfg/server.cfg` wird im selben Schritt nachgezogen.
- **Team:** `data/ulib/users.txt` hält heute iTz_ElKay (superadmin) und zwei Admins. Das Addon meldet
  die Liste, die Seite zeigt sie mit Steam-Namen.
- Node 24 ist da; wrangler und stylelint kommen als devDependencies.

## Aufbau des Repos

```
site/            GitHub Pages (per Actions veröffentlicht)
  index.html     Gerüst nach Mockup B
  style.css
  core.js        reine Logik, ES5, ohne DOM: Fortschritt, Sprache, Zeitformate, Kurve, Regelwechsel, Initialen, Bildfolge
  app.js         DOM, Ladehooks, Abrufe beim Dienst, Rückfälle
  lang.js        Texte de/en (ein Schlüssel je Text)
  config.js      Slogan, Regeln, Team-Gruppen mit Rollenschlüssel, Dienst-URL, Liste der Hintergründe
  img/logo.jpg   Server-Logo
  img/bg/*.jpg   Hintergründe, 1920 px breit, JPG ~85 %
  test/          node:test für core.js und lang.js
worker/          Cloudflare Worker
  src/core/      reine Logik: Eingaben prüfen, Tag nach Europe/Berlin, Verlauf auf 28 Tage, Cache-Regel, Schlüsselvergleich
  src/adapters/  steam.js (GetPlayerSummaries), db.js (D1), cache.js (Cache API), clock.js
  src/index.js   Verdrahtung, Routen, CORS
  migrations/0001_init.sql
  test/          node:test mit Fakes, Architekturtest (core importiert keine Adapter)
  wrangler.toml  ohne Geheimnisse
addon/           Server-Addon (Symlink nach garrysmod/addons/loadingscreen_report)
  lua/autorun/server/sv_loadingscreen_report.lua
scripts/New-IngestToken.ps1
.github/workflows/pages.yml
```

Infra statt Addons: Kern sind Seite und Dienst; das Addon ist ein kleiner Server-Teil ohne Workshop,
ohne sichtbare Texte und ohne ConVars.

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau. Basis-URL `https://<worker>.workers.dev`, in `site/config.js` zunächst ein
Platzhalter, nach dem Deploy die echte URL. Der Dienst läuft unter der Custom Domain `ls.klabz.de`
(`routes` in `wrangler.toml`): Die Cache API wirkt auf `workers.dev` nicht, dort bleibt nur der
Speicher des Isolates.

- `GET /v1/profiles?ids=<id>,<id>…` (1 bis 10 SteamID64, Muster `^7656119\d{10}$`, sonst `400`)
  → `200 {"profiles": {"<id>": {"name": "…", "avatar": "https://…_full.jpg"}}}`. Unbekannte IDs
  fehlen. Je ID fragt der Dienst Steam höchstens einmal je Stunde: Treffer liegen eine Stunde im
  Isolate-Speicher und im Cache API, in D1 (`fetched_at`) nur für IDs aus `players` oder `staff`
  (Zufalls-IDs dürfen das Schreiblimit nicht aufbrauchen); Fehltreffer eine Stunde im Cache API
  (kein D1-Schreiben). Schlägt das Schreiben fehl, kommen die Steam-Daten trotzdem. IDs einer
  Anfrage, die erneuert werden müssen, gehen in **einem** GetPlayerSummaries-Aufruf.
- `GET /v1/activity/<id>` → `200 {"totalMinutes": 2520, "lastSeen": "2026-12-09", "days": [28 Zahlen, Minuten je Tag, ältester zuerst, letzter = heute in Europe/Berlin]}`;
  unbekannt: `{"totalMinutes": 0, "lastSeen": null, "days": [0 …]}`.
- `GET /v1/staff` → `200 {"staff": [{"id": "…", "group": "superadmin", "name": "…", "avatar": "…"}]}`
  in der zuletzt gemeldeten Reihenfolge; `name`/`avatar` aus dem Profil-Cache (gleiche Stunde-Regel),
  fehlen sie, nur `id` und `group`.
- `POST /v1/ingest` mit `Authorization: Bearer <token>`, höchstens 32 KB:
  `{"players": [{"id": "<SteamID64>", "minutes": 5}], "staff": [{"id": "<SteamID64>", "group": "admin"}]}`.
  `players` 0 bis 64 Einträge, Minuten 1 bis 60, doppelte IDs werden summiert (dann höchstens 120).
  `staff` fehlt oder ist eine Liste mit 0 bis 32 Einträgen, `group` `^[a-z0-9_]{1,32}$`; ist sie da,
  ersetzt sie die Team-Liste ganz. Erst alles prüfen, dann alle Schreibvorgänge in einem D1-`batch()`.
  Gebucht wird auf heute (Europe/Berlin), `lastSeen` = heute.
  Antworten: `204`; `401` ohne oder mit falschem Schlüssel; `400` bei ungültigem Inhalt; in beiden
  Fehlerfällen wird nichts geschrieben (A10). Schlüsselvergleich: beide Werte per SHA-256 hashen,
  dann Vergleich in konstanter Zeit (XOR-Schleife), im Kern testbar.
- GET-Antworten mit `Access-Control-Allow-Origin: *` und `Cache-Control: max-age=300`. Keine Antwort
  enthält Schlüssel oder Fehlerdetails von Steam. Andere Pfade/Methoden: `404`/`405`.

D1: `profiles(id PK, name, avatar, fetched_at)`, `activity(id, day, minutes, PK(id, day))`,
`players(id PK, total_minutes, last_seen)`, `staff(pos PK, id, grp)`.

## Seite

- Map und SteamID zuerst aus der URL (`?s=%s&m=%m`), danach aus `GameDetails`.
- Fortschritt (A2) in `core.js`, nach der üblichen GMod-Reihenfolge: „Retrieving“ 2 %, Workshop 3
  bis 20 % („Workshop Complete“ 20), „Sending client info“ 22, „Client info sent“ 25, FastDL-Dateien
  25 bis 85 % (kommen meist nach „Client info sent“, manchmal davor), Lua 90 bis 93. Fehlt
  `SetFilesTotal`, gilt der erste gemeldete `needed`-Wert als Gesamtzahl; `total = 0` heißt „keine
  Downloads“. Status-Texte werden ohne Groß/Klein und Satzzeichen erkannt; sie heben auf feste
  Mindestwerte. `?debug=1` listet jeden Hook-Aufruf mit Zeit unten links. Der Wert
  fällt nie zurück und ist nie NaN.
- Abrufe erst nach `load`, mit 3 s Zeitlimit. Fehler → Rückfall nach A7, ohne Meldung an den
  Spieler. Daten vom Dienst nur per `textContent` bzw. als `src` nach Prüfung auf `https://`, nie
  per `innerHTML`.
- Sprache: `language` aus `GameDetails`, vorab `navigator.language`; beginnt sie mit `de` → Deutsch,
  sonst Englisch. Slogan und Regeln bleiben Englisch.
- Team: Gruppen und Rollen aus `config.js` (`superadmin` → Gründer/Founder, `admin` → Admin); andere
  Gruppen erscheinen nicht. Leere oder fehlende Liste → Karte entfällt.
- Hintergründe: Liste in `config.js`, Startbild zufällig, Wechsel alle 8 s mit 1,5 s Überblendung
  über zwei gestapelte Ebenen; das nächste Bild wird vorab geladen, erst dann überblendet. Das erste
  Bild steht im CSS, damit kein schwarzer Moment entsteht. Links abgedunkelt wie im Mockup.
- Vorschau ohne GMod: `?demo=1` spielt die Hooks mit Beispieldaten ab, ohne Dienst.
- Gestaltung nach `mockups/b-map-buehne.html` (ohne `inset`); Maße in `vw`/`vh`, lesbar in 16:9,
  16:10 und 5:4.

## Server-Addon

- Nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte.
- Konfiguration aus `garrysmod/data/loadingscreen/config.json` (`{"url": "…", "token": "…"}`), nie im
  Repo; fehlt oder ist sie ungültig, tut das Addon nichts und schreibt eine Zeile ins Server-Log.
- Zählt je Mensch (keine Bots) ab `PlayerInitialSpawn` bis `PlayerDisconnected`. Alle 5 Minuten
  meldet es volle Minuten, der Rest bleibt je Spieler stehen. Beim Verlassen kommt die Zeit seit der
  letzten Meldung in den Puffer. Schlägt eine Meldung fehl, bleibt sie im Puffer (je Spieler auf 60
  Minuten gedeckelt). In `ShutDown` (auch bei jedem Mapwechsel) schreibt es Puffer und angefangene
  Zeiten nach `data/loadingscreen/pending.json` und schickt sie nach dem nächsten Start mit. Format
  ist eine Liste `[{"id": "<SteamID64>", "minutes": n}]`: `util.JSONToTable` macht aus Schlüsseln
  Zahlen, eine SteamID64 als Schlüssel verlöre Stellen. Die Datei wird erst nach dem Einlesen gelöscht.
- In `InitPostEntity` (also je Map einmal, nach dem ersten Tick) meldet es die Team-Liste aus
  `ULib.ucl.users` (nur Gruppen aus `STAFF_GROUPS`: `superadmin`, `admin`; SteamID per
  `util.SteamIDTo64`).

## Rollout (Reihenfolge, wer)

1. Claude: Repo lokal, Tests grün, `?demo=1` geprüft, Vorschaubilder.
2. Leon (nach Rückfrage): GitHub-Repo `gmod_ttt_loadingscreen` öffentlich anlegen, Push freigeben,
   Pages auf „GitHub Actions“ stellen.
3. Leon: Cloudflare-Konto, `npx wrangler login`; Claude: `wrangler d1 create`, Migration, Deploy,
   Worker-URL in `site/config.js`.
4. Leon: Steam-Web-API-Schlüssel holen, `npx wrangler secret put STEAM_API_KEY` selbst eingeben,
   `scripts/New-IngestToken.ps1 -ServerData <Pfad> -WorkerUrl https://ls.klabz.de` selbst starten.
5. Claude: Addon-Symlink anlegen (auch in `gmod_ttt_devsetup/setup-symlinks.ps1`), `sv_loadingurl` in
   der lokalen `server.cfg` und in `gmod_ttt_devsetup` umstellen auf
   `https://laeyon85002.github.io/gmod_ttt_loadingscreen/?s=%s&m=%m`.
6. Leon: Verbinden mit dem lokalen Server, Abnahme (A12).

## Prüfung

- `site/`: `node --test site/test` (Fortschritt mit und ohne `SetFilesTotal`, `total = 0`, nie
  rückwärts, nie NaN; Sprache; Formate; Kurve; Regelwechsel; Bildfolge; de und en mit denselben
  Schlüsseln und ohne leere Werte); Abdeckung `core.js` ≥ 95 %. stylelint gegen Chrome 86. Ein Test
  sucht in `site/*.js` nach ES6-Syntax (`=>`, `let`, `const`, `` ` ``, `?.`, `??`). Vorschaubilder
  von `?demo=1` in 1920×1080 und 1280×1024.
- `worker/`: `node --test --experimental-test-coverage` mit Fakes; Kern ≥ 95 %, gesamt ≥ 80 %;
  Architekturtest; Fälle aus der Schnittstelle (Prüfung vor Schreiben, 401/400 ohne Schreiben,
  Summieren doppelter IDs, Steam höchstens einmal je Stunde je ID auch für Fehltreffer, Tag über
  Mitternacht und Zeitumstellung). Lauf gegen `wrangler dev` mit lokaler D1.
- CI: Tests, stylelint und eine Prüfung, dass weder `.dev.vars` noch etwas wie ein Schlüssel
  (Name mit Wert aus 32 Hex-Zeichen, 32-stelliger Hex-Wert) eingecheckt ist, als
  `scripts/check-secrets.sh` (lokal gleich aufrufbar). Pages bekommt nur Laufzeitdateien
  (`scripts/collect-site.sh`).
- `addon/`: glualint; nach dem Deploy Lauf auf dem lokalen Test-Server: Minuten und Team kommen an,
  ohne Config passiert nichts, `pending.json` überlebt einen Mapwechsel.
- Rauchtest je Merge: `?demo=1` lädt ohne Konsolenfehler; `GET /v1/activity/<id>` antwortet.
