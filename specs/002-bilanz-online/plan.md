# Plan 002: Unnützes Wissen, Online-Liste und Kartennamen

Spec: [`spec.md`](spec.md). Stufe L, Planprüfung und Code-Review durch frische Agenten. Baut auf
[`../001-ladebildschirm/plan.md`](../001-ladebildschirm/plan.md) auf; was dort steht und hier nicht
geändert wird, gilt weiter (ES5 in `site/`, CSS für Chrome 86, Worker hexagonal, Abrufe erst nach
`load` mit 3 s Zeitlimit, Daten vom Dienst nur per `textContent`).

## Befunde vorab

- **TTT2-Hooks und -Funktionen** (Quelle: TTT2 `lua/ttt2/libraries/gameloop.lua`,
  `gamemodes/terrortown/gamemode/server/sv_main.lua`, GMod-Wiki):
  - Rundenphase: `gameloop.GetRoundState()` (ältere Fassungen: globales `GetRoundState()`),
    `ROUND_ACTIVE`; Rundenbeginn `TTTBeginRound`, Rundenende `TTTEndRound(result)`.
  - Tod: `DoPlayerDeath(ply, attacker, dmginfo)` mit `dmginfo:IsFallDamage()`,
    `dmginfo:IsDamageType(DMG_DROWN)`, `dmginfo:IsExplosionDamage()`, `dmginfo:GetInflictor()`.
  - Treffer: `PostEntityTakeDamage(ent, dmginfo, took)`; `took` ist wahr, wenn Schaden ankam.
  - Team: `attacker:IsInTeam(victim)` (TTT2, berücksichtigt Teams mit „unbekannt“).
  - Brechstange: Klasse `weapon_zm_improvised`.
  - Waffen: `weapons.GetList()` liefert alle SWEPs mit `ClassName` und `PrintName`. Viele
    TTT-Waffen tragen als `PrintName` einen Sprachschlüssel (etwa `crowbar_name`). **Zu prüfen in
    Paket A:** ob TTT2 auf dem Server übersetzen kann (`LANG.TryTranslation` bzw.
    `LANG.GetTranslationFromLanguage(key, "english")`). Geht das nicht, meldet das Addon für solche
    Waffen keinen Namen; die Seite hat für die Standardwaffen eine eigene Liste.
- **Hammer-Einheiten:** 1 Einheit = 0,75 Zoll = 1,905 cm. Laufen in TTT2 etwa 220 Einheiten/s,
  Sprint und Tempo-Items bis etwa 400. Grenze für einen Schritt je Sekunde: 600 Einheiten (11,4 m).
- **Enhanced Map Vote** (`gmod_ttt_addon_enhancedmapvote/lua/enhancedmapvote/sv_maplist.lua`):
  `data/enhancedmapvote/maps.json` ist `{ "<map>": { "excluded": bool, "displayName": "<text>" } }`.
  Ein fehlender Eintrag oder `""` heißt: kein Anzeigename. Der Name wird mit `string.sub(…, 1, 48)`
  gekürzt, also nach **Bytes**: Ein Umlaut an Stelle 48 kann zerschnitten sein. Lokal sind 65 von 67
  Maps benannt, der längste Name hat 22 Byte, die Datei hat etwa 5 KB.
- **Strenges UTF-8 am Ingest:** `readBody` dekodiert mit `fatal: true`. Ein einziger zerschnittener
  Name machte die ganze Meldung zu `400`. Das Addon repariert Karten- und Waffennamen deshalb vor dem
  Senden.
- **D1 Gratis-Stufe:** 100 000 geschriebene und 5 Mio. gelesene Zeilen je Tag; ein `batch()` zählt
  als eine Abfrage (Grenze 50 je Aufruf), je Anweisung höchstens 100 gebundene Werte. Jeder
  Schreibvorgang in eine Tabelle mit Index zählt zusätzlich eine Zeile je betroffenem Index; die
  Schätzung rechnet deshalb mit Faktor 2. Ein Update nur nicht indizierter Spalten kostet keine
  Indexzeile.
