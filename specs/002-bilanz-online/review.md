# Review 002

## Planprüfung

Opus, 2026-12-12, Stand 9c8fa6b. Geprüft: `spec.md`, `plan.md`, `tasks.md` gegen den Stand von 001
(`specs/001-ladebildschirm/plan.md`, `worker/migrations/0001_init.sql`, `worker/src/app.js`,
`addon/lua/autorun/server/sv_loadingscreen_report.lua`). TTT-Verhalten aus der Erinnerung an die
TTT/TTT2-Quellen; was nicht im Repo belegt ist, steht als Vermutung da.

Zählung: 1 kritisch, 6 wichtig, 15 gering.

### Kritisch

**P1 Giftmeldung blockiert die Spielzeit dauerhaft.**
Plan „Server-Addon“, „Melden“ und „Grenzen auf einen Blick“; Addon 001 Zeilen 87–92 und 120–122.
Das Addon wertet jede Antwort außer 2xx als Fehlschlag und legt die Werte zurück in den Speicher,
auch bei `400`. Bisher konnte eine Meldung nicht ungültig sein (Minuten je Spieler auf 60
gedeckelt). Mit 002 reisen `stats` und `mapMinutes` in derselben Meldung wie `players`, und der
Plan legt für das Addon nicht alle Grenzen des Dienstes fest:
- Minuten je Map haben im Speicher keinen Deckel. Fällt der Dienst einen Tag lang aus (etwa
  Schreiblimit erreicht, dann `503`), sammeln 16 Spieler 23 040 Minuten an; Grenze sind 10 000.
- Mehr als 16 Maps im Speicher (mehrere Mapwechsel bei Ausfall, `pending_stats.json`) ergeben
  17 Einträge.
- Waffenklassen und Kartennamen werden vor dem Senden nicht gegen die Muster
  `^[A-Za-z0-9_]{1,64}$` bzw. `^[A-Za-z0-9_.-]{1,64}$` geprüft (eine Fremdwaffe mit `-` oder `.`
  im Klassennamen reicht).
- `weaponHits` eines Spielers ohne Treffer wird als `{}` serialisiert; W1 testet `{}` nur für
  die oberen Listen.

Fehlerfall: Ein einziger solcher Wert macht die Meldung zu `400`, die Werte gehen zurück, die
nächste Meldung ist wieder `400`, und so fort. Ab da kommt für niemanden mehr Spielzeit an (B20
verfehlt, Datenverlust), bis jemand den Speicher und `pending_stats.json` löscht.
Vorschlag: Das Addon wendet vor dem Senden genau die Grenzen aus „Grenzen auf einen Blick“ an
(filtern, deckeln, bei mehr als 16 Maps teilen) und verwirft bei `400` `stats` und `mapMinutes`
mit Logzeile, statt sie zurückzulegen; die Minuten gehen dann einmal allein nach. Dazu ein
W1-Test, dass `weaponHits: {}` gültig ist.

### Wichtig

**P2 Geschubster Sturz zählt als Brechstangen-Tod und als Treffer.**
Plan „Server-Addon“, Zähler, `DoPlayerDeath` und `PostEntityTakeDamage`.
TTT setzt bei Fallschaden nach einem Stoß (`ply.was_pushed`, `GM:OnPlayerHitGround`) Angreifer
**und** Inflictor auf den Schubser (Vermutung aus der TTT-Quelle, in Paket A prüfen). Der Plan
greift dann auf die aktive Waffe des Angreifers zurück und prüft die Brechstange vor dem
Fallschaden. Fehlerfall: Leon stößt einen Spieler mit der Brechstange von der Staumauer; der Tod
zählt als Brechstange, nicht als Fallschaden, entgegen der Festlegung „Todesart“ der Spec. Derselbe
Rückgriff zählt jeden Sturzschaden nach einem Stoß als Treffer der Waffe, die der Schubser gerade
hält.
Vorschlag: Rückgriff auf die aktive Waffe nur bei `DMG_BULLET`, `DMG_CLUB` oder `DMG_SLASH`; die
Brechstange zählt nur mit `DMG_CLUB`; Fall-, Explosions-, Brand-, Quetsch- und Ertrinkungsschaden
nie über die aktive Waffe.

