# Plan 005: Kachel „Modus und Rollen“

Spec: [`spec.md`](spec.md) (Stand `217b428`: Team je Rolle, Variante B). Belege zu TTT2,
Gratis-Stufe und Kontrast: [`research.md`](research.md). Planprüfung eingearbeitet, Liste in
[`review.md`](review.md). Stufe L (Risikomerkmal: neues Feld im Meldeformat, neue Schreibstelle,
neuer Lesepfad): Planprüfung und Code-Review durch frische Agenten. Baut auf Plan 001 und
[`../002-bilanz-online/plan.md`](../002-bilanz-online/plan.md) auf; was dort steht und hier nicht
geändert wird, gilt weiter (ES5 in `site/`, Worker hexagonal, Abrufe nach `load` mit Zeitlimit,
Dienstdaten nur per `textContent`, Addon nur Server-Realm, alle Regeln in `logic.lua`). Die Seite
setzt auf `main` nach dem Merge von `kachel-b` auf (ab `fd2c59c`, Versionsanhang dort `?v=013`;
Spec 004 ist ebenfalls gemergt).

## Befunde vorab

Einzelheiten mit Datei:Zeile in `research.md`.

- **Aktiviert** entscheidet TTT2 in `ROLE:IsSelectable` (`base/init.lua:29–53`): Innocent und
  Traitor immer; sonst `ttt_newroles_enabled` (außer Detective), `notSelectable`,
  `ttt_<name>_enabled`, dann der Hook. Der Detective hat eine eigene `_enabled`-ConVar.
  Unterrollen einer Grundrolle außer Innocent/Traitor brauchen die Grundrolle
  (`sv_roleselection.lua:406–444`).
- **Farbe** `roleData.color` gibt es auf dem Server (`roles.lua:286–291`).
- **Team** ist `roleData.defaultTeam`, ein String: `TEAM_INNOCENT = "innocents"`,
  `TEAM_TRAITOR = "traitors"`, `TEAM_NONE = "nones"` (`sh_init.lua:81–83`). Fehlt es, setzt TTT2
  `TEAM_NONE` (`roles.lua:226`); Unterrollen erben das Team der Grundrolle
  (`roles.SetBaseRole`, `roles.lua:656`). Eigene Teams heißen `<rollenname>s`
  (`roles.InitCustomTeam`, `roles.lua:451–461`), etwa `jesters`.
- **Anzeigenamen** kann der Server nicht übersetzen: `LANG.GetTranslationFromLanguage` u. a. gibt
  es nur im Client (`cl_lang.lua`), Sprachdateien lädt der Server nur zum Ausliefern
  (`fileloader.lua:85–86`). Das Addon liest die Sprachdateien deshalb als Text.
- **Modus:** `GM.Name = "TTT2"` (`sh_init.lua:4`), `TTT2 = true` (`sh_init.lua:11`).
- **Änderungen** laufen über `RunConsoleCommand` (`cvars.lua:205`); `cvars.AddChangeCallback`
  greift auf dem Server für Lua-ConVars (TTT2 selbst: `sv_main.lua:396`).
- **Ruhezustand:** Ein leerer Server hiberniert und führt dann keine Timer aus (Vermutung nach
  GMod-Verhalten, `sv_hibernate_think`; A0 misst, ob `HTTP` dann rausgeht).
- **Dienst:** `parseIngest` übergeht unbekannte Felder; ein neues Addon gegen den alten Dienst
  verliert nur die Rollen. `meta` gibt es seit Migration 0002.

## Kernentscheidungen

1. **Eigene Meldungsart** an `POST /v1/ingest`: `{"roles": {...}}` allein, nicht in der
   Minuten- oder Zusatzmeldung. „Mit der bestehenden Meldung“ (Spec R1) heißt: derselbe Weg,
   dasselbe Token. Grund: Regel aus 002 (Planprüfung P1): Eine abgewiesene Rollenliste darf nie
   Spielzeit mitreißen.
2. **Neuer Endpunkt `GET /v1/roles`**, nicht `/v1/online` (dessen 15-Minuten-Veraltung würde die
   Rollen für den ersten Spieler verstecken).
3. **Speicher in `meta`, Schlüssel `roles`**, kanonisches JSON, geschrieben nur bei Änderung. Keine
   Migration 0003.
4. **Modus kommt vom Dienst** (`mode` aus `GAMEMODE.Name`). Die alte Modus-Pille hat `kachel-b`
   schon entfernt; 005 streicht nur noch `CONFIG.gamemodeNames`. Ohne Rollendaten fällt die ganze
   Kachel samt Modus weg (Spec R3).
