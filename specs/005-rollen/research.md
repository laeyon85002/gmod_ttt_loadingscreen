# Research 005: Kachel „Modus und Rollen“

Spec: [`spec.md`](spec.md). Plan: [`plan.md`](plan.md). Stand 2026-12-12.

**Quelle TTT2:** `https://github.com/TTT-2/TTT2`, Zweig `master`, Commit
`1951739220b0d6a2166af27837ec71e006356622` (2026-11-17), `GM.Version = "0.14.6b"`
(`gamemodes/terrortown/gamemode/shared/sh_init.lua:8`). Gelesen per `gh api`, nicht aus dem
Gedächtnis. Zeilen beziehen sich auf diesen Commit. Die Workshop-Fassung auf Leons Server kann
abweichen; Paket A prüft deshalb in A0 auf dem lokalen Server nach (siehe `tasks.md`).

Kurzformen der Pfade:

| Kürzel | Pfad |
| --- | --- |
| `roles.lua` | `lua/ttt2/libraries/roles.lua` |
| `base/init.lua` | `lua/terrortown/entities/roles/ttt_role_base/init.lua` (Server) |
| `base/shared.lua` | `lua/terrortown/entities/roles/ttt_role_base/shared.lua` |
| `sv_roleselection.lua` | `gamemodes/terrortown/gamemode/server/sv_roleselection.lua` |
| `sv_main.lua` | `gamemodes/terrortown/gamemode/server/sv_main.lua` |
| `sh_lang.lua`, `cl_lang.lua` | `gamemodes/terrortown/gamemode/shared/sh_lang.lua`, `.../client/cl_lang.lua` |
| `fileloader.lua` | `lua/ttt2/libraries/fileloader.lua` |
| `cvars.lua` | `lua/ttt2/extensions/cvars.lua` |
| `gameloop.lua` | `lua/ttt2/libraries/gameloop.lua` |

## 1. Wann ist eine Rolle aktiviert?

**Befund:** TTT2 entscheidet das in `ROLE:IsSelectable(avoidHook)` (`base/init.lua:29–53`, nur
Server). Die Reihenfolge der Prüfungen:

1. Innocent und Traitor sind immer wählbar (`base/init.lua:30–32`).
2. Ist `ttt_newroles_enabled` aus, ist jede Rolle außer dem Detective nicht wählbar
   (`base/init.lua:34–36`). Die ConVar legt `sv_main.lua:144` an, Standard `1`.
3. `notSelectable` macht eine Rolle nie wählbar (`base/init.lua:38–40`). Standard `false`
   (`base/shared.lua:105`); laut Kommentar dort für Rollen, „die während einer Runde vergeben
   werden“ (etwa Sidekick).
4. Die ConVar `ttt_<name>_enabled` muss an sein (`base/init.lua:42–44`).
5. Zuletzt darf der Hook `TTT2RoleNotSelectable` die Rolle sperren, außer bei `avoidHook`
   (`base/init.lua:48–50`).

**ConVars:** `roles.lua` legt `ttt_<name>_enabled` (Standard `1`) nur an, wenn die Rolle nicht
`notSelectable` ist (`roles.lua:90`) **und** nicht eingebaut oder der Detective ist
(`roles.lua:116`, angelegt in `roles.lua:135–139`). Folge:

- Innocent und Traitor haben **keine** `_enabled`-ConVar, `GetConVar` liefert `nil`.
- Der **Detective hat eine** (`ttt_detective_enabled`). Er gilt auch bei abgeschalteten neuen
  Rollen, lässt sich aber einzeln abschalten. „Grundrollen“ heißt also: Innocent und Traitor
  immer, Detective nur bei `ttt_detective_enabled = 1`.
- `ROLE_NONE` (`lua/terrortown/entities/roles/none/shared.lua:16`) ist `notSelectable`, hat keine
  ConVar und fällt weg.

**Liste aller Rollen:** `roles.GetList()` (`roles.lua:365–379`) liefert alle registrierten Rollen
ohne abstrakte (`ttt_role_base` ist `isAbstract`, `base/shared.lua:7`). Der Name ist immer klein
geschrieben (`roles.Register`, `roles.lua:238`).