**P3 Ist `players` künftig optional? Der Plan sagt es nicht.**
Plan „`POST /v1/ingest`“ und „Online“, „Kartennamen“, „Waffennamen“.
Das Addon schickt `{"online": [...]}` sowie Karten- und Waffennamen je allein, ohne `players`.
Der Plan nennt nur die fünf neuen Felder optional. Addon 001 schickt beim Team ausdrücklich
`players = {}`, also verlangt `parseIngest` von 001 vermutlich `players` (Vermutung, `ingest.js`
nicht gelesen). Fehlerfall: Paket W behält die Pflicht bei, Paket A baut parallel nach dem Plan;
Online-Liste und Namen kommen nie an, bemerkt erst im Lauf auf dem Server.
Vorschlag: Im Plan festlegen, dass `players` fehlen darf (dann keine Minuten), und in W1 einen
Test „nur `online`, nur `maps`, nur `weapons` → `204`“ aufnehmen.

**P4 Wechselnde Texte verändern die Spaltenhöhe nach dem Kürzen.**
Plan „Seite“, „Online-Liste kürzen“; Spec B16.
Gemessen wird nur nach dem Rendern und bei `resize`. Fakten (alle 7 s) und Sprüche (alle 6 s)
haben verschieden lange Texte, also wechselnde Höhen. Fehlerfall: In 1280×720 passt die Spalte mit
einem einzeiligen Fakt; der nächste Fakt ist dreizeilig, die Spruch-Kachel ragt über den Rand
oder wird von `overflow: hidden` abgeschnitten. Dazu springt die Spruch-Kachel alle 7 s auf und ab.
Passt selbst eine Reihe nicht, sagt der Plan nicht, was geschieht („mindestens eine Reihe“).
Vorschlag: Fakt- und Spruch-Kachel bekommen eine feste Höhe für den längsten Text der Sprache
(einmal gemessen, nach `document.fonts.ready`); passt eine Reihe nicht, entfällt die Online-Liste.
B16 und S4 prüfen mit dem längsten Fakt und Spruch.

**P5 Flex-Spalte kann Kacheln stauchen, die Messung meldet dann „passt“.**
Plan „Spalte ohne Lücken“.
In einer Flex-Spalte schrumpfen Kinder standardmäßig (`flex-shrink: 1`); eine Kachel mit eigenem
`overflow: hidden` (bei abgerundeten Karten üblich) schrumpft unter ihren Inhalt. Fehlerfall: Die
Unterkante der letzten Kachel liegt im Fenster, B16 gilt als erfüllt, aber die Online-Liste ist
innerhalb ihrer Kachel abgeschnitten. Ohne feste Höhe von `.side` greift die Messung „unter der
Unterkante von `.side`“ gar nicht.
Vorschlag: `.side > .card { flex: 0 0 auto }`, `.side` mit fester Höhe am Fenster; S4 misst je
Kachel zusätzlich `scrollHeight` gegen `clientHeight`.

**P6 Grenzen der Gratis-Stufe für große Meldungen nicht belegt (Vermutung).**
Plan „Befunde vorab“, D1, und „Dienst“, `applyIngest`.
Eine volle Meldung hat bis zu 64 × (Spieler + Verlauf + 16 Waffen) ≈ 1 150 Anweisungen in einem
`batch()`. Ob die Gratis-Stufe die Anweisungen eines Batches einzeln auf die Grenze von 50
Abfragen je Aufruf anrechnet und ob Prüfung, Diff und Aufbau unter 10 ms CPU bleiben, belegt der
Plan nicht; `wrangler dev --local` setzt beides nicht durch. Fehlerfall: Die Meldung scheitert mit
`503`, das Addon legt zurück, die nächste ist genauso groß: Blockade wie P1, nur für große Runden.
Vorschlag: In W4 eine Meldung mit Höchstwerten gegen eine entfernte Test-D1 schicken und Laufzeit
sowie Ergebnis notieren; reicht es nicht, `weaponHits` je Meldung deckeln oder je Teil eigene
Batches.