5. **Anzeigenamen aus den Sprachdateien als Text** (keine Ausführung), Formen nach
   `research.md`, Abschnitt 2. Rollen-Addons ohne Sprachdatei bekommen auf der Seite den lesbar
   gemachten internen Namen.
6. **Darstellung Variante B** (`mockups/rollen.html`): Kopf mit Überschrift und Modus-Pille,
   darunter je Gruppe eine Zeile „Unschuldige“, „Verräter“, „Andere“ mit dem Gruppennamen links und
   den Pillen rechts. Leere Gruppen fallen weg.
7. **Kachel direkt unter der Serverkachel.** Reihenfolge der Spalte: `brand`, `rolesCard`,
   `meCard`, `onlineCard`, `factCard`, `sayingCard`. Ohne Mockup-Vorgabe selbst entschieden, Leon
   kann es kippen.
8. **Höhe:** Je Gruppe zuerst eine Zeile Pillen. Eine zweite Zeile nur, wenn die Spalte danach
   noch passt, ohne die Online-Liste weiter zu kürzen; sonst „+x“ schon nach einer Zeile.
9. **Schriftfarbe der Pillen genau `#000` oder `#fff`**, die mit dem höheren Kontrast; das sichert
   ≥ 4,58:1 für jede Farbe (Beweis in `research.md`, Abschnitt 5).

## Schnittstelle Seite ↔ Dienst ↔ Server

Fest vor dem Bau. Alles aus 001 und 002 bleibt gültig.

### Namen der Felder (eindeutig)

| Stelle | Form |
| --- | --- |
| Meldung `POST /v1/ingest` | `"roles": {"mode": …, "list": [ … ]}` |
| Rückgabe von `parseRoles` im Kern | `{ mode, roles: [ … ] }` |
| Gespeicherter Text in `meta` (Schlüssel `roles`) und Antwort `GET /v1/roles` | `{"mode": …, "roles": [ … ]}` |
| Eintrag überall | `name`, `team`, `de`, `en`, `color` |

### `POST /v1/ingest` (neues Feld `roles`)

```json
{
  "roles": {
    "mode": "TTT2",
    "list": [
      {"name": "innocent", "team": "innocents", "de": "Unschuldiger", "en": "Innocent", "color": [80, 173, 59]},
      {"name": "jester", "team": "jesters", "de": "Narr", "en": "Jester", "color": [245, 48, 155]},
      {"name": "serialkiller", "team": "serialkillers", "color": [49, 105, 109]}
    ]
  }
}
```

- `roles` fehlt: Stand bleibt unverändert (alter Melder, alle anderen Meldungsarten).
- `roles` da: **ersetzt** den gespeicherten Stand ganz. Gleicher Stand: kein Schreiben.
- `team`, `de` und `en` sind optional. Unbekannte Schlüssel in `roles` und in den Einträgen
  werden übergangen (wie 001).
- Reihenfolge in `list` ist ohne Bedeutung; der Dienst speichert nach `name` sortiert, die Seite
  gruppiert und sortiert für die Anzeige.
- Prüfung wie bisher: erst alles, dann **ein** `batch()`; ein ungültiges `roles` macht die ganze
  Meldung zu `400` (B18 aus 002).

### Gemeinsame Grenzen (Dienst prüft, Addon hält ein)

Ergänzt die Tabelle aus Plan 002. Muster gelten für den ganzen String. Konstanten in
`worker/src/core/limits.js` und `addon/lua/loadingscreen_report/logic.lua` (`LIMITS`).

| Feld | Dienst prüft | Addon |
| --- | --- | --- |
| `roles` | Objekt (kein Array, nicht `null`); `{}` ist **ungültig** (`mode` fehlt) | sendet nur mit `mode` und `list` |
| `roles.mode` | Name nach der Namensregel von 002, 1–16 Zeichen | `GAMEMODE.Name` über `logic.validName(…, 16)`; ungültig → `"TTT2"`, wenn `TTT2` gesetzt ist, sonst nichts senden |
| `roles.list` | Liste, 0–64 Einträge; `{}` zählt als leere Liste (`asList`) | höchstens 64: Grundrollen zuerst, dann nach `name`; Rest weg mit Logzeile |
| `name` | `^[a-z0-9_]{1,32}$`, jeder einmal | ungültige Namen weg mit Logzeile |
| `team` | fehlt, oder `^[a-z0-9_]{1,32}$` | `defaultTeam` klein geschrieben über `logic.roleTeam`; kein String oder Muster verfehlt → Schlüssel weglassen (die Rolle geht mit) |
| `de`, `en` | fehlt, oder Name nach der Namensregel, 1–32 Zeichen | `logic.validName(…, 32)`, sonst Schlüssel weglassen |
| `color` | Liste aus genau 3 ganzen Zahlen 0–255 | gerundet, auf 0–255 begrenzt; keine gültige Farbe → `91, 94, 99` |
| Meldung | höchstens 128 KB | 64 × etwa 420 Byte ≈ 27 KB; Größe trotzdem über `ctx.Post` geprüft |

