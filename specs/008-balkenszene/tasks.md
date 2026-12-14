# Aufgaben Spec 008

Zwei Pakete ohne gemeinsame Dateien. A ist der Kern, B die Seite. B kann parallel mit Markup, SVG und CSS beginnen. Die Verdrahtung (B4) wartet, bis A auf dem Branch liegt, weil sie die Schnittstellen aus `plan.md` benutzt. Je Aufgabe: Tests zuerst, roten Lauf festhalten, umsetzen, grün, Commit.

## Paket A: Kern, Texte, Konfiguration (Sonnet)

Dateien: `site/core.js`, `site/config.js`, `site/lang.js`, `site/test/balkenszene.test.js`, `site/test/lang.test.js`. Etwa 560 Zeilen, davon 230 Tests.

- [ ] A-T1 Tests p(n), Speicher, Wurf, Demo-Zwang (A3b: `eventChance`, `createEventStore`, `rollEvent`, `eventForced`), rot
- [ ] A-T2 Tests Ereignis-Runner (A3b: Kurven ≤ 5500 ms, neuer echter Wert gilt, `from`, je Laden höchstens eins, Troll-Pause, `onStart`), rot
- [ ] A-T3 Tests Szene (A1 `sceneLayout`/`sceneGap`, A2 `createScene`, A3 `pickEnd`) und Texte (`event_<name>_says`, `scene_end_*` in de und en), rot
- [ ] A-T4 Umsetzung `EVENT_NAMES`, `eventChance`, `createEventStore`, `eventForced`, `rollEvent`; `CONFIG.events`
- [ ] A-T5 Umsetzung `EVENT_CURVES` und `createEventRunner` nach der Tabelle in `plan.md`
- [ ] A-T6 Umsetzung `sceneGap`, `sceneLayout`, `createScene`, `SCENE_ENDS`, `pickEnd`; `CONFIG.scene`
- [ ] A-T7 Sprüche in `lang.js`: je Ereignis ≥ 3 in de und en (Paare bei `falschesende`, Folgen bei `restzeit`), drei Enden; Textregeln aus `TTT2\Addons\CLAUDE.md`, jeden Satz gegenlesen
- [ ] A-T8 `npm test` in `site/` grün mit Abdeckung `core.js` ≥ 95 % Zeilen, Exporte ergänzt, Commit

## Paket B: Seite (Sonnet)

Dateien: `site/app.js`, `site/index.html`, `site/style.css`, `site/test/szene-seite.test.js`, Versionsprüfungen in `site/test/page.test.js`, `site/test/ingame.test.js` und `site/test/trolle4.test.js`. Etwa 330 Zeilen, davon 60 Tests.

- [ ] B-T1 Seitentests: `?v=021` an allen fünf Dateien und kein `?v=020` (alte Prüfungen nachziehen); `#scene`, `#barSay`, `#piece` vorhanden; `prefers-reduced-motion` in `style.css`; `event` nur über `Core.eventForced`; `lockedRects` enthält `#scene`; rot
- [ ] B-T2 Markup in `index.html`: Spur `#scene` mit Innocent (grün), Traitor (rot, Messer), Detective (blau), Requisiten Kuchen, Banane, Noten; `#barSay`, `#piece`; `?v=021`
- [ ] B-T3 `style.css`: Spur `--fig`, Abstand Kartenname–Prozent ausgleichen, Laufbilder mit `steps()`, Zustandsklassen `walk`, `stand`, `look`, `punch end-*`, `ev-* ph-*`, `.track.over`, `.fill.ev`, `prefers-reduced-motion`; `stylelint` grün
- [ ] B-T4 `app.js`: `renderBar` statt `renderProgress`, eigener rAF-Takt nur bei aktivem Ereignis, Stillstands-Zeitgeber, Speicher beim Wurf und bei `onStart`, `trollBusy` aus `button.barIdle()`, `enterGame` lässt Szene und Ereignis laufen, `lockedRects` um `#scene` und `#barSay` ergänzt
- [ ] B-T5 Demo: `event`, `event=aus`, `pct`, `eventAt`, `ende` (nur mit `demo=1`); Ablauf etwa 20 s mit 4 s Stillstand bei „Sending client info“; jeder Neustart würfelt neu, Speicher im Arbeitsspeicher
- [ ] B-T6 Vorschaubilder A4 in 1920×1080 und 1280×720: je Ereignis zur Mitte, 0/40/90/100 % ohne Ereignis, jede Pointe, dazu `ingame=1`; Überschneidungen gemessen, Tabelle in `specs/008-balkenszene/review.md`
- [ ] B-T7 `npm test` in `site/` grün, ES5-Test grün, Laufreste weg, Commit

## Danach (Orchestrator)

- Review Opus (Stufe L nach `git diff --stat`), Befunde in `review.md`.
- Prüfpunkte für Leon zu A5 (Demo-Links je Ereignis und ein Durchlauf ohne Zwang).
