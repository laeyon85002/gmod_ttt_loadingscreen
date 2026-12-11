# Review 001

## Planprüfung (Opus, 2026-12-11)

Gesamturteil: umsetzbar nach Einarbeitung von 1 bis 7. Alle Punkte in `plan.md` vom 2026-12-11
eingearbeitet oder durch Leons Entscheidungen (keine Map-Bilder, Team aus ULX) gegenstandslos.

| Nr. | Stufe | Befund | Umgang |
| --- | --- | --- | --- |
| 1 | wichtig | `HTTP()` erreicht localhost nur mit `-allowlocalhttp` | Addon-Test gegen deployten Worker |
| 2 | wichtig | Steam-Kontingent durch zufällige IDs erschöpfbar | Fehltreffer 1 h im Cache API, Test |
| 3 | wichtig | `inset` gibt es in Chrome 86 nicht | CSS-Liste, stylelint gegen Chrome 86 |
| 4 | wichtig | `SetFilesTotal` fehlt oft, NaN | erster `needed`-Wert als Gesamtzahl, Tests |
| 5 | wichtig | `GameDetails` erst nach `load` | Abrufe beim Dienst erst nach `load` |
| 6 | wichtig | Minuten gehen bei Mapwechsel/Verlassen verloren | Spawn bis Disconnect, `pending.json` |
| 7 | wichtig | `.dev.vars` im öffentlichen Repo | `.gitignore` vorhanden, CI-Prüfung |
| 8 | gering | HTTP vor dem ersten Tick, Map-Upserts | `InitPostEntity`; Map-Bilder entfallen |
| 9 | gering | Workshop-Map für A8 lokal | entfällt (keine Map-Bilder) |
| 10 | gering | Teilschreiben, doppelte IDs | `batch()` nach Prüfung, summieren |
| 11 | gering | `timingSafeEqual` fehlt in Node | SHA-256 + XOR im Kern |
| 12 | gering | PS 5.1 schreibt BOM | UTF-8 ohne BOM, Pfad als Parameter |
| 13 | gering | Paketschnitt: URL, Team, pages.yml | Platzhalter-URL; Paket A nach W |
| 14 | gering | `innerHTML` mit Steam-Namen | nur `textContent` |
| 15 | gering | 404 Map-Bild zu lange gecacht | entfällt |
| 16 | gering | Test gleicher Sprachschlüssel fehlt | in S1 |
