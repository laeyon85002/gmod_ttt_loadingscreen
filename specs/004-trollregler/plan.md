# Plan 004: Lautstärkeregler und Trollregler

Eine Schicht (Seite), kein Port, keine neue Schreibstelle außer `localStorage`.

## core.js (rein, getestet in `site/test/troll.test.js`)

- `createVolumeStore(storage, key)`: Reglerwert 0..1, Standard 1, Fehler bedeuten 1.
- `createMusicPlayer`: Option `volumeStore`, Methoden `setGain(g, noSave)` und `gain()`. Wirksame Lautstärke = `volume × damping × gain`, wird in jedem Fade-Schritt neu gelesen (`level = base * gain`). Der Regler schaltet bei „aus“ nichts ein.
- `trollPlan(steamid, steamIds, forced, rnd)`: wer, welche Art. `forced` ist `?troll=1` oder eine Art (nur Demo).
- Wurf: `throwPull`, `throwLanding`, `throwPosition`, `throwDuration` (Wurfparabel, g = 4, Zug begrenzt auf 0,5 Leistenbreiten).
- Rutsch: `slideStep(value, dt, speed)` linear zur Mitte, nie darüber hinaus (0,1 je Sekunde).
- Binär: `binaryValue`, `binaryBits` (sieben Kästchen, höchstwertiges zuerst, 0..127 auf 0..1).
- Würfel: `diceValue(rnd)`.
- `createFlee({max, rnd})`: drei Fluchten, Tastatur flieht nie; `createEscape({ms, timers, onChange})`: Ausweg-Link nach `ms`.

## Seite

- `index.html`: `<input type="range" id="volume">` in `.volbox` links neben dem Lautsprecher (absolut, ändert die Kartenhöhe nicht); `#troll` im selben Kasten; `#trollOut` als Link darunter.
- `app.js`: Anbindung an den Player; Trollregler werden per DOM gebaut (kein `innerHTML`); Animationen nur per `requestAnimationFrame`, solange sich etwas bewegt. Fliehender Knopf über `e.detail === 0` als Tastaturerkennung.
- `config.js`: `troll.steamIds` (leer), `giveUpMs`, `fleeMax`; `music.volumeKey`.
- `lang.js`: `volume_label`, `troll_throw`, `troll_slide`, `troll_binary`, `troll_dice`, `troll_out`.
- Cache-Version `?v=005`.

## Zusatz (Leon, 2026-12-12)

Serverkachel zeigt nur „Modus“; „Plätze“ samt Trennstrich entfallen, „x / max“ in „Gerade auf dem Server“ bleibt.
