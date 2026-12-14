# Spec 008: Ladebalken als Mini-Szene mit Ereignissen

**Branch**: `008-balkenszene`
**Angelegt**: 2026-12-12
**Umfang**: Stufe L (hochgestuft 2026-12-14, Plan etwa 900 Zeilen, Review Opus high). Geschätzt etwa 450 Zeilen mit den Ereignissen aus R6, vorher 200 Zeilen in einer Schicht (Seite, SVG und CSS), davon etwa 60 Tests. Kein Risikomerkmal.
**Reihenfolge**: Die Umsetzung kommt nach 007 und nach Paket S von 005, weil alle dieselben Dateien unter `site/` ändern.

**Auslöser**: Leon hat am 2026-12-12 diese Idee aus der Liste gewählt.

## Ziel

Auf dem Ladebalken läuft eine kleine Szene. Ein Innocent läuft an der Spitze des Fortschritts mit, ein Traitor schleicht mit Messer hinterher. Bei 100 % dreht sich der Innocent um, und die Pointe folgt. Der Balken bleibt als Anzeige lesbar, die Szene ist Schmuck.

## Anforderungen

- **R1 Figuren:**
  - Zwei kleine eigene SVG-Figuren in den Teamfarben (Innocent grün, Traitor rot), etwa so hoch wie die Prozentzahl.
  - Schlichte Umrisse ohne fremde Grafiken.
  - Laufanimation per CSS-Keyframes, nur zwei oder drei Bilder je Schritt.
- **R2 Bewegung:**
  - Der Innocent steht an der Spitze des Fortschritts.
  - Der Traitor folgt mit einem Abstand, der kleiner wird, je näher der Fortschritt an 100 % kommt.
  - Steht der Fortschritt still, etwa bei „Sending client info“, bleiben beide stehen. Nach einigen Sekunden schaut der Innocent sich um, und der Traitor tut unschuldig: Er pfeift oder versteckt das Messer.
- **R3 Pointe bei 100 %:**
  - Der Innocent dreht sich um, der Traitor erschrickt.
  - Zufällig eins von mehreren Enden: Der Innocent zieht eine Banane und der Traitor flieht. Oder beide winken. Oder der Traitor versteckt das Messer hinter dem Rücken und pfeift unschuldig.
  - Mindestens drei Enden.
  - Ein kurzer Text in de und en ist erlaubt, etwa „Der Traitor pfeift ein Liedchen. Völlig unverdächtig.“.
- **R4 Rücksicht:**
  - Die Szene überdeckt weder Prozentzahl noch Statuszeile, noch die Flächen, die die Bildschirm-Flucht aus 006/007 sperrt.
  - Sie läuft nur per CSS-Animation oder `requestAnimationFrame` und hält an, solange sich nichts bewegt.
  - Bei `prefers-reduced-motion` stehen die Figuren ohne Laufanimation.
- **R5:** Nur ES5, Chrome 86 (CEF), Cache-Version erhöhen.
- **R6 Balken-Ereignisse (Leon, 2026-12-12):**
  - Ob ein Ladevorgang ein Ereignis bekommt, entscheidet der Zufall mit einer Wahrscheinlichkeit, die sich anpasst (Leon, 2026-12-12):
    - Es gibt eine Grundwahrscheinlichkeit.
    - War beim letzten Laden ein Ereignis, wird ein neues unwahrscheinlicher.
    - Kam länger keins, wird eins wahrscheinlicher.
    - `localStorage` merkt sich `n`, die Ladevorgänge seit dem letzten Ereignis. Bei 0 kam beim letzten Laden eins.
    - Formel: `p(n) = min(max, base + step · n)`.
    - Standard in `CONFIG.events`: `base` 0,1, `step` 0,15, `max` 0,9. Das ergibt nach einem Ereignis 10 %, dann 25 %, 40 %, 55 %, 70 %, 85 % und höchstens 90 %.
    - Ohne gespeicherten Wert (erster Besuch) oder bei einem ungültigen gilt `n = 2` (40 %).
    - Dasselbe Ereignis kommt nie zweimal hintereinander (`lastEvent` gespeichert).
    - Für Getrollte wird ebenfalls gespeichert: Die Ereignisse betreffen nicht die Musik, R2 aus 006 gilt hier nicht.
  - Je Laden höchstens ein Ereignis. Welches es wird, entscheidet ebenfalls der Zufall.
  - Jedes Ereignis dauert höchstens etwa 5 s. Danach zeigen Balken und Prozentzahl wieder den echten Stand. Die Anzeige überholt den echten Stand nie dauerhaft.
  - Gilt für alle Spieler, auch für die Trollliste.
  - Jedes Ereignis hat mindestens drei Sprüche in de und en, augenzwinkernd, die Pointe am Satzende.
  - Die Ereignisse:
    1. **Rückwärts-Laden:** Der Balken startet bei 100 % und läuft auf 0 herunter („Heute laden wir mal von hinten.“), dann echter Stand.
    2. **Rückschlag:** Bei etwa 60 % fällt der Balken auf 20 % zurück („Eine Datei hatte Heimweh.“).
    3. **Falsches Ende:** Die Anzeige springt auf „100 % – fertig!“, kurz danach „War nur Spaß.“, dann echter Stand.
    4. **107 %:** Der Balken läuft über den Rand hinaus („Wir geben heute 107 %.“).
    5. **Windows-Restzeit:** Über dem Balken springt eine Restzeit: „Noch 3 Minuten … noch 2 Stunden … noch 4 Sekunden.“
    6. **Traitor schneidet durch** (mit Szene): Das Stück rechts vom Schnitt fällt herunter, der Fortschritt springt zurück. Ein Detective kommt und klebt es wieder an.
    7. **Innocent stolpert** (mit Szene): Der Innocent fällt hin, der Balken kippt ein Stück zurück, und der Traitor hilft ihm verdächtig freundlich auf.
  - Mit dem Ereignis spielt nur die Anzeige. Die echten Werte aus `SetFilesNeeded`/`SetStatusChanged` laufen weiter und gelten danach sofort.
  - Demo: `?event=<name>` erzwingt ein Ereignis, nur mit `demo=1`. Namen: `rueckwaerts`, `rueckschlag`, `falschesende`, `ueberlauf`, `restzeit`, `schnitt`, `stolpern`.

