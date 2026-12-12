# Aufgaben 002: Rundenbilanz, Online-Liste und Kartennamen

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“. Tests vor der Umsetzung, Commit je grünem Teilschritt.
Befehle wie in 001: `cd site && npm ci && npm test`, `cd worker && npm ci && npm test`.

## Paket W: Dienst (`worker/`) — Opus `high`

- W1 **Tests zuerst** (rot vor W2):
  - `parseIngest`: Grenze 64 KB (knapp darunter gültig, darüber `400`); `rounds` gültig, leer, `{}`,
    fehlend, 21 Runden, Runde ohne Spieler, 65 Spieler, doppelte ID in einer Runde, falsches Muster
    bei `result`/`role`/`team`, falsche ID; `online` gültig, leer, `{}`, 65 IDs, doppelte, falsche ID;
    `maps` gültig, 257 Einträge, doppelter Name, Name mit Leerzeichen oder 65 Zeichen,
    `displayName` leer, nur Leerzeichen, 65 Zeichen, mit Steuerzeichen, mit Umlauten und Emoji
    (Codepoints zählen); ein ungültiger Teil macht die ganze Meldung ungültig, auch mit gültigen
    `players`.
  - Runden-Kern: Siegerteam aus Teamname, `"timelimit"` → `"innocents"`, `"none"` und `"nones"` →
    kein Sieger; Kategorie für `innocent`/`traitor`/`detective`/`jester`/`unknown`; Detektiv gewinnt
    mit `"innocents"`; Spieler mit Team `"jesters"` gewinnt bei `"jesters"`; Summen je (ID,
    Kategorie) über mehrere Runden; `buildRounds` mit fehlenden Kategorien (Nullen).
  - Unterschiede: Online alt/neu (gleich → nichts außer `meta`, Zugang, Abgang, alles neu, alles
    weg); Karten (neu, geänderter Name, gelöscht, unverändert → keine Anweisung).
  - Online-Antwort: veraltet nach 15 min (14:59 frisch, 15:00 veraltet), fehlendes `online_at`;
    `count` mit IDs ohne Profil; keine `id` in der Antwort; `staff`-Markierung; Sortierung Team
    zuerst, dann Name ohne Groß/Klein.
  - Kartenname: Muster, URL-Dekodierung, bekannt, unbekannt (`null`), `400`.
  - App mit Fakes: `/v1/activity` enthält `rounds`; `/v1/online` mit `max-age=15`,
    `/v1/maps/<name>` mit `max-age=300`; Ingest mit allen Feldern schreibt in **einem** `batch()`;
    `400`/`401` schreiben nichts (auch keine Minuten); Online und Karten lesen den Bestand nur, wenn
    das Feld gemeldet ist; `upsertProfiles`-SQL enthält die Bedingung für `online`; Meldung im
    Format 001 (nur `players`/`staff`) verhält sich wie bisher (B17).
  - Architekturtest: neue Kerndateien ohne Adapter-Importe.
- W2 Kern umsetzen bis grün (`rounds.js`, `online.js`, `maps.js`, `diff.js`, Änderungen in
  `ingest.js`, `routes.js`, `activity.js`); Abdeckung Kern ≥ 95 %, gesamt ≥ 80 %.
- W3 Migration `0002_rounds_online_maps.sql`; `db.js` (neue Lesefunktionen, `applyIngest`,
  `upsertProfiles`), `app.js` (Routen, Cache-Köpfe), `scripts/smoke.mjs`.
- W4 Lauf gegen `wrangler dev --local` mit beiden Migrationen und `.dev.vars` (nie committen):
  Ingest mit allen Feldern, danach Zeilen per `wrangler d1 execute DB --local` prüfen; zweite
  gleiche Online-Meldung schreibt nur `meta` (Zähler `rows_written` aus der Ausgabe von `wrangler
  d1 execute` bzw. `meta.changes`); die drei GET-Endpunkte. Ergebnis mit Messwerten in
  `HANDOFF.md`.

## Paket S: Seite (`site/`) — Sonnet