Namensregel (aus 002): nach Trimmen 1 bis Höchstlänge Codepoints, keine C0, `U+007F`, C1,
Bidi-Steuerzeichen, einzelnen Surrogate. Der Dienst nutzt `validName` aus `core/names.js`, das
Addon `logic.validName`. Ein eigenes Team einer Rolle mit 32 Zeichen im Namen hätte 33 Zeichen
(`<name>s`) und fällt weg; die Rolle steht dann unter „Andere“ (Grenzfall, kein Fehler).

### Melden und Fehler (Addon, neue Zeile zur Tabelle aus 002)

| Antwort | Rollen |
| --- | --- |
| 2xx | Fingerabdruck als „angenommen“ merken |
| `400`, `413` | Logzeile, Fingerabdruck als „abgewiesen“ merken: kein erneutes Senden, bis sich die Liste ändert |
| jede andere (`retry` nach `logic.classifyResponse`) | Logzeile; nichts merken, der nächste Vergleich sendet erneut |

- **Immer nur eine Rollenmeldung im Flug.** Ein `Check` während einer offenen Meldung merkt sich
  nur „neu prüfen“; nach der Antwort (gleich welcher) folgt sofort ein neuer `Check`, der mit dem
  dann gültigen Stand vergleicht.
- Kein Versuchszähler nötig: Eine Rollenmeldung puffert nichts, sie wird jedes Mal neu gebaut.

### `GET /v1/roles` (neu)

```json
{"mode": "TTT2",
 "roles": [{"name": "innocent", "team": "innocents", "de": "Unschuldiger", "en": "Innocent", "color": [80, 173, 59]}]}
```

- Ohne gespeicherten Stand (oder unlesbarem Wert in `meta`): `{"mode": null, "roles": []}`, Status
  `200`.
- Der gespeicherte Wert wird beim Lesen erneut durch dieselbe Prüfung geschickt (Kern
  `buildRolesAnswer`); fällt er durch, gilt „ohne Stand“.
- Antwort-Cache 15 s (Answer-Cache wie `/v1/online`), ausgeliefert mit `max-age=15`, CORS `*`.
- Keine Parameter. Andere Methoden `405` wie bisher.

### Schreiben

- `ingestReads(report)` bekommt `roles: report.roles !== null`; nur dann liest `app.js`
  `db.getRoles()` (Text aus `meta` oder `null`).
- `planIngest` setzt `plan.roles` auf den kanonischen JSON-Text, wenn er vom gelesenen abweicht,
  sonst `null`. Kanonisch heißt: `{"mode":…,"roles":[…]}` mit Einträgen nach `name` sortiert,
  Schlüssel je Eintrag in der Reihenfolge `name`, `team`, `de`, `en`, `color`, fehlende
  ausgelassen. Ändert sich nur das Team einer Rolle, ändert sich der Text, also wird geschrieben.
- `applyIngest` schreibt bei `plan.roles !== null` eine Anweisung
  `INSERT INTO meta (key, value) VALUES ('roles', ?) ON CONFLICT(key) DO UPDATE SET value =
  excluded.value` im selben `batch()`.
- Eine Meldung nur mit `roles` bucht keine Minuten (`players` fehlt → `[]`, wie 002).

## D1-Last

| Quelle | Rechnung | Zeilen je Tag |
| --- | --- | --- |
| Rollen schreiben | nur bei Änderung, 1 Zeile + 1 Indexzeile; etwa 5 Änderungen | etwa 10 |
| Rollen schreiben bei Mapstart ohne Änderung | Vergleich im Dienst, kein Schreiben | 0 |
| Rollen lesen, Ingest | 1 Zeile je Rollenmeldung, etwa 30 | 30 |
| Rollen lesen, GET | höchstens 1 je 15 s und Rechenzentrum, real je Seitenaufruf ohne Cache-Treffer | unter 1 000 |

Gegenüber 002 (etwa 8 400 geschriebene Zeilen je Abend) vernachlässigbar.

## Dienst (`worker/`)

