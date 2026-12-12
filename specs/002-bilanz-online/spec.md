# Spec 002: Unnützes Wissen, Online-Liste und Kartennamen

**Branch**: `002-bilanz-online`
**Angelegt**: 2026-12-12, überarbeitet am selben Tag nach Leons Änderungen (Rundenbilanz entfällt,
Kachel „Unnützes Wissen“ neu, rechte Spalte ohne Lücken)
**Umfang**: Stufe L. Geschätzt etwa 1 600 Zeilen in drei Teilen (Seite, Dienst, Server-Addon), davon
etwa 600 Tests. Risikomerkmale: neues Meldeformat am Ingest (fünf neue Felder), neue Schreibstellen
in D1 (Zähler, Waffentreffer, Minuten je Map, Online-Liste, Karten- und Waffennamen), neue
öffentliche Endpunkte.
**Auslöser**: Leon hat am 2026-12-12 das Mockup B2 (`mockups/b2-bilanz-online.html`) gewählt und
danach geändert. Es baut auf Spec 001 auf und ersetzt deren Team-Karte und Regel-Karte.

## Was und warum

Wer lädt, soll sehen, wohin es geht, wer schon da ist, und beim Warten etwas zum Schmunzeln haben.
Die Map steht heute nur mit ihrem technischen Namen da („ttt_talsperre“), obwohl Enhanced Map Vote
für fast alle Maps einen lesbaren Namen kennt. Die Team-Karte zeigt immer dieselben drei Admins;
nützlicher ist, wer gerade spielt, mit dem Team darin markiert. Die Regel-Karte mit Punkten wirkt wie
eine Präsentation; Sprüche im Wechsel passen besser zur Wartezeit. Eine Kachel mit unnützem Wissen
über die eigene Zeit auf dem Server (und über den Server selbst) macht aus Zahlen kleine Pointen.

## Leons Entscheidungen (2026-12-12)

1. **Hauptbereich:** Die Meta-Zeile unter dem Kartennamen (Modus, Plätze, Server) entfällt.
   „Modus TTT2 | Plätze 16“ steht oben in der Serverkachel rechts, mit senkrechtem Trennstrich.
2. **Kartenname:** Groß steht der Anzeigename aus Enhanced Map Vote, dahinter klein in Klammern der
   technische Name („Talsperre (ttt_talsperre)“). Ohne Anzeigenamen steht nur der technische Name,
   ohne Klammer. Quelle ist `garrysmod/data/enhancedmapvote/maps.json` des Servers. Das Server-Addon
   meldet die Namen beim Serverstart an den Dienst, die Seite fragt den Namen zur aktuellen Map ab.
3. **Spielerkarte:** Avatar, Name, Spielzeit und die Aktivitätskurve über 28 Tage wie in 001.
   **Keine Rundenbilanz** (keine Rollen, Siege oder Siegquote).
4. **„Gerade auf dem Server“** mit Avataren, Namen und „7 / 16“. Teammitglieder sind lila
   umrandet. Die eigene Team-Karte entfällt. Das Addon meldet, wer da ist; Name und Avatar kommen
   über den vorhandenen Profil-Weg aus Steam.
5. **Kachel „Unnützes Wissen“** (en „Useless facts“): wechselt wie die Sprüche in zufälliger
   Reihenfolge und zeigt nur Fakten mit einem Wert größer 0. Ohne Spielerdaten zeigt sie nur
   Server-Fakten; gibt es gar keine Fakten, verschwindet sie. Vier Arten:
   1. **Umgerechnete Spielzeit** aus den vorhandenen Daten, ohne neue Meldung, mit einer festen
      Liste von etwa zehn Umrechnungen.
   2. **Pannen-Zähler je Spieler:** als Erster der Runde gestorben; Tode durch Fallschaden,
      Ertrinken, Explosion und Brechstange; Teamkills. Formuliert mit Pointe.
   3. **Wege und Waffen:** gelaufene Strecke (serverseitig aufsummiert, Sprünge und Teleporte
      herausgefiltert), umgerechnet in eine Strecke aus einer festen Liste; Lieblingswaffe nach
      Treffern mit Anzeigenamen.
   4. **Server-Fakten** als Summen über alle Spieler, für alle gleich, etwa „Auf diesem Server
      starben schon 1 204 Leute durch Fallschaden.“ und „Meistgespielte Map im Dezember:
      Nuketown“ (mit Anzeigenamen). Dafür zählt der Dienst die Minuten je Map.
   - Das Addon sammelt die Zähler im Speicher und meldet sie gebündelt mit den Minuten alle
     5 Minuten, nie einzeln je Ereignis. Bots zählen nie mit.
