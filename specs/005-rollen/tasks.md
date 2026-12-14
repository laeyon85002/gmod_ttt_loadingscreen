# Aufgaben 005: Kachel „Modus und Rollen“

Drei Pakete ohne geteilte Dateien, **parallel** in eigenen Worktrees. Schnittstelle: `plan.md`,
„Schnittstelle Seite ↔ Dienst ↔ Server“, vor allem „Namen der Felder“ und „Gemeinsame Grenzen“.
Belege: `research.md`. Befunde der Planprüfung: `review.md`. Tests vor der Umsetzung (rot
festhalten), Commit je grünem Teilschritt. Befehle: `cd worker && npm ci && npm test`,
`cd site && npm ci && npm test`, `cd addon && npm ci && npm test`.

Parallel: W, S und A0–A4 sofort nebeneinander. Abhängig: A7 (Serverlauf) nach dem Deploy aus W;
S4 (Vorschaubilder) nach S3.

## Paket W: Dienst (`worker/`) — Opus `high`

- [x] W1 **Tests zuerst** (rot vor W2), neue Dateien `test/core.roles.test.js`, `test/app.005.test.js`:
  - Grenzen als Konstanten aus `limits.js`; die Tests lesen sie. Je Grenze ein Fall knapp
    innerhalb (gültig) und knapp außerhalb (`400`): 64/65 Rollen, Name 32/33 Zeichen, Team 32/33
    Zeichen, `de`/`en` 32/33 Codepoints (mit Umlauten und Emoji), `mode` 16/17.
  - Gültige Liste (Beispiel aus dem Plan) → `204`, danach liefert `/v1/roles` sie unter dem
    Schlüssel `roles` (nicht `list`), nach `name` sortiert.
  - **Feld fehlt (alter Melder, A2):** Meldung im Format 001/002 ohne `roles` → `204`, Stand
    unverändert, `getRoles` wird nicht gelesen.
  - **Nur `roles`** → `204`, keine Minuten, kein `activity`-Schreiben.
  - Kaputte Farbe: zwei oder vier Werte, `256`, `-1`, `1.5`, `"255"`, `null`, Objekt statt Liste
    → `400`.
  - Fremde Zeichen: Name oder Team mit Großbuchstaben, `-`, `.`, Leerzeichen, Umlaut; `de` mit C0,
    `U+007F`, C1, Bidi, einzelnem Surrogat, nur Leerzeichen → `400`.
  - **Team:** fehlt → gültig, wird nicht gespeichert; `""`, Zahl, `null` → `400`; `nones` und
    eigenes Team (`jesters`) gültig.
  - Doppelter Name → `400`. `roles` als Liste, `null`, String, `{}` → `400`; `list: {}` →
    gültig, leere Liste; `roles` mit `roles` statt `list` → `400` (Feldname fehlt). `mode` fehlt
    oder leer → `400`.
  - Unbekannte Schlüssel in `roles` und in Einträgen werden übergangen und nicht gespeichert.
  - Ein ungültiges `roles` macht die ganze Meldung ungültig, auch mit gültigen `players`.
  - **Speichern ersetzt den alten Stand (A2):** zweite Meldung mit anderer Liste ersetzt ganz
    (entfernte Rolle fehlt danach); gleiche Liste in anderer Reihenfolge → **keine** Anweisung im
    `batch()`; Änderung nur eines Namens → genau eine Anweisung; **Änderung nur des Teams → genau
    eine Anweisung**.
  - `canonicalRoles`: fester Text für ein festes Beispiel (Schlüsselreihenfolge `name`, `team`,
    `de`, `en`, `color`; fehlende ausgelassen).
  - **Lesepfad (A3):** ohne Zeile → `{"mode": null, "roles": []}`, `200`; unlesbarer oder
    ungültiger Wert in `meta` (auch ungültiges Team) → ebenso; gültiger Wert → Stand. Köpfe:
    `cache-control: max-age=15`, CORS `*`; zweiter Aufruf innerhalb 15 s liest D1 nicht; die
    gespeicherte Kopie trägt 15 s. `POST /v1/roles` → `405`.
  - App mit Fakes: größte Meldung (64 Rollen, alle Namen und Teams 32 Zeichen) → ein `batch()` mit
    einer Anweisung, eine gebundene Variable; Abfragen je Aufruf ≤ 2.
  - Architekturtest: `core/roles.js` ohne Adapter-Importe.
