# Spec 005: Kachel „Modus und Rollen“

**Branch**: `005-rollen`
**Angelegt**: 2026-12-12
**Umfang**: Stufe L. Geschätzt etwa 500 Zeilen in drei Teilen (Server-Addon, Dienst, Seite), davon etwa 200 Tests.
- Risikomerkmale: Das Meldeformat am Ingest ändert sich (neues Feld), dazu kommen eine neue Schreibstelle in D1 und ein neuer öffentlicher Lesepfad.

**Auslöser**: Leon wünscht sich am 2026-12-12 eine eigene Kachel für den Modus und die aktivierten Rollen. Seine Entscheidungen: Die Daten kommen automatisch vom Server. Die Rollen erscheinen als farbige Pillen mit Namen. In der Kachel stehen nur Modus und Rollen.

## Was und warum

Wer joint, weiß oft nicht, welche TTT2-Rollen gerade an sind. Ein Jester oder Serienkiller ändert, wie man spielt. Die Kachel zeigt es schon beim Laden. Sie bleibt dabei aktuell, ohne dass jemand eine Liste pflegt.

## Anforderungen

- **R1 Server-Addon:**
  - `loadingscreen_report` meldet mit der bestehenden Meldung die aktuell **aktivierten** Rollen.
  - Je Rolle gehen Name (interner Name, z. B. `jester`), Anzeigename de und en (soweit serverseitig ermittelbar) , Farbe (RGB der TTT2-Rollenfarbe) und Team (`defaultTeam`, als Text, etwa `innocents`, `traitors`, `jesters`) mit.
  - Deaktivierte Rollen fehlen.
  - Ist `ttt_newroles_enabled` aus, gehen nur die Grundrollen mit (Innocent, Traitor, Detective).
  - Die Meldung geht nur bei einer Änderung oder höchstens alle paar Minuten mit, nicht bei jeder Meldung neu.
  - Der Plan klärt, wie TTT2 „aktiviert“ feststellt. Gegen echten Code geprüft wird es mit dem TTT2-Quelltext, nicht aus dem Gedächtnis.
- **R2 Dienst:**
  - Der Ingest nimmt die Rollenliste an, prüft sie (Anzahl, Längen, Farbwerte 0–255, nur erlaubte Zeichen) und speichert den letzten Stand je Server.
  - Alte Melder ohne das Feld bleiben gültig.
  - Ein Lesepfad liefert Modus und Rollen. Neuer Endpunkt oder Erweiterung von `/v1/online` entscheidet der Plan.
  - Grenzen des Free-Tier: 50 Abfragen je Aufruf, 100 gebundene Werte je Anweisung, 10 ms CPU.
- **R3 Seite:**
  - Neue Kachel in der rechten Spalte mit Überschrift und Modus-Pille („TTT2“) im Kopf. Darunter stehen die Rollen nach Team gruppiert (Variante B aus `mockups/rollen.html`, Leon 2026-12-12): eine Zeile „Unschuldige“ (Team innocents), eine Zeile „Verräter“ (traitors), eine Zeile „Andere“ (jedes andere Team). Links steht der Gruppenname, rechts die farbigen Pillen. Leere Gruppen fallen weg.
  - Die TTT2-Pille verschwindet aus der Serverkachel.
  - Reihenfolge: in jeder Gruppe die Grundrolle zuerst (Innocent, Detective bzw. Traitor), dann alphabetisch nach Anzeigename.
  - Die Schrift auf jeder Pille ist lesbar, je nach Helligkeit der Rollenfarbe hell oder dunkel (Kontrast nach WCAG mindestens 4,5:1).
  - Bei mehr Rollen als Platz: je Gruppe höchstens zwei Zeilen, dazu „+x“ mit den übrigen Namen im Tooltip.
  - Ohne Daten (Dienst nicht erreichbar, alter Melder) fällt die Kachel weg und die rechte Spalte rückt ohne Lücke zusammen (wie in Spec 002).
  - Anzeigename nach Sprache der Seite. Fehlt er, wird der interne Name lesbar gemacht (`serialkiller` → „Serialkiller“).
- **R4 Sicherheit:** Namen und Farben kommen vom eigenen Server, werden aber wie fremde Daten behandelt. Auf der Seite gilt: nur `textContent`, Farben nur als geprüfte Zahlen.
- **R5 Demo:** `?demo=1` zeigt eine Beispielliste mit typischen TTT2-Rollen.

## Akzeptanzkriterien (Tests zuerst)

- **A1:** Addon-Logik (rein, mit wasmoon getestet):
  - Auswahl der aktivierten Rollen
  - Grundrollen bei abgeschalteten neuen Rollen
  - Gleichbleibende Liste löst keine neue Meldung aus
- **A2:** Ingest:
  - gültige Liste, zu lange Liste, kaputte Farbe, fremde Zeichen, Feld fehlt (alter Melder)
  - Speichern ersetzt den alten Stand
- **A3:** Lesepfad liefert den letzten Stand, leer ohne Daten.
- **A4:** Seite (reine Funktionen in `core.js`):
  - Reihenfolge
  - Textfarbe nach Kontrast
  - Kürzung mit „+x“
  - Anzeigename mit Rückfall
  - Kachel fällt ohne Daten weg
- **A5:** Vorschaubilder 1920×1080: wenige Rollen, viele Rollen, keine Daten.
- **A6 Abnahme (Leon):** Auf dem PC-Server eine Rolle an- und ausschalten. Nach dem nächsten Join stimmt die Kachel.

## Nicht Teil dieser Spec

- Rollen-Icons
- Rundenzeit, Rundenzahl, Karma
- Wahrscheinlichkeiten oder Spielerzahlen je Rolle
