# Aufgaben 001: Eigener Ladebildschirm

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“. Tests vor der Umsetzung. Befehle, auf die sich andere
Pakete verlassen: `cd site && npm ci && npm test` (inkl. stylelint), `cd worker && npm ci && npm test`.

## Paket W: Dienst (`worker/`)

- W1 Tests zuerst: Ingest-Prüfung (gültig, > 32 KB, falsche ID, Minuten außerhalb 1–60, > 64 Spieler, doppelte IDs summiert, `staff` gültig/ungültig/fehlend, ungültig → nichts geschrieben), Schlüssel (fehlt, falsch, richtig; konstante Zeit per SHA-256 + XOR), Tag nach Europe/Berlin über Mitternacht und Zeitumstellung, Verlauf 28 Tage mit Lücken, Profil-Regel (Treffer < 1 h nicht erneuern, Fehltreffer 1 h im Cache, ein Steam-Aufruf je Anfrage), Staff mit und ohne Profil, CORS/Cache-Header, 404/405, Architekturtest.
- W2 Kern umsetzen bis grün; Abdeckung Kern ≥ 95 %, gesamt ≥ 80 % (Schwelle im `npm test`).
- W3 Adapter Steam, D1 (`batch()`), Cache API; Routen; Migration; `wrangler.toml` ohne Geheimnisse; `package.json` mit wrangler als devDependency.
- W4 Lauf gegen `wrangler dev` mit lokaler D1 und `.dev.vars` (Test-Schlüssel, nie committen): Ingest mit/ohne Schlüssel, Aktivität, Staff, Profile ohne gültigen Steam-Schlüssel (leer, kein Absturz).

## Paket S: Seite (`site/`)

- S1 Tests zuerst für `core.js` und `lang.js`: Fortschritt (mit/ohne `SetFilesTotal`, `total = 0`, Status-Stufen, nie rückwärts, nie NaN), Sprache, Minuten/Stunden-Text, „zuletzt vor …“, Kurvenpfad aus 28 Werten, Regelwechsel, Initialen, Bildfolge, de/en gleiche Schlüssel ohne leere Werte, ES6-Syntax-Suche in `site/*.js`.
- S2 `core.js`, `lang.js`, `config.js` (Dienst-URL als Platzhalter, Hintergrundliste aus `img/bg/`) bis grün.
- S3 `index.html`, `style.css`, `app.js` nach Mockup B; Abrufe nach `load`; Rückfälle A7; nur `textContent`; `?demo=1`; stylelint gegen Chrome 86.
- S4 Vorschaubilder 1920×1080 und 1280×1024 mit `?demo=1`, einmal mit erreichbarem Fake-Dienst, einmal ohne.

## Paket A: Server-Addon und Skripte (`addon/`, `scripts/`, `.github/`)

- A1 `sv_loadingscreen_report.lua` nach Plan; glualint sauber.
- A2 `scripts/New-IngestToken.ps1 -ServerData <Pfad>`: Schlüssel 32 Byte zufällig, Base64url; schreibt `<Pfad>/loadingscreen/config.json` UTF-8 ohne BOM; ruft `npx wrangler secret put INGEST_TOKEN` in `worker/` mit dem Schlüssel über stdin; gibt den Schlüssel nie aus.
- A3 `.github/workflows/pages.yml`: Tests `site/` und `worker/` (Befehle oben), Geheimnis-Prüfung, dann Pages-Deploy von `site/`.

## Danach (Orchestrator)

- Hintergründe nach Leons Auswahl nach `site/img/bg/` (1920 px, JPG ~85 %), Logo nach `site/img/logo.jpg`.
- Review (Opus, frisch), Befunde in `review.md`.
- Rollout nach Plan, Schritte 2 bis 6.
- Nachweis Code-Befund 1 (nach Deploy, Test-Server): `pending.json` im alten Format (SteamID64 als Schlüssel) und im neuen (Liste) mit einer echten SteamID64 hinlegen, Server starten, in D1 die ID stellengenau und die Minuten prüfen. Alte Form vor der Korrektur hätte Minuten verloren.
