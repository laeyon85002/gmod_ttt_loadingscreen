# Plan Spec 008

Eine Schicht (Seite). Neue Logik nur als reine Funktionen in `site/core.js`, `app.js` verdrahtet nur DOM, Uhr, Zufall und Speicher. Kein Risikomerkmal. Geschätzt etwa 900 Zeilen (Kern 270, Tests 300, Texte 70, Seite 260); damit liegt die Spec über der Zeilengrenze von Stufe M und wird vor dem Merge nach `git diff --stat` auf L gehoben (Review Opus `high`).

## Befunde aus dem Code, die die Spec berühren

- **Der echte Balken erreicht nie 100 %.** `createProgress` deckelt bei 85 % (Dateien) und 93 % (Status „Lua“). „Bei 100 %“ (R3) tritt im Spiel nie ein. Der Plan löst die Pointe deshalb bei `CONFIG.scene.punchAt` aus, Vorschlag 90 (Status „Starting Lua“), siehe offene Frage 2.
- **Ohne FastDL springt der Balken von 25 % auf 90 %.** Die meiste Wartezeit liegt dann bei 22 % („Sending client info“) und im Lua-Abschnitt. Die Ereignisse starten deshalb an einer Mindesthöhe, nicht an einer festen Prozentzahl, und dürfen auch im Lua-Abschnitt laufen.
- **Der Ladebalken-Troll hat einen eigenen Balken** im Dialog `#trollDlg` (`createLoadingBar`), nicht den Hauptbalken `#fill`. Er bleibt nach dem ersten Klick offen, bewegt sich aber nur zeitweise (`button.barIdle()`: 0 bewegt sich, > 0 wartet auf den Rücklauf, -1 ruht).
- **Im Spiel gibt es keinen Troll:** `enterGame` nimmt Knopf und Regler weg. Szene und Ereignisse sind reine Anzeige und laufen im Spiel weiter.
- `.fill` hat `transition: width .3s`, `.track` hat `overflow: hidden`. Beides stört die Ereignisse und wird während eines Ereignisses per Klasse abgeschaltet.

## Architektur

### Kern (`site/core.js`, rein, ohne DOM, Uhr und Zufall)

| Baustein | Aufgabe |
| --- | --- |
| `EVENT_NAMES` | `["rueckwaerts", "rueckschlag", "falschesende", "ueberlauf", "restzeit", "schnitt", "stolpern"]` |
| `eventChance(n, cfg)` | `min(max, base + step · n)`; ungültiges `n` zählt als 2 |
| `createEventStore(storage, key)` | `read()` → `{ n, last }` aus JSON; fehlt, kaputt, `n` keine ganze Zahl ≥ 0 oder `last` unbekannt: `n = 2`, `last = ""`. `write({ n, last })`, Fehler beim Schreiben still. Ohne `storage` ein Speicher im Arbeitsspeicher |
| `eventForced(demo, value)` | Name aus `EVENT_NAMES` oder `"aus"`, nur mit `demo`; sonst `""` (wie `trollForced`) |
| `rollEvent(o)` | `o`: `n`, `last`, `rnd`, `cfg`, `forced`. Erzwungen: dieser Name (`"aus"` → keins). Sonst `rnd() < eventChance(n)` → gleichverteilt aus `EVENT_NAMES` ohne `last`. Liefert `""` oder den Namen |
| `EVENT_CURVES` | je Ereignis Mindesthöhe `from` (Prozent echter Stand), Phasen mit Dauer und Anzeige-Kurve, Ende ≤ 5500 ms |
| `createEventRunner(o)` | Ablauf eines Ereignisses je Laden, siehe unten |
| `sceneGap(p, cfg)` | Abstand des Traitors in Prozent der Balkenbreite: `gapMax − (gapMax − gapMin) · p / 100` |
| `sceneLayout(p, width, figW, cfg)` | Pixel-Lage der linken Kante beider Figuren, geklemmt in `[0, width − figW]` |
| `createScene(o)` | Zustandsautomat der Figuren, siehe unten |
| `SCENE_ENDS`, `pickEnd(rnd)` | `["kuchen", "banane", "winken"]`, gleichverteilt |

