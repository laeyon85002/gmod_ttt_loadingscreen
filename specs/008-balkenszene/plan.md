# Plan Spec 008

Eine Schicht (Seite). Neue Logik nur als reine Funktionen in `site/core.js`, `app.js` verdrahtet nur DOM, Uhr, Zufall und Speicher. Kein Risikomerkmal. Geschätzt etwa 1000 Zeilen (Kern 300, Kern-Tests 280, Texte 70, Seite 290, Seitentests 60): Stufe L, Review Opus `high` (Spec, Kopf).

Leons Entscheidungen vom 2026-12-14 (Spec): Die Pointe aus R3 kommt bei 90 %, ohne Stich, mit den harmlosen Enden. Sprüche, Restzeit und Pointen-Text stehen in einer Zeile unter dem Balken, die Figuren laufen in einer Spur darüber.

## Befunde aus dem Code, die die Spec berühren

- **Der echte Balken erreicht nie 100 %.** `createProgress` deckelt bei 85 % (Dateien) und 93 % (Status „Lua“). Deshalb liegt die Pointe bei `CONFIG.scene.punchAt` = 90.
- **Ohne FastDL springt der Balken von 25 % auf 90 %.** Die meiste Wartezeit liegt dann bei 22 % („Sending client info“) und im Lua-Abschnitt. Ereignisse starten deshalb ab einer Mindesthöhe `from`, nie aber ab `punchAt`.
- **Der Ladebalken-Troll hat einen eigenen Balken** im Dialog `#trollDlg` (`createLoadingBar`), nicht den Hauptbalken `#fill`. Er bleibt nach dem ersten Klick offen, bewegt sich aber nur zeitweise (`button.barIdle()`: 0 bewegt sich, > 0 wartet auf den Rücklauf, -1 ruht).
- **Im Spiel gibt es keinen Troll:** `enterGame` nimmt Knopf und Regler weg. Szene und Ereignisse sind reine Anzeige und laufen im Spiel weiter.
- `.fill` hat `transition: width .3s`, `.track` hat `overflow: hidden`. Beides stört die Ereignisse und wird während eines Ereignisses per Klasse abgeschaltet.

## Schnittstellen des Kerns (verbindlich für Paket B)

Paket B ändert `core.js` nicht. Alle Zeiten sind Millisekunden aus `performance.now()` (siehe „Uhr“). Prozentwerte sind Zahlen von 0 bis 100, bei `ueberlauf` bis 107.

### Konstanten

- `EVENT_NAMES = ["rueckwaerts", "rueckschlag", "falschesende", "ueberlauf", "restzeit", "schnitt", "stolpern"]`
- `SCENE_ENDS = ["kuchen", "banane", "winken"]`
- `EVENT_MAX_MS = 5500`

### Zähler und Wurf

- `eventChance(n, cfg)` → `min(cfg.max, cfg.base + cfg.step · n)`. Ein `n`, das keine ganze Zahl ≥ 0 ist, zählt als 2.
- `createEventStore(storage, key)` → `{ read(), write(v) }`.
  - `read()` liefert `{ n, last }` aus JSON. Fehlt der Wert, ist er kaputt, ist `n` keine ganze Zahl ≥ 0 oder `last` kein Name aus `EVENT_NAMES`, gilt `{ n: 2, last: "" }`. Ein unbekanntes `last` allein wird zu `""`, `n` bleibt.
  - `write({ n, last })` schreibt JSON. Fehler beim Lesen oder Schreiben bleiben still.
  - Ohne `storage` (`null`) arbeitet er im Arbeitsspeicher.
- `rollEvent({ n, last, rnd, cfg, forced })` → `""` oder ein Name.
  - `forced` ist ein Name: dieser. `forced === "aus"`: `""`.
  - Sonst: `rnd() < eventChance(n, cfg)` entscheidet, danach wählt ein zweiter `rnd()` gleichverteilt aus `EVENT_NAMES` ohne `last`.
