# Plan 001: Eigener Ladebildschirm

Spec: [`spec.md`](spec.md). Stufe L, Review vor dem Merge durch einen frischen Agenten.

## Befunde vorab

- **Browser-Engine:** Der Ladebildschirm läuft seit 2025 auf fast allen Builds in CEF 86 (Chromium
  86), auf manchen Linux-Clients noch in Awesomium (Facepunch-Wiki „HTML Web Engine“, altes WebKit).
  CSS Grid und Flexbox sind erlaubt. Für Awesomium gilt nur: Seite bricht nicht, Fortschritt läuft.
  Deshalb `site/*.js` in ES5-Syntax (var, function, keine Pfeile, kein `?.`/`??`, Abrufe per
  `XMLHttpRequest`); `core.js` exportiert für Node per `if (typeof module !== "undefined")`.
- **Ladehooks** (globale Funktionen, die GMod aufruft): `GameDetails(servername, serverurl, mapname,
  maxplayers, steamid, gamemode, volume, language)`, `SetFilesTotal(total)`,
  `SetFilesNeeded(needed)`, `DownloadingFile(fileName)`, `SetStatusChanged(status)`.
  Zusätzlich ersetzt GMod in `sv_loadingurl` die Platzhalter `%s` (SteamID64) und `%m` (Map), damit
  Avatar und Map-Bild schon vor `GameDetails` laden können.
- **Cloudflare Gratis-Stufe:** Workers 100 000 Anfragen je Tag, D1 5 Mio. gelesene und 100 000
  geschriebene Zeilen je Tag, 5 GB. Seit 2026-09-01 schlagen Abfragen über dem Tageslimit fehl
  (kein Kostenrisiko, nur Ausfall bis 00:00 UTC; A7 deckt das ab).
- **Server-Config:** `garrysmod/cfg/server.cfg` des lokalen Servers ist eine Kopie, kein Symlink.
  Die Fassung in `gmod_ttt_devsetup/server/cfg/server.cfg` muss im selben Schritt nachgezogen werden.
- **Team in ULX:** `data/ulib/users.txt` kennt iTz_ElKay (superadmin, 76561198149155655) und zwei
  Admins, die heute unter anderen Namen auftreten (unskilled.Nogger 76561198143675887, Eclipse
  76561198142177237). Steam-Namen ändern sich, deshalb speichert die Seite nur SteamIDs und Rolle;
  der Name kommt live aus Steam. Welche IDs zum Team gehören, entscheidet Leon (Frage F1).
- Kein Lua-Interpreter auf dem PC; Node 24 ist da, wrangler noch nicht (kommt als devDependency).

## Aufbau des Repos

```
site/            GitHub Pages (per Actions veröffentlicht)
  index.html     Gerüst nach Mockup B
  style.css
  core.js        reine Logik, ES5, ohne DOM: Fortschritt, Sprache, Zeitformate, Kurve, Regelwechsel, Initialen
  app.js         DOM, Ladehooks, Abrufe beim Dienst, Rückfälle
  lang.js        Texte de/en (ein Schlüssel je Text)
  config.js      Slogan, Regeln, Team (SteamID + Rollenschlüssel), Dienst-URL, Map-Bilder im Repo
  img/default.jpg  Standardbild
  maps/<map>.jpg   optionale eigene Map-Bilder (Vorrang vor Workshop-Bildern)
worker/          Cloudflare Worker
  src/core/      reine Logik: Eingaben prüfen, Tag nach Europe/Berlin, Verlauf auf 28 Tage, Cache-Regel
  src/adapters/  steam.js (GetPlayerSummaries, GetPublishedFileDetails), db.js (D1), clock.js
  src/index.js   Verdrahtung, Routen, CORS
  migrations/0001_init.sql
  test/          node:test, Fakes für Steam und D1, Architekturtest (core importiert keine Adapter)
  wrangler.toml  ohne Geheimnisse
addon/           Server-Addon (Symlink nach garrysmod/addons/loadingscreen_report)
  lua/autorun/server/sv_loadingscreen_report.lua
scripts/
  New-IngestToken.ps1   erzeugt den Meldeschlüssel, schreibt die Server-Datei, ruft `wrangler secret put` (startet Leon)
.github/workflows/pages.yml   Tests von site/ und worker/, dann Pages-Deploy von site/
```

Begründung Infra statt Addons: Kern sind Seite und Dienst; das Addon ist ein kleiner Server-Teil
ohne Workshop, ohne sichtbare Texte und ohne ConVars.

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau, alle drei Pakete halten sich daran. Basis-URL `https://<worker>.workers.dev`.

- `GET /v1/profiles?ids=<id>,<id>…` (höchstens 10 SteamID64, Muster `^7656119\d{10}$`)
  → `200 {"profiles": {"<id>": {"name": "…", "avatar": "https://…full.jpg"}}}`. Unbekannte IDs fehlen.
  Profile liegen in D1 und werden höchstens einmal je Stunde je ID bei Steam erneuert (A11).
- `GET /v1/activity/<id>` → `200 {"totalMinutes": 2520, "lastSeen": "2026-12-09", "days": [28 Zahlen, Minuten je Tag, ältester zuerst, letzter = heute in Europe/Berlin]}`;
  unbekannter Spieler: `200 {"totalMinutes": 0, "lastSeen": null, "days": [0 …]}`.
