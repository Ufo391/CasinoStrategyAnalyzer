# Dokumentation – Casino-Simulator

Jedes Thema hat eine eigene Datei. Alles, was zur Weiterentwicklung nötig ist, steht hier.

| Datei | Inhalt |
|---|---|
| [ARCHITEKTUR.md](ARCHITEKTUR.md) | Aufbau, Module, Datenfluss, Web Worker |
| [SPIELE.md](SPIELE.md) | Spielregeln, Wettarten, Auszahlungen, Tischlimits je Feldtyp und je Spin mit Vorlagen (Roulette) |
| [STRATEGIEN.md](STRATEGIEN.md) | Bereich Plan: Strategie-Schnittstelle, Beispiele, Aktiv-Schalter, Upload und Download |
| [SIMULATION.md](SIMULATION.md) | Bereich Simulator: Lauf-Modus, Ende-Bedingungen, Seed, Presets, Auswertung, Kacheln, Fortsetzen, Sessions laden, Fortschritt im Menü |
| [OPTIMIERUNG.md](OPTIMIERUNG.md) | Bereich Optimizer: Parameter von Strategie und Tisch automatisch ausprobieren: Ziele, Bedingungen, Bestätigung, Einfluss |
| [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md) | Bereich Play (manueller Modus) und Debug-Modus mit festgelegtem Ergebnis |
| [EXPORT.md](EXPORT.md) | CSV-Format für Verlauf, Lauf-Zusammenfassung und Optimierung |
| [EINSTELLUNGEN.md](EINSTELLUNGEN.md) | Hintergrundmusik (mehrere YouTube-Links), Soundeffekte, Jetons, Debug-Schalter, Daten im Browser |
| [TRINITY_ALLGEMEIN.md](TRINITY_ALLGEMEIN.md) | Trinity auf jedes Feld übertragen: Bilanzregel, Formel für Stufen und Faktor, alle Felder, Risiko, Messung, Checkliste zur Umsetzung |
| [PERFORMANCE.md](PERFORMANCE.md) | Messwerte, Profil, geplante (aufgeschobene) Beschleunigung von Engine und Optimierung, Einschätzung Tech-Stack |
| [ENTWICKLUNG.md](ENTWICKLUNG.md) | Setup, Tests, Deployment, Konventionen, Roadmap |

## Pflege
- Jede Änderung an Spiellogik, Schnittstelle oder Export wird im passenden Dokument nachgezogen.
- Die Übersicht in [`VORHABEN.md`](../VORHABEN.md) bleibt kurz und verweist hierher.