6. **Untere Kachel:** Sprüche im Wechsel, zufällige Reihenfolge, ohne Punkte-Leiste. Leons fünf
   alte Insider-Sprüche bleiben wörtlich, dazu die 14 neuen aus dem Mockup, je mit englischer
   Fassung.
7. **Rechte Spalte ohne Lücken:** Die Kacheln stapeln sich oben bündig mit festem Abstand. Fehlt
   eine Kachel, rücken die anderen nach. Wird die Spalte höher als der Bildschirm, kürzt sich die
   Online-Liste („+5 weitere“), statt überzulaufen.
8. **Datenschutz wie 001:** Spielzeiten und Zähler sind für jeden lesbar, der die SteamID64 kennt.

## Festlegungen in dieser Spec

Diese Punkte hat Leon nicht ausdrücklich entschieden; sie folgen aus seinen Entscheidungen und
stehen hier, damit er sie kippen kann.

- **Wann gezählt wird:** Tode, Teamkills und Treffer zählen nur in der laufenden Runde (nicht in
  Vorbereitung und Nachspiel). Die Strecke zählt immer, solange man lebt und läuft.
- **Bots:** Ein Ereignis zählt nur, wenn alle beteiligten Spieler Menschen sind. Die Welt, Props
  und andere Gegenstände dürfen beteiligt sein (Sturz, Ertrinken, Explosionsfass). Ein Teamkill an
  einem Bot oder ein Treffer auf einen Bot zählt nicht. Stirbt ein Bot als Erster, ist in dieser
  Runde niemand „Erster“; ein Mensch, den ein Bot tötet, kann Erster sein.
- **Todesart:** Jeder Tod zählt höchstens in einer Art, in dieser Reihenfolge: Brechstange,
  Explosion, Fallschaden, Ertrinken. Brechstange heißt: Schlag mit der Brechstange. Wer per
  Brechstange in die Tiefe geschubst wird, stirbt an Fallschaden, und der Sturzschaden zählt auch
  nicht als Treffer der Brechstange.
- **Teamkill:** Täter und Opfer sind verschiedene Menschen im selben Team (TTT2 entscheidet). Gezählt
  wird beim Täter.
- **Treffer:** Ein Treffer ist ein Schaden mit einer Waffe an einem anderen Menschen. Schrotkugeln
  eines Schusses auf dasselbe Ziel zählen als ein Treffer.
- **Strecke:** nur waagerecht, nur am Boden (Sprünge, Fallen und Fliegen zählen nicht), Schritte von
  mehr als etwa 11 m je Sekunde gelten als Teleport und zählen nicht. Eine Hammer-Einheit sind
  1,905 cm.
- **Minuten je Map** sind Spielerminuten: 16 Spieler eine Stunde auf einer Map sind 16 Stunden. So
  gewinnt die Map, auf der am meisten gespielt wurde, nicht die, die am längsten leer lief.
  „Meistgespielte Map“ gilt für den laufenden Kalendermonat (Europe/Berlin).
- **Online** ist ein Mensch vom ersten Spawn bis zum Verlassen, wie bei der Spielzeit. Wer gerade
  lädt, steht noch nicht in der Liste; der Ladende sieht sich selbst also nicht. Bots erscheinen
  nicht, auch nicht in der Zahl.
- **Die Online-Liste zeigt keine SteamID**, nur Name, Avatar und die Team-Markierung.
- **Sprüche wechseln alle 6 s, Fakten alle 7 s** (Mockup: 3,5 s). Die Texte sind länger als die
  alten Regeln. Die zwei Takte sind verschieden, damit nicht beide Kacheln gleichzeitig springen.
