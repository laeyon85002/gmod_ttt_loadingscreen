# Aufgaben 005: Kachel „Modus und Rollen“

Drei Pakete ohne geteilte Dateien, **parallel** in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“, vor allem „Gemeinsame Grenzen“. Belege: `research.md`.
Tests vor der Umsetzung (rot festhalten), Commit je grünem Teilschritt. Befehle:
`cd worker && npm ci && npm test`, `cd site && npm ci && npm test`, `cd addon && npm ci && npm test`.

Parallel: W, S und A1–A6 sofort nebeneinander. Abhängig: A7 (Serverlauf) nach dem Deploy aus W;
S4 (Vorschaubilder) nach S3.

## Paket W: Dienst (`worker/`) — Opus `high`

- W1 **Tests zuerst** (rot vor W2), neue Dateien `test/core.roles.test.js`, `test/app.005.test.js`:
  - Grenzen als Konstanten aus `limits.js`; die Tests lesen sie. Je Grenze ein Fall knapp
    innerhalb (gültig) und knapp außerhalb (`400`): 64/65 Rollen, Name 32/33 Zeichen,
    `de`/`en` 32/33 Codepoints (mit Umlauten und Emoji), `mode` 16/17.
  - Gültige Liste (Beispiel aus dem Plan) → `204`, danach liefert `/v1/roles` sie, nach `name`
    sortiert.
  - **Feld fehlt (alter Melder, A2):** Meldung im Format 001/002 ohne `roles` → `204`, Stand
    unverändert, `getRoles` wird nicht gelesen.
  - **Nur `roles`** → `204`, keine Minuten, kein `activity`-Schreiben.
  - Kaputte Farbe: zwei oder vier Werte, `256`, `-1`, `1.5`, `"255"`, `null`, Objekt statt Liste
    → `400`.
  - Fremde Zeichen: Name mit Großbuchstaben, `-`, `.`, Leerzeichen, Umlaut; `de` mit C0,
    `U+007F`, C1, Bidi, einzelnem Surrogat, nur Leerzeichen → `400`.
  - Doppelter Name → `400`. `roles` als Liste, `null`, String, `{}` → `400`; `list: {}` →
    gültig, leere Liste. `mode` fehlt oder leer → `400`.
  - Unbekannte Schlüssel in `roles` und in Einträgen werden übergangen und nicht gespeichert.
  - Ein ungültiges `roles` macht die ganze Meldung ungültig, auch mit gültigen `players`.
  - **Speichern ersetzt den alten Stand (A2):** zweite Meldung mit anderer Liste ersetzt ganz
    (entfernte Rolle fehlt danach); gleiche Liste in anderer Reihenfolge → **keine** Anweisung im
    `batch()`; Änderung nur eines Namens → genau eine Anweisung.
  - `canonicalRoles`: fester Text für ein festes Beispiel (Schlüsselreihenfolge, fehlende Namen
    ausgelassen).
  - **Lesepfad (A3):** ohne Zeile → `{"mode": null, "roles": []}`, `200`; unlesbarer oder
    ungültiger Wert in `meta` → ebenso; gültiger Wert → Stand. Köpfe: `cache-control:
    max-age=15`, CORS `*`; zweiter Aufruf innerhalb 15 s liest D1 nicht; die gespeicherte Kopie
    trägt 15 s. `POST /v1/roles` → `405`.
  - App mit Fakes: größte Meldung (64 Rollen, alle Namen 32 Zeichen) → ein `batch()` mit einer
    Anweisung, eine gebundene Variable; Abfragen je Aufruf ≤ 2.
  - Architekturtest: `core/roles.js` ohne Adapter-Importe.
- W2 Kern umsetzen bis grün (`roles.js`, `limits.js`, `ingest.js`, `routes.js`); Kern ≥ 95 %,
  gesamt ≥ 80 %.
- W3 `db.js` (`getRoles`, `applyIngest` mit `roles`), `app.js` (Route, Cache, Lesen nur bei
  `reads.roles`), `scripts/smoke.mjs`.
- W4 Lauf gegen `wrangler dev --local` mit Migration 0001 und 0002 und `.dev.vars` (nie
  committen): Rollenmeldung, Zeile per `wrangler d1 execute DB --local`, zweite gleiche Meldung
  ändert nichts, geänderte ändert eine Zeile, `GET /v1/roles` mit Köpfen, größte Meldung mit
  gemessener Antwortzeit. Ergebnis mit Messwerten in `HANDOFF.md`.

## Paket S: Seite (`site/`) — Sonnet

Start: Worktree von `main` ab `7ee5079` (Spec 004 gemergt).

