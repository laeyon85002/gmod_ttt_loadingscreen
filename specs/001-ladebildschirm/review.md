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

## Code-Review (Opus high, 2026-12-11, `main..7aa70ba`)

Urteil: mergebar nach Behebung von 1 bis 4. Korrekturen 1c38598..1d2ae85. Gegenprobe des
Orchestrators per Rücknahme in einer Wegwerfkopie: alter `site/core.js` → 9 Tests rot, alter
`worker/src` → 2 Tests rot; HEAD grün.

| Nr. | Stufe | Befund | Umgang |
| --- | --- | --- | --- |
| 1 | kritisch | `pending.json` mit SteamID64 als Schlüssel, `util.JSONToTable` macht Zahlen daraus, Minuten weg | Liste mit String-IDs (82a6d10); Nachweis auf dem Server, siehe Delta 1 |
| 2 | wichtig | Secret-Check traf `plan.md`, Deploy lief nie | `scripts/check-secrets.sh` (434352f) |
| 3 | wichtig | Fortschrittsstufen vor FastDL, Balken folgte Dateien nie | neue Stufen, `?debug=1` (1c38598); echte Reihenfolge bei Abnahme prüfen |
| 4 | wichtig | `/v1/profiles` schrieb Profile beliebiger IDs in D1, Schreiblimit erschöpfbar | nur Spieler/Team in D1 (df6a140) |
| 5 | gering | Cache API wirkt auf workers.dev nicht | Custom Domain ls.klabz.de |
| 6 | gering | laufende Meldung bei ShutDown kann doppelt buchen (bis 5 min) | hingenommen |
| 7 | gering | Addon meldete jede Gruppe außer `user` | `STAFF_GROUPS` (82a6d10) |
| 8 | gering | `-WorkerUrl` mit Platzhalter-Standard, wrangler-Fehler verschluckt | Pflicht, Hinweis (0043129) |
| 9 | gering | Pages veröffentlichte Tests und package.json | nur Laufzeitdateien (998aeca) |

## Delta-Review (Opus, 2026-12-11, `7aa70ba..1d2ae85`)

Kein neuer kritischer Fehler; SQL gegen lokale D1 (`wrangler dev --local`) geprüft.

| Nr. | Stufe | Befund | Umgang |
| --- | --- | --- | --- |
| 1 | wichtig | Korrektur von Code-Befund 1 ohne Test oder Gegenprobe (keine Lua-Laufzeit) | Nachweis auf dem lokalen Server: `pending.json` alter und neuer Form mit echter SteamID64 einlesen, ID in D1 stellengenau vergleichen (tasks.md, Rollout) |
| 2 | gering | `check-secrets.sh` lief bei `git grep`-Fehler grün | Exit-Code ausgewertet, außerhalb eines Repos rot |

## Nachweis Befund 1 auf dem Testserver (2026-12-12)

- Gegenprobe alte Fassung (82a6d10^), `pending.json` alte Form: totalMinutes 0, Minuten verloren.
- Neue Fassung, Listenform (4 min) und alte Form (2 min): stellengenau gebucht, lastSeen 2026-12-12, `pending.json` danach weg.
- `/v1/staff`: 3 Eintraege (1 superadmin, 2 admin).
- Falle: Ein leerer Server hiberniert, der Meldetimer laeuft dann nicht. Fuer den Test `+sv_hibernate_think 1`; im Betrieb unkritisch, gepufferte Minuten gehen beim naechsten Beitritt raus.
- Testzeilen in D1 wieder geloescht.
