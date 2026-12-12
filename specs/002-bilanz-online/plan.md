# Plan 002: Unnützes Wissen, Online-Liste und Kartennamen

Spec: [`spec.md`](spec.md). Stufe L, Planprüfung und Code-Review durch frische Agenten. Baut auf
[`../001-ladebildschirm/plan.md`](../001-ladebildschirm/plan.md) auf; was dort steht und hier nicht
geändert wird, gilt weiter (ES5 in `site/`, CSS für Chrome 86, Worker hexagonal, Abrufe erst nach
`load` mit 3 s Zeitlimit, Daten vom Dienst nur per `textContent`). Planprüfung vom 2026-12-12
eingearbeitet, Liste in [`review.md`](review.md).

## Befunde vorab

- **TTT2-Hooks und -Funktionen** (Quelle: TTT2 `lua/ttt2/libraries/gameloop.lua`,
  `gamemodes/terrortown/gamemode/server/sv_main.lua`, GMod-Wiki):
  - Rundenphase: `gameloop.GetRoundState()` (ältere Fassungen: globales `GetRoundState()`),
    `ROUND_ACTIVE`; Rundenbeginn `TTTBeginRound`.
  - Tod: `DoPlayerDeath(ply, attacker, dmginfo)` mit `dmginfo:IsFallDamage()`,
    `dmginfo:IsDamageType(DMG_DROWN)`, `dmginfo:IsExplosionDamage()`, `dmginfo:GetInflictor()`.
  - Treffer: `PostEntityTakeDamage(ent, dmginfo, took)`; `took` ist wahr, wenn Schaden ankam.
  - Team: `attacker:IsInTeam(victim)` (TTT2). Lebend und im Spiel: `ply:IsTerror()`.
  - Brechstange: Klasse `weapon_zm_improvised`, Schaden `DMG_CLUB`.
  - **Sturz nach Stoß (Vermutung aus der TTT-Quelle, Paket A prüft vor der Umsetzung):** Bei
    Fallschaden nach einem Stoß (`ply.was_pushed`, `GM:OnPlayerHitGround`) setzt TTT Angreifer und
    Inflictor auf den Schubser. Die Regeln unten hängen deshalb an der Schadensart, nie allein an
    Angreifer oder Inflictor.
  - Waffen: `weapons.GetStored(class)` bzw. die Waffe selbst liefern `PrintName`. Viele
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
- **Ingest von 001** (`worker/src/core/ingest.js`): `players` darf schon heute fehlen
  (`parsePlayers(undefined)` ergibt `[]`), `staff` ebenso. Eine ungültige Meldung ist ganz
  ungültig. `readBody` dekodiert UTF-8 streng (`fatal: true`).
- **Addon von 001** wertet jede Antwort außer 2xx als Fehlschlag und legt die Minuten zurück. Das
  war harmlos, solange eine Meldung nicht ungültig sein konnte; mit 002 ist es eine Blockade-Gefahr
  (Planprüfung P1). Neu: siehe „Melden und Fehler“.
- **Gratis-Stufe** (Cloudflare-Doku, Stand 2026-12-12):
  - Workers: 100 000 Anfragen je Tag, **10 ms CPU je Aufruf**, 50 Unteranfragen je Aufruf.
  - D1: 100 000 geschriebene und 5 Mio. gelesene Zeilen je Tag; **50 Abfragen je Aufruf, ein
    `batch()` zählt als eine**; je Anweisung höchstens 100 gebundene Werte und 100 KB SQL. Für die
    Zahl der Anweisungen in einem `batch()` nennt die Doku keine eigene Grenze; die Pläne hier
    halten jede Meldung unter 520 Anweisungen (Tabelle unten) und messen die größte in W4.
  - Jeder Schreibvorgang in eine Tabelle mit Index zählt zusätzlich eine Zeile je betroffenem
    Index; die Schätzung rechnet deshalb mit Faktor 2. Ein Update nur nicht indizierter Spalten
    kostet keine Indexzeile.
- **Lua-Tests ohne GMod:** Auf dem Rechner gibt es kein `lua` und kein `luajit`. Vorhanden ohne
  Installation ist nur `luau.exe` 0.747.0 im Werkzeugspeicher von rokit
  (`~/.rokit/tool-storage/luau-lang/luau/0.747.0/`), aber nicht im Repo und nicht in CI. Gewählt
  ist deshalb **`wasmoon`** (npm, MIT, Lua 5.4 als WebAssembly, Stand 2026-12-11) als
  devDependency, gestartet aus `node --test` wie Seite und Dienst und damit auch in CI lauffähig.
  Unterschied zu GMod (LuaJIT, Lua 5.1): Lua 5.4 kennt Ganzzahlen und Fließkommazahlen getrennt;
  die reinen Funktionen nutzen nur die gemeinsame Teilmenge (kein `goto`, kein `//`, keine
  Bit-Operatoren, keine GLua-Erweiterungen wie `!=`, `continue`, `//`-Kommentare). GLua-Syntax
  im reinen Modul lässt den Test schon beim Laden scheitern. Was es nur in Lua 5.4 gibt
  (`table.unpack`, `utf8`, `math.type`, `math.tointeger`, `string.pack`), setzt der Test vor dem
  Laden auf `nil`, damit das Modul nicht versehentlich darauf baut (Delta D5). `fengari` (Lua 5.3, zuletzt 2025)
  ist verworfen: älter, langsamer, gleicher Unterschied zu 5.1.
- **Alter Dienst, neues Addon:** `parseIngest` von 001 übergeht unbekannte Felder. Ein neues Addon
  gegen den alten Dienst verliert also nur die neuen Daten, nicht die Spielzeit. Trotzdem zuerst den
  Dienst ausrollen.
