# Review 003 Wartemusik: Befunde und Behebung

Tests: `site/test/review.test.js` (Befunde 2 bis 8), `site/test/collect.test.js` (1), `site/test/page.test.js` (4). Vor der Korrektur waren 13 Tests rot, danach alle 146 grün.

1. **Kritisch, `scripts/collect-site.sh`:** kopierte `audio/` nicht, Pages lieferte keine OGG-Datei. Behoben: `cp -R "$src/audio" "$out/audio"`. Test `collect-site.sh delivers every music track` ruft das Skript per `bash` in `D:/Caches/runs/gmod_ttt_loadingscreen/collect-test` auf (sonst Temp-Ordner), prüft jede Datei aus `CONFIG.music.tracks`, löscht den Ordner; ohne bash übersprungen.
2. **Wichtig, Ladefehler:** `audio.onerror` wählt bei Zustand „an“ das nächste Stück. Scheitern alle Stücke nacheinander (Zähler, Rückstellung bei `playing`/`ended`/Klick), geht der Player auf „aus“, ohne die Wahl zu speichern; der nächste Klick versucht es neu. `play()` mit `NotAllowedError` (und anderen Fehlern) bleibt „blocked“, `NotSupportedError` und `AbortError` zählen nicht als blocked. Tests: `finding 2: ...` (6 Stück).
3. **Wichtig, Ende im Fade:** `onended` setzt immer `playing=false`; endet das Stück bei „aus“, merkt sich `ended` und das nächste Einschalten wählt ein neues Stück. Tests: `finding 3: a track ending during the fade-out ...` und `... after the fade-out ...`.
4. **Wichtig, Cache-Version:** alle Verweise in `index.html` auf `?v=003`. `page.test.js` prüft jetzt `?v=003` (vorher rot) und neu, dass alle `?v=` gleich sind (`finding 4`).
5. **Gering, `setVolume` im Fade:** der Fade liest das Ziel bei jedem Schritt aus `level`. Test `finding 5`.
6. **Gering, `?music=0`:** bei `forceOff` schreibt `toggle` nie in den Speicher. Test `finding 6`.
7. **Gering, `.brandtext`:** `padding-right: 2vw` in `style.css`. Test `finding 7`.
8. **Gering, Lizenz gegen CREDITS:** Test `finding 8` prüft je Stück Titel, Künstler und Lizenz gegen die Zeile in `CREDITS.md`. Der Test war schon grün (reine Erweiterung der Prüfung), nicht rot belegt.
9. **CREDITS, Bossa Nova:** Die Seite nennt als Autor (Author) nur Joth, Lizenz CC0. springyspringo ist ein Kommentator (Kommentar vom 08.11.2022 mit einem YouTube-Video), nicht Urheber und nicht Uploader. `CREDITS.md` und `config.js` stimmen bereits (Joth); keine Änderung.

## Gegenprobe (Orchestrator, 2026-12-12)

Neue Tests auf 7fde738 mit dem Code von ff92aca (core.js, app.js, index.html, style.css, collect-site.sh) in einer Wegwerfkopie: 13 rot von 146. Auf 7fde738: 146 gruen.
