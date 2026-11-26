# Casino-Simulator – Vorhaben

## Ziel
Casinospiele im Schnelldurchlauf simulieren, um Einsatzstrategien anhand ihres Endergebnisses zu vergleichen. Die Spiel-Logik ist austauschbar, damit später weitere Spiele (z. B. Blackjack) ergänzt werden können.

## Phasen
- **Phase 1:** Roulette (europäisch und amerikanisch, 0/00 konfigurierbar), alle Wettarten des echten Roulettes
- **Phase 2:** Strategien als eigenes JavaScript dynamisch testbar machen
- **Phase 3:** Weitere Spiele, z. B. Blackjack

## Anforderungen
- Statische Seite, lauffähig auf GitHub Pages, auf dem Handy bedienbar
- Spiel-Engine ist austauschbar (gleiches Interface für jedes Spiel)
- Mehrere Wetten pro Spin sind möglich, wie am echten Tisch
- Strategien werden separat definiert und als JavaScript-Code im Browser eingegeben
- Strategien können heruntergeladen und wieder hochgeladen werden (als `.js`- oder `.json`-Datei)
- Konfigurierbare Testparameter:
  - Spielvariante (Roulette: europäisch 0 oder amerikanisch 0/00)
  - Startkapital, Basiseinsatz, Tischlimit
  - Spins pro Lauf, Anzahl Läufe
  - Stop-Loss, Gewinnziel
  - Zufalls-Seed (für reproduzierbare Läufe)
  - gewählte Strategie
- Simulation läuft in einem Web Worker, mit Fortschrittsanzeige
- Auswertung: Endkontostand, Durchschnitt, Median, Pleite-Quote, maximaler Drawdown, Histogramm
- **CSV-Export** des Verlaufs einer Session

## Wettarten (Roulette, Phase 1)
Alle Wettarten des echten Roulettes sollen abbildbar sein:
- **Innenwetten:** Plein (Einzelzahl), Split (2 Felder), Street (3 Felder), Corner (4 Felder), Sixline (6 Felder), Basket (0-1-2-3, nur amerikanisch: 0-00-1-2-3), Trio, First Four (nur amerikanisch)
- **Außenwetten:** Rot/Schwarz, Gerade/Ungerade, Manque (1–18)/Passe (19–36), Dutzende, Kolonnen
- **Sonderregeln (optional, als Variante):** La Partage, En Prison

Die Wettarten werden im Spiel-Modul als Liste mit Feldern und Auszahlungsquote definiert. Eine Strategie wählt Wettart, Feld(er) und Einsatz.

## Vorgeschlagene Struktur
```
/engine/
  games/roulette.js      Spiellogik, Wettarten, Varianten
  simulator.js           Lauf-Schleife, Stop-Loss/Gewinnziel
  rng.js                 Zufallsgenerator mit Seed
/strategies/
  flat.js, martingale.js, dalembert.js, fibonacci.js
  custom-example.js      Vorlage für eigene Strategien
/export/
  csv.js
/ui/                     Oberfläche (Strategie-Editor, Upload/Download)
simulation.worker.js     Simulation im Hintergrund
```

## Schnittstellen (Entwurf)

**Spiel:**
```js
{
  name: "roulette",
  variants: ["european", "american"],
  bets: [...],                         // alle verfügbaren Wettarten mit Feldern und Auszahlung
  spin(rng) -> { number, color },      // ein Ergebnis ziehen
  payout(bet, result) -> number        // Auszahlung berechnen
}
```

**Strategie:**
```js
{
  name: "Martingale",
  params: { baseBet: 10 },
  init(ctx) {},                        // optional, bei Lauf-Start
  nextBets(ctx) -> [{ type, fields, amount }], // Wetten für den nächsten Spin (mehrere möglich)
  onResult(ctx, result) {}             // nach jedem Spin
}
```
`ctx` enthält: Kontostand, Startkapital, Spin-Nummer, Historie der letzten Ergebnisse, Tischlimit.

## Strategie-Verwaltung
- Eingabe im Browser über einen Code-Editor
- **Speichern** im Browser (localStorage), **Download** als Datei, **Upload** aus Datei
- Mitgelieferte Beispiel-Strategien als Ausgangspunkt

## Seed
- Jeder Lauf zeigt seinen Seed an
- Derselbe Seed und dieselbe Konfiguration ergeben exakt dasselbe Ergebnis
- Seed kann vorgegeben oder zufällig gewählt werden

## CSV-Export
Verlauf der Session, eine Zeile pro Spin:
`session_id, run, seed, spin, bet_type, bet_fields, bet_amount, result_number, result_color, payout, bankroll`

Zusätzlich eine Zusammenfassung pro Lauf:
`session_id, run, seed, final_bankroll, spins_played, max_drawdown, busted`

## Offene Punkte
- Lauf-Ende: bei Pleite oder Erreichen des Ziels sofort, oder feste Spinzahl?
- Sprache: deutsche Oberfläche, englischer Code?
- Unit-Tests für Engine und Strategien?
