# Plan 002: Rundenbilanz, Online-Liste und Kartennamen

Spec: [`spec.md`](spec.md). Stufe L, Planprüfung und Code-Review durch frische Agenten. Baut auf
[`../001-ladebildschirm/plan.md`](../001-ladebildschirm/plan.md) auf; was dort steht und hier nicht
geändert wird, gilt weiter (ES5 in `site/`, CSS für Chrome 86, Worker hexagonal, Abrufe erst nach
`load` mit 3 s Zeitlimit, Daten vom Dienst nur per `textContent`).

## Befunde vorab

- **TTT2 am Rundenende** (Quelle: TTT2 `lua/ttt2/libraries/gameloop.lua`, `gameloop.End`, und
  `gamemodes/terrortown/gamemode/server/sv_main.lua`, `PrintResultMessage`, `GM:TTTCheckForWin`):
  `hook.Run("TTTEndRound", result)` läuft auf dem Server nach `TTT2PreEndRound`. Rollen und Teams
  stehen dann noch; zurückgesetzt wird erst in der Vorbereitung der nächsten Runde
  (`roleselection.ResetAllPlayers`). `result` ist
  - ein Teamname als String (`TEAM_INNOCENT = "innocents"`, `TEAM_TRAITOR = "traitors"`, Teams aus
    Rollen-Addons wie `"jesters"`, `"serialkillers"`),
  - `TEAM_NONE = "nones"` oder `WIN_NONE = 1`: niemand gewinnt (alle tot),
  - `WIN_TIMELIMIT = 4`: Zeit abgelaufen, „traitors lose“,
  - `WIN_TRAITOR = 2` / `WIN_INNOCENT = 3`: von Maps erzwungenes Ende, TTT2 setzt sie auf
    `TEAM_TRAITOR` / `TEAM_INNOCENT` um.
- **Rollen:** `ROLE_INNOCENT = 0`, `ROLE_TRAITOR = 1`, `ROLE_DETECTIVE = 2`, `ROLE_NONE = 3` (keine
  Rolle, etwa Zuschauer seit Rundenbeginn). `ply:GetSubRole()` ist die genaue Rolle,
  `ply:GetBaseRole()` die Basisrolle (Survivalist → Unschuldiger, Hitman → Traitor, Sniffer →
  Detektiv; Jester und andere Neutrale sind ihre eigene Basisrolle), `ply:GetTeam()` das Team am
  Rundenende (Rollenwechsel während der Runde eingeschlossen), `roles.GetByIndex(i).name` der Name
  einer Rolle (`"innocent"`, `"traitor"`, `"detective"`, `"jester"`, …).
- **Enhanced Map Vote** (`gmod_ttt_addon_enhancedmapvote/lua/enhancedmapvote/sv_maplist.lua`):
  `data/enhancedmapvote/maps.json` ist `{ "<map>": { "excluded": bool, "displayName": "<text>" } }`.
  Ein fehlender Eintrag oder `""` heißt: kein Anzeigename. Der Name wird mit `string.sub(…, 1, 48)`
  gekürzt, also nach **Bytes**: Ein Umlaut an Stelle 48 kann zerschnitten sein. Lokal sind 65 von 67
  Maps benannt, der längste Name hat 22 Byte, die Datei hat etwa 5 KB.
- **Strenges UTF-8 am Ingest:** `readBody` dekodiert mit `fatal: true`. Ein einziger zerschnittener
  Anzeigename machte die ganze Meldung zu `400`. Das Addon repariert deshalb Namen vor dem Senden
  (siehe Addon).
- **D1 Gratis-Stufe:** 100 000 geschriebene und 5 Mio. gelesene Zeilen je Tag; ein `batch()` zählt
  als eine Abfrage (Grenze 50 je Aufruf), je Anweisung höchstens 100 gebundene Werte. Jeder Schreib-
  vorgang in eine Tabelle mit Index zählt zusätzlich eine Zeile je Index; die Schätzung rechnet
  deshalb mit Faktor 2.
- **Alter Dienst, neues Addon:** `parseIngest` von 001 übergeht unbekannte Felder. Ein neues Addon
  gegen den alten Dienst verliert also nur Runden, Online und Karten, nicht die Spielzeit. Trotzdem
  zuerst den Dienst ausrollen.
