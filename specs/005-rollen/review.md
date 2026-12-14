# Review 005

## Planprüfung

Opus, 2026-12-12, geprüft gegen den Plan von `9091bf8`. Dazu Leons Änderung der Darstellung
(`spec.md` Zeilen 18 und 29–33, Commit `217b428`, `mockups/rollen.html` Variante B): Team je Rolle,
Gruppen „Unschuldige“, „Verräter“, „Andere“.

Zählung: 0 kritisch, 7 wichtig, 4 gering. Alle eingearbeitet in `plan.md`, `tasks.md` und
`research.md` (Stand dieser Datei).

### Wichtig

**W1 Cache-Version veraltet.** `main` steht nach `kachel-b` und der Korrektur der Trollregler
auf `?v=013`. Eingearbeitet: 005 setzt `?v=014` (`plan.md`, Seite, `index.html`; Tabelle der
übernommenen Regeln, P18; `tasks.md` S1 `page.test.js`). Startpunkt von Paket S ist `fd2c59c`.

**W2 Doppelte Entfernungen.** `kachel-b` (gemergt in `293f6c9`) entfernt `#facts`, `#metaMode`,
`#mode`, `haveMode`, `renderFactsLine`, den `gamemode`-Zweig und die `.facts`-Regeln und schreibt
den Test der Serverkachel um. Eingearbeitet: alle diese Entfernungen aus Plan und Aufgaben
gestrichen; übrig bleibt nur `gamemodeNames` in `config.js` (`plan.md`, Seite, `config.js`;
Kernentscheidung 4; `tasks.md` Paket S, Vorspann und S1 `config.js`).

**W3 Feld `team` in der Schnittstelle.** Eingearbeitet in `plan.md`:
- „Namen der Felder“ und Beispiele mit `team`.
- „Gemeinsame Grenzen“: `team` optional, Muster `^[a-z0-9_]{1,32}$`.
- „Schreiben“: kanonische Schlüsselfolge `name`, `team`, `de`, `en`, `color`; eine reine
  Teamänderung ändert den Text und wird geschrieben.
- Kern: `ROLE_TEAM_PATTERN` in `limits.js`.
- Addon: `LIMITS.roleTeam = 32`, `rolesFingerprint` mit Team.

Tests: `tasks.md` W1 (Grenze 32/33, Muster, fehlend gültig, `""`/Zahl/`null` → `400`, nur Team
geändert → eine Anweisung, ungültiges Team im gespeicherten Wert) und A1 (Fingerabdruck ändert
sich bei nur Team).

**W4 Team im Addon.** Das Addon liest `role.defaultTeam`; TTT2 setzt den Rückfall `TEAM_NONE`
(`roles.lua:226`) und vererbt bei Unterrollen (`roles.lua:656`). Eingearbeitet:
- `logic.roleTeam` schreibt klein und prüft das Muster. Ein ungültiges Team lässt nur den
  Schlüssel weg, die Rolle geht mit (P1: Teil weg statt Meldung abgewiesen).
- `plan.md`: Addon, `logic.lua` und Glue `Collect()`; `research.md` Abschnitt 2a mit Belegen und
  dem Grenzfall Team mit 33 Zeichen.
- Tests: `tasks.md` A1 `roleTeam` (Unterrolle, `nones`, ungültig); A0 notiert `defaultTeam` je
  Rolle.

**W5 Variante B auf der Seite.** Eingearbeitet in `plan.md`, Seite:
- Kopf `h3` mit `roles_title` und Modus-Pille.
- Gruppen als `.rolegrp` mit `.grpname` und `.rolelist`; `lang.js`-Schlüssel `roles_title`,
  `roles_group_innocents`, `roles_group_traitors`, `roles_group_others` (de/en).
- `core.js`: `roleGroup`; `rolesView` liefert `groups`, leere fallen weg, je Gruppe die Rollen aus
  `roleBase` vorn (`["innocent", "detective", "traitor"]`), Rolle ohne gültiges Team unter `others`.
- `fitPills` und „+x“ mit `title` je Gruppe; Zeilenbreite ist die Breite von `.rolelist`.
- Demo `few` und `many` mit allen drei Gruppen.

Tests und Sollwerte: `tasks.md` S1 (`roleGroup`, `rolesView`, `lang.js`, `page.test.js`), Prüftabelle
in `plan.md`.

**W6 Höhe in der rechten Spalte.** Eingearbeitet: Kernentscheidung 8 und `app.js` in `plan.md`:
`layout()` zeichnet erst eine Zeile je Gruppe, kürzt dann die Online-Liste wie bisher und probiert
eine zweite Pillenzeile nur, wenn eine Gruppe gekürzt wurde; bleibt `columnFits()` danach falsch,
zurück auf eine Zeile. Die Online-Liste verliert dadurch nie eine Reihe an die Rollen.
Sollwerte: `roles=many` in 1920×1080, 1280×720 und 1280×1024 (P17), Online-Reihen wie bei
`roles=few`; dazu `state=crowded&roles=many` in 1280×720 (`plan.md`, Prüfung; `tasks.md` S4).

