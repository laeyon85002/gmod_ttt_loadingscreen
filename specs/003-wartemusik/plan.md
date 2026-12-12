# Plan 003: Wartemusik

Eine Schicht (Seite), ES5 wie die übrige Seite.

- `core.js`: reine Logik. `pickTrack` (R1), `musicVolume` (R2), `createMusicStore` (R4), `musicTitle` (R6), `createMusicPlayer` (R1 bis R5, Audio-Element und Zeitgeber werden eingespeist, daher ohne DOM testbar).
- `config.js`: `music` mit Dämpfung 0,3, Fade 500 ms, Speicherschlüssel `loadingscreen.music` und den 12 Stücken.
- `lang.js`: `music_label_off`, `music_label_on`, `music_off`, `music_blocked` in de und en.
- `index.html`, `style.css`: Knopf (`#musicBtn`, SVG) und Titel (`#musicTitle`) liegen absolut in der Ecke der Serverkachel. So bleibt die Höhe der Kachel gleich (R9); der Titel kürzt mit „…“.
- `app.js`: `startMusic` verdrahtet Player, Knopf und `localStorage` (Zugriff in try/catch). `GameDetails` reicht `volume` an den Player. `?music=0` setzt `forceOff` (R8).
- `audio/`: 12 OGG (Vorbis, q2), `CREDITS.md`.

Abweichung von der Spec: keine. Das `play()`-Ablehnen setzt nur `blocked`; die gespeicherte Wahl bleibt „an“.
