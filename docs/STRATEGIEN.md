# Strategien

Strategien legen fest, wie viel und worauf gesetzt wird. Sie sind getrennt von der Spiel-Logik und lassen sich unabhängig testen.

## Schnittstelle
```js
export default {
  name: "Martingale",                          // Pflicht
  description: "Verdoppelt nach Verlust",       // optional
  params: { baseBet: 10, betType: "rot" },     // optional, in der Oberfläche änderbar
  paramLabels: { betType: "Wettart" },         // optional, Beschriftung im Formular
  paramOptions: { betType: ["rot", "schwarz"] }, // optional, Auswahlliste im Formular
  init(ctx) {},                                // optional, bei Lauf-Start
  nextBets(ctx) -> [{ type, fields, amount }], // Pflicht: Wetten für den nächsten Spin
  onResult(ctx, result) {}                     // optional, nach jedem Spin
};
```

`paramLabels` gibt Parametern eine lesbare Beschriftung im Simulationsformular (sonst steht dort der Name aus `params`). `paramOptions` macht aus einem Parameter eine Auswahlliste; der Wert aus `params` ist die Vorauswahl.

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
| `limits` | Tischlimit `{ min, max }` pro Wette |
| `variant` | `european` oder `american` |
| `rule` | `none`, `la_partage` oder `en_prison` |
| `baseBet` | Basiseinsatz aus der Konfiguration |
| `params` | Parameter der Strategie, `params.baseBet` kommt aus dem Feld „Basiseinsatz“ |
| `lastBets` | Wetten des letzten Spins |
| `rejected` | abgelehnte Wetten des letzten Spins: `[{ bet, reason }]` |
| `imprisoned` | gefangene Einsätze bei En Prison |
| `state` | frei nutzbarer Speicher der Strategie, bleibt über Spins erhalten |

### Ergebnis `result`
`{ number, color, forced, bets, payout, rejected, bankroll }`. `bets` enthält für jede abgerechnete Wette `{ bet, won, payout, status }` (Status siehe [SPIELE.md](SPIELE.md)). `payout` ist die Summe des Spins.

## Regeln
- `nextBets` gibt ein Array zurück. Ein leeres Array bedeutet: diesen Spin aussetzen. Das Rad dreht sich trotzdem, der Spin zählt.
- Ein Einsatz unter dem Minimum oder über dem Maximum des Tisches wird von der Engine abgelehnt. Ebenso eine Wette, die das verfügbare Guthaben übersteigt (Wetten werden in Reihenfolge geprüft). Die Strategie erhält dann einen Hinweis in `ctx.rejected`. Der Spin findet mit den übrigen Wetten statt.
- Die Strategie sollte nie mehr als `ctx.available` setzen. Sonst wird die Wette abgelehnt, und der Lauf kann bis zur Sicherheitsgrenze laufen, ohne dass etwas passiert.
- Die Strategie darf keinen Zufall verwenden. Zufall kommt nur aus dem Seed. So bleiben Läufe reproduzierbar. `Math.random` wirft deshalb einen Fehler.
- Die Strategie darf nicht auf Netzwerk, DOM oder Speicher außerhalb von `state` zugreifen.
- Jeder Lauf beginnt mit einem frischen Strategie-Objekt und leerem `ctx.state`.
- Fehler in `init`, `nextBets` oder `onResult` brechen die Simulation ab. Die Oberfläche zeigt Meldung, Zeile, Lauf und Spin.

## Mitgelieferte Beispiele
Flat, Martingale, D'Alembert, Fibonacci, Paroli, Labouchère und Oscar's Grind setzen auf eine einfache Chance (`betType`, Standard `rot`). Alle setzen höchstens das verfügbare Guthaben. „Einheit“ heißt Basiseinsatz.

