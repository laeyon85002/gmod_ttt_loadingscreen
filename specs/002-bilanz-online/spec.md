# Spec 002: Rundenbilanz, Online-Liste und Kartennamen

**Branch**: `002-bilanz-online`
**Angelegt**: 2026-12-12
**Umfang**: Stufe L. Geschätzt etwa 1 200 Zeilen in drei Teilen (Seite, Dienst, Server-Addon), davon
etwa 450 Tests. Risikomerkmale: neues Meldeformat am Ingest (drei neue Felder), neue Schreibstellen
in D1 (Runden, Online-Liste, Kartennamen), neue öffentliche Endpunkte.
**Auslöser**: Leon hat am 2026-12-12 das Mockup B2 „Rundenbilanz und Online-Liste“
(`mockups/b2-bilanz-online.html`) gewählt. Es baut auf Spec 001 auf und ersetzt deren Team-Karte und
Regel-Karte.

## Was und warum

Wer lädt, soll sehen, wohin es geht und wer schon da ist. Die Map steht heute nur mit ihrem
technischen Namen da („ttt_talsperre“), obwohl Enhanced Map Vote für fast alle Maps einen lesbaren
Namen kennt. Die Spielerkarte zeigt nur Spielzeit; spannender ist, wie man auf diesem Server
abschneidet. Die Team-Karte zeigt immer dieselben drei Admins; nützlicher ist, wer gerade spielt,
mit dem Team darin markiert. Die Regel-Karte mit Punkten wirkt wie eine Präsentation; Sprüche im
Wechsel passen besser zur Wartezeit.

## Leons Entscheidungen (2026-12-12)

1. **Hauptbereich:** Die Meta-Zeile unter dem Kartennamen (Modus, Plätze, Server) entfällt.
   „Modus TTT2 | Plätze 16“ steht oben in der Serverkachel rechts, mit senkrechtem Trennstrich.
2. **Kartenname:** Groß steht der Anzeigename aus Enhanced Map Vote, dahinter klein in Klammern der
   technische Name („Talsperre (ttt_talsperre)“). Ohne Anzeigenamen steht nur der technische Name,
   ohne Klammer. Quelle ist `garrysmod/data/enhancedmapvote/maps.json` des Servers. Das Server-Addon
   meldet die Namen beim Serverstart an den Dienst, die Seite fragt den Namen zur aktuellen Map ab.
3. **Spielerkarte mit Rundenbilanz** wie im Mockup: Runden je Rolle (Unschuldiger, Traitor,
   Detektiv) mit „X gewonnen“ und die Siegquote des eigenen Teams. Das Addon meldet am Rundenende je
   Spieler Rolle und Team und das Ergebnis der Runde.
4. **„Gerade auf dem Server“** mit Avataren, Namen und „7 / 16“. Teammitglieder sind lila
   umrandet. Die eigene Team-Karte entfällt. Das Addon meldet, wer da ist; Name und Avatar kommen
   über den vorhandenen Profil-Weg aus Steam.
5. **Untere Kachel:** Sprüche im Wechsel, zufällige Reihenfolge, ohne Punkte-Leiste. Leons fünf
   alte Insider-Sprüche bleiben wörtlich, dazu die 14 neuen aus dem Mockup, je mit englischer
   Fassung.
6. **Datenschutz wie 001:** Spielzeiten und Rundenbilanzen sind für jeden lesbar, der die SteamID64
   kennt.

## Festlegungen in dieser Spec

Diese Punkte hat Leon nicht ausdrücklich entschieden; sie folgen aus seinen Entscheidungen und
stehen hier, damit er sie kippen kann.

- **Rollen zuordnen:** TTT2 kennt viele Rollen. Gezählt wird nach der **Basisrolle** am
  Rundenende: alles mit Basisrolle Unschuldiger zählt als Unschuldiger (z. B. Survivalist), alles mit
  Basisrolle Traitor als Traitor (z. B. Hitman), alles mit Basisrolle Detektiv als Detektiv (z. B.
  Sniffer).
- **Gewonnen** hat ein Spieler, wenn sein **Team am Rundenende** das Siegerteam ist. Ablauf der Zeit
  zählt als Sieg der Unschuldigen (so meldet es TTT2: „traitors lose“). Endet die Runde ohne Sieger
  (alle tot), hat niemand gewonnen.
- **Neutrale Rollen** (Jester, Serienmörder, Infizierter und andere mit eigener Basisrolle) werden
  als „Sonstige“ gespeichert, aber nicht angezeigt und nicht in die Siegquote gerechnet. So ergeben
  die drei Kacheln zusammen genau die Zahl „gespielt“. Eine vierte Kachel ist später ohne neue
  Meldung möglich.
