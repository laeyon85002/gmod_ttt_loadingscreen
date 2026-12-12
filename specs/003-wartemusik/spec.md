# Spec 003: Wartemusik

**Branch**: `003-wartemusik`
**Angelegt**: 2026-12-12
**Umfang**: Stufe M. Geschätzt sind etwa 250 Zeilen in einer Schicht (Seite), davon etwa 100 Tests. Dazu kommen 12 Audiodateien.
- Kein Risikomerkmal: kein neues Format, keine Schreibstelle außerhalb des Browsers, kein Dienst.
- Neu ist nur der Speicher `localStorage` der Ladeseite.

**Auslöser**: Leon wünscht sich am 2026-12-12 Fahrstuhl- und Warteschleifenmusik, die man per Knopf abschalten kann und die sich die Wahl merkt.

## Was und warum

Das Laden dauert auch mit vollem Cache etwa 45 Sekunden. Kitschige Wartemusik macht daraus einen Witz: „Bitte haben Sie etwas Geduld, Ihr Mord ist uns wichtig.“

Wer die Musik nicht mag, schaltet sie mit einem Klick dauerhaft ab.

## Entschieden (Leon, 2026-12-12)

- **Beim ersten Laden an, aber leise.** Die Lautstärke folgt der Musiklautstärke des Spielers in GMod (`volume` aus `GameDetails`, 0 bis 1), gedämpft auf etwa 30 %.
- **Knopf:** ein Lautsprecher-Symbol oben rechts in der Serverkachel, durchgestrichen, wenn die Musik aus ist. Daneben steht der Titel des laufenden Stücks.
- **Zwölf Stücke, zufällig wechselnd** (Nummern aus der Vorschau):

| Nr. | Titel | Urheber | Lizenz |
| --- | --- | --- | --- |
| 1 | Bossa Nova | Joth | CC0 |
| 2 | Two Left Socks | congusbongus | CC0 |
| 3 | Sleepy | congusbongus | CC BY 4.0 |
| 7 | Local Forecast – Elevator | Kevin MacLeod | CC BY 4.0 |
| 11 | Lobby Time | Kevin MacLeod | CC BY 4.0 |
| 12 | Monkeys Spinning Monkeys | Kevin MacLeod | CC BY 4.0 |
| 13 | Fluffing a Duck | Kevin MacLeod | CC BY 4.0 |
| 14 | Sneaky Snitch | Kevin MacLeod | CC BY 4.0 |
| 15 | Pixel Peeker Polka (faster) | Kevin MacLeod | CC BY 4.0 |
| 16 | Samba Isobel | Kevin MacLeod | CC BY 4.0 |
| 17 | Jaunty Gumption | Kevin MacLeod | CC BY 4.0 |
| 20 | Carefree | Kevin MacLeod | CC BY 4.0 |

- Verworfen:
  - **Macarena**: geschützt, auch als Cover oder Instrumental.
  - **Pixabay**: Die Lizenz verbietet die Weitergabe der Rohdateien im öffentlichen Repo.

## Anforderungen

- **R1 Abspielen:**
  - Beim Laden der Seite startet ein zufälliges Stück, nicht immer dasselbe zuerst.
  - Ist es zu Ende, folgt ein anderes zufälliges Stück, nie zweimal dasselbe hintereinander.
- **R2 Lautstärke:**
  - Anfangslautstärke = `volume` aus `GameDetails` × Dämpfung (Einstellung in `config.js`, Standard 0,3).
  - Ohne `GameDetails` (Browser, Demo) gilt `volume` 0,5.
  - `volume` 0 heißt stumm, aber der Knopf zeigt trotzdem „an“, denn das hat der Spieler in GMod selbst so gewählt.
- **R3 Knopf:**
  - Ein Klick schaltet die Musik aus bzw. wieder an.
  - Beim Ausschalten blendet sie über etwa eine halbe Sekunde aus, beim Einschalten ebenso ein.
  - Symbol und Titel zeigen den Zustand. Die Beschriftung für Screenreader steht in `lang/de` und `lang/en`.
