# Strategien

Bereich **Plan** im Menü (Adresse `#strategien`), ganz rechts. Strategien legen fest, wie viel und worauf gesetzt wird. Sie sind getrennt von der Spiel-Logik und lassen sich unabhängig testen.

## Schnittstelle
```js
export default {
  name: "Martingale",                          // Pflicht
  description: "Verdoppelt nach Verlust",       // optional
  params: { baseBet: 10, betType: "rot" },     // optional, in der Oberfläche änderbar
  paramLabels: { betType: "Wettart" },         // optional, kurze Beschriftung im Formular
  paramHelp: { betType: "Worauf gesetzt wird." }, // optional, Erklärung hinter dem „i“
  paramOptions: { betType: ["rot", "schwarz"] }, // optional, Auswahlliste im Formular
  init(ctx) {},                                // optional, bei Lauf-Start
  nextBets(ctx) -> [{ type, fields, amount }], // Pflicht: Wetten für den nächsten Spin
  onResult(ctx, result) {}                     // optional, nach jedem Spin
};
```

`paramLabels` gibt Parametern eine lesbare Beschriftung im Simulationsformular (sonst steht dort der Name aus `params`). Sie soll kurz sein (ein bis drei Wörter, z. B. „Vorsichtig unter %“), damit sie auch auf dem Handy in eine Zeile passt. Die ausführliche Erklärung gehört in `paramHelp`: Das Formular zeigt dafür ein „i“ neben der Beschriftung, das den Text aufklappt (Tooltips gibt es auf Touch-Geräten nicht). `paramHelp` muss ein Objekt mit Texten sein, sonst lehnt die Prüfung die Strategie ab. Der Optimizer zeigt den Text beim Überfahren des Parameternamens. `paramOptions` macht aus einem Parameter eine Auswahlliste; der Wert aus `params` ist die Vorauswahl.

Erlaubte Formen des Codes: `export default { ... }` (empfohlen, wie die mitgelieferten Dateien), `return { ... }` oder nur das Objekt `{ ... }`. `export default` darf auch eine Funktion sein, die das Objekt zurückgibt.

### Wetten
Eine Wette ist `{ type, fields, amount }`. `type` ist ein Code aus [SPIELE.md](SPIELE.md), z. B. `plein`, `split`, `rot`, `dutzend`. Beispiele:

```js
{ type: 'rot', amount: 10 }                          // einfache Chance, fields entfällt
{ type: 'plein', fields: [17], amount: 5 }
{ type: 'split', fields: [17, 18], amount: 5 }
{ type: 'corner', fields: [17, 18, 20, 21], amount: 5 }
{ type: 'dutzend', fields: [2], amount: 10 }         // 13–24
{ type: 'basket', fields: [0, '00', 1, 2, 3], amount: 5 } // nur amerikanisch
```