- **Zwei neue Sprüche sind beim Gegenlesen geglättet** (Regel „ganze Sätze“ aus
  `TTT2\Addons\CLAUDE.md`): „Der am lautesten …“ wird „Wer am lautesten …“, „Lila-schwarzes
  Schachbrett …“ bekommt den Artikel „Ein“. „Gmod“ wird „GMod“.

Verworfen:

- **Rundenbilanz** (Rollen, Siege, Siegquote): von Leon gestrichen.
- **Join und Leave einzeln melden:** Jede Meldung wäre ein Schreibvorgang, und bei jedem Mapwechsel
  verließen und beträten alle den Server. Stattdessen meldet das Addon die ganze Liste, gebündelt,
  und der Dienst schreibt nur die Unterschiede.
- **Server-Summen bei jeder Meldung mitschreiben:** kostete je Meldung eigene Schreibvorgänge. Der
  Dienst rechnet die Summen beim Lesen und hält das Ergebnis 10 Minuten im Cache.
- **Zähler in eigener Tabelle je Art:** Die Zähler hängen als Spalten an der Zeile, die die
  Spielzeit ohnehin alle 5 Minuten schreibt, und kosten so keine zusätzlichen Schreibvorgänge.
- **Spieler, die gerade laden, mit anzeigen:** bräuchte eigene Ereignisse für den Verbindungsaufbau
  und brächte bei jedem Mapwechsel ein volles Kommen und Gehen.

## Inhalt der Seite (Änderungen gegenüber 001)

- **Map-Bühne:** Kartenname nach Entscheidung 2. Keine Meta-Zeile mehr.
- **Serverkachel:** oben rechts „Modus TTT2 | Plätze 16“, darunter Servername und Slogan wie
  bisher.
- **Spielerkarte:** wie in 001 (Avatar, Name, Spielzeit, zuletzt da, Kurve über 28 Tage).
- **Gerade auf dem Server:** Überschrift mit „7 / 16“, Avatare mit Namen, fünf je Reihe,
  Teammitglieder lila umrandet, darunter die Legende „Team“. Team zuerst, sonst nach Namen.
- **Unnützes Wissen:** Überschrift, ein Fakt, weiche Überblendung.
- **Team-Karte:** entfällt.
- **Spruch-Kachel:** ein Spruch mit Anführungszeichen, weiche Überblendung, keine Überschrift „Regel
  n von m“, keine Punkte.
- **Reihenfolge der Spalte:** Serverkachel, Spielerkarte, Gerade auf dem Server, Unnützes Wissen,
  Spruch.

## Unnützes Wissen: Texte

Zahlen stehen mit Tausendertrennung (de „1 204“, en „1,204“). Jeder Text hat eine Einzahlform für
den Wert 1, wo die Mehrzahl falsch klänge. Ein Fakt erscheint nur, wenn der gerundete Wert
mindestens 1 ist. Die Umrechnungen nehmen die gesamte Spielzeit bzw. Strecke des Spielers.

**a) Umgerechnete Spielzeit** (Faktor fest in `site/config.js`):

