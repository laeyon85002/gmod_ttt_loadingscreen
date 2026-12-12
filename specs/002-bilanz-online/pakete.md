# Pakete 002: Aufträge für die Umsetzer

Je Paket ein Worktree mit eigenem Branch, abgezweigt von `002-bilanz-online`. Grundlage sind
`spec.md`, `plan.md` und `tasks.md` in diesem Ordner; bei Widerspruch gilt `plan.md`. Für alle:

- Repo-Regeln aus `CLAUDE.md` (öffentliches Repo, keine Geheimnisse, ES5 in `site/`, Worker
  hexagonal). Commit-Nachrichten deutsch ohne Umlaute, Commit je grünem Teilschritt, **kein Push**.
- `HANDOFF.md` im Worktree (nicht committen), nach jedem Teilschritt aktualisiert, vor dem Abschluss
  gelöscht.
- Tests zuerst: die Testaufgabe (W1, S1, A1) ist rot committet, bevor die Umsetzung beginnt.
- Rückfragen nur bei echten Abweichungen vom Plan, gebündelt an den Orchestrator.
- Rückmeldung höchstens 15 Zeilen: Commits, Testergebnis mit Zahlen, Abdeckung, offene Punkte.

## Geteilte Grenzen (Kurzfassung, verbindlich ist `plan.md`)

| Feld | Grenze |
| --- | --- |
| Meldung | 128 KB UTF-8 |
| SteamID64 | `^7656119[0-9]{10}$` |
| `players` | optional, 0–64, `minutes` 1–60 |
| `stats` | 0–16, ID einmal; 6 Zähler 0–1 000; `distanceM` 0–100 000; `weaponHits` 0–8, `hits` 1–10 000 |
| Waffenklasse | `^[A-Za-z0-9_]{1,64}$` |
| Kartenname | `^[A-Za-z0-9_.-]{1,64}$`, klein geschrieben, Doppelte nach dem Kleinschreiben |
| `mapMinutes` | 0–16, `minutes` 1–10 000, Doppelte summiert |
| `weapons` | 0–128, nur hinzufügen/ändern, `name` ≤ 48 Zeichen |
| `online` | 0–64, ersetzt die Liste, Lebenszeichen |
| `maps` | 0–256, ersetzt die Liste, `displayName` ≤ 64 Zeichen |
| Namen | getrimmt nicht leer; keine C0, `U+007F`, C1, Bidi-Steuerzeichen, einzelnen Surrogate |
| `{}` | gilt bei jeder Liste als leere Liste |
| Antworten | 2xx gebucht; `400`/`413` verwerfen; alles andere zurücklegen (Zusatzdaten höchstens 3 Versuche) |
| Endpunkte | `GET /v1/activity/<id>` mit `stats`, `/v1/facts`, `/v1/online` (ohne IDs, 15 s), `/v1/maps/<name>` |

## Paket W: Dienst

- **Modell:** Opus `high`. **Worktree:** `D:\Worktrees\loadingscreen-002-w`, Branch `002-w-dienst`.
- **Pfade:** nur `worker/**` (Quellen, Tests, `migrations/0002_facts_online_maps.sql`,
  `scripts/smoke.mjs`).
- **Aufgaben:** W1 bis W4 aus `tasks.md`.
- **Nicht anfassen:** `site/`, `addon/`, `specs/`, `mockups/`, `.github/`, `CLAUDE.md`,
  `wrangler.toml` (außer Leon gibt es frei), Migration `0001`. Kein `wrangler deploy`, kein
  `--remote`, kein `wrangler secret`, keine Änderung an der echten D1. `.dev.vars` nie committen.
- **Prüfweg:** `cd worker && npm ci && npm test` (Kern ≥ 95 %, gesamt ≥ 80 %, Architekturtest);
  W4 gegen `wrangler dev --local` mit beiden Migrationen.
- **Fertig, wenn:** alle W1-Fälle grün; Abdeckung erreicht; W4 mit Messwerten in der Rückmeldung
  (größte Meldung je Art: Anweisungen und Antwortzeit; zweite gleiche Online-/Karten-/Waffenmeldung
  schreibt nur `meta`); Meldung im Format 001 unverändert angenommen.

## Paket S: Seite

- **Modell:** Sonnet. **Worktree:** `D:\Worktrees\loadingscreen-002-s`, Branch `002-s-seite`.
- **Pfade:** nur `site/**` (`index.html`, `style.css`, `core.js`, `app.js`, `lang.js`,
  `config.js`, `test/`).
- **Aufgaben:** S1 bis S4 aus `tasks.md`. Vorbild für Gestaltung: `mockups/b2-bilanz-online.html`
  (nur lesen). Texte wörtlich aus `spec.md`, Abschnitte „Unnützes Wissen: Texte“ und „Sprüche“.
- **Nicht anfassen:** `worker/`, `addon/`, `specs/`, `mockups/`, `.github/`, `CLAUDE.md`,
  `site/img/`. Kein Push, keine Pages-Freigabe. Keine Abfrage des echten Dienstes; `?demo=1`
  und ein lokaler Fake-Dienst (`api=`) reichen.
- **Prüfweg:** `cd site && npm ci && npm test` (Unit, Abdeckung `core.js` ≥ 95 %, stylelint gegen
  Chrome 86, ES5-Suche). Vorschau: `python -m http.server 8765 --bind 127.0.0.1 -d site`, Bilder
  nach `plan.md`, „Prüfung“, abgelegt unter `D:\Caches\runs\loadingscreen\002-vorschau`, Server
  danach beenden.
- **Fertig, wenn:** alle S1-Fälle grün; zehn Vorschaubilder mit Messwerten je Bild (Abstände,
  Unterkante, `scrollHeight`, Reihen) gegen die Sollwert-Tabelle; Abweichung bei den vier Reihen in
  16:9 mit gemessener Reihenzahl gemeldet statt still angepasst.

## Paket A: Server-Addon

- **Modell:** Sonnet `high` (Vorschlag, der Orchestrator entscheidet). **Worktree:**
  `D:\Worktrees\loadingscreen-002-a`, Branch `002-a-addon`.
- **Pfade:** nur `addon/**` (`lua/autorun/server/sv_loadingscreen_report.lua`,
  `lua/loadingscreen_report/*.lua`, neu `addon/package.json`, `addon/package-lock.json`,
  `addon/test/`).
- **Aufgaben:** A0 bis A8 aus `tasks.md`. A0 vor allem anderen; weicht das gemessene Verhalten vom
  Plan ab, Rückfrage vor A2.
- **Nicht anfassen:** `worker/`, `site/`, `specs/`, `.github/`, `CLAUDE.md`. Auf dem Server nichts
  außer der vorübergehenden Logzeile aus A0 (danach entfernen); `config.json` des Servers nicht
  ändern, `startserver.bat` nie ausgeben. Server-Neustart nur für A0, danach eigene Prozesse
  beenden. Keine ConVars, keine Netznachrichten, keine sichtbaren Texte.
- **Prüfweg:** `cd addon && npm ci && npm test` (`logic.lua` in `wasmoon`); glualint über
  `addon/lua`. Der Lauf mit dem deployten Dienst ist Sache des Orchestrators.
- **Fertig, wenn:** A0-Befund in der Rückmeldung (Schadensart, Angreifer, Inflictor je Fall;
  Übersetzung ja/nein); alle A1-Fälle grün, darunter Delta D1 bis D5; glualint ohne Meldung;
  Verhalten von 001 bis auf die Fehlerbehandlung unverändert (Minuten, Team, `pending.json`).
