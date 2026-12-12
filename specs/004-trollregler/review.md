# Review Spec 004 Lautstaerkeregler und Trollregler

Alle Tests: `site/test/fixes004.test.js` (vorher rot, jetzt gruen); `npm test` in `site/`: 191 Tests, 0 Fehler, stylelint sauber.

| Nr | Einstufung | Befund | Behebung | Test |
| --- | --- | --- | --- | --- |
| 1 | wichtig | Hinweis "Musik aus, Klick zum Abspielen" ueberdeckte TTT2-Pille bzw. Binaer-Kaestchen | `.musictitle` steht unter der Ton-Pille an der Stelle von "Okay, okay ...", rechtsbuendig; bei beiden gleichzeitig hat der Hinweis Vorrang (`.musictitle:not(.hide) + .trollout`), Kachel bleibt gleich hoch. Vorschau: `D:\Caches\runs\gmod_ttt_loadingscreen\004-korrektur\*_blockiert.png` | "review 1/2/8: hint under the sound pill ..." |
| 2 | gering | `accent-color` gibt es erst ab Chrome 93, CEF 86 ignoriert es | Regler mit `-webkit-appearance: none`, `::-webkit-slider-runnable-track`, `::-webkit-slider-thumb`; Kaestchen mit `appearance: none` und `:checked`; Lila wie bisher. Nur Eigenschaften, die Chrome 86 kennt (stylelint-Plugin auf Chrome 86 gruen) | gleicher Test (kein `accent-color`, Pseudoelemente vorhanden) |
| 3 | gering | Flucht-Knopf rechnete mit `getBoundingClientRect`, ohne Eckradius, konnte auf der Ton-Pille landen | `Core.createFlee` kennt `edge` (Rand) und `avoid` (Pille); `app.js` nutzt `clientWidth`/`clientHeight`, Rand 20 px, Pille aus `#soundChip` | "review 3: the flee area ...", "... never covers the sound pill", "... measures the inner size" |
| 4 | gering | Abbruch des Rutschreglers speicherte den hoerbaren Wert nicht | `settleGain()` in `stopAnimation` und im `onChange` des Auswegs | "review 4: a cancelled glide ..." (Quelltextpruefung, app.js ist eine IIFE ohne DOM-Test) |
| 5 | gering | `#troll` wurde bei "Musik aus" nicht ausgegraut | `Core.volumeDimmed(s)`; `app.js` blendet `#volume` und `#troll` damit ab, `.troll.dim` | "review 5: the volume area is dimmed ..." |
| 6 | gering | `|| true` machte die Assertion in `troll.test.js` wirkungslos | durch echte Pruefung ersetzt (keine doppelten Leerzeichen im Ausweg-Text) | `troll.test.js` "A6: ... full sentences" |
| 7 | Testluecke | `?troll=` ohne `demo=1` und Tastaturerkennung ungetestet | `Core.trollForced(demo, value)` und `Core.isKeyboardClick(e)` aus `app.js` herausgezogen und getestet | "review 7: ?troll= only counts with demo=1", "review 7: only a click without position ..." |
| 8 | gering | toter Code `.brand .facts i` | entfernt | Test zu Nr. 1/2 (`!/\.facts i\b/`) |

Grenze: Der Zustand "Binaer, Musik an" ist headless nicht zu fotografieren (Autoplay wird blockiert, Seite zeigt immer "blockiert"). Die Kaestchen im Haken-Zustand sind nur im Code geprueft.

## Gegenprobe (Orchestrator, 2026-12-12)

Neue Tests auf aa18a12 mit style.css, index.html, core.js und app.js von 7009315 in einer Wegwerfkopie: 9 rot von 191. Auf aa18a12: 191 gruen.