- S1 **Tests zuerst** (rot vor S2), neue Datei `test/roles.test.js`, dazu Änderungen an
  `page.test.js`, `config.test.js`:
  - `humanizeRole`: `serialkiller` → „Serialkiller“, `pirate_captain` → „Pirate Captain“,
    `a` → „A“, Ziffern bleiben.
  - `roleLabel` (A4 Anzeigename mit Rückfall): `de` da → `de`; `de` fehlt, leer oder kein String →
    lesbarer Name, auch wenn `en` da ist; `lang=en` entsprechend.
  - `relativeLuminance`, `contrastRatio`: Schwarz/Weiß 21:1, gleiche Farbe 1:1, Werte für
    Innocent, Traitor, Detective auf zwei Nachkommastellen.
  - `roleTextColor` (A4 Textfarbe nach Kontrast): Gelb `255, 230, 0` → `#000`, Detective
    `31, 77, 191` → `#fff`; **für alle Farben im Raster 0, 17, 34 … 255 je Kanal (16³) ist der
    Kontrast der gewählten Schrift ≥ 4,5**.
  - `rolesView` (A4 Reihenfolge, Kachel fällt weg): Grundrollen in der Reihenfolge Innocent,
    Traitor, Detective, auch wenn sie in der Liste hinten stehen; danach nach Anzeigename mit
    Faltung (Ä wie A, „Überläufer“ vor „Vampir“); Gleichstand nach `name`; ungültige Einträge
    (Name, Farbe mit 2 oder 4 Werten, 256, 1.5, String) fallen weg; Doppelte (der erste gilt);
    mehr als 64 → 64; `mode` ungültig → `null`, Rollen bleiben. `null` für: `null`, kein Objekt,
    `roles` fehlt, leer, nur ungültige Einträge.
  - `fitPills` (A4 Kürzung mit „+x“): alle passen in eine Zeile → `n`; genau zwei Zeilen voll →
    `n` ohne „+x“; eine Pille mehr → `k` mit Platz für „+x“ in Zeile 2; eine Pille breiter als die
    Zeile belegt eine Zeile allein; „+x“ breiter als der Rest der Zeile 2 → eine Pille weniger;
    `n = 0` → 0; Zeilenbreite 0 → 0.
  - `config.js`: `gamemodeNames` fehlt, `roleBase` ist `["innocent", "traitor", "detective"]`.
  - `page.test.js`: Reihenfolge der Kacheln `brand`, `rolesCard`, `meCard`, `onlineCard`,
    `factCard`, `sayingCard`; `brand` enthält kein `metaMode`, `facts`, `mode` mehr (der Test
    „the server tile shows only the mode“ wird dazu umgeschrieben); `app.js` enthält
    `haveMode`, `renderFactsLine`, `gamemodeNames` nicht mehr; Versionsanhang überall `?v=011`;
    `app.js` setzt Rollennamen nur per `textContent`/`setAttribute("title", …)` (Suche nach
    `innerHTML` bleibt leer).
  - ES5-Suche und stylelint laufen weiter über alles.
- S2 `core.js`, `config.js` bis grün (Abdeckung nach `package.json`).
- S3 `index.html`, `style.css`, `app.js` nach Plan: Rollenkachel nach `brand`, alte Pille weg,
  `fetchRoles`, `renderRoles` vor `renderOnline` in `layout()`, Sprachwechsel löst `layout()` aus,
  `?demo=1&roles=few|many|none`. Nur `textContent`, Farben nur aus `rolesView`.
- S4 **Vorschaubilder (A5)** nach `plan.md`, „Prüfung“ (sechs Bilder, Sollwert-Tabelle), je Bild
  die Messwerte; Ablage `D:\Caches\runs\loadingscreen\005-vorschau`.

## Paket A: Server-Addon (`addon/`) — Sonnet `high`

- A0 **Erkunden auf dem lokalen Server** (parallel zu A1, vor A3), mit einer vorübergehenden
  Logzeile, die danach wieder entfernt wird: `GAMEMODE.Name`, `GM.Version`, je Rolle aus
  `roles.GetList()` Name, `baserole`, `role.color`, `role:IsSelectable(true)`, ob
  `GetConVar("ttt_" .. name .. "_enabled")` existiert; `file.Find("terrortown/lang/de/*.lua",
  "LUA")` liefert die Dateien der installierten Rollen-Addons und `file.Read` ihren Text; ein
  Callback auf `ttt_jester_enabled` (oder eine andere installierte Rolle) feuert, wenn die Rolle
  im F1-Menü umgeschaltet wird. Ergebnis in `HANDOFF.md`; weicht es von `research.md` ab,
  Rückfrage an den Orchestrator vor A3.
