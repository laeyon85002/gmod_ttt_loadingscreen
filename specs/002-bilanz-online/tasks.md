# Aufgaben 002: Unnützes Wissen, Online-Liste und Kartennamen

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“. Tests vor der Umsetzung, Commit je grünem Teilschritt.
Befehle wie in 001: `cd site && npm ci && npm test`, `cd worker && npm ci && npm test`.

## Paket W: Dienst (`worker/`) — Opus `high`

- W1 **Tests zuerst** (rot vor W2):
  - `parseIngest`: Grenze 128 KB (knapp darunter gültig, darüber `400`).
  - `stats`: gültig, leer, `{}`, fehlend, 65 Einträge, doppelte ID, Zähler −1/1 001/1,5/Text,
    `distanceM` 100 001, `weaponHits` mit 17 Einträgen, doppelter Klasse, `hits` 0 und 10 001,
    falscher Klasse; Eintrag nur aus Nullen gültig ohne Schreiben.
  - `mapMinutes`: gültig, doppelte Map summiert, 17 Einträge, Minuten 0 und 10 001, falscher Name.
  - `online`: gültig, leer, `{}`, 65 IDs, doppelte, falsche ID.
  - `maps` und `weapons`: gültig, über der Höchstzahl, doppelter Name bzw. Klasse, Name mit
    Leerzeichen oder zu lang, Anzeigename leer, nur Leerzeichen, zu lang, mit Steuerzeichen, mit
    Umlauten und Emoji (Codepoints zählen).
  - Ein ungültiger Teil macht die ganze Meldung ungültig, auch mit gültigen `players`.
  - Zusammenführen: `players` und `stats` derselben ID ergeben eine Anweisung mit allen Summanden;
    `stats` ohne Minuten legt die Zeile mit 0 Minuten an und schreibt keine `activity`.
  - `activity`-Antwort: `stats` mit allen Zählern, Lieblingswaffe nach Treffern, Gleichstand nach
    Klassenname, Name aus `weapons` oder `null`, ohne Treffer `null`, unbekannte ID mit Nullen.
  - Server-Fakten: Summen, `topMap` des laufenden Berliner Monats (Monatswechsel um Mitternacht
    Berlin, nicht UTC), `topMap` mit und ohne Anzeigenamen, `null` ohne Daten; `topWeapon`;
    Antwort 10 Minuten aus dem Cache (zweiter Aufruf liest D1 nicht).
  - Unterschiede: Online alt/neu (gleich → nur `meta`, Zugang, Abgang, alles neu, alles weg);
    Karten und Waffen (neu, geänderter Name, gelöscht, unverändert → keine Anweisung).
  - Online-Antwort: veraltet nach 15 min (14:59 frisch, 15:00 veraltet), fehlendes `online_at`;
    `count` mit IDs ohne Profil; keine `id` in der Antwort; `staff`-Markierung; Sortierung Team
    zuerst, dann Name ohne Groß/Klein.
  - Kartenname im Pfad: Muster, URL-Dekodierung, bekannt, unbekannt (`null`), `400`.
  - App mit Fakes: Cache-Köpfe (`online` 15, sonst 300); Ingest mit allen Feldern schreibt in
    **einem** `batch()`; `400`/`401` schreiben nichts (auch keine Minuten); Bestände werden nur für
    gemeldete Felder gelesen; `upsertProfiles`-SQL enthält die Bedingung für `online`; Meldung im
    Format 001 (nur `players`/`staff`) verhält sich wie bisher (B20).
  - Architekturtest: neue Kerndateien ohne Adapter-Importe.
- W2 Kern umsetzen bis grün (`stats.js`, `facts.js`, `online.js`, `names.js`, `diff.js`, Änderungen
  in `ingest.js`, `routes.js`, `activity.js`); Abdeckung Kern ≥ 95 %, gesamt ≥ 80 %.
- W3 Migration `0002_facts_online_maps.sql`; `db.js`, `cache.js`, `app.js`, `scripts/smoke.mjs`.
- W4 Lauf gegen `wrangler dev --local` mit beiden Migrationen und `.dev.vars` (nie committen):
  Ingest mit allen Feldern, Zeilen per `wrangler d1 execute DB --local` prüfen; zweite gleiche
  Online-, Karten- und Waffenmeldung schreibt nur `meta` (Zähler aus `meta.changes` bzw. der
  Ausgabe); die vier GET-Endpunkte. Ergebnis mit Messwerten in `HANDOFF.md`.

## Paket S: Seite (`site/`) — Sonnet