- **Alter Dienst, neues Addon:** `parseIngest` von 001 übergeht unbekannte Felder. Ein neues Addon
  gegen den alten Dienst verliert also nur die neuen Daten, nicht die Spielzeit. Trotzdem zuerst den
  Dienst ausrollen.
- Tests heute: `worker` `npm test` 2,2 s (101 Tests, zweimal mit Abdeckung), `site` `npm run
  test:unit` 0,4 s (43 Tests), dazu stylelint.

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau. Alles aus 001 bleibt gültig; neu oder geändert:

### `POST /v1/ingest` (geändert)

Höchstgröße **128 KB** (bisher 32 KB, wegen der Waffen- und Kartenliste). Fünf neue, optionale
Felder; jedes kann allein oder mit den anderen kommen. Erst wird alles geprüft, dann schreibt
**ein** `batch()`; ist irgendein Teil ungültig, antwortet der Dienst `400` und schreibt nichts, auch
keine Spielzeit (B18). Für Listen gilt wie bisher: `{}` aus `util.TableToJSON` zählt als leere
Liste.

```json
{
  "players":    [{"id": "7656119…", "minutes": 5}],
  "staff":      [{"id": "7656119…", "group": "admin"}],
  "stats":      [{"id": "7656119…", "firstDeaths": 1, "deathsFall": 0, "deathsDrown": 0,
                  "deathsBlast": 1, "deathsCrowbar": 0, "teamkills": 0, "distanceM": 812,
                  "weaponHits": [{"class": "weapon_ttt_m16", "hits": 14}]}],
  "mapMinutes": [{"map": "ttt_talsperre", "minutes": 80}],
  "online":     ["7656119…", "7656119…"],
  "maps":       [{"name": "ttt_talsperre", "displayName": "Talsperre"}],
  "weapons":    [{"class": "weapon_ttt_m16", "name": "M16"}]
}
```

- `stats`: 0 bis 64 Einträge, jede `id` höchstens einmal (sonst `400`). Die sechs Zähler sind
  ganze Zahlen 0 bis 1 000, fehlende zählen 0. `distanceM` ganze Zahl 0 bis 100 000. `weaponHits`
  0 bis 16 Einträge, `class` Muster `^[A-Za-z0-9_]{1,64}$`, jede Klasse einmal, `hits` 1 bis
  10 000. Ein Eintrag ganz aus Nullen ist gültig und schreibt nichts.
- `mapMinutes`: 0 bis 16 Einträge, `map` Muster `^[A-Za-z0-9_.-]{1,64}$`, `minutes` 1 bis 10 000;
  doppelte Maps werden summiert (dann höchstens 20 000). Gebucht auf den Monat von heute
  (Europe/Berlin, `YYYY-MM`).
- `online`: 0 bis 64 SteamID64, doppelte → `400`. Ist das Feld da, **ersetzt** es die Online-Liste
  ganz und gilt als Lebenszeichen (Zeitpunkt in `meta('online_at')`), auch wenn sich nichts ändert.
- `maps`: 0 bis 256 Einträge. `name` Muster wie bei `mapMinutes`, doppelte → `400`. `displayName`
  String, nach Trimmen 1 bis 64 Zeichen (Codepoints), ohne Steuerzeichen (`U+0000`–`U+001F`,
  `U+007F`). Ist das Feld da, **ersetzt** es die Liste der Anzeigenamen ganz.
- `weapons`: 0 bis 512 Einträge, `class` wie bei `weaponHits`, doppelte → `400`, `name` wie
  `displayName`, höchstens 48 Zeichen. Ist das Feld da, **ersetzt** es die Liste ganz.
- Fehlt ein Feld, bleibt der zugehörige Bestand unverändert.

**Schreiben:**

- `players` und `stats` derselben ID werden zu **einer** Anweisung auf `players` zusammengeführt:
  Minuten, Zähler und Strecke als Summanden. Ein `stats`-Eintrag ohne Minuten legt die Zeile mit
  0 Minuten an bzw. setzt `last_seen` auf heute. `activity` bekommt wie bisher nur Minuten > 0.
