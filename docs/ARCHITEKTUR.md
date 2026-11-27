# Architektur

## Überblick
Die Anwendung ist eine statische Seite (HTML, CSS, JavaScript als ES-Module, kein Build-Schritt). Sie wird über GitHub Pages ausgeliefert. Die Berechnung läuft vollständig im Browser.

```
UI (ui/) ──► Steuerung ──► Simulation (Web Worker) ──► Engine (Spiel + RNG + Strategie)
   ▲                                  │
   └────── Fortschritt / Ergebnisse ◄─┘
                 │
                 └──► Export (CSV)
```

Der manuelle Modus nutzt die Engine direkt in der Oberfläche (ohne Strategie-Code). Strategie-Code läuft nur im Worker.

## Module
| Pfad | Verantwortung |
|---|---|
| `engine/games/roulette.js` | Felder, Wettarten, Auszahlungen, Varianten (0 oder 0/00), La Partage, En Prison |
| `engine/games/index.js` | Verzeichnis der Spiele (`createGame(name, options)`) |
| `engine/rng.js` | Zufallsgenerator mit Seed, deterministisch, Seed-Ableitung je Lauf |
| `engine/forced.js` | Debug: Warteschlange festgelegter Ergebnisse, Eingabe-Parser |
| `engine/session.js` | Tisch-Session: Kontostand, Tischlimit, Prüfung der Wetten, Abrechnung eines Spins, Drawdown |
| `engine/simulator.js` | Lauf-Schleife, Ende-Bedingungen, Kontext `ctx` für Strategien, Aufzeichnung |
| `engine/stats.js` | Auswertung: Mittelwert, Median, Pleite-Quote, Peak, Drawdown, Ende-Gründe, Histogramm, Ranglisten, Zählung großer/flacher Peaks und Drawdowns |
| `engine/optimizer.js` | Optimierung: Kennzahlen je Versuch, Bereiche und Kombinationen, Konfiguration je Versuch, Bedingungen, Rangfolge, Einfluss je Parameter (siehe [OPTIMIERUNG.md](OPTIMIERUNG.md)) |
| `engine/strategy-loader.js` | Lädt Strategie-Code, prüft Pflichtfelder, Zeilennummern bei Fehlern, Datei-Upload/-Download |
| `strategies/` | Mitgelieferte Strategien, Vorlage für eigene (`index.js` listet sie) |
| `simulation.worker.js` | Führt Prüfungen und Simulationen im Hintergrund aus |
| `export/csv.js` | Erzeugt CSV aus Verlauf, Zusammenfassung und Optimierung |
| `ui/app.js` | Einstieg, Tab-Navigation |
| `ui/simulation.js` | Formular in aufklappbaren Abschnitten mit Zusammenfassung, Worker-Steuerung, Ergebnis in Reitern (Übersicht, Verteilung über `ui/histogram.js`, Peaks & Drawdowns, Einzellauf, Export), Vergleich |
| `ui/optimizer.js` | Bereich Optimierung: Formular, Worker-Pool, Suche und Bestätigung, Ergebnis (Beste, Schlechteste, Einfluss, alle Versuche, Export) |
| `ui/tabs.js` | Reiter innerhalb einer Karte; Inhalte werden erst beim ersten Öffnen erzeugt, Pfeiltasten wechseln |
| `ui/linechart.js` | Linien-Chart des Kontostands über die Spins (Simulation und Manuell) |
| `ui/manual.js` | Manueller Modus und Debug-Warteschlange, Tisch in `ui/table.js`, Sounds über `ui/sound.js` |
| `ui/chips.js`, `ui/chip-store.js`, `ui/chip-picker.js` | Jetons: Standard-Set, eigene Jetons, Aktiv-Zustand, Farbwahl (rein, getestet), gemeinsamer Speicher für Einstellungen und Tisch, Auswahlliste |
| `ui/settings.js` | Bereich Einstellungen; Werte in `ui/settings-store.js` |
| `ui/music.js` | Hintergrundmusik über die YouTube-IFrame-API, Link-Erkennung in `ui/youtube-url.js` |
| `ui/editor.js` | Strategie-Editor; Ablage der Strategien in `ui/strategies.js` |
| `ui/dom.js`, `ui/storage.js` | Hilfsfunktionen für DOM, Formatierung und localStorage |
| `tests/` | Eigener Test-Runner und Tests, siehe [ENTWICKLUNG.md](ENTWICKLUNG.md) |