- S1 **Tests zuerst** (rot vor S2):
  - `mapTitle`: mit Anzeigenamen, ohne, leer, gleich ohne Groß/Klein, `mapSizeClass` nach `main`.
  - `roundSummary`: Mockup-Zahlen (34/21, 9/6, 5/2 → 48 gespielt, 60 %; das Mockup zeigt 58 % nur
    als Beispiel), nur `other` gespielt → `null`, alles 0 → `null`, fehlende Kategorie, `won` >
    `played` gekappt, negative oder Text-Werte → 0, `null`/kein Objekt → `null`.
  - `onlineView`: 7 Einträge, mehr als `max` mit „+N“ (N = `count` − gezeigte), Einträge ohne Namen
    fallen weg, `count` 0 → `null`, `count` fehlt → Zahl der Einträge, Avatar nur mit `https://`.
  - `createShuffle`: mit fester `rnd` deterministisch; jede Runde enthält jeden Index genau einmal;
    über 50 Runden nie zweimal derselbe Index hintereinander; `n = 1` und `n = 0` brechen nicht.
  - `config.js`: 19 Sprüche, jeder mit nicht leerem `de` und `en`; die fünf alten wörtlich (Text im
    Test fest) und in beiden Sprachen gleich; kein Spruch doppelt.
  - `lang.js`: de und en mit denselben Schlüsseln, keine leeren Werte (vorhandener Test); die neuen
    Schlüssel aus `plan.md` sind da, die entfallenen nicht mehr.
  - ES5-Suche läuft weiter über alle `site/*.js`.
- S2 `core.js`, `config.js`, `lang.js` bis grün; `selectStaff` und seine Tests entfernen.
- S3 `index.html`, `style.css`, `app.js` nach `mockups/b2-bilanz-online.html` und Plan; Abrufe
  `/v1/maps/<name>` und `/v1/online` nach `load`; `/v1/staff` nicht mehr abfragen; Rückfälle nach
  B14; nur `textContent`; `?demo=1` mit Beispieldaten; stylelint gegen Chrome 86.
- S4 Vorschaubilder `?demo=1` in 1920×1080 und 1280×1024, je `lang=de` und `lang=en`, mit
  Fake-Dienst und ohne Dienst; je Bild ein Messwert (z. B. sichtbare Karten, Höhe der Seitenleiste
  in px gegen Fensterhöhe), Ablage unter `D:\Caches\runs\loadingscreen\002-vorschau`.

## Paket A: Server-Addon (`addon/`) — Sonnet

- A1 `minHumans` aus `config.json` (Standard 2, ungültig → 2 mit Logzeile).
- A2 Runden: `TTTEndRound`, Ergebnis-Umsetzung, Spielerliste, Namensprüfung, Puffer (20 Runden),
  Senden sofort und im 5-Minuten-Takt, `pending_rounds.json` in `ShutDown`/`InitPostEntity`.
- A3 Online: Entprellung 15 s, Lebenszeichen im 5-Minuten-Takt, 120 s Wartezeit nach Mapstart mit
  einem ersten Bericht auch bei leerer Liste.
- A4 Kartennamen: `maps.json` lesen, filtern, UTF-8 reparieren, sortieren, höchstens 256, eigene
  Meldung mit bis zu drei Versuchen.
- A5 glualint sauber. Kein TDD (keine Lua-Laufzeit); die Prüfung ist der Lauf auf dem Testserver
  nach dem Deploy (Orchestrator, siehe unten).

## Danach (Orchestrator)

- Code-Review (Opus `high`, frisch), Befunde in `review.md`; behobene Befunde mit Test und
  Gegenprobe per Rücknahme.
- Rollout nach Plan: Migration und Deploy nur mit Leons OK, Dienst vor Addon.
- Lauf auf dem lokalen Testserver mit `minHumans: 1` nach `plan.md`, „Prüfung“, `addon/`; D1-Zeilen
  per `wrangler d1 execute DB --remote` prüfen, danach `minHumans` wieder entfernen.
- `CLAUDE.md` des Repos: Verweis auf Spec 002, neue Endpunkte und `minHumans`.
- Abnahme durch Leon (B18) als Prüfpunkte nach der globalen Vorlage.