- Tests heute: `worker` `npm test` 2,2 s (101 Tests, zweimal mit Abdeckung), `site` `npm run
  test:unit` 0,4 s (43 Tests), dazu stylelint.

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau. Alles aus 001 bleibt gültig; neu oder geändert:

### `POST /v1/ingest` (geändert)

Höchstgröße **128 KB** (bisher 32 KB, wegen der Kartenliste). **Alle Felder sind optional,
`players` eingeschlossen** (fehlt es, werden keine Minuten gebucht); eine Meldung nur mit
`online`, nur mit `maps` oder nur mit `stats` ist gültig. Erst wird alles geprüft, dann schreibt
**ein** `batch()`; ist irgendein Teil ungültig, antwortet der Dienst `400` und schreibt nichts
(B18). `{}` aus `util.TableToJSON` zählt bei **jeder** Liste als leere Liste, auch bei
`weaponHits`.

```json
{
  "players":    [{"id": "7656119…", "minutes": 5}],
  "staff":      [{"id": "7656119…", "group": "admin"}],
  "stats":      [{"id": "7656119…", "firstDeaths": 1, "deathsFall": 0, "deathsDrown": 0,
                  "deathsBlast": 1, "deathsCrowbar": 0, "teamkills": 0, "distanceM": 812,
                  "weaponHits": [{"class": "weapon_ttt_m16", "hits": 14}]}],
  "mapMinutes": [{"map": "ttt_talsperre", "minutes": 80}],
  "weapons":    [{"class": "weapon_ttt_m16", "name": "M16"}],
  "online":     ["7656119…", "7656119…"],
  "maps":       [{"name": "ttt_talsperre", "displayName": "Talsperre"}]
}
```

Bedeutung der Felder:

- `stats`: Zähler und Strecke je Spieler seit der letzten Meldung; Summanden. Ein Eintrag ganz aus
  Nullen ist gültig und schreibt nichts.
- `mapMinutes`: Spielerminuten je Map seit der letzten Meldung; doppelte Maps werden summiert.
  Gebucht auf den Monat von heute (Europe/Berlin, `YYYY-MM`).
- `weapons`: Anzeigenamen von Waffenklassen, **nur hinzufügen oder ändern** (kein Ersetzen der
  ganzen Liste). Das Addon schickt einen Namen nur für Klassen, die in `weaponHits` vorkommen,
  einmal je Map. So bleibt die Liste klein.
- `online`: **ersetzt** die Online-Liste ganz und gilt als Lebenszeichen (Zeitpunkt in
  `meta('online_at')`), auch wenn sich nichts ändert.
- `maps`: **ersetzt** die Liste der Anzeigenamen ganz.
- Fehlt ein Feld, bleibt der zugehörige Bestand unverändert.

### Gemeinsame Grenzen (Dienst prüft, Addon hält ein)

Diese Tabelle ist **verbindlich für beide Pakete**. Der Dienst weist jede Verletzung mit `400`
ab. Das Addon hält jede Grenze **vor dem Senden** ein (Spalte „Addon“), sodass eine `400` nur bei
einem Fehler im Addon vorkommt. Muster gelten für den ganzen String.

| Feld | Dienst prüft | Addon |
| --- | --- | --- |
| Meldung | höchstens 128 KB UTF-8 | misst `#json` vor dem Senden; Kartenliste kürzen, bis es passt |
| SteamID64 (überall) | `^7656119[0-9]{10}$` | nur Menschen per `SteamID64()`, sonst Eintrag weg |
| `players` | 0–64, `minutes` 1–60, doppelte summiert bis 120 | wie 001 (Puffer je Spieler ≤ 60) |
| `staff` | 0–32, `group` `^[a-z0-9_]{1,32}$` | wie 001 |
| `stats` | 0–16 Einträge, jede ID einmal | Teile zu je 16 Spielern |
| Zähler (6 Stück) | ganze Zahl 0–1 000, fehlt = 0 | Deckel 1 000 im Speicher |
| `distanceM` | ganze Zahl 0–100 000 | Deckel 100 000 im Speicher |
| `weaponHits` | 0–8 je Spieler, `class` `^[A-Za-z0-9_]{1,64}$`, jede einmal, `hits` 1–10 000 | ungültige Klassen nie zählen; die 8 mit den meisten Treffern; Deckel 10 000 |
| `mapMinutes` | 0–16, `map` `^[A-Za-z0-9_.-]{1,64}$`, `minutes` 1–10 000 | Deckel 10 000 je Map; mehr als 16 Maps: die 16 größten, Rest bleibt für die nächste Meldung |
| `weapons` | 0–128, `class` wie oben, jede einmal, `name` siehe Namen, höchstens 48 Zeichen | nur Klassen aus `weaponHits` dieser Meldung (höchstens 16 × 8 = 128, ergibt sich aus den Grenzen darüber); erst nach `2xx` als gemeldet markiert |
| `online` | 0–64 IDs, jede einmal | die ersten 64 nach ID sortiert |
| `maps` | 0–256, `name` wie `map`, jeder einmal, `displayName` siehe Namen, höchstens 64 Zeichen | ungültige weg, nach Namen sortiert, die ersten 256 |
| Namen (`displayName`, `name`) | String, nach Trimmen 1 bis Höchstlänge Zeichen (Codepoints); keine Steuerzeichen C0 (`U+0000`–`U+001F`), `U+007F`, C1 (`U+0080`–`U+009F`), keine Bidi-Steuerzeichen (`U+202A`–`U+202E`, `U+2066`–`U+2069`), keine einzelnen Surrogate | gleiche Prüfung in Lua (reines Modul); bei Verstoß Eintrag weg. Ungültiges UTF-8: am Ende bis zu 3 Bytes kürzen, sonst weg |