**W7 Ruhezustand.** Ein hibernierender Server führt keine Timer aus. Eingearbeitet:
- Entprellung 2 s statt 15 s; ohne Menschen auf dem Server sofort `Check()`.
- `Check()` bei `PlayerDisconnected` des letzten Menschen.

Fundstellen: `plan.md`, Addon, „Auslöser“; `research.md` Abschnitt 3; Rechnung für A6 dort
Abschnitt 4 (etwa 20 s). Messung in `tasks.md` A0 („Ruhezustand“: Callback, Timer und `HTTP` ohne
Menschen, `HTTP` aus `PlayerDisconnected`); Tests in A3.

### Gering

**G1 Nur eine Meldung im Flug.** Eingearbeitet: `plan.md`, „Melden und Fehler“ und Glue `Check()`
(`inflight`, `recheck`, nach jeder Antwort neuer Vergleich); Test in `tasks.md` A3.

**G2 Feldnamen `roles` gegen `list`.** Eingearbeitet: Tabelle „Namen der Felder“ in `plan.md`:
Meldung `roles.list`, Kern `{ mode, roles }`, gespeicherter Text und Antwort `{"mode", "roles"}`,
Speicherschlüssel `meta.roles`. Test in `tasks.md` W1 (`roles` statt `list` in der Meldung →
`400`; Antwort unter `roles`).

**G3 Messung einheitlich.** Eingearbeitet: Pillen und Zeilenbreite beide per
`getBoundingClientRect`, Toleranz 0,5 px in `fitPills` (`plan.md`, Seite; `research.md`
Abschnitt 5). Tests in `tasks.md` S1 (`fitPills` +0,4 passt, +0,6 nicht; `renderRoles` ohne
`offsetWidth`/`clientWidth`).

**G4 Kommentare nach dem Wert, Addons ohne Sprachdatei.** Eingearbeitet: `parseLangNames` erlaubt
`;` und `-- …` nach dem Wert (`plan.md`, Addon); Rollen-Addons ohne Sprachdatei fallen auf den
lesbaren internen Namen zurück (Kernentscheidung 5; `research.md` Abschnitt 2). Test in
`tasks.md` A1; A0 zählt die installierten Rollen ohne Sprachdatei.

## Delta-Pruefung (2026-12-12)

Kein kritischer Befund, Plan freigegeben. Zwei wichtige Punkte gehen in den Auftrag von Paket A:
- D1: Bei `PlayerDisconnected` steht der Gehende noch in `player.GetHumans()`. Gezaehlt wird ohne `ply`, und im Test bleibt der Gehende in `_humans`.
- D2: Ein neuer Check nach der Antwort nur bei `recheck`. Ein 503 ohne `recheck` heisst genau ein HTTP bis zum naechsten Takt, mit Test.
- Gering D3: Schutz `if not ctx.config then return end` in `Check()`, ConVar-Callbacks in `ctx.init` anmelden.

## Review Paket A (Server-Addon), 2026-12-12

Behoben auf Branch `005-addon`, Tests in `addon/test/` (Basis 115, danach 126 grün). Der Rollout-Hinweis
„erst Dienst, dann Addon“ gehört dem Orchestrator.

**1 wichtig: Fakes zu großzügig** (`test/glue.test.js`). `IsSelectable` und `file.Find`/`file.Read`
nahmen jeden Aufruf an, `roles.lua` konnte also ohne `avoidHook = true` oder ohne Pfad `"LUA"`
grün bleiben. Behoben: Das Fake wirft bei `avoidHook ~= true` und bei jedem anderen Pfad als
`"LUA"` (für `terrortown/…`). Gegenprobe per Rücknahme in `roles.lua`: `IsSelectable` ohne `true`
→ 11 rot; `file.Read` ohne Pfad → 1 rot; `file.Find` mit `"GAME"` → 1 rot.

**2 gering: `Check()` ohne `pcall` in Hooks** (`roles.lua`, `TTTPrepareRound`, `PlayerDisconnected`,
ConVar-Callback, beide Timer). GMod fängt dort keinen Fehler ab. Behoben: `SafeCheck()` (`pcall` mit
Logzeile `roles check failed: …`) an allen Aufrufstellen; zusätzlich gibt ein Fehler in `ctx.Post`
den Flug frei (`inflight = false`), sonst hätte ein einmaliger Fehler alle weiteren Meldungen
gesperrt. Rot vorher: 2 Tests (HTTP wirft in allen Wegen, `string.format` wirft im Fingerabdruck).

**3 gering: `HTTP()` gibt `false`** (`config.lua`, `ctx.Post`). Weder `success` noch `failed` laufen;
`inflight` bliebe bis zum Mapwechsel wahr. Behoben: `if not started then onDone(0) end`. Die
anderen Aufrufer (`minutes`, `extras`, `names`, `staff`, `online`) behandeln Code `0` bereits als
`retry`; vorher blieben dort Puffer als „unterwegs“ hängen. Rot vorher: Test für Rollen und für die
Spielminuten (bleiben gepuffert, nächster Takt sendet). Das Fake `HTTP` antwortet jetzt wie GMod
mit `true`/`false`.