| Datei | Strategie |
|---|---|
| `flat.js` | immer derselbe Einsatz |
| `martingale.js` | Einsatz verdoppeln nach Verlust, nach Gewinn zurück zum Basiseinsatz. Über dem Tischmaximum beginnt die Reihe neu. |
| `dalembert.js` | Einsatz um eine Einheit (= Basiseinsatz) erhöhen nach Verlust, verringern nach Gewinn |
| `fibonacci.js` | Einsatz nach Fibonacci-Folge: nach Verlust einen Schritt vor, nach Gewinn zwei zurück |
| `trinity.js` | Martingale-Variante auf 2:1-Wetten, siehe unten |
| `dutzend-progression.js` | ein Dutzend oder eine Kolonne (2:1), Einsatz 1, 1, 2, 3, 4, 6, 9, 14 … Einheiten: jeder Treffer holt die Serie mit +1 Einheit zurück |
| `zwei-dutzende.js` | zwei Dutzende oder Kolonnen (24 Zahlen), je Wette 1, 3, 9, 27 … Einheiten, Treffer beendet die Serie |
| `paroli.js` | umgekehrtes Martingale: nach Gewinn verdoppeln, nach drei Gewinnen (`maxWins`) oder einem Verlust zurück |
| `labouchere.js` | Streichsystem mit Startliste (`sequence`, Standard 1, 2, 3, 4) |
| `oscars-grind.js` | je Serie +1 Einheit: nach Gewinn eine Einheit mehr, nach Verlust gleich |
| `james-bond.js` | festes Muster 14 / 5 / 1 Einheiten auf Passe, Sixline 13–18 und Null, optional verdoppeln nach Verlust (`progression`) |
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

### Weitere bekannte Systeme
Alle mit den üblichen Regeln; Abweichungen und Grenzfälle stehen auch als Kommentar im Code.

- **Dutzend-Progression:** setzt immer auf dasselbe Dutzend (`kind` = `dutzend` oder `kolonne`, `field` = 1, 2 oder 3). Einsatz in Einheiten = aufgerundet (Verlust der Serie + 1) / 2, ergibt 1, 1, 2, 3, 4, 6, 9, 14, 21, 31, 47 … Ein Treffer zahlt 2:1 und holt damit alle Verluste der Serie plus mindestens 1 Einheit zurück. Null verliert. Über dem Tischmaximum beginnt eine neue Serie.
- **Zwei Dutzende:** zwei Dutzende oder Kolonnen mit gleichem Einsatz (`choice`: `1+2`, `1+3`, `2+3` oder `gegen letztes` = die beiden, die zuletzt nicht kamen; nach Null bleibt die vorige Wahl). Treffer netto +1 Einsatz, Fehlschlag −2 Einsätze. Nach einem Fehlschlag mal `factor` (Standard 3), dann bringt jeder Treffer +1 Einheit über den Rückstand. Reicht das Guthaben nicht für zwei Wetten über dem Tischminimum, geht der Rest auf ein Dutzend.
- **Paroli:** nach Gewinn verdoppeln (Gewinn stehen lassen), nach `maxWins` Gewinnen in Folge (Standard 3, also +7 Einheiten) oder nach einem Verlust zurück auf 1 Einheit. Über dem Tischmaximum zurück auf 1 Einheit.
- **Labouchère:** Einsatz = erste + letzte Zahl der Liste (bei einer Zahl diese). Gewinn streicht beide, Verlust hängt den Einsatz hinten an. Leere Liste: Summe der Startliste gewonnen, Liste beginnt neu. Über dem Tischmaximum beginnt die Liste neu (Rückstand abgeschrieben).
- **Oscar's Grind:** Serie mit 1 Einheit. Gewinn: eine Einheit mehr, aber höchstens so viel, dass ein weiterer Gewinn die Serie mit +1 Einheit abschließt. Verlust: Einsatz bleibt. Serienergebnis ist die tatsächliche Änderung des Kontostands (La Partage und En Prison zählen dadurch richtig).
- **James Bond:** je Runde 20 Einheiten: 14 auf Passe (19–36), 5 auf die Sixline 13–18, 1 auf die Null; deckt 25 von 37 Zahlen ab. Ergebnis bei Einheit 10: 19–36 +80, 13–18 +100, 0 +160, 1–12 −200. Mit `progression` = `verdoppeln` wird nach einer Verlustrunde verdoppelt, bis Tischmaximum oder Guthaben nicht mehr reichen. Zu wenig Guthaben oder Tischmaximum: das Muster wird im Verhältnis verkleinert, Teile unter dem Tischminimum entfallen.
- **La Partage / En Prison** gelten nur für einfache Chancen. Ein halber Verlust (La Partage) zählt für Paroli und Labouchère als Verlust; ein gefangener Einsatz (En Prison) zählt weder als Gewinn noch als Verlust.

