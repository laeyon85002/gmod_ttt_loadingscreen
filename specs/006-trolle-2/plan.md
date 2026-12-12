# Plan Spec 006

Eine Schicht (Seite). Neue Logik nur als reine Funktionen in `site/core.js`, `app.js` verdrahtet.

- **Auswahl:** `Core.funPlan({steamid, steamIds, troll, fun, rnd})` ersetzt `trollPlan`. Normale: `regler`, `binaer` oder `wurf`. Getrollte: ein Knopf-Troll (`flucht`, `bestaetigung`, `ablauf`, `laden`, `captcha`, `falsch`) und ein Regler-Troll (`rutsch`, `wuerfel`, `umgekehrt`, `gummi`). Die Demo-Parameter laufen weiter durch `Core.trollForced` (nur mit `demo=1`).
- **Kein Abschalten:** `createMusicPlayer` bekommt `setFloor` (Untergrenze `troll.minGain` mal gedaempfte GMod-Lautstaerke), `setMuted` (nur fuer Ablauf-Stumm), `setReadOnly` (Musik laeuft erzwungen, nichts wird gespeichert, Ausschalten wirkungslos) und `next`.
- **Knopf-Trolle:** `Core.createButtonTroll(kind, o)` als Zustandsautomat mit Ansicht (`dialog`, `note`, `bar`); Bausteine `createConfirm`, `createExpiringMute`, `loadingPercent`, `createCaptcha`, `louder`.
- **Regler-Trolle:** `rubberBand`, `createReverse`, `diceValue(rnd, min)`, vorhanden `slideStep`.
- **Flucht:** `createFlee` aus 004 wird zur Bildschirm-Flucht umgebaut (`move(mouse, geo)`, `fleeTarget`); gesperrt sind Kartenname, Prozent, Ladebalken; 16 px Rand; 80 px Naehe.
- **Entfaellt:** `createEscape`, `troll.giveUpMs`, `#trollOut`, `isKeyboardClick`, `troll_out`.
- **Seite:** Dialog (`#trollDlg`) fuer Bestaetigung, Captcha und Ladebalken unter der Pille, Hinweis `#trollNote` in der Slogan-Zeile. Ausrichtung der Pille bleibt.
- **Texte:** `lang.js` mit Listen `confirm_questions` (mindestens 12) und `captcha_puzzles` (mindestens 8).