- **R4 Merken:**
  - Die Wahl steht in `localStorage` unter einem eigenen Schlüssel.
  - Beim nächsten Laden startet die Musik nur, wenn sie nicht abgeschaltet wurde.
  - Ist `localStorage` nicht verfügbar oder wirft es einen Fehler, gilt „an“, und die Seite läuft ohne Fehler weiter.
- **R5 Autoplay blockiert:** Lehnt der Browser das Abspielen ab (`play()` wird abgewiesen), läuft die Seite ohne Fehler weiter.
  - Der Knopf zeigt dann „Musik aus, Klick zum Abspielen“.
  - Ein Klick startet die Musik.
  - Die gespeicherte Wahl bleibt „an“.
- **R6 Namensnennung:**
  - Titel und Urheber stehen im Tooltip des Knopfs („Musik ausschalten (Lobby Time – Kevin MacLeod)“). Auf der Kachel steht kein Songtitel (Leon, 2026-12-12).
  - Die Datei `site/audio/CREDITS.md` führt alle Stücke mit Titel, Urheber, Quelle (URL), Lizenz (URL) und dem Hinweis, dass sie für das Web neu kodiert wurden.
  - Bei CC BY steht der übliche Satz von incompetech: „Licensed under Creative Commons: By Attribution 4.0“.
- **R7 Dateien:**
  - Die Stücke liegen als OGG (Vorbis, Stereo, etwa 96 kbit/s) unter `site/audio/`, je höchstens etwa 3 MB.
  - Ein Stück lädt erst, wenn es dran ist (`preload="none"` bzw. erst bei Bedarf `src` setzen), damit die Musik den eigentlichen Ladevorgang von GMod nicht bremst.
- **R8 Demo:**
  - `?demo=1` spielt wie im Spiel.
  - `?music=0` erzwingt „aus“, ohne die gespeicherte Wahl zu ändern (für Screenshots).
- **R9 Ohne Lücken:**
  - Der Knopf ändert die Höhe der Serverkachel nicht.
  - Ein langer Titel wird mit „…“ gekürzt.

## Akzeptanzkriterien (Tests zuerst)

- **A1:** Die Logik der Stückwahl (R1) ist eine reine Funktion in `core.js`. Getestet wird:
  - nie dasselbe Stück zweimal hintereinander
  - alle Stücke erreichbar
  - Verhalten bei nur einem Stück
- **A2:** Die Lautstärke aus `volume` × Dämpfung ist eine reine Funktion und begrenzt auf 0 bis 1. Getestet werden:
  - `undefined`
  - negative Werte
  - Werte über 1
  - Text wie `"0.7"`
- **A3:** Lesen und Schreiben der Wahl (R4) ist gekapselt und getestet:
  - mit einem Speicher-Ersatz
  - mit einem Speicher, der wirft
- **A4:** Die Stückliste in `config.js` und `CREDITS.md` stimmen überein. Ein Test prüft, dass:
  - jede Datei existiert
  - jede Datei unter 3,5 MB liegt
  - jedes Stück in `CREDITS.md` steht
  - jeder CC-BY-Eintrag einen Urheber hat
- **A5:** Ein abgelehntes `play()` (R5) erzeugt keinen unbehandelten Fehler (Test mit einem Audio-Ersatz).
- **A6:** Sprachschlüssel für Knopf und Zustände gibt es in de und en (bestehender Sprachtest).
- **A7:** Vorschaubild 1920×1080 mit Knopf im Zustand an und aus; der Titel ist gekürzt, wenn er lang ist.
- **A8 Abnahme im Spiel (Leon):**
  - Die Musik läuft beim Join.
  - Der Knopf ist klickbar.
  - Nach einem Neustart von GMod bleibt sie aus, wenn sie ausgeschaltet war.
  - Ob GMod Klicks während des Ladens annimmt, ist unbelegt.
    - Klappt der Klick nicht, nennt der Knopf in GMod „Musik aus: `snd_musicvolume 0`“ als Ausweg.
    - Darüber entscheidet Leon nach der Abnahme.

## Nicht Teil dieser Spec

- Keine Lautstärkeregler auf der Seite (GMod hat einen).
- Keine Musikwahl je Map.
- Keine serverseitige Speicherung der Wahl.