**4 gering: Verworfene Namen ohne Logzeile** (`roles.lua`, `logic.lua`). `activeRoles` gibt als
zweites Ergebnis die Zahl der Rollen zurück, die aktiv wären, aber wegen ihres Namens wegfallen
(ausgeschaltete oder durch „neue Rollen aus“ verdeckte Rollen zählen nicht). `Collect` addiert sie
zur Zahl aus `buildRoles`; die bestehende Logzeile (einmal je Mapstart) nennt die Summe. Rot
vorher: 1 Glue-Test; dazu ein Test in `logic.test.js`.

**5 gering: `parseLangNames`/`langKey`** (`logic.lua`). Behoben: `stripLong` entfernt vor dem
Zeilenlauf Blockkommentare `--[[ … ]]`/`--[==[ … ]==]` und lange Strings (Anführungszeichen und
Zeilenkommentare bleiben unangetastet, ein `--` im Wert zählt nicht); `L[ JESTER.name ]` mit
Leerzeichen in allen vier Formen; mehrere Zuweisungen je Zeile, getrennt durch `;`. Stoppt eine
Anweisung (kein Name, Wert mit `..`), endet die Zeile dort. Rot vorher: 4 Tests (der fünfte Fall,
Anführungszeichen im Wert, war schon grün und sichert nur).

**6 gering: Messungen offen.** `tasks.md` A0 vermerkt die vier ungemessenen Punkte, A7 listet sie
als Messaufgabe im laufenden Spiel.

## Review Paket S (2026-12-12, offen)

Gesamturteil: mergebar nach Behebung. Noch nicht behoben, Seite nicht gemergt.

- S1 wichtig, offen fuer Leons Entscheidung: Die Rollenkachel kostet die Online-Liste viel. 16:9 mit 16 Spielern: 2 statt 4 Reihen. 1366x768: 1 statt 4. 2560x1080, 3440x1440, 1920x800 und 1600x600: Online-Kachel ganz weg. Gemessen wurde gegen roles=none (`app.js:1150-1153`, `index.html:53`). Moeglicher Vorrang: Die Online-Liste behaelt mindestens eine Reihe. Sonst klappt die Rollenkachel auf den Kopf mit +x zusammen oder rueckt hinter onlineCard.
- S2 gering: Toleranz in fitPills auf 0,05 statt 0,5, den Test "+0,4 passt" umdrehen.
- S3 gering: Rollenname `_` ergibt eine leere Pille. Rohnamen zeigen oder verwerfen.
- S4 gering: In rolesView erst sortieren, dann auf 64 kappen (sonst faellt die Grundrolle weg).
- S5 gering: Dunkle Pillen bekommen einen Rand `box-shadow: inset 0 0 0 1px rgba(255,255,255,.18)`. Orchestrator-Entscheidung: einbauen.
- S6 gering: Cache-Version beim zweiten Merge angleichen (007-nachtrag v=016, 005-seite v=017, Test trolle4.test.js:181).
- S7 gering: Testluecken. layout() nur ueber die Reihenfolge im Quelltext geprueft. Die innerHTML-Suche um outerHTML und insertAdjacentHTML erweitern. Sollwerte gegen roles=none eintragen.

### Behoben auf der Seite (2026-12-14)

- S1 behoben in d013f42, korrigiert im Folgecommit (Leons Entscheidung: Rollen zuerst, die Online-Liste behaelt mindestens eine Reihe; erst eine Online-Reihe, dann so viele Pillenreihen wie passen, der Rest an die Online-Liste; Rueckfall Kopfzeile, dann verborgen). `Core.planColumn`; Tests `site/test/rolesplan.test.js` (planColumn, Messtabelle `rolesplan.measured.json`), `page.test.js` (layout nutzt planColumn). Reihen crowded/many, Online / Rollen: 1920x1080 2/1, 1366x768 1/1, 2560x1080 1/Kopfzeile, 3440x1440 1/Kopfzeile, 1920x800 1/Kopfzeile, 1600x600 2/verborgen.
- S2 behoben in d013f42, Test `roles.test.js` "fitPills: tolerance of 0.05 pixel (S2)".
- S3 behoben in d013f42, Test `roles.test.js` "S3: a name of underscores only ...".
- S4 behoben in d013f42, Test `roles.test.js` "S4: the roles are sorted first ...".
- S5 behoben in d013f42, Test `page.test.js` "spec 005 S5: the pills have a thin light rim ...".
- S6 behoben im Merge 47ce213 (`?v=019`), Tests `page.test.js`, `trolle4.test.js`, `ingame.test.js`.
- S7 behoben in d013f42: `es5.test.js` und `page.test.js` suchen auch outerHTML und insertAdjacentHTML; layout() ueber `planColumn`, Sollwerte in `rolesplan.measured.json`.