- **Kern, neu `src/core/roles.js`:**
  - `parseRoles(value)` → `{ mode, roles }` oder `null` nach der Tabelle (liest `value.list`);
    Einträge kopiert (nur bekannte Schlüssel), nach `name` sortiert.
  - `canonicalRoles(parsed)` → JSON-Text nach „Schreiben“.
  - `buildRolesAnswer(storedText)` → Antwortobjekt; `null`, unlesbar oder ungültig →
    `{ mode: null, roles: [] }`. Prüft den gespeicherten Text mit derselben Eintragsprüfung (dort
    unter dem Schlüssel `roles`).
- **Kern, geändert:**
  - `limits.js`: `MAX_ROLES = 64`, `MAX_ROLE_LABEL_CHARS = 32`, `MAX_MODE_CHARS = 16`,
    `ROLE_NAME_PATTERN = /^[a-z0-9_]{1,32}$/`, `ROLE_TEAM_PATTERN = /^[a-z0-9_]{1,32}$/`.
  - `ingest.js`: `["roles", parseRoles]` in `OPTIONAL`; `ingestReads` mit `roles`;
    `planIngest` mit `storedRoles` im zweiten Argument und `plan.roles`.
  - `routes.js`: `{ pattern: /^\/v1\/roles$/, method: "GET", route: "roles" }`.
- **Adapter `db.js`:** `getRoles()` (`SELECT value FROM meta WHERE key = 'roles'`, → Text oder
  `null`); `applyIngest` mit `roles = null` im Parameterobjekt.
- **`app.js`:** Route `roles` mit Answer-Cache (`ROLES_S = 15`); `ingest` liest `getRoles` nur
  bei `reads.roles`.
- **`scripts/smoke.mjs`:** `GET /v1/roles` antwortet `200` mit `roles` als Liste; mit `--write`
  eine Rollenmeldung, danach steht sie in `/v1/roles` (gegen `wrangler dev` mit leerem Cache).
- Architekturtest unverändert; `roles.js` fällt unter die Kernschwelle 95 %.

## Seite (`site/`)

Start: `main` ab `fd2c59c`. `kachel-b` hat `#facts`, `#metaMode`, `#mode`, `haveMode`,
`renderFactsLine`, den `gamemode`-Zweig in `GameDetails` und die `.facts`-Regeln schon entfernt und
den Test der Serverkachel umgeschrieben; 005 fasst davon nichts mehr an.

- **`index.html`:**
  - Neue Kachel direkt nach `brand`:
    `<div class="card roles hide" id="rolesCard"><h3><span data-i18n="roles_title"></span><span class="modepill hide" id="modePill"></span></h3><div id="roleGroups"></div></div>`.
    `app.js` füllt `#roleGroups` je Gruppe mit
    `<div class="rolegrp"><b class="grpname"></b><div class="rolelist"></div></div>`.
  - Versionsanhang aller Skripte und des CSS auf `?v=014` (`main` hat `?v=013`).
- **`style.css`:**
  - `.modepill`: Aussehen der früheren Modus-Pille (`.7vw`, fett, Schrift `#fff`,
    `padding: .3vh .75vw`, `border-radius: 999px`, Hintergrund `rgba(255, 255, 255, .05)`, Rand
    `inset 0 0 0 1px rgba(157, 108, 240, .28)`), `letter-spacing` und `text-transform` gegen die
    `h3`-Regel zurückgesetzt.
  - `.rolegrp { display: flex; align-items: flex-start; }`, `.rolegrp + .rolegrp { margin-top:
    .6vh; }`.
  - `.grpname { flex: none; width: 5.2vw; font-size: .65vw; font-weight: 600; color: #a9a2c4;
    padding-top: .35vh; }` (Breite für „Unschuldige“ in `.65vw`; S3 misst, dass der Name nicht
    umbricht).
  - `.rolelist { flex: 1 1 auto; min-width: 0; display: flex; flex-wrap: wrap; }`.
  - `.rolepill`: `display: inline-block; font-size: .7vw; font-weight: 600; line-height: 1.3;
    padding: .3vh .65vw; margin: 0 .35vw .5vh 0; border-radius: 999px; white-space: nowrap;
    max-width: 100%; overflow: hidden; text-overflow: ellipsis;`. Hintergrund und Schrift setzt
    `app.js` als Inline-Stil, deckend.
  - `.rolepill.more` neutral (`#2c3158`, Schrift `#c3a6ff`), `cursor: default`.
  - Abstände über `margin`, kein Flex-`gap`. stylelint gegen Chrome 86 wie bisher.