- `beginLoad(store, { rnd, cfg, forced })` → `{ name, started }`, das ist der ganze Ablauf je Laden:
  - liest `store.read()`, würfelt mit `rollEvent`, schreibt sofort `{ n: n + 1, last }` (noch kein Ereignis gezeigt);
  - `started()` schreibt `{ n: 0, last: name }`. Es wirkt nur beim ersten Aufruf und nur, wenn `name !== ""`.

### Demo-Parameter

`sceneDemo(demo, query)` → `{ event, end, pct, eventAt }`, ohne `demo` immer `{ event: "", end: "", pct: null, eventAt: null }`:

- `event`: ein Name aus `EVENT_NAMES` oder `"aus"`, sonst `""`.
- `end`: ein Name aus `SCENE_ENDS`, sonst `""`.
- `pct`: ganze Zahl 0 bis 100, sonst `null`.
- `eventAt`: ganze Zahl 0 bis `EVENT_MAX_MS`, sonst `null`.

### Ereignis-Runner

`createEventRunner({ name, rnd, cfg, scene, onStart, freezeAt })`

- `cfg` ist `CONFIG.events`, `scene` ist `CONFIG.scene` (für `punchAt`, `gapMax`, `gapMin`).
- `onStart()` wird genau einmal gerufen, wenn das Ereignis beginnt. Die Seite übergibt `load.started`.
- `freezeAt` (nur Demo, `eventAt`): Die Ereigniszeit bleibt bei diesem Wert stehen.

`tick(now, { real, busy, punched })` → Ansicht:

```
{
  state:   "wait" | "run" | "pause" | "done",
  active:  boolean,       // nur in "run" wahr und nicht eingefroren; nur dann braucht die Seite rAF
  name:    "" | Name,     // "" ohne Ereignis
  phase:   string,        // siehe Tabelle; "wait", "pause", "done" in den gleichnamigen Zuständen
  display: number,        // Anzeige ungerundet, 0..107
  pct:     integer,       // Math.round(display), das steht in #pct
  say:     null | { index: int, part: int },   // Spruch; part bei Paar und Folge, sonst 0
  piece:   null | { left: number, width: number },  // Prozent der Balkenbreite, nur bei "schnitt"
  cut:     null | number  // Prozent, Stelle des Schnitts, für die Lage des Detectives
}
```

- **wait:** Das Ereignis beginnt beim ersten Tick, an dem alles gilt: `real ≥ from`, `real < scene.punchAt`, `!punched`, `!busy`. Ab `punchAt` oder nach der Pointe beginnt also kein Ereignis mehr, es bleibt dann in `wait` und zählt nicht.
- **run:** Die Ereigniszeit `te` läuft mit `now`.
- **pause:** `busy` ist wahr, `te` steht, `display = real`, `say = null`, `piece = null`. Ist `busy` wieder falsch, geht es an derselben Stelle in `run` weiter.
- **done:** spätestens bei `te = EVENT_MAX_MS`. Danach gilt `display = real` für immer.
- Ohne Ereignis (`name === ""`) ist der Zustand gleich `done`.
- Die letzte Phase jeder Kurve läuft auf den echten Stand des jeweiligen Ticks zu. Ein neuer echter Wert gilt deshalb am Ende sofort.

`eventText(t, name, say)` → Text für `#sceneSay`, `""` bei `say === null`. Bei `falschesende` und `restzeit` ist der Eintrag eine Liste, gewählt wird `t[key][index][part]`, sonst `t[key][index]`. `key` ist `event_<name>_says`.

### Phasen (Klassen `ev-<name> ph-<phase>` an `#scene`)

`p` ist der echte Stand beim Start, `q` der echte Stand des Ticks.

