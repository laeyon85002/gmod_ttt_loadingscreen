# Aufgaben 002: Unnützes Wissen, Online-Liste und Kartennamen

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“, vor allem die Tabellen „Gemeinsame Grenzen“ und „Melden
und Fehler“. Tests vor der Umsetzung, Commit je grünem Teilschritt. Befehle: `cd site && npm ci &&
npm test`, `cd worker && npm ci && npm test`, neu `cd addon && npm ci && npm test`.

## Paket W: Dienst (`worker/`) — Opus `high`

- W1 **Tests zuerst** (rot vor W2):
  - Grenzen als Konstanten aus `ingest.js` exportiert; die Tests lesen sie, damit Tabelle und Code
    nicht auseinanderlaufen. Je Grenze der Tabelle ein Fall knapp innerhalb (gültig) und knapp
    außerhalb (`400`), auch 128 KB.
  - **`players` optional** (Planprüfung P3): Meldung nur mit `online`, nur mit `maps`, nur mit
    `stats`, nur mit `weapons` → `204` und kein Minuten-Schreiben; leeres Objekt `{}` → `204`
    ohne Schreiben.
  - **`{}` als leere Liste** (Planprüfung P1): `players: {}`, `stats: {}`, `weaponHits: {}`,
    `mapMinutes: {}`, `weapons: {}`, `online: {}`, `maps: {}` sind gültig; `online: {}` leert die
    Liste und setzt `online_at`; `maps: {}` leert die Kartennamen.
  - `stats`: 17 Einträge, doppelte ID, ID mit falschem Muster, Zähler −1/1 001/1,5/Text,
    `distanceM` 100 001, `weaponHits` mit 9 Einträgen, doppelter Klasse, `hits` 0 und 10 001,
    Klasse mit `-` oder `.`; Eintrag nur aus Nullen gültig ohne Schreiben.
  - `mapMinutes`: doppelte Map summiert, 17 Einträge, Minuten 0 und 10 001, falscher Name,
    Großschreibung wird klein gespeichert; `TTT_X` und `ttt_x` in einer Meldung gelten als doppelt
    (Prüfung nach dem Kleinschreiben, auch bei `maps`; Delta D6).
  - `online`: 65 IDs, doppelte, falsche ID.
  - Namen (`maps[].displayName`, `weapons[].name`): leer, nur Leerzeichen, zu lang, C0, `U+007F`,
    C1, Bidi-Steuerzeichen, einzelnes Surrogat (`\ud800` im JSON), Umlaute und Emoji (Codepoints
    zählen) (Planprüfung P19).
  - Ein ungültiger Teil macht die ganze Meldung ungültig, auch mit gültigen `players`.
  - Zusammenführen: `players` und `stats` derselben ID ergeben eine Anweisung mit allen Summanden;
    `stats` ohne Minuten legt die Zeile mit 0 Minuten an und schreibt keine `activity`.
  - `weapons`: 128 Einträge gültig, 129 → `400` (Delta D1); nur hinzufügen oder ändern, nie
    löschen; unveränderter Name → keine Anweisung.
  - `activity`-Antwort: `stats` mit allen Zählern, Lieblingswaffe nach Treffern, Gleichstand nach
    Klassenname, Name aus `weapons` oder `null`, ohne Treffer `null`, unbekannte ID mit Nullen.
  - Server-Fakten: Summen, `topMap` des laufenden Berliner Monats (Monatswechsel um Mitternacht
    Berlin, nicht UTC), `topMap` mit und ohne Anzeigenamen, `null` ohne Daten; `topWeapon`.
  - Cache: gespeicherte Kopie von `/v1/facts` mit `max-age=600`, ausgelieferte Antwort mit
    `max-age=300`; `/v1/online` gespeichert und ausgeliefert mit `max-age=15`; zweiter Aufruf liest
    D1 nicht (Planprüfung P9, P11).
  - Unterschiede: Online alt/neu (gleich → nur `meta`, Zugang, Abgang, alles neu, alles weg);
    Karten (neu, geänderter Name, gelöscht, unverändert → keine Anweisung).
  - Online-Antwort: veraltet nach 15 min (14:59 frisch, 15:00 veraltet), fehlendes `online_at`;
    `count` mit IDs ohne Profil; keine `id` in der Antwort; `staff`-Markierung; Sortierung Team
    zuerst, dann Name ohne Groß/Klein.
  - Kartenname im Pfad: Muster, URL-Dekodierung, Großschreibung findet den klein gespeicherten
    Namen, unbekannt (`null`), `400`.
  - App mit Fakes: Ingest mit allen Feldern schreibt in **einem** `batch()`; Zahl der Anweisungen
    der größten Meldung je Art wie im Plan (161, 288, 129, 512); `400`/`401` schreiben nichts (auch
    keine Minuten); Bestände werden nur für gemeldete Felder gelesen; `upsertProfiles`-SQL enthält
    die Bedingung für `online`; Meldung im Format 001 (nur `players`/`staff`) verhält sich wie
    bisher (B20).
  - Architekturtest: neue Kerndateien ohne Adapter-Importe.
