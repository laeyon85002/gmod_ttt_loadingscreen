# gmod_ttt_loadingscreen (öffentlich)

Eigener Ladebildschirm des TTT2-Servers SuperSport1988, ersetzt gmod-lsm.com. Drei Teile:

- `site/` statische Seite (GitHub Pages), eingebunden per `sv_loadingurl`.
- `worker/` Cloudflare Worker mit D1: Steam-Profile (Avatar, Name), Spielzeiten, Map-Bilder.
- `addon/` Server-Addon, meldet Spielzeiten und Map→Workshop-ID an den Worker.

Spec und Plan: `specs/001-ladebildschirm/`. Mockups: `mockups/` (gewählt: B).

## Regeln

- **Öffentliches Repo:** Nie Steam-Schlüssel, Meldeschlüssel, GSLT oder Server-Pfade mit Nutzerdaten
  committen. Geheimnisse liegen nur als Worker-Secret und in `garrysmod/data/loadingscreen/config.json`
  des Servers. Beides setzt Leon selbst (`wrangler secret put`, `scripts/New-IngestToken.ps1`).
- `site/*.js` in ES5-Syntax (GMod-Ladebildschirm: CEF 86, teils Awesomium).
- Worker hexagonal: `src/core/` ohne I/O und Uhr, Adapter in `src/adapters/`; Abdeckung Kern ≥ 95 %,
  gesamt ≥ 80 %.
- Push, Pages-Freigabe und Deploy nur mit Leons OK.
- `startserver.bat` nie ausgeben (GSLT-Token).

## Befehle

- Seite testen: `node --test site/test`
- Worker testen: `cd worker; node --test --experimental-test-coverage test`
- Vorschau: `python -m http.server 8765 --bind 127.0.0.1 -d site`, dann `http://127.0.0.1:8765/?demo=1`