**Unterrollen:** Eine Unterrolle hat `baserole` (Index der Grundrolle, gesetzt über
`roles.SetBaseRole`, `roles.lua:629–657`; `ROLE:IsBaseRole()` `base/shared.lua:220`,
`ROLE:GetBaseRole()` `base/shared.lua:241`). Die Rollenwahl prüft bei einer Unterrolle, deren
Grundrolle nicht Innocent oder Traitor ist, zuerst die Grundrolle; ist die nicht verfügbar, fällt
die Unterrolle weg (`sv_roleselection.lua:406–444`, Kern Zeile 408 und 442). Unterrollen von
Innocent oder Traitor hängen nur an sich selbst.

**Nicht Teil von „aktiviert“:** Spielerzahl (`ttt_<name>_min_players`, beim Detective Standard 8,
`roles/detective/shared.lua:30`), Anteil und Höchstzahl. Sie entscheiden je Runde, ob die Rolle
tatsächlich vergeben wird, nicht ob sie an ist.

**Rollen nur per Ereignis:** Rollen, die erst im Spiel entstehen (Sidekick und ähnliche), sind
`notSelectable` und haben keine `_enabled`-ConVar. Ein Server-Admin kann sie nicht an- oder
ausschalten; sie zählen nicht als aktiviert und fehlen in der Kachel. Rollen, die ein fremdes
Addon per Zufallsereignis vergibt (Randomat o. Ä.), sieht TTT2 nicht als eigene Eigenschaft der
Rolle; sie folgen derselben Regel.

**Entscheidung für den Plan:**

- Das Addon fragt je Rolle `role:IsSelectable(true)` (TTT2 bleibt die Quelle) und prüft
  zusätzlich die Grundrolle wie `sv_roleselection.lua:406–444`.
- `avoidHook = true`: Der Hook `TTT2RoleNotSelectable` ist eine Laufzeitsperre, die andere
  Addons je Runde setzen können. Sie soll die Kachel nicht flackern lassen. Gemeint ist
  „vom Admin aktiviert“.
- Die reine Logik in `logic.lua` wendet `ttt_newroles_enabled` zusätzlich selbst an (nur
  Innocent, Traitor, Detective bleiben). Das ist doppelt zu TTT2, sichert aber A1 und ältere
  TTT2-Fassungen ab.
- Gibt es `roles.GetList` nicht (kein TTT2), meldet das Addon nichts. Eine leere Liste würde den
  gespeicherten Stand löschen (Regel aus 002, Planprüfung P21).

## 2. Farbe und Anzeigename auf dem Server

**Farbe:** `roleData.color` ist ein `Color(r, g, b, a)` und wird in `ROLE:PreInitialize()`
gesetzt, etwa Innocent `Color(80, 173, 59, 255)` (`roles/innocent/shared.lua:8`), Traitor
`Color(209, 43, 39, 255)` (`roles/traitor/shared.lua:8`), Detective `Color(31, 77, 191, 255)`
(`roles/detective/shared.lua:8`). `roles.OnLoaded` ruft `PreInitialize` in **beiden** Realms
(`roles.lua:286–291`); die Farbe gibt es also auf dem Server. Nur die abgeleiteten Farben
`dkcolor`, `ltcolor`, `bgcolor` entstehen allein im Client (`roles.lua:213–222`). Das Addon nimmt
`color.r/g/b`, rundet und begrenzt auf 0–255; fehlt die Farbe, gilt Grau `91, 94, 99`
(`COLOR_WARMGRAY`, `sh_init.lua:541`).

**Anzeigename:** Der Server kann **nicht** übersetzen.

- `LANG.GetTranslationFromLanguage`, `LANG.TryTranslation` und `LANG.GetLanguageTableReference`
  sind nur im Client definiert (`cl_lang.lua:185`, `:120`, `:275`; Datei mit `@realm client`).
- Sprachdateien lädt der Server nur zum Herunterladen (`CLIENT_FILE`): die Kerndateien in
  `sh_lang.lua:33`, die Addon-Dateien in `sv_main.lua:230` (tief, `terrortown/lang/`). Für
  `CLIENT_FILE` macht `fileloader.lua:85–86` auf dem Server nur `AddCSLuaFile`, kein `include`.
- Damit übersetzt auch der Waffenname aus Spec 002 (`addon/lua/loadingscreen_report/names.lua`,
  `WeaponName`) nie über `LANG`; dort fällt er auf „kein Name“ zurück. Nicht Teil dieser Spec,
  nur vermerkt.

**Rückweg ohne Übersetzung:** Der Server hat die Sprachdateien als Text (er liefert sie aus) und
kann sie mit `file.Find`/`file.Read` im Pfad `"LUA"` lesen. Die Rollen-Addons schreiben den Namen
in festen Formen (geprüft an zwei Rollen-Addons von TTT-2):

