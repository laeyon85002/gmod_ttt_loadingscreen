# Spec 006: Spaßregler für alle, echte Trolle für die Liste

**Branch**: `006-trolle-2`
**Angelegt**: 2026-12-12
**Umfang**: Stufe M (Opus-Review wegen Größe). Geschätzt etwa 600 Zeilen in einer Schicht (Seite), davon etwa 250 Tests.
- Kein Risikomerkmal: keine neue Schreibstelle außer `localStorage`, kein Dienst.

**Auslöser**: Leon am 2026-12-12, nach dem Test von Spec 004. Die Spaßregler, mit denen man wirklich einstellen kann, sollen alle bekommen. Wer auf der Trollliste steht, soll die Musik **nicht** abschalten können und mehr und gemeinere Regler bekommen.

## Entschieden (Leon, 2026-12-12)

- **Normale Spieler:** Bei jedem Laden wird einer gewürfelt: normaler Regler, Binärregler oder Wurfregler. Alle drei stellen die Lautstärke wirklich ein, die Wahl wird gespeichert (wie in Spec 004). Der Lautsprecher-Knopf schaltet wie bisher an und aus und flieht nicht.
- **Leute auf der Trollliste** (`troll.steamIds`):
  - Sie können die Musik nicht abschalten.
  - Es gibt keinen Ausweg „Okay, okay …“ mehr.
  - Je Laden wird ein Troll gewürfelt.
  - Die Musik läuft für sie mit mindestens `troll.minGain` (Standard 0,4) der gedämpften GMod-Lautstärke.
  - Der einzige Ausweg bleibt `snd_musicvolume 0` in GMod. Das ist gewollt.
- **Trolle** (zwölf, alle mit Pointe, keiner schaltet wirklich ab):
  1. **Rutschregler** (aus 004): gleitet zurück auf die Mitte.
  2. **Würfelregler** (aus 004): würfelt nur Werte ab `minGain`.
  3. **Bildschirm-Flucht:** Lautsprecher und Regler springen an eine andere Stelle auf dem ganzen Bildschirm, sobald die Maus näher als etwa 80 px kommt. Sie bleiben im Fenster, überdecken nicht Kartenname und Fortschritt und kommen nach Ende der Flucht zurück in die Pille.
  4. **Endlos-Bestätigung:** Der Aus-Knopf fragt „Musik wirklich aus?“, dann „Ganz sicher?“, dann „Auch wenn sie traurig ist?“ und so weiter. Mindestens zwölf Fragen in de und en, danach von vorn mit Zählung („Frage 13 von ∞“). „Nein“ bricht ab, „Ja“ fragt weiter.
  5. **Ablauf-Stumm:** Aus wirkt, nach 5 s kommt die Musik zurück, mit dem Hinweis „Ihre Stummschaltung ist abgelaufen.“ Der Knopf zeigt danach wieder „an“.
  6. **Stumm wird geladen:** Ein eigener kleiner Balken „Stummschaltung wird geladen …“ läuft schnell auf 99 % und bleibt dort. Ein Klick darauf zeigt „Fast geschafft.“
  7. **Umgekehrter Regler:** Leiser schieben macht lauter. Nach jedem Loslassen kehrt sich die Richtung um, ein kleiner Pfeil zeigt die aktuelle Richtung falsch an.
  8. **Gummiband:** Der Regler schnellt nach dem Loslassen auf ganz laut zurück, mit kurzem Nachschwingen.
  9. **Captcha:** „Wähle alle Bilder mit Traitorn“ mit einem 3×3-Raster aus Symbolen (Emoji oder SVG, keine fremden Bilder). Jede Auswahl ist falsch („Leider falsch. Einer davon war der Detektiv.“), danach kommt ein neues Rätsel.
  10. **Falscher Knopf:** Der Aus-Knopf spielt stattdessen das nächste Stück, jedes Mal etwas lauter (+10 %, höchstens die volle gedämpfte Lautstärke).
- Bildschirm-Flucht, Endlos-Bestätigung, Ablauf-Stumm, Stumm wird geladen, Captcha und Falscher Knopf betreffen den **Knopf**. Rutsch, Würfel, Umgekehrt und Gummiband betreffen den **Regler**. Je Laden wird je ein Knopf-Troll und ein Regler-Troll gewürfelt.

## Anforderungen