### Kontext `ctx`
| Feld | Bedeutung |
|---|---|
| `bankroll` | aktueller Kontostand (inklusive gefangener En-Prison-Einsätze) |
| `available` | frei verfügbarer Betrag für neue Wetten |
| `startBankroll` | Kontostand zu Lauf-Beginn |
| `spin` | Nummer des aktuellen Spins im Lauf (ab 1; in `nextBets` der kommende Spin) |
| `run` | Nummer des Laufs |
| `seed` | Seed des Laufs |
| `history` | letzte Ergebnisse (höchstens 100), älteste zuerst: `{ number, color, forced }` |
| `lastResult` | letztes Ergebnis `{ number, color, forced }` oder `null` |
| `limits` | Tischlimits `{ min, max, types, total }`: `min`/`max` = Standard je Wette, `types` = Limits je Feldtyp nach Auszahlung (z. B. `types[1]` für 1:1, nur gesetzte), `total` = `{ min, max }` für den Gesamteinsatz je Spin (`null` = keine Grenze). Siehe [SPIELE.md](SPIELE.md#tischlimits) |
| `limitFor(type)` | Grenzen einer Einzelwette dieser Art, z. B. `ctx.limitFor('rot')` → `{ min: 5, max: 3000 }`: Limit ihres Feldtyps, sonst Standard; das Maximum ist schon durch den höchsten Gesamteinsatz begrenzt. Nimmt auch eine Wette `{ type, … }` |
| `variant` | `european` oder `american` |
| `rule` | `none`, `la_partage` oder `en_prison` |
| `baseBet` | Basiseinsatz aus der Konfiguration |
| `params` | Parameter der Strategie, `params.baseBet` kommt aus dem Feld „Basiseinsatz“ |
| `lastBets` | Wetten des letzten Spins |
| `rejected` | abgelehnte Wetten des letzten Spins: `[{ bet, reason, code }]`, `code` z. B. `below_min`, `above_max`, `total_max`, `total_min`, `funds` |
| `imprisoned` | gefangene Einsätze bei En Prison |
| `state` | frei nutzbarer Speicher der Strategie, bleibt über Spins erhalten |

### Ergebnis `result`
`{ number, color, forced, bets, payout, rejected, bankroll }`. `bets` enthält für jede abgerechnete Wette `{ bet, won, payout, status }` (Status siehe [SPIELE.md](SPIELE.md)). `payout` ist die Summe des Spins.

## Regeln
- `nextBets` gibt ein Array zurück. Ein leeres Array bedeutet: diesen Spin aussetzen. Das Rad dreht sich trotzdem, der Spin zählt.
- Ein Einsatz unter dem Minimum oder über dem Maximum seines Feldtyps wird von der Engine abgelehnt (`ctx.limitFor(type)` nennt die Grenzen). Ebenso eine Wette, die den höchsten Gesamteinsatz je Spin oder das verfügbare Guthaben übersteigt (Wetten werden in Reihenfolge geprüft). Bleibt die Summe unter dem Mindest-Gesamteinsatz, werden alle Wetten des Spins abgelehnt. Die Strategie erhält dann einen Hinweis in `ctx.rejected`. Der Spin findet mit den übrigen Wetten statt.
- Für eigene Strategien: `ctx.limitFor(type)` statt `ctx.limits.min/max` verwenden. `ctx.limits.min/max` ist nur der Standard für Wettarten ohne eigene Grenze; an einem Tisch mit Limits je Feldtyp passt er nicht mehr zu jeder Wettart.
- Die Strategie sollte nie mehr als `ctx.available` setzen. Sonst wird die Wette abgelehnt, und der Lauf kann bis zur Sicherheitsgrenze laufen, ohne dass etwas passiert.
- Reicht das Geld nicht mehr für das Minimum, sollte die Strategie ihre Wette trotzdem zurückgeben (z. B. `Math.min(einsatz, ctx.available)`), nicht `[]`: Die Engine erkennt daran, dass sie nicht mehr setzen kann, und beendet den Lauf als pleite.
- Die Strategie darf keinen Zufall verwenden. Zufall kommt nur aus dem Seed. So bleiben Läufe reproduzierbar. `Math.random` wirft deshalb einen Fehler.
- Die Strategie darf nicht auf Netzwerk, DOM oder Speicher außerhalb von `state` zugreifen.
- Jeder Lauf beginnt mit einem frischen Strategie-Objekt und leerem `ctx.state`.
- Fehler in `init`, `nextBets` oder `onResult` brechen die Simulation ab. Die Oberfläche zeigt Meldung, Zeile, Lauf und Spin.

## Mitgelieferte Beispiele
Flat, Martingale, Grand Martingale, D'Alembert, Contra-D'Alembert, Fibonacci, Paroli, 1-3-2-6, Labouchère und Oscar's Grind setzen auf eine einfache Chance (`betType`, Standard `rot`). Alle setzen höchstens das verfügbare Guthaben. „Einheit“ heißt Basiseinsatz.

**Tischlimits je Feldtyp:** Alle mitgelieferten Strategien halten die Limits der Wettart ein, die sie setzen (siehe [SPIELE.md](SPIELE.md#tischlimits)):
- Liegt der Basiseinsatz unter dem Minimum der Wettart (bei einer einzelnen Wette auch unter dem Mindest-Gesamteinsatz), wird die Einheit auf dieses Minimum angehoben. Beispiel: Martingale mit Basis 2 an einem Tisch mit 10 € Minimum für 1:1 setzt 10, 20, 40 …
- „Über dem Tischmaximum“ heißt: über dem Maximum der Wettart, das durch den höchsten Gesamteinsatz je Spin begrenzt ist.
- Feste Muster mit mehreren Wetten (James Bond, Romanovsky, Zwei Dutzende) heben die Einheit an, bis jede Wette ihr Minimum und das Muster den Mindest-Gesamteinsatz erreicht, und verkleinern bzw. setzen die Progression zurück, sobald eine der Wetten über ihr Maximum käme. Bei James Bond begrenzt meist das Plein-Maximum die Verdopplung.
- Trinity und Infinity prüfen jede Teilwette gegen das Limit ihres Feldtyps und den ganzen Rundeneinsatz gegen das Gesamtlimit. Der Basiseinsatz wird auf den kleinsten Rundeneinsatz angehoben, der sich setzen lässt. Beispiel: Online-Tisch mit 0,10 € innen und 1 € für Dutzende, Trinity mit Basis 0,10: zwei Sixlines zu je 0,10 statt eines Dutzends.
- Mit nur Tischminimum und -maximum (ohne Limits je Feldtyp) spielen alle Strategien genau wie vor Version 0.6; das wurde beim Umbau Lauf für Lauf mit dem alten Code verglichen.

| Datei | Strategie |
|---|---|
| `flat.js` | immer derselbe Einsatz |
| `martingale.js` | Einsatz verdoppeln nach Verlust, nach Gewinn zurück zum Basiseinsatz. Über dem Tischmaximum beginnt die Reihe neu. |
| `dalembert.js` | Einsatz um eine Einheit (= Basiseinsatz) erhöhen nach Verlust, verringern nach Gewinn |
| `fibonacci.js` | Einsatz nach Fibonacci-Folge: nach Verlust einen Schritt vor, nach Gewinn zwei zurück |
| `trinity.js` | Martingale-Variante auf 2:1-Wetten, siehe unten |
| `infinity.js` | Trinity für jedes Feld von 1:1 bis 35:1: jede Stufe (k + 1 − g)-mal, dann × (k + 1) / g, siehe unten |
| `dutzend-progression.js` | ein Dutzend oder eine Kolonne (2:1), Einsatz 1, 1, 2, 3, 4, 6, 9, 14 … Einheiten: jeder Treffer holt die Serie mit +1 Einheit zurück |
| `dutzend-martingale.js` | ein Dutzend oder eine Kolonne, nach Fehlschlag mal 2 (oder 3), nach Treffer zurück |
| `zwei-dutzende.js` | zwei Dutzende oder Kolonnen (24 Zahlen), je Wette 1, 3, 9, 27 … Einheiten, Treffer beendet die Serie |
| `paroli.js` | umgekehrtes Martingale: nach Gewinn verdoppeln, nach drei Gewinnen (`maxWins`) oder einem Verlust zurück |
| `labouchere.js` | Streichsystem mit Startliste (`sequence`, Standard 1, 2, 3, 4) |
| `oscars-grind.js` | je Serie +1 Einheit: nach Gewinn eine Einheit mehr, nach Verlust gleich |
| `romanovsky.js` | zwei Dutzende (je 3 Einheiten) und zwei Corner im dritten (je 1): 32 von 37 Zahlen, Treffer +1, Fehlschlag −8 Einheiten |
| `james-bond.js` | festes Muster 14 / 5 / 1 Einheiten auf Passe, Sixline 13–18 und Null, optional verdoppeln nach Verlust (`progression`) |
| `grand-martingale.js` | nach Verlust verdoppeln plus eine Einheit (1, 3, 7, 15 …), nach Gewinn zurück |
| `1-3-2-6.js` | nach Gewinnen 1, 3, 2, 6 Einheiten, nach dem vierten Gewinn oder einem Verlust zurück |
| `contra-dalembert.js` | nach Gewinn eine Einheit mehr, nach Verlust eine weniger (mindestens 1) |
| `custom-example.js` | Vorlage, die alle Felder zeigt: nach X gleichen Farben auf die Gegenfarbe, dazu das am längsten fehlende Dutzend |

Bei En Prison zählt ein gefangener Einsatz für die Progressionen weder als Gewinn noch als Verlust.

### Trinity
- **Wetten:** immer genau 12 Zahlen aus 1–36 (nie 0 oder 00), so verteilt, dass jeder Treffer 2:1 auf den Rundeneinsatz zahlt. Die Platzierung ist zufällig, aber aus dem Seed des Laufs abgeleitet und damit reproduzierbar: Dutzend, Kolonne oder eine Mischung aus Plein, Split, Street, Corner und Sixline. Jede Wette bekommt Rundeneinsatz × (ihre Zahlen / 12). Gewählt werden nur Aufteilungen, bei denen jeder Betrag in Cent aufgeht und im Tischlimit liegt.
- **Zyklus:** beginnt mit dem Basiseinsatz B und endet mit dem ersten Gewinn. Jede Stufe wird zweimal gespielt, dann verdreifacht.
  - aggressiv: B, B, 3B, 3B, 9B, 9B, 27B … – ein Gewinn bringt über den Zyklus mindestens +1 B.
  - vorsichtig: B, B, B, 3B, 3B, 9B, 9B … – ein Gewinn bringt über den Zyklus mindestens ±0.
- **Modus:** zu Beginn jedes Zyklus festgelegt, gilt bis zu dessen Ende.
  - **Ohne Stufen** (`tierStep` = 0, Standard): Liegt der Kontostand unter `cautiousBelowPercent` % des Startkapitals (Standard 100), wird vorsichtig gespielt, sonst aggressiv. 0 = immer aggressiv, ein sehr hoher Wert = immer vorsichtig.
  - **Mit Stufen** (`tierStep` = S > 0, Startkapital C, p = `cautiousBelowPercent`): Stufe k beginnt bei C + k·S. Wird ein Stufenbeginn erreicht, gilt diese Stufe und es wird aggressiv gespielt. Vorsichtig wird es in Stufe 0 unter p % von C, in Stufe k ≥ 1 unter (C + k·S) − p % von S. Einmal vorsichtig, bleibt es vorsichtig, bis entweder der Stufenbeginn wieder erreicht ist (dann aggressiv) oder das Kapital auf den Beginn der Stufe darunter fällt (dann gilt diese Stufe, wieder aggressiv).

    | Beispiel: C = 1.000, S = 5.000, p = 50 % | Stufenbeginn | vorsichtig unter | vorsichtig bis |
    |---|---|---|---|
    | Stufe 0 | 1.000 | 500 | wieder 1.000 |
    | Stufe 1 | 6.000 | 3.500 | wieder 6.000 oder Fall auf 1.000 (→ Stufe 0) |
    | Stufe 2 | 11.000 | 8.500 | wieder 11.000 oder Fall auf 6.000 (→ Stufe 1) |

    Bei p = 30 % lägen die Schwellen bei 300, 4.500 und 9.500.
- **Guthaben reicht nicht:** Der Rest wird gesetzt (Rest auf ein Vielfaches von 12 Cent abgerundet, falls er sich sonst nicht exakt aufteilen lässt).
- **Tischmaximum:** gilt je Einzelwette. Große Einsätze werden fein verteilt (bis zu 12 Pleins). Passt selbst das nicht mehr unter das Maximum, endet der Zyklus und es geht mit B weiter.
- **Platzierung** (`placement`): `zufall` (Standard), `dutzend`, `kolonne` oder `verteilt`. Eine feste Vorgabe, die nicht ins Tischlimit passt, weicht auf die übrigen Arten aus.
- **Andere Felder:** Wie sich Stufen und Faktor für 5:1, Plein oder jede andere Auszahlung herleiten lassen (jede Stufe k-mal, dann ×(k + 1)), steht in [TRINITY_ALLGEMEIN.md](TRINITY_ALLGEMEIN.md).

### Infinity
Trinity verallgemeinert nach [TRINITY_ALLGEMEIN.md](TRINITY_ALLGEMEIN.md). Gleiches Muster, aber das Feld ist wählbar.
- **Feld** (`field`): `1:1`, `2:1`, `3:1`, `5:1`, `8:1`, `11:1`, `17:1` oder `35:1`. Gesetzt werden m = 36 / (k + 1) Zahlen aus 1–36 (18, 12, 9, 6, 4, 3, 2 oder 1), nie 0 oder 00.
- **Garantie** (`guarantee`, g, Standard 1): Mindestgewinn je Zyklus in Basiseinsätzen, 1 bis k (größere Werte werden auf k begrenzt). Daraus Spiele je Stufe r = k + 1 − g und Faktor f = (k + 1) / g.

  | Feld | g = 1 | flacher |
  |---|---|---|
  | 1:1 | 1, 2, 4, 8 … (Martingale) | – |
  | 2:1 | B, B, 3B, 3B, 9B … (genau Trinity) | g = 2: ×1,5 je Runde |
  | 5:1 | B fünfmal, 6B fünfmal, 36B … | g = 3: B dreimal, 2B dreimal, 4B …; g = 4: B, B, 1,5B, 1,5B … |
  | 35:1 | B 35-mal, 36B 35-mal … | g = 9: B 27-mal, 4B 27-mal … |
- **Vorsichtig:** erste Stufe (k + 1)-mal, danach dieselben Stufen; ein Treffer bringt dann mindestens ±0. Wann vorsichtig gespielt wird, regeln `cautiousBelowPercent` und `tierStep` genau wie bei Trinity.
- **Krumme Faktoren** (z. B. 5:1 mit g = 4 → 1,5): Jeder Einsatz wird auf Cent aufgerundet und mindestens so hoch gewählt, dass die Bilanzregel gilt (k × Einsatz ≥ Verluste im Zyklus + g × B).
- **Platzierung** (`placement`): `zufall` (Standard), `ganz` (eine Wette über alle m Zahlen: einfache Chance, Dutzend oder Kolonne, Sixline, Corner, Street, Split, Plein) oder `verteilt` (Innenwetten, die zusammen genau m Zahlen abdecken, Einsatz anteilig; jeder Treffer zahlt k:1). 3:1 hat keine ganze Wette und wird immer verteilt; dabei wird der Einsatz auf ein Vielfaches von 3 Cent aufgerundet (bei B = 10 also 10,02). Eine einzelne Zahl lässt sich nicht verteilen. Bei 1:1 gelten La Partage und En Prison nur für die ganze Wette.
- **Tischminimum** gilt je Einzelwette, auch für aufgeteilte Einsätze. Der Basiseinsatz wird deshalb mindestens auf den kleinsten Rundeneinsatz angehoben, der sich setzen lässt: mit ganzer Wette das Tischminimum, bei 3:1 drei Streets, also 3 × Tischminimum (Basiseinsatz 0,10 bei Minimum 0,10 → 0,30 je Runde). Reicht bei 3:1 der Rest nicht mehr für drei Streets, geht er auf eine Street. Lässt sich selbst der Basiseinsatz nicht setzen (z. B. Plein über dem Tischmaximum), bricht die Simulation mit einer Meldung ab.
- **Rest, Tischmaximum, Zufall** wie bei Trinity: Rest setzen, wenn das Guthaben nicht reicht; passt ein Einsatz auch fein verteilt nicht unter das Tischmaximum, beginnt ein neuer Zyklus mit B (bei Plein und Maximum 100 also schon nach 35 Fehlschlägen). Die Platzierung kommt aus dem Seed des Laufs.
- Mit `2:1` und Garantie 1 spielt Infinity exakt dieselben Wetten wie Trinity (gleicher Zufall); ein Test sichert das.
- Zum Untersuchen: in der Optimierung `field` und `guarantee` auf „variieren“ stellen, siehe [TRINITY_ALLGEMEIN.md](TRINITY_ALLGEMEIN.md#83-in-der-app-untersuchen).

### Weitere bekannte Systeme
Alle mit den üblichen Regeln; Abweichungen und Grenzfälle stehen auch als Kommentar im Code.

- **Dutzend-Progression:** setzt immer auf dasselbe Dutzend (`kind` = `dutzend` oder `kolonne`, `field` = 1, 2 oder 3). Einsatz in Einheiten = aufgerundet (Verlust der Serie + 1) / 2, ergibt 1, 1, 2, 3, 4, 6, 9, 14, 21, 31, 47 … Ein Treffer zahlt 2:1 und holt damit alle Verluste der Serie plus mindestens 1 Einheit zurück. Null verliert. Über dem Tischmaximum beginnt eine neue Serie.
- **Zwei Dutzende:** zwei Dutzende oder Kolonnen mit gleichem Einsatz (`choice`: `1+2`, `1+3`, `2+3` oder `gegen letztes` = die beiden, die zuletzt nicht kamen; nach Null bleibt die vorige Wahl). Treffer netto +1 Einsatz, Fehlschlag −2 Einsätze. Nach einem Fehlschlag mal `factor` (Standard 3), dann bringt jeder Treffer +1 Einheit über den Rückstand. Reicht das Guthaben nicht für zwei Wetten über dem Tischminimum, geht der Rest auf ein Dutzend.
- **Dutzend-Martingale:** dieselbe Wette wie die Dutzend-Progression, aber nach jedem Fehlschlag mal `factor` (2 oder 3): 1, 2, 4, 8 … bzw. 1, 3, 9, 27 … Ein Treffer nach n Fehlschlägen bringt bei Faktor 2 +2ⁿ + 1 Einheiten. Über dem Tischmaximum neue Serie.
- **Romanovsky:** je Runde 8 Einheiten: 3 auf jedes von zwei Dutzenden (`dozens`: `1+2`, `1+3`, `2+3`), je 1 auf zwei Corner im dritten Dutzend, die dessen erste beiden Kolonnen abdecken (bei `1+2`: 25/26/28/29 und 31/32/34/35). 32 von 37 Zahlen bringen +1 Einheit, die übrigen 5 (bei `1+2`: 0, 27, 30, 33, 36) kosten 8 Einheiten. Ohne Progression; zu wenig Guthaben oder Tischmaximum verkleinern das Muster im Verhältnis.
- **Grand Martingale:** nach Verlust doppelter Einsatz plus eine Einheit (1, 3, 7, 15, 31 …), nach Gewinn zurück. Ein Gewinn bringt +1 Einheit je Runde der Serie. Über dem Tischmaximum neue Serie.
- **1-3-2-6:** nach Gewinnen 1, 3, 2, 6 Einheiten; nach dem vierten Gewinn (+12 Einheiten) oder einem Verlust zurück auf 1. Eine Serie kostet höchstens 2 Einheiten.
- **Contra-D'Alembert:** nach Gewinn eine Einheit mehr, nach Verlust eine weniger, nie unter 1 Einheit. Über dem Tischmaximum zurück auf 1.
- **Paroli:** nach Gewinn verdoppeln (Gewinn stehen lassen), nach `maxWins` Gewinnen in Folge (Standard 3, also +7 Einheiten) oder nach einem Verlust zurück auf 1 Einheit. Über dem Tischmaximum zurück auf 1 Einheit.
- **Labouchère:** Einsatz = erste + letzte Zahl der Liste (bei einer Zahl diese). Gewinn streicht beide, Verlust hängt den Einsatz hinten an. Leere Liste: Summe der Startliste gewonnen, Liste beginnt neu. Über dem Tischmaximum beginnt die Liste neu (Rückstand abgeschrieben).
- **Oscar's Grind:** Serie mit 1 Einheit. Gewinn: eine Einheit mehr, aber höchstens so viel, dass ein weiterer Gewinn die Serie mit +1 Einheit abschließt. Verlust: Einsatz bleibt. Serienergebnis ist die tatsächliche Änderung des Kontostands (La Partage und En Prison zählen dadurch richtig).
- **James Bond:** je Runde 20 Einheiten: 14 auf Passe (19–36), 5 auf die Sixline 13–18, 1 auf die Null; deckt 25 von 37 Zahlen ab. Ergebnis bei Einheit 10: 19–36 +80, 13–18 +100, 0 +160, 1–12 −200. Mit `progression` = `verdoppeln` wird nach einer Verlustrunde verdoppelt, bis Tischmaximum oder Guthaben nicht mehr reichen. Zu wenig Guthaben oder Tischmaximum: das Muster wird im Verhältnis verkleinert, Teile unter dem Tischminimum entfallen.
- **La Partage / En Prison** gelten nur für einfache Chancen. Ein halber Verlust (La Partage) zählt für Paroli, Labouchère, Grand Martingale, 1-3-2-6 und Contra-D'Alembert als Verlust; ein gefangener Einsatz (En Prison) zählt weder als Gewinn noch als Verlust.

### Vergleich mit gleichen Einstellungen
Alle Strategien mit denselben Einstellungen: Startkapital 1.000, Basiseinsatz 10, Tischlimit 1–1.000, europäisch ohne Sonderregel, 2.000 Läufe, Seed 1. Nachrechnen lässt sich das in der App mit genau diesen Werten. Bei 2.000 Läufen schwanken Anteile um etwa ±1 bis 2 Prozentpunkte; kleinere Unterschiede sind Zufall. James Bond setzt je Runde 20 Einheiten (200), Romanovsky 8 Einheiten (80), Zwei Dutzende 2 Einheiten; alle anderen beginnen mit 1 Einheit (Trinity verteilt sie auf 12 Zahlen).

**A: Lauf endet bei Pleite oder nach 200 Spins**

| Strategie | Ø Ende | Median | Pleite | im Plus | Ø Peak | Peak ≥ 1.500 | Ø Spins | Ø Drawdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trinity | 883 | 0 | 74,7 % | 23,8 % | 2.204 | 61,1 % | 101 | 89,0 % |
| Dutzend-Progression | 960 | 155 | 49,9 % | 48,3 % | 1.696 | 63,6 % | 143 | 73,9 % |
| Dutzend-Martingale | 930 | 0 | 73,8 % | 24,6 % | 2.427 | 59,9 % | 90 | 90,0 % |
| Zwei Dutzende | 769 | 0 | 58,6 % | 38,5 % | 1.639 | 54,9 % | 135 | 77,0 % |
| Romanovsky | 582 | 570 | 15,2 % | 19,8 % | 1.166 | 5,0 % | 192 | 62,4 % |
| James Bond | 490 | 0 | 76,4 % | 19,2 % | 1.886 | 54,8 % | 96 | 92,8 % |
| Martingale | 854 | 590 | 45,8 % | 39,1 % | 1.609 | 59,1 % | 144 | 71,8 % |
| Grand Martingale | 828 | 0 | 58,8 % | 35,8 % | 1.883 | 60,9 % | 125 | 81,4 % |
| Labouchère | 758 | 0 | 75,6 % | 23,5 % | 2.090 | 61,2 % | 97 | 90,4 % |
| Fibonacci | 891 | 1.260 | 31,4 % | 63,1 % | 1.292 | 5,8 % | 168 | 56,1 % |
| D'Alembert | 748 | 0 | 53,0 % | 40,5 % | 1.551 | 52,7 % | 147 | 77,9 % |
| Oscar's Grind | 849 | 1.190 | 31,2 % | 60,7 % | 1.275 | 3,7 % | 172 | 58,4 % |
| Paroli | 916 | 910 | 0,0 % | 36,9 % | 1.176 | 4,8 % | 200 | 32,7 % |
| 1-3-2-6 | 902 | 890 | 0,3 % | 35,9 % | 1.217 | 9,8 % | 200 | 38,6 % |
| Contra-D'Alembert | 646 | 200 | 40,3 % | 21,3 % | 1.861 | 47,9 % | 195 | 88,6 % |
| Flat | 948 | 940 | 0,0 % | 33,6 % | 1.084 | 0,0 % | 200 | 18,1 % |

**B: Lauf endet bei Pleite oder bei 2.000 (Kapital verdoppelt)**, höchstens 100.000 Spins

| Strategie | Ø Ende | Median | Pleite | Ziel erreicht | Ø Peak | Peak ≥ 1.500 | Ø Spins | Ø Drawdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trinity | 920 | 0 | 57,0 % | 43,0 % | 1.692 | 61,1 % | 63 | 74,4 % |
| Dutzend-Progression | 959 | 0 | 52,2 % | 47,9 % | 1.678 | 65,0 % | 144 | 73,2 % |
| Dutzend-Martingale | 960 | 0 | 55,0 % | 45,0 % | 1.688 | 59,9 % | 35 | 71,8 % |
| Zwei Dutzende | 799 | 0 | 60,1 % | 39,9 % | 1.617 | 58,3 % | 139 | 74,2 % |
| Romanovsky | 15 | 0 | 99,3 % | 0,8 % | 1.195 | 8,7 % | 464 | 99,4 % |
| James Bond | 703 | 0 | 65,4 % | 34,6 % | 1.584 | 54,8 % | 55 | 80,7 % |
| Martingale | 828 | 0 | 58,6 % | 41,4 % | 1.633 | 60,3 % | 172 | 74,8 % |
| Grand Martingale | 878 | 0 | 56,3 % | 43,7 % | 1.648 | 61,1 % | 94 | 72,8 % |
| Labouchère | 854 | 0 | 57,4 % | 42,7 % | 1.633 | 61,2 % | 55 | 76,5 % |
| Fibonacci | 735 | 0 | 63,2 % | 36,8 % | 1.596 | 56,3 % | 363 | 79,9 % |
| D'Alembert | 700 | 0 | 65,3 % | 34,8 % | 1.582 | 53,2 % | 159 | 83,0 % |
| Oscar's Grind | 679 | 0 | 66,1 % | 34,0 % | 1.569 | 53,4 % | 371 | 84,5 % |
| Paroli | 172 | 0 | 91,5 % | 8,6 % | 1.370 | 29,1 % | 1.809 | 95,2 % |
| 1-3-2-6 | 279 | 0 | 86,2 % | 13,9 % | 1.426 | 37,4 % | 1.417 | 92,5 % |
| Contra-D'Alembert | 743 | 0 | 64,3 % | 35,8 % | 1.594 | 53,1 % | 179 | 82,2 % |
| Flat | 8 | 0 | 99,6 % | 0,4 % | 1.176 | 5,8 % | 3.633 | 99,7 % |

Was sich daraus ablesen lässt:
- **Ziel erreichen hängt vom Umsatz ab.** Im Mittel verliert man den Hausvorteil (2,7 % europäisch) auf alles, was man insgesamt setzt. Wer mit wenigen, großen Einsätzen zum Ziel kommt, verdoppelt öfter: Dutzend-Progression 47,9 %, Dutzend-Martingale 45,0 %, Grand Martingale 43,7 %, Trinity 43,0 %. Flat (0,4 %), Romanovsky (0,8 %), Paroli (8,6 %) und 1-3-2-6 (13,9 %) setzen lange kleine Beträge und werden vom Hausvorteil zermürbt. Zum Vergleich: alles auf einmal auf Rot ergäbe 48,6 % (18 von 37). Über 50 % kommt beim Verdoppeln keine Strategie, weil der erwartete Endstand immer unter dem Startkapital liegt.
- **Gleiche Wette, unterschiedlich steile Progression:** Trinity, Dutzend-Progression und Dutzend-Martingale setzen alle 2:1 auf 12 Zahlen. In A:
  - Dutzend-Progression (1, 1, 2, 3, 4, 6 … nur so viel, dass ein Treffer +1 Einheit bringt): Pleite 49,9 %, große Peaks 63,6 %, Ø Peak 1.696.
  - Trinity (B, B, 3B, 3B, 9B …): Pleite 74,7 %, große Peaks 61,1 %, Ø Peak 2.204.
  - Dutzend-Martingale (1, 2, 4, 8 …): Pleite 73,8 %, große Peaks 59,9 %, Ø Peak 2.427.
  Die steileren Progressionen (Trinity, Dutzend-Martingale) erreichen höhere Peaks, sind aber rund 1,5-mal so oft pleite wie die flache; der Anteil großer Peaks bleibt fast gleich. Zwischen Trinity und Dutzend-Martingale liegen die Pleite-Quoten im Rahmen der Schwankung. Ein Ansatz für eine Trinity-Variante: flachere Stufen, wenn das Ziel „oft einen großen Peak, selten pleite“ ist.
- **Viele Zahlen abdecken heißt nicht sicher.** Romanovsky trifft in 32 von 37 Spins, gewinnt aber je Treffer nur 1 Einheit und verliert bei einem Fehlschlag 8. In A ist es selten pleite (15,2 %), endet aber im Mittel mit am tiefsten (582, nur James Bond liegt mit 490 darunter) – der Hausvorteil auf 8 Einheiten je Runde. Zwei Dutzende (24 Zahlen) liegt dazwischen.
- **Positive Progressionen** (Paroli, 1-3-2-6) sind in 200 Spins fast nie pleite und verlieren wenig, bringen aber selten große Peaks (4,8 % und 9,8 %). Contra-D'Alembert ist die Ausnahme: ohne Obergrenze wächst der Einsatz in Gewinnphasen stark, Pleite 40,3 %.
- **Oscar's Grind** und **Fibonacci** enden in A am häufigsten im Plus (60,7 % und 63,1 %, Median über 1.000), aber mit kleinen Gewinnen: große Peaks sind selten (3,7 % und 5,8 %).
- Keine Strategie hat einen positiven Erwartungswert: Ø Ende liegt bei allen unter dem Startkapital. Die Systeme verschieben nur, wie sich Gewinne und Verluste verteilen.

## Verwaltung im Browser
- **Aktiv/inaktiv:** Der Schalter neben jeder Strategie in der Liste setzt sie aktiv oder inaktiv, wie bei den Jetons. Nur aktive Strategien stehen im Simulator und im Optimizer zur Auswahl; inaktive bleiben im Editor erreichbar. Mindestens eine Strategie bleibt aktiv. Neue und hochgeladene Strategien sind aktiv. Über der Liste steht, wie viele aktiv sind.
- Ist im Simulator oder Optimizer gerade eine Strategie gewählt, die abgeschaltet wird, bleibt sie dort mit dem Zusatz „(inaktiv)“ stehen, bis eine andere gewählt wird. Ebenso, wenn eine inaktive Strategie über „Im Simulator verwenden“, einen Vergleichseintrag oder den Optimizer übernommen wird. So ändert das Abschalten keine laufende Einstellung.
- Gespeichert unter `casino-sim:strategiesInactive` (Liste der inaktiven ids).
- **Speichern:** Eigene Strategien werden im localStorage abgelegt. Mitgelieferte Strategien sind schreibgeschützt; Speichern legt eine Kopie an.
- **Parameter:** Die Werte aus `params` erscheinen im Simulationsformular und lassen sich dort ändern, ohne den Code anzufassen. Geänderte Werte werden je Strategie gespeichert.
- **Download:** Strategie als `.js`-Datei (nur Code) oder `.json`.
- **Upload:** `.js`- oder `.json`-Datei lesen, prüfen (Pflichtfelder vorhanden, Code lädt fehlerfrei) und als eigene Strategie übernehmen. Vorher erscheint eine Warnung zu fremdem Code.
- Vor dem Ausführen wird der Code im Worker geladen. Syntaxfehler werden mit Zeile angezeigt und im Editor markiert.

### Code-Editor
- Syntax-Hervorhebung mit den Farben von VS Code (Light+ im hellen, Dark+ im dunklen Modus), Zeilennummern, aktive Zeile, passende Klammern, automatisches Schließen von Klammern und Anführungszeichen, Vorschläge beim Tippen.
- **Falten wie in VS Code:** Der Pfeil links neben der Zeilennummer klappt eine Funktion, ein Objekt oder einen Block ein und aus. „Alles einklappen“ und „Alles ausklappen“ stehen über dem Editor.
- Tastenkürzel (auf dem Mac Cmd statt Strg): Strg+F suchen und ersetzen, Strg+/ Zeile auskommentieren, Strg+Z / Strg+Y rückgängig / wiederholen, Tab rückt ein. Falten: Strg+Umschalt+[ bzw. ] (Mac: Cmd+Alt+[ bzw. ]) an der Cursor-Stelle, Strg+Alt+[ bzw. ] alles. Escape und danach Tab verlässt den Editor mit der Tastatur.
- Ein Syntaxfehler aus „Prüfen“ wird in der Zeile rot unterstrichen und links mit einem Punkt markiert; „Zur Zeile“ springt hin.
- Der Editor (CodeMirror 6) wird erst geladen, wenn der Bereich „Strategien“ geöffnet wird. Klappt das nicht, bleibt ein einfaches Textfeld mit Zeilennummern.

### JSON-Format
```json
{
  "format": "casino-strategy",
  "version": 1,
  "name": "Martingale",
  "params": { "baseBet": 10, "betType": "rot" },
  "code": "export default { ... }"
}
```
Pflicht ist `code`. Der angezeigte Name kommt aus dem Code. `params` aus der Datei überschreiben beim Hochladen die Standardwerte des Codes.

## Strategie per Claude-Skill umsetzen
Im Repo liegt der Projekt-Skill `.claude/skills/strategie-implementieren/`. Claude Code nutzt ihn automatisch, wenn man im Repo um eine Strategie bittet, z. B. „Implementiere mir Paroli mit drei Gewinnen“ oder „Setz nach zwei Verlusten auf Schwarz und verdopple“. Der Skill klärt offene Regeln, schreibt die Datei nach dieser Schnittstelle, prüft sie mit festen Ergebnissen (`scripts/check-strategy.mjs`), ergänzt einen Test und trägt sie in `strategies/index.js` ein.

Das Prüfskript lässt sich auch direkt nutzen:
```sh
node .claude/skills/strategie-implementieren/scripts/check-strategy.mjs strategies/martingale.js --forced "2,2,1"
```

## Strategie testen
- In Play lassen sich Wetten einzeln prüfen (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).
- Im Debug-Modus (Schalter „Debug-Funktionen anzeigen“ in den Einstellungen) lässt sich ein fester Verlauf vorgeben, um Grenzfälle gezielt auszulösen. Das Lauf-Protokoll unter dem Ergebnis zeigt jeden Spin mit Wetten und Kontostand.
- Mit festem Seed läuft jede Strategie reproduzierbar.