| Form | Beispiel | Fundstelle |
| --- | --- | --- |
| `L[roles.<UPPER>.name] = "…"` | `L[roles.JESTER.name] = "Narr"` | `TTT-2/ttt2-role_jes`, `lua/terrortown/lang/de/jester.lua:4` |
| `L[<UPPER>.name] = "…"` | `L[SERIALKILLER.name] = "Serienmörder"` | `TTT-2/ttt2-role_sk`, `lua/terrortown/lang/de/serialkiller.lua:4` |
| `L.<name> = "…"` | `L.traitor = "Verräter"` | TTT2 `lua/terrortown/lang/de.lua:13–15`, `en.lua:13–15` |
| `L["<name>"] = "…"` | (gleichwertig zu `L.<name>`) | — |

`<UPPER>` ist der groß geschriebene Rollenname: `roles.lua` legt `_G[UPPER]` und `roles[UPPER]` an
(`SetupGlobals`, `roles.lua:65–76`; `roles.lua:258–270`). Ordner: `terrortown/lang/de/*.lua` und
`terrortown/lang/en/*.lua` für Addons, `terrortown/lang/de.lua` und `en.lua` für den Kern.

**Entscheidung für den Plan:** Das Addon liest diese Dateien **als Text** einmal je Mapstart und
zieht die Namen mit den vier Formen heraus (reine Funktion `logic.parseLangNames`, getestet).
Kein Ausführen fremder Sprachdateien auf dem Server (sie rufen Client-Funktionen auf und würden
globale Tabellen anfassen). Werte mit Rückstrich, Verkettung oder langen Strings (`[[…]]`) werden
übergangen; ein Kommentar (`-- …`) oder `;` nach dem Wert ist erlaubt (Planprüfung G4). Fehlt ein
Name, schickt das Addon ihn nicht; die Seite macht dann den internen Namen lesbar (Spec R3). Das
gilt auch für ältere Rollen-Addons ganz ohne Sprachdatei oder mit dem veralteten Ordner `lang/`
(`sv_main.lua:234–241`, dort als veraltet gemeldet); A0 zählt, welche installierten Rollen das
betrifft.

## 2a. Team einer Rolle

- `roleData.defaultTeam` ist ein String. Feste Teams: `TEAM_INNOCENT = "innocents"`,
  `TEAM_TRAITOR = "traitors"`, `TEAM_NONE = "nones"` (`sh_init.lua:81–83`).
- Eigene Teams legt `roles.InitCustomTeam(name, data)` an: Name = `string.lower(name) .. "s"`
  (`roles.lua:451–461`), etwa `TEAM_JESTER` = `"jesters"` (`TTT-2/ttt2-role_jes`,
  `roles/jester/shared.lua:7`, `:25`) oder `"serialkillers"` (`ttt2-role_sk`, `:7`, `:22`).
- Fehlt das Team, setzt TTT2 `TEAM_NONE` (`roles.lua:226`, in `SetupData`, beide Realms).
- Unterrollen erben das Team der Grundrolle in `roles.SetBaseRole` (`roles.lua:656`). Das Addon
  liest also nur `role.defaultTeam`; TTT2 hat Rückfall und Vererbung dann schon angewendet.
- Detective hat `TEAM_INNOCENT` (`roles/detective/shared.lua:14`), steht also in „Unschuldige“.
- Grenzfall: Ein eigenes Team einer Rolle mit 32 Zeichen im Namen hat 33 Zeichen und passt nicht
  auf `^[a-z0-9_]{1,32}$`. Dann geht die Rolle ohne Team mit und steht unter „Andere“, wo sie als
  eigenes Team ohnehin stünde.

## 3. Wann ändert sich die Liste, und wie merkt das Addon es?

- **Menü:** Das F1-Menü ändert Server-ConVars über `cvars.ChangeServerConVar`, auf dem Server per
  `RunConsoleCommand(conVarName, value)` (`cvars.lua:205`). Auch `ttt_newroles_enabled` hängt dort
  (`lua/terrortown/menus/gamemode/roles/roles.lua:15`).
- **Änderungs-Callbacks auf dem Server funktionieren für Lua-ConVars:** TTT2 selbst nutzt
  `cvars.AddChangeCallback` auf dem Server für eigene ConVars (`sv_main.lua:396`, ebenso
  `:480`, `:484`). GMod-Wiki (`cvars.AddChangeCallback`, gelesen 2026-12-12): Ausgenommen sind nur
  der Menü-Zustand und replizierte ConVars **im Client**. Signatur
  `cvars.AddChangeCallback(name, fn(name, old, new), identifier)`.
