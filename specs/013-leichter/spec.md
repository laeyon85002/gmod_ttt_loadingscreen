# Spec 013: Leichtere Seite

Stufe S. Auftrag von Leon, 2026-12-15, nach einer Lastmessung der Seite beim Verbinden.

## Ziel

Die Seite laedt beim Verbinden weniger nach und rendert weniger.

## Messwerte

- 22 Hintergruende unter `site/img/bg/` mit 90 bis 520 KB je Bild, zusammen 4,6 MB; alle 8 s wechselt eines.
- Layout, Style und Paint zusammen etwa 140 ms je Sekunde bei 4x gedrosselter CPU, vermutlich von `.fill { transition: width .3s }`, weil die Breite ununterbrochen neu animiert wird.

## Was

1. Jedes Hintergrundbild hoechstens 150 KB (Ausnahme nach Leons Wahl vom 2026-12-15: `gmod-collection`, `wallpapercave-22` und `wallpapercave-33` hoechstens 250 KB, weil sie bei 150 KB unter q40 fielen; `gmod-collection` dazu leicht weichgezeichnet, q43), gleiche Pixelmasse, hoechstens 1920 px breit, JPEG progressiv, Qualitaet so hoch, wie die Grenze erlaubt (Obergrenze 85). Dateinamen bleiben. `backgroundMs` wird 20000.
2. Der Ladebalken waechst ueber `transform: scaleX(...)` mit `transform-origin: left` und `will-change: transform`, nicht ueber die Breite. Den Schein traegt die feste Schiene (`.track`), weil ein skaliertes Element ihn verzerren wuerde.

## Akzeptanzkriterien

- Test: jede Datei in `config.backgrounds` hat hoechstens 150 KB (die drei genannten 250 KB) und hoechstens 1920 px Breite (aus dem JPEG-Kopf).
- Test: `backgroundMs` ist 20000.
- Test: `.fill` animiert `transform`, nicht `width`.
- Figuren, Stueck, Prozentanzeige und Szene sitzen unveraendert: Sie lesen nur die Breite der Schiene (`.track`), nie die von `.fill`.
- Cache-Version `v=024`.

## Verworfen

- Musik kleiner oder spaeter laden: Leon hat das nicht gewaehlt.
