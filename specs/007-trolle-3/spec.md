# Spec 007: Trolle nachschärfen nach Leons Test

**Branch**: `007-trolle-3`
**Angelegt**: 2026-12-12
**Umfang**: Stufe M. Geschätzt etwa 350 Zeilen in einer Schicht (Seite), davon etwa 150 Tests. Kein Risikomerkmal.

**Auslöser**: Leon hat Spec 006 am 2026-12-12 im Browser getestet. Die Punkte sind wortnah übernommen.

## Anforderungen

- **R1 Bildschirm-Flucht ohne Ende:**
  - Die Flucht hört nie auf, es gibt also kein `fleeMax` mehr für diesen Troll.
  - Mit der Maus ist der Knopf praktisch nie erreichbar. Die Ziele springen weit genug weg, nicht in die Nähe des Zeigers.
  - Gelingt der Klick doch (etwa per Tastatur), erscheint der Hinweis sauber lesbar in der Kachel. Er überdeckt den Slogan nicht, wie bisher bei „Die Musik bleibt an. Sie ist eben beliebt.“.
  - **Gilt für alle Hinweise in der Slogan-Zeile:** Solange ein Hinweis sichtbar ist, wird der Slogan ausgeblendet. Der Hinweis steht linksbündig an seiner Stelle und bricht bei Bedarf um. Die Kachelhöhe bleibt gleich, wie in 006.
- **R2 Gummiband ohne Nachschwingen:**
  - Nach dem Loslassen schnellt der Regler auf ganz laut und bleibt dort sofort stehen.
  - Er prallt nicht gegen die Kante und wippt nicht zurück.
  - Das gilt auch für jedes andere Zurückschnellen, das am Ziel nachschwingt.
- **R3 Ablauf-Stumm:** Die Stummschaltung dauert 2 s statt 5 s (`troll.muteMs` 2000). Sie bleibt einmal je Laden möglich (Befund 1 aus 006).
- **R4 Stumm wird geladen, neu:**
  - Bei 99 % läuft der Balken manchmal rückwärts, je Laden ein- bis zweimal, Zeitpunkt zufällig. Über dem Balken steht dann ein Spruch wie „Das war so nicht geplant.“ oder „Moment, da ist was schiefgelaufen.“, mindestens acht Sprüche in de und en. Danach läuft er wieder bis 99 %.
  - Ein erneuter Klick auf den Lautsprecher bei offenem Balken öffnet unter dem Balkenfeld im Dialog ein zweites Feld. Es zeigt zuerst „Sei nicht so ungeduldig.“, kurz danach „Aus diesem Grund haben wir den Ladefortschritt zurückgesetzt.“. Der Balken springt auf 0 % und lädt neu.
  - Weitere Klicks wiederholen das, mit wechselnden Sprüchen (mindestens vier Paare in de und en).
- **R5 Neue Regler-Trolle (nur für die Trollliste):** Der umgekehrte Regler fällt weg, mit Pfeil und Richtungswechsel. Dafür kommen vier neue:
  - **Links lauter:** Nach links schieben macht lauter, dauerhaft gleich herum. Ganz links liegen 200 % der normalen Lautstärke, ganz rechts `minGain`. Die wirksame Lautstärke ist gedeckelt bei `audio.volume = 1`. Die Anzeige zeigt den Prozentwert, etwa „180 %“.
  - **Kaugummi:** Der Knopf folgt der Maus nur mit einem Zehntel der Bewegung. Nach dem Loslassen zieht er sich langsam auf den Wert vor dem Ziehen zurück, mindestens aber auf `minGain`.
  - **Zitter:** Der Knopf zittert ständig um einige Prozent, Werte unter `minGain` hält er nie. Die Bewegung läuft nur per `requestAnimationFrame` und nur, solange die Seite sichtbar ist.
  - **Schüchterner Knopf:** Der Knopf rutscht auf der Leiste vor der Maus weg. Erreichbar ist er nur ganz rechts, also bei voller Lautstärke.
  - Damit gibt es sieben Regler-Trolle: Rutsch, Würfel, Gummiband, Links lauter, Kaugummi, Zitter, Schüchtern.
  - Demo-Namen: `linkslauter`, `kaugummi`, `zitter`, `schuechtern`. `umgekehrt` wird zum Normalfall wie jeder unbekannte Name.