Kartennamen (`map`, `name`, Pfad von `/v1/maps/<name>`) speichert und sucht der Dienst **klein
geschrieben** (Planprüfung P10). Doppelte prüft er **nach** dem Kleinschreiben; das Addon schreibt
Kartennamen schon vor dem Senden klein und fasst Doppelte zusammen (bei `maps` gewinnt der erste
nach Sortierung, bei `mapMinutes` die Summe, gedeckelt auf 10 000; Delta D6).

**`weapons` bis 128 statt 32** (Delta D1): Die Zahl ergibt sich aus den Grenzen von `stats` und
`weaponHits`, sodass das Addon die Namen nicht eigens aufteilen und nachhalten muss. Die
Zusatzmeldung wächst dadurch auf höchstens 288 Anweisungen und etwa 40 KB, beides weit unter den
Grenzen.

**Größte Meldung je Art** (Anweisungen im `batch()`): Minuten 64 × 2 + 1 + 32 = 161; Zusatzdaten
16 × (1 + 8) + 16 + 128 = 288; Online 64 + 64 + 1 = 129; Karten 256 Löschungen + 256 Einfügungen =
512. W4 misst die Kartenmeldung mit 256 neuen Namen gegen den alten Bestand von 256.

### Melden und Fehler (Addon)

Das Addon schickt **vier Arten von Meldungen getrennt**: Minuten (wie 001, mit Team beim Start),
Zusatzdaten (`stats`, `mapMinutes`, `weapons`), Online, Karten. Begründung: Der Dienst bleibt
unverändert „alles oder nichts“ (B18), und ein Fehler in den Zusatzdaten kann die Spielzeit nicht
mitreißen. Teilannahme im Dienst wäre die Alternative; sie bräuchte eine neue Antwort mit Angaben,
was gebucht wurde, und das Addon müsste sie auswerten. Zwei Meldungen statt einer im 5-Minuten-Takt
kosten 288 Anfragen am Tag mehr, bei 100 000 frei.

Antwort auf eine Meldung:

| Antwort | Minuten | Zusatzdaten | Online | Karten |
| --- | --- | --- | --- | --- |
| 2xx | gebucht | gebucht | gebucht | gebucht |
| `400`, `413` | verwerfen mit Logzeile | verwerfen mit Logzeile | verwerfen | verwerfen mit Logzeile |
| **jede andere Antwort** (3xx, `401`, `403`, `404`, `405`, `429`, sonstige 4xx, 5xx) und Netzfehler (Code 0) | zurück in den Speicher wie 001 | zurück in den Speicher, Versuchszähler + 1 (siehe unten) | verwerfen; das nächste Lebenszeichen folgt von selbst | bis zu 3 Versuche im Abstand von 60 s wie das Team |

Nur `400` und `413` verwerfen also Minuten: Beide heißen „dieser Inhalt wird nie angenommen“. Eine
falsche URL in `config.json` (`404`, `405`, Umleitung) kostet keine Minuten (Delta D2).
`logic.classifyResponse(code)` gibt `"ok"` (200–299), `"drop"` (400, 413) oder `"retry"` (alles
andere) zurück.

**Versuchszähler der Zusatzdaten** (Delta D3): Im Speicher trägt jeder Zusatzdaten-Eintrag einen
Zähler `tries`: je SteamID64 für `stats` (samt `weaponHits`) und je Map für `mapMinutes`. Beim
Zurücklegen (`logic.putBackExtras`) werden die gesendeten Werte zum Speicher addiert und `tries`
auf das Maximum aus Speicher und gesendetem Eintrag plus 1 gesetzt. Erreicht `tries` 3, verwirft
`putBackExtras` den Eintrag ganz (auch Werte, die inzwischen dazukamen) mit einer Logzeile. Eine
angenommene Meldung setzt nichts zurück, denn ihre Einträge sind dann aus dem Speicher; neue Werte
beginnen mit `tries = 0`. Waffennamen brauchen keinen Zähler: Sie werden aus den Treffern jeder
Meldung neu abgeleitet und erst nach `2xx` als gemeldet markiert. `tries` überlebt den Mapwechsel
in `pending_stats.json`.

Weil alle Werte im Speicher gedeckelt sind, wächst nichts ohne Grenze, auch wenn der Dienst einen
Tag lang `503` antwortet.

### `GET /v1/activity/<id>` (erweitert)

Wie 001, dazu `stats`:

```json
{"totalMinutes": 2520, "lastSeen": "2026-12-09", "days": [ … ],
 "stats": {"firstDeaths": 37, "deathsFall": 12, "deathsDrown": 2, "deathsBlast": 5,
           "deathsCrowbar": 3, "teamkills": 4, "distanceM": 140250,
           "favoriteWeapon": {"class": "weapon_ttt_m16", "name": "M16", "hits": 312}}}
```

`favoriteWeapon` ist die Klasse mit den meisten Treffern (bei Gleichstand die kleinere Klasse nach
Name), `name` per `LEFT JOIN` aus `weapons` oder `null`; ohne Treffer `null`. Unbekannte ID: alle
Zähler 0, `favoriteWeapon` `null`.

### `GET /v1/facts` (neu)

```json
{"totals": {"players": 214, "minutes": 386400, "firstDeaths": 2210, "deathsFall": 1204,
            "deathsDrown": 88, "deathsBlast": 431, "deathsCrowbar": 157, "teamkills": 302,
            "distanceM": 9120000},
 "topMap": {"month": "2026-12", "name": "ttt_nuketown", "displayName": "Nuketown", "minutes": 9120},
 "topWeapon": {"class": "weapon_ttt_m16", "name": "M16", "hits": 18800}}
```