- W2 Kern umsetzen bis grün (`stats.js`, `facts.js`, `online.js`, `names.js`, `diff.js`, Änderungen
  in `ingest.js`, `routes.js`, `activity.js`); Abdeckung Kern ≥ 95 %, gesamt ≥ 80 %.
- W3 Migration `0002_facts_online_maps.sql`; `db.js` (Lesen mit `JOIN` statt ganzer Namenslisten,
  Planprüfung P12), `cache.js`, `app.js`, `scripts/smoke.mjs`.
- W4 Lauf gegen `wrangler dev --local` mit beiden Migrationen und `.dev.vars` (nie committen):
  Ingest mit allen Feldern, Zeilen per `wrangler d1 execute DB --local` prüfen; zweite gleiche
  Online-, Karten- und Waffenmeldung schreibt nur `meta` (Zähler aus `meta.changes` bzw. der
  Ausgabe); die vier GET-Endpunkte; je Art die größte Meldung nach der Plan-Tabelle mit
  gemessener Antwortzeit (Planprüfung P6). Ergebnis mit Messwerten in `HANDOFF.md`.

## Paket S: Seite (`site/`) — Sonnet

- S1 **Tests zuerst** (rot vor S2):
  - `mapTitle`: mit Anzeigenamen, ohne, leer, gleich ohne Groß/Klein; `mapSizeClass` nach `main`.
  - `formatNumber`: 0, 999, 1 204, 1 000 000 in de und en.
  - `buildFacts`: Beispielaktivität mit allen Zählern ergibt alle Arten; Wert 0 und gerundet unter 1
    fehlen; Einzahlform bei 1; ohne `activity` nur Server-Fakten; ohne beides leere Liste;
    `topMap` mit Anzeigenamen, ohne (technischer Name) und Monatsname de/en; Apollo unter und ab
    76 h (Planprüfung P22); Karten- und Waffennamen über 32 Zeichen gekürzt; ungültige Werte
    (Text, negativ, `null`) zählen 0.
  - Höchstlängen: jeder Spruch ≤ 100 Zeichen; jeder Fakt mit 7-stelligen Zahlen und 32 Zeichen
    langen Namen ≤ 140 Zeichen, in de und en.
  - `routePhrase`: unter 105 m leer; 140 km → „einmal von Hamburg nach Bremen und halb zurück“;
    genau eine Strecke; das Doppelte → „2 Mal …“; um die Erde.
  - `weaponLabel`: Liste der Seite vor Servername vor Klassenname; de und en.
  - `onlineView` und `onlineSlots`: 7 Einträge; 16 bei vier Reihen ohne „+N“; 24 bei vier Reihen →
    19 und „+5“; eine Reihe; null Reihen → Karte entfällt; Einträge ohne Namen fallen weg; `count`
    0 → `null`; `count` fehlt → Zahl der Einträge; Avatar nur `https://`.
  - `createShuffle`: mit fester `rnd` deterministisch; jede Runde enthält jeden Index genau einmal;
    über 50 Runden nie zweimal derselbe Index hintereinander; `n = 1` und `n = 0` brechen nicht.
  - `config.js`: 19 Sprüche, jeder mit nicht leerem `de` und `en`; die fünf alten wörtlich (Text im
    Test fest) und in beiden Sprachen gleich; kein Spruch doppelt; zehn Umrechnungen und acht
    Strecken mit positiven Faktoren und Texten in `lang.js`; `onlineMax` 20.
  - `lang.js`: de und en mit denselben Schlüsseln, keine leeren Werte (vorhandener Test); die neuen
    Schlüssel aus `plan.md` sind da, die entfallenen nicht mehr.
  - `index.html`: Skript- und CSS-Verweise tragen den Versionsanhang (Planprüfung P18).
  - ES5-Suche läuft weiter über alle `site/*.js`.
