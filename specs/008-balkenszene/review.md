# Review Spec 008 (unabhängig, Opus high, 2026-12-14)

Geprüft: `git diff main...HEAD -- site/` (Stand `aa9ecea`), Spec, Plan, Aufgaben. `npm test` in `site/`: 379/379 grün, `core.js` 99,73 % Zeilen, 93,96 % Zweige, stylelint grün. Zusätzlich headless Chrome (Port 8796, stumm) per CDP und ein Wegwerf-Skript gegen den echten `core.js`.

## Befunde

### B1 wichtig: Troll-Pause zählt als Ereigniszeit, das Ereignis endet nach der Pause sofort

- **Ort:** `site/core.js` `createEventRunner`, Zweig nach `wait` (`var dt = Math.max(0, now - lastNow)` und `if (!frozen) te += dt`), zusammen mit `site/app.js` `renderBar`/`barFrame` (in `pause` gibt es weder rAF noch Zeitgeber).
- **Fehlerfall:** Ereignis `rueckwaerts` läuft 500 ms, dann wird der Stumm-Troll-Balken aktiv (Tick bei 600 ms → `pause`). Auf der Seite tickt in der Pause nichts mehr, der nächste Tick kommt erst aus `barFrame` bei `idle === -1`, etwa 8 s später. Der Runner addiert die ganzen 8 s zu `te` und liefert sofort `done` statt `down` bei 84 %. Gemessen mit Wegwerf-Skript gegen `core.js`: nach 8 s Pause `done done 40`; nach 1 s Pause ohne Zwischentick `display` 68,8 statt 84,4. Damit gilt die Plan-Zusage „danach weiter an derselben Stelle“ auf der Seite nicht; auch in der Demo, wo zwischen „Sending client info“ (Tick 8) und „Client info sent!“ (Tick 24) 4 s lang kein Hook ruft.
- **Test zu schwach:** `balkenszene.test.js` „troll: busy … pauses“ tickt bei 5000 noch einmal mit `busy: true` und verdeckt so das Leck.
- **Vorschlag:** Beim Übergang `pause → run` `dt = 0` setzen (nur Zeit zwischen zwei `run`-Ticks zählt) und einen Test ohne Zwischentick in der Pause ergänzen.

### B2 wichtig: Das abgeschnittene Stück fällt nicht sichtbar, es verschwindet sofort

- **Ort:** `site/style.css` `.piece` (`display: none`) und `.piece.on` (`display: block`) mit `.scene.ev-schnitt.ph-fall ~ .barwrap .piece { transform …; opacity: 0; transition … }`; `site/app.js` `renderBar` setzt `piece on` und `ph-fall` im selben Durchlauf.
- **Fehlerfall:** Ein Element, das von `display: none` auf `block` wechselt, hat keinen Ausgangsstil, Chrome startet keinen Übergang. Gemessen in headless Chrome (`?demo=1&music=0&event=schnitt&pct=40`, Proben je rAF): ab dem ersten Bild von `ph-fall` steht `#piece` bei `opacity 0` und `translateY(32.4px) rotate(18deg)`, durchgehend bis `ph-glue`. Das Herunterfallen aus R6.6 ist nie zu sehen, der rechte Teil des Balkens ist einfach weg. Nur das Zurückkehren in `ph-glue` läuft als Übergang (Opazität 0 → 1 über etwa 1,1 s).
- **Vorschlag:** Das Fallen als `@keyframes`-Animation auf `.piece.on` in `ph-fall` statt als Übergang schreiben (Animationen laufen auch auf frisch eingeblendeten Elementen), oder `#piece` schon in `ph-cut` unsichtbar einblenden.

### B3 wichtig: Seitentests prüfen nur den Quelltext, kein Verhalten von `renderBar`

- **Ort:** `site/test/szene-seite.test.js` ab „Verdrahtung in app.js“ (Regex über `app.js`).
- **Fehlerfall:** B1 und B2 sowie ein Bruch von „rAF nur bei `v.active`“, „Zeitgeber bei `s.nextAt`“, „`resetBarScene` bei `done`“ würden kein Test rot machen, solange die Wörter im Quelltext stehen. `ingame.test.js` hat bereits ein vm-Gerüst mit Ersatz-DOM, rAF-Zähler und `performance.now`, das dafür taugt.
- **Vorschlag:** Mit dem vm-Gerüst je einen Verhaltenstest: Ereignis läuft mit rAF und hört bei `done` auf (kein weiterer rAF, `.ev` weg), Pause ohne Zwischentick setzt an derselben Stelle fort, Demo-Neustart hinterlässt genau einen rAF bzw. Zeitgeber.

### B4 gering: Beine laufen im Stillstand weiter