- **`config.js`:** `gamemodeNames` weg (seit `kachel-b` ungenutzt). Neu `roleBase:
  ["innocent", "detective", "traitor"]` (Grundrollen, in dieser Reihenfolge vorn in ihrer Gruppe).
- **`lang.js`:** neue Schlüssel in de und en: `roles_title` („Modus und Rollen“ / „Mode and
  roles“), `roles_group_innocents` („Unschuldige“ / „Innocents“), `roles_group_traitors`
  („Verräter“ / „Traitors“), `roles_group_others` („Andere“ / „Others“).
- **`core.js`, neu und rein:**
  - `humanizeRole(name)`: `_` → Leerzeichen, jedes Wort groß am Anfang
    (`serialkiller` → „Serialkiller“, `pirate_captain` → „Pirate Captain“).
  - `roleLabel(role, lang)`: `role[lang]`, wenn nicht leerer String, sonst `humanizeRole`.
  - `roleGroup(team)` → `"innocents"`, `"traitors"` oder `"others"` (alles andere, auch fehlend,
    `"nones"` und eigene Teams).
  - `relativeLuminance([r, g, b])`, `contrastRatio(a, b)`, `roleTextColor([r, g, b])` →
    `"#000"` oder `"#fff"`, die Farbe mit dem höheren Kontrast (bei Gleichstand `#fff`).
  - `rolesView(data, lang, base)` → `null` oder `{ mode, groups: [{ key, roles: [{ name, label,
    bg, fg }] }] }`: `data` wie die Antwort; Einträge mit falschem `name`-Muster oder ungültiger
    Farbe (nicht genau drei ganze Zahlen 0–255) fallen weg; `team` mit falschem Muster gilt als
    fehlend; doppelte Namen (der erste gilt), höchstens 64; `mode` nur als String 1–16 Zeichen,
    sonst `null`; `bg` als `"rgb(r, g, b)"` nur aus geprüften Zahlen. Gruppen in der Reihenfolge
    `innocents`, `traitors`, `others`, leere fallen weg. In jeder Gruppe: Rollen aus `base` in
    dieser Reihenfolge vorn, dann nach `label` (klein geschrieben, ä/ö/ü/ß auf a/o/u/ss gefaltet),
    bei Gleichstand nach `name`. `null`, wenn keine Rolle übrig bleibt.
  - `fitPills(widths, rowWidth, rows, moreWidth)` → Zahl `k` der gezeigten Pillen einer Gruppe:
    Pillen der Reihe nach in Zeilen legen (eine Pille, breiter als die Zeile, belegt eine Zeile
    allein); eine Zeile gilt als passend, wenn die Summe höchstens `rowWidth + 0,5` ist (Toleranz
    für Rundung der Messung). Passen alle in `rows` Zeilen, `k = n`; sonst die größte `k`, bei der
    `k` Pillen und danach die „+x“-Pille (Breite `moreWidth`) in `rows` Zeilen passen, mindestens 0.
- **`app.js`:**
  - `state.roles` (Antwort oder `null`); `fetchRoles()` nach `load` wie die anderen Abrufe, danach
    `layout()`.
  - `renderRoles(rows)`: `Core.rolesView(state.roles, lang, CONFIG.roleBase)`; `null` → Kachel
    aus. Sonst Kachel an, Modus-Pille (aus bei `mode === null`), je Gruppe Zeile mit
    `t["roles_group_" + key]` als Gruppenname und allen Pillen (`textContent`,
    `style.backgroundColor = bg`, `style.color = fg`). Messen **alles per
    `getBoundingClientRect`**: Breite jeder Pille plus ihr `margin-right` (einmal per
    `getComputedStyle` gelesen), Zeilenbreite = Breite von `.rolelist` der Gruppe (die Spalte neben
    dem Gruppennamen), „+88“-Pille einmal. Je Gruppe `k = Core.fitPills(…, rows, …)`, dann `k`
    Pillen und bei `k < n` die Pille `"+" + (n − k)` mit `title` = übrige Namen, mit `", "`
    getrennt (`setAttribute`). Rückgabe: ob irgendeine Gruppe gekürzt wurde.
  - `layout()` in dieser Reihenfolge: feste Höhen wie bisher; `cut = renderRoles(1)`;
    `renderOnline()` (kürzt wie bisher); wenn `cut`: `renderRoles(2)`, und wenn danach
    `columnFits()` falsch ist, wieder `renderRoles(1)`. So nimmt die zweite Pillenzeile nie Platz
    von der Online-Liste. `layout()` läuft schon bei `resize`, nach `GameDetails` und nach jedem
    Abruf; Sprachwechsel muss `layout()` erreichen (prüfen, sonst ergänzen).