- Tests heute: `worker` `npm test` 2,2 s (101 Tests, zweimal mit Abdeckung), `site` `npm run
  test:unit` 0,4 s (43 Tests), dazu stylelint.

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau. Alles aus 001 bleibt gültig; neu oder geändert:

### `POST /v1/ingest` (geändert)

Höchstgröße **64 KB** (bisher 32 KB, wegen der Kartenliste). Drei neue, optionale Felder; jedes
kann allein oder mit den anderen kommen. Erst wird alles geprüft, dann schreibt **ein** `batch()`;
ist irgendein Teil ungültig, antwortet der Dienst `400` und schreibt nichts, auch keine Spielzeit
(B15). Für Listen gilt wie bisher: `{}` aus `util.TableToJSON` zählt als leere Liste.

```json
{
  "players": [{"id": "7656119…", "minutes": 5}],
  "staff":   [{"id": "7656119…", "group": "admin"}],
  "rounds":  [{"result": "traitors",
               "players": [{"id": "7656119…", "role": "traitor", "team": "traitors"}]}],
  "online":  ["7656119…", "7656119…"],
  "maps":    [{"name": "ttt_talsperre", "displayName": "Talsperre"}]
}
```

- `rounds`: 0 bis 20 Runden. `result` Muster `^[a-z0-9_]{1,32}$` (Teamname, `"timelimit"` oder
  `"none"`). Je Runde 1 bis 64 Spieler; `id` SteamID64, `role` und `team` Muster
  `^[a-z0-9_]{1,32}$`. Dieselbe ID zweimal in einer Runde → `400`.
- `online`: 0 bis 64 SteamID64, doppelte → `400`. Ist das Feld da, **ersetzt** es die Online-Liste
  ganz und gilt als Lebenszeichen (Zeitpunkt wird gespeichert), auch wenn sich nichts ändert.
- `maps`: 0 bis 256 Einträge. `name` Muster `^[A-Za-z0-9_.-]{1,64}$`, doppelte → `400`.
  `displayName` String, nach Trimmen 1 bis 64 Zeichen (Codepoints), ohne Steuerzeichen
  (`U+0000`–`U+001F`, `U+007F`). Ist das Feld da, **ersetzt** es die Liste der Anzeigenamen ganz.
- Fehlt ein Feld, bleibt der zugehörige Bestand unverändert.

**Auswertung der Runden** (Kern, `src/core/rounds.js`):

- Siegerteam: `"timelimit"` → `"innocents"`; `"none"` und `"nones"` → kein Sieger; sonst `result`.
- Kategorie: `role` `"innocent"`, `"traitor"`, `"detective"` → gleichnamig; jede andere → `"other"`.
- Gewonnen: Siegerteam vorhanden und `team` gleich Siegerteam.
- Je (ID, Kategorie) werden gespielte und gewonnene Runden über alle Runden der Meldung summiert;
  daraus wird je Paar **eine** Anweisung.

**Schreiben mit Unterschieden** (Kern, `src/core/diff.js`): Für `online` und `maps` liest der Dienst
vor dem `batch()` den Bestand und schreibt nur, was sich ändert: neue Zeilen, geänderte Anzeigenamen,
gelöschte Zeilen. Die Online-Liste bekommt dazu immer die Zeile `meta('online_at')` mit der
Uhrzeit. Zwei gleichzeitige Meldungen können sich überholen; die nächste volle Liste heilt das
(Lebenszeichen alle 5 Minuten).

### `GET /v1/activity/<id>` (erweitert)

Wie 001, dazu `rounds`:

```json
{"totalMinutes": 2520, "lastSeen": "2026-12-09", "days": [ … ],
 "rounds": {"innocent": {"played": 34, "won": 21}, "traitor": {"played": 9, "won": 6},
            "detective": {"played": 5, "won": 2}, "other": {"played": 3, "won": 0}}}
```

Alle vier Kategorien stehen immer da, fehlende mit Nullen. Eine Abfrage mehr in D1 (höchstens vier
Zeilen). Kein neuer Endpunkt, damit die Seite keine zusätzliche Anfrage braucht.

