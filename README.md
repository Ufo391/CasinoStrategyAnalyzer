# Casino-Simulator

Casinospiele im Schnelldurchlauf simulieren und Einsatzstrategien anhand ihres Endergebnisses vergleichen. Läuft komplett im Browser, auch auf dem Handy.

**Anwendung:** https://ufo391.github.io/CasinoStrategyAnalyzer/ · **Tests im Browser:** https://ufo391.github.io/CasinoStrategyAnalyzer/tests/

## Funktionen
Die Bereiche oben heißen **Play → Simulator → Optimizer → Plan**.

- **Play:** Selbst am Tisch setzen und drehen, mit allen Wettarten des echten Roulettes (europäisch 0, amerikanisch 0/00, La Partage, En Prison). Tischeinstellungen oben, alle Spins seitenweise in derselben Tabelle wie im Simulator.
- **Simulator:** Strategie spielt viele Läufe im Hintergrund (Web Worker), mit Fortschritt, Auswertung, Histogramm, Vergleich und CSV-Export. Reproduzierbar über einen Seed. Kennzahl-Kacheln lassen sich ein- und ausblenden.
- **Optimizer:** Probiert Kombinationen von Strategie- und Tischparametern (z. B. Basiseinsatz, Tischlimit, Startkapital, Sonderregel) aus und zeigt, unter welchen Bedingungen ein Ziel am besten und am schlechtesten erreicht wird. Ziele wie „möglichst viele Spins in möglichst vielen Läufen“ oder „hoher Peak in möglichst vielen Läufen“, dazu Bedingungen wie „Pleite-Quote höchstens 30 %“. Die besten und schlechtesten Versuche werden mit neuem Seed bestätigt.
- **Plan:** Strategien als JavaScript im Browser schreiben (Editor mit Syntax-Hervorhebung und Falten wie in VS Code), prüfen, speichern, als `.js` oder `.json` herunter- und wieder hochladen. Jede Strategie lässt sich aktiv oder inaktiv schalten; nur aktive stehen im Simulator und Optimizer zur Auswahl. Mitgeliefert: Flat, Martingale, Grand Martingale, D'Alembert, Contra-D'Alembert, Fibonacci, Trinity, Infinity (Trinity für jedes Feld von 1:1 bis 35:1), Dutzend-Progression, Dutzend-Martingale, Zwei Dutzende, Romanovsky, Paroli, 1-3-2-6, Labouchère, Oscar's Grind, James Bond und eine Vorlage. Ein Vergleich mit gleichen Einstellungen steht in [docs/STRATEGIEN.md](docs/STRATEGIEN.md).
- **Tischlimits wie im Casino:** Minimum und Maximum je Feldtyp (35:1 Plein bis 1:1 einfache Chancen) und für den Gesamteinsatz je Spin, mit eigenen Limit-Presets und drei Vorlagen (Online-Tisch 0,10 €, Spielbank 2 €, Las-Vegas-Tisch 10 €). Gilt in Simulator und Play; alle mitgelieferten Strategien halten sich daran. Regeln in [docs/SPIELE.md](docs/SPIELE.md#tischlimits).
- **Presets:** „Spiel und Tisch“ (Variante, Sonderregel, Startkapital, Basiseinsatz, Tischlimits) unter einem Namen speichern und in Simulator oder Play laden.
- **Fortschritt im Menü:** Die Beschriftung „Simulator“ bzw. „Optimizer“ füllt sich während einer Berechnung gold, auch sichtbar beim Spielen in Play.
- **Einzellauf:** Kontostand eines beliebigen Laufs als Chart über die Spins, alle Spins seitenweise.
- **Fortsetzen:** Läufe, die nicht pleite sind, mit denselben Einstellungen weiterspielen, bis keiner mehr Geld hat.
- **Sessions laden:** Jede Simulation aus dem Vergleich wieder anzeigen, mit allen Charts und Auswertungen, und weiter fortsetzen.
- **Einstellungen:** Mehrere YouTube-Links für Hintergrundmusik (einer aktiv), Soundeffekte (Jeton setzen/entfernen, Gewinn, Verlust, Start, Abbruch, Fertig), eigene Jetons mit Aktiv-Schalter, Schalter für Debug-Funktionen.
- **Debug (nur mit Schalter in den Einstellungen):** Nächste Ergebnisse vorgeben, z. B. `31, 0, 00`, um Gewinn- und Grenzfälle gezielt zu prüfen.

## Lokal starten
```sh
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

## Tests
```sh
node tests/run.mjs
```

## Strategie per Claude umsetzen lassen
Der Projekt-Skill `.claude/skills/strategie-implementieren/` setzt in Claude Code eine beschriebene Strategie um, prüft sie und ergänzt einen Test. Beispiel: „Implementiere mir Paroli mit drei Gewinnen auf Rot.“

## Dokumentation
Übersicht in [VORHABEN.md](VORHABEN.md), Details in [docs/](docs/README.md).