**P7 Die heikle Addon-Logik hat keinen Test vor dem Lauf auf dem Server.**
Plan „Prüfung“, `addon/`; Tasks A7.
Todesart, erster Tod, Teamkill, Treffer-Entprellung, Schrittfilter, Deckel und Aufteilung in
Meldungen sind reine Logik, aber nur glualint und ein Handlauf mit zweitem Menschen prüfen sie.
P1 und P2 fielen erst dort oder nie auf. Fehlerfall: Ein falscher Deckel oder eine falsche
Reihenfolge der Todesarten geht unbemerkt in die D1-Daten, die ab Rollout bei null beginnen.
Vorschlag: Reine Funktionen in eine eigene Datei unter `addon/lua/loadingscreen_report/` legen
(Todesart aus Schadenstyp und Klassen, Schritt annehmen ja/nein, Meldung bauen mit Grenzen) und
mit einer Lua-Laufzeit in Node (etwa `fengari`) oder einem ProvingGround-Szenario testen; Paket A
wegen der Datenintegrität mit dem stärkeren Modell.

### Gering

**P8 Zähler einer Meldung im Flug gehen beim Mapwechsel verloren.**
Plan „Über Mapwechsel“. 001 nimmt Minuten im Flug (`inflight`) mit in `pending.json`; der Plan
nennt für `pending_stats.json` nur offene Zähler. Ein Mapwechsel kurz nach dem 5-Minuten-Takt
verliert die Zähler dieser Meldung. Vorschlag: wie 001 auch Werte im Flug sichern und die
mögliche Doppelzählung unter „Grenzen“ nennen.

**P9 Cache API nimmt die Lebensdauer aus dem Antwortkopf.**
Plan „`GET /v1/facts`“. `cache.put` mit `Cache-Control: max-age=300` hält die Kopie 5 statt 10
Minuten; der Fake-Test „zweiter Aufruf liest D1 nicht“ sieht das nicht. Vorschlag: gespeicherte
Kopie mit `max-age=600`, ausgelieferte Antwort mit `max-age=300`, und im Test die Köpfe beider
prüfen.

**P10 Kartennamen werden mit Groß und Klein verglichen.**
Plan „`GET /v1/maps/<name>`“. `%m`, `GameDetails` und die Schlüssel in `maps.json` können
verschieden geschrieben sein (Windows-Server, `changelevel TTT_…`). Fehlerfall: B1 zeigt nur den
technischen Namen. Vorschlag: Dienst speichert und sucht klein geschrieben.

**P11 `/v1/online` ohne Antwort-Cache.**
Jeder Aufruf liest Online-Liste, Team, Profile und `meta` (bis etwa 150 Zeilen) und kann Steam
fragen. Vorschlag: wie `/v1/facts` 15 s in die Cache API.

**P12 Waffenname über `getWeapons()` liest bis zu 512 Zeilen je Aufruf.**
Plan „Dienst“, Adapter. Für `/v1/activity` und `/v1/facts` reicht ein `JOIN` bzw. ein Lesen per
Klasse.

**P13 „Alle Beteiligten Menschen“ ist bei der Welt als Angreifer offen.**
Spec „Bots“, Plan „Zähler“. Bei Sturz und Ertrinken ist der Angreifer die Welt; wörtlich gelesen
zählt dann nichts. Ebenso offen: erster Tod eines Menschen durch einen Bot. Vorschlag: „Beteiligte
Spieler-Entitäten müssen Menschen sein; Welt und Gegenstände sind erlaubt.“