- `weaponHits`: je (ID, Klasse) ein Upsert in `weapon_hits` mit Summe.
- `mapMinutes`: je Map ein Upsert in `map_minutes` (Map, Monat).
- `online`, `maps`, `weapons`: Der Dienst liest vor dem `batch()` den Bestand (nur für gemeldete
  Felder) und schreibt nur Unterschiede (Kern `diff.js`): neue Zeilen, geänderte Namen, gelöschte
  Zeilen; bei `online` dazu immer `meta('online_at')`. Zwei gleichzeitige Meldungen können sich
  überholen; die nächste volle Liste heilt das.

### `GET /v1/activity/<id>` (erweitert)

Wie 001, dazu `stats`:

```json
{"totalMinutes": 2520, "lastSeen": "2026-12-09", "days": [ … ],
 "stats": {"firstDeaths": 37, "deathsFall": 12, "deathsDrown": 2, "deathsBlast": 5,
           "deathsCrowbar": 3, "teamkills": 4, "distanceM": 140250,
           "favoriteWeapon": {"class": "weapon_ttt_m16", "name": "M16", "hits": 312}}}
```

`favoriteWeapon` ist die Klasse mit den meisten Treffern (bei Gleichstand die kleinere Klasse nach
Name), `name` aus `weapons` oder `null`; ohne Treffer `null`. Unbekannte ID: alle Zähler 0,
`favoriteWeapon` `null`.

### `GET /v1/facts` (neu)

```json
{"totals": {"players": 214, "minutes": 386400, "firstDeaths": 2210, "deathsFall": 1204,
            "deathsDrown": 88, "deathsBlast": 431, "deathsCrowbar": 157, "teamkills": 302,
            "distanceM": 9120000},
 "topMap": {"month": "2026-12", "name": "ttt_nuketown", "displayName": "Nuketown", "minutes": 9120},
 "topWeapon": {"class": "weapon_ttt_m16", "name": "M16", "hits": 18800}}
```

- Summen über `players`, `topWeapon` über `weapon_hits` (Summe je Klasse), `topMap` aus
  `map_minutes` für den laufenden Monat; `topMap`/`topWeapon` `null` ohne Daten.
- Gerechnet beim Lesen, Ergebnis **10 Minuten im Cache API** (Schlüssel ohne Abfrageteil);
  `Cache-Control: max-age=300`.

### `GET /v1/online` (neu)

```json
{"players": [{"name": "Descent", "avatar": "https://…_full.jpg", "staff": true}], "count": 7}
```

- `count` ist die Zahl der gemeldeten Menschen, auch derer ohne Steam-Profil; `players` enthält nur
  die mit Profilnamen. Keine SteamID in der Antwort.
- `staff` ist wahr, wenn die ID in der Tabelle `staff` steht (das Addon meldet dort nur
  Team-Gruppen).
- Ist `meta('online_at')` älter als **15 Minuten** oder fehlt, lautet die Antwort
  `{"players": [], "count": 0}` (B8).
- Profile über denselben Weg wie `/v1/staff` (`loadProfiles`, Steam höchstens einmal je Stunde je
  ID, ein Steam-Aufruf für alle). `upsertProfiles` schreibt künftig auch für IDs aus `online` in D1.
- Reihenfolge: Team zuerst, sonst nach Name ohne Groß/Klein.
- `Cache-Control: max-age=15`, damit Kommen und Gehen in etwa 30 s sichtbar sind (B6).

### `GET /v1/maps/<name>` (neu)

`name` nach URL-Dekodieren mit dem Muster aus `maps`, sonst `400`. Antwort
`{"name": "ttt_talsperre", "displayName": "Talsperre"}`, unbekannt `"displayName": null`.
`Cache-Control: max-age=300`.

### Unverändert

`/v1/profiles`, `/v1/staff` (die Seite fragt es nicht mehr ab; der Endpunkt bleibt für
Abwärtsverträglichkeit), Schlüsselprüfung, CORS, 404/405, Fehler `503` ohne Details.

