# Spec 008: Ladebalken als Mini-Szene

**Branch**: `008-balkenszene`
**Angelegt**: 2026-12-12
**Umfang**: Stufe M. Geschätzt etwa 200 Zeilen in einer Schicht (Seite, SVG und CSS), davon etwa 60 Tests. Kein Risikomerkmal.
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
  - Zufällig eins von mehreren Enden: Der Traitor tut, als hätte er nur Kuchen geschnitten. Oder der Innocent zieht eine Banane und der Traitor flieht. Oder beide winken.
  - Mindestens drei Enden.
  - Ein kurzer Text in de und en ist erlaubt, etwa „Nur Kuchen, ehrlich!“.
- **R4 Rücksicht:**
  - Die Szene überdeckt weder Prozentzahl noch Statuszeile, noch die Flächen, die die Bildschirm-Flucht aus 006/007 sperrt.
  - Sie läuft nur per CSS-Animation oder `requestAnimationFrame` und hält an, solange sich nichts bewegt.
  - Bei `prefers-reduced-motion` stehen die Figuren ohne Laufanimation.
- **R5:** Nur ES5, Chrome 86 (CEF), Cache-Version erhöhen.

## Akzeptanzkriterien (Tests zuerst)

- **A1:**
  - Reine Funktion für die Lage der Figuren aus Fortschritt und Balkenbreite.
  - Der Innocent steht an der Spitze, der Traitor folgt mit kleiner werdendem Abstand.
  - Beide bleiben im Balken, auch bei 0 % und 100 %.
- **A2:** Zustandsautomat laufen, stehen, umschauen, Pointe. Stillstand wird nach n Sekunden erkannt (Ersatz-Uhr). Die Pointe kommt genau einmal.
- **A3:** Das Ende wird mit Ersatz-Zufall gewählt, alle Enden sind erreichbar, die Texte gibt es in de und en.
- **A4:** Vorschaubilder 1920×1080 und 1280×720 bei 0 %, 40 %, 90 % und 100 % sowie bei jeder Pointe. Gemessen wird, dass nichts Prozentzahl, Status und Kartennamen überdeckt.
- **A5 (Leon):** Abnahme im Browser per Demo, bei der der Fortschritt in etwa 20 s durchläuft.