| Umrechnung | Deutsch | Englisch |
| --- | --- | --- |
| Herr der Ringe, Extended-Trilogie, 686 min | Deine {h} h entsprechen {n} Mal Herr der Ringe (Extended). Eine Pinkelpause war nicht drin. | Your {h} h equal {n} runs of The Lord of the Rings (Extended). No bathroom break included. |
| Schnecke, 0,048 km/h | Eine Schnecke wäre in der Zeit {km} km weit gekommen. Sie hätte dabei weniger geschrien. | A snail would have crawled {km} km in that time. With less screaming. |
| Titanic, 194 min | Du hättest {n} Mal Titanic schauen können. Das Ende bleibt gleich. | You could have watched Titanic {n} times. The ending stays the same. |
| Fußballspiel, 90 min | Das sind {n} Fußballspiele ohne Nachspielzeit. | That is {n} football matches without stoppage time. |
| Flug Frankfurt–New York, 510 min | In der Zeit wärst du {n} Mal von Frankfurt nach New York geflogen. | In that time you could have flown from Frankfurt to New York {n} times. |
| Frühstücksei, 7 min | Das reicht für {n} perfekt gekochte Frühstückseier. | That is enough for {n} perfectly boiled breakfast eggs. |
| Tiefkühlpizza, 15 min | Du hättest {n} Tiefkühlpizzen backen können. Gegessen hättest du sie auch. | You could have baked {n} frozen pizzas. You would have eaten them too. |
| Bohemian Rhapsody, 5:55 min | Das ist {n} Mal Bohemian Rhapsody. Galileo wäre heiser. | That is Bohemian Rhapsody {n} times. Galileo would be hoarse. |
| Herzschlag, 70 je Minute | Dein Herz hat dabei etwa {n} Mal geschlagen. In manchen Runden schlug es schneller. | Your heart beat about {n} times meanwhile. In some rounds it beat faster. |
| Apollo 11 zum Mond, 76 h | Apollo 11 brauchte 76 h bis zum Mond. Du hast {pct} % davon geschafft, nur ohne Mond. | Apollo 11 took 76 h to reach the moon. You made {pct} % of that, just without the moon. |
| ab 76 h stattdessen | In der Zeit wärst du {n} Mal zum Mond geflogen. Apollo 11 lässt grüßen. | In that time you could have flown to the moon {n} times. Apollo 11 says hi. |

**b) Pannen-Zähler je Spieler:**

| Zähler | Deutsch | Englisch |
| --- | --- | --- |
| als Erster gestorben | {n} Mal als Erster gestorben. Respekt für die Konstanz. | Died first {n} times. Respect for the consistency. |
| Fallschaden | {n} Mal an der Schwerkraft gescheitert. Sie gewinnt immer. | Lost to gravity {n} times. Gravity always wins. |
| Ertrinken | {n} Mal ertrunken. Schwimmen bleibt freiwillig. | Drowned {n} times. Swimming remains optional. |
| Explosion | {n} Mal in die Luft geflogen. Meistens nicht freiwillig. | Blown up {n} times. Mostly not on purpose. |
| Brechstange | {n} Mal von einer Brechstange erledigt. Gordon Freeman lässt grüßen. | Taken out by a crowbar {n} times. Gordon Freeman says hi. |
| Teamkills | {n} Teamkills. Dein Team hat dich trotzdem lieb. Vermutlich. | {n} teamkills. Your team still loves you. Probably. |

Einzahl: „Einmal als Erster gestorben. …“, „Died first once. …“; entsprechend für alle Zeilen.

**c) Wege und Waffen:**

- Strecke: „Du bist hier {km} km gelaufen. Das ist {route}.“ / „You have walked {km} km here. That
  is {route}.“ Unter 1 km in Metern („{m} m“). `{route}` nimmt die längste Strecke der Liste, die
  höchstens so lang ist wie die gelaufene: unter dem Doppelten „einmal {Strecke}“ (ab dem 1,5-Fachen
  „… und halb zurück“), sonst „{n} Mal {Strecke}“. Ist keine Strecke kurz genug, entfällt der
  zweite Satz.
- Strecken (Länge fest in `site/config.js`): über ein Fußballfeld (105 m), einen Marathon
  (42,195 km), von Hamburg nach Bremen (120 km), von Berlin nach Hamburg (290 km), von Köln nach
  München (575 km), den Rhein entlang (1 233 km), von Berlin nach Rom (1 500 km), um die Erde
  (40 075 km).
- Lieblingswaffe: „Deine Lieblingswaffe ist {weapon}. {n} Treffer, die Wände nicht mitgezählt.“ /
  „Your favourite weapon is {weapon}. {n} hits, not counting the walls.“

**d) Server-Fakten:**