- **Rollenliste:** Rollen registrieren sich beim Laden des Gamemodes (`roles.OnLoaded`); neue
  Rollen-Addons kommen nur mit einem Neustart. Die Liste ist ab `InitPostEntity` fest.
- **Hook-Sperre** (`TTT2RoleNotSelectable`) wird mit `avoidHook = true` bewusst nicht beachtet.
- **Rundenbeginn:** `TTTPrepareRound` (`gameloop.lua:198`, `:781`) ist ein billiger zusätzlicher
  Prüfpunkt.

- **Ruhezustand (Planprüfung W7):** Ein Server ohne Menschen hiberniert (Engine-Verhalten,
  `sv_hibernate_think` Standard 0); dann laufen weder Think noch Timer. Ein Entprell-Timer, der
  beim Abgang des letzten Spielers noch läuft, feuert erst beim nächsten Join, ebenso der
  5-Minuten-Takt. Nicht im TTT2-Quelltext belegt, sondern Engine-Verhalten; ob `HTTP` im
  Ruhezustand rausgeht und seine Antwort ankommt, misst A0.

**Entscheidung für den Plan:** Callbacks auf `ttt_newroles_enabled` und jedes vorhandene
`ttt_<name>_enabled`, entprellt **2 s** (bündelt mehrere Klicks im Menü, ohne den Ruhezustand zu
riskieren); ist kein Mensch auf dem Server, sofort. Dazu `Check` beim Abgang des letzten Menschen,
bei `TTTPrepareRound` und im 5-Minuten-Takt. Gesendet wird nur, wenn der Fingerabdruck vom zuletzt
**angenommenen** abweicht, und einmal nach jedem Mapstart (Lua beginnt neu, der Dienst schreibt
bei gleichem Stand nichts). Immer nur eine Meldung im Flug; nach der Antwort wird neu verglichen.
Ein regelmäßiges Senden ohne Änderung ist nicht nötig.

## 4. Dienst

**Neuer Endpunkt `GET /v1/roles` statt Erweiterung von `/v1/online`.**

- `/v1/online` hat eine eigene Veraltung: Ohne Lebenszeichen seit 15 Minuten antwortet es leer
  (`worker/src/core/online.js:5`, `isOnlineFresh`). Das Lebenszeichen kommt nur, solange jemand
  online ist (`addon/lua/loadingscreen_report/online.lua`, Tick). Der erste Spieler nach einer
  leeren Stunde sähe dann keine Rollen. Die Rollen brauchen diese Veraltung nicht.
- Eigener Endpunkt hält alte Seiten unberührt und erlaubt eine eigene Cache-Zeit.

**Speicher: Zeile `roles` in der Tabelle `meta`, keine Migration `0003`.** `meta (key TEXT PRIMARY
KEY, value TEXT NOT NULL)` gibt es seit `worker/migrations/0002_facts_online_maps.sql`. Die Rollen
werden immer als Ganzes gelesen und geschrieben, nie einzeln abgefragt. Eine eigene Tabelle
bräuchte Diff, Löschungen und bis zu 129 Anweisungen je Meldung ohne Nutzen. Wert: kanonisches
JSON des geprüften Stands, höchstens etwa 27 KB (64 Rollen × etwa 420 Byte samt Team), weit unter der
Zeilengrenze. „Je Server“ heißt hier: ein Stand, denn der Dienst kennt genau einen Server (ein
Meldeschlüssel).

**Grenzen der Gratis-Stufe** (Cloudflare D1 Limits, gelesen 2026-12-12; Workers wie Plan 002):

| Grenze | Wert | Bedarf je Aufruf |
| --- | --- | --- |
| Abfragen je Aufruf (Free) | 50; ein `batch()` zählt als eine | Ingest mit Rollen: 1 Lesen + 1 `batch()`. GET: höchstens 1 |
| Gebundene Werte je Anweisung | 100 | 1 (der JSON-Text) |
| Zeile/String | 2 MB | etwa 25 KB |
| SQL-Länge | 100 KB | unter 200 Byte |
| CPU je Aufruf | 10 ms | Prüfen von 64 Einträgen und ein `JSON.stringify`: weit unter 1 ms (W4 misst) |
| Geschriebene Zeilen je Tag | 100 000 | nur bei Änderung: 1 Zeile, mit dem Index des Textschlüssels 2; bei 20 Mapstarts am Tag ohne Änderung 0 |