- S2 `core.js`, `config.js`, `lang.js` bis grün; `selectStaff` und seine Tests entfernen.
- S3 `index.html`, `style.css`, `app.js` nach `mockups/b2-bilanz-online.html` und Plan: Spalte mit
  fester Höhe und `flex: 0 0 auto` an den Kacheln, feste Höhe der Fakt- und Spruch-Kachel nach
  Messung, Kürzen der Online-Liste bis zum Wegfall; Abrufe `/v1/maps/<name>`, `/v1/online`,
  `/v1/facts` nach `load`; `/v1/staff` nicht mehr abfragen; Rückfälle nach B17; nur
  `textContent`; `?demo=1` mit `state=full|crowded|partial|offline`; stylelint gegen Chrome 86.
- S4 Vorschaubilder nach `plan.md`, „Prüfung“ (zehn Bilder, Sollwert-Tabelle), je Bild die
  Messwerte für B16; Ablage unter `D:\Caches\runs\loadingscreen\002-vorschau`.

## Paket A: Server-Addon (`addon/`) — Sonnet `high` (Vorschlag, Orchestrator entscheidet)

- A0 **Erkunden vor der Umsetzung** (Planprüfung P2), auf dem lokalen Testserver mit einer
  vorübergehenden Logzeile, die danach wieder entfernt wird: Einen Bot mit der Brechstange von einer
  Kante stoßen, einen erschießen, einen mit einer Granate töten, einen ertrinken lassen; je Fall
  Schadensart, Angreifer, Inflictor und dessen Klasse aus `DoPlayerDeath` und
  `PostEntityTakeDamage` notieren. Dazu prüfen, ob `LANG.TryTranslation` oder
  `LANG.GetTranslationFromLanguage` auf dem Server einen `PrintName` wie `crowbar_name` übersetzt.
  Ergebnis in `HANDOFF.md`; weicht es vom Plan ab, Rückfrage an den Orchestrator vor A2.
- A1 **Tests zuerst** für `addon/lua/loadingscreen_report/logic.lua` (Planprüfung P7):
  `addon/package.json` mit `wasmoon` als devDependency, `addon/test/logic.test.js` lädt die Datei in
  `wasmoon` und prüft per `node --test`:
  - `deathKind`: Brechstangen-Schlag → `crowbar`; Sturz nach Stoß mit Brechstange in der Hand des
    Schubsers → `fall`; Explosion → `blast`; Ertrinken → `drown`; Schuss → `nil`; Schaden mit
    mehreren Flags nach der Reihenfolge.
  - `hitWeapon`: Inflictor ist Waffe → Klasse; Inflictor ist Angreifer und `DMG_BULLET` → aktive
    Waffe; Sturz-, Explosions-, Brand-, Quetsch- oder Ertrinkungsschaden mit Angreifer als
    Inflictor → `nil`; `DMG_FALL` mit der Brechstange als Inflictor → `nil` (Delta D7); Granate
    als Inflictor-Waffe mit `DMG_BLAST` → Klasse; Klasse mit `-` → `nil`.
  - `acceptStep`: normaler Schritt; nicht am Boden; 601 Einheiten; 65 Einheiten Höhenunterschied;
    Meter-Umrechnung.
  - Deckel und Auswahl: Zähler bei 1 000, Strecke bei 100 000, die 8 Klassen mit den meisten
    Treffern, Minuten je Map bei 10 000, mehr als 16 Maps → 16 größte, Rest bleibt.
  - Namen: gültig, zu lang, Steuerzeichen, Bidi, zerschnittenes UTF-8 repariert, nicht reparierbar;
    Muster für Klasse, Map, SteamID64.
  - `buildExtras`: 40 Spieler → drei Meldungen mit 16, 16, 8; jede Meldung als JSON unter 128 KB;
    `weapons` nur für Klassen aus `weaponHits` des jeweiligen Teils, 16 Spieler mit je 8
    verschiedenen Klassen → 128 Namen; ein Name gilt erst nach `2xx` als gemeldet, nach `retry`
    oder `drop` geht er in der nächsten Meldung wieder mit (Delta D1).
  - `classifyResponse`: 200 und 204 → `ok`; 400 und 413 → `drop`; 301, 401, 403, 404, 405, 422,
    429, 500, 503 und 0 → `retry` (Delta D2).
  - Versuchszähler (Delta D3): `putBackExtras` dreimal mit denselben Werten → beim dritten Mal
    verworfen; dazwischen neue Werte addiert und mit verworfen; `tries` je SteamID64 und je Map
    getrennt, jeder Spieler eines gescheiterten Teils zählt für sich hoch; neue Werte eines
    Spielers ohne Fehlversuch beginnen bei 0; `tries` übersteht Speichern und Einlesen von
    `pending_stats.json`.
  - Minuten je Map (Delta D4): `bookNewMinutes` bucht Spieler und Map; `putBackMinutes` nach
    gescheiterter Meldung und das Einlesen von `pending.json` ändern die Map-Minuten **nicht**;
    zehnmal Zurücklegen ergibt dieselben Map-Minuten wie einmal Buchen.
  - `normalizeMaps`: `TTT_X` und `ttt_x` → ein Eintrag (Delta D6).
  - Die Datei lädt ohne GMod-Globals und ohne die Lua-5.4-Funktionen `table.unpack`, `utf8`,
    `math.type`, `math.tointeger`, `string.pack` (vor dem Laden auf `nil`, Delta D5);
    GLua-Syntax lässt den Test scheitern.