| Ereignis | `from` | Phasen (Ereigniszeit in ms): Anzeige | Spruch | Ende |
| --- | --- | --- | --- | --- |
| `rueckwaerts` | 0 | `down` 0–3200: 100 → 0 linear; `back` 3200–4400: 0 → q | ganzes Ereignis | 4400 |
| `rueckschlag` | 60 | `drop` 0–250: p → 20; `hold` 250–1500: 20; `back` 1500–4000: 20 → q | ganzes Ereignis | 4000 |
| `falschesende` | 20 | `fake` 0–1800: 100; `joke` 1800–2600: 100; `back` 2600–3600: 100 → q | `part` 0 in `fake`, 1 in `joke` und `back` | 3600 |
| `ueberlauf` | 25 | `up` 0–1800: p → 107; `hold` 1800–3200: 107; `back` 3200–4200: 107 → q | ganzes Ereignis | 4200 |
| `restzeit` | 2 | `count` 0 bis Ende: q | `part` = floor(te / 1200), so viele Teile, wie die Folge hat | Teile · 1200 (≤ 4800) |
| `schnitt` | 20 | `cut` 0–800: p; `fall` 800–1600: c; `walk` 1600–3400: c; `glue` 3400–4600: c → q | ganzes Ereignis | 4600 |
| `stolpern` | 10 | `fall` 0–600: p → max(0, p − 6); `help` 600–3000: gehalten; `back` 3000–4000: → q | ganzes Ereignis | 4000 |

- Der Spruch-Index wird beim Start mit `rnd` gewählt.
- `schnitt`: Der Schnitt liegt an der Spitze des Traitors, `c = max(0, p − sceneGap(p, scene))`. In `fall`, `walk` und `glue` gilt `piece = { left: c, width: p − c }` und `cut = c`, sonst `null`.

### Szene

`sceneGap(p, cfg)` → Abstand in Prozent der Balkenbreite: `gapMax − (gapMax − gapMin) · p / 100`.

`sceneLayout({ p, width, figW, cfg, cut })` → `{ inno, trai, traiShown, det }`, alles linke Kanten in px:

- `inno = clamp(p / 100 · width − figW, 0, width − figW)`. Die rechte Kante des Innocent steht an der Spitze, sobald `p / 100 · width ≥ figW`.
- `trai = inno − figW − sceneGap(p) / 100 · width`. Die rechte Kante des Traitors steht um den Abstand hinter dem Innocent.
- `traiShown = trai ≥ 0`. Ist kein Platz, steht der Traitor nicht im Balken (versteckt), statt über den Rand zu ragen.
- `det`: `null` ohne `cut`, sonst `clamp(cut / 100 · width − figW, 0, width − figW)`.

`createScene({ idleMs, walkMs, punchAt, rnd, end })`

- `end` (nur Demo) erzwingt das Ende.

`update(now, { real, eventOn })` → `{ state, look, end, nextAt }`:

- `eventOn` ist wahr, wenn der Runner in `run` oder `pause` ist.
- `lastChange` ist der Zeitpunkt der letzten Änderung von `real` (der erste Aufruf zählt als Änderung).

| `state` | Bedingung (in dieser Reihenfolge) | `nextAt` |
| --- | --- | --- |
| `punch` | einmal erreicht, bleibt für immer | `null` |
| `event` | `eventOn` | `null` |
| `punch` (neu) | `real ≥ punchAt`; `end` = erzwungen oder `SCENE_ENDS[floor(rnd() · 3)]` | `null` |
| `walk` | `now − lastChange < walkMs` | `lastChange + walkMs` |
| `stand` | `walkMs ≤ now − lastChange < idleMs` | `lastChange + idleMs` |
| `look` | `now − lastChange ≥ idleMs` | `null` |

- `look` ist `"pfeifen"` oder `"messer"` in `look`, sonst `""`. Es wechselt bei jedem neuen Eintritt in `look`, beginnend mit `"pfeifen"`.
- `end` ist `""` bis zur Pointe, danach das gewählte Ende.
- Die Pointe zählt nur den echten Stand. Eine falsche 100 % der Anzeige löst nichts aus.

Standardwerte `CONFIG.scene`: `idleMs` 3000, `walkMs` 700, `punchAt` 90, `gapMax` 12, `gapMin` 3. `CONFIG.events`: `base` 0.1, `step` 0.15, `max` 0.9, `storageKey` `"loadingscreen.events"`.