- S1 **Tests zuerst** (rot vor S2):
  - `mapTitle`: mit Anzeigenamen, ohne, leer, gleich ohne Groß/Klein; `mapSizeClass` nach `main`.
  - `formatNumber`: 0, 999, 1 204, 1 000 000 in de und en.
  - `buildFacts`: Beispielaktivität mit allen Zählern ergibt alle Arten; Wert 0 und gerundet unter 1
    fehlen; Einzahlform bei 1; ohne `activity` nur Server-Fakten; ohne beides leere Liste;
    `topMap` mit Anzeigenamen, ohne (technischer Name) und Monatsname de/en; ungültige Werte (Text,
    negativ, `null`) zählen 0.
  - `routePhrase`: unter 105 m leer; 140 km → „einmal von Hamburg nach Bremen und halb zurück“;
    genau eine Strecke; das Doppelte → „2 Mal …“; um die Erde.
  - `weaponLabel`: Liste der Seite vor Servername vor Klassenname; de und en.
  - `onlineView`: 7 Einträge; mehr als Stellen mit „+N“ (N = `count` − gezeigte); Einträge ohne
    Namen fallen weg; `count` 0 → `null`; `count` fehlt → Zahl der Einträge; Avatar nur `https://`.
  - Kürzen der Liste (reiner Teil): Stellen je Reihenzahl, mindestens eine Reihe.
  - `createShuffle`: mit fester `rnd` deterministisch; jede Runde enthält jeden Index genau einmal;
    über 50 Runden nie zweimal derselbe Index hintereinander; `n = 1` und `n = 0` brechen nicht.
  - `config.js`: 19 Sprüche, jeder mit nicht leerem `de` und `en`; die fünf alten wörtlich (Text im
    Test fest) und in beiden Sprachen gleich; kein Spruch doppelt; zehn Umrechnungen und acht
    Strecken mit positiven Faktoren und Texten in `lang.js`.
  - `lang.js`: de und en mit denselben Schlüsseln, keine leeren Werte (vorhandener Test); die neuen
    Schlüssel aus `plan.md` sind da, die entfallenen nicht mehr.
  - ES5-Suche läuft weiter über alle `site/*.js`.
- S2 `core.js`, `config.js`, `lang.js` bis grün; `selectStaff` und seine Tests entfernen.
- S3 `index.html`, `style.css`, `app.js` nach `mockups/b2-bilanz-online.html` und Plan: Spalte ohne
  Lücken, Kürzen der Online-Liste mit Messung und bei `resize`; Abrufe `/v1/maps/<name>`,
  `/v1/online`, `/v1/facts` nach `load`; `/v1/staff` nicht mehr abfragen; Rückfälle nach B17; nur
  `textContent`; `?demo=1` mit `state=full|partial|offline`; stylelint gegen Chrome 86.
- S4 Vorschaubilder nach `plan.md`, „Prüfung“ (sieben Bilder, 1920×1080 und 1280×720), je Bild die
  Messwerte für B16; Ablage unter `D:\Caches\runs\loadingscreen\002-vorschau`.

## Paket A: Server-Addon (`addon/`) — Sonnet

- A1 Aufteilen in `addon/lua/loadingscreen_report/` (Config, Minuten, Zähler, Strecke, Online,
  Namen), Verhalten von 001 unverändert.
- A2 Zähler: Todesarten, erster Tod, Teamkills, Treffer mit Tick-Entprellung; nur `ROUND_ACTIVE`,
  nur Menschen; Rundenphase über `gameloop.GetRoundState()` mit Rückfall auf `GetRoundState()`.
  Testschalter `countBots` in `config.json` nur, wenn Leon ihn freigibt (Plan, „Prüfung“).
- A3 Strecke: Timer 1 s, Filter nach Plan, Bezugspunkt bei Spawn und Tod zurücksetzen.
- A4 Minuten je Map; Melden mit den Minuten, Deckel, Rückgabe bei Fehlschlag,
  `pending_stats.json` in `ShutDown`/`InitPostEntity`.
- A5 Online: Entprellung 15 s, Lebenszeichen im 5-Minuten-Takt, 120 s Wartezeit nach Mapstart mit
  einem ersten Bericht auch bei leerer Liste.
- A6 Karten- und Waffennamen: lesen, filtern, Übersetzung von Sprachschlüsseln prüfen (Befund im
  Plan, Ergebnis in `HANDOFF.md`), UTF-8 reparieren, sortieren, Höchstzahl, je eine Meldung mit
  bis zu drei Versuchen.
- A7 glualint sauber. Kein TDD (keine Lua-Laufzeit); die Prüfung ist der Lauf auf dem Testserver
  nach dem Deploy (Orchestrator, siehe unten).

## Danach (Orchestrator)

- Code-Review (Opus `high`, frisch), Befunde in `review.md`; behobene Befunde mit Test und
  Gegenprobe per Rücknahme.
- Rollout nach Plan: Migration und Deploy nur mit Leons OK, Dienst vor Addon.
- Lauf auf dem lokalen Testserver nach `plan.md`, „Prüfung“, `addon/`; D1-Zeilen per
  `wrangler d1 execute DB --remote` prüfen.
- Klassenliste der Standardwaffen in `site/config.js` mit der gemeldeten Tabelle `weapons`
  abgleichen.
- `CLAUDE.md` des Repos: Verweis auf Spec 002 und die neuen Endpunkte.
- Abnahme durch Leon (B21) als Prüfpunkte nach der globalen Vorlage.