**P14 Zähler je SteamID64 halten, nicht je Spieler-Objekt.**
Plan „Zähler je Mensch im Speicher“. Wer vor der nächsten Meldung geht, darf seine Zähler nicht
verlieren. Vorschlag: im Plan ausdrücklich nennen.

**P15 Schrittfilter lässt Stürze und kurze Teleporte durch.**
Plan „Strecke“. Beide Proben am Boden, aber 300 Einheiten tiefer (Sprung von der Krone) oder ein
Teleport unter 600 Einheiten zählen mit; ein Sprung beim Laufen streicht bis zu 2 s. Vorschlag:
zusätzlich Höhenunterschied der Proben begrenzen (etwa 64 Einheiten); Zuschauer über
`ply:IsTerror()` ausschließen.

**P16 Minuten je Map weichen von den Spielerminuten ab.**
Plan „Minuten je Map“. Die Rundung auf eine Minute (`AddBuffered(id, 1)` beim Verlassen und in
`ShutDown`) läuft nicht über `Account`, und der Deckel `MAX_BUFFER` gilt nur für Spieler.
Vorschlag: Map-Minuten an derselben Stelle wie `AddBuffered` buchen.

**P17 B16 unterscheidet Kürzen und Höchstzahl nicht.**
Plan „Prüfung“. Mit `onlineMax: 15` und 16 Online steht „+N weitere“ auch in 1920×1080; 5:4
(1280×1024, in 001 Pflicht) fehlt. Vorschlag: im Zustand `full` die Reihenzahl je Auflösung als
Sollwert nennen und 1280×1024 dazunehmen.

**P18 Gemischte Fassungen aus dem Browser-Cache nach dem Pages-Deploy.**
`rules` wird `sayings`; ein Client mit neuem `index.html` und altem `config.js` aus dem Cache
(Pages: 10 min) bricht. Vorschlag: Versionsanhang an den Skript-Verweisen.

**P19 Prüfung der Namen und IDs unvollständig.**
Plan „Ingest“. Nicht genannt: `stats[].id` mit SteamID-Muster, einzelne Surrogate aus `\ud800`
(gültiges UTF-8, aber kein Text), Bidi-Steuerzeichen (`U+202A`–`U+202E`, `U+2066`–`U+2069`) und
C1 (`U+0080`–`U+009F`). Vorschlag: in Plan und W1 aufnehmen.

**P20 Waffenliste kann 128 KB überschreiten.**
512 × (64 + 48 × 4 + Hülle) ≈ 150 KB im Höchstfall. Vorschlag: Addon prüft die Größe und kürzt
die Liste.

**P21 Unlesbare `maps.json` darf keine leere Liste senden.**
Plan „Kartennamen“ regelt nur die fehlende Datei. Liefert `util.JSONToTable` `nil` (Datei wird
gerade geschrieben), löschte eine gesendete leere Liste alle Namen. Vorschlag: dann nichts senden.

**P22 Apollo-Text über 100 %.**
Spec „Umgerechnete Spielzeit“. Ab 76 h steht „Du hast 3 315 % davon geschafft“. Vorschlag: ab
100 % „{n} Mal zum Mond“.

## Delta-Prüfung

Opus, 2026-12-12, Delta `2ac9053..fab0431` (`spec.md`, `plan.md`, `tasks.md`), dazu
`worker/src/core/ingest.js`, `worker/src/app.js` und das Addon von 001 gelesen. Gesucht nur neue
kritische Fehler (Datenverlust, Blockade, Gratis-Stufe).