### Migration `0002_facts_online_maps.sql`

```sql
-- Mishap counters and walked distance ride on the players row the playtime report writes anyway.
ALTER TABLE players ADD COLUMN first_deaths INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_fall INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_drown INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_blast INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_crowbar INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN teamkills INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN distance_m INTEGER NOT NULL DEFAULT 0;
-- Hits on other humans per player and weapon class.
CREATE TABLE weapon_hits (id TEXT NOT NULL, class TEXT NOT NULL, hits INTEGER NOT NULL,
  PRIMARY KEY (id, class));
-- Player minutes per map and month (YYYY-MM, Europe/Berlin).
CREATE TABLE map_minutes (map TEXT NOT NULL, month TEXT NOT NULL, minutes INTEGER NOT NULL,
  PRIMARY KEY (map, month));
-- Humans on the server right now; replaced by every online report (diffed).
CREATE TABLE online (id TEXT PRIMARY KEY);
-- Display names from Enhanced Map Vote; replaced by every maps report (diffed).
CREATE TABLE maps (name TEXT PRIMARY KEY, display_name TEXT NOT NULL);
-- Weapon names the server reports (PrintName); replaced by every weapons report (diffed).
CREATE TABLE weapons (class TEXT PRIMARY KEY, name TEXT NOT NULL);
-- Small key/value state, e.g. online_at (epoch ms of the last online report).
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

### Grenzen auf einen Blick

| Feld | Grenze |
| --- | --- |
| Meldung | 128 KB |
| `stats` | 0–64, Zähler 0–1 000, `distanceM` 0–100 000, `weaponHits` 0–16 mit `hits` 1–10 000 |
| `mapMinutes` | 0–16, `minutes` 1–10 000, doppelte summiert |
| `online` | 0–64 IDs, keine doppelten |
| `maps` | 0–256, `name` 1–64 aus `[A-Za-z0-9_.-]`, `displayName` 1–64 Zeichen ohne Steuerzeichen |
| `weapons` | 0–512, `class` 1–64 aus `[A-Za-z0-9_]`, `name` 1–48 Zeichen ohne Steuerzeichen |
| Online-Liste veraltet | nach 15 min ohne Meldung |
| Server-Fakten im Cache | 10 min |

## D1-Last

Annahmen für einen Spieleabend: 5 h, 16 Menschen, 60 Meldungen im 5-Minuten-Takt, 10 Mapwechsel,
40-mal Kommen oder Gehen, je Spieler und Meldung Treffer mit etwa zwei Waffen. Faktor 2 für
Indexzeilen.

| Quelle | Rechnung | Zeilen |
| --- | --- | --- |
| Spielzeit (001) | 60 × 16 × 2 Upserts × 2 | 3 840 |
| Zähler und Strecke (neu) | in derselben `players`-Zeile wie die Spielzeit | 0 |
| Waffentreffer (neu) | 60 × 16 × 2 Klassen × 2 | 3 840 |
| Minuten je Map (neu) | 60 × 1 × 2 | 120 |
| Online (neu) | 50 geänderte Zeilen × 2 + 110 Lebenszeichen × 2 | 320 |
| Karten- und Waffennamen (neu) | unverändert 0; beim ersten Mal etwa 215 × 2 | 0 (430) |
| Team (001, je Mapwechsel neu geschrieben) | 10 × 6 × 2 | 120 |
| Profile (001) | etwa 20 IDs × 5 Stunden × 2 | 200 |
| **Summe** | | **etwa 8 400 (8 % von 100 000)** |

Neu durch 002 sind etwa 4 300 Zeilen je Abend, fast alles Waffentreffer. Ein Server, der 24 h voll
mit 16 Menschen läuft: Spielzeit 18 400, Waffentreffer 18 400, Minuten je Map 580, Online 1 100,
Team 580, Profile 770, zusammen etwa **39 800 (40 %)**. Reicht das nicht, ist der Hebel, Treffer
nur alle 15 Minuten zu melden (dann etwa 27 000).

Lesen: Server-Fakten lesen beim Rechnen alle Zeilen von `players` und `weapon_hits` (nach einem
Jahr geschätzt 300 und 3 000 Zeilen); mit 10 Minuten Cache höchstens 144 Rechnungen am Tag, also
höchstens etwa 500 000 Zeilen (10 % von 5 Mio.). Alles andere bleibt unter 1 %.

## Dienst (`worker/`)

- Kern, neu: `src/core/stats.js` (Prüfung von `stats` und `mapMinutes`, Zusammenführen mit
  `players`, Antwortteil `stats`, Lieblingswaffe), `src/core/facts.js` (Antwort `/v1/facts` aus
  Summen und Bestwerten, Monat aus dem Berliner Tag), `src/core/online.js` (Prüfung, veraltet
  ja/nein, Antwort mit Sortierung und `count`), `src/core/names.js` (Prüfung von `maps` und
  `weapons`, Kartenname im Pfad, Trimmen, Steuerzeichen), `src/core/diff.js` (Unterschied zweier
  Listen bzw. Zuordnungen).
- Kern, geändert: `ingest.js` (`MAX_BODY_BYTES` 128 KB, `parseIngest` ruft die neuen Prüfungen und
  liefert die neuen Felder je `null` = nicht gemeldet), `routes.js` (`facts`, `online`, `maps`),
  `activity.js` (`stats` in die Antwort).
- Adapter `db.js`: `getPlayer` mit den neuen Spalten, `getTopWeapon(id)`, `getTotals()`,
  `getTopWeaponAll()`, `getTopMap(month)`, `getOnline()`, `getOnlineAt()`, `getMaps()`,
  `getMap(name)`, `getWeapons()`; `applyIngest` um alle neuen Schreibvorgänge erweitert (weiterhin
  **ein** `batch()`); `upsertProfiles` auch für IDs aus `online`. Adapter `cache.js`: Antwort-Cache
  für `/v1/facts`.
- `app.js`: Routen, Cache-Köpfe je Route; `ingest` liest Bestände nur für gemeldete Felder.
- `scripts/smoke.mjs` fragt zusätzlich `/v1/facts`, `/v1/online` und `/v1/maps/ttt_talsperre` ab.
- Architekturtest unverändert gültig; neue Kerndateien fallen unter die Schwelle 95 %.

## Seite (`site/`)

- `index.html`: Meta-Zeile weg; Serverkachel mit Zeile `facts` („Modus **TTT2** | Plätze **16**“,
  Trennstrich als `<i>`, ausgeblendet bis `GameDetails`); Kartenname als `<span id="mapMain">` und
  `<small id="mapTech">`; Spielerkarte wie 001; neue Karte `onlineCard` (Überschrift, Zahl, Liste,
  Legende); neue Karte `factCard` (Überschrift, ein Fakt); `teamCard` weg; Regel-Karte wird
  `sayingCard` ohne Überschrift und Punkte. Reihenfolge nach Spec.
- **Spalte ohne Lücken** (`style.css`): `.side` ist eine Flex-Spalte mit `justify-content:
  flex-start`, Abstand zwischen sichtbaren Kacheln fest (`.side > .card + .card { margin-top:
  1.6vh }`, ausgeblendete Kacheln mit `display: none`), kein `margin-top: auto`, `overflow:
  hidden` als letzte Sicherung. Rollenfarben entfallen.
- **Online-Liste kürzen** (`app.js`): Nach jedem Rendern der Spalte und bei `resize` misst die Seite,
  ob die Unterkante der letzten Kachel unter der Unterkante von `.side` liegt. Wenn ja, zeigt die
  Liste eine Reihe (fünf Stellen) weniger, die letzte Stelle als „+N weitere“, bis es passt;
  mindestens eine Reihe. Die Rechnung „wie viele Stellen bei wie vielen Reihen“ ist rein
  (`core.js`), nur das Messen im DOM.
- `config.js`:
  - `rules` wird `sayings`, eine Liste von `{de, en}`; die fünf alten mit gleichem Text in beiden
    Sprachen, die 14 neuen nach Spec. `sayingMs: 6000`, `factMs: 7000`, `fadeTextMs: 400`.
  - `playtimeFacts`: zehn Umrechnungen `{key, minutes}` bzw. `{key, kmPerHour}`, Faktoren nach
    Spec; `routes`: acht Strecken `{key, meters}`.
  - `weaponNames`: Klassenname → `{de, en}` für die Standardwaffen von TTT2 (Brechstange, Pistole,
    Deagle, Glock, M16, MAC10, Shotgun, Gewehr, H.U.G.E-249, Messer, Granaten, C4 und weitere);
    Paket S gleicht die Klassen nach dem Deploy mit der Liste ab, die das Addon meldet.
  - `staffGroups` und `ruleMs` entfallen. `onlineMax: 15`.
- `lang.js`: Texte nach Spec (Abschnitt „Unnützes Wissen: Texte“), je mit Einzahlform `_one`, wo
  nötig; Monatsnamen; `fact_title` („Unnützes Wissen“/„Useless facts“), `facts_mode`,
  `facts_slots`, `online_title`, `online_count`, `online_more` („+{n} weitere“/„+{n} more“),
  `legend_team`, `quote_mark` (de `„`, en `“`). Weg: `meta_*`, `team_title`, `role_*`,
  `rule_heading`.
- `core.js`, neu und rein:
  - `mapTitle(technical, displayName)` → `{main, tech}` (B1, B2); `mapSizeClass` nach `main`.
  - `formatNumber(n, lang)` mit Tausendertrennung.
  - `buildFacts({activity, facts, lang, t, config})` → Liste fertiger Sätze, nur Werte ≥ 1 nach
    Rundung; ohne `activity` nur Server-Fakten; Einzahlform bei 1 (B9, B10, B13).
  - `routePhrase(meters, routes, t)` → Text der Strecke nach Spec oder leer.
  - `weaponLabel(cls, serverName, lang, names)` → Anzeigename nach Spec.
  - `onlineView(data, slots)` → Kacheln (Name, Avatar, Team) gekürzt auf `slots` mit „+N“ und
    `count`; ungültige Einträge fallen weg; `null`, wenn `count` 0 ist (B6).
  - `createShuffle(n, rnd)` → `next()` gibt Indizes in Runden: jede Runde eine Mischung nach
    Fisher-Yates, jeder Index einmal je Runde, der erste einer Runde nie der letzte der vorigen
    (B9, B14). Für Sprüche und Fakten.
  - `selectStaff` entfällt.
- `app.js`: `fetchMap()`, `fetchOnline()`, `fetchFacts()` nach `load`, kein Nachladen;
  `fetchStaff` und `renderTeam` weg; Fakten-Liste neu bauen, wenn Aktivität oder Server-Fakten
  ankommen (Mischung neu, Kachel erscheint erst dann); „7 / 16“ mit `maxplayers` aus
  `GameDetails`, solange das fehlt, nur die Zahl.
- `?demo=1`: Beispieldaten wie im Mockup. Neu `&state=full|partial|offline` für die Vorschaubilder:
  `full` alle Kacheln mit 16 Online, `partial` ohne Spielerkarte und ohne Online-Liste (nur
  Server-Fakten), `offline` ohne Dienst. Mit `api=` gegen einen Fake-Dienst wie bisher.

## Server-Addon (`addon/`)

Weiter nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte. Die Datei
`sv_loadingscreen_report.lua` wird zu klein gehaltenen Teilen unter `addon/lua/loadingscreen_report/`
(Config, Minuten, Zähler, Strecke, Online, Namen), die die Autorun-Datei lädt.

- **Zähler** je Mensch im Speicher, nur in `ROUND_ACTIVE`, nur wenn alle Beteiligten Menschen sind:
  - `DoPlayerDeath(ply, attacker, dmginfo)`: Todesart nach Reihenfolge der Spec (Brechstange per
    Klasse der Waffe aus Inflictor bzw. aktiver Waffe des Angreifers, dann
    `IsExplosionDamage`, `IsFallDamage`, `DMG_DROWN`). Erster Tod der Runde: das erste
    `DoPlayerDeath` nach `TTTBeginRound`; ist das Opfer ein Bot, zählt in dieser Runde niemand.
    Teamkill: Angreifer ist ein anderer Mensch und `attacker:IsInTeam(ply)`.
  - `PostEntityTakeDamage(ent, dmginfo, took)`: `took`, Ziel und Angreifer verschiedene Menschen;
    Waffe = Inflictor, wenn er eine Waffe ist, sonst die aktive Waffe des Angreifers, wenn der
    Inflictor der Angreifer selbst ist; sonst kein Treffer. Gleiches Paar und gleiche Klasse im
    selben Tick (`engine.TickCount()`) zählt einmal.
- **Strecke:** Timer alle 1 s über lebende Menschen mit `MOVETYPE_WALK`, nicht im Fahrzeug. Gezählt
  wird die waagerechte Strecke seit der letzten Probe, wenn der Spieler bei beiden Proben am Boden
  war (`OnGround`) und sie höchstens 600 Einheiten beträgt; sonst nur neuer Bezugspunkt. Spawn und
  Tod setzen den Bezugspunkt zurück. Meter = Einheiten × 0,01905, Rest bleibt im Speicher.
- **Minuten je Map:** Jede ganze Minute, die `Account` in den Puffer bucht, zählt auch für
  `game.GetMap()`.
- **Melden:** im 5-Minuten-Takt mit den Minuten (`stats` und `mapMinutes` in derselben Meldung,
  je höchstens 64 Spieler, bei mehr in Teilen). Schlägt sie fehl, gehen die Werte zurück in den
  Speicher. Deckel im Speicher: Zähler 1 000, Strecke 100 000 m, je Spieler die 16 Klassen mit
  den meisten Treffern, Treffer je Klasse 10 000.
- **Über Mapwechsel:** In `ShutDown` schreibt das Addon offene Zähler, Treffer und Minuten je Map
  nach `data/loadingscreen/pending_stats.json` (Listen mit IDs und Namen als String-Werte; gelesen
  mit `util.JSONToTable(…, false, true)` wie `pending.json`), liest sie in `InitPostEntity` ein und
  löscht die Datei erst danach. `pending.json` für Minuten bleibt unverändert.
- **Online:** Die Menge der Menschen ist `sessions` (ab `PlayerInitialSpawn`, bis
  `PlayerDisconnected`). Jede Änderung startet einen Entprell-Timer von 15 s, danach geht die ganze
  Liste als `{"online": [...]}`. Dazu im 5-Minuten-Takt als Lebenszeichen, solange die Liste nicht
  leer ist. Nach dem Mapstart meldet das Addon frühestens nach 120 s (die Spieler laden neu, B7);
  dieser erste Bericht geht immer, auch leer. In `ShutDown` wird nichts gesendet.
- **Kartennamen:** In `InitPostEntity` liest das Addon `data/enhancedmapvote/maps.json` selbst (mit
  `util.JSONToTable(…, false, true)`, unabhängig von der Ladereihenfolge der Addons). Fehlt die
  Datei, sendet es nichts. Gemeldet werden nur Einträge mit nicht leerem `displayName` und gültigem
  Kartennamen, nach Namen sortiert, höchstens 256.
- **Waffennamen:** In `InitPostEntity` aus `weapons.GetList()`: Klasse und `PrintName`; sieht der
  Name wie ein Sprachschlüssel aus (nur `[a-z0-9_]` mit `_`), versucht das Addon die Übersetzung
  (siehe Befunde), sonst fällt der Eintrag weg. Gleicher Name wie Klasse fällt weg. Höchstens 512,
  nach Klasse sortiert.
- **UTF-8:** Ist ein Karten- oder Waffenname kein gültiges UTF-8 (`utf8.len` liefert `nil`), kürzt
  das Addon am Ende bis zu drei Bytes, bis er gültig ist; bleibt er ungültig, fällt der Eintrag mit
  einer Logzeile weg. Karten- und Waffennamen gehen je in einer eigenen Meldung, mit bis zu drei
  Versuchen wie das Team.
- Bestehendes (Minuten, Team, `pending.json`) bleibt unverändert.

## Rollout (Reihenfolge, wer)

1. Claude: Tests grün, `?demo=1` geprüft, Vorschaubilder.
2. Claude nach Leons OK: `wrangler d1 migrations apply DB --remote` (Migration 0002), dann
   Worker-Deploy. Erst danach das neue Addon, sonst gingen die neuen Daten verloren.
3. Claude: Addon-Stand liegt per Symlink schon auf dem lokalen Server; Serverneustart.
4. Leon (nach Rückfrage): Push, Pages veröffentlicht die Seite.
5. Leon: Abnahme beim Verbinden mit dem lokalen Server (B21).

## Prüfung

- `worker/`: `npm test` mit Fakes; Kern ≥ 95 %, gesamt ≥ 80 %; Architekturtest. Fälle siehe
  `tasks.md` W1. Lauf gegen `wrangler dev --local` mit Migration 0001 und 0002: Ingest mit allen
  Feldern, D1-Zeilen per `wrangler d1 execute --local` geprüft, die vier GET-Endpunkte.
- `site/`: `npm test` (Unit, Abdeckung `core.js` ≥ 95 %, stylelint gegen Chrome 86, ES5-Suche).
  **Vorschaubilder für B16:** `?demo=1&state=full|partial|offline` je in 1920×1080 und 1280×720,
  je `lang=de`; dazu `full` einmal in `lang=en`. Je Bild per `getBoundingClientRect` gemessen und
  notiert: Abstände zwischen sichtbaren Kacheln (gleich auf ±1 px), Unterkante der letzten Kachel
  gegen Fensterhöhe, Zahl der gezeigten Online-Stellen und ob „+N weitere“ steht (bei `full` in
  1280×720 erwartet).
- `addon/`: glualint. Kein TDD (Adapter gegen das echte Spiel, keine Lua-Laufzeit). Lauf auf dem
  lokalen Testserver nach dem Deploy nach B11 und B12. Teamkill und Treffer brauchen einen zweiten
  Menschen. **Vorschlag (offen, Leon entscheidet):** `config.json` bekommt den Testschalter
  `countBots` (Standard `false`, nur für diesen Lauf `true`), damit Leon allein mit den Bots des
  Testing-Tools prüfen kann; danach Gegenprobe mit `false` („Bots zählen nicht“) und Schalter
  entfernen. Ohne Schalter braucht der Lauf einen zweiten Client. Danach stimmen die Zeilen in D1.
  Online und Karten wie in B3, B6, B7.
- **Rauchtest je Merge:** `?demo=1` lädt ohne Konsolenfehler; `GET /v1/activity/<id>` enthält
  `stats`; `GET /v1/facts`, `/v1/online` und `/v1/maps/ttt_talsperre` antworten `200`.

## Paketschnitt

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees; Schnittstelle ist dieser Plan.

| Paket | Dateien | Modell |
| --- | --- | --- |
| W Dienst | `worker/**` | Opus `high` (`[heikel]`: Meldeformat und Schreibweg sind die Risikomerkmale) |
| S Seite | `site/**` | Sonnet |
| A Addon | `addon/**` | Sonnet |

Der Orchestrator führt `specs/`, `mockups/`, `CLAUDE.md` und den Rollout. Paket A braucht für den
Lauf auf dem Server den deployten Dienst aus W; bis dahin nur glualint.

## Testzeit-Zuwachs

Geschätzt etwa 90 neue Tests im Dienst und 50 in der Seite, alle ohne I/O. `worker` `npm test` von
2,2 s auf etwa 3,2 s, `site` von 0,4 s auf etwa 0,7 s (ohne stylelint). Kein neuer schwerer Lauf;
Vorschaubilder (sieben Bilder) und der Lauf auf dem Testserver sind Handschritte wie in 001.