### Seite

- `index.html`: In `.prog` zwischen `.top` und `.track` eine Spur `#scene` (`aria-hidden`) mit den Figuren `.fig.inno`, `.fig.trai`, `.fig.det` als eingebettetes SVG, dazu Requisiten (Messer, Kuchen, Banane) als Gruppen im SVG. Unter dem Balken die Spruchzeile `#barSay` (absolut, verschiebt nichts) und das fallende Stück `#piece`. `?v=021` an allen fünf Dateien.
- `style.css`: Spur mit fester Höhe `--fig` (etwa Ziffernhöhe der Prozentzahl, `max(24px, 2.3vw)`); `.prog` bekommt `position: relative`, der Abstand Kartenname–Prozent schrumpft um die Spurhöhe (siehe offene Frage 1). Laufbilder per `@keyframes` mit `steps()`, zwei bis drei Bilder. Zustandsklassen am `#scene`: `walk`, `stand`, `look`, `punch end-<ende>`, `ev-<name> ph-<phase>`. `animation-play-state: paused` außer bei `walk` und laufenden Phasen. `@media (prefers-reduced-motion: reduce)`: keine Laufanimation, Figuren springen ohne Übergang. `.track.over` (`overflow: visible`) für 107 %, `.fill.ev` ohne `transition`. Kein flex `gap`, kein `accent-color`.
- `app.js`: eine Zeichenfunktion `renderBar(now)` ersetzt `renderProgress`. Sie liest den echten Stand aus `progress.value()`, fragt den Runner nach der Anzeige, schreibt `#pct`, `#fill`, `#barSay`, setzt Klassen und Lage der Figuren. Ein eigener `requestAnimationFrame`-Takt (nicht `animate()`, das gehört den Reglern) läuft nur, solange der Runner `active` meldet. Ein Zeitgeber weckt die Szene nach `idleMs` Stillstand; sonst zeichnen nur die GMod-Hooks.
- `lockedRects()` bekommt `#scene` und `#barSay` dazu, damit die fliehende Pille die Szene nicht verdeckt.

## Datenfluss

```
GMod-Hooks ─► progress (echt) ─┐
                               ├─► renderBar ─► #pct, #fill, #barSay, Klassen
Uhr (rAF/Zeitgeber) ─► runner.tick(now, echt, trollBusy) ─► { display, say, phase, active }
                     └► scene.update(now, echt, display, eventActive) ─► { state, end, ... }
Start der Seite: store.read ─► rollEvent ─► store.write({ n: n + 1, last })   (noch kein Ereignis)
Ereignis beginnt:                         ─► store.write({ n: 0, last: name })
```

- **Gezählt wird, was gezeigt wurde.** Beim Laden steht sofort `n + 1` im Speicher. Erst wenn das Ereignis wirklich beginnt, wird `n` 0 und `last` sein Name. Schließt der Bildschirm vorher, zählt das Laden als eines ohne Ereignis.
- **Die Getrollten** speichern genauso (R6). Die Musik-Regel R2 aus 006 berührt das nicht.
- **Demo:** Jeder Neustart des Demo-Ablaufs ist ein neues Laden mit neuem Wurf. Die Demo benutzt einen Speicher im Arbeitsspeicher, beginnend bei `n = 2`, damit sie den echten Zähler nicht verstellt. So ist die Anpassung über mehrere Durchläufe trotzdem sichtbar.

## Zustände

### Ereignis-Runner (`createEventRunner({ name, rnd, cfg })`)

`wait` → `run` → `done`; ohne Ereignis gleich `done`.