**P1 gelöst.** Minuten gehen getrennt von Zusatzdaten, Online und Karten; jede Art ist für sich
„alles oder nichts“. Antworttabelle durchgespielt:
- `400`/`413`: Minuten und Zusatzdaten verworfen, Online und Karten ebenso. Kein Kreislauf mehr.
- `401`/`403`: Minuten zurück, gedeckelt (≤ 60 je Spieler wie 001); Zusatzdaten zurück, gedeckelt.
- `429`, 5xx, Netzfehler: Minuten zurück wie 001; Zusatzdaten höchstens 3 Versuche (siehe D3).
- Neustart: `pending.json` unverändert; `pending_stats.json` mit Werten im Flug, beim Einlesen
  gedeckelt. Ein Fehler in den Zusatzdaten erreicht die Minutenmeldung nicht mehr.
Die Minutenmeldung selbst kann nur mit Werten aus 001 ankommen (Minuten ≤ 60, Team aus zwei
festen Gruppen), also nicht ungültig werden. Keine Restblockade der Spielzeit gefunden.

**P2 gelöst** (Todesart und Rückgriff auf die aktive Waffe hängen an der Schadensart, A0 misst
vorher, A1 testet den Schubs-Sturz). **P3 gelöst** (`players` ist schon in 001 optional, im
Plan festgelegt, W1-Fälle). **P4 gelöst** (feste Höhen, Höchstlängen per Test, Wegfall der
Online-Karte). **P5 gelöst** (`flex: 0 0 auto`, feste Höhe von `.side`, `scrollHeight` je
Kachel). **P6 in der Wirkung gelöst:** Die Messung in W4 läuft weiter nur lokal, der echte Wert
kommt erst mit `wrangler tail` nach dem Deploy; eine zu große Meldung blockiert aber nichts mehr
(Karten und Zusatzdaten höchstens 3 Versuche). Dass ein `batch()` als eine Abfrage zählt, stützt
der Betrieb von 001 (Minutenmeldung mit bis zu etwa 130 Anweisungen). **P7 gelöst** (`logic.lua`
mit `wasmoon`, A1 vor A2).

Zählung Delta: 0 kritisch, 4 wichtig, 3 gering.

### Wichtig

**D1 `weapons` bis 32, das Addon schickt bis zu 128 Klassen.**
Plan, Tabelle „Gemeinsame Grenzen“, Zeile `weapons`. Der Dienst nimmt 0–32 Einträge, die Spalte
„Addon“ sagt nur „Klassen aus `weaponHits` dieser Meldung“; das sind bis zu 16 × 8 = 128.
Fehlerfall: Nach einem Ausfall oder dem ersten Teil nach einem Mapwechsel mit
`pending_stats.json` stehen 33 verschiedene getroffene Klassen im ersten Teil; `400`, und die
Zähler von 16 Spielern samt Minuten je Map sind verworfen. Das widerspricht „eine `400` nur bei
einem Fehler im Addon“. Vorschlag: Addon schickt höchstens 32 Namen je Meldung (Rest in der
nächsten, erst nach `2xx` als gemeldet markiert), A1-Fall mit 33 Klassen.

**D2 Antworttabelle lässt andere Codes offen.**
Plan „Melden und Fehler“, Tasks A1 `classifyResponse`. Nicht geregelt: `404`, `405`, `3xx` und
sonstige 4xx. Fehlerfall: Die URL in `config.json` zeigt auf Pages statt auf den Worker (`404`
bzw. `405`); ein Umsetzer, der „4xx außer 401/403/429 = verwerfen“ baut, verwirft dann jede
Minutenmeldung, solange die Konfiguration falsch ist. 001 legte in diesem Fall zurück.
Vorschlag: „alles außer 2xx, `400` und `413` wie `401`“ in die Tabelle, A1 testet `404` → `retry`.