- **Ort:** `site/style.css` `.scene.look .l1, .scene.look .l2, .scene.punch .l1, .scene.punch .l2, .scene.event …  { animation-play-state: running; }`.
- **Fehlerfall:** In `look` (Stillstand ab 3 s, Endzustand bis zur nächsten Änderung) und in `punch` (ab 90 % bis zum Ende des Ladens, im Spiel oft der ganze Lua-Abschnitt) treten beide Figuren endlos auf der Stelle; ebenso in der Troll-Pause (`ph-pause`). R2 verlangt „bleiben beide stehen“, R4 „hält an, solange sich nichts bewegt“. Der Plan hat `look` und `punch` ausdrücklich ausgenommen, deshalb nur gering.
- **Vorschlag:** Beine nur in `walk` und in den Ereignisphasen mit Bewegung laufen lassen; Pfeifen und Winken haben eigene Animationen.

### B5 gering: Schnittstelle liegt eine Figurbreite vor dem Traitor

- **Ort:** `site/core.js` `createEventRunner` (`c = Math.max(0, p - sceneGap(p, o.scene))`) gegen `sceneLayout` (`trai = inno - figW - gap`).
- **Fehlerfall:** Rechte Kante des Traitors = `p·W − figW − gap·W`, der Schnitt liegt bei `p·W − gap·W`, also `figW` (bei 1080p etwa 32 px) rechts vor dem Messer. Der Plan sagt „Der Schnitt liegt an der Spitze des Traitors“, seine Formel passt nicht dazu.
- **Vorschlag:** Entweder hinnehmen und den Plansatz anpassen, oder `c` um `figW` in Prozent verschieben (braucht dann die Breite auf der Seite).

### B6 gering: Messtabelle A4 fehlt im Repo

- **Ort:** `tasks.md` B-T6 verlangt die Tabelle in `specs/008-balkenszene/review.md`; sie liegt nur in `D:\Caches\runs\gmod_ttt_loadingscreen\008-vorschau\messung.txt` (wird beim Aufräumen gelöscht). Außerdem misst sie das Abschneiden von `#sceneSay` nicht.
- **Nachgemessen:** Alle Sprüche, Restzeit-Teile und Pointen in de und en passen ungekürzt in 1280×720, 1024×768, 1280×1024, 1366×768 und 1920×1080 (`scrollWidth ≤ clientWidth`).
- **Vorschlag:** Tabelle mit den Zeilen aus `messung.txt` und dem Abschneide-Ergebnis hier anhängen.

### B7 gering: Spiel-Test lockert die Prüfung „keine Animationsframes“

- **Ort:** `site/test/ingame.test.js:116` hängt `&event=aus` an.
- **Fehlerfall:** Gewollt, weil Ereignisse im Spiel rAF nutzen. Damit prüft aber kein Test mehr, dass im Spielmodus ohne Ereignis gar kein rAF läuft und mit Ereignis nur bis `done`.
- **Vorschlag:** Mit B3 zusammen einen Spiel-Test mit Ereignis ergänzen, der nach `done` keinen weiteren rAF sieht.

## Ohne Befund geprüft

- `localStorage` fehlt, wirft oder ist voll: `eventStorage` probt in `try`, `createEventStore` fängt Lesen, JSON und Schreiben ab; Speicher im Arbeitsspeicher, n = 2. Ohne Demo steht nach zwei Ladevorgängen `{"n":3}`, dann `{"n":4}` (Chrome headless).
- Schnelle Hook-Folge im Spielmodus (`?ingame=1&event=rueckwaerts`, 2000 × `SetStatusChanged`/`DownloadingFile`/`SetFilesNeeded` in einer Aufgabe): keine Ausnahme, Ereignis endet, danach `40 %`, Szene in `look`.
- Ein rAF und ein Zeitgeber zugleich: `renderBar` ruft immer zuerst `stopSceneClock`; Demo-Neustart über `resetBarScene(true)`. `visibilitychange`: verdeckte Seite friert die Anzeige ein, beim Zurückkehren springt `te` und das Ereignis endet auf dem echten Stand, kein Leck.
- Nach `done` gilt `display = real`; jede letzte Phase läuft auf den echten Stand des Ticks zu. Die Pointe zählt nur den echten Stand.
- `lockedRects` enthält `#scene` und `#sceneSay` und wird bei jedem Fluchtschritt neu gemessen.
- ES5: keine Pfeile, `let`, Spread, keine ES2015-Methoden (`includes`, `find`, `Object.assign` usw.) im Diff. CSS: kein `gap`, `inset`, `accent-color`; `min()` und `transform-box` gehen in Chrome 86.
- Texte: alle sieben Ereignisse mit vier Einträgen in de und en, gleiche Form, echte Umlaute, Pointe am Satzende; drei Enden ohne Stich.

## Urteil

Mergebar nach Behebung von B1 bis B3.

## Behebung (Branch 008-c-leon, 2026-12-14)

Rot vor der Korrektur wurde je Befund gesehen; Commits siehe `git log`.

