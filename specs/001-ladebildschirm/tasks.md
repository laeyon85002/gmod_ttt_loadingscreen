# Aufgaben 001: Eigener Ladebildschirm

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“. Tests vor der Umsetzung.

## Paket W: Dienst (`worker/`)

- W1 Tests zuerst: Eingabeprüfung Ingest (gültig, zu groß, falsche ID, Minuten außerhalb 1–60, zu viele Einträge), Tag nach Europe/Berlin über Mitternacht und Zeitumstellung, Verlauf 28 Tage mit Lücken, Cache-Regel Profil (< 1 h nicht erneuern), Schlüsselvergleich, Architekturtest.
- W2 Kern umsetzen bis grün.
- W3 Adapter Steam und D1, Routen, CORS, Migration, `wrangler.toml` ohne Geheimnisse.
- W4 Lauf gegen `wrangler dev` mit lokaler D1 (Steam per Fake-Schlüssel nicht erreichbar → Profile leer, kein Absturz).

## Paket S: Seite (`site/`)

- S1 Tests zuerst für `core.js`: Fortschritt (Dateien, Status-Stufen, nie rückwärts, ohne Downloads), Sprache, Minuten/Stunden-Text, „zuletzt vor …“, Kurvenpfad aus 28 Werten, Regelwechsel, Initialen.
- S2 `core.js`, `lang.js`, `config.js` umsetzen bis grün.
- S3 `index.html`, `style.css`, `app.js` nach Mockup B; Rückfälle A7; `?demo=1`.
- S4 Vorschaubilder 1920×1080 und 1280×1024 mit und ohne erreichbaren Dienst.

## Paket A: Server-Addon und Skripte (`addon/`, `scripts/`, `.github/`)

- A1 `sv_loadingscreen_report.lua` nach Plan; glualint sauber.
- A2 `scripts/New-IngestToken.ps1` (Schlüssel 32 Byte zufällig, Base64url; schreibt `data/loadingscreen/config.json` des lokalen Servers; ruft `npx wrangler secret put INGEST_TOKEN` mit dem Schlüssel über stdin; gibt den Schlüssel nie aus).
- A3 `.github/workflows/pages.yml`: Tests `site/` und `worker/`, dann Pages-Deploy von `site/`.

## Danach (Orchestrator)

- Review (Opus, frisch), Befunde in `review.md`.
- Rollout nach Plan, Schritte 2 bis 6.