## Grundregeln
- **Engine ist rein.** Kein DOM-Zugriff, keine Globals. Dadurch läuft sie im Worker, in der Oberfläche und in Tests gleich.
- **Spiele sind austauschbar.** Jedes Spiel implementiert dasselbe Interface (siehe [SPIELE.md](SPIELE.md)). Simulator und Session sprechen das Spiel nur über dieses Interface an.
- **Strategien sind Daten plus Funktionen.** Sie erhalten einen Kontext `ctx` und geben Wetten zurück (siehe [STRATEGIEN.md](STRATEGIEN.md)).
- **Determinismus.** Gleicher Seed und gleiche Konfiguration ergeben identische Läufe. Die Engine verwendet nie `Math.random`.

## Datenfluss eines Spins
1. Die Strategie (oder im manuellen Modus der Nutzer) liefert Wetten.
2. `session.checkBets` prüft jede Wette: Wettart und Felder (Spiel), Tischlimit, verfügbares Guthaben. Abgelehnte Wetten werden mit Grund gemeldet.
3. Der Zufallsgenerator zieht ein Ergebnis. Liegt ein vorgegebenes Ergebnis in der Warteschlange, ersetzt es das gezogene. Der Generator wird trotzdem weitergeschaltet, damit die späteren Spins nicht davon abhängen.
4. `game.settle` rechnet alle Wetten ab, inklusive Sonderregeln.
5. Kontostand, Höchststand und Drawdown werden fortgeschrieben.

## Web Worker
- Die Simulation läuft im Worker (`simulation.worker.js`, Modul-Worker), damit die Oberfläche nicht einfriert.
- Nachrichten der Oberfläche: `{ type: 'start', code, config }`, `{ type: 'check', id, code }`, `{ type: 'replay', code, config, run }` und `{ type: 'evaluate', id, code, config, metricOptions }`.
- Antworten: `started`, `progress` (höchstens alle 100 ms), `done` mit dem Ergebnis (Kennzahlen je Lauf als typisierte Arrays, übertragen ohne Kopie) oder `error` mit Meldung, Zeile, Lauf und Spin.
- `replay` spielt einen einzelnen Lauf einer fertigen Simulation mit seinem Seed nach (`replayRun` in `engine/simulator.js`) und liefert den Verlauf des Kontostands je Spin (höchstens 2 Mio. Spins) sowie die ersten 5.000 Spins im Detail. Antwort: `replayed`. Das Ergebnis ist identisch mit dem Lauf der Simulation (Test in `simulator.test.js`).
- `evaluate` rechnet einen Versuch der Optimierung ohne Verlauf und ohne Fortschrittsmeldungen und antwortet mit `evaluated` (Kennzahlen aus `computeMetrics`, Spins, Dauer). Der Worker hält die zuletzt geladene Strategie vor, damit sie nicht für jeden Versuch neu übersetzt wird. Die Optimierung startet mehrere solcher Worker gleichzeitig (Pool, Standard: Prozessorkerne − 1, höchstens 8) und verteilt die Versuche auf sie.
- **Abbruch:** Die Oberfläche beendet den Worker (`terminate`). Eine laufende Schleife verarbeitet keine Nachrichten, deshalb gibt es keine Abbruch-Nachricht.
- Für die Prüfung von Strategien im Editor gibt es einen zweiten, dauerhaften Worker. Antwortet er nicht innerhalb von 4 Sekunden (z. B. Endlosschleife beim Laden), wird er beendet und neu gestartet.