- **wait:** startet beim ersten `tick`, an dem `echt ≥ from` gilt und `trollBusy` falsch ist. `onStart` meldet den Beginn (für den Speicher).
- **run:** Ereigniszeit `te` läuft nur, solange `trollBusy` falsch ist. Ist der Troll beschäftigt, steht `te`, die Anzeige zeigt den echten Stand, der Spruch ist leer, `phase` ist `pause`. Danach geht es an derselben Stelle weiter.
- **Letzte Phase jeder Kurve** läuft auf den echten Stand zum Zeitpunkt des Ticks zu. Ein neuer echter Wert während des Ereignisses gilt also am Ende sofort.
- **done:** spätestens bei `te = 5500`; danach `display = echt` für immer.

| Ereignis | `from` | Ablauf in ms Ereigniszeit (Anzeige) | Ende |
| --- | --- | --- | --- |
| `rueckwaerts` | 0 | 0: 100; 0–3200 linear auf 0; 3200–4400 auf echt | 4400 |
| `rueckschlag` | 60 | 0–250 auf 20; bis 1500 halten; 1500–4000 auf echt | 4000 |
| `falschesende` | 20 | 0–1800 100 mit Spruch Teil 1; 1800–2600 100 mit Teil 2; 2600–3600 auf echt | 3600 |
| `ueberlauf` | 25 | 0–1800 auf 107; bis 3200 halten; 3200–4200 auf echt | 4200 |
| `restzeit` | 2 | Anzeige echt; je 1200 ms der nächste Teil der Restzeit-Folge (3–4 Teile) | ≤ 4800 |
| `schnitt` | 20 | 0–800 Traitor schneidet; 800 Stück fällt, Anzeige auf `p − sceneGap(p)`; 800–3400 Detective kommt; 3400–4600 klebt, auf echt | 4800 |
| `stolpern` | 10 | 0–600 Innocent fällt, Anzeige `max(0, p − 6)`; 600–3000 Traitor hilft auf; 3000–4000 auf echt | 4000 |

`p` ist der echte Stand beim Start. Der Spruch (Index in die Liste des Ereignisses, mit `rnd` beim Start gewählt) steht während des ganzen Ereignisses, bei `falschesende` als Paar, bei `restzeit` als Folge.

### Szene (`createScene({ idleMs, punchAt, rnd })`)

`walk` ⇄ `stand` → `look` → `walk` … → `punch` (genau einmal, dann bleibt sie dort).

- **walk:** Der echte Stand hat sich in den letzten `idleMs` geändert. Die Figuren folgen der Anzeige.
- **stand:** Es kam keine Änderung, kürzer als `idleMs` (Vorschlag 3000). Beide stehen, die Laufbilder halten an.
- **look:** Der Stillstand dauert ≥ `idleMs`. Der Innocent schaut sich um, der Traitor pfeift oder versteckt das Messer, im Wechsel je Stillstand. Eine neue Änderung führt zurück zu `walk`.
- **event:** Solange der Runner läuft, ruht der Automat. Stillstand wird nicht gezählt, die Pointe wartet. Die Figuren folgen der Anzeige; `schnitt` und `stolpern` spielen über ihre Phasen-Klassen.
- **punch:** Beim ersten `update` mit `echt ≥ punchAt` und ohne laufendes Ereignis. Das Ende kommt aus `pickEnd(rnd)`. Eine falsche 100 % der Anzeige (Ereignisse 1, 3, 4) löst nichts aus, denn es zählt nur der echte Stand. Der Text `scene_end_<ende>` steht in `#barSay`.

### Zusammenspiel mit dem Troll

- **Busy:** `trollBusy = button !== null && button.barIdle() >= 0` (der Stumm-Balken im Dialog bewegt sich oder wartet auf seinen Rücklauf).
- Solange der Troll beschäftigt ist, beginnt kein Ereignis, und ein laufendes pausiert (siehe Runner). Hauptbalken und Prozentzahl zeigen dann den echten Stand, damit nie zwei Balken gleichzeitig Unsinn machen.
- Die Szene läuft weiter, auch die Pointe. Sie ist Schmuck und gerät nicht mit dem Dialog aneinander.
- Im Spiel gibt es keinen Troll. Dort ist `trollBusy` immer falsch.

## Konfiguration und Texte

