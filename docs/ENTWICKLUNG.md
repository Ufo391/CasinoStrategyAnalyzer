# Entwicklung

## Setup
- Kein Build-Schritt. Dateien werden direkt im Browser geladen.
- Lokal starten: `index.html` über einen einfachen statischen Server öffnen (Web Worker laden nicht über `file://`).
- Beispiel: `python3 -m http.server 8000` im Projektordner, dann `http://localhost:8000`.

## Deployment
- GitHub Pages, Quelle: Branch `main`, Ordner `/ (root)`.
- Repo muss öffentlich sein oder einen bezahlten GitHub-Plan haben.

## Tests
- Eigener minimaler Test-Runner im Ordner `tests/`, ohne externe Abhängigkeiten.
- Ausführung in Node: `node tests/run.mjs`. Im Browser: `tests/index.html` öffnen.
- Keine `package.json`-Abhängigkeiten und kein Build-Schritt, damit GitHub Pages unverändert ausliefert.
- Der Ordner `tests/` wird mitveröffentlicht. Er enthält nur JavaScript-Dateien und stört die Seite nicht. Sensible Daten gehören nicht hinein.
- Tests laufen vor jedem Commit, der Engine oder Export betrifft.
- Pflichtfälle:
  - Jede Wettart mit festem Ergebnis, Gewinn und Verlust
  - Auszahlungen gegen die Tabelle in [SPIELE.md](SPIELE.md)
  - europäisch und amerikanisch, inklusive 0 und 00
  - Ende-Bedingungen einzeln und kombiniert
  - Gleicher Seed ergibt identische Läufe
  - CSV-Format gegen [EXPORT.md](EXPORT.md)
- Testfälle nutzen die Debug-Funktion (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).

## Konventionen
- Code auf Englisch, Oberfläche auf Deutsch.
- Engine ohne DOM-Zugriff.
- Jede Spielregel ist im Code und in [SPIELE.md](SPIELE.md) gleich benannt.
- Änderungen an Schnittstellen aktualisieren die Dokumentation im selben Commit.

## Roadmap
1. Engine Roulette mit allen Wettarten und Tests
2. Simulation mit Ende-Bedingungen und Seed
3. Manueller Modus und Debug-Modus
4. Strategie-Editor, Upload und Download
5. CSV-Export
6. Auswertung und Histogramm
7. Blackjack

## Entschiedene Punkte
- Oberfläche auf Deutsch, Code auf Englisch.
- Tests ohne externes Framework, siehe oben.
- CSV im Standardformat, Auswertung über einen KI-Skill.
