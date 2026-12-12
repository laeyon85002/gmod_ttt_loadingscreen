# Plan Spec 007

Eine Schicht (Seite). Neue Logik nur als reine Funktionen in `site/core.js`, `app.js` verdrahtet. Der Code von 006 wird umgebaut.

- **R1 Flucht:** `createFlee` ohne `max`/`finished`; `fleeTarget` bekommt als Mindestabstand `near` mal 2 (`far`). Ziel weiter im Fenster und frei von den gesperrten Flaechen; als Rueckfall ein Rasterlauf, damit immer ein Ziel gefunden wird. `app.js` misst die gesperrten Flaechen erst, wenn die Maus nah ist. `CONFIG.troll.fleeMax` entfaellt.
- **Hinweis statt Slogan:** `Core.sloganHidden(title, note)`; `#slogan` bekommt die Klasse `gone` (`visibility: hidden`), solange `#musicTitle` oder `#trollNote` sichtbar ist. `.hints` liegt absolut ueber der Slogan-Zeile (links, bricht um), die Kachelhoehe bleibt.
- **R2 Gummiband:** `rubberBand` ohne Nachschwingen: monoton von `from` auf 1 in `RUBBER_MS` (300), kein Wert ueber 1, kein Zurueckfallen.
- **R3:** `CONFIG.troll.muteMs` 2000, Vorgabe in `createButtonTroll` ebenso.
- **R4 Stumm wird geladen:** `createLoadingBar` (Segmente hoch, halten, rueckwaerts, mit Ersatz-Zufall und Ersatz-Uhr ueber `tick(ms)`), eingebaut in `createButtonTroll("laden")`: Ansicht `bar`, `barSay` (Spruch ueber dem Balken), `second` (zweites Feld). Zweiter Klick: Feld mit erstem Satz, nach `impatientMs` der zweite Satz und der Balken springt auf 0. Texte `troll_rewind_says` (mindestens 8) und `troll_impatient` (mindestens 4 Paare) in `lang.js`.
- **R5 Regler:** `SLIDER_TROLLS` = Rutsch, Wuerfel, Gummiband, `linkslauter`, `kaugummi`, `zitter`, `schuechtern`. `createReverse` und `umgekehrt` entfallen. Reine Bausteine: `leftLouderGain`/`leftLouderPos`, `createGum`, `jitterValue`/`createJitter`, `shyMove`/`shyGrabbable`, `approach` (verallgemeinertes `slideStep`). `createMusicPlayer.setGainMax(2)` fuer den Links-lauter-Regler, die wirksame Lautstaerke bleibt bei 1 gedeckelt.
- **R6:** nur ES5, kein `accent-color`, `?v=015`, Ausrichtung gemessen.
