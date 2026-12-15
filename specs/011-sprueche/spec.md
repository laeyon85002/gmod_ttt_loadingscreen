# Spec 011: Sprüche

**Branch**: `011-sprueche`
**Angelegt**: 2026-12-15
**Umfang**: Stufe S. Inhalt in einer Schicht (`site/config.js`), dazu Tests und Cache-Version. Kein Risikomerkmal.

## Ziel

Der Ladebildschirm zeigt mehr Sprüche. Die freigegebenen neuen Sprüche kommen in `sayings` in `site/config.js`.

## Quelle

`D:\Caches\runs\gmod_ttt_loadingscreen\texte\vorschlag.md`, Abschnitt „Sprüche“, wörtlich (de und en).
Übernommen sind die Nummern 4, 11, 17 bis 20 und 23 bis 85 (69 Sprüche). Nicht übernommen: 1 bis 3, 5 bis 10, 12 bis 16, 21, 22.

## Entscheidungen von Leon (2026-12-15)

- „Nur Sprüche die Rollen betreffen, die auch genutzt werden.“
- „Passt so, bau die Sprüche ein“

## Akzeptanzkriterien

- Gesamt 88 Sprüche: die vorhandenen 19 unverändert und vorn (Leons fünf alte zuerst), 69 neue hinten in Nummernreihenfolge.
- Jeder neue Spruch hat nichtleere Texte, de ungleich en.
- Keine doppelten de- oder en-Texte.
- Kein Spruch nennt eine gestrichene Rolle (Jester, Swapper, Infizierter, Nekromant, Spion, Drunk, Amnesiac, Vampir, Serienkiller, Medic, Survivalist, Sniffer, Pirat, Clown, Marker; englisch entsprechend), ganze Wörter, ohne Beachtung der Groß- und Kleinschreibung.
- Längengrenze je Spruch 105 Zeichen (vorher 100); ein neuer Spruch (Nr. 49 der Tabelle) hat 102 Zeichen und bleibt wörtlich.
- Cache-Version `?v=022`.