**D3 „Höchstens 3 Versuche“ für Zusatzdaten ist nicht umsetzbar beschrieben und nicht getestet.**
Plan „Melden und Fehler“, Zeile `429`/5xx. Die Werte gehen zurück in den Speicher, der nächste
Takt baut die Teile neu aus dem Speicher; ein Zähler „je Teil“ hat danach keinen Bezug mehr.
`classifyResponse` liefert nur `retry`, A1 prüft das Verwerfen nach dem dritten Versuch nicht.
Fehlerfall: Ein Wert, an dem `applyIngest` immer mit `503` scheitert (P6, oder ein Fehler im
Schreibweg), hält die Zusatzdaten dieser 16 Spieler dauerhaft fest; neue Werte laufen in die
Deckel und gehen verloren. Vorschlag: Versuchszähler je SteamID64 (bzw. für `mapMinutes`/`weapons`
je Meldung) im Speicher, nach dem dritten `retry` verwerfen; A1-Fall dafür.

**D4 Minuten je Map „an derselben Stelle wie `AddBuffered`“ zählt doppelt.**
Plan „Minuten je Map“, Tasks A5. `AddBuffered` läuft in 001 auch beim Zurücklegen nach einer
gescheiterten Meldung (`sv_loadingscreen_report.lua` Zeile 121) und in `LoadPending`. Fehlerfall: Wird die Map-Minute
dort (oder in `AddBuffered` selbst) gebucht, zählt jeder Fehlversuch die Minuten erneut, bei einem
Tag `503` bis zum Deckel 10 000; nach einem Mapwechsel bucht `LoadPending` die Minuten der alten
Map auf die neue (Zeile 231). Vorschlag: nur in `Account` und bei den beiden Rundungen (Verlassen, `ShutDown`)
buchen, nie beim Zurücklegen oder Einlesen; A1-Fall bzw. Hinweis in A5.

### Gering

**D5 Lua 5.4 lässt Funktionen durch, die GMod nicht kennt.** Plan „Lua-Tests ohne GMod“. Der Test
scheitert an GLua-Syntax, aber nicht an `table.unpack`, `utf8`, `math.type`, `math.tointeger` oder
`string.pack`, die es in LuaJIT nicht gibt. Vorschlag: im Test diese Globals vor dem Laden auf
`nil` setzen.

**D6 Doppelte Kartennamen nach Kleinschreibung.** Plan „Gemeinsame Grenzen“, `maps` und
`mapMinutes`. Ob der Dienst Doppelte vor oder nach dem Kleinschreiben prüft, steht nicht da;
`TTT_X` und `ttt_x` in `maps.json` ergäben bei jedem Mapstart `400` für die Kartenliste, und
summierte `mapMinutes` zweier Schreibweisen können 10 000 überschreiten. Vorschlag: Addon schreibt
klein und fasst zusammen, Dienst prüft nach dem Kleinschreiben.

**D7 `hitWeapon` prüft die Schadensart nur beim Rückgriff (Vermutung).** Plan „Zähler“. Ist bei
Sturz nach Stoß der Inflictor die Waffe des Schubsers statt des Schubsers selbst (A0 misst das),
zählt der Sturz als Treffer der Brechstange, entgegen der Spec. Vorschlag: A1-Fall „`DMG_FALL`
mit Waffe als Inflictor → `nil`“ und dieselbe Schadensart-Regel auch für den Inflictor-Zweig.

## Code-Review

Opus, 2026-12-12, Stand `c26ae87` gegen `87300bb` (`git diff 87300bb..c26ae87 -- . ':!specs'`),
dazu `spec.md`, `plan.md`, `tasks.md`. Tests nicht neu gelaufen (Meldung: worker 195, site 99,
addon 66 grün). Zusätzlich die SQL von `db.js` mit Migration 0001 und 0002 gegen ein echtes SQLite
(`node:sqlite`) laufen lassen: Upserts, Zusammenführen von `players` und `stats`, `{}` als leere
Liste, Online- und Kartendiff, `upsertProfiles` mit `online`, Lieblings- und Top-Waffe, Top-Map
mit Anzeigenamen liefern die erwarteten Zeilen.

