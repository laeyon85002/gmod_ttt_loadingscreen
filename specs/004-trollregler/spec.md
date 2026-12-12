# Spec 004: Lautstärkeregler und Trollregler

**Branch**: `004-trollregler`
**Angelegt**: 2026-12-12
**Umfang**: Stufe M. Geschätzt etwa 400 Zeilen in einer Schicht (Seite), davon etwa 150 Tests.
- Kein Risikomerkmal, keine neue Schreibstelle außer `localStorage`.
- Größer als üblich für M, aber eine Schicht und reine Oberfläche. Deshalb ein Review mit Opus.

**Auslöser**: Leon wünscht sich am 2026-12-12 einen echten Lautstärkeregler. Dazu sollen bestimmte Spieler getrollt werden: Der Knopf springt weg, und statt des Reglers kommen absichtlich nervige Regler. Vorbild ist der bekannte Netz-Wettbewerb um den schlechtesten Lautstärkeregler. Die Umsetzung ist eigen, nichts wird kopiert.

## Was und warum

- **Alle Spieler:** Wer die Musik mag, aber leiser haben will, soll nicht nur „an/aus“ haben.
- **Freunde auf der Liste:** Sie bekommen einen kleinen Streich, der nach ein paar Versuchen aufgibt. Am Ende kommt jeder an den normalen Regler.

## Entschieden (Leon, 2026-12-12)

- Der normale Regler ist ein schmaler Schieberegler neben dem Lautsprecher in der Serverkachel. Er wird gespeichert wie die An/Aus-Wahl.
- Getrollt werden nur bestimmte SteamIDs (SteamID64) aus einer Liste in `config.js` (`troll.steamIds`), anfangs leer. Alle anderen merken nichts.
- **Fliehender Knopf:** Getrollte klicken auf den Lautsprecher, und er springt an eine zufällige Stelle in der Kachel. Das geht dreimal so, danach gibt er auf und bleibt.
- **Trollregler:** Je Laden wird einer gewürfelt und ersetzt den normalen Regler.
  - **Wurfregler:** Man zieht einen Ball zurück und lässt los. Er fliegt in einem Bogen über die Leiste, wo er landet, ist die Lautstärke.
  - **Rutschregler:** Der Regler gleitet nach dem Loslassen langsam zur Mitte (50 %) zurück. Gespeichert wird der Wert, bei dem er gerade steht.
  - **Binärregler:** Sieben Kästchen ergeben die Lautstärke als Binärzahl 0 bis 127, umgerechnet auf 0 bis 100 %.
  - **Würfelregler:** Ein Klick würfelt eine zufällige Lautstärke. Man würfelt, bis es passt.
- **Ausweg:** Nach etwa 15 Sekunden mit dem Trollregler erscheint klein „Okay, okay …“. Ein Klick darauf zeigt den normalen Regler für den Rest des Ladens.

## Anforderungen

- **R1 Lautstärke:**
  - Wirksame Lautstärke = GMod-`volume` × Dämpfung (Spec 003) × eigener Reglerwert (0 bis 1, Standard 1).
  - Der Reglerwert steht in `localStorage` unter einem eigenen Schlüssel.
  - Fehler beim Speicher bedeuten Standard 1, ohne dass ein Fehler auftritt.
  - Eine Änderung wirkt sofort, auch während eines Fades (wie bei Befund 5 in Spec 003).
- **R2 Normaler Regler:**
  - `<input type="range">`, beschriftet in de und en.
  - Er ändert die Höhe der Serverkachel nicht und überdeckt nichts.
  - Bei „Musik aus“ bleibt er sichtbar, aber ausgegraut.
  - Ziehen auf einen Wert über 0 bei „aus“ schaltet nicht ein (Ein und Aus macht der Knopf).
- **R3 Wen trollen:**
  - Ob jemand getrollt wird, entscheidet eine reine Funktion aus `steamid` (aus `GameDetails` oder `?s=`) und `troll.steamIds`.
  - Ohne SteamID wird niemand getrollt.
  - Der Demo-Parameter `?troll=1` erzwingt den Streich und `?troll=<art>` eine bestimmte Art (für die Abnahme).
- **R4 Fliehender Knopf:**
  - Drei Fluchten an zufällige Stellen innerhalb der Serverkachel, nie über den Text der Kachel hinaus.
  - Die Fluchten zählen je Laden und werden nicht gespeichert.
  - Beim vierten Klick wirkt der Knopf normal.
  - Mit der Tastatur (Enter oder Leertaste) flieht er nicht, damit die Bedienung ohne Maus möglich bleibt.
- **R5 Trollregler:**
  - Jeder Trollregler liefert einen Wert von 0 bis 1 über dieselbe Schnittstelle wie der normale Regler. Die Werte werden gespeichert.
  - Die Rechenlogik ist rein und in `core.js` getestet:
    - Bogen und Landepunkt des Wurfs
    - Rückgleiten des Rutschreglers über die Zeit
    - Umrechnung der Binärzahl
    - Würfelwert
  - Ein Trollregler setzt nie mehr als die wirksame Lautstärke aus R1 (höchstens die gedämpfte GMod-Lautstärke).
- **R6 Ausweg:**
  - Der Link „Okay, okay …“ erscheint nach `troll.giveUpMs` (Standard 15000).
  - Danach steht der normale Regler da.
  - Sprachschlüssel in de und en, mit augenzwinkerndem Ton.
- **R7 Rechenlast:**
  - Animationen nur per `requestAnimationFrame` und nur, solange sich etwas bewegt.
  - Keine dauernde Schleife, die den Ladevorgang von GMod bremst.
- **R8 ES5 und Cache:** nur ES5. Die Cache-Version in `index.html` wird erhöht.

## Akzeptanzkriterien (Tests zuerst)

- **A1:** Wer getrollt wird (R3). Getestet:
  - SteamID in der Liste, nicht in der Liste, keine ID, leere Liste
  - `?troll=1` und `?troll=<art>`
- **A2:** Lautstärkekette und Speicher (R1). Getestet:
  - Grenzen
  - werfender Speicher
  - Änderung während eines Fades
- **A3:** Rechenkerne der Trollregler (R5), je Regler ein Test mit festen Zufallswerten:
  - Wurf: Landepunkt für Anfangsgeschwindigkeit und Winkel, begrenzt auf 0 bis 1
  - Rutsch: Wert nach t Sekunden bewegt sich auf 0,5 zu und überschießt nie
  - Binär: alle Kästchen an ergibt 1, keins ergibt 0, Einzelbits
  - Würfel: Wert immer in 0 bis 1
- **A4:** Fliehender Knopf (R4) als Zustandsfunktion:
  - Drei Fluchten, dann normal
  - Positionen innerhalb der Grenzen
  - Tastatur flieht nicht
- **A5:** Ausweg (R6) mit einer Ersatz-Uhr: vor 15 s nichts, danach Link, nach Klick normaler Regler.
- **A6:** Sprachschlüssel de und en vorhanden, ES5-Test grün, alle `?v=` gleich und erhöht.
- **A7:** Vorschaubilder 1920×1080 für:
  - den normalen Regler
  - jeden der vier Trollregler (`?troll=<art>`)
  - den Ausweg-Link
- **A8 Abnahme im Spiel (Leon):** Eine eigene SteamID in die Liste setzen, joinen und den Streich erleben. Danach die ID wieder entfernen.

## Nicht Teil dieser Spec

- Kein Trollen per Zufall für alle.
- Keine Trollregler mit Mikrofon, Bewegungssensor oder Ton-Ausgabe außer der Musik.
