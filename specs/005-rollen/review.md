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