| Wert | Deutsch | Englisch |
| --- | --- | --- |
| Tode durch Fallschaden | Auf diesem Server starben schon {n} Leute durch Fallschaden. | {n} people have died of fall damage on this server. |
| Ertrunken | Auf diesem Server sind schon {n} Leute ertrunken. | {n} people have drowned on this server. |
| Explosionen | Hier ist schon {n} Mal jemand in die Luft geflogen. | Someone has been blown up here {n} times. |
| Brechstange | Die Brechstange hat hier schon {n} Leute erledigt. | The crowbar has taken out {n} people here. |
| Teamkills | Auf diesem Server gab es schon {n} Teamkills. Wir reden nicht darüber. | There have been {n} teamkills on this server. We don't talk about it. |
| Strecke | Zusammen sind hier schon {km} km gelaufen worden. | Together, people have walked {km} km here. |
| Spielzeit | Zusammen wurden hier schon {h} Stunden gespielt. | Together, {h} hours have been played here. |
| Meistgespielte Map | Meistgespielte Map im {month}: {map}. | Most played map in {month}: {map}. |
| Beliebteste Waffe | Die beliebteste Waffe auf diesem Server: {weapon}. | The most popular weapon on this server: {weapon}. |

`{map}` ist der Anzeigename, sonst der technische Name. `{weapon}` ist der Anzeigename aus der Liste
der Seite (de/en), sonst der Name, den der Server meldet, sonst der Klassenname.

## Sprüche

Die fünf alten bleiben wörtlich und in beiden Sprachen gleich:

- Melons are delicious.
- Why is he dancing?
- Elevators, stairs and doorbusters.
- Wtf happened to..?
- Omg, what are you doing Micha..?

Die 14 neuen, Deutsch und Englisch:

| Deutsch | Englisch |
| --- | --- |
| GMod lädt gerade ein paar Gigabyte. Genug Zeit für ein Alibi. | GMod is loading a few gigabytes. Plenty of time for an alibi. |
| KOS auf den mit der Brechstange? Das sind alle. | KOS on the guy with the crowbar? That's everyone. |
| Wer im Chat „bin inno“ schreibt, hat schon zu viel erklärt. | Typing “I'm inno” in chat is already explaining too much. |
| Ein lila-schwarzes Schachbrett ist keine Map-Kunst. Da fehlt ein Addon. | A purple and black checkerboard is not map art. You are missing an addon. |
| Der Detektiv hat einen Hut. Die Autorität kommt nicht automatisch mit. | The detective has a hat. The authority is sold separately. |
| Die Leiche liegt seit drei Minuten im Flur. Niemand identifiziert sie. Typisch. | The body has been in the hallway for three minutes. Nobody identifies it. Typical. |
| Traitor-Tipp: Einfach ganz normal hinter allen herlaufen. Ganz. Normal. | Traitor tip: Just walk behind everyone, completely normal. Completely. Normal. |
| Wer am lautesten „Traitor!“ schreit, war's. Meistens. | Whoever yells “Traitor!” the loudest did it. Usually. |
| Der Health Station trauen? Ja. Dem, der sie hingestellt hat? Eher nicht. | Trust the health station? Sure. The guy who placed it? Not so much. |
| Prop-Surfing ist kein Beweis. Aber ein Talent. | Prop surfing is no proof. But it is a talent. |
| Teamkill aus Versehen? Dein Karma hat ein sehr gutes Gedächtnis. | Teamkill by accident? Your karma has a very good memory. |
| C4 piept schneller. Dein Puls auch. | The C4 beeps faster. So does your pulse. |
| In TTT gibt es keine Zufälle. Nur schlechte Ausreden. | There are no accidents in TTT. Only bad excuses. |
| Physik-Prop wackelt komisch? Gleich fliegst du. | Physics prop wobbling oddly? You are about to fly. |

## Abnahme

- B1: **Kartenname mit Anzeigenamen.** Auf `ttt_talsperre` mit Anzeigenamen „Talsperre“ steht groß
  „Talsperre“, daneben klein „(ttt_talsperre)“. Groß- und Kleinschreibung des Kartennamens spielt
  dabei keine Rolle.
- B2: **Kartenname ohne Anzeigenamen.** Hat die Map in `maps.json` keinen Anzeigenamen, steht nur
  der technische Name, ohne Klammer. Gleicht der Anzeigename dem technischen Namen (ohne Groß und
  Klein), ebenso.