## Seite

### Markup (`index.html`, `?v=021` an allen fünf Dateien)

```
.prog (position: relative)
  .top           #pct, .stat            (unverändert)
  #scene.scene   aria-hidden            Spur, Höhe --fig
    .fig.inno    SVG Innocent (grün), Gruppen .banana, .wave
    .fig.trai    SVG Traitor (rot), Gruppen .knife, .cake, .note (Pfeifen)
    .fig.det     SVG Detective (blau), Gruppe .tape
  .barwrap (position: relative)
    .track > #fill                      (unverändert)
    #piece.piece                        absolut, top = Oberkante .track, Höhe = .track
  #sceneSay.scenesay                    absolut unter .barwrap, feste Breite 100 % von .prog, eine Zeile
```

- Lage der Figuren: per `transform: translateX(<px>)` aus `sceneLayout`, Übergang `walkMs`.
- `.fig.det`: steht außerhalb von `schnitt` verborgen links außerhalb der Spur (`translateX(-figW)`). In `walk` und `glue` steht er bei `det`, der Weg dorthin ist ein CSS-Übergang über 1800 ms.
- `#piece`: `left` und `width` in Prozent aus `piece`, sichtbar nur bei `piece !== null`. In `ph-fall` fällt er per CSS (`translateY` plus Drehung), in `ph-glue` kehrt er zurück.

### CSS (`style.css`)

- `--fig: min(2.3vw, 4vh)`, damit die Spur auf breiten Schirmen (21:9, 32:9) nicht höher wird als die Prozentzahl.
- Der Abstand Kartenname–Prozentzeile (`.prog` `margin-top`) schrumpft um die Spurhöhe. Kartenname und `#pct` rücken höchstens 1 vh nach oben.
- Laufbilder per `@keyframes` mit `steps()`, zwei bis drei Bilder.
- Zustandsklassen an `#scene`: `walk`, `stand`, `look look-pfeifen|look-messer`, `punch end-<ende>`, `event ev-<name> ph-<phase>`.
- `animation-play-state: paused` außer bei `walk`, `look`, `punch` und Ereignisphasen.
- `@media (prefers-reduced-motion: reduce)`: keine Laufanimation, Figuren springen ohne Übergang.
- `.track.over` (`overflow: visible`) solange `display > 100`, `.fill.ev` ohne `transition` solange `state` `run` ist.
- `#sceneSay`: `white-space: nowrap`, `overflow: hidden`, `text-overflow: ellipsis`.
- Kein Flex-`gap`, kein `accent-color`, kein `inset`.

### Verdrahtung (`app.js`)

- **Uhr:** `now()` ist überall `window.performance.now()`, auch der Zeitstempel von `requestAnimationFrame` (gleiche Basis). Kein `Date` für Szene und Ereignisse.
- **Laden:** Beim Start der Seite und bei jedem Neustart der Demo:
  - `load = Core.beginLoad(store, { rnd: Math.random, cfg: CONFIG.events, forced: demoScene.event })`
  - danach `runner = Core.createEventRunner({ name: load.name, …, onStart: load.started, freezeAt: demoScene.eventAt })` und `scene = Core.createScene({ …, end: demoScene.end })`
  - `store` ist `createEventStore(localStorage, CONFIG.events.storageKey)`, in der Demo `createEventStore(null)`, beginnend bei `n = 2`.