- `CONFIG.events`: `base` 0.1, `step` 0.15, `max` 0.9, `storageKey` `"loadingscreen.events"`.
- `CONFIG.scene`: `idleMs` 3000, `punchAt` 90, `gapMax` 12, `gapMin` 3 (Prozent der Balkenbreite).
- `lang.js` in de und en:
  - `event_<name>_says`: je Ereignis mindestens drei Einträge.
    - `falschesende`: Einträge sind Paare `[fertig, nur Spaß]`.
    - `restzeit`: Einträge sind Folgen mit 3–4 Teilen.
  - `scene_end_<ende>`: je Ende ein kurzer Text. Das Pfeifen beim Umschauen ist ein Notenzeichen im SVG, kein Text.
  - Textregeln aus `TTT2\Addons\CLAUDE.md`: augenzwinkernd, Pointe am Satzende, echte Umlaute, ganze Sätze.

## Demo (nur mit `demo=1`)

- `event=<name>` erzwingt das Ereignis in jedem Durchlauf, `event=aus` schaltet Ereignisse ab.
- Vorschau-Hilfen für A4:
  - `pct=<0..100>` hält den echten Stand fest und hält den Demo-Ablauf an.
  - `eventAt=<ms>` friert das Ereignis an dieser Ereigniszeit ein.
  - `ende=<kuchen|banane|winken>` wählt das Ende.
- **Ablauf etwa 20 s (A5):** Server-Info 1,5 s, „Sending client info“ hält 4 s (Stillstand sichtbar), Dateien 25→85 % in etwa 12 s, Lua 90/93 % mit Pointe, Neustart nach 4 s.

## Testplan (Tests zuerst, rot gegen main)

| Kriterium | Test (`site/test/balkenszene.test.js`, Seite: `site/test/szene-seite.test.js`) |
| --- | --- |
| A1 | `sceneLayout` bei p = 0, 1, 40, 90, 100 und Breiten 300/1200: `0 ≤ trai ≤ inno ≤ width − figW`; `inno` = Spitze, wo die Klemme nicht greift; `sceneGap` fällt streng von `gapMax` (0 %) auf `gapMin` (100 %); Schleife über alle p mit `lcg`. |
| A2 | `createScene` mit Ersatz-Uhr: steigend → `walk`; kein Wechsel < `idleMs` → `stand`; ≥ `idleMs` → `look`; neue Änderung → `walk`; `punch` beim ersten echten ≥ `punchAt`, danach bei weiteren Updates nie wieder ein neues Ende; Anzeige 100 bei echt 30 → kein `punch`; laufendes Ereignis → `punch` wartet bis `done`. |
| A3 | `pickEnd` mit `seq([0, .34, .67])` erreicht alle drei Enden; `scene_end_*` in de und en nicht leer. |
| A3b p(n) | `eventChance` für n = 0…7: 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.9, 0.9 (auf 1e-9); `n = -1`, `1.5`, `NaN` → 0.4. |
| A3b Speicher | `createEventStore` mit Ersatz-Speicher: fehlend, `"x"`, `{"n":-3}`, `{"n":"2"}`, unbekanntes `last` → `{ n: 2, last: "" }`; werfender Speicher → still. Wurf ohne Ereignis: `n + 1`; Ereignis begonnen: `n = 0`, `last` = Name; gewürfelt, aber nie begonnen: bleibt `n + 1`. |
| A3b Wurf | `rollEvent` mit `seq`: alle sieben erreichbar; `last` nie wieder gewählt (Schleife 1000 Würfe mit `lcg`); je Laden höchstens eins (`createEventRunner` startet nur einmal, auch nach `done`); `rnd ≥ p` → `""`. |
| A3b Kurven | Je Ereignis mit Ersatz-Uhr in 50-ms-Schritten: `done` spätestens bei 5500; danach `display === echt`; Anzeige nie > 107 und nie < 0; ändert sich `echt` mitten im Ereignis (25 → 60), ist die Anzeige am Ende 60; `from` wird abgewartet; `rueckwaerts` beginnt bei 100, `ueberlauf` erreicht 107, `rueckschlag` fällt auf 20. |
| A3b Troll | `tick(…, busy = true)` vor dem Start: kein Start; mitten im Lauf: Zeit steht, `display === echt`, `phase === "pause"`; danach geht es an derselben Stelle weiter, Gesamtdauer Ereigniszeit ≤ 5500. |
| A3b Demo | `eventForced(false, "schnitt") === ""`; `eventForced(true, "schnitt") === "schnitt"`; unbekannt → `""`; `"aus"` → kein Ereignis. Seitentest: `app.js` liest `event` nur über `Core.eventForced(demo, …)`. |
| A3b Texte | `event_<name>_says` je ≥ 3 in de und en, gleiche Länge und Form (Paar, Folge); `lang.test.js` prüft Umlaute und gleiche Schlüssel ohnehin. |
| R4/R5 | Seitentest: `?v=021` an allen fünf Dateien, kein `?v=020`; `prefers-reduced-motion` in `style.css`; `es5.test.js` deckt die neuen Teile ab; `stylelint` grün (CEF-86-Merkmale). |
| A4 | Vorschaubilder (Chrome headless, `?demo=1&pin=1&pct=…`, `event=…&eventAt=<Mitte>`, `ende=…`) in 1920×1080 und 1280×720. Gemessen per `getBoundingClientRect`: keine Überschneidung von `.fig`, `#barSay`, `#piece` mit `#pct`, `.stat`, `#map`; der Balken bei 107 % endet links von `.side`; Ergebnis als Tabelle in `review.md`. |
| A5 | Leon im Browser, Prüfpunkte vom Orchestrator. |

