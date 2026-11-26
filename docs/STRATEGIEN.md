# Strategien

Strategien legen fest, wie viel und worauf gesetzt wird. Sie sind getrennt von der Spiel-Logik und lassen sich unabhängig testen.

## Schnittstelle
```js
export default {
  name: "Martingale",                          // Pflicht
  description: "Verdoppelt nach Verlust",       // optional
  params: { baseBet: 10, betType: "rot" },     // optional, in der Oberfläche änderbar
  init(ctx) {},                                // optional, bei Lauf-Start
  nextBets(ctx) -> [{ type, fields, amount }], // Pflicht: Wetten für den nächsten Spin
  onResult(ctx, result) {}                     // optional, nach jedem Spin
};
```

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
Alle setzen auf eine einfache Chance (`betType`, Standard `rot`) und setzen höchstens das verfügbare Guthaben.

| Datei | Strategie |
|---|---|
| `flat.js` | immer derselbe Einsatz |
| `martingale.js` | Einsatz verdoppeln nach Verlust, nach Gewinn zurück zum Basiseinsatz. Über dem Tischmaximum beginnt die Reihe neu. |
| `dalembert.js` | Einsatz um eine Einheit (= Basiseinsatz) erhöhen nach Verlust, verringern nach Gewinn |
| `fibonacci.js` | Einsatz nach Fibonacci-Folge: nach Verlust einen Schritt vor, nach Gewinn zwei zurück |
| `custom-example.js` | Vorlage, die alle Felder zeigt: nach X gleichen Farben auf die Gegenfarbe, dazu das am längsten fehlende Dutzend |

Bei En Prison zählt ein gefangener Einsatz für die Progressionen weder als Gewinn noch als Verlust.

## Verwaltung im Browser
- **Speichern:** Eigene Strategien werden im localStorage abgelegt. Mitgelieferte Strategien sind schreibgeschützt; Speichern legt eine Kopie an.
- **Parameter:** Die Werte aus `params` erscheinen im Simulationsformular und lassen sich dort ändern, ohne den Code anzufassen. Geänderte Werte werden je Strategie gespeichert.
- **Download:** Strategie als `.js`-Datei (nur Code) oder `.json`.
- **Upload:** `.js`- oder `.json`-Datei lesen, prüfen (Pflichtfelder vorhanden, Code lädt fehlerfrei) und als eigene Strategie übernehmen. Vorher erscheint eine Warnung zu fremdem Code.
- Vor dem Ausführen wird der Code im Worker geladen. Syntaxfehler werden mit Zeile angezeigt und im Editor markiert.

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