- **`renderBar(now)`** ersetzt `renderProgress`:
  1. `real` ist `demoScene.pct`, falls gesetzt, sonst `progress.value()`.
  2. `v = runner.tick(now, { real, busy: trollBusy(), punched: lastScene.state === "punch" })`.
  3. `s = scene.update(now, { real, eventOn: v.state === "run" || v.state === "pause" })`.
  4. Schreibt `#pct` (`v.pct + " %"`), `#fill` (Breite `v.display %`), `#sceneSay` (`eventText` oder bei `punch` `t["scene_end_" + s.end]`), die Klassen, `#piece` und die Lage der Figuren aus `sceneLayout({ p: min(100, v.display), width: Breite von .track, figW: Breite von .fig.inno, cfg: CONFIG.scene, cut: v.cut })`.
  5. Ist `v.active`, plant es den nächsten rAF, sonst keinen.
  6. Ist `s.nextAt` gesetzt, stellt es einen Zeitgeber auf `s.nextAt − now`, der `renderBar(now())` ruft. Ein älterer Zeitgeber wird vorher gelöscht.
  7. Wechselt `v.state` zu `done`, ruft es `resetBarScene()`.
- **Wer `renderBar` ruft:** die GMod-Hooks (wie bisher `renderProgress`), der eigene rAF-Takt, der Zeitgeber der Szene, `applyLanguage`, und `barFrame` des Trolls, sobald es keinen Frame mehr plant (`idle === -1`) und wenn der Dialog-Balken nach dem Warten wieder anläuft. Damit endet eine Pause ohne eigenes Abfragen.
- **`trollBusy()`** ist `button !== null && button.barIdle() >= 0`. Im Spiel ist `button` immer `null`.
- **`resetBarScene()`:**
  - bricht den eigenen rAF und den Zeitgeber der Szene ab;
  - nimmt `.ev` von `#fill` und `.over` von `.track`;
  - versteckt `#piece` und leert seine Stile;
  - leert `#sceneSay`, außer die Szene ist in `punch`;
  - entfernt die Klassen `event ev-* ph-*` und versteckt `.fig.det`.

  Aufruf bei `done` und beim Neustart der Demo (dort vor dem neuen `beginLoad`, zusätzlich mit Leeren von `#sceneSay` und dem Zurücksetzen der Szenen-Klassen).
- `enterGame` lässt Szene und Ereignis unberührt. `animate()` bleibt den Reglern vorbehalten.
- `lockedRects()` bekommt `#scene` und `#sceneSay` dazu, damit die fliehende Pille die Szene nicht verdeckt.

### Demo (nur mit `demo=1`, über `Core.sceneDemo`)

- `event=<name>` erzwingt das Ereignis in jedem Durchlauf, `event=aus` schaltet Ereignisse ab.
- `pct=<0..100>` hält den echten Stand fest und hält den Demo-Ablauf an.
- `eventAt=<ms>` friert das Ereignis an dieser Ereigniszeit ein (`freezeAt`).
- `ende=<kuchen|banane|winken>` wählt das Ende.
- **Ablauf etwa 20 s (A5):** Server-Info 1,5 s, „Sending client info“ hält 4 s (Umschauen sichtbar), Dateien 25→85 % in etwa 12 s, Lua 90/93 % mit Pointe, Neustart nach 4 s. Jeder Neustart ist ein neues Laden.

## Datenfluss

```
GMod-Hooks ─► progress (echt) ─┐
Uhr (rAF / Zeitgeber / barFrame-Ende) ─► renderBar(now)
   runner.tick(now, { real, busy, punched }) ─► v
   scene.update(now, { real, eventOn })       ─► s
   ─► #pct, #fill, #sceneSay, #scene-Klassen, Figuren, #piece; nächster rAF nur bei v.active; Zeitgeber bei s.nextAt
Seitenstart / Demo-Neustart: beginLoad ─► schreibt { n + 1, last }
runner beginnt (wait → run): onStart = load.started ─► schreibt { 0, name }
```

- **Gezählt wird, was gezeigt wurde.** Schließt der Bildschirm vor dem Beginn, zählt das Laden als eines ohne Ereignis.
- **Die Getrollten** speichern genauso (R6). Die Musik-Regel R2 aus 006 berührt das nicht.

## Zusammenspiel mit dem Troll

- Solange `trollBusy()` wahr ist, beginnt kein Ereignis, und ein laufendes pausiert (`pause`). Hauptbalken und Prozentzahl zeigen dann den echten Stand, damit nie zwei Balken gleichzeitig Unsinn machen.
- Die Szene läuft weiter, auch die Pointe. Sie ist Schmuck und gerät nicht mit dem Dialog aneinander.
- Im Spiel gibt es keinen Troll.