## Risiken

- **Pointe-Schwelle:** Bleibt es bei „100 %“, sieht im Spiel niemand die Pointe (offene Frage 2).
- **Bildschirm schließt mitten im Ereignis oder in der Pointe:** Das ist hinnehmbar. Gezählt ist das Ereignis schon beim Start.
- **Lua-Abschnitt kurz:** Ein Ereignis, das erst bei 90 % beginnt, verdrängt die Pointe womöglich. Später mit `?debug=1` auf Leons Server messen, wie lange Lua dauert. Bei Bedarf `from` senken oder Ereignisse ab `punchAt` sperren.
- **Platz:**
  - Die Spur über dem Balken verschiebt Kartenname und Prozentzeile nach oben (offene Frage 1).
  - Lange Sprüche in `#barSay`: eine Zeile, `nowrap` und `ellipsis`, gemessen in 1280×720.
- **CEF 86:** SVG inline, CSS-Variablen, `steps()`, `prefers-reduced-motion` gehen. Keine Flex-`gap`, kein `accent-color`, kein `inset`. `stylelint-no-unsupported-browser-features` prüft das.
- **Leistung:** rAF nur während eines Ereignisses. Laufbilder sind pausiert, sobald nichts läuft. Die Szene zeichnet sonst nur bei Hooks und einem Stillstands-Zeitgeber.
- **`localStorage` gesperrt oder voll:** Der Speicher im Arbeitsspeicher springt ein, jedes Laden würfelt dann mit 40 %.
- **Umfang:** Rund das Doppelte der Schätzung in der Spec. Hochstufen auf L vor dem Merge.

## Offene Fragen an Leon

1. **Platz der Szene:** Die Figuren laufen in einer eigenen Spur über dem Balken. Der Abstand zwischen Kartenname und Prozentzahl schrumpft dafür, sodass alles höchstens etwa 1 vh nach oben rückt. Sprüche, Restzeit und Pointe-Text stehen in einer Zeile unter dem Balken, nicht darüber (R6, Ereignis 5 sagt „über dem Balken“, dort laufen aber die Figuren). **Empfehlung:** so.
2. **Pointe bei 90 %** („Starting Lua“) statt 100 %, weil der echte Balken höchstens 93 % zeigt. **Empfehlung:** 90 %.
