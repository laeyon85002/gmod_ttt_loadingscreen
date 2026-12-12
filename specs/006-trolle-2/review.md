# Review Spec 006: Befunde und Behebung

Stand der Prüfung `97e52d0`. Alle Tests in `site/test/trolle2.test.js`.

| Nr | Stufe | Befund | Behebung | Test (rot vor der Korrektur) |
| --- | --- | --- | --- | --- |
| 1 | wichtig | `createExpiringMute`: nach dem Ablauf schaltet ein Klick sofort wieder 5 s stumm, Dauerklicks halten 58,8 von 60 s stumm (verletzt R2). | Nur eine Stummschaltung je Laden (`spent`); danach zeigt der Klick den Hinweis `troll_mute_spent` (de und en). | „Review 1: with endless clicking …“, „A3 expiring mute: back after 5 s …“ |
| 2 | wichtig | `setReadOnly` während der 500-ms-Ausblendung eines Normalen: die Ausblendung endet mit `pause()` und Lautstärke 0, die Musik bleibt stumm. | `setReadOnly` bricht die Ausblendung ab (`stopFade`), setzt die Lautstärke auf `level` und ruft `callPlay`. | „Review 2: switching off, then the plan turns …“ (zweiter Fall, Ausblendung schon beendet, war schon grün) |
| 3 | wichtig | Test A2 maß nur die längste zusammenhängende Strecke im 250-ms-Takt. | Misst die Gesamtzeit unter der Grenze, höchstens 5 s je Laden; dazu die Tests zu 1 und 2. | A2 und Review 1 sind gegen den alten Code rot |
| 4 | wichtig | A7: Vorschaubilder veraltet (Dialog sitzt links neben der Kachel). | Captcha, Bestätigung und Ladebalken neu in 1920x1080, 1280x720 und 1024x768, Messwerte in `measure.txt` (Abschnitt „A7 (Review …)“): Oberkante Dialog gegen `#brandCard` 0,00 px in allen neun Bildern, Abstand zur Kachel 17,3 / 11,5 / 12,3 px, keine Überdeckung von `#map`, `#pct`, `.stat`, `.track` (kleinster Abstand 210,8 px). | Messlauf, kein Test |
| 5 | gering | `mousemove`-Listener bleibt nach `fleeMax` Fluchten und misst weiter fünf Rechtecke je Bewegung (R4). | `onMouseMove` entfernt den Listener, sobald `flee.finished()` gilt, vor `lockedRects()`. | Verdrahtungstest in „R4/R6 …“ |
| 6 | gering | „falsch“: `louder(player.gain())` rechnet ohne die Untergrenze, bei Regler 0 wird nur 0,1 daraus. | `louder(Math.max(gain, minGain))`, `minGain` kommt per Option aus `CONFIG.troll.minGain`. | „Review 6: the wrong button raises …“ |
| 7 | gering | en: „Quite sure?“ ist keine Übersetzung von „Ganz sicher?“. | „Absolutely sure?“ | „Review 7 …“ |

Nicht umgesetzt: Zu 6 zieht der Regler-Troll seine Anzeige nicht nach. Die sechs Regler bilden den Wert unterschiedlich ab (Binär, Umkehr, Wurf), ein gemeinsamer Nachzug in `renderMusic` würde die Bedienung stören. Die Lautstärke selbst stimmt, nur die Reglerstellung folgt dem Sprung nicht.

## Gegenprobe (Orchestrator, 2026-12-12)

Ruecknahme von core.js, app.js und lang.js auf a832e55^ in einer Wegwerfkopie: 7 von 224 Tests rot. Mit Korrektur 224 gruen.