- **Gezählt wird** nur, wer am Rundenende auf dem Server ist und in dieser Runde eine Rolle hatte.
  Wer mitten in der Runde geht, verliert diese Runde nicht und gewinnt sie nicht. Bots zählen nie.
- **Online** ist ein Mensch vom ersten Spawn bis zum Verlassen, wie bei der Spielzeit. Wer gerade
  lädt, steht noch nicht in der Liste; der Ladende sieht sich selbst also nicht. Bots erscheinen
  nicht, auch nicht in der Zahl.
- **Die Online-Liste zeigt keine SteamID**, nur Name, Avatar und die Team-Markierung. Wer gerade da
  ist, sieht man ohnehin im Server-Browser; die ID braucht die Seite dafür nicht.
- **Sprüche wechseln alle 6 s** (Mockup: 3,5 s). Die neuen Sprüche sind länger als die alten Regeln
  und lassen sich in 3,5 s nicht in Ruhe lesen.
- **Zwei neue Sprüche sind beim Gegenlesen geglättet** (Regel „ganze Sätze“ aus
  `TTT2\Addons\CLAUDE.md`): „Der am lautesten …“ wird „Wer am lautesten …“, „Lila-schwarzes
  Schachbrett …“ bekommt den Artikel „Ein“. „Gmod“ wird „GMod“.

Verworfen:

- **Kategorie nach Team statt nach Basisrolle:** Ein Detektiv ist im Team der Unschuldigen und
  verschwände dann in deren Kachel. Das Mockup zeigt den Detektiv aber eigens.
- **Rundenlogik im Addon:** Das Addon hat keine Lua-Laufzeit für Tests. Es meldet deshalb nur rohe
  Fakten (Ergebnis, Basisrolle, Team); Zuordnung und Sieg rechnet der Dienst in seinem getesteten
  Kern.
- **Join und Leave einzeln melden:** Jede Meldung wäre ein Schreibvorgang, und bei jedem Mapwechsel
  verließen und beträten alle den Server. Stattdessen meldet das Addon die ganze Liste, gebündelt,
  und der Dienst schreibt nur die Unterschiede.
- **Spieler, die gerade laden, mit anzeigen:** bräuchte eigene Ereignisse für den Verbindungsaufbau
  und brächte bei jedem Mapwechsel ein volles Kommen und Gehen.

## Inhalt der Seite (Änderungen gegenüber 001)

- **Map-Bühne:** Kartenname nach Entscheidung 2. Keine Meta-Zeile mehr.
- **Serverkachel:** oben rechts „Modus TTT2 | Plätze 16“, darunter Servername und Slogan wie
  bisher.
- **Spielerkarte:** wie bisher, darunter drei Kacheln (Unschuldiger grün, Traitor rot, Detektiv
  blau) mit Rundenzahl und „X gewonnen“, darunter „Dein Team gewinnt 58 % deiner Runden
  (48 gespielt)“ mit Balken. Wer noch keine Runde gespielt hat, sieht die Kacheln nicht.
- **Gerade auf dem Server:** Überschrift mit „7 / 16“, Avatare mit Namen, fünf je Reihe,
  Teammitglieder lila umrandet, darunter die Legende „Team“. Team zuerst, sonst nach Namen.
- **Team-Karte:** entfällt.
- **Spruch-Kachel:** ein Spruch mit Anführungszeichen, weiche Überblendung, keine Überschrift „Regel
  n von m“, keine Punkte.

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
  „Talsperre“, daneben klein „(ttt_talsperre)“.
- B2: **Kartenname ohne Anzeigenamen.** Hat die Map in `maps.json` keinen Anzeigenamen, steht nur
  der technische Name, ohne Klammer. Gleicht der Anzeigename dem technischen Namen (ohne Groß und
  Klein), ebenso.
- B3: **Namen kommen vom Server.** Ändert Leon im Enhanced-Map-Vote-Menü einen Anzeigenamen, zeigt
  die Seite ihn nach dem nächsten Mapwechsel oder Serverstart. Löscht er ihn, verschwindet er dort
  ebenso.
- B4: **Serverkachel.** Oben rechts steht „Modus TTT2 | Plätze 16“ (Englisch „Mode TTT2 | Slots
  16“) mit senkrechtem Strich. Unter dem Kartennamen steht keine Meta-Zeile mehr.