### `GET /v1/online` (neu)

```json
{"players": [{"name": "Descent", "avatar": "https://…_full.jpg", "staff": true}],
 "count": 7}
```

- `count` ist die Zahl der gemeldeten Menschen, auch derer ohne Steam-Profil; `players` enthält nur
  die mit Profilnamen. Keine SteamID in der Antwort.
- `staff` ist wahr, wenn die ID in der Tabelle `staff` steht (das Addon meldet dort nur
  Team-Gruppen).
- Ist `meta('online_at')` älter als **15 Minuten** oder fehlt, lautet die Antwort
  `{"players": [], "count": 0}` (B10).
- Profile über denselben Weg wie `/v1/staff` (`loadProfiles`, Steam höchstens einmal je Stunde je
  ID, ein Steam-Aufruf für alle). `upsertProfiles` schreibt künftig auch für IDs aus `online` in D1.
- Reihenfolge: Team zuerst, sonst nach Name ohne Groß/Klein. Die Seite sortiert nicht noch einmal.
- `Cache-Control: max-age=15` (statt 300), damit Kommen und Gehen in etwa 30 s sichtbar sind (B8).

### `GET /v1/maps/<name>` (neu)

`name` nach URL-Dekodieren mit dem Muster aus `maps`, sonst `400`. Antwort
`{"name": "ttt_talsperre", "displayName": "Talsperre"}`, unbekannt `"displayName": null`.
`Cache-Control: max-age=300`.

### Unverändert

`/v1/profiles`, `/v1/staff` (die Seite fragt `/v1/staff` nicht mehr ab; der Endpunkt bleibt für
Abwärtsverträglichkeit), Schlüsselprüfung, CORS, 404/405, Fehler `503` ohne Details.

### Migration `0002_rounds_online_maps.sql`