## Texte (`lang.js`, de und en)

- `event_<name>_says`: je Ereignis mindestens drei Einträge.
  - `falschesende`: Einträge sind Paare `[fertig, nur Spaß]`.
  - `restzeit`: Einträge sind Folgen mit 3–4 Teilen.
  - Sonst Einträge als Text.
- `scene_end_<ende>`: je Ende ein kurzer Text.
- Das Pfeifen beim Umschauen ist ein Notenzeichen im SVG, kein Text.
- Textregeln aus `TTT2\Addons\CLAUDE.md`: augenzwinkernd, Pointe am Satzende, echte Umlaute, ganze Sätze.

## Testplan (Tests zuerst, rot gegen main)

Kern: `site/test/balkenszene.test.js`. Seite: `site/test/szene-seite.test.js`. Ersatz-Uhr ist ein gezählter `now`-Wert, Ersatz-Zufall `seq`/`lcg` aus `rig.js`.

| Kriterium | Test |
| --- | --- |
| A1 | `sceneLayout` bei p = 0, 1, 40, 90, 100 und Breiten 300/1200, `figW` 24/48: `0 ≤ inno ≤ width − figW`; rechte Kante `inno + figW` = Spitze, sobald die Spitze ≥ `figW`; bei `traiShown` gilt `0 ≤ trai` und `trai + figW ≤ inno`; bei 0 % `traiShown === false`; `sceneGap` fällt streng von `gapMax` (0 %) auf `gapMin` (100 %); Schleife über alle p mit `lcg`. `det` geklemmt, `null` ohne `cut`. |
| A2 | `createScene` mit Ersatz-Uhr: Änderung → `walk` mit `nextAt = t + walkMs`; nach `walkMs` → `stand` mit `nextAt = t + idleMs`; nach `idleMs` → `look` mit `look === "pfeifen"`, `nextAt === null`; Änderung → `walk`; nächster Stillstand → `look === "messer"`, danach wieder `"pfeifen"`; `real ≥ punchAt` → `punch` genau einmal, weitere Updates behalten dasselbe `end`; `eventOn` → `event`, die Pointe wartet bis `eventOn` falsch; `end` erzwungen wirkt. |
| A3 | Pointe mit `seq([0, .34, .67])` erreicht alle drei Enden; `scene_end_*` in de und en nicht leer. |
| A3b p(n) | `eventChance` für n = 0…7: 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.9, 0.9 (auf 1e-9); `n = -1`, `1.5`, `NaN` → 0.4. |
| A3b Speicher | `createEventStore` mit Ersatz-Speicher: fehlend, `"x"`, `{"n":-3}`, `{"n":"2"}` → `{ n: 2, last: "" }`; unbekanntes `last` → `""`; werfender Speicher → still, liest `{ n: 2, last: "" }`. |
| A3b Laden | `beginLoad` auf Ersatz-Speicher: ohne Ereignis steht danach `n + 1`; mit Ereignis und `started()` steht `n = 0`, `last` = Name; zweites `started()` ändert nichts; gewürfelt, aber nie begonnen bleibt `n + 1`; leerer Speicher würfelt mit 0.4. Mehrere `beginLoad` hintereinander zeigen die Folge 10 %, 25 %, 40 % … über den gespeicherten Wert. |
| A3b Wurf | `rollEvent` mit `seq`: alle sieben erreichbar; `last` nie gewählt (1000 Würfe mit `lcg`); `rnd ≥ p` → `""`; `forced` gewinnt, `"aus"` → `""`. |
| A3b Runner | je Ereignis in 50-ms-Schritten: `state` `wait` bis `real ≥ from`, dann `run`, spätestens bei 5500 `done`; danach `display === real`; `display` nie > 107, nie < 0; `pct === Math.round(display)` und ganzzahlig; Phasennamen genau wie in der Tabelle; neuer echter Wert mitten im Ereignis (25 → 60) ergibt am Ende 60; `rueckwaerts` beginnt bei 100, `ueberlauf` erreicht 107, `rueckschlag` fällt auf 20; `schnitt` liefert `piece` und `cut` nur in `fall`, `walk`, `glue`; `onStart` genau einmal; `active === false` in `wait`, `pause`, `done` und bei `freezeAt`. |
| A3b Pointe | `real ≥ punchAt` vor dem Start → bleibt `wait`, `onStart` nie gerufen; `punched` → kein Start; Sprung des echten Stands von 25 auf 90 im selben Tick, in dem `from` erreicht wäre → kein Start. |
| A3b Troll | `busy` vor dem Start: kein Start; mitten im Lauf: `pause`, Zeit steht, `display === real`, `say === null`; danach weiter an derselben Stelle; Ereigniszeit gesamt ≤ 5500. |
| A3b Demo | `sceneDemo(false, …)` liefert immer die leeren Werte; mit `demo`: gültige und ungültige `event`, `ende`, `pct` (−1, 101, `"x"`), `eventAt`. Seitentest: `app.js` liest diese Parameter nur über `Core.sceneDemo`. |
| A3b Texte | `event_<name>_says` je ≥ 3 in de und en, gleiche Länge und Form (Paar, Folge); `eventText` liefert für jede Form einen nicht leeren Text, für `null` `""`. |
| R4/R5 | Seitentest: `?v=021` an allen fünf Dateien, kein `?v=020`; `#scene`, `#sceneSay`, `#piece` vorhanden; `prefers-reduced-motion` in `style.css`; `lockedRects` nennt `#scene`; `renderBar` nutzt `performance.now`; `barFrame` ruft `renderBar`; `resetBarScene` existiert und wird bei `done` und im Demo-Neustart gerufen; `es5.test.js` deckt die neuen Teile ab; `stylelint` grün. |
| A4 | Vorschaubilder (Chrome headless, `?demo=1&pin=1&pct=…`, `event=…&eventAt=<Mitte>`, `ende=…`) in 1920×1080, 1280×720, 1366×768, 2560×1080 und 5120×1440. Gemessen per `getBoundingClientRect`: keine Überschneidung von `.fig`, `#sceneSay`, `#piece` mit `#pct`, `.stat`, `#map`; der Balken bei 107 % endet links von `.side`; Versatz von `#pct` und `#map` gegen `main` höchstens 1 vh. Tabelle in `review.md`. |
| A5 | Leon im Browser, Prüfpunkte vom Orchestrator. |