- **`?demo=1`:** `/v1/roles` liefert Beispieldaten; neuer Parameter `&roles=few|many|none`
  (Standard `few`; `state=offline` heißt immer keine Daten):
  - `few`: alle drei Gruppen: Innocent, Detective (`innocents`); Traitor (`traitors`); Jester
    (`jesters`), Serienmörder (`serialkillers`). Farben aus `research.md`, Namen de/en.
  - `many`: 24 Rollen über alle drei Gruppen, davon mindestens 10 Unschuldige (damit die Gruppe
    kürzt), gemischt hell und dunkel (mindestens eine sehr helle, etwa Gelb `255, 230, 0`, und
    eine sehr dunkle), zwei ohne `de`/`en` (Rückfall sichtbar), zwei ohne `team` (landen unter
    „Andere“) und ein Name mit 32 Zeichen.
  - `none`: `null` wie ein Dienstausfall.

## Server-Addon (`addon/`)

Weiter nur Server-Realm, keine ConVars, keine Netznachrichten, keine sichtbaren Texte.

- **`logic.lua`, neu (rein, getestet in `wasmoon`):**
  - `LIMITS.roles = 64`, `LIMITS.roleName = 32`, `LIMITS.roleTeam = 32`,
    `LIMITS.roleLabel = 32`, `LIMITS.mode = 16`.
  - `validRoleName(s)` → Muster `^[a-z0-9_]{1,32}$` ohne `utf8`-Bibliothek.
  - `roleTeam(s)` → `string.lower(s)`, wenn `s` ein String ist und danach auf
    `^[a-z0-9_]{1,32}$` passt, sonst `nil`.
  - `activeRoles(entries, newRolesEnabled)`: `entries` = Liste von `{ name, selectable, base }`
    (`base` = Name der Grundrolle oder `nil`). Regeln in dieser Reihenfolge:
    1. `name` ungültig oder `none` → weg.
    2. `innocent`, `traitor` → immer dabei.
    3. `newRolesEnabled == false` → nur `detective` bleibt zusätzlich, und nur wenn `selectable`.
    4. sonst `selectable` muss wahr sein.
    5. Hat die Rolle eine `base` außer `innocent`/`traitor`, muss die Grundrolle nach 1–4 dabei
       sein.
    → Liste der Namen.
  - `roleColor(r, g, b)` → `{ r, g, b }` gerundet, begrenzt auf 0–255; nicht alle drei Zahlen →
    `{ 91, 94, 99 }`.
  - `parseLangNames(text, known)` → Tabelle `name → Anzeigename` für die Formen
    `L[roles.<UPPER>.name] = "…"`, `L[<UPPER>.name] = "…"`, `L.<name> = "…"`,
    `L["<name>"] = "…"`, jeweils mit `"` oder `'`. `<UPPER>` klein geschrieben muss in `known`
    stehen, ebenso `<name>`. Nach dem schließenden Anführungszeichen darf nur Leerraum, ein `;`
    und/oder ein Kommentar `--…` folgen; sonst (etwa `.. "x"`) wird der Wert übergangen. Werte mit
    `\` oder `[[` werden übergangen, ebenso Zeilen, die mit `--` beginnen. Erster Treffer je Name
    gilt. Kein `load`, kein Ausführen.
  - `buildRoles(mode, entries)` mit `entries` = `{ name, team, color, de, en }` je aktiver Rolle →
    `{ mode, list }` nach der Grenzen-Tabelle (`team` über `roleTeam`, Namen über
    `validName(…, 32)`, höchstens 64, Grundrollen zuerst, sonst nach `name`), oder `nil`, wenn
    `mode` ungültig ist.
  - `rolesFingerprint(payload)` → deterministischer String (Modus und je Rolle Name, Team, Namen,
    Farbe in fester Reihenfolge, unabhängig von der Reihenfolge der Eingabe).
  - `rolesDecision(fingerprint, accepted, rejected)` → `"send"` oder `"skip"` nach „Melden und
    Fehler“.
  - Nur die Lua-5.1-Teilmenge, die Lua 5.4 versteht (Regel D5 aus 002).
- **Neue Datei `addon/lua/loadingscreen_report/roles.lua`** (Glue), in der Autorun-Liste nach
  `names` eingetragen:
  - `Collect()`: nur wenn `TTT2` und `roles.GetList` existieren, sonst `nil`. Je Rolle aus
    `roles.GetList()`: `selectable` per `pcall(role.IsSelectable, role, true)` (Fehler → `false`),
    `base` per `roles.GetByIndex(role.baserole).name` wenn `baserole` gesetzt, `team` aus
    `role.defaultTeam` (TTT2 hat Rückfall und Vererbung schon gesetzt), Farbe aus `role.color`.
    `newRolesEnabled` aus `GetConVar("ttt_newroles_enabled")` (fehlt → `true`). Ergebnis über
    `logic.activeRoles` und `logic.buildRoles`.
  - `LoadNames()`: einmal in `init`; `file.Find("terrortown/lang/de/*.lua", "LUA")` und
    `.../en/*.lua` sowie `terrortown/lang/de.lua` und `en.lua`, jede Datei mit `file.Read(…, "LUA")`
    in `pcall`, durch `logic.parseLangNames(text, known)`; Kern-Dateien zuerst, damit sie bei den
    Grundrollen gewinnen.
  - `Check()`: Ist eine Meldung im Flug, nur `recheck = true` merken und zurück. Sonst baut es die
    Meldung, entscheidet per `logic.rolesDecision`; bei `"send"`
    `ctx.Post(util.TableToJSON({ roles = payload }))`, Antwort nach „Melden und Fehler“, danach
    `inflight = false` und bei `recheck` sofort ein neuer `Check()`. Liefert `Collect()` `nil`:
    nichts senden (eine leere Liste würde den Stand löschen, Regel P21 aus 002).
  - **Auslöser:**
    - `init` → `timer.Simple(20, Check)` (nach `maps`).
    - `cvars.AddChangeCallback` auf `ttt_newroles_enabled` und jedes vorhandene
      `ttt_<name>_enabled` (Bezeichner `loadingscreen_report_roles`): Entprellung
      `timer.Create("loadingscreen_report_roles_change", 2, 1, Check)`; ist kein Mensch auf dem
      Server (`player.GetHumans()` leer), sofort `Check()`, denn ein leerer Server hiberniert und
      führt den Timer nicht aus.
    - `PlayerDisconnected` des letzten Menschen (nach dem Abgang keiner mehr übrig) → sofort
      `Check()`, damit eine Änderung kurz vor dem Abgang nicht im Timer liegen bleibt.
    - Hook `TTTPrepareRound` → `Check()`; `ctx.tick` → `Check()`. In `ShutDown` nichts.
  - Eine Logzeile, wenn Rollen wegen Name oder Höchstzahl wegfallen (einmal je Mapstart).
- **`addon.json`:** unverändert (Tests sind schon ausgeschlossen).

## Rollout (Reihenfolge, wer)

1. Claude: Tests grün, `?demo=1` mit `roles=few|many|none` geprüft, Vorschaubilder.
2. Claude nach Leons OK: Worker-Deploy (keine Migration). Erst danach das neue Addon.
3. Claude: `wrangler tail` bei der ersten Rollenmeldung: Status `204`, `cpuTime` notieren (Grenze
   10 ms); `GET /v1/roles` zeigt die Liste.
4. Claude: Addon liegt per Symlink auf dem lokalen Server; Serverneustart (Startmap nach Regel
   `ttt_testlab`).
5. Leon (nach Rückfrage): Push, Pages veröffentlicht die Seite.
6. Leon: Abnahme A6.

Alte Seite und neuer Dienst: `/v1/roles` wird nicht gefragt, sonst nichts geändert. Neue Seite und
alter Dienst: `/v1/roles` antwortet `404`, Kachel fällt weg (R3).

## Prüfung

- `worker/`: `npm test` (Kern ≥ 95 %, gesamt ≥ 80 %, Architekturtest); Fälle `tasks.md` W1. Lauf
  gegen `wrangler dev --local` mit Migration 0001 und 0002: Rollenmeldung, Zeile per
  `wrangler d1 execute DB --local`, gleiche Meldung erneut schreibt nichts (`meta.changes` 0),
  geänderte (auch nur das Team) schreibt eine Zeile, `GET /v1/roles` mit Köpfen, größte Meldung
  (64 Rollen, alle Namen 32 Zeichen mit Umlauten) mit gemessener Antwortzeit.
- `site/`: `npm test` (Abdeckung `core.js` nach `package.json`, stylelint, ES5-Suche).
  **Vorschaubilder A5** mit `?demo=1&lang=de&pin=1`, je Bild per `getBoundingClientRect` gemessen
  und notiert: Gruppen und ihre Zeilen (verschiedene `top` der Pillen je `.rolelist`), gezeigte
  Pillen und „+x“ je Gruppe, Kontrast jeder Pille aus den Inline-Farben (≥ 4,5), Online-Reihen,
  Abstände zwischen sichtbaren Kacheln (gleich auf ±1 px), Unterkante der letzten Kachel gegen
  `.side`, je Kachel `scrollHeight` gegen `clientHeight`. Sollwerte:

  | Zustand | 1920×1080 | 1280×720 | 1280×1024 |
  | --- | --- | --- | --- |
  | `roles=few` | Kopf mit „Modus und Rollen“ und „TTT2“, drei Gruppen je 1 Zeile, kein „+x“, Innocent vor Detective | wie 1920×1080 | — |
  | `roles=many` | drei Gruppen, je 1 oder 2 Zeilen; „Unschuldige“ mit „+x“ und `title`; Online-Reihen wie bei `roles=few` | wie 1920×1080 (16:9 skaliert mit) | wie links; Zeilen je Gruppe notieren |
  | `roles=none` | keine Rollenkachel, Abstand `brand` → `meCard` wie zwischen den übrigen | gleich | — |

  Dazu `roles=many` einmal mit `lang=en` (andere Namen, andere Kürzung) und einmal
  `state=crowded&roles=many` in 1280×720 (Online-Liste kürzt sich, Rollen bleiben bei 1 Zeile je
  Gruppe, nichts ragt aus der Spalte). Zusammen acht Bilder.
- `addon/`: glualint; `npm test` (`logic.test.js`, `glue.test.js`). Danach Lauf auf dem lokalen
  Testserver (A0 und A7 in `tasks.md`).
- **Rauchtest je Merge:** `?demo=1` lädt ohne Konsolenfehler und zeigt die Rollenkachel mit drei
  Gruppen; `GET /v1/roles` antwortet `200`.

## Übernommene Regeln aus `../002-bilanz-online/review.md`

| Regel | Hier |
| --- | --- |
| P1 Addon hält jede Grenze vor dem Senden; eigene Meldungsart; ungültiger Teil fällt weg statt die Meldung | Grenzen-Tabelle (`team`, `de`, `en` weglassen), Kernentscheidung 1 |
| P3 optionales Feld ausdrücklich, Test „nur dieses Feld“ | W1 |
| P4, P5 feste Spalte, `flex: 0 0 auto`, `scrollHeight` je Kachel | Seite, Prüfung |
| P6 CPU und Abfragen gemessen, nicht geschätzt | W4, Rollout 3 |
| P7 Regeln in `logic.lua`, getestet vor dem Server | Addon, A1 |
| P9 Cache-Köpfe gespeichert und ausgeliefert prüfen | W1 |
| P17 Sollwerte je Auflösung, auch 5:4 | Prüfung, 1280×1024 |
| P18 Versionsanhang | `?v=014` |
| P19 Namensprüfung samt Bidi, C1, Surrogaten | Namensregel für `de`, `en`, `mode` |
| P21 unlesbare Quelle sendet nichts statt einer leeren Liste | `Collect()` → `nil` |
| D2 `classifyResponse` für alle Codes | Melden und Fehler |
| D5 Lua-5.4-Funktionen im Test entfernt | A1 (vorhandene Ladeprüfung) |
| C4 „+N“ aus der Gesamtzahl, nicht aus der gezeigten | `fitPills`, „+x“ = n − k je Gruppe |

## Paketschnitt

Drei Pakete ohne geteilte Dateien, parallel in eigenen Worktrees. Schnittstelle ist dieser Plan,
vor allem „Namen der Felder“, „Gemeinsame Grenzen“ und die Beispiele.

| Paket | Dateien | Modell |
| --- | --- | --- |
| W Dienst | `worker/**` | Opus `high` (`[heikel]`: Meldeformat und Schreibstelle sind die Risikomerkmale) |
| S Seite | `site/**` | Sonnet |
| A Addon | `addon/**` | Sonnet `high` |

S startet von `main` ab `fd2c59c` (`kachel-b` gemergt). A braucht für den Lauf auf dem Server den
deployten Dienst aus W; bis dahin glualint und `npm test`. Der Orchestrator führt `specs/`,
`CLAUDE.md`, `.claude/test-map.json` und den Rollout.

## Testzeit-Zuwachs

Geschätzt etwa 35 neue Tests im Dienst, 40 in der Seite, 35 im Addon, alle ohne I/O. `worker` und
`site` je unter +0,3 s; `addon` etwa +1,2 s (jeder `wasmoon`-Test startet einen eigenen Zustand,
etwa 30 ms). Kein neuer schwerer Lauf; Vorschaubilder (acht Bilder) und der Serverlauf sind
Handschritte.