Geprüft ohne Befund: Meldevertrag Addon ↔ Dienst (Muster, Grenzen, Feldnamen, `{}` für leere
Listen, Namensprüfung samt Trimmen und Codepoint-Zählung in Lua und JS gleich streng, Lua strenger
bei Tab und Zeilenumbruch); `classifyResponse` und Zurücklegen je Art; Versuchszähler über
Mapwechsel; Minuten je Map nur in `Account` und den Rundungen; Reihenfolge der `ShutDown`-Teile
(Minuten vor Zusatzdaten); gebundene Werte höchstens 64 (`getProfiles`), Waffennamen über
`json_each`; `/v1/online` ohne SteamID, Cache-Köpfe 15 s, `/v1/facts` 300/600 s; Seite in ES5,
nur `textContent`, Avatare nur `https://`, Kürzungsschleife endet; Hooks fehlerfrei (kein Aufruf
auf `nil` in `DoPlayerDeath` und `PostEntityTakeDamage`); Addon 001 gegen neuen Dienst und neues
Addon gegen alten Dienst verlieren keine Spielzeit.

Zählung: 0 kritisch, 1 wichtig, 7 gering.

### Wichtig

**C1 Bot-IDs aus dem Testschalter landen in Produktivdaten, auch nach dem Abschalten.**
`addon/lua/loadingscreen_report/logic.lua:119-131` (`playerId`), `minutes.lua:97-112` (`LoadPending`),
`logic.lua:886` (`importExtras`).
Fehlerfall: Leon prüft mit `countBots: true`; beim Mapwechsel schreibt `ShutDown` die Minuten der
Bots nach `pending.json` und ihre Zähler nach `pending_stats.json`. Er stellt `countBots` auf
`false` und wechselt die Map. `LoadPending` und `importExtras` prüfen nur das Muster, die IDs
`7656119990000000x` bestehen es, und die Bot-Minuten und -Zähler gehen an den Dienst. Dazu bleiben
alle Zeilen des Prüflaufs selbst (`players`, `activity`, `weapon_hits`, `map_minutes`) für immer in
D1 und fließen in die Server-Fakten („… starben schon N Leute“, Top-Map, Top-Waffe), obwohl die
Spec sagt „Bots zählen nie mit“; der Plan nennt keinen Aufräumschritt. Vermutung ohne Beleg: Der
Bereich `765611999…` liegt bei Steam-Konten, die 2025/2026 vergeben werden. Gehört eine erfundene
ID einem echten Konto, zeigt `/v1/online` dessen Steam-Namen und Avatar, und seine
`/v1/activity` trägt Bot-Zähler.
Vorschlag: Erfundene IDs aus einem Bereich, den es bei Steam nicht geben kann (unter
`76561197960265728`, etwa `765611900000` plus fünfstelliger Index), beim Einlesen von
`pending.json`/`pending_stats.json` und beim Senden verwerfen, solange `countBots` aus ist (Test
dafür), und im Prüfablauf eine `DELETE`-Anweisung für diesen Bereich nach dem Lauf festhalten.

### Gering

**C2 `string.format("%010d", 9900000000 + index)` kann in GMod überlaufen (Vermutung).**
`logic.lua:127`. LuaJIT 2.0 (32-Bit-GMod) formatiert `%d` über `long`, das unter Windows und in
32-Bit-Prozessen 32 Bit hat; 9 900 000 001 passt nicht hinein. Fehlerfall: Die ID wird ungültig
(etwa `7656119-2147483648`) und für alle Bots gleich; im Prüflauf zählen Bots nirgends, und
`Human()` hält sie trotzdem für Menschen. `wasmoon` (Lua 5.4, 64-Bit-Ganzzahlen) findet das nicht.
Vorschlag: ID per Verkettung bauen (`prefix .. string.format("%05d", index)`), siehe C1.