- [x] W2 Kern umsetzen bis grün (`roles.js`, `limits.js`, `ingest.js`, `routes.js`); Kern ≥ 95 %,
  gesamt ≥ 80 %.
- [x] W3 `db.js` (`getRoles`, `applyIngest` mit `roles`), `app.js` (Route, Cache, Lesen nur bei
  `reads.roles`), `scripts/smoke.mjs`.
- [x] W4 Lauf gegen `wrangler dev --local` mit Migration 0001 und 0002 und `.dev.vars` (nie
  committen): Rollenmeldung, Zeile per `wrangler d1 execute DB --local`, zweite gleiche Meldung
  ändert nichts, geänderte (auch nur Team) ändert eine Zeile, `GET /v1/roles` mit Köpfen, größte
  Meldung mit gemessener Antwortzeit. Ergebnis mit Messwerten in `HANDOFF.md`.

## Paket S: Seite (`site/`) — Sonnet

Start: Worktree von `main` ab `fd2c59c` (`kachel-b` gemergt, Versionsanhang dort `?v=013`). Die
alte Modus-Pille ist dort schon weg; nichts davon erneut entfernen.

- [x] S1 **Tests zuerst** (rot vor S2), neue Datei `test/roles.test.js`, dazu Änderungen an
  `page.test.js`, `config.test.js`, `lang.test.js`:
  - `humanizeRole`: `serialkiller` → „Serialkiller“, `pirate_captain` → „Pirate Captain“,
    `a` → „A“, Ziffern bleiben.
  - `roleLabel` (A4 Anzeigename mit Rückfall): `de` da → `de`; `de` fehlt, leer oder kein String →
    lesbarer Name, auch wenn `en` da ist; `lang=en` entsprechend.
  - `roleGroup`: `innocents`, `traitors`; `nones`, `jesters`, fehlend, ungültig → `others`.
  - `relativeLuminance`, `contrastRatio`: Schwarz/Weiß 21:1, gleiche Farbe 1:1, Werte für
    Innocent, Traitor, Detective auf zwei Nachkommastellen.
  - `roleTextColor` (A4 Textfarbe nach Kontrast): Gelb `255, 230, 0` → `#000`, Detective
    `31, 77, 191` → `#fff`; **für alle Farben im Raster 0, 17, 34 … 255 je Kanal (16³) ist der
    Kontrast der gewählten Schrift ≥ 4,5**.
  - `rolesView` (A4 Reihenfolge, Gruppen, Kachel fällt weg): Gruppen in der Reihenfolge
    `innocents`, `traitors`, `others`; leere fehlen; Innocent vor Detective vorn in „Unschuldige“,
    Traitor vorn in „Verräter“, auch wenn sie in der Liste hinten stehen; danach nach Anzeigename
    mit Faltung (Ä wie A, „Überläufer“ vor „Vampir“); Gleichstand nach `name`; Rolle ohne Team oder
    mit ungültigem Team unter `others`; ungültige Einträge (Name, Farbe mit 2 oder 4 Werten, 256,
    1.5, String) fallen weg; Doppelte (der erste gilt); mehr als 64 → 64; `mode` ungültig →
    `null`, Rollen bleiben. `null` für: `null`, kein Objekt, `roles` fehlt, leer, nur ungültige
    Einträge.
  - `fitPills` (A4 Kürzung mit „+x“): `rows = 1` und `rows = 2`; alle passen → `n`; genau zwei
    Zeilen voll → `n` ohne „+x“; eine Pille mehr → `k` mit Platz für „+x“; eine Pille breiter als
    die Zeile belegt eine Zeile allein; „+x“ breiter als der Rest der letzten Zeile → eine Pille
    weniger; Summe = Zeilenbreite + 0,4 passt, + 0,6 nicht (Toleranz 0,5 px); `n = 0` → 0;
    Zeilenbreite 0 → 0.
  - `config.js`: `gamemodeNames` fehlt, `roleBase` ist `["innocent", "detective", "traitor"]`.
  - `lang.js`: `roles_title`, `roles_group_innocents`, `roles_group_traitors`,
    `roles_group_others` in de und en mit dem Wortlaut aus `plan.md`.
  - `page.test.js`: Reihenfolge der Kacheln `brand`, `rolesCard`, `meCard`, `onlineCard`,
    `factCard`, `sayingCard`; `rolesCard` hat `h3` mit `roles_title` und `#modePill`;
    Versionsanhang überall `?v=014`; `app.js` setzt Rollennamen nur per
    `textContent`/`setAttribute("title", …)` (Suche nach `innerHTML` bleibt leer); `app.js`
    misst Pillen und Zeilenbreite per `getBoundingClientRect` (kein `offsetWidth`/`clientWidth`
    in `renderRoles`).
  - ES5-Suche und stylelint laufen weiter über alles.
