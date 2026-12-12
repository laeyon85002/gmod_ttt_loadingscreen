# Review Spec 007: Befunde und Behebung

Review des Orchestrators am Stand `79ff638`. Behoben in `438939a`, Tests in `site/test/review007.test.js` (vor der Korrektur alle rot).

| Nr | Einstufung | Befund | Behebung | Test |
| --- | --- | --- | --- | --- |
| 1a | wichtig | Parkt die Maus auf der Heimstelle, kehrt die Pille nach `fleeReturnMs` unter sie zurueck, der Klick gelingt. | `Core.createFleeHome`: Rueckkehr nur, wenn die zuletzt bekannte Maus weiter als `fleeNear` von der Heimstelle (Geist) entfernt ist, sonst neuer Timer. Im Browser geprueft: 9,6 s mit geparkter Maus bleibt die Pille weg, nach dem Wegbewegen kehrt sie in 4,5 s heim. | F1a (2 Tests) |
| 1b | wichtig | Von der Drosselung verworfene Mausereignisse wurden nicht nachgeholt. | `Core.createTrailing`: der letzte verworfene Aufruf laeuft am Ende der 40-ms-Pause; `app.js` merkt sich die Maus bei jedem Ereignis (`lastMouse`). | F1b, F1 (Verdrahtung) |
| 2 | wichtig | Zitter: bei Basis <= `minGain - amp` lieferte jeder Wert `minGain`, der Knopf stand still. | `jitterValue` klemmt die Basis vorher auf [`minGain + amp`, `1 - amp`]. | F2 (Basis 0, 1, minGain, 0.98, 0.5; auch ueber `createJitter`) |
| 3 | gering | Links lauter mit Falschem Knopf: bei Regler 1,8 setzte „falsch“ auf 1, die Musik wurde leiser. | Neuer Wert `min(gainMax, max(alt, louder(alt)))`; der Spieler meldet `gainMax()`. | F3 |
| 4 | gering | Schuechtern: Entscheidung des Orchestrators, einstellbar ist nur volle Lautstaerke. | `Core.shyStart` (immer 1, die Lautstaerke wird beim Start auf 1 gesetzt) und `Core.shyHeld` (gegriffen und nach links gezogen: der Knopf folgt kurz, rutscht nach 60 ms zurueck nach rechts und bleibt bei 1). | F4 |
| 5 | gering | Links lauter: bei gespeicherter Lautstaerke unter `minGain` stand beim Start „10 %“ statt „40 %“. | `Core.leftLouderStart`: Anzeige aus `leftLouderGain(Position)`. | F5 |
| 6 | gering | Umbruch der Hinweise bei 1024x768. | Gemessen (siehe `measure.txt`, Abschnitt „Review 007, Befund 6“): alle fuenf Hinweise in de und en, 1024x768, 1280x720 und 1920x1080, eine Zeile, kleinster Abstand zum rechten Kachelrand 54,3 px (Grenze 4 px), Kachelhoehe unveraendert. Kein CSS-Eingriff. | A2 (Zeichenzahl <= 48) |
| 7 | gering | Testname „a second click does not restart the bar“ passte nicht mehr zum Verhalten seit 007. | Name und Meldung angepasst, Test prueft nun den Reset des Balkens nach 1,8 s. | trolle2 „A3 loading mute“ |
| 8 | gering | `troll_mute_spent` war kein ganzer Satz mit Verb. | de „Deine Stummschaltung ist leider aufgebraucht.“ (45 Zeichen), en „Sorry, your one mute is used up.“ (32). | F8 |

Alte Tests angepasst: `trolle2` und `trolle3` pruefen die Drosselung nun an `Core.createTrailing({ ms: 40`; die Zitter-Nahe-Pruefung nutzt die geklemmte Basis.

Hinweis zu Befund 4: Weil der Knopf bei 1 beginnt und `shyMove` bei 1 stehen bleibt, bewegt er sich ohne Gegriffenwerden nicht mehr. Das folgt aus der Entscheidung („einstellbar ist nur volle Lautstaerke“), ist aber ein sichtbarer Unterschied zu R5 der Spec („rutscht auf der Leiste vor der Maus weg“).

## Gegenprobe (Orchestrator, 2026-12-12)

Ruecknahme von core.js, app.js und lang.js auf 438939a^ in einer Wegwerfkopie: 11 von 262 Tests rot. Mit Korrektur 262 gruen.