- `GET /v1/mapimage/<map>` → `302` auf das Workshop-Vorschaubild oder `404`.
- `POST /v1/ingest` mit `Authorization: Bearer <token>`, höchstens 32 KB:
  `{"players": [{"id": "<SteamID64>", "minutes": 5}], "maps": [{"map": "ttt_x", "wsid": "123"}]}`.
  Minuten je Eintrag 1 bis 60, höchstens 64 Spieler und 300 Maps je Meldung. Der Dienst bucht auf
  den heutigen Tag (Europe/Berlin), setzt `lastSeen` und legt Map→Workshop-ID ab; das Vorschaubild
  holt er beim ersten Abruf von `/v1/mapimage` und hält es 7 Tage.
  Antworten: `204`; `401` bei fehlendem oder falschem Schlüssel (Vergleich in konstanter Zeit),
  `400` bei ungültigem Inhalt, ohne dass etwas geschrieben wird (A10).
- Alle GET-Antworten mit `Access-Control-Allow-Origin: *` und `Cache-Control: max-age=300`
  (Profile, Aktivität) bzw. `86400` (Map-Bild). Keine Antwort enthält Schlüssel oder Fehlerdetails von
  Steam.

D1-Tabellen: `profiles(id PK, name, avatar, fetched_at)`, `activity(id, day, minutes, PK(id, day))`,
`players(id PK, total_minutes, last_seen)`, `maps(map PK, wsid, preview_url, fetched_at)`.

## Seite

- Lädt Map und SteamID zuerst aus der URL (`?s=%s&m=%m`), überschreibt mit `GameDetails`.
- Fortschritt (A2) in `core.js`: Anteil der geladenen Dateien zählt 0 bis 80 %, die Status-Schritte
  (Workshop, Lua, „Sending client info“, „Client info sent“) heben auf feste Mindestwerte; der Wert
  fällt nie zurück. Ohne Downloads trägt allein der Status.
- Abrufe mit 3 s Zeitlimit. Fehler oder Zeitlimit → Rückfall nach A7, nichts im Log, das der Spieler
  sieht.
- Sprache: `language` aus `GameDetails` (und `navigator.language` vorab); beginnt sie mit `de` →
  Deutsch, sonst Englisch. Slogan und Regeln bleiben Englisch.
- Map-Bild: eigenes Bild aus `config.js` → `/v1/mapimage/<map>` → `img/default.jpg`; geladen über
  ein `Image`, das bei Fehler auf die nächste Stufe geht.
- Vorschau ohne GMod: `?demo=1` spielt Hooks mit Beispieldaten ab (für Mockup-Abgleich und Leons Blick
  im Browser).
- Gestaltung nach `mockups/b-map-buehne.html`; Maße in `vw`/`vh` für 16:9 und 16:10 und 4:3 lesbar.

## Server-Addon

- Nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte.
- Konfiguration aus `garrysmod/data/loadingscreen/config.json` (`{"url": "…", "token": "…"}`), die
  nie in ein Repo kommt; fehlt sie, tut das Addon nichts und schreibt eine Zeile ins Server-Log.
  Kein ConVar, weil der Schlüssel sonst über Menüs oder `FCVAR_REPLICATED` an Clients gelangen könnte
  (A9).
- Zählt je Mensch (keine Bots) Sekunden seit dem Spawn; alle 5 Minuten und bei `ShutDown` meldet es
  volle Minuten, der Rest bleibt stehen. Schlägt die Meldung fehl, wird sie beim nächsten Mal
  mitgeschickt (Minuten je Eintrag auf 60 gedeckelt, ältere Reste verfallen).
- Bei Serverstart einmal alle Maps aus `engine.GetAddons()` mit `file.Find("maps/*.bsp", addon.title)`
  als Map→Workshop-ID melden.

## Rollout (Reihenfolge, wer)

1. Claude: Repo lokal, Tests grün, `?demo=1` geprüft.
2. Leon (nach Rückfrage): GitHub-Repo `gmod_ttt_loadingscreen` öffentlich anlegen, Push freigeben,
   Pages auf „GitHub Actions“ stellen.
3. Leon: Cloudflare-Konto, `npx wrangler login`; Claude: `wrangler d1 create`, Migration, Deploy.
4. Leon: Steam-Web-API-Schlüssel holen und `npx wrangler secret put STEAM_API_KEY` selbst eingeben;
   `scripts/New-IngestToken.ps1` selbst starten.
5. Claude: Addon-Symlink anlegen (auch in `gmod_ttt_devsetup/setup-symlinks.ps1`), `sv_loadingurl` in
   der lokalen `server.cfg` und in `gmod_ttt_devsetup` umstellen auf
   `https://laeyon85002.github.io/gmod_ttt_loadingscreen/?s=%s&m=%m`.
6. Leon: Verbinden mit dem lokalen Server, Abnahme (A12).

## Prüfung

- `site/`: `node --test` für `core.js` (Fortschritt, Sprache, Formate, Kurve, Regelwechsel); Abdeckung
  `core.js` ≥ 95 %. Vorschaubild von `?demo=1` in 1920×1080 und 1280×1024.
- `worker/`: `node --test --experimental-test-coverage` mit Fakes; Kern ≥ 95 %, gesamt ≥ 80 %;
  Architekturtest. Ein Lauf gegen `wrangler dev` mit lokaler D1: Ingest mit und ohne Schlüssel,
  Profile, Aktivität, Map-Bild.
- `addon/`: glualint; Lauf auf dem lokalen Test-Server gegen `wrangler dev` (Minuten kommen an, ohne
  Config passiert nichts).
- Rauchtest je Merge: `?demo=1` lädt ohne Konsolenfehler; `GET /v1/activity/<id>` antwortet.