- Summen über `players`, `topWeapon` über `weapon_hits` (Summe je Klasse, Name per `JOIN`),
  `topMap` aus `map_minutes` für den laufenden Monat (Name per `JOIN` auf `maps`);
  `topMap`/`topWeapon` `null` ohne Daten.
- Gerechnet beim Lesen. Die Kopie im Cache API trägt `Cache-Control: max-age=600` (10 Minuten), die
  ausgelieferte Antwort `max-age=300` (Planprüfung P9).

### `GET /v1/online` (neu)

```json
{"players": [{"name": "Descent", "avatar": "https://…_full.jpg", "staff": true}], "count": 7}
```

- `count` ist die Zahl der gemeldeten Menschen, auch derer ohne Steam-Profil; `players` enthält nur
  die mit Profilnamen. Keine SteamID in der Antwort.
- `staff` ist wahr, wenn die ID in der Tabelle `staff` steht.
- Ist `meta('online_at')` älter als **15 Minuten** oder fehlt, lautet die Antwort
  `{"players": [], "count": 0}` (B8).
- Profile über `loadProfiles` (Steam höchstens einmal je Stunde je ID, ein Steam-Aufruf für alle).
  `upsertProfiles` schreibt künftig auch für IDs aus `online` in D1.
- Reihenfolge: Team zuerst, sonst nach Name ohne Groß/Klein.
- Antwort 15 s im Cache API, ausgeliefert mit `max-age=15` (B6, Planprüfung P11).

### `GET /v1/maps/<name>` (neu)

`name` nach URL-Dekodieren mit dem Muster aus `maps`, klein geschrieben, sonst `400`. Antwort
`{"name": "ttt_talsperre", "displayName": "Talsperre"}`, unbekannt `"displayName": null`.
`Cache-Control: max-age=300`.

### Unverändert

`/v1/profiles`, `/v1/staff` (die Seite fragt es nicht mehr ab; der Endpunkt bleibt für
Abwärtsverträglichkeit), Schlüsselprüfung, CORS, 404/405, Fehler `503` ohne Details.

### Schreiben

- `players` und `stats` derselben ID werden zu **einer** Anweisung auf `players` zusammengeführt:
  Minuten, Zähler und Strecke als Summanden. Ein `stats`-Eintrag ohne Minuten legt die Zeile mit
  0 Minuten an bzw. setzt `last_seen` auf heute. `activity` bekommt wie bisher nur Minuten > 0.
- `weaponHits`: je (ID, Klasse) ein Upsert in `weapon_hits` mit Summe.
- `mapMinutes`: je Map ein Upsert in `map_minutes` (Map, Monat).
- `weapons`, `online`, `maps`: Der Dienst liest vor dem `batch()` den Bestand (nur für gemeldete
  Felder, bei `weapons` nur die gemeldeten Klassen) und schreibt nur Unterschiede (Kern
  `diff.js`); bei `online` dazu immer `meta('online_at')`. Zwei gleichzeitige Meldungen können sich
  überholen; die nächste volle Liste heilt das.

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
-- Player minutes per map (lower case) and month (YYYY-MM, Europe/Berlin).
CREATE TABLE map_minutes (map TEXT NOT NULL, month TEXT NOT NULL, minutes INTEGER NOT NULL,
  PRIMARY KEY (map, month));