- **R6:** Die Regeln aus 006 gelten weiter:
  - Kein Abschalten (R2 von 006, Test A2 mit Gesamtzeit unter der Grenze).
  - Alles mittig in der Pille (±1 px).
  - Der Dialog links neben der Kachel.
  - Nur ES5, Chrome 86.
  - Cache-Version auf `?v=015`.

## Akzeptanzkriterien (Tests zuerst)

- **A1:**
  - Die Flucht läuft nach beliebig vielen Sprüngen weiter.
  - Das Fluchtziel liegt mindestens `fleeNear` × 2 vom Zeiger entfernt und im Fenster.
  - Die gesperrten Flächen bleiben frei.
- **A2:** Während ein Hinweis sichtbar ist, ist der Slogan unsichtbar. Gemessen wird keine Überdeckung zwischen Hinweis und Slogan sowie gleiche Kachelhöhe.
- **A3:** Gummiband endet ohne Überschwingen, der Wert überschreitet 1 nie und fällt am Ende nicht zurück.
- **A4:** Ablauf-Stumm kehrt nach 2000 ms zurück, mit Ersatz-Uhr gemessen.
- **A5:**
  - Der Balken läuft bei 99 % rückwärts, mit Ersatz-Zufall und Ersatz-Uhr.
  - Ein zweiter Klick zeigt das zweite Feld mit beiden Texten in Folge und setzt den Balken auf 0.
- **A6:**
  - Links lauter: links 200 %, rechts `minGain`, wirksame Lautstärke ≤ 1.
  - Kaugummi: ein Zehntel der Bewegung, Rückzug ≥ `minGain`.
  - Zitter: nie unter `minGain`, ohne Schleife bei verborgener Seite.
  - Schüchtern: Der Knopf ist nur bei 1 greifbar.
  - `umgekehrt` existiert nicht mehr.
- **A7:** Vorschaubilder 1920×1080 und 1280×720:
  - je neuer Regler-Troll
  - Ladebalken rückwärts mit Spruch
  - zweites Feld „Sei nicht so ungeduldig.“
  - Hinweis statt Slogan

  Dazu die Ausrichtung gemessen.
- **A8 (Leon):** Abnahme im Browser über die Demo-Links.


## Nachtrag 2026-12-12: Leons Abnahme im Browser

- **R7 Links lauter:** Der Regler macht nur lauter. Ganz rechts liegen 100 %, ganz links 200 % der normalen Lautstärke. Werte unter 100 % gibt es bei diesem Regler nicht mehr.
- **R8 Zitter:** Der Ausschlag wird deutlich größer, etwa ±15 % statt ±5 %, gut sichtbar.
  - Weiterhin nie unter `minGain` und nie über 1.
  - Die Basis wird auf [minGain + amp, 1 − amp] geklemmt, wie in Review 007, Befund 2.
- **R9 Stumm wird geladen:**
  - Der Balken lädt allgemein langsamer: bis 99 % etwa 20 s statt bisher etwa 8 s.
  - Macht der Spieler am Regler leiser, läuft der Balken zurück, proportional zum Leiserwerden. Lauter machen bringt ihn nicht vor.
  - Jeder weitere Klick auf den Lautsprecher macht die Musik zusätzlich 10 % lauter, gedeckelt bei `gainMax`. Das zweite Feld zeigt dazu einen weiteren Satz, etwa „Und zur Strafe ist es jetzt etwas lauter.“ (mindestens drei Varianten, de und en).
- **A9:** Tests für R7 bis R9 zuerst, rot gegen den Stand nach 007.
  - Links lauter: rechts 1, links 2, nie unter 1.
  - Zitter: Ausschlag mindestens 0,12, auch bei Basis 0 und 1.
  - Balken: Dauer bis 99 % mindestens 18 s mit Ersatz-Uhr; leiser um x senkt den Balken; lauter senkt nicht.
  - Weitere Klicks: `gain` steigt je Klick um 0,1 bis `gainMax`, ein Text erscheint.
