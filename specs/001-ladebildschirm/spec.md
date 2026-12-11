# Spec 001: Eigener Ladebildschirm für SuperSport1988

**Branch**: `001-ladebildschirm`
**Angelegt**: 2026-12-11
**Umfang**: Stufe L. Geschätzt 700 bis 900 Zeilen in drei Teilen (Webseite, Dienst, Server-Addon)
plus Tests. Risikomerkmale: Veröffentlichung (öffentliche Seite, öffentlicher Dienst), eigenes
Protokoll zwischen Server und Dienst, zwei Geheimnisse (Steam-Schlüssel, Meldeschlüssel), neue
Schreibstelle (Spielzeiten).
**Auslöser**: Der Ladebildschirm des Servers kommt von gmod-lsm.com (`sv_loadingurl` in
`gmod_ttt_devsetup/server/cfg/server.cfg`). Leon will einen eigenen, den er selbst gestaltet und
der nicht von einem fremden Anbieter abhängt.

## Was und warum

Wer sich mit dem Server verbindet, sieht während des Ladens eine Seite, die zum Server passt: wohin
es geht (Map), wie weit das Laden ist, wer man selbst auf diesem Server ist und wer das Team ist,
dazu die Hausregeln. Der alte Bildschirm zeigt fast dasselbe, aber ohne Map und ohne echten
Fortschritt, und er hängt an einem fremden Dienst.

Leon hat am 2026-12-11 entschieden:

- **Hosting:** neues öffentliches Repo `gmod_ttt_loadingscreen`, Seite über GitHub Pages.
- **Spielerdaten dynamisch, aber kostenlos:** Avatar und Name aus Steam, Spielzeit auf diesem
  Server als Verlauf. Dafür ein kostenloser Dienst bei Cloudflare und ein kleines Server-Addon, das
  Spielzeiten meldet. Konto und Steam-Schlüssel legt Leon selbst an.
- **Gestaltung:** Mockup B „Map-Bühne“ (`mockups/b-map-buehne.html`): Mapname und Fortschritt groß
  links über einem Bild der Map, rechts Server, Spielerkarte mit Verlauf, Team und wechselnde Regeln.
- **Sprache:** nach der Spielsprache des Clients, Deutsch für deutsche Clients, sonst Englisch.
- **Team dynamisch aus ULX** (Nachtrag 2026-12-11): Wer in ULX eine Team-Gruppe hat, erscheint mit
  aktuellem Steam-Namen und Avatar; die Gruppe bestimmt die Rolle.
- **Hintergrund:** rotierende, cineastische GMod-Bilder aus Leons Sammlung
  (`Pictures\Saved Pictures\GMod Loading Screen`), statt eines Bildes je Map. Logo ist
  `supersport1988_icon.jpg` aus demselben Ordner.
- **Spielzeiten öffentlich lesbar** wie beim alten Anbieter (wer die SteamID64 kennt).

Verworfen:

- Bild-Host-Repo mit Pages: mischt Bilder und Webseite, keine eigene Spec.
- Nur lokal vom PC: erreicht nur das Heimnetz und nur, solange der PC läuft.
- Ohne Steam-Daten: Leon will die dynamischen Teile behalten.
- Mockup A (nah am alten) und C (Rollenfarben, Runden je Rolle).

## Inhalt der Seite

- **Map-Bühne:** Name der geladenen Map, Spielmodus, Zahl der Plätze, Servername. Dahinter wechseln
  die Hintergrundbilder mit weicher Überblendung.
- **Fortschritt:** Prozent, Balken, Statuszeile von GMod und die gerade geladene Datei.
- **Server:** Name und Slogan „Mislead, confuse, survive - or plainly spectacularly fail at the
  attempt.“ (bleibt in beiden Sprachen Englisch).
- **Spielerkarte:** Avatar und Name aus Steam, gesamte Spielzeit auf dem Server, wann zuletzt da,
  Verlauf der Spielzeit je Tag über die letzten 4 Wochen. Neue Spieler sehen statt des Verlaufs
  einen Willkommenssatz.
- **Team:** alle Spieler mit Team-Gruppe in ULX (heute superadmin und admin), mit Rolle nach Gruppe
  (superadmin = Gründer/Founder), Name und Avatar aus Steam.
- **Regeln:** die fünf Regeln des alten Bildschirms, eine nach der anderen, mit Punkten für die
  Stelle. Die Regeln bleiben im englischen Wortlaut.

## Abnahme

- A1: **Seite erscheint im Spiel.** Beim Verbinden mit dem lokalen Server zeigt GMod die neue Seite,
  nicht mehr gmod-lsm.com.
- A2: **Echter Fortschritt.** Balken und Prozent folgen den Dateien, die GMod meldet. Die Statuszeile
  zeigt GMods Text, darunter die aktuelle Datei. Ohne Downloads steht der Balken nicht bei 0 %,
  sondern folgt den Status-Schritten.
- A3: **Map und Server.** Mapname, Spielmodus und Plätze stimmen mit dem Server überein.
- A4: **Spielerkarte.** Avatar und Name des verbindenden Spielers erscheinen. Spielzeit und Verlauf
  stimmen mit den Meldungen des Server-Addons überein (Test mit bekannten Daten).
- A5: **Team.** Wer in ULX superadmin oder admin ist, erscheint mit Avatar, aktuellem Steam-Namen
  und Rolle. Ändert sich eine Gruppe in ULX, zeigt die Seite das nach dem nächsten Serverstart.
- A6: **Sprache.** Ein Client mit Deutsch sieht deutsche Texte, einer mit Englisch englische. Kein
  Text erscheint als Schlüssel oder leer.
- A7: **Ausfallsicher.** Ist der Dienst nicht erreichbar oder langsam, lädt die Seite trotzdem
  vollständig: Map, Fortschritt, Server, Hintergründe und Regeln erscheinen; Spielerkarte, Verlauf
  und Team fallen weg. Kein Fehlertext, kein leerer Kasten. Fehlt nur ein Avatar, stehen Initialen.
- A8: **Hintergründe.** Die Bilder wechseln etwa alle 8 s mit Überblendung; das erste Bild steht
  sofort, ohne schwarzen Moment.
- A9: **Geheimnisse bleiben geheim.** Steam-Schlüssel und Meldeschlüssel stehen in keinem Repo,
  in keiner Seite, in keiner Antwort des Dienstes und in keinem ConVar, den Clients sehen.
- A10: **Nur der Server meldet.** Spielzeiten nimmt der Dienst nur mit gültigem Meldeschlüssel an.
  Eine Meldung ohne oder mit falschem Schlüssel ändert nichts.
- A11: **Kostenlos.** Dienst und Seite bleiben bei üblicher Last (zwei Spieleabende je Woche, bis 16
  Spieler, dazu Test-Starts) in den Gratis-Stufen. Der Dienst fragt Steam je Spieler höchstens
  einmal je Stunde ab.
- A12: **Abnahme durch Leon** beim Verbinden mit dem lokalen Server.

## Grenzen

- Kein Ton und keine Musik.
- Keine Anzeige der aktuellen Spielerzahl (GMod gibt der Seite nur die Zahl der Plätze).
- Spielzeiten sind für jeden lesbar, der die SteamID64 kennt, wie beim alten Anbieter. Leon kann das
  im Plan-Review kippen.
- Der gemietete Server bekommt die neue URL erst, wenn Leon das will (eigener Schritt).

- Die Hintergrundbilder sind Fan-Motive aus Leons Sammlung; Leon verantwortet ihre Nutzung im
  öffentlichen Repo.