- **B1 behoben in 3c3e7c7.** Beim Übergang `pause → run` zählt der Runner `dt = 0`. Test: `balkenszene.test.js` „B1: a troll pause is not event time …“ (rot: nach 8 s Pause `done` statt `down`); dazu `szene-verhalten.test.js` „the troll pause stops the frame loop …“ (in der Wegwerfkopie ohne die Korrektur rot). Der alte Test „troll: busy … pauses“ erwartet jetzt 500 ms statt 600 ms Ereigniszeit.
- **B2 behoben in 30f3aa4.** `@keyframes piecefall` auf `.piece` in `ph-fall`, Endzustand in `ph-walk` ohne Übergang. Test: `szene-seite.test.js` „B2: the piece falls as a keyframe animation …“ (rot). Gemessen in headless Chrome, stumm, 1920×1080, `event=schnitt&pct=40`, je Bild: 850 ms Deckkraft 1,00 / Lage 0 px; 982 ms 0,97 / 0,8 px; 1250 ms 0,73 / 8,8 px, 4,9°; 1516 ms 0,32 / 22 px; 1583 ms 0,20 / 26 px; ab `ph-walk` 0 / 32,4 px, 18°. Zwölf Bilder in 0,8 s.
- **B3 behoben in 1f689cf.** Neue Datei `szene-verhalten.test.js` mit Ersatz-DOM, Uhr und Warteschlangen für rAF und Zeitgeber: Bildschleife bis `done` (danach kein Bild mehr, Klassen, Füllung und Stück weg), Troll-Pause (`ph-pause`, danach weiter bei `ph-down`, am Ende kein Bild), Demo-Neustart (höchstens eine Bildschleife). Die Regex-Prüfung in `szene-seite.test.js` bleibt zusätzlich.
- **B4 behoben in 30f3aa4.** Beine laufen nur in `walk` und Ereignisphasen, `ph-pause` hält sie an. Test: `szene-seite.test.js` „B4: the legs only run …“ (rot).
- **B5 behoben in 3c3e7c7.** `renderBar` gibt die Figurbreite in Prozent (`figPct`) an den Runner; der Schnitt liegt bei `p − figPct − Lücke`. Test: `balkenszene.test.js` „B5: the cut sits at the tip of the traitor …“ (rot).
- **B6 behoben in diesem Commit.** Messtabelle unten.
- **B7 behoben in 1f689cf.** `szene-verhalten.test.js` „B7“: im Spiel (`ingame=1`) ohne Ereignis (`Math.random` = 0,99) kein einziges Bild, mit Ereignis (`Math.random` = 0) Bilder nur bis `done`. Abweichung: nicht in `ingame.test.js`, sondern im neuen Gerüst, weil dort die Uhr steuerbar ist.

### Messtabelle A4 (aus `008-vorschau/messung.txt`, gekürzt)

Gemessen wurden 1920×1080, 1280×720 und 1366×768, je alle sieben Ereignisse, `pct-0/40/90/100`, die Enden und `ingame`. In allen Zeilen: Versatz von Prozentzeile und Kartenname −1,00 vh (zulässig war höchstens 1 vh), Abstand unten 31 px bei 1080p, 20 px bei 720p, 22 px bei 768p, Füllung links der rechten Spalte (z. B. 1920: 653 < 1382), keine Überlappung (`bad=-`). Das Abschneiden der Spruchzeile (`scrollWidth ≤ clientWidth`) hat das Review nachgemessen: kein Spruch gekürzt. Diese Zeilen gelten für das Layout vor der Umstellung von 2026-12-14 und vor „pfeifen“.

### Layout vom 2026-12-14 (Figuren, Balken, Spruchzeile, dann Prozent und Status)

Commit 285104b, Test `szene-seite.test.js` „the scene track, the say line … order“ (rot vorher). Gemessen headless, stumm, Bilder in `D:\Caches\runs\gmod_ttt_loadingscreen\008-vorschau\layout2\`:

| Größe | Kartenname oben/unten (vh) | Abstand unten | Block rechts / `.side` links | Figuren | Spruchzeile |
| --- | --- | --- | --- | --- | --- |
| 1920×1080 | 60,0 / 74,6 (vorher 60,7 / 75,4) | 3 vh | 1210 / 1382, keine Überlappung | auf dem Balken, nicht abgeschnitten | nicht gekürzt |
| 1280×720 | 59,7 / 74,3 (60,5 / 75,1) | 3 vh | 806 / 922 | ok | ok |
| 1366×768 | 59,8 / 74,5 (60,6 / 75,2) | 3 vh | 861 / 984 | ok | ok |
| 2560×1080 | 51,6 / 71,1 (53,1 / 72,6) | 3 vh | 1613 / 1843 | ok | ok |
| 5120×1440 | 36,3 / 65,5 (37,7 / 67,0) | 3 vh | 3226 / 3686 | ok | ok |
