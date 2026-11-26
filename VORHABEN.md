# Casino-Simulator – Vorhaben

Diese Datei ist die Übersicht. Details stehen in den Dokumenten unter [`docs/`](docs/README.md).

## Ziel
Casinospiele im Schnelldurchlauf simulieren, um Einsatzstrategien anhand ihres Endergebnisses zu vergleichen. Außerdem sollen sich Spiele von Hand spielen lassen, um Strategien zu entwickeln und die Spiel-Logik zu prüfen. Die Spiel-Logik ist austauschbar, damit später weitere Spiele (z. B. Blackjack) ergänzt werden können.

## Phasen
- **Phase 1:** Roulette (europäisch und amerikanisch, 0/00 konfigurierbar), alle Wettarten des echten Roulettes, Simulation und manuelles Spielen
- **Phase 2:** Strategien als eigenes JavaScript dynamisch testbar machen, Debug-Modus mit festgelegtem Ergebnis
- **Phase 3:** Weitere Spiele, z. B. Blackjack

## Betriebsmodi
1. **Simulation:** Strategie läuft automatisch im Schnelldurchlauf, viele Läufe, Auswertung und Export.
2. **Manuell:** Der Nutzer setzt selbst Wetten und dreht selbst am Rad. Dient dem Strategie-Entwurf und dem Test der Spiel-Logik.
3. **Debug:** Das nächste Ergebnis wird fest vorgegeben (z. B. 31 statt Zufall). Nur für Testzwecke, im Export markiert.

## Anforderungen
- Statische Seite, lauffähig auf GitHub Pages, auf dem Handy bedienbar
- Spiel-Engine ist austauschbar (gleiches Interface für jedes Spiel)
- Mehrere Wetten pro Spin sind möglich, wie am echten Tisch
- Strategien werden separat definiert als JavaScript-Code im Browser eingegeben
- Strategien können gespeichert, heruntergeladen und wieder hochgeladen werden (`.js`- oder `.json`-Datei)
- Konfigurierbare Testparameter:
  - Spielvariante (europäisch 0 oder amerikanisch 0/00)
  - Startkapital, Basiseinsatz, Tischlimit
  - Lauf-Ende: variabel (siehe [SIMULATION.md](docs/SIMULATION.md))
  - Anzahl Läufe, Stop-Loss, Gewinnziel
  - Zufalls-Seed (für reproduzierbare Läufe)
  - gewählte Strategie
- Simulation läuft in einem Web Worker, mit Fortschrittsanzeige
- Auswertung: Endkontostand, Durchschnitt, Median, Pleite-Quote, maximaler Drawdown, Histogramm
- **CSV-Export** des Verlaufs einer Session

## Vorgeschlagene Struktur
```
/docs/                     Dokumentation (siehe docs/README.md)
/engine/
  games/roulette.js        Spiellogik, Wettarten, Varianten
  simulator.js             Lauf-Schleife, Ende-Bedingungen
  rng.js                   Zufallsgenerator mit Seed
  forced.js                Debug: festgelegte Ergebnisse
/strategies/
  flat.js, martingale.js, dalembert.js, fibonacci.js
  custom-example.js        Vorlage für eigene Strategien
/export/
  csv.js
/ui/                       Oberfläche (Simulation, Manuell, Strategie-Editor)
simulation.worker.js       Simulation im Hintergrund
```

## Entschieden
- **Sprache:** deutsche Oberfläche, englischer Code
- **Tests:** eigene Tests ohne externe Abhängigkeiten, kein Build-Schritt, siehe [ENTWICKLUNG.md](docs/ENTWICKLUNG.md)
- **CSV:** Standardformat (Komma, Punkt als Dezimaltrennzeichen, UTF-8), da die Auswertung über einen KI-Skill erfolgt. Siehe [EXPORT.md](docs/EXPORT.md)