- B3: **Namen kommen vom Server.** Ändert Leon im Enhanced-Map-Vote-Menü einen Anzeigenamen, zeigt
  die Seite ihn nach dem nächsten Mapwechsel oder Serverstart. Löscht er ihn, verschwindet er dort
  ebenso.
- B4: **Serverkachel.** Oben rechts steht „Modus TTT2 | Plätze 16“ (Englisch „Mode TTT2 | Slots
  16“) mit senkrechtem Strich. Unter dem Kartennamen steht keine Meta-Zeile mehr.
- B5: **Spielerkarte ohne Bilanz.** Die Spielerkarte zeigt Avatar, Name, Spielzeit und Kurve wie in
  001 und keine Rollen, Siege oder Siegquote.
- B6: **Gerade auf dem Server.** Wer auf dem Server gespawnt ist, erscheint innerhalb von etwa 30 s
  mit Avatar und Steam-Namen; wer geht, verschwindet ebenso. Die Zahl lautet „<Menschen> /
  <Plätze>“. Mitglieder der Team-Gruppen aus ULX sind lila umrandet. Bots erscheinen nicht.
- B7: **Mapwechsel ohne Flackern.** Während eines Mapwechsels bleibt die Liste stehen, statt kurz
  leer zu werden.
- B8: **Veraltete Liste verschwindet.** Stürzt der Server ab oder wird beendet, zeigt die Seite nach
  spätestens 15 Minuten keine Online-Liste mehr.
- B9: **Fakten wechseln.** Die Kachel „Unnützes Wissen“ zeigt die vorhandenen Fakten in zufälliger
  Reihenfolge, jeden einmal, bevor einer wiederkommt, nie zweimal derselbe direkt hintereinander.
- B10: **Nur Fakten mit Wert.** Ein Fakt mit Wert 0 (oder gerundet unter 1) erscheint nie. Wer
  keine Spielerdaten hat (neu oder Dienst liefert keine), sieht nur Server-Fakten. Gibt es gar
  keine, fehlt die Kachel.
- B11: **Zähler stimmen.** Nach einem Testabend mit bekannten Ereignissen (ein Sturz in den Tod,
  ein Tod durch Ertrinken, eine Explosion, ein Brechstangen-Tod, ein Teamkill, ein erster Tod der
  Runde, gezielte Treffer mit einer Waffe) stimmen Spieler-Zähler, Lieblingswaffe und Server-Summen
  mit den Ereignissen überein. Ereignisse außerhalb der laufenden Runde und mit Bots zählen nicht.
- B12: **Strecke plausibel.** Eine abgemessene Strecke auf der Testmap (gelaufen, nicht gesprungen)
  ergibt die Meterzahl mit höchstens 10 % Abweichung. Springen auf der Stelle, Fallen und ein
  Teleport erhöhen die Strecke nicht.
- B13: **Meistgespielte Map.** Die Map mit den meisten Spielerminuten im laufenden Monat erscheint
  mit Anzeigenamen und Monatsnamen in der Sprache des Clients.
- B14: **Sprüche.** Die Kachel zeigt die 19 Sprüche in zufälliger Reihenfolge, jeden einmal, bevor
  einer wiederkommt, nie zweimal direkt hintereinander. Kein „Regel n von m“, keine Punkte. Ein
  englischer Client sieht die englischen Fassungen, die fünf alten Sprüche stehen in beiden Sprachen
  gleich.