- B5: **Rundenbilanz.** Nach Runden mit bekannten Rollen und Ergebnissen zeigen die drei Kacheln je
  Rolle die gespielten und gewonnenen Runden, und die Siegquote ist gewonnen geteilt durch gespielt
  über diese drei Rollen, gerundet auf ganze Prozent. Survivalist zählt als Unschuldiger, Hitman als
  Traitor, Sniffer als Detektiv; Jester erscheint nirgends.
- B6: **Sieg nach Team.** Ein Detektiv gewinnt, wenn die Unschuldigen gewinnen. Läuft die Zeit ab,
  gewinnen die Unschuldigen. Endet die Runde ohne Sieger, gewinnt niemand.
- B7: **Neue Spieler.** Wer noch keine gezählte Runde hat, sieht Spielzeit und Willkommenssatz wie in
  001, aber keine Kacheln und keine Siegquote.
- B8: **Gerade auf dem Server.** Wer auf dem Server gespawnt ist, erscheint innerhalb von etwa 30 s
  mit Avatar und Steam-Namen; wer geht, verschwindet ebenso. Die Zahl lautet „<Menschen> /
  <Plätze>“. Mitglieder der Team-Gruppen aus ULX sind lila umrandet. Bots erscheinen nicht.
- B9: **Mapwechsel ohne Flackern.** Während eines Mapwechsels bleibt die Liste stehen, statt kurz
  leer zu werden.
- B10: **Veraltete Liste verschwindet.** Stürzt der Server ab oder wird beendet, zeigt die Seite nach
  spätestens 15 Minuten keine Online-Liste mehr.
- B11: **Leere Liste ohne Kasten.** Ist niemand da oder der Dienst nicht erreichbar, entfällt die
  Karte ganz.
- B12: **Sprüche.** Die Kachel zeigt die 19 Sprüche in zufälliger Reihenfolge, jeden einmal, bevor
  einer wiederkommt, nie zweimal direkt hintereinander. Kein „Regel n von m“, keine Punkte. Ein
  englischer Client sieht die englischen Fassungen, die fünf alten Sprüche stehen in beiden Sprachen
  gleich.
- B13: **Team-Karte weg.** Die Seite hat keine eigene Team-Karte mehr.
- B14: **Ausfallsicher wie 001 (A7).** Ist der Dienst nicht erreichbar, lädt die Seite vollständig:
  technischer Kartenname, Fortschritt, Serverkachel, Hintergründe und Sprüche erscheinen;
  Spielerkarte und Online-Liste fallen weg. Kein Fehlertext, kein leerer Kasten.
- B15: **Nur der Server meldet (wie 001, A10).** Runden, Online-Liste und Kartennamen nimmt der
  Dienst nur mit gültigem Meldeschlüssel an. Eine ungültige Meldung ändert gar nichts, auch nicht
  die Spielzeit, die in ihr steht.
- B16: **Kostenlos (wie 001, A11).** Bei zwei Spieleabenden je Woche mit 16 Spielern bleibt der
  Dienst deutlich in der Gratis-Stufe; auch ein Server, der rund um die Uhr voll ist, bleibt unter
  der Hälfte des Schreiblimits (Schätzung im Plan).
- B17: **Bestehendes läuft weiter.** Spielzeiten, Verlauf und Profile verhalten sich wie in 001.
  Ein Addon der Fassung 001 kann weiter an den neuen Dienst melden.
- B18: **Abnahme durch Leon** beim Verbinden mit dem lokalen Server.

## Grenzen

- Keine Rangliste und kein Vergleich mit anderen Spielern.
- Keine Bilanz je Untergruppe (Survivalist, Hitman und so weiter), nur nach Basisrolle.
- Runden vor dem Rollout zählen nicht; die Bilanz beginnt bei null.
- Wer eine Runde zu Ende spielt, während der Dienst ausfällt, verliert sie nicht: Das Addon puffert
  wie bei der Spielzeit. Eine Meldung, die der Dienst angenommen hat, deren Antwort aber nicht
  ankommt, kann doppelt zählen (wie 001, Code-Review Befund 6).
- Der Spieler, der gerade lädt, steht nicht in der Online-Liste.

## Offene Punkte

- **Sprüche streichen:** Leon kann einzelne Sprüche jederzeit streichen oder ändern; sie stehen in
  `site/config.js`. Die fünf alten bleiben, bis Leon etwas anderes sagt.
- **Testrunden:** Ob Runden mit Bots auf dem lokalen Testserver zählen sollen, siehe Plan,
  „Mindestzahl Menschen“. Vorgabe: Eine Runde zählt erst ab zwei Menschen mit Rolle.
- **Vierte Kachel für Neutrale:** gespeichert, nicht angezeigt; auf Wunsch eigene Spec.