### Vergleich mit gleichen Einstellungen
Alle Strategien mit denselben Einstellungen: Startkapital 1.000, Basiseinsatz 10, Tischlimit 1–1.000, europäisch ohne Sonderregel, 2.000 Läufe, Seed 1. Nachrechnen lässt sich das in der App mit genau diesen Werten. Bei 2.000 Läufen schwanken Anteile um etwa ±1 bis 2 Prozentpunkte; kleinere Unterschiede sind Zufall. James Bond setzt je Runde 20 Einheiten (200), alle anderen beginnen mit 1 Einheit (Trinity verteilt sie auf 12 Zahlen).

**A: Lauf endet bei Pleite oder nach 200 Spins**

| Strategie | Ø Ende | Median | Pleite | im Plus | Ø Peak | Peak ≥ 1.500 | Ø Spins | Ø Drawdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trinity | 883 | 0 | 74,7 % | 23,8 % | 2.204 | 61,1 % | 101 | 89,0 % |
| Martingale | 854 | 590 | 45,8 % | 39,1 % | 1.609 | 59,1 % | 144 | 71,8 % |
| Dutzend-Progression | 960 | 155 | 49,9 % | 48,3 % | 1.696 | 63,6 % | 143 | 73,9 % |
| Zwei Dutzende | 769 | 0 | 58,6 % | 38,5 % | 1.639 | 54,9 % | 135 | 77,0 % |
| Paroli | 916 | 910 | 0,0 % | 36,9 % | 1.176 | 4,8 % | 200 | 32,7 % |
| Labouchère | 758 | 0 | 75,6 % | 23,5 % | 2.090 | 61,2 % | 97 | 90,4 % |
| Oscar's Grind | 849 | 1.190 | 31,2 % | 60,7 % | 1.275 | 3,7 % | 172 | 58,4 % |
| James Bond | 490 | 0 | 76,4 % | 19,2 % | 1.886 | 54,8 % | 96 | 92,8 % |
| Fibonacci | 891 | 1.260 | 31,4 % | 63,1 % | 1.292 | 5,8 % | 168 | 56,1 % |
| D'Alembert | 748 | 0 | 53,0 % | 40,5 % | 1.551 | 52,7 % | 147 | 77,9 % |
| Flat | 948 | 940 | 0,0 % | 33,6 % | 1.084 | 0,0 % | 200 | 18,1 % |

**B: Lauf endet bei Pleite oder bei 2.000 (Kapital verdoppelt)**, höchstens 100.000 Spins

