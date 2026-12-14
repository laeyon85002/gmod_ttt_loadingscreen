# Spec 009: Im Spiel nur Anzeige statt Bedienung

**Branch**: `009-nur-anzeige-im-spiel`
**Angelegt**: 2026-12-13
**Umfang**: Stufe S. Geschätzt etwa 80 Zeilen in einer Schicht (Seite), davon etwa 40 Tests. Kein Risikomerkmal.

## Anlass

Leon hat den Ladebildschirm im Spiel getestet. Den Zeiger sieht man, Klicks wirken aber nicht.

Ursache: In GMods Menü-Code `garrysmod/lua/menu/loading.lua` steht in `PANEL:ShowURL` gleich nach `OpenURL` der Aufruf `self:SetMouseInputEnabled( false )`. Der Code läuft im Menü-Teil auf dem Rechner jedes Spielers. Weder Server noch Addon können das ändern.

Damit tun Lautsprecher-Knopf, Regler und alle Trolle aus 004, 006 und 007 im Spiel nichts. Die Musik läuft trotzdem und folgt `snd_musicvolume` über den Wert `volume` aus `GameDetails`.

Entschieden (Leon, 2026-12-13):
- Kein Umweg über das F1-Menü, die GMod-Lautstärke reicht.
- Im Spiel werden die Bedienelemente ausgeblendet.
- Trolle für Eclipse im Spiel kommen später.

## Anforderungen

- **R1:** Im Spiel zeigt die Ton-Pille nur noch eine Anzeige:
  - Lautsprecher-Symbol nach `speakerIcon` mit der wirksamen Lautstärke, nicht klickbar und ohne Hover.
  - Kein Regler.
  - Kein Troll-Regler.
  - Kein Troll-Knopf, also keine Flucht, kein Dialog und kein Ladebalken-Troll.
- **R2:** Im Browser (Demo und Vorschau) bleibt alles bedienbar wie bisher.
- **R3 Erkennung, im Spiel = echtes GMod:**
  - Bevorzugt eine Kennung, die nur GMod liefert, etwa den User-Agent, falls er „GMod“ oder „Valve“ enthält. Das ist zu prüfen und zu belegen.
  - Sonst gilt: Der erste echte Aufruf von `GameDetails` kommt nicht aus der Demo.
  - Die Demo erzwingt die Anzeige mit `?ingame=1` (nur mit `demo=1`).
- **R4:**
  - Die gespeicherten Einstellungen (An/Aus, Lautstärke aus `localStorage`) gelten im Spiel weiter. Wer im Browser ausgeschaltet hat, bleibt ausgeschaltet.
  - Getrollte hören im Spiel Musik mit mindestens `minGain`, wie bisher.
- **R5:** Die Ausrichtung in der Pille bleibt mittig, die Kachelhöhe bleibt gleich. Nur ES5. Die Cache-Version wird erhöht.

## Akzeptanzkriterien (Tests zuerst)

- **A1:** Die Erkennung liefert „Spiel“ nur unter den Bedingungen aus R3. Die Demo ohne `ingame=1` liefert „Browser“.
- **A2:** Im Modus Spiel gilt:
  - `#volume`, `#troll` und `#trollDlg` sind verborgen.
  - Der Knopf ist deaktiviert (`disabled`, `tabindex=-1`, `aria-disabled`).
  - Es gibt weder `mousemove`-Listener noch Troll-Timer.
- **A3:** Im Modus Browser ist alles wie vorher. Die bestehenden Tests bleiben grün.
- **A4:** Vorschaubild mit `?demo=1&ingame=1` in 1920×1080 und 1280×720, Mitte der Pille ±1 px gemessen.