## Risiken

- **Bildschirm schließt mitten im Ereignis oder in der Pointe:** Das ist hinnehmbar. Gezählt ist das Ereignis schon beim Start.
- **Kurzer Weg ohne FastDL:** Springt der Balken von 25 auf 90 %, kommen nur Ereignisse mit `from` ≤ 25 vor (sechs von sieben). `rueckschlag` (60) entfällt dann für dieses Laden, ohne zu zählen. Später mit `?debug=1` auf Leons Server messen, wie lange die Abschnitte dauern.
- **Platz:** Lange Sprüche in `#sceneSay` werden abgeschnitten, gemessen in 1280×720. Die Spur ist auf breiten Schirmen durch `min(2.3vw, 4vh)` gedeckelt.
- **CEF 86:** SVG inline, CSS-Variablen, `min()`, `steps()`, `prefers-reduced-motion` und `performance.now()` gehen. Keine Flex-`gap`, kein `accent-color`, kein `inset`. `stylelint-no-unsupported-browser-features` prüft das.
- **Leistung:** rAF nur in `run`. Laufbilder sind pausiert, sobald nichts läuft. Sonst zeichnen nur Hooks und der Zeitgeber der Szene.
- **`localStorage` gesperrt oder voll:** Der Speicher im Arbeitsspeicher springt ein, jedes Laden würfelt dann mit 40 %.