- B15: **Team-Karte weg.** Die Seite hat keine eigene Team-Karte mehr.
- B16: **Spalte ohne Lücken.** Die Kacheln der rechten Spalte beginnen oben bündig und stehen mit
  festem, gleichem Abstand untereinander; unter der letzten Kachel bleibt der Rest frei, keine Kachel
  wird nach unten gedrückt oder gestaucht. Fehlt eine Kachel, rücken die folgenden nach. Fakt- und
  Spruch-Kachel haben eine feste Höhe für ihren längsten Text; wechselt der Text, bewegt sich nichts
  darunter. Wird die Spalte höher als der Bildschirm, zeigt die Online-Liste eine Reihe weniger und
  als letzte Stelle „+N weitere“; passt auch eine Reihe nicht, entfällt die Online-Liste. Keine
  Kachel ragt über den unteren Rand, keine schneidet Inhalt ab. Geprüft per Vorschaubild in
  1920×1080, 1280×720 und 1280×1024 in den Zuständen „16 online“, „24 online“, „ohne Spielerkarte
  und ohne Online-Liste“ und „Dienst nicht erreichbar“, jeweils mit dem längsten Spruch und Fakt.
  Sollwert in allen drei Auflösungen: 16 online in vier Reihen ohne „+N“; 24 online in vier Reihen
  mit 19 Avataren und „+5 weitere“. Je Bild gemessen: Abstände zwischen den Kacheln (gleich auf
  ±1 px), Unterkante der letzten Kachel (innerhalb des Fensters), Inhalt je Kachel nicht
  abgeschnitten, Zahl der Reihen.
- B17: **Ausfallsicher wie 001 (A7).** Ist der Dienst nicht erreichbar, lädt die Seite vollständig:
  technischer Kartenname, Fortschritt, Serverkachel, Hintergründe und Sprüche erscheinen;
  Spielerkarte, Online-Liste und Fakten fallen weg. Kein Fehlertext, kein leerer Kasten.
- B18: **Nur der Server meldet (wie 001, A10).** Zähler, Online-Liste, Karten- und Waffennamen
  nimmt der Dienst nur mit gültigem Meldeschlüssel an. Eine ungültige Meldung ändert gar nichts, auch
  nicht die Spielzeit, die in ihr steht.
- B19: **Kostenlos (wie 001, A11).** Bei zwei Spieleabenden je Woche mit 16 Spielern bleibt der
  Dienst deutlich in der Gratis-Stufe; auch ein Server, der rund um die Uhr voll ist, bleibt unter
  der Hälfte des Schreiblimits (Schätzung im Plan).
- B20: **Bestehendes läuft weiter.** Spielzeiten, Verlauf und Profile verhalten sich wie in 001.
  Ein Addon der Fassung 001 kann weiter an den neuen Dienst melden. Wird eine Meldung mit
  Zusatzdaten abgewiesen, kommt die Spielzeit trotzdem weiter an, auch über Stunden.
- B21: **Abnahme durch Leon** beim Verbinden mit dem lokalen Server.

## Grenzen

- Keine Rangliste und kein Vergleich mit anderen Spielern; Server-Fakten nennen keine Namen.
- Zähler und Strecke beginnen beim Rollout bei null.
- Fällt der Dienst aus, puffert das Addon die Spielzeit mit festen Obergrenzen. Zähler, Strecke
  und Minuten je Map behält es für höchstens drei Fehlversuche (etwa 15 Minuten) und verwirft sie
  dann samt allem, was inzwischen dazukam (Plan, Versuchszähler der Zusatzdaten). Eine
  Meldung, die der Dienst angenommen hat, deren Antwort aber nicht ankommt, kann doppelt zählen (wie
  001, Code-Review Befund 6); ebenso eine Meldung, die beim Mapwechsel noch unterwegs war.
- Weist der Dienst Zusatzdaten als ungültig ab (ein Fehler im Addon), verwirft das Addon sie mit
  einer Logzeile, statt es endlos neu zu versuchen. Die Spielzeit geht getrennt und ist davon nie
  betroffen.
- Der Spieler, der gerade lädt, steht nicht in der Online-Liste.

## Offene Punkte

- **Texte streichen oder ändern:** Leon kann Sprüche, Umrechnungen, Strecken und Fakten-Texte
  jederzeit streichen oder ändern; sie stehen in `site/config.js` und `site/lang.js`. Die fünf alten
  Sprüche bleiben, bis Leon etwas anderes sagt.
- **Testschalter für Bots:** Vorschlag im Plan („Prüfung“, `addon/`): ein Schalter in der
  Server-Config, der Bots nur für den Prüflauf mitzählt. Leon entscheidet.
