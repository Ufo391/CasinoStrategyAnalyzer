# Bekannte Systeme

Übliche Regeln bekannter Einsatzsysteme und die Punkte, die man mit dem Nutzer klären sollte. „Einheit“ = Basiseinsatz (`ctx.params.baseBet`). Einfache Chance = `rot`, `schwarz`, `gerade`, `ungerade`, `manque`, `passe`.

Schon im Repo (`strategies/`): Flat, Martingale, Grand Martingale, D'Alembert, Contra-D'Alembert, Fibonacci, Trinity, Infinity (Trinity für jedes Feld), Dutzend-Progression, Dutzend-Martingale, Zwei Dutzende, Romanovsky, Paroli, 1-3-2-6, Labouchère, Oscar's Grind, James Bond. Für eine Variante davon die vorhandene Datei als Vorlage nehmen und als neue Datei anlegen.

## Inhalt
- Progressionen nach Verlust: Grand Martingale, Labouchère, Oscar's Grind
- Progressionen nach Gewinn: Paroli, Contra-D'Alembert, 1-3-2-6
- Feste Muster: James Bond, Dutzend- und Kolonnen-Systeme, Abdeckung
- Verlaufsbasierte Systeme: Serien, „heiße Zahlen“

---

## Progressionen nach Verlust

### Grand Martingale
- Einfache Chance. Nach Verlust: Einsatz verdoppeln **plus eine Einheit**. Nach Gewinn: zurück auf eine Einheit.
- Klären: Verhalten am Tischmaximum (wie Martingale: neu beginnen).

### Labouchère (Streichsystem)
- Startliste, z. B. `[1, 2, 3, 4]` (Einheiten, als Parameter `sequence`). Einsatz = erste + letzte Zahl (bei nur einer Zahl: diese).
- Gewinn: erste und letzte Zahl streichen. Verlust: Einsatz (in Einheiten) hinten anhängen.
- Liste leer: Ziel erreicht (Summe der Startliste gewonnen), Liste neu beginnen.
- Klären: Startliste; was am Tischmaximum oder bei zu wenig Guthaben passiert (üblich: Liste neu beginnen); neu beginnen oder aufhören, wenn die Liste leer ist.

### Oscar's Grind
- Ziel je Serie: +1 Einheit. Start mit 1 Einheit.
- Gewinn: Einsatz um 1 Einheit erhöhen, aber nur so weit, dass ein weiterer Gewinn höchstens +1 Einheit Serienergebnis bringt. Verlust: Einsatz gleich lassen.
- Serienergebnis ≥ +1 Einheit: neue Serie mit 1 Einheit.
- Zustand: Serienergebnis (`ctx.state.seriesProfit`) und aktueller Einsatz.

## Progressionen nach Gewinn

### Paroli (Reverse Martingale)
- Einfache Chance. Nach Gewinn: Einsatz verdoppeln (Gewinn stehen lassen). Nach Verlust: zurück auf eine Einheit.
- Nach N Gewinnen in Folge (üblich 3, Parameter `maxWins`) Gewinn sichern und auf eine Einheit zurück.

### Contra-D'Alembert
- Umkehrung von D'Alembert: nach Gewinn +1 Einheit, nach Verlust −1 Einheit (nie unter 1 Einheit).

### 1-3-2-6
- Einsätze nach Gewinnen: 1, 3, 2, 6 Einheiten. Verlust oder vierter Gewinn: zurück auf 1.

## Feste Muster

### James Bond
- Je 200 Einheiten-Block (bei Basiseinsatz 10 also 20 Einheiten = 200): 140 auf `passe` (19–36), 50 auf `sixline` 13–18 (`fields: [13, 14, 15, 16, 17, 18]`), 10 auf `plein` 0.
- Skalierung über einen Parameter (z. B. `unit`, Verhältnis 14 : 5 : 1).
- Klären: Progression nach Verlust (oft keine, manchmal verdoppeln).

### Dutzend- oder Kolonnen-System
- Zwei Dutzende (oder Kolonnen) gleichzeitig setzen, z. B. das Dutzend, das zuletzt nicht kam. Nach Verlust Einsatz verdreifachen (oder nach Liste), nach Gewinn zurück.
- Klären: welche Dutzende (fest oder aus `ctx.history`), Progression, Verhalten bei Null.

### Abdeckung (Kombinationen)
- Mehrere Wetten pro Spin, z. B. Rot + Kolonne 2 (deckt viele Zahlen ab). Als Array zurückgeben.
- Gewinn/Verlust des Spins: Summe `result.payout`, nicht einzelne Wetten – klären, worauf die Progression schaut.

## Verlaufsbasierte Systeme

### Serien abwarten
- Erst setzen, wenn eine Farbe/Chance X-mal in Folge kam, dann auf das Gegenteil (siehe `strategies/custom-example.js`).
- `ctx.history` enthält die letzten 100 Ergebnisse (älteste zuerst); eigene Zähler in `ctx.state` sind bei langen Fenstern robuster.
- Klären: zählt Null als Serienbruch?

### Heiße oder kalte Zahlen
- Plein auf die Zahl(en), die in den letzten N Spins am häufigsten (heiß) oder am längsten nicht (kalt) kamen.
- Klären: Fenstergröße N, Anzahl Zahlen, Gleichstand-Regel (z. B. kleinste Zahl), Verhalten in den ersten N Spins (aussetzen).
- Hinweis an den Nutzer: Die Engine zieht jede Zahl gleich wahrscheinlich – solche Systeme ändern den Hausvorteil nicht.