- [x] S2 `core.js`, `config.js`, `lang.js` bis grün (Abdeckung nach `package.json`).
- [x] S3 `index.html`, `style.css`, `app.js` nach Plan: Rollenkachel nach `brand` mit Kopf und
  Gruppen, `fetchRoles`, `renderRoles(rows)`, `layout()` mit erst einer Zeile je Gruppe und der
  zweiten nur bei `columnFits()`, Sprachwechsel löst `layout()` aus,
  `?demo=1&roles=few|many|none`. Nur `textContent`, Farben nur aus `rolesView`. Messen, dass
  „Unschuldige“ in `.grpname` nicht umbricht (de und en).
- [x] S4 **Vorschaubilder (A5)** nach `plan.md`, „Prüfung“ (acht Bilder: Sollwert-Tabelle samt
  `roles=many` in 1280×720 und 1280×1024, dazu `lang=en` und `state=crowded`), je Bild die
  Messwerte; Ablage `D:\Caches\runs\gmod_ttt_loadingscreen\005-vorschau`.

## Paket A: Server-Addon (`addon/`) — Sonnet `high`

- [x] A0 **Erkunden auf dem lokalen Server** (parallel zu A1, vor A3), mit einer vorübergehenden
  Logzeile, die danach wieder entfernt wird:
  - `GAMEMODE.Name`, `GM.Version`; je Rolle aus `roles.GetList()` Name, `baserole`,
    `defaultTeam`, `role.color`, `role:IsSelectable(true)`, ob
    `GetConVar("ttt_" .. name .. "_enabled")` existiert.
  - `file.Find("terrortown/lang/de/*.lua", "LUA")` liefert die Dateien der installierten
    Rollen-Addons und `file.Read` ihren Text; welche installierten Rollen keine Sprachdatei haben.
  - Ein Callback auf eine installierte Rolle (`ttt_<name>_enabled`) feuert beim Umschalten im
    F1-Menü.
  - **Ruhezustand:** Server ohne Menschen (Bots kicken, `sv_hibernate_think` auf Standard): Feuert
    der Callback bei `rcon ttt_<name>_enabled 0`, läuft ein `timer.Simple(2, …)`, und kommt ein
    `HTTP` an (Logzeile im Callback und in `success`, dazu `wrangler tail` gegen den lokalen
    Dienst)? Ebenso für ein `HTTP` aus `PlayerDisconnected` des letzten Menschen.
  - Ergebnis in `HANDOFF.md`; weicht es von `research.md` ab, Rückfrage an den Orchestrator vor A3.
  - Stand 2026-12-12: Dateien der installierten Fassung nur lesend geprüft, Befund in `HANDOFF.md` und der Rückmeldung; die Live-Messungen (Ruhezustand, Callback im F1-Menü, `file.Find` auf GMA-Pfade) bleiben bei A7.
  - **Offen (Review Paket A, 2026-12-12):** Diese vier Punkte sind nicht im laufenden Spiel gemessen und stehen bei A7: Ruhezustand ohne Menschen (Callback, Timer, `HTTP`), Callback aus dem F1-Menü, `file.Find` in GMAs, erste Meldung bei `TTTPrepareRound` gegen den 20-s-Timer. Bis dahin gelten sie als Annahme aus `research.md`.