- A2 `logic.lua` bis grün; Aufteilen in `addon/lua/loadingscreen_report/` (Config, Minuten, Zähler,
  Strecke, Online, Namen) mit `logic.lua` als einziger Stelle für Regeln und Grenzen; Verhalten von
  001 bis auf die Fehlerbehandlung unverändert.
- A3 Zähler je SteamID64: Todesarten, erster Tod, Teamkills, Treffer mit Tick-Entprellung; nur
  `ROUND_ACTIVE`; Rundenphase über `gameloop.GetRoundState()` mit Rückfall auf `GetRoundState()`.
  Testschalter `countBots` in `config.json` (freigegeben): Bots zählen unter erfundenen IDs unter
  `76561197960265728`; nach dem Prüflauf `DELETE` für diesen Bereich (Plan, „Prüfung“, Code-Review C1).
- A4 Strecke: Timer 1 s, Filter über `logic.acceptStep`, Bezugspunkt bei Spawn und Tod zurücksetzen.
- A5 Minuten je Map nur über `logic.bookNewMinutes` (in `Account` und den beiden Rundungen), nie in
  `AddBuffered`, beim Zurücklegen oder in `LoadPending`; Melden in vier getrennten Arten nach Plan,
  Antworten über `logic.classifyResponse`; `pending_stats.json` mit Werten im Flug in
  `ShutDown`/`InitPostEntity`, beim Einlesen gedeckelt.
- A6 Online: Entprellung 15 s, Lebenszeichen im 5-Minuten-Takt, 120 s Wartezeit nach Mapstart mit
  einem ersten Bericht auch bei leerer Liste.
- A7 Karten- und Waffennamen: `maps.json` lesen (fehlend oder unlesbar → nichts senden), filtern
  über `logic`, Größe prüfen; Waffennamen nur für getroffene Klassen, einmal je Map.
- A8 glualint sauber; `npm test` in `addon/` grün. Danach der Lauf auf dem Testserver nach dem
  Deploy (Orchestrator, siehe unten).

## Danach (Orchestrator)

- Code-Review (Opus `high`, frisch), Befunde in `review.md`; behobene Befunde mit Test und
  Gegenprobe per Rücknahme.
- `addon/test` in die CI aufnehmen (`.github/workflows/pages.yml`), wenn Paket A grün ist.
- Rollout nach Plan: Migration und Deploy nur mit Leons OK, Dienst vor Addon; `wrangler tail`
  bei den ersten Meldungen (CPU-Zeit).
- Lauf auf dem lokalen Testserver nach `plan.md`, „Prüfung“, `addon/`; D1-Zeilen per
  `wrangler d1 execute DB --remote` prüfen.
- Klassenliste der Standardwaffen in `site/config.js` mit der gemeldeten Tabelle `weapons`
  abgleichen.
- `CLAUDE.md` des Repos: Verweis auf Spec 002, die neuen Endpunkte und `npm test` in `addon/`.
- Abnahme durch Leon (B21) als Prüfpunkte nach der globalen Vorlage.