**Caching:** Antwort 15 s im Answer-Cache (Cache API plus Speicher, `worker/src/adapters/cache.js`),
ausgeliefert mit `max-age=15`, wie `/v1/online`. Rechnung für A6: Callback, 2 s Entprellung,
Meldung, höchstens 15 s Cache, also nach etwa 20 s auf der Seite. Lesen aus D1 höchstens 4 je
Minute und Rechenzentrum.

## 5. Seite

- **Spalte ohne Lücken:** gilt aus Spec 002 weiter (`site/style.css:37–39`): `.side` mit fester
  Höhe als Flex-Spalte, `.side > .card { flex: 0 0 auto }`, Abstand nur über `.card + .card`.
  Ausgeblendete Kacheln haben `display: none` (`.hide`), ihr Rand zählt nicht. Die neue Kachel
  folgt demselben Muster. `layout()` (`site/app.js`) setzt erst die festen Höhen, dann kürzt es die
  Online-Liste, bis die letzte Kachel passt. Die Rollenkachel muss **vor** dem Kürzen ihre Höhe
  haben, also wird sie in `layout()` vor `renderOnline()` gezeichnet, zuerst mit einer Zeile je
  Gruppe. Eine zweite Zeile probiert `layout()` erst danach und behält sie nur, wenn
  `columnFits()` weiter wahr ist (Planprüfung W6). Drei Gruppen mit zwei Zeilen wären bis zu sechs
  Pillenzeilen; in 1280×720 würde das sonst die Online-Liste verdrängen.
- **Variante B** (`mockups/rollen.html`, Leon 2026-12-12): Kopf mit Überschrift links und
  Modus-Pille rechts (wie `h3` mit zwei `span` der übrigen Kacheln), darunter je Gruppe eine
  Zeile mit dem Gruppennamen in fester Breite links und den Pillen rechts. Die Zeilenbreite für
  das Kürzen ist deshalb die Breite der Pillenspalte, nicht die der Kachel.
- **Kontrast nach WCAG 2.x:** Kanal `c = v / 255`; linear `c ≤ 0,04045 ? c / 12,92 :
  ((c + 0,055) / 1,055)^2,4`; Leuchtdichte `L = 0,2126 R + 0,7152 G + 0,0722 B`; Kontrast
  `(L_hell + 0,05) / (L_dunkel + 0,05)`. Mit reinem Schwarz und reinem Weiß als Schriftfarbe ist
  der schlechteste Hintergrund der mit `(L + 0,05)² = 1,05 × 0,05`, also `L ≈ 0,179`; dort liegen
  beide bei √21 ≈ **4,58:1**. Die bessere der beiden Farben erreicht also für **jede**
  Hintergrundfarbe mindestens 4,58:1. Eine dunkle Schrift wie `#111` (L ≈ 0,0052) erreicht das
  nicht mehr (schlechtester Fall etwa 4,3:1); deshalb genau `#000` und `#fff`, und die Pille ist
  deckend (kein Alpha), damit die Rechnung gilt.
- **Eine oder zwei Zeilen mit „+x“ je Gruppe:** Breiten hängen von Schrift und Text ab, also
  messen. Das Messen bleibt im DOM (jede Pille einmal zeichnen, Breite samt Rand lesen, Breite der
  Pillenspalte lesen), **beides per `getBoundingClientRect`**, damit Pillen und Zeile gleich
  gerundet sind (`offsetWidth` rundet auf ganze Pixel, `getBoundingClientRect` nicht; gemischt
  kann eine Pille rechnerisch passen und im Browser umbrechen). Eine Zeile gilt mit 0,5 px
  Toleranz als passend. Die Entscheidung, wie viele passen, ist rein (`fitPills` in `core.js`):
  Pillen der Reihe nach in Zeilen legen, die größte Zahl `k` finden, bei der `k` Pillen und eine
  „+x“-Pille in die erlaubten Zeilen passen. Die „+x“-Pille wird mit „+88“ gemessen (höchstens 64 Rollen, also höchstens zwei
  Ziffern). Spacing über `margin`, nicht über Flex-`gap` (Spec 002: CEF 86, teils Awesomium).
- **Tooltip:** `title` am „+x“ mit den übrigen Namen; `title` zeigt GMod-CEF (Spec 004 nutzt es am
  Musikknopf).