- **R1 Auswahl:**
  - Eine reine Funktion entscheidet aus SteamID, Liste und Zufall, was der Spieler bekommt: normal mit Regler, Binär oder Wurf, oder getrollt mit Knopf-Troll und Regler-Troll.
  - Die Demo-Parameter: `?troll=1` erzwingt einen gewürfelten Troll, `?troll=<knopf>,<regler>` eine bestimmte Paarung, `?fun=regler|binaer|wurf` den Regler für Normale. Sie gelten nur mit `?demo=1` (wie in Spec 004).
- **R2 Kein Abschalten:**
  - Für Getrollte gibt es keinen Zustand, in dem die wirksame Lautstärke dauerhaft unter `minGain` × gedämpfte GMod-Lautstärke liegt.
  - Ablauf-Stumm ist die einzige Ausnahme, und dort höchstens 5 s.
  - Die gespeicherte An/Aus-Wahl und die Lautstärke eines Getrollten werden nicht verändert. Wird er von der Liste genommen, hat er seine alte Einstellung.
- **R3 Normale Spieler:**
  - Wurf- und Binärregler verhalten sich wie in Spec 004, ohne Fluchten und ohne Ausweg-Link.
  - Der Lautsprecher folgt der Lautstärke (`speakerIcon`).
- **R4 Rechenlast:** Animationen nur per `requestAnimationFrame` und nur, solange sich etwas bewegt. Die Bildschirm-Flucht hört auf `mousemove` mit Drosselung, ohne Dauerschleife.
- **R5 Texte:**
  - Alle Texte in de und en, augenzwinkernd, ganze Sätze, Pointe am Ende.
  - Captcha-Kategorien und Bestätigungsfragen sind Listen in `lang.js`.
- **R6 Aufbau:**
  - Neue Logik als reine Funktionen in `core.js`, also Auswahl, Zustandsautomaten je Troll, Kurven von Gummiband und Rutsch, Captcha-Bewertung und Fluchtziel.
  - `app.js` verdrahtet nur.
  - Der Code aus Spec 004 wird wiederverwendet, nicht verdoppelt.
- **R7:** nur ES5, nur CSS für Chrome 86 (kein `accent-color`), Cache-Version erhöhen.

## Akzeptanzkriterien (Tests zuerst)

- **A1 Auswahl:**
  - Normale bekommen nie einen Troll.
  - Getrollte bekommen immer einen Knopf- und einen Regler-Troll.
  - Demo-Parameter nur mit `demo=1`.
  - Ungültige Werte führen zum Normalfall.
- **A2 Kein Abschalten:** Für jeden Troll wird ein Ablauf aus Klicks, Ziehen und Zeit simuliert. Die wirksame Lautstärke liegt nie länger als 5 s unter der Grenze.
- **A3 je Troll:**
  - Endlos-Bestätigung: die Frage nach n Klicks, „Nein“ setzt zurück.
  - Ablauf-Stumm: Rückkehr nach 5 s mit Ersatz-Uhr.
  - Stumm wird geladen: bleibt bei 99 %.
  - Umgekehrter Regler: Richtung wechselt nach dem Loslassen.
  - Gummiband: Endwert 1.
  - Captcha: jede Auswahl falsch, ein neues Rätsel folgt.
  - Falscher Knopf: nächstes Stück, Lautstärke +10 %, gedeckelt.
  - Bildschirm-Flucht: Ziel im Fenster, nie über den gesperrten Flächen.
- **A4:** Normale Regler speichern Werte wie in Spec 004, und der Lautsprecher folgt ihnen.
- **A5:** Gespeicherte Werte eines Getrollten bleiben unverändert.
- **A6:** Sprachschlüssel de und en vollständig, ES5-Test grün, Cache-Version erhöht.
- **A7:** Vorschaubilder 1920×1080 und 1280×720: die drei normalen Regler, je Troll ein Bild. Dazu die Ausrichtung je Element in der Pille gemessen (Mitte ±1 px), wie nach Spec 004 nachgeholt.
- **A8 Abnahme (Leon):** Im Browser über die Demo-Parameter. Im Spiel trifft es Eclipse.

## Nicht Teil dieser Spec

- Mikrofon, Kamera, Bewegungssensor
- Trolle außerhalb der Musik, etwa an Kartenname oder Fortschritt
