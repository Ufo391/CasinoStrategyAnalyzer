# Architektur

## Überblick
Die Anwendung ist eine statische Seite (HTML, CSS, JavaScript, kein Build-Schritt). Sie wird über GitHub Pages ausgeliefert. Die Berechnung läuft vollständig im Browser.

```
UI (ui/) ──► Steuerung ──► Simulation (Web Worker) ──► Engine (Spiel + RNG + Strategie)
   ▲                                  │
   └────── Fortschritt / Ergebnisse ◄─┘
                 │
                 └──► Export (CSV)
```

## Module
| Pfad | Verantwortung |
|---|---|
| `engine/games/roulette.js` | Felder, Wettarten, Auszahlungen, Varianten (0 oder 0/00) |
| `engine/rng.js` | Zufallsgenerator mit Seed, deterministisch |
| `engine/forced.js` | Debug: Warteschlange festgelegter Ergebnisse |
| `engine/simulator.js` | Lauf-Schleife, Ende-Bedingungen, Kontoführung |
| `strategies/` | Mitgelieferte Strategien, Vorlage für eigene |
| `simulation.worker.js` | Führt Simulationen im Hintergrund aus |
| `export/csv.js` | Erzeugt CSV aus Verlauf und Zusammenfassung |
| `ui/` | Modi (Simulation, Manuell), Strategie-Editor, Ergebnisse |

## Grundregeln
- **Engine ist rein.** Kein DOM-Zugriff, keine Globals. Dadurch läuft sie im Worker und in Tests gleich.
- **Spiele sind austauschbar.** Jedes Spiel implementiert dasselbe Interface (siehe [SPIELE.md](SPIELE.md)).
- **Strategien sind Daten plus Funktionen.** Sie erhalten einen Kontext `ctx` und geben Wetten zurück (siehe [STRATEGIEN.md](STRATEGIEN.md)).
- **Determinismus.** Gleicher Seed und gleiche Konfiguration ergeben identische Läufe.

## Web Worker
- Die Simulation läuft im Worker, damit die Oberfläche nicht einfriert.
- Der Worker meldet Fortschritt in festen Intervallen und die Ergebnisse am Ende.
- Die Oberfläche sendet Start, Abbruch und Konfiguration.

## Strategie-Ausführung
- Eingegebener Code wird im Worker ausgeführt, nicht in der Oberfläche.
- Der Code läuft ohne Zugriff auf DOM und Netzwerk. Dafür gibt es keinen harten Schutz im Browser. Die Oberfläche warnt deshalb vor dem Ausführen fremden Codes.

## Offene Entscheidungen
- Ob die Strategie-Ausführung über `new Function` oder über einen sichereren Weg erfolgt.