## Akzeptanzkriterien (Tests zuerst)

- **A1:**
  - Reine Funktion für die Lage der Figuren aus Fortschritt und Balkenbreite.
  - Der Innocent steht an der Spitze, der Traitor folgt mit kleiner werdendem Abstand.
  - Beide bleiben im Balken, auch bei 0 % und 100 %.
- **A2:** Zustandsautomat laufen, stehen, umschauen, Pointe. Stillstand wird nach n Sekunden erkannt (Ersatz-Uhr). Die Pointe kommt genau einmal.
- **A3:** Das Ende wird mit Ersatz-Zufall gewählt, alle Enden sind erreichbar, die Texte gibt es in de und en.
- **A3b Ereignisse:**
  - `p(n)` ergibt die Werte aus R6 (n = 0 bis 7, Deckel). Nach einem Ereignis wird `n` 0, ohne Ereignis n + 1. Ein ungültiger oder fehlender Speicherwert ergibt n = 2. Alle sieben Ereignisse sind erreichbar, keins zweimal hintereinander. Je Laden höchstens eins.
  - Jede Anzeige-Kurve endet spätestens nach 5,5 s auf dem echten Stand, mit Ersatz-Uhr.
  - Ändert sich der echte Stand während des Ereignisses, gilt danach der neue Wert.
  - `?event=` wirkt nur mit `demo=1`.
  - Sprüche in de und en vollständig.
- **A4:** Vorschaubilder je Ereignis in der Mitte des Ablaufs, dazu 1920×1080 und 1280×720 bei 0 %, 40 %, 90 % und 100 % sowie bei jeder Pointe. Gemessen wird, dass nichts Prozentzahl, Status und Kartennamen überdeckt.
- **A5 (Leon):** Abnahme im Browser per Demo, bei der der Fortschritt in etwa 20 s durchläuft.

## Entscheidungen Leon (2026-12-14)

- Die Pointe aus R3 (Innocent dreht sich um, eins der Enden) kommt bei 90 % statt 100 %, weil der echte Balken im Spiel höchstens 93 % zeigt.
- Sprüche, Restzeit und Pointen-Text stehen in einer Zeile unter dem Balken, die Figuren laufen in einer eigenen Spur darüber. Kartenname und Prozentzeile rücken dafür höchstens etwa 1 vh nach oben.
- Umfang laut Plan etwa 900 Zeilen: Stufe L, Review Opus high.
- Die Figuren stehen direkt auf dem Balken, nie links von seinem Anfang (x ≥ 0).
- Beim Start steht der Traitor bei 0, der Innocent mit Abstand davor; beide sind ab dem ersten Bild sichtbar und laufen beim Laden nicht herein.
- Kein Kuchen mehr: Das Ende „kuchen“ entfällt, dafür kommt „pfeifen“ (Banane, Winken, Pfeifen).
- Neue Reihenfolge im Ladebereich von oben nach unten: Kicker, Kartenname, Spur mit den Figuren, Balken, Spruchzeile, darunter Prozent (links) und Status mit Dateiname (rechts). Über den Figuren steht nur der Kartenname. Die Grenze „höchstens 1 vh Versatz“ für Kartenname und Prozentzeile fällt weg; neu gilt: Abstand des Blocks zum unteren Rand mindestens etwa 2 vh (umgesetzt: 3 vh), keine Überlappung mit der rechten Spalte, Kartenname auf seinem Platz (gemessen höchstens etwa 1,5 vh höher als zuvor).
