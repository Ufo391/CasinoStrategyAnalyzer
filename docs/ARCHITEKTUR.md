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
| `engine/limits.js` | Tischlimits: Standard, Limits je Feldtyp (nach Auszahlung), Gesamteinsatz je Spin; Prüfung, kleinster Einsatz, Beschreibung, Vorlagen (siehe [SPIELE.md](SPIELE.md#tischlimits)) |
| `engine/session.js` | Tisch-Session: Kontostand, Tischlimits je Feldtyp und je Spin, Prüfung der Wetten mit Grund (`code`), „kann nicht mehr setzen“, Abrechnung eines Spins, Drawdown |
| `engine/simulator.js` | Lauf-Schleife, Ende-Bedingungen, Kontext `ctx` für Strategien, Aufzeichnung |
| `engine/stats.js` | Auswertung: Mittelwert, Median, Pleite-Quote, Peak, Drawdown, Ende-Gründe, Histogramm, Ranglisten, Zählung großer/flacher Peaks und Drawdowns |
| `engine/optimizer.js` | Optimierung: Kennzahlen je Versuch, Bereiche und Kombinationen, Konfiguration je Versuch, Bedingungen, Rangfolge, Einfluss je Parameter (siehe [OPTIMIERUNG.md](OPTIMIERUNG.md)) |
| `engine/strategy-loader.js` | Lädt Strategie-Code, prüft Pflichtfelder, Zeilennummern bei Fehlern, Datei-Upload/-Download |
| `strategies/` | Mitgelieferte Strategien, Vorlage für eigene (`index.js` listet sie) |
| `simulation.worker.js` | Führt Prüfungen und Simulationen im Hintergrund aus |
| `export/csv.js` | Erzeugt CSV aus Verlauf, Zusammenfassung und Optimierung |
| `ui/app.js` | Einstieg, Tab-Navigation (Play, Simulator, Optimizer, Plan; die Adressen bleiben `#manuell`, `#simulation`, `#optimierung`, `#strategien`) |
| `ui/nav-progress.js` | Fortschritt einer Berechnung als goldene Füllung der Menü-Beschriftung (`setNavProgress`, `finishNavProgress`) |
| `ui/simulation.js` | Formular in aufklappbaren Abschnitten mit Zusammenfassung, Worker-Steuerung, Ergebnis in Reitern (Übersicht mit ausblendbaren Kacheln, Einzellauf, Peaks & Drawdowns, Verteilung über `ui/histogram.js`, Export), Vergleich |
| `ui/spin-table.js` | Spin-Tabelle mit Blätterleiste (Spin, Zahl, Gewinn, Kontostand, Wette), gemeinsam für Einzellauf und Play |
| `ui/table-presets.js` | Presets für „Spiel und Tisch“: Speicher und Bedienelement, gemeinsam für Simulator und Play |
| `ui/limits-editor.js` | Bereich „Limits je Feldtyp und je Spin“ mit eigenen Limit-Presets und Vorlagen, gemeinsam für Simulator und Play |
| `ui/optimizer.js` | Bereich Optimizer: Formular, Worker-Pool, Suche und Bestätigung, Ergebnis (Beste, Schlechteste, Einfluss, alle Versuche, Export) |
| `ui/session-store.js` | Gespeicherte Sessions in IndexedDB (Konfiguration, Strategie-Code, Abschnitte je Lauf, Ergebnis) für „Laden“ im Vergleich |
| `ui/code-editor.js` | Code-Editor der Strategien mit CodeMirror 6 (`vendor/codemirror.js`): VS-Code-Farben, Falten, Fehlermarkierung |
| `vendor/codemirror.js` | CodeMirror 6 als eine gebündelte Datei (MIT), erzeugt mit `tools/codemirror/` (siehe [ENTWICKLUNG.md](ENTWICKLUNG.md)) |
| `ui/tabs.js` | Reiter innerhalb einer Karte; Inhalte werden erst beim ersten Öffnen erzeugt, Pfeiltasten wechseln |
| `ui/linechart.js` | Linien-Chart des Kontostands über die Spins (Simulator und Play) |
| `ui/manual.js` | Play (manueller Modus) und Debug-Warteschlange, Tisch in `ui/table.js`, Sounds über `ui/sound.js` |
| `ui/chips.js`, `ui/chip-store.js`, `ui/chip-picker.js` | Jetons: Standard-Set, eigene Jetons, Aktiv-Zustand, Farbwahl (rein, getestet), gemeinsamer Speicher für Einstellungen und Tisch, Auswahlliste |
| `ui/settings.js` | Bereich Einstellungen; Werte in `ui/settings-store.js` |
| `ui/music.js` | Hintergrundmusik über die YouTube-IFrame-API, Link-Erkennung in `ui/youtube-url.js` |
| `ui/editor.js` | Strategie-Editor mit Aktiv-Schaltern; Ablage der Strategien und Aktiv-Zustand in `ui/strategies.js` |
| `ui/dom.js`, `ui/storage.js` | Hilfsfunktionen für DOM, Formatierung und localStorage |
| `tests/` | Eigener Test-Runner und Tests, siehe [ENTWICKLUNG.md](ENTWICKLUNG.md) |

## Grundregeln
- **Engine ist rein.** Kein DOM-Zugriff, keine Globals. Dadurch läuft sie im Worker, in der Oberfläche und in Tests gleich.
- **Spiele sind austauschbar.** Jedes Spiel implementiert dasselbe Interface (siehe [SPIELE.md](SPIELE.md)). Simulator und Session sprechen das Spiel nur über dieses Interface an.
- **Strategien sind Daten plus Funktionen.** Sie erhalten einen Kontext `ctx` und geben Wetten zurück (siehe [STRATEGIEN.md](STRATEGIEN.md)).
- **Determinismus.** Gleicher Seed und gleiche Konfiguration ergeben identische Läufe. Die Engine verwendet nie `Math.random`.

## Datenfluss eines Spins
1. Die Strategie (oder im manuellen Modus der Nutzer) liefert Wetten.
2. `session.checkBets` prüft jede Wette: Wettart und Felder (Spiel), Tischlimit ihres Feldtyps, höchster Gesamteinsatz je Spin, verfügbares Guthaben; danach den Mindest-Gesamteinsatz. Abgelehnte Wetten werden mit Grund und `code` gemeldet. In der Simulation prüft `session.cannotAfford`, ob die Strategie setzen will, das Geld aber für keine ihrer Wetten reicht; dann endet der Lauf als pleite, ohne zu drehen (`session.playChecked` spielt sonst die schon geprüften Wetten).
3. Der Zufallsgenerator zieht ein Ergebnis. Liegt ein vorgegebenes Ergebnis in der Warteschlange, ersetzt es das gezogene. Der Generator wird trotzdem weitergeschaltet, damit die späteren Spins nicht davon abhängen.
4. `game.settle` rechnet alle Wetten ab, inklusive Sonderregeln.
5. Kontostand, Höchststand und Drawdown werden fortgeschrieben.

## Web Worker
- Die Simulation läuft im Worker (`simulation.worker.js`, Modul-Worker), damit die Oberfläche nicht einfriert.
- Nachrichten der Oberfläche: `{ type: 'start', code, config, segments? }`, `{ type: 'check', id, code }`, `{ type: 'replay', code, config, run, options? }`, `{ type: 'continue', code, config, list }` und `{ type: 'evaluate', id, code, config, metricOptions }`.
- Antworten: `started`, `progress` (höchstens alle 100 ms), `done` mit dem Ergebnis (Kennzahlen je Lauf als typisierte Arrays, übertragen ohne Kopie) oder `error` mit Meldung, Zeile, Lauf und Spin.
- `replay` spielt einen einzelnen Lauf einer fertigen Simulation mit seinem Seed nach (`replayRun` in `engine/simulator.js`) und liefert den Verlauf des Kontostands je Spin (höchstens 2 Mio. Spins) sowie die ersten 5.000 Spins im Detail. Antwort: `replayed`. Das Ergebnis ist identisch mit dem Lauf der Simulation (Test in `simulator.test.js`).
- `replay` nimmt Optionen für fortgesetzte Läufe (`segments`) und für Seiten der Spin-Tabelle (`logFrom`, `maxLogSpins`, `stopWhenLogged`, `traceSpins: 0`): Der Lauf wird nur bis zum Ende der gewünschten Seite gespielt.
- `continue` spielt die übergebenen Läufe (`[{ run, segments, logBudget }]`) mit einem Abschnitt mehr (`continueRuns` in `engine/simulator.js`) und antwortet mit `continued` (ein Ergebnis je Lauf). `start` mit `segments` (Abschnitte je Lauf) berechnet eine geladene, fortgesetzte Session neu.
- `evaluate` rechnet einen Versuch der Optimierung ohne Verlauf und ohne Fortschrittsmeldungen und antwortet mit `evaluated` (Kennzahlen aus `computeMetrics`, Spins, Dauer). Der Worker hält die zuletzt geladene Strategie vor, damit sie nicht für jeden Versuch neu übersetzt wird. Die Optimierung startet mehrere solcher Worker gleichzeitig (Pool, Standard: Prozessorkerne − 1, höchstens 8) und verteilt die Versuche auf sie.
- **Abbruch:** Die Oberfläche beendet den Worker (`terminate`). Eine laufende Schleife verarbeitet keine Nachrichten, deshalb gibt es keine Abbruch-Nachricht.
- Für die Prüfung von Strategien im Editor gibt es einen zweiten, dauerhaften Worker. Antwortet er nicht innerhalb von 4 Sekunden (z. B. Endlosschleife beim Laden), wird er beendet und neu gestartet.

## Strategie-Ausführung
- Eingegebener Code wird im Worker geladen und ausgeführt, nicht in der Oberfläche.
- **Entschieden:** Ausführung über `new Function` im Worker. Der Code erhält verdeckte Namen für Browser-Objekte (`fetch`, `self`, `globalThis`, `localStorage`, `XMLHttpRequest`, `importScripts` und weitere sind `undefined`). `Math.random` wirft einen Fehler, weil Strategien keinen Zufall verwenden dürfen.
- Das ist ein Schutz gegen Versehen, keine Sicherheitsgrenze: Wer will, kommt an die echten Objekte heran. Die Oberfläche warnt deshalb dauerhaft im Editor und vor jedem Hochladen.
- Jeder Lauf erhält ein frisches Strategie-Objekt (der Code wird pro Lauf neu ausgewertet). Zustand aus einem Lauf kann so nicht in den nächsten gelangen.

## Musik und Sounds
- **Sounds** werden mit der Web Audio API erzeugt (keine Audiodateien). Browser erlauben Ton erst nach einer Nutzeraktion; der Audio-Kontext wird deshalb im Klick auf „Drehen“ bzw. auf den Start einer Simulation oder Optimierung entsperrt. So kann der Fertig-Ton am Ende ohne neuen Klick spielen.
- **Musik:** Die YouTube-IFrame-API (`https://www.youtube.com/iframe_api`) wird erst geladen, wenn ein Link abgespielt wird. Der Player nutzt `youtube-nocookie.com`.
- Der Player liegt in einem festen Container außerhalb der Bereiche (`#music-dock`). So läuft die Musik beim Wechsel der Bereiche weiter. Ein iframe darf nicht im DOM verschoben werden, sonst lädt er neu; ausgeblendet wird er deshalb per CSS außerhalb des sichtbaren Bereichs, nicht mit `display: none`.

## Speicherung im Browser
| Schlüssel (`casino-sim:` + …) | Inhalt |
|---|---|
| `strategies` | eigene Strategien (Code, Parameter) |
| `builtinParams` | geänderte Parameter der mitgelieferten Strategien |
| `simSettings` | zuletzt verwendete Simulations-Einstellungen |
| `comparisons` | Vergleichsliste der letzten 30 Simulationen |
| `manualSession` | laufende manuelle Session (Eingaben je Spin; Einstellungen samt `types` und `total` der Tischlimits) |
| `manualChip` | gewählter Jetonwert |
| `manualChips` | alle Jetons (Wert, Farbe, Standard oder eigener, aktiv) |
| `evalThresholds` | Schwellen für große Peaks (€), Drawdowns (%) und Endkontostand (€) |
| `spinPageSize` | Spins je Seite der Spin-Tabelle (Einzellauf und Play) |
| `kpiHidden` | ausgeblendete Kacheln der Übersicht |
| `tablePresets` | Presets für „Spiel und Tisch“ (Name, Variante, Sonderregel, Startkapital, Basiseinsatz, Tischlimit mit `types` und `total`) |
| `limitPresets` | eigene Limit-Presets `[{ name, limits: { min, max, types, total } }]` (die Vorlagen stehen im Code) |
| `simLimitExtras` | Limits je Feldtyp und je Spin des Simulationsformulars (`{ types, total }`; Standard steht in `simSettings`) |
| `strategiesInactive` | ids der inaktiven Strategien |
| `runOrder`, `runTopCount` | gewählte Reihenfolge und Länge der Top-Liste im Einzellauf |
| `simSections`, `simResultTab` | offene Abschnitte des Simulationsformulars, zuletzt gewählter Ergebnis-Reiter |
| `optSettings` | Formular der Optimierung: Strategie, was variiert (Bereiche, Auswahl), Ziel, Schwellen, Bedingungen, Aufwand |
| `optSections`, `optResultTab` | offene Abschnitte und zuletzt gewählter Ergebnis-Reiter der Optimierung |
| `settings` | Einstellungen: Sounds, YouTube-Links (`musicTracks`, aktiver Titel `musicActive`), Lautstärke, Video anzeigen, Debug-Funktionen (`debugEnabled`) |

Gespeicherte Sessions liegen nicht im localStorage (zu klein für Ergebnisse mit vielen Läufen), sondern in IndexedDB: Datenbank `casino-sim`, Speicher `sessions`, ein Eintrag je Session (`id` = Session-ID), siehe `ui/session-store.js`.

Hochgeladene Dateien werden im Browser gelesen (`File.text()`) und nur dort gespeichert. Die Seite hat keinen Server, an den etwas geschickt wird; GitHub Pages liefert nur die statischen Dateien aus. Alle Seiten unter `ufo391.github.io` teilen sich denselben Ursprung und damit denselben localStorage, deshalb beginnen alle Schlüssel mit `casino-sim:`.

Die manuelle Session wird als Liste der Eingaben gespeichert (Wetten und ggf. vorgegebenes Ergebnis je Spin). Beim Laden wird sie mit demselben Seed nachgespielt und ist dadurch exakt wiederhergestellt.
