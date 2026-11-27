# Entwicklung

## Setup
- Kein Build-Schritt. Dateien werden direkt im Browser geladen (ES-Module).
- Lokal starten: `index.html` über einen einfachen statischen Server öffnen (Web Worker und Module laden nicht über `file://`).
- Beispiel: `python3 -m http.server 8000` im Projektordner, dann `http://localhost:8000`.
- Unterstützte Browser: aktuelle Versionen von Chrome, Edge, Firefox und Safari (Modul-Worker nötig).

## Projektstruktur
```
index.html                 Seite mit den Bereichen Simulation, Optimierung, Manuell, Strategien, Einstellungen, Hilfe
simulation.worker.js       Simulation und Strategie-Prüfung im Hintergrund
engine/
  games/roulette.js        Spiellogik, Wettarten, Varianten, Sonderregeln
  games/index.js           Verzeichnis der Spiele
  rng.js                   Zufallsgenerator mit Seed
  forced.js                Debug: festgelegte Ergebnisse
  session.js               Tisch-Session: Limits, Guthaben, Abrechnung
  simulator.js             Lauf-Schleife, Ende-Bedingungen
  stats.js                 Auswertung, Histogramm, Verteilung der Endstände
  optimizer.js             Optimierung: Kennzahlen, Kombinationen, Rangfolge, Einfluss
  strategy-loader.js       Laden und Prüfen von Strategie-Code
strategies/                flat, martingale, grand-martingale, dalembert, contra-dalembert, fibonacci, trinity,
                           dutzend-progression, dutzend-martingale, zwei-dutzende, romanovsky, paroli, 1-3-2-6,
                           labouchere, oscars-grind, james-bond, custom-example, index.js
export/csv.js              CSV-Export
ui/                        Oberfläche (app, simulation, session-store, optimizer, tabs, manual, table, chips, chip-store,
                           chip-picker, editor, code-editor, strategies, histogram, linechart, settings, settings-store,
                           music, youtube-url, sound, dom, storage, styles.css)
tests/                     Test-Runner (run.mjs, index.html, harness.js) und Tests (*.test.js)
vendor/codemirror.js       CodeMirror 6, gebündelt (Code-Editor), Lizenz in vendor/codemirror.LICENSE.txt
tools/codemirror/          Bauanleitung für vendor/codemirror.js (package.json, entry.js, build.mjs)
tools/bench.mjs            Durchsatz der Engine messen (siehe PERFORMANCE.md)
tools/trinity-allgemein.mjs Trinity für jedes Feld: Einsatzplan, Risiko, Vergleich (siehe TRINITY_ALLGEMEIN.md)
docs/                      Dokumentation
.claude/skills/            Projekt-Skill „strategie-implementieren“ für Claude Code
.nojekyll                  GitHub Pages liefert die Dateien unverändert aus
```

## Deployment
- GitHub Pages, Quelle: Branch `main`, Ordner `/ (root)`.
- Während der Entwicklung liefert Pages den Arbeits-Branch aus (Settings → Pages → Deploy from a branch). Nach dem Merge wird die Quelle auf `main` umgestellt.
- Adresse: `https://ufo391.github.io/CasinoStrategyAnalyzer/`, Tests unter `…/tests/`.
- Repo muss öffentlich sein oder einen bezahlten GitHub-Plan haben.
- Die Datei `.nojekyll` verhindert, dass Pages die Dateien mit Jekyll verarbeitet.

## Code-Editor (CodeMirror) aktualisieren
Die App hat keinen Build-Schritt. Nur der Code-Editor nutzt eine fremde Bibliothek: CodeMirror 6, als eine fertig gebündelte Datei `vendor/codemirror.js` im Repo (MIT-Lizenz, `vendor/codemirror.LICENSE.txt`). Zum Aktualisieren:

```sh
cd tools/codemirror
npm install          # Versionen stehen fest in package.json / package-lock.json
npm run build        # schreibt ../../vendor/codemirror.js
```

Welche Teile von CodeMirror gebündelt werden, steht in `tools/codemirror/entry.js`. `node_modules` wird nicht eingecheckt.

## Tests
- Eigener minimaler Test-Runner im Ordner `tests/`, ohne externe Abhängigkeiten.
- Ausführung in Node (ab Version 18): `node tests/run.mjs`. Nur bestimmte Tests: `node tests/run.mjs Martingale` (Filter auf den Testnamen).
- Im Browser: `tests/index.html` öffnen. Es laufen dieselben Tests.
- Keine `package.json`-Abhängigkeiten und kein Build-Schritt, damit GitHub Pages unverändert ausliefert.
- Der Ordner `tests/` wird mitveröffentlicht. Er enthält nur JavaScript- und HTML-Dateien und stört die Seite nicht. Sensible Daten gehören nicht hinein.
- Tests laufen vor jedem Commit, der Engine oder Export betrifft.
- Pflichtfälle und wo sie stehen:

| Pflichtfall | Datei |
|---|---|
| Jede Wettart mit festem Ergebnis, Gewinn und Verlust | `roulette.test.js` |
| Auszahlungen gegen die Tabelle in [SPIELE.md](SPIELE.md) | `docs.test.js` (liest SPIELE.md) |
| europäisch und amerikanisch, inklusive 0 und 00, alle gültigen Felder, exakter Hausvorteil | `roulette.test.js` |
| La Partage und En Prison | `roulette.test.js` |
| Tischlimit, Guthaben, Debug-Warteschlange | `session.test.js` |
| Ende-Bedingungen einzeln und kombiniert | `simulator.test.js` |
| Gleicher Seed ergibt identische Läufe | `simulator.test.js`, `rng.test.js` |
| Strategien, Laden, Zeilennummern, Upload/Download; Regeln jeder mitgelieferten Strategie mit festen Ergebnissen | `strategies.test.js` |
| CSV-Format gegen [EXPORT.md](EXPORT.md) | `csv.test.js`, `docs.test.js` |
| Einzellauf nachspielen, Verlauf des Kontostands | `simulator.test.js` |
| YouTube-Links erkennen | `youtube.test.js` |
| Jetons: Farbwahl, Prüfung, Farbe je Einsatz | `chips.test.js` |
| Optimierung: Bereiche, Kombinationen, Kennzahlen, Bedingungen, Rangfolge, Einfluss, durchgerechnetes Beispiel | `optimizer.test.js` |
| Kennzahlen der Optimierung gegen [OPTIMIERUNG.md](OPTIMIERUNG.md) | `docs.test.js` |
| Fortsetzen: Abschnitte, Ende-Bedingungen je Abschnitt, gleiches Ergebnis wie Neuberechnung | `simulator.test.js` |
| Spins seitenweise nachspielen | `simulator.test.js` |
| Allgemeine Trinity-Formel (Bilanzregel, Handregel, Kapital, Abgleich mit `strategies/trinity.js`) | `trinity-formel.test.js` |

- Testfälle nutzen die Debug-Funktion (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).

## Zufallsgenerator
- Algorithmus: **Mulberry32**, 32 Bit Zustand, Seed ist eine ganze Zahl von 0 bis 2³² − 1.
- Ganze Zahlen im Bereich `[0, n)` per Ablehnungsverfahren (rejection sampling), damit jede Zahl exakt gleich wahrscheinlich ist.
- Seed je Lauf: `deriveSeed(sessionSeed, run)` mischt Session-Seed und Laufnummer mit dem MurmurHash3-Finalizer. Benachbarte Läufe erhalten dadurch unabhängige Folgen.
- Text-Seeds werden mit FNV-1a in eine Zahl umgerechnet.
- Pro Spin wird genau eine Zahl gezogen, auch wenn das Ergebnis vorgegeben ist.
- Ein Test prüft die Gleichverteilung (Chi-Quadrat über 370.000 Ziehungen).
- Änderungen am Generator ändern alle Ergebnisse zu einem Seed. Sie werden hier vermerkt.

## Konventionen
- Code auf Englisch, Oberfläche auf Deutsch. Ausnahme: Kommentare in den mitgelieferten Strategien sind deutsch, weil Nutzer sie im Editor lesen.
- Die Codes der Wettarten und Farben (`plein`, `rot`, `grün`, …) folgen [SPIELE.md](SPIELE.md), auch im Code.
- Engine ohne DOM-Zugriff.
- Jede Spielregel ist im Code und in [SPIELE.md](SPIELE.md) gleich benannt. Ein Test prüft das.
- Fehlermeldungen der Engine sind deutsch, weil sie in der Oberfläche erscheinen.
- Änderungen an Schnittstellen aktualisieren die Dokumentation im selben Commit.
- Beträge werden nach jedem Spin auf zwei Nachkommastellen gerundet.

## Roadmap
| Schritt | Stand |
|---|---|
| 1. Engine Roulette mit allen Wettarten und Tests | erledigt |
| 2. Simulation mit Ende-Bedingungen und Seed | erledigt |
| 3. Manueller Modus und Debug-Modus | erledigt |
| 4. Strategie-Editor, Upload und Download | erledigt |
| 5. CSV-Export | erledigt |
| 6. Auswertung und Histogramm | erledigt |
| 7. Sounds, Kontostand-Chart, Hintergrundmusik, Strategie-Skill | erledigt |
| 8. Optimierung (Strategie- und Tischparameter), aufgeräumte Oberfläche | erledigt |
| 9. Fortsetzen nicht-pleite Läufe, Sessions laden, Spin-Seiten, Code-Editor mit Falten | erledigt |
| 10. Weitere Strategien: Dutzend-Progression, Dutzend-Martingale, Zwei Dutzende, Romanovsky, Paroli, 1-3-2-6, Labouchère, Oscar's Grind, Grand Martingale, Contra-D'Alembert, James Bond | erledigt |
| 11. Trinity für alle Felder: Formel, Werkzeug, Anleitung ([TRINITY_ALLGEMEIN.md](TRINITY_ALLGEMEIN.md)); Strategie „Trinity allgemein“ | Anleitung erledigt, Strategie offen |
| 12. Schneller rechnen: Engine entschlacken, klügere Suche in der Optimierung ([PERFORMANCE.md](PERFORMANCE.md)) | aufgeschoben |
| 13. Blackjack | offen |

## Entschiedene Punkte
- Oberfläche auf Deutsch, Code auf Englisch.
- Tests ohne externes Framework, siehe oben.
- CSV im Standardformat, Auswertung über einen KI-Skill. Verlauf mit einer Zeile pro Wette.
- Null-Wetten wie am echten Tisch: First Four nur europäisch (8:1), Basket nur amerikanisch (6:1), `five_number` als anderer Name für Basket.
- En Prison in der klassischen Form: Einsatz zurück ohne Gewinn, bei erneuter Null verloren.
- Strategie-Code läuft über `new Function` im Worker, mit verdeckten Browser-Objekten (siehe [ARCHITEKTUR.md](ARCHITEKTUR.md)).
- Tischansicht hochkant, für Handy und Computer gleich.