- [x] A1 **Tests zuerst** in `test/logic.test.js` (rot vor A2):
  - `activeRoles` (A1 Auswahl): aktiviert/deaktiviert; `none` fällt weg; ungültiger Name fällt
    weg; Innocent und Traitor auch mit `selectable = false`; Unterrolle von Traitor hängt nur an
    sich; Unterrolle einer abgeschalteten Grundrolle (etwa Detective aus) fällt weg; Unterrolle
    einer aktiven eigenen Grundrolle bleibt.
  - **Grundrollen bei abgeschalteten neuen Rollen (A1):** `newRolesEnabled = false` mit 10
    aktivierten Rollen → nur Innocent, Traitor, Detective; dazu Detective abgeschaltet → nur
    Innocent, Traitor.
  - `roleTeam`: `innocents`, `traitors`, `nones`, `jesters` bleiben; `Traitors` → `traitors`;
    Team einer Unterrolle (Eintrag mit `base = "traitor"` und geerbtem `team = "traitors"`) bleibt
    `traitors`; `"team jester"`, `"a-b"`, 33 Zeichen, Zahl, `nil` → `nil`, und `buildRoles` lässt
    dann den Schlüssel `team` weg, die Rolle bleibt.
  - `roleColor`: Rundung, Begrenzung, fehlende Werte → `91, 94, 99`.
  - `parseLangNames`: die vier Formen mit `"` und `'`; `<UPPER>` nicht in `known` → übergangen;
    Wert mit `\`, `[[…]]`, `.. "x"` → übergangen; **Kommentar nach dem Wert**
    (`L.jester = "Narr" -- Rolle`) und `;` → gilt; Umlaute bleiben Bytes; erster Treffer gilt;
    Kommentarzeile `-- L.jester = "x"` zählt **nicht**; leerer Text → leere Tabelle.
  - `buildRoles`: Grenzen der Tabelle (65 Rollen → 64, Grundrollen zuerst; Name mit 33 Zeichen
    weg; `de` mit Bidi-Zeichen weggelassen; Farbe immer drei ganze Zahlen); ungültiger `mode` →
    `nil`; JSON unter 128 KB bei 64 Rollen mit Höchstlängen.
  - **Gleichbleibende Liste löst keine neue Meldung aus (A1):** `rolesFingerprint` gleich für
    dieselben Rollen in anderer Reihenfolge, verschieden bei geänderter Farbe, Name, Modus oder
    **nur Team**; `rolesDecision(fingerprint, accepted, rejected)` → gleich angenommen → skip,
    gleich abgewiesen → skip, neu → send.
  - Die Datei lädt weiter ohne GMod-Globals und ohne Lua-5.4-Funktionen (vorhandener Test).
- [x] A2 `logic.lua` bis grün.
- [x] A3 `roles.lua` (Glue) nach Plan, in die Autorun-Liste nach `names`; Tests in `test/glue.test.js`
  mit erweitertem Fake (`TTT2`, `roles.GetList`, `roles.GetByIndex`, `GetConVar`,
  `cvars.AddChangeCallback`, `file.Find`, `player.GetHumans`):
  - Mapstart sendet nach 20 s genau eine Meldung `{"roles": …}` ohne andere Felder, mit `team`
    je Rolle.
  - Zweiter `Check` ohne Änderung sendet nichts; nach `2xx` und geänderter ConVar (Callback,
    2-s-Timer) genau eine neue Meldung.
  - Callback ohne Menschen auf dem Server → Meldung sofort, ohne Timer.
  - `PlayerDisconnected` des letzten Menschen → `Check` sofort; mit weiteren Menschen kein
    `Check`.
  - **Nur eine Meldung im Flug:** zwei Änderungen, während die erste Meldung offen ist → kein
    zweites `HTTP`; nach der Antwort genau eine weitere Meldung mit dem neuesten Stand.
  - Antwort `400` → kein erneutes Senden bei gleicher Liste; `503` → der nächste Takt sendet.
  - Ohne `TTT2` oder ohne `roles.GetList` → keine Meldung, kein Fehler.
  - Eine Rolle, deren `IsSelectable` einen Fehler wirft, gilt als nicht aktiviert; die anderen
    gehen mit.
- [x] A4 glualint sauber; `npm test` grün.
- A7 (nach dem Deploy aus W, Orchestrator oder Agent mit Auftrag) Lauf auf dem lokalen Server:
  Neustart, nach 20 s steht die Liste mit Teams in `GET /v1/roles`; eine Rolle im F1-Menü
  abschalten → nach höchstens etwa 20 s fehlt sie dort; `ttt_newroles_enabled 0` → nur die
  Grundrollen; alles zurückstellen. Messwerte (Zeiten, `cpuTime` aus `wrangler tail`) in
  `HANDOFF.md`. Dazu im laufenden Spiel messen (aus A0 offen, Review Paket A):
  - **Ruhezustand:** Server ohne Menschen, `rcon ttt_<name>_enabled 0`: Feuert der Callback, läuft ein
    `timer.Simple`, kommt `HTTP` an (Logzeilen in Callback und `success`, `wrangler tail`)?
    Ebenso `HTTP` aus `PlayerDisconnected` des letzten Menschen. Folgt daraus, dass die Meldung
    auch ohne Menschen ausgelöst wird, oder bleibt sie bis zum nächsten Beitritt liegen?
  - **Callback aus dem F1-Menü:** Feuert `cvars.AddChangeCallback` für `ttt_<name>_enabled`, wenn
    der Admin die Rolle im F1-Menü umschaltet (nicht nur per `rcon`)?
  - **`file.Find` in GMAs:** Liefert `file.Find("terrortown/lang/de/*.lua", "LUA")` die Dateien
    der Rollen-Addons aus dem Workshop (gepackte GMA) und liest `file.Read(…, "LUA")` ihren
    Text? Wie viele installierte Rollen haben keine Sprachdatei?
  - **Erste Meldung gegen den 20-s-Timer:** Kommt `TTTPrepareRound` vor dem 20-s-Timer des
    Mapstarts, und wie viele Meldungen gehen in den ersten 30 s hinaus? Erwartet: genau eine
    (gleicher Fingerabdruck, keine zweite).

## Danach (Orchestrator)

- Delta-Prüfung des Plans (nur kritische Befunde blockieren).
- Code-Review (Opus `high`, frisch) über alle drei Pakete; Befunde in `review.md`; behobene
  Befunde mit Test und Gegenprobe per Rücknahme.
- `.claude/test-map.json` anlegen (Kategorien `site/`, `worker/`, `addon/`, `specs/` ohne Tests)
  und den Rauchtest aus `plan.md` festhalten (Repo hat beides noch nicht).
- Rollout nach Plan: Deploy nur mit Leons OK, Dienst vor Addon; `wrangler tail` bei der ersten
  Rollenmeldung.
- `CLAUDE.md` des Repos: Verweis auf Spec 005 und den Endpunkt `/v1/roles`.
- Abnahme A6 durch Leon als Prüfpunkt nach der globalen Vorlage.