**C3 Treppen und steile Rampen zählen nicht zur Strecke.** `logic.lua:100` (`stepHeight` 64 je
Sekunde). Auf Treppen steigt man bei Laufgeschwindigkeit etwa 100 bis 200 Einheiten je Sekunde.
Fehlerfall: Wer auf ttt_talsperre die Treppen der Staumauer hochläuft, bekommt dafür 0 m, obwohl
die Spec nur Springen, Fallen und Fliegen ausnimmt. B12 misst nur ebene Strecken und fängt das nicht.
Vorschlag: Höhenunterschied relativ zur waagerechten Strecke begrenzen (etwa bis 1:1), Fall bleibt
über den Bodenkontakt beider Proben ausgeschlossen.

**C4 „+N weitere“ übergeht Online-Spieler ohne Steam-Profil.** `site/core.js:420` (`onlineView`,
`onlineSlots(tiles.length, rows)`). Fehlerfall: `count` 24, davon 20 mit Profil: Kopfzeile
„24 / 16“, 20 Kacheln, kein „+4“. Vorschlag: `more` aus `count` minus gezeigte Kacheln rechnen.

**C5 Wechsel der Fakten-Liste kann denselben Fakt direkt wiederholen.** `site/app.js:72`
`makeRotator.set`. Kommen Aktivität und Server-Fakten nacheinander an, beginnt jede neue Liste mit
einer frischen Mischung ohne Bezug zum gerade gezeigten Text und springt ohne Überblendung um.
Fehlerfall: Der gezeigte Server-Fakt ist auch der erste der neuen Liste (B9 „nie zweimal derselbe
direkt hintereinander“). Vorschlag: Beim `set` den gezeigten Text als `last` übernehmen.

**C6 `/v1/online` mit vielen Spielern braucht etwa 3 × N + 7 Unteranfragen (Vermutung).**
`worker/src/app.js:80-104` (`loadProfiles`), `adapters/cache.js`. Sind die Profile in D1 älter als eine
Stunde, fragt der Dienst je ID zweimal den Cache ab und schreibt einmal; bei 16 Online sind das
über 50. Ob Cache-API-Aufrufe in der Gratis-Stufe unter die Grenze von 50 Unteranfragen fallen, ist
nicht belegt. Fehlerfall, falls ja: Der Steam-Abruf scheitert, die Online-Karte zeigt keine Namen
und entfällt. Vorschlag: Bei `wrangler tail` im Rollout mit 16 Online prüfen; sonst für IDs mit
D1-Zeile den Cache überspringen.

**C7 `addon.json` schließt die neuen Testdateien nicht aus.** `addon/addon.json:5` (`ignore`).
`package.json`, `package-lock.json`, `test/` und nach `npm ci` `node_modules/` liegen im
Addon-Ordner und per Symlink auf dem Server; gmad würde beim Packen an den Dateien scheitern.
Vorschlag: `package*.json`, `test/*`, `node_modules/*` in `ignore` aufnehmen.

**C8 Spec „puffert wie bei der Spielzeit“ gegen Plan D3.** `logic.lua:713-745`. Nach drei
Fehlversuchen (etwa 10 min Netzausfall, `5xx` oder falscher Schlüssel) verwirft das Addon Zähler,
Strecke und Map-Minuten samt allem, was inzwischen dazukam. Das ist der Plan, aber nicht der Satz
in „Grenzen“ der Spec. Kein Fehlverhalten gegenüber dem Plan. Vorschlag: Spec-Satz an D3 angleichen.

Kein Befund, aber vermerkt: `getTopMap` liest `map_minutes` ganz (Index `(map, month)`, `WHERE
month = ?`); bei etwa 70 Zeilen je Monat ohne Belang.

Gesamturteil: mergebar nach Behebung von C1.

## Gegenprobe Orchestrator Code-Review (2026-12-12)

C1 per Ruecknahme (Kern und Addon auf 9c52cf9, Tests HEAD): worker 1 rot, addon 7 rot; HEAD worker 201/201, addon 73/73, site 101/101 gruen.