```sql
-- Rounds per player and base-role category (innocent, traitor, detective, other).
CREATE TABLE rounds (id TEXT NOT NULL, role TEXT NOT NULL,
  played INTEGER NOT NULL, won INTEGER NOT NULL, PRIMARY KEY (id, role));
-- Humans on the server right now; replaced by every online report (diffed).
CREATE TABLE online (id TEXT PRIMARY KEY);
-- Display names from Enhanced Map Vote; replaced by every maps report (diffed).
CREATE TABLE maps (name TEXT PRIMARY KEY, display_name TEXT NOT NULL);
-- Small key/value state, e.g. online_at (epoch ms of the last online report).
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

### Grenzen auf einen Blick

| Feld | Grenze |
| --- | --- |
| Meldung | 64 KB |
| `rounds` | 0–20 Runden, je 1–64 Spieler, keine doppelte ID je Runde |
| `online` | 0–64 IDs, keine doppelten |
| `maps` | 0–256, `name` 1–64 aus `[A-Za-z0-9_.-]`, `displayName` 1–64 Zeichen ohne Steuerzeichen |
| Online-Liste veraltet | nach 15 min ohne Meldung |

## D1-Schreiblast

Annahmen für einen Spieleabend: 5 h, 16 Menschen, Runden zu etwa 7 min (40 Runden), 10 Mapwechsel,
40-mal Kommen oder Gehen. Faktor 2 für Indexzeilen.

| Quelle | Rechnung | Zeilen |
| --- | --- | --- |
| Spielzeit (001) | 60 Meldungen × 16 × 2 Upserts × 2 | 3 840 |
| Runden (neu) | 40 Runden × 16 Spieler × 1 Upsert × 2 | 1 280 |
| Online (neu) | 50 geänderte Zeilen × 2 + 110 Lebenszeichen × 2 | 320 |
| Kartennamen (neu) | unverändert 0; beim ersten Mal 65 × 2 | 0 (130) |
| Team (001, je Mapwechsel neu geschrieben) | 10 × 6 × 2 | 120 |
| Profile (001) | etwa 20 IDs × 5 Stunden × 2 | 200 |
| **Summe** | | **etwa 5 800 (6 % von 100 000)** |

Neu durch 002 sind etwa 1 600 Zeilen je Abend. Zum Vergleich ein Server, der 24 h voll mit 16
Menschen läuft: Spielzeit 18 400, Runden 6 600, Online etwa 1 100, Team 580, Profile 770, zusammen
etwa 27 500 (27 %). Lesen bleibt unter 1 % des Limits (Online-Abfrage höchstens etwa 100 Zeilen je
Seitenaufruf, Kartenabgleich 65 Zeilen je Mapwechsel).

## Dienst (`worker/`)

- Kern, neu: `src/core/rounds.js` (Prüfung von `rounds`, Siegerteam, Kategorie, Summen je ID und
  Kategorie, `buildRounds` für die Antwort), `src/core/online.js` (Prüfung, veraltet ja/nein,
  Antwort mit Sortierung und `count`), `src/core/maps.js` (Prüfung von `maps` und Kartennamen,
  Trimmen, Steuerzeichen), `src/core/diff.js` (Unterschied zweier Listen bzw. Zuordnungen).
- Kern, geändert: `ingest.js` (`MAX_BODY_BYTES` 64 KB, `parseIngest` ruft die neuen Prüfungen und
  liefert `rounds`, `online`, `maps` je `null` = nicht gemeldet), `routes.js` (`online`, `maps`),
  `activity.js` (`rounds` in die Antwort).
- Adapter `db.js`: `getRounds(id)`, `getOnline()`, `getOnlineAt()`, `getMaps()`, `getMap(name)`,
  `applyIngest` um Runden-Upserts, Online- und Karten-Unterschiede und `meta` erweitert (weiterhin
  **ein** `batch()`); `upsertProfiles` auch für IDs aus `online`.
- `app.js`: Routen `online` und `maps`; `ingest` liest vor dem Schreiben Online- und Kartenbestand
  nur, wenn das Feld gemeldet ist; Cache-Kopf je Route (`max-age=15` für `online`).
- `scripts/smoke.mjs` fragt zusätzlich `/v1/online` und `/v1/maps/ttt_talsperre` ab.
- Architekturtest unverändert gültig (Kern importiert keine Adapter); neue Kerndateien fallen unter
  die Schwelle 95 %.

## Seite (`site/`)

- `index.html`: Meta-Zeile weg; Serverkachel mit Zeile `facts` („Modus **TTT2** | Plätze **16**“,
  Trennstrich als `<i>`, ausgeblendet bis `GameDetails`); Kartenname als `<span id="mapMain">` und
  `<small id="mapTech">`; Spielerkarte um `roles` (drei Kacheln) und `winbar` erweitert; neue Karte
  `onlineCard` mit Überschrift, Zahl, Liste, Legende; `teamCard` weg; Regel-Karte wird
  `sayingCard` ohne Überschrift und Punkte.
- `style.css` nach `mockups/b2-bilanz-online.html`; Rollenfarben als Variablen (`--inno`, `--tra`,
  `--det`, `--acc`), Team-Ring per `box-shadow`. Weiter ohne `inset`, `aspect-ratio`, `:is()`.
- `config.js`: `rules` wird `sayings`, eine Liste von `{de, en}`; die fünf alten mit gleichem Text in
  beiden Sprachen, die 14 neuen nach Spec. `sayingMs: 6000`, `sayingFadeMs: 400`. `staffGroups` und
  `ruleMs` entfallen. `onlineMax: 15` (mehr Menschen: die 15. Stelle wird „+N“).
- `lang.js`: neu `facts_mode`, `facts_slots`, `role_innocent`, `role_traitor`, `role_detective`,
  `rounds_won` („{n} gewonnen“/„{n} won“), `winrate` („Dein Team gewinnt {pct} % deiner Runden ({n}
  gespielt)“/„Your team wins {pct} % of your rounds ({n} played)“), `online_title` („Gerade auf
  dem Server“/„On the server right now“), `online_count` („{n} / {max}“), `legend_team` („Team“),
  `quote_mark` (de `„`, en `“`). Weg: `meta_*`, `team_title`, `role_founder`, `role_admin`,
  `rule_heading`.
- `core.js`, neu und rein:
  - `mapTitle(technical, displayName)` → `{main, tech}`; `tech` leer ohne Anzeigenamen oder bei
    Gleichheit ohne Groß/Klein (B1, B2). `mapSizeClass` richtet sich nach `main`.
  - `roundSummary(rounds)` → `null` ohne gespielte Runde in den drei Kategorien, sonst Kacheln
    (`played`, `won` je Rolle) und `pct` = `Math.round(won / played * 100)` über die drei;
    fehlende oder ungültige Werte zählen 0, `won` höchstens `played`, `other` wird übergangen (B5,
    B7).
  - `onlineView(data, max)` → Kacheln (Name, Avatar, Team) gekürzt auf `max` mit „+N“ und
    `count`; ungültige Einträge (kein Name) fallen weg; `null`, wenn `count` 0 ist (B8, B11).
  - `createShuffle(n, rnd)` → `next()` gibt Indizes in Runden: jede Runde eine Mischung nach
    Fisher-Yates mit `rnd`, jeder Index einmal je Runde, der erste einer Runde nie der letzte der
    vorigen (B12).
  - `selectStaff` entfällt.
- `app.js`: `fetchMap()` nach `load` mit dem technischen Namen aus `?m=` bzw. `GameDetails`
  (einmal je Name); `fetchOnline()` nach `load`, kein Nachladen; `fetchStaff` und `renderTeam` weg;
  Sprüche per `createShuffle` und Überblendung wie im Mockup; „7 / 16“ mit `maxplayers` aus
  `GameDetails`, solange das fehlt, nur die Zahl. Avatar-Rückfall ohne ID: Farbe aus dem Namen.
- `?demo=1`: Beispieldaten wie im Mockup (Rundenbilanz, sieben Online, zwei davon Team,
  Anzeigename „Talsperre“). Mit `api=` gegen einen Fake-Dienst wie bisher.

## Server-Addon (`addon/`)

Weiter nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte. Neu in
`sv_loadingscreen_report.lua` (bei Bedarf aufgeteilt in mehrere Dateien unter
`addon/lua/loadingscreen_report/`, geladen aus der Autorun-Datei):

- **Config:** `config.json` bekommt optional `minHumans` (ganze Zahl ≥ 1, Standard 2). Eine Runde
  wird nur gemeldet, wenn mindestens so viele Menschen eine Rolle hatten; für den Test allein mit
  Bots setzt Leon `1`.
- **Runden:** Hook `TTTEndRound(result)`. Ergebnis als String: `isstring(result)` → kleingeschrieben
  übernehmen; `WIN_TIMELIMIT` → `"timelimit"`; `WIN_TRAITOR` → `TEAM_TRAITOR`; `WIN_INNOCENT` →
  `TEAM_INNOCENT`; `WIN_NONE` und alles andere → `"none"`. Je Mensch mit `GetSubRole() ~= ROLE_NONE`:
  `id`, `role` = `roles.GetByIndex(ply:GetBaseRole()).name`, `team` = `ply:GetTeam()`. Namen, die
  nicht auf `^[a-z0-9_]{1,32}$` passen (nach `string.lower`), werden `"unknown"`; der Dienst zählt
  sie unter „Sonstige“. Die Runde kommt in einen Puffer (höchstens 20 Runden, die älteste fällt mit
  einer Logzeile heraus) und wird sofort gesendet. Schlägt das fehl, bleibt sie im Puffer und geht
  mit der nächsten Runde oder dem 5-Minuten-Takt mit.
- **Puffer über Mapwechsel:** In `ShutDown` schreibt das Addon offene Runden nach
  `data/loadingscreen/pending_rounds.json` (Liste von Runden, IDs als String-Werte; gelesen mit
  `util.JSONToTable(…, false, true)` wie `pending.json`), liest sie in `InitPostEntity` ein und
  löscht die Datei erst danach. `pending.json` für Minuten bleibt unverändert.
- **Online:** Die Menge der Menschen ist `sessions` (ab `PlayerInitialSpawn`, bis
  `PlayerDisconnected`). Jede Änderung startet einen Entprell-Timer von 15 s, danach geht die ganze
  Liste als `{"online": [...]}`. Dazu im 5-Minuten-Takt als Lebenszeichen, solange die Liste nicht
  leer ist. Nach dem Mapstart meldet das Addon frühestens nach 120 s (die Spieler laden neu, B9);
  dieser erste Bericht geht immer, auch leer. In `ShutDown` wird nichts gesendet.
- **Kartennamen:** In `InitPostEntity` liest das Addon `data/enhancedmapvote/maps.json` selbst (mit
  `util.JSONToTable(…, false, true)`, unabhängig von der Ladereihenfolge der Addons). Fehlt die
  Datei, sendet es nichts. Gemeldet werden nur Einträge mit nicht leerem `displayName` und gültigem
  Kartennamen, nach Namen sortiert, höchstens 256. Ist ein Name kein gültiges UTF-8
  (`utf8.len` liefert `nil`), kürzt es am Ende bis zu drei Bytes, bis er gültig ist; bleibt er
  ungültig, fällt der Eintrag mit einer Logzeile weg. Eigene Meldung, mit bis zu drei Versuchen wie
  das Team.
- Bestehendes (Minuten, Team, `pending.json`) bleibt unverändert.

## Rollout (Reihenfolge, wer)

1. Claude: Tests grün, `?demo=1` geprüft, Vorschaubilder.
2. Claude nach Leons OK: `wrangler d1 migrations apply DB --remote` (Migration 0002), dann
   Worker-Deploy. Erst danach das neue Addon, sonst gingen Runden, Online und Karten verloren.
3. Claude: Addon-Stand liegt per Symlink schon auf dem lokalen Server; Serverneustart.
4. Leon (nach Rückfrage): Push, Pages veröffentlicht die Seite.
5. Leon: Abnahme beim Verbinden mit dem lokalen Server (B18).

## Prüfung

- `worker/`: `npm test` mit Fakes; Kern ≥ 95 %, gesamt ≥ 80 %; Architekturtest. Fälle siehe
  `tasks.md` W1. Lauf gegen `wrangler dev --local` mit Migration 0001 und 0002: Ingest mit allen
  Feldern, D1-Zeilen per `wrangler d1 execute --local` geprüft, die drei GET-Endpunkte.
- `site/`: `npm test` (Unit, Abdeckung `core.js` ≥ 95 %, stylelint gegen Chrome 86, ES5-Suche);
  Vorschaubilder `?demo=1` in 1920×1080 und 1280×1024, je de und en, einmal mit Fake-Dienst und
  einmal ohne (B14).
- `addon/`: glualint. Kein TDD (Adapter gegen das echte Spiel, keine Lua-Laufzeit). Lauf auf dem
  lokalen Testserver nach dem Deploy, mit `minHumans: 1`: eine Runde als Traitor gewinnen, eine als
  Unschuldiger verlieren, eine durch Zeitablauf beenden; danach stimmen die Zeilen in `rounds` in D1.
  Online: Leon erscheint nach höchstens 30 s, nach dem Verlassen verschwindet er; ein Mapwechsel
  lässt die Liste stehen. Karten: 65 Zeilen in `maps`, ein geänderter Anzeigename kommt nach dem
  nächsten Mapwechsel an.
- **Rauchtest je Merge:** `?demo=1` lädt ohne Konsolenfehler; `GET /v1/activity/<id>` enthält
  `rounds`; `GET /v1/online` und `GET /v1/maps/ttt_talsperre` antworten `200`.

## Paketschnitt

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees; Schnittstelle ist dieser Plan.

| Paket | Dateien | Modell |
| --- | --- | --- |
| W Dienst | `worker/**` | Opus `high` (`[heikel]`: Meldeformat und Schreibweg sind die Risikomerkmale) |
| S Seite | `site/**` | Sonnet |
| A Addon | `addon/**` | Sonnet |

Der Orchestrator führt `specs/`, `CLAUDE.md` und den Rollout. Paket A braucht für den Lauf auf dem
Server den deployten Dienst aus W; bis dahin nur glualint.

## Testzeit-Zuwachs

Geschätzt etwa 60 neue Tests im Dienst und 30 in der Seite, alle ohne I/O. `worker` `npm test` von
2,2 s auf etwa 3 s, `site` von 0,4 s auf etwa 0,6 s (ohne stylelint). Kein neuer schwerer Lauf;
Vorschaubilder und der Lauf auf dem Testserver sind Handschritte wie in 001.
