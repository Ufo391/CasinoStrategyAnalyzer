# Performance

Stand: Version 0.4. **Die Optimierungen unten sind geplant, aber bewusst aufgeschoben.** Dieses Dokument hält Messwerte, Ursachen und den Plan fest, damit später gezielt angesetzt werden kann.

## Messwerte
Engine allein, ein Prozessorkern, Node 22 (V8, dieselbe JavaScript-Engine wie Chrome). Gemessen mit `node tools/bench.mjs` (2.000 Läufe × höchstens 1.000 Spins). Zahlen sind nur auf derselben Maschine vergleichbar.

| Strategie | Mio. Spins je Sekunde | Wetten je Spin |
|---|---:|---:|
| Flat | 1,80 | 1 |
| Martingale | 1,61 | 1 |
| Dutzend-Progression | 1,28 | 1 |
| Zwei Dutzende | 0,81 | 2 |
| James Bond | 0,51 | 3 |
| Trinity | 0,27 | bis 12 |

Die Kosten steigen mit der Zahl der Wetten je Spin: Jede Wette wird geprüft, abgerechnet und protokolliert. Trinity verteilt große Einsätze auf bis zu 12 Einzelwetten und sucht dafür passende Aufteilungen.

Größenordnung für die Optimierung: 60 Versuche × 200 Läufe × 2.000 Spins = 24 Mio. Spins, also etwa 15 s auf einem Kern bei einfachen Strategien, mit Trinity etwa 90 s. Die Optimierung verteilt das auf mehrere Worker (Standard: Kerne − 1, höchstens 8).

## Wo die Zeit hingeht
CPU-Profil (`node --cpu-prof`) über Flat, Martingale und Trinity, Anteil der Rechenzeit:

| Funktion | Anteil | Was dort passiert |
|---|---:|---|
| `runOne` (engine/simulator.js) | 20,7 % | Spin-Schleife, Kontext, Verlauf `ctx.history`, Objekte je Spin |
| `validateBet` (engine/games/roulette.js) | 13,4 % | Prüfung jeder Wette (Typ, Felder, Variante), auch wenn sie dieselbe ist wie im Spin davor |
| Speicherbereinigung (GC) | 12,9 % | viele kurzlebige Objekte je Spin |
| `checkBets` / `play` (engine/session.js) | 12,9 % | Tischlimit, Guthaben, Abrechnung |
| `spreadBets` (Trinity) | 5,3 % | Aufteilung auf Einzelwetten |
| `createRoulette` | 3,4 % | Spiel wird für jeden Lauf neu angelegt |

## Geplante Maßnahmen

### 1. Engine entschlacken (Schätzung: Faktor 1,5 bis 2)
- **Weniger Objekte je Spin:** `ctx.history` als Ringpuffer statt `push`/`shift` mit neuem Objekt; `lastBets`, `rejected` und das Ergebnis-Objekt wiederverwenden, wo die Strategie sie nicht behalten darf. Senkt vor allem die Zeit der Speicherbereinigung.
- **Wett-Prüfung zwischenspeichern:** Gültigkeit von Typ und Feldern hängt nur von der Wette und der Variante ab. Ein Cache je Spiel (Schlüssel aus Typ und Feldern) spart die erneute Prüfung, wenn dieselbe Wette wieder kommt. Tischlimit und Guthaben werden weiter jedes Mal geprüft.
- **Spiel einmal je Simulation anlegen** statt je Lauf, sofern es keinen Zustand je Lauf hält (prüfen: En-Prison-Zustand liegt in der Session).
- **Bedingung:** Die Ergebnisse müssen bit-genau gleich bleiben (gleicher Seed, gleiche Zahlen, gleiche Endstände). Die vorhandenen Tests prüfen das; vor und nach jeder Änderung `node tools/bench.mjs` laufen lassen.

### 2. Klügere Suche in der Optimierung (Schätzung: Faktor 3 bis 5 weniger Rechenzeit bei ähnlicher Qualität)
- **Successive Halving:** Erst alle Kombinationen mit wenigen Läufen rechnen (z. B. 50), dann nur die bessere Hälfte mit doppelt so vielen Läufen weiter, bis die Finalisten übrig sind. Schlechte Kombinationen kosten so nur einen Bruchteil.
- Die gleichen Kugelfolgen bleiben erhalten: Lauf 1 bis 50 sind in jeder Runde dieselben, weitere Läufe kommen dazu. Bereits gerechnete Läufe werden nicht wiederholt.
- **Früh aussortieren:** Ist eine Bedingung sicher verfehlt (z. B. Pleite-Quote ≤ 30 % gefordert, nach der Hälfte der Läufe schon über dem Wert, den die zweite Hälfte nicht mehr ausgleichen kann), Versuch abbrechen.
- In der Oberfläche als Option „Schnelle Suche“, damit die bisherige gleichmäßige Suche zum Vergleich bleibt.

### 3. Nur bei Bedarf
- **WebAssembly** für Spiel und Session (z. B. Rust): 2- bis 5-fach schneller in diesem Teil möglich. Strategien bleiben aber JavaScript und werden bei jedem Spin aufgerufen; der Wechsel zwischen JavaScript und WebAssembly kostet je Aufruf. Großer Aufwand, nur sinnvoll, wenn Punkt 1 und 2 nicht reichen.

## Bewertet und vorerst verworfen
- **Eigenes Backend:** JavaScript rechnet auf einem Server je Kern ungefähr so schnell wie im Browser. Schneller wäre es nur mit einem großen, bezahlten Server. GitHub Pages kann kein Backend betreiben, und fremden Strategie-Code auf einem Server auszuführen bräuchte eine abgesicherte Umgebung. Die Rechenleistung des eigenen Geräts (mehrere Kerne über Web Worker) ist kostenlos und reicht für die geplanten Größenordnungen.
- **Anderer Tech-Stack für die Oberfläche** (Framework, Build-Schritt): bringt keine Rechenleistung, nur Wartbarkeit. Mittelfristig sinnvoll wäre TypeScript, zuerst ohne Build-Schritt über JSDoc-Typen und `// @ts-check`, geprüft in CI.
