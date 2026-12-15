# Spec 012: Ein Spruch je Ladevorgang

**Branch**: `012-ein-spruch`
**Angelegt**: 2026-12-15
**Umfang**: Stufe S. `site/app.js` und `site/config.js`, dazu Tests und Cache-Version. Kein Risikomerkmal.

## Ziel

Leon 2026-12-15: „Pro Ladevorgang nur einen Spruch. Das Laden laggt eh schon.“
Unten rechts (`#saying`) steht pro Laden genau ein zufälliger Spruch, im Fakten-Feld (`#fact`) ein zufälliger Fakt.
Kein periodischer Wechsel mehr, also auch kein Timer und keine Überblendung.

## Akzeptanzkriterien

- `makeRotator` in `site/app.js` startet kein `setInterval`; der Text ändert sich ohne `set()` nicht.
- `set()` zeigt weiter einen Text aus der neuen Liste, wenn neue Daten eintreffen (Spieler-Fakten, Online-Daten). `pin()` bleibt unverändert.
- `sayingMs`, `factMs` und `fadeTextMs` sind aus `site/config.js` entfernt, ebenso die Überblendung (`.out`-Regel für Spruch und Fakt in `style.css`).
- Cache-Version `?v=023`.

## Verworfen

- Fünf Zeitfakten je Laden: Leon wählte Spruch und Fakt beide fest.
