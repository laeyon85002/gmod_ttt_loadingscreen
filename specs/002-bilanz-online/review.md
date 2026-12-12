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