- A1 **Tests zuerst** in `test/logic.test.js` (rot vor A2):
  - `activeRoles` (A1 Auswahl): aktiviert/deaktiviert; `none` fällt weg; ungültiger Name fällt
    weg; Innocent und Traitor auch mit `selectable = false`; Unterrolle von Traitor hängt nur an
    sich; Unterrolle einer abgeschalteten Grundrolle (etwa Detective aus) fällt weg; Unterrolle
    einer aktiven eigenen Grundrolle bleibt.
  - **Grundrollen bei abgeschalteten neuen Rollen (A1):** `newRolesEnabled = false` mit 10
    aktivierten Rollen → nur Innocent, Traitor, Detective; dazu Detective abgeschaltet → nur
    Innocent, Traitor.
  - `roleColor`: Rundung, Begrenzung, fehlende Werte → `91, 94, 99`.
  - `parseLangNames`: die vier Formen mit `"` und `'`; `<UPPER>` nicht in `known` → übergangen;
    Wert mit `\`, `[[…]]`, `.. "x"` → übergangen; Umlaute bleiben Bytes; erster Treffer gilt;
    Kommentarzeile `-- L.jester = "x"` zählt **nicht**; leerer Text → leere Tabelle.
  - `buildRoles`: Grenzen der Tabelle (65 Rollen → 64, Grundrollen zuerst; Name mit 33 Zeichen
    weg; `de` mit Bidi-Zeichen weggelassen; Farbe immer drei ganze Zahlen); ungültiger `mode` →
    `nil`; JSON unter 128 KB bei 64 Rollen mit Höchstlängen.
  - **Gleichbleibende Liste löst keine neue Meldung aus (A1):** `rolesFingerprint` gleich für
    dieselben Rollen in anderer Reihenfolge, verschieden bei geänderter Farbe, Name oder Modus;
    dazu `rolesDecision(fingerprint, accepted, rejected)` → `"send"`/`"skip"` (gleich angenommen →
    skip, gleich abgewiesen → skip, neu → send).
  - Die Datei lädt weiter ohne GMod-Globals und ohne Lua-5.4-Funktionen (vorhandener Test).
- A2 `logic.lua` bis grün.
- A3 `roles.lua` (Glue) nach Plan, in die Autorun-Liste nach `names`; Tests in `test/glue.test.js`
  mit erweitertem Fake (`TTT2`, `roles.GetList`, `roles.GetByIndex`, `GetConVar`,
  `cvars.AddChangeCallback`, `file.Find`):
  - Mapstart sendet nach 20 s genau eine Meldung `{"roles": …}` ohne andere Felder.
  - Zweiter `Check` ohne Änderung sendet nichts; nach `2xx` und geänderter ConVar (Callback,
    15-s-Timer) genau eine neue Meldung.
  - Antwort `400` → kein erneutes Senden bei gleicher Liste; `503` → der nächste Takt sendet.
  - Ohne `TTT2` oder ohne `roles.GetList` → keine Meldung, kein Fehler.
  - Eine Rolle, deren `IsSelectable` einen Fehler wirft, gilt als nicht aktiviert; die anderen
    gehen mit.
- A4 glualint sauber; `npm test` grün.
- A7 (nach dem Deploy aus W, Orchestrator oder Agent mit Auftrag) Lauf auf dem lokalen Server:
  Neustart, nach 20 s steht die Liste in `GET /v1/roles`; eine Rolle im F1-Menü abschalten → nach
  höchstens etwa 30 s fehlt sie dort; `ttt_newroles_enabled 0` → nur die Grundrollen; alles
  zurückstellen. Messwerte (Zeiten, `cpuTime` aus `wrangler tail`) in `HANDOFF.md`.

## Danach (Orchestrator)

- Planprüfung vor dem Start (Opus, frisch), höchstens eine Runde plus Delta.
- Code-Review (Opus `high`, frisch) über alle drei Pakete; Befunde in `review.md`; behobene
  Befunde mit Test und Gegenprobe per Rücknahme.
- `.claude/test-map.json` anlegen (Kategorien `site/`, `worker/`, `addon/`, `specs/` ohne Tests)
  und den Rauchtest aus `plan.md` festhalten (Repo hat beides noch nicht).
- Rollout nach Plan: Deploy nur mit Leons OK, Dienst vor Addon; `wrangler tail` bei der ersten
  Rollenmeldung.
- `CLAUDE.md` des Repos: Verweis auf Spec 005 und den Endpunkt `/v1/roles`.
- Abnahme A6 durch Leon als Prüfpunkt nach der globalen Vorlage.