-- Humans on the server right now; replaced by every online report (diffed).
CREATE TABLE online (id TEXT PRIMARY KEY);
-- Display names from Enhanced Map Vote (name lower case); replaced by every maps report (diffed).
CREATE TABLE maps (name TEXT PRIMARY KEY, display_name TEXT NOT NULL);
-- Weapon names the server reports (PrintName); added or changed, never replaced as a whole.
CREATE TABLE weapons (class TEXT PRIMARY KEY, name TEXT NOT NULL);
-- Small key/value state, e.g. online_at (epoch ms of the last online report).
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
```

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
| Karten- und Waffennamen (neu) | unverändert 0; beim ersten Mal etwa 65 + 30 Zeilen × 2 | 0 (190) |
| Team (001, je Mapwechsel neu geschrieben) | 10 × 6 × 2 | 120 |
| Profile (001) | etwa 20 IDs × 5 Stunden × 2 | 200 |
| **Summe** | | **etwa 8 400 (8 % von 100 000)** |

Ein Server, der 24 h voll mit 16 Menschen läuft: Spielzeit 18 400, Waffentreffer 18 400, Minuten je
Map 580, Online 1 100, Team 580, Profile 770, zusammen etwa **39 800 (40 %)**. Reicht das nicht, ist
der Hebel, Treffer nur alle 15 Minuten zu melden (dann etwa 27 000).

Lesen: Server-Fakten lesen beim Rechnen alle Zeilen von `players` und `weapon_hits` (nach einem
Jahr geschätzt 300 und 3 000 Zeilen); mit 10 Minuten Cache höchstens 144 Rechnungen am Tag, also
höchstens etwa 500 000 Zeilen (10 % von 5 Mio.). Alles andere bleibt unter 1 %.

## Dienst (`worker/`)

- Kern, neu: `src/core/stats.js` (Prüfung von `stats`, `mapMinutes`, `weapons`, Zusammenführen mit
  `players`, Antwortteil `stats`), `src/core/facts.js` (Antwort `/v1/facts`, Monat aus dem
  Berliner Tag), `src/core/online.js` (Prüfung, veraltet ja/nein, Antwort mit Sortierung und
  `count`), `src/core/names.js` (Prüfung von Namen nach der Tabelle, `maps`, Kartenname im Pfad,
  Kleinschreibung), `src/core/diff.js` (Unterschied zweier Listen bzw. Zuordnungen).
- Kern, geändert: `ingest.js` (`MAX_BODY_BYTES` 128 KB, `parseIngest` ruft die neuen Prüfungen und
  liefert die neuen Felder je `null` = nicht gemeldet; Grenzen als exportierte Konstanten),
  `routes.js` (`facts`, `online`, `maps`), `activity.js` (`stats` in die Antwort).
- Adapter `db.js`: `getPlayer` mit den neuen Spalten, `getFavoriteWeapon(id)` (mit `JOIN`),
  `getTotals()`, `getTopWeapon()`, `getTopMap(month)`, `getOnline()`, `getOnlineAt()`, `getMaps()`,
  `getMap(name)`, `getWeaponNames(classes)`; `applyIngest` um alle neuen Schreibvorgänge erweitert
  (weiterhin **ein** `batch()`); `upsertProfiles` auch für IDs aus `online`. Adapter `cache.js`:
  Antwort-Cache mit eigener Lebensdauer für `/v1/facts` (600 s) und `/v1/online` (15 s).
- `app.js`: Routen, Cache-Köpfe je Route; `ingest` liest Bestände nur für gemeldete Felder.
- `scripts/smoke.mjs` fragt zusätzlich `/v1/facts`, `/v1/online` und `/v1/maps/ttt_talsperre` ab.
- Architekturtest unverändert gültig; neue Kerndateien fallen unter die Schwelle 95 %.

## Seite (`site/`)

- `index.html`: Meta-Zeile weg; Serverkachel mit Zeile `facts` („Modus **TTT2** | Plätze **16**“,
  Trennstrich als `<i>`, ausgeblendet bis `GameDetails`); Kartenname als `<span id="mapMain">` und
  `<small id="mapTech">`; Spielerkarte wie 001; neue Karte `onlineCard` (Überschrift, Zahl, Liste,
  Legende); neue Karte `factCard` (Überschrift, ein Fakt); `teamCard` weg; Regel-Karte wird
  `sayingCard` ohne Überschrift und Punkte. Reihenfolge nach Spec. Skript- und CSS-Verweise mit
  Versionsanhang (`config.js?v=002`), damit nach dem Deploy keine Mischung aus altem und neuem Stand
  aus dem Cache lädt (Planprüfung P18).
- **Spalte ohne Lücken** (`style.css`, Planprüfung P5):
  - `.side` hat eine feste Höhe am Fenster (`top: 4vh; height: 92vh`), ist eine Flex-Spalte mit
    `justify-content: flex-start` und `overflow: hidden` als letzte Sicherung.
  - `.side > .card { flex: 0 0 auto; }`: keine Kachel schrumpft. Abstand nur zwischen sichtbaren
    Kacheln (`.side > .card + .card { margin-top: 1.6vh; }`, ausgeblendete mit `display: none`).
    Kein `margin-top: auto`.
- **Feste Höhe der wechselnden Kacheln** (Planprüfung P4): Fakt- und Spruch-Kachel bekommen je eine
  feste Texthöhe, die die Seite einmal misst: alle Texte der aktuellen Sprache nacheinander in die
  Kachel, die größte Höhe gilt. Gemessen nach `load` und `document.fonts.ready` (falls vorhanden),
  neu bei `resize`, Sprachwechsel und wenn die Fakten-Liste neu gebaut wird. Dazu Höchstlängen, per
  Test geprüft: Spruch 100 Zeichen, fertiger Fakt 140 Zeichen (Zahlen mit 7 Stellen eingesetzt);
  Karten- und Waffennamen in Fakten auf 32 Zeichen gekürzt („…“).
- **Online-Liste kürzen:** Nach dem Festlegen der Kachelhöhen und bei `resize` misst die Seite, ob
  die Unterkante der letzten Kachel unter der Unterkante von `.side` liegt. Wenn ja, zeigt die Liste
  eine Reihe (fünf Stellen) weniger, die letzte Stelle als „+N weitere“, bis es passt. **Passt auch
  eine Reihe nicht, entfällt die Online-Karte ganz.** Höchstens `onlineMax: 20` Stellen (vier
  Reihen). Die Rechnung „wie viele Stellen bei wie vielen Reihen“ ist rein (`core.js`), nur das
  Messen im DOM.
- `config.js`:
  - `rules` wird `sayings`, eine Liste von `{de, en}`; die fünf alten mit gleichem Text in beiden
    Sprachen, die 14 neuen nach Spec. `sayingMs: 6000`, `factMs: 7000`, `fadeTextMs: 400`.
  - `playtimeFacts`: zehn Umrechnungen `{key, minutes}` bzw. `{key, kmPerHour}`, Faktoren nach
    Spec; `routes`: acht Strecken `{key, meters}`.
  - `weaponNames`: Klassenname → `{de, en}` für die Standardwaffen von TTT2 (Brechstange, Pistole,
    Deagle, Glock, M16, MAC10, Shotgun, Gewehr, H.U.G.E-249, Messer, Granaten, C4 und weitere);
    der Orchestrator gleicht die Klassen nach dem Deploy mit der Tabelle `weapons` ab.
  - `staffGroups` und `ruleMs` entfallen. `onlineMax: 20`.
- `lang.js`: Texte nach Spec (Abschnitt „Unnützes Wissen: Texte“), je mit Einzahlform `_one`, wo
  nötig; Monatsnamen; `fact_title` („Unnützes Wissen“/„Useless facts“), `facts_mode`,
  `facts_slots`, `online_title`, `online_count`, `online_more` („+{n} weitere“/„+{n} more“),
  `legend_team`, `quote_mark` (de `„`, en `“`). Weg: `meta_*`, `team_title`, `role_*`,
  `rule_heading`.
- `core.js`, neu und rein:
  - `mapTitle(technical, displayName)` → `{main, tech}` (B1, B2); `mapSizeClass` nach `main`.
  - `formatNumber(n, lang)` mit Tausendertrennung.
  - `buildFacts({activity, facts, lang, t, config})` → Liste fertiger Sätze, nur Werte ≥ 1 nach
    Rundung; ohne `activity` nur Server-Fakten; Einzahlform bei 1; Apollo ab 100 % als „{n} Mal
    zum Mond“ (B9, B10, B13).
  - `routePhrase(meters, routes, t)` → Text der Strecke nach Spec oder leer.
  - `weaponLabel(cls, serverName, lang, names)` → Anzeigename nach Spec.
  - `onlineView(data, slots)` → Kacheln (Name, Avatar, Team) gekürzt auf `slots` mit „+N“ und
    `count`; ungültige Einträge fallen weg; `null`, wenn `count` 0 ist (B6).
  - `onlineSlots(count, rows)` → gezeigte Stellen und Rest für „+N“.
  - `createShuffle(n, rnd)` → `next()` gibt Indizes in Runden: jede Runde eine Mischung nach
    Fisher-Yates, jeder Index einmal je Runde, der erste einer Runde nie der letzte der vorigen
    (B9, B14). Für Sprüche und Fakten.
  - `selectStaff` entfällt.
- `app.js`: `fetchMap()`, `fetchOnline()`, `fetchFacts()` nach `load`, kein Nachladen;
  `fetchStaff` und `renderTeam` weg; Fakten-Liste neu bauen, wenn Aktivität oder Server-Fakten
  ankommen (Mischung neu, Kachel erscheint erst dann); „7 / 16“ mit `maxplayers` aus
  `GameDetails`, solange das fehlt, nur die Zahl.
- `?demo=1`: Beispieldaten wie im Mockup, mit dem längsten Spruch und dem längsten Fakt im Umlauf.
  Neu `&state=full|crowded|partial|offline` für die Vorschaubilder: `full` alle Kacheln mit 16
  Online, `crowded` alle Kacheln mit 24 Online, `partial` ohne Spielerkarte und ohne Online-Liste
  (nur Server-Fakten), `offline` ohne Dienst. Mit `api=` gegen einen Fake-Dienst wie bisher.

## Server-Addon (`addon/`)

Weiter nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte. Die Datei
`sv_loadingscreen_report.lua` wird zu kleinen Teilen unter `addon/lua/loadingscreen_report/`, die
die Autorun-Datei lädt:

- **`logic.lua` – reines Modul ohne GMod-Aufrufe** (Planprüfung P7): gibt eine Tabelle mit
  Funktionen zurück (`include` liefert sie in GMod, `wasmoon` im Test). Kein Zugriff auf globale
  GMod-Funktionen; Konstanten wie `DMG_CLUB` kommen als Argumente. Inhalt:
  - `deathKind(dmgTypeFlags, weaponClass, flags)` → `"crowbar"`, `"blast"`, `"fall"`, `"drown"`
    oder `nil` nach der Reihenfolge der Spec und den Regeln unten.
  - `hitWeapon(dmgTypeFlags, inflictorClass, inflictorIsWeapon, activeClass, inflictorIsAttacker,
    flags)` → Klasse oder `nil`.
  - `acceptStep(prev, cur)` → Meter oder `nil` (Schrittfilter).
  - `capStats`, `topWeapons`, `capMapMinutes` (Deckel und Auswahl nach der Tabelle).
  - `validName(s, maxChars)`, `repairUtf8(s)`, `validClass`, `validMap`, `validSteamId` (Muster
    der Tabelle, ohne `utf8`-Bibliothek von GMod, per Byte-Prüfung).
  - `chunk(list, size)`, `buildExtras(state, sentNames)` → Liste von Meldungs-Tabellen, jede
    innerhalb der Grenzen.
  - `classifyResponse(code)` → `"ok"`, `"drop"` oder `"retry"` nach der Tabelle „Melden und
    Fehler“.
  - `bookNewMinutes`, `putBackMinutes` (Minuten je Map nur bei neuen Minuten) und
    `putBackExtras` (Zurücklegen mit Versuchszähler).
  - `normalizeMaps` (klein schreiben, Doppelte zusammenfassen).
  - Nur Lua-5.1-Teilmenge, die auch Lua 5.4 versteht.
- **Zähler** je **SteamID64** im Speicher (nicht je Spieler-Objekt; wer vor der nächsten Meldung
  geht, behält seine Zähler, Planprüfung P14), nur in `ROUND_ACTIVE`. Beteiligte
  **Spieler-Entitäten** müssen Menschen sein; Welt, Props und andere Entitäten als Angreifer sind
  erlaubt (Sturz, Ertrinken, Explosionsfass; Planprüfung P13).
  - `DoPlayerDeath(ply, attacker, dmginfo)` → `logic.deathKind`:
    - Brechstange nur bei `DMG_CLUB` **und** Waffenklasse `weapon_zm_improvised`.
    - Explosion bei `IsExplosionDamage`, Sturz bei `IsFallDamage`, Ertrinken bei `DMG_DROWN`,
      **unabhängig davon, wer als Angreifer oder Inflictor eingetragen ist** (Sturz nach Schubs
      zählt als Sturz, Planprüfung P2).
    - Erster Tod der Runde: das erste `DoPlayerDeath` nach `TTTBeginRound`; ist das Opfer ein
      Bot, zählt in dieser Runde niemand. Ein Mensch, den ein Bot tötet, kann Erster sein.
    - Teamkill: Angreifer ist ein anderer Mensch und `attacker:IsInTeam(ply)`.
  - `PostEntityTakeDamage(ent, dmginfo, took)` → `logic.hitWeapon`: nur wenn `took`, Ziel und
    Angreifer verschiedene Menschen. Fall-, Brand-, Quetsch- und Ertrinkungsschaden zählen **nie**
    als Treffer, gleich was als Inflictor eingetragen ist (Delta D7). Sonst: Waffe = Inflictor,
    wenn er eine Waffe ist; sonst die aktive Waffe des Angreifers, **nur** wenn der Inflictor der
    Angreifer selbst ist **und** der Schaden `DMG_BULLET`, `DMG_CLUB` oder `DMG_SLASH` enthält.
    Explosionen zählen nur, wenn der Inflictor selbst eine Waffe ist. Gleiches Paar und gleiche Klasse im selben
    Tick (`engine.TickCount()`) zählt einmal. Klassen, die nicht auf das Muster passen, zählen nie.
- **Strecke:** Timer alle 1 s über Menschen mit `ply:IsTerror()`, `MOVETYPE_WALK`, nicht im
  Fahrzeug. `logic.acceptStep` zählt die waagerechte Strecke seit der letzten Probe nur, wenn der
  Spieler bei beiden Proben am Boden war, der Schritt höchstens 600 Einheiten und der
  Höhenunterschied höchstens 64 Einheiten beträgt (Planprüfung P15); sonst nur neuer Bezugspunkt.
  Spawn und Tod setzen den Bezugspunkt zurück. Meter = Einheiten × 0,01905, Rest bleibt im
  Speicher.
- **Minuten je Map** (Delta D4): gebucht nur dort, wo Minuten **entstehen**: die ganzen Minuten in
  `Account` und die beiden Rundungen auf eine Minute (Verlassen, `ShutDown`). **Nie** in
  `AddBuffered` selbst, nie beim Zurücklegen einer gescheiterten Minutenmeldung und nie in
  `LoadPending` (dort sind es Minuten einer früheren Map, die schon in `pending_stats.json` für
  ihre Map stehen). Dafür trennt `logic.lua` `bookNewMinutes(state, id, n, map)` (Spieler und Map)
  von `putBackMinutes(state, id, n)` (nur Spieler). Deckel 10 000 je Map.
- **Melden:** im 5-Minuten-Takt erst die Minuten wie in 001, dann getrennt die Zusatzdaten in Teilen
  zu je 16 Spielern (`stats`), je Teil `weapons` für die Klassen dieses Teils, `mapMinutes` im
  ersten Teil. Antworten nach der
  Tabelle „Melden und Fehler“.
- **Über Mapwechsel:** In `ShutDown` schreibt das Addon offene **und gerade gesendete** Zähler,
  Treffer und Minuten je Map nach `data/loadingscreen/pending_stats.json` (wie 001 mit `inflight`;
  Planprüfung P8; Doppelzählung möglich, siehe Spec „Grenzen“). Listen mit IDs und Namen als
  String-Werte; gelesen mit `util.JSONToTable(…, false, true)`, Werte beim Einlesen durch dieselben
  Deckel; Datei erst nach dem Einlesen gelöscht. `pending.json` für Minuten bleibt unverändert.
- **Online:** Die Menge der Menschen ist `sessions` (ab `PlayerInitialSpawn`, bis
  `PlayerDisconnected`). Jede Änderung startet einen Entprell-Timer von 15 s, danach geht die ganze
  Liste als `{"online": [...]}`. Dazu im 5-Minuten-Takt als Lebenszeichen, solange die Liste nicht
  leer ist. Nach dem Mapstart meldet das Addon frühestens nach 120 s (die Spieler laden neu, B7);
  dieser erste Bericht geht immer, auch leer. In `ShutDown` wird nichts gesendet.
- **Kartennamen:** In `InitPostEntity` liest das Addon `data/enhancedmapvote/maps.json` selbst (mit
  `util.JSONToTable(…, false, true)`). Fehlt die Datei **oder ist sie nicht lesbar** (`nil`, kein
  Objekt), sendet es nichts, damit keine leere Liste alle Namen löscht (Planprüfung P21). Gemeldet
  werden Einträge mit gültigem, nicht leerem `displayName` und gültigem Kartennamen nach der Tabelle.
- **Waffennamen:** Für jede Klasse, die in `weaponHits` einer Meldung steht und in dieser Map noch
  nicht gemeldet wurde: `PrintName` der gespeicherten Waffe; sieht er wie ein Sprachschlüssel aus
  (nur `[a-z0-9_]` mit `_`), versucht das Addon die Übersetzung (siehe Befunde), sonst kein Name.
  Gleicher Name wie Klasse: kein Name.
- Bestehendes (Minuten, Team, `pending.json`) bleibt bis auf die Fehlerbehandlung unverändert.

## Rollout (Reihenfolge, wer)

1. Claude: Tests grün, `?demo=1` geprüft, Vorschaubilder.
2. Claude nach Leons OK: `wrangler d1 migrations apply DB --remote` (Migration 0002), dann
   Worker-Deploy. Erst danach das neue Addon, sonst gingen die neuen Daten verloren.
3. Claude: `wrangler tail` während der ersten Meldungen des neuen Addons, `cpuTime` der größten
   Meldung notieren (Grenze 10 ms, Planprüfung P6).
4. Claude: Addon-Stand liegt per Symlink schon auf dem lokalen Server; Serverneustart.
5. Leon (nach Rückfrage): Push, Pages veröffentlicht die Seite.
6. Leon: Abnahme beim Verbinden mit dem lokalen Server (B21).

## Prüfung

- `worker/`: `npm test` mit Fakes; Kern ≥ 95 %, gesamt ≥ 80 %; Architekturtest. Fälle siehe
  `tasks.md` W1. Lauf gegen `wrangler dev --local` mit Migration 0001 und 0002: Ingest mit allen
  Feldern, D1-Zeilen per `wrangler d1 execute --local` geprüft, die vier GET-Endpunkte, und je Art
  die größte Meldung nach der Tabelle mit gemessener Laufzeit.
- `site/`: `npm test` (Unit, Abdeckung `core.js` ≥ 95 %, stylelint gegen Chrome 86, ES5-Suche).
  **Vorschaubilder für B16** mit `?demo=1&lang=de`, je Bild per `getBoundingClientRect` gemessen
  und notiert: Abstände zwischen sichtbaren Kacheln (gleich auf ±1 px), Unterkante der letzten
  Kachel gegen Fensterhöhe, je Kachel `scrollHeight` gegen `clientHeight` (nichts abgeschnitten),
  gezeigte Online-Reihen und ob „+N weitere“ steht. Sollwerte:

  | Zustand | 1920×1080 | 1280×720 | 1280×1024 |
  | --- | --- | --- | --- |
  | `full` (16 online) | 4 Reihen, alle 16, kein „+N“ | wie 1920×1080 | 4 Reihen, alle 16 |
  | `crowded` (24 online) | 4 Reihen, 19 Avatare und „+5 weitere“ | wie 1920×1080 | 4 Reihen, 19 und „+5 weitere“ |
  | `partial` | keine Online-Karte, Fakten nur Server | gleich | — |
  | `offline` | Serverkachel und Spruch, sonst nichts | gleich | — |

  1920×1080 und 1280×720 sind beide 16:9; alle Maße skalieren mit, die Bilder müssen deckungsgleich
  sein. Erreicht Paket S vier Reihen in 16:9 nur mit Avataren unter 2,2vw oder Schrift unter
  0,6vw, meldet es die gemessene Reihenzahl, und der Orchestrator setzt den Sollwert neu. Dazu
  `full` einmal mit `lang=en`.
- `addon/`: glualint; **`node --test addon/test`** prüft `logic.lua` in `wasmoon` (Fälle siehe
  `tasks.md` A1). Danach Lauf auf dem lokalen Testserver nach B11 und B12. Teamkill und Treffer
  brauchen einen zweiten Menschen. **Testschalter `countBots` (freigegeben, Code-Review C1):**
  `config.json` bekommt `countBots` (Standard `false`, nur für Prüfläufe `true`), damit Leon allein
  mit den Bots des Testing-Tools prüfen kann. Bots zählen dann unter erfundenen IDs
  `765611900000` plus fünfstelligem Index, **unter** `76561197960265728` (der ersten echten
  SteamID64; kein Konto liegt darunter). Bei `false` verwirft das Addon solche IDs beim Zählen, beim
  Einlesen von `pending.json` und `pending_stats.json` und beim Senden; Bots buchen nie Minuten je
  Map. Der Dienst verwirft sie im Ingest ohne die Meldung abzuweisen (`isBotId`); eine Prüfung der
  Bot-Zähler in D1 ist damit nur gegen einen lokalen Dienst ohne diese Filterung möglich, sonst
  zeigt der Lauf die Zähler in den Meldungen (Logzeilen, `wrangler tail`). Nach jedem Lauf mit
  `countBots: true` und nach dem Abschalten: Gegenprobe mit `false` („Bots zählen nicht“),
  `countBots` aus `config.json` entfernen und **als Aufräumschritt** auf der D1 (`wrangler d1
  execute DB --remote`), falls ein Dienst ohne Filterung lief:
  `DELETE FROM players WHERE id < '76561197960265728'; DELETE FROM activity WHERE id <
  '76561197960265728'; DELETE FROM weapon_hits WHERE id < '76561197960265728'; DELETE FROM online
  WHERE id < '76561197960265728'; DELETE FROM profiles WHERE id < '76561197960265728'; DELETE FROM
  staff WHERE id < '76561197960265728';` (17-stellige IDs, der Textvergleich ist der numerische).
  Danach stimmen die Zeilen in D1. Online und Karten wie in B3, B6, B7.
- **Rauchtest je Merge:** `?demo=1` lädt ohne Konsolenfehler; `GET /v1/activity/<id>` enthält
  `stats`; `GET /v1/facts`, `/v1/online` und `/v1/maps/ttt_talsperre` antworten `200`.

## Paketschnitt

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees; Schnittstelle ist dieser Plan,
vor allem die Tabellen „Gemeinsame Grenzen“ und „Melden und Fehler“.

| Paket | Dateien | Modell |
| --- | --- | --- |
| W Dienst | `worker/**` | Opus `high` (`[heikel]`: Meldeformat und Schreibweg sind die Risikomerkmale) |
| S Seite | `site/**` | Sonnet |
| A Addon | `addon/**` (inklusive `addon/test/`, `addon/package.json`) | Sonnet `high` (Vorschlag; der Orchestrator entscheidet) |

Der Orchestrator führt `specs/`, `mockups/`, `CLAUDE.md`, `.github/` (falls `addon/test` in CI
soll) und den Rollout. Paket A braucht für den Lauf auf dem Server den deployten Dienst aus W; bis
dahin glualint und `addon/test`.

## Testzeit-Zuwachs

Geschätzt etwa 100 neue Tests im Dienst, 55 in der Seite und 40 im Addon, alle ohne I/O. `worker`
`npm test` von 2,2 s auf etwa 3,3 s, `site` von 0,4 s auf etwa 0,7 s (ohne stylelint), `addon`
neu etwa 1 s (Start von `wasmoon` etwa 0,3 s). Kein neuer schwerer Lauf; Vorschaubilder (zehn
Bilder) und der Lauf auf dem Testserver sind Handschritte wie in 001.
