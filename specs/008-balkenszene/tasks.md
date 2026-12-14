# Aufgaben Spec 008

Zwei Pakete ohne gemeinsame Dateien. A ist der Kern, B die Seite. Die Schnittstellen in `plan.md` („Schnittstellen des Kerns“) sind verbindlich: Paket B ändert `core.js` nicht. Weicht A davon ab, meldet der Agent das, statt B anzupassen. B kann parallel mit Markup, SVG und CSS beginnen. Die Verdrahtung (B-T4, B-T5) wartet, bis A auf dem Branch liegt. Je Aufgabe: Tests zuerst, roten Lauf festhalten, umsetzen, grün, Commit.

## Paket A: Kern, Texte, Konfiguration (Sonnet)

Dateien: `site/core.js`, `site/config.js`, `site/lang.js`, `site/test/balkenszene.test.js`, `site/test/lang.test.js`. Etwa 650 Zeilen, davon 280 Tests.

- [ ] A-T1 Tests Zähler und Wurf (A3b p(n), Speicher, Laden, Wurf): `eventChance`, `createEventStore`, `rollEvent`, `beginLoad` samt `started()`; Demo-Parameter `sceneDemo`; rot
- [ ] A-T2 Tests Ereignis-Runner (A3b Runner, Pointe, Troll): Zustände, Phasennamen wörtlich aus der Tabelle, `pct` ganzzahlig, `active` nur in `run`, `onStart` einmal, kein Start ab `punchAt`, nach `punched` und beim Sprung 25 → 90, Pause, `freezeAt`, `piece`/`cut`, `eventText`; rot
- [ ] A-T3 Tests Szene (A1 `sceneLayout`/`sceneGap` mit `figW` und `traiShown`, A2 `createScene` mit `walkMs`, `nextAt` und dem Wechsel `pfeifen`/`messer`, A3 Enden) und Texte (`event_<name>_says`, `scene_end_*` in de und en); rot
- [ ] A-T4 Umsetzung `EVENT_NAMES`, `EVENT_MAX_MS`, `eventChance`, `createEventStore`, `rollEvent`, `beginLoad`, `sceneDemo`; `CONFIG.events`
- [ ] A-T5 Umsetzung `createEventRunner` und `eventText` nach Tabelle und Signatur in `plan.md`
- [ ] A-T6 Umsetzung `sceneGap`, `sceneLayout`, `createScene`, `SCENE_ENDS`; `CONFIG.scene` (`idleMs`, `walkMs`, `punchAt`, `gapMax`, `gapMin`)
- [ ] A-T7 Sprüche in `lang.js`: je Ereignis ≥ 3 in de und en (Paare bei `falschesende`, Folgen bei `restzeit`), drei Enden ohne Stich; Textregeln aus `TTT2\Addons\CLAUDE.md`, jeden Satz gegenlesen
- [ ] A-T8 `npm test` in `site/` grün mit Abdeckung `core.js` ≥ 95 % Zeilen, alle Namen aus „Schnittstellen des Kerns“ exportiert, Commit

## Paket B: Seite (Sonnet)

Dateien: `site/app.js`, `site/index.html`, `site/style.css`, `site/test/szene-seite.test.js`, Versionsprüfungen in `site/test/page.test.js`, `site/test/ingame.test.js` und `site/test/trolle4.test.js`. Etwa 350 Zeilen, davon 60 Tests.

- [ ] B-T1 Seitentests (R4/R5 im Testplan): `?v=021` an allen fünf Dateien und kein `?v=020` (alte Prüfungen nachziehen); `#scene`, `#sceneSay`, `#piece`; `prefers-reduced-motion`; Demo nur über `Core.sceneDemo`; `performance.now`; `barFrame` ruft `renderBar`; `resetBarScene` bei `done` und im Demo-Neustart; `lockedRects` mit `#scene`; rot
- [ ] B-T2 Markup in `index.html` nach dem Baum in `plan.md`: Spur `#scene` mit Innocent (grün, Banane, Winken), Traitor (rot, Messer, Kuchen, Noten), Detective (blau, Klebeband); `.barwrap` mit `.track` und `#piece`; `#sceneSay`; `?v=021`
- [ ] B-T3 `style.css`: `--fig: min(2.3vw, 4vh)`, Abstand Kartenname–Prozentzeile ausgleichen, Laufbilder mit `steps()`, Zustandsklassen aus `plan.md`, Detective- und `#piece`-Übergänge, `.track.over`, `.fill.ev`, `#sceneSay` einzeilig mit fester Breite, `prefers-reduced-motion`; `stylelint` grün
- [ ] B-T4 `app.js`: `renderBar` in den sieben Schritten aus `plan.md`, Uhr `performance.now()`, rAF nur bei `v.active`, Zeitgeber bei `s.nextAt`, `beginLoad`/`onStart`, `trollBusy`, `barFrame` ruft `renderBar` an seinem Ende, `resetBarScene`, `enterGame` lässt Szene und Ereignis laufen, `lockedRects` um `#scene` und `#sceneSay` ergänzt
- [ ] B-T5 Demo: `event`, `event=aus`, `pct`, `eventAt`, `ende` über `Core.sceneDemo`; Ablauf etwa 20 s mit 4 s Stillstand bei „Sending client info“; jeder Neustart ruft `resetBarScene` und `beginLoad` auf dem Speicher im Arbeitsspeicher
- [ ] B-T6 Vorschaubilder A4 in 1920×1080, 1280×720, 1366×768, 2560×1080 und 5120×1440: je Ereignis zur Mitte, 0/40/90/100 % ohne Ereignis, jede Pointe, dazu `ingame=1`; Überschneidungen und Versatz von `#pct` und `#map` (≤ 1 vh) gemessen, Tabelle in `specs/008-balkenszene/review.md`
- [ ] B-T7 `npm test` in `site/` grün, ES5-Test grün, Laufreste weg, Commit

## Danach (Orchestrator)

- Review Opus `high` (Stufe L), Befunde in `review.md`.
- Prüfpunkte für Leon zu A5 (Demo-Links je Ereignis und ein Durchlauf ohne Zwang).