| Strategie | Ø Ende | Median | Pleite | Ziel erreicht | Ø Peak | Peak ≥ 1.500 | Ø Spins | Ø Drawdown |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Trinity | 920 | 0 | 57,0 % | 43,0 % | 1.692 | 61,1 % | 63 | 74,4 % |
| Martingale | 828 | 0 | 58,6 % | 41,4 % | 1.633 | 60,3 % | 172 | 74,8 % |
| Dutzend-Progression | 959 | 0 | 52,2 % | 47,9 % | 1.678 | 65,0 % | 144 | 73,2 % |
| Zwei Dutzende | 799 | 0 | 60,1 % | 39,9 % | 1.617 | 58,3 % | 139 | 74,2 % |
| Paroli | 172 | 0 | 91,5 % | 8,6 % | 1.370 | 29,1 % | 1.809 | 95,2 % |
| Labouchère | 854 | 0 | 57,4 % | 42,7 % | 1.633 | 61,2 % | 55 | 76,5 % |
| Oscar's Grind | 679 | 0 | 66,1 % | 34,0 % | 1.569 | 53,4 % | 371 | 84,5 % |
| James Bond | 703 | 0 | 65,4 % | 34,6 % | 1.584 | 54,8 % | 55 | 80,7 % |
| Fibonacci | 735 | 0 | 63,2 % | 36,8 % | 1.596 | 56,3 % | 363 | 79,9 % |
| D'Alembert | 700 | 0 | 65,3 % | 34,8 % | 1.582 | 53,2 % | 159 | 83,0 % |
| Flat | 8 | 0 | 99,6 % | 0,4 % | 1.176 | 5,8 % | 3.633 | 99,7 % |

Was sich daraus ablesen lässt:
- **Ziel erreichen hängt vom Umsatz ab.** Im Mittel verliert man den Hausvorteil (2,7 % europäisch) auf alles, was man insgesamt setzt. Wer mit wenigen, großen Einsätzen zum Ziel kommt, verdoppelt öfter: Dutzend-Progression 47,9 %, Trinity 43,0 %, Labouchère 42,6 %, Martingale 41,4 %. Flat (0,4 %) und Paroli (8,6 %) setzen lange kleine Beträge und werden vom Hausvorteil zermürbt. Zum Vergleich: alles auf einmal auf Rot ergäbe 48,6 % (18 von 37). Über 50 % kommt beim Verdoppeln keine Strategie, weil der erwartete Endstand immer unter dem Startkapital liegt.
- **Trinity** hat in A den höchsten Ø Peak (2.204) und viele große Peaks (61,1 % ab 1.500), aber auch die höchste Pleite-Quote der Progressionen (74,7 %) und Ø Drawdown 89 %. Das Profil ähnelt Labouchère.
- **Dutzend-Progression** setzt wie Trinity auf 2:1-Wetten mit 12 Zahlen, steigt aber nach jedem Verlust nur leicht (1, 1, 2, 3, 4, 6 …) statt alle zwei Runden zu verdreifachen. In A ist sie deutlich seltener pleite (49,9 % statt 74,7 %) bei ähnlich vielen großen Peaks (63,6 %), in B erreicht sie das Ziel am häufigsten. Ein Ansatz für eine Trinity-Variante: flachere Stufen.
- **Zwei Dutzende** trifft öfter (24 Zahlen), gewinnt aber je Treffer nur 1 Einsatz; das Verdreifachen kostet mehr, als die Trefferquote bringt (Pleite 58,6 % in A).
- **Oscar's Grind** und **Fibonacci** enden in A am häufigsten im Plus (60,7 % und 63,1 %, Median über 1.000), aber mit kleinen Gewinnen: große Peaks sind selten (3,6 % und 5,8 %). Viele kleine Gewinne, seltene große Verluste.
- **James Bond** setzt pro Runde das 20-fache und ist dadurch schnell entschieden; ohne Progression liegt es beim Verdoppeln (B) mit 34,6 % im Mittelfeld.
- Keine Strategie hat einen positiven Erwartungswert: Ø Ende liegt bei allen unter dem Startkapital. Die Systeme verschieben nur, wie sich Gewinne und Verluste verteilen.

## Verwaltung im Browser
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
- Im Manuell-Modus lassen sich Wetten einzeln prüfen (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).
- Im Debug-Modus lässt sich ein fester Verlauf vorgeben, um Grenzfälle gezielt auszulösen. Das Lauf-Protokoll unter dem Ergebnis zeigt jeden Spin mit Wetten und Kontostand.
- Mit festem Seed läuft jede Strategie reproduzierbar.