## Strategie-Ausführung
- Eingegebener Code wird im Worker geladen und ausgeführt, nicht in der Oberfläche.
- **Entschieden:** Ausführung über `new Function` im Worker. Der Code erhält verdeckte Namen für Browser-Objekte (`fetch`, `self`, `globalThis`, `localStorage`, `XMLHttpRequest`, `importScripts` und weitere sind `undefined`). `Math.random` wirft einen Fehler, weil Strategien keinen Zufall verwenden dürfen.
- Das ist ein Schutz gegen Versehen, keine Sicherheitsgrenze: Wer will, kommt an die echten Objekte heran. Die Oberfläche warnt deshalb dauerhaft im Editor und vor jedem Hochladen.
- Jeder Lauf erhält ein frisches Strategie-Objekt (der Code wird pro Lauf neu ausgewertet). Zustand aus einem Lauf kann so nicht in den nächsten gelangen.

## Musik und Sounds
- **Sounds** werden mit der Web Audio API erzeugt (keine Audiodateien). Browser erlauben Ton erst nach einer Nutzeraktion; der Audio-Kontext wird deshalb im Klick auf „Drehen“ entsperrt.
- **Musik:** Die YouTube-IFrame-API (`https://www.youtube.com/iframe_api`) wird erst geladen, wenn ein Link abgespielt wird. Der Player nutzt `youtube-nocookie.com`.
- Der Player liegt in einem festen Container außerhalb der Bereiche (`#music-dock`). So läuft die Musik beim Wechsel der Bereiche weiter. Ein iframe darf nicht im DOM verschoben werden, sonst lädt er neu; ausgeblendet wird er deshalb per CSS außerhalb des sichtbaren Bereichs, nicht mit `display: none`.

## Speicherung im Browser
| Schlüssel (`casino-sim:` + …) | Inhalt |
|---|---|
| `strategies` | eigene Strategien (Code, Parameter) |
| `builtinParams` | geänderte Parameter der mitgelieferten Strategien |
| `simSettings` | zuletzt verwendete Simulations-Einstellungen |
| `comparisons` | Vergleichsliste der letzten 30 Simulationen |
| `manualSession` | laufende manuelle Session (Eingaben je Spin) |
| `manualChip` | gewählter Jetonwert |
| `manualChips` | alle Jetons (Wert, Farbe, Standard oder eigener, aktiv) |
| `evalThresholds` | Schwellen für große Peaks und Drawdowns |
| `runOrder`, `runTopCount` | gewählte Reihenfolge und Länge der Top-Liste im Einzellauf |
| `simSections`, `simResultTab` | offene Abschnitte des Simulationsformulars, zuletzt gewählter Ergebnis-Reiter |
| `optSettings` | Formular der Optimierung: Strategie, was variiert (Bereiche, Auswahl), Ziel, Schwellen, Bedingungen, Aufwand |
| `optSections`, `optResultTab` | offene Abschnitte und zuletzt gewählter Ergebnis-Reiter der Optimierung |
| `settings` | Einstellungen: Sounds, YouTube-Link, Lautstärke, Video anzeigen |

Hochgeladene Dateien werden im Browser gelesen (`File.text()`) und nur dort gespeichert. Die Seite hat keinen Server, an den etwas geschickt wird; GitHub Pages liefert nur die statischen Dateien aus. Alle Seiten unter `ufo391.github.io` teilen sich denselben Ursprung und damit denselben localStorage, deshalb beginnen alle Schlüssel mit `casino-sim:`.

Die manuelle Session wird als Liste der Eingaben gespeichert (Wetten und ggf. vorgegebenes Ergebnis je Spin). Beim Laden wird sie mit demselben Seed nachgespielt und ist dadurch exakt wiederhergestellt.
