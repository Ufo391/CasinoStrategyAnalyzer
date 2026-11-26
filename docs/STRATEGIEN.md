# Strategien

Strategien legen fest, wie viel und worauf gesetzt wird. Sie sind getrennt von der Spiel-Logik und lassen sich unabhängig testen.

## Schnittstelle
```js
{
  name: "Martingale",
  params: { baseBet: 10 },
  init(ctx) {},                              // optional, bei Lauf-Start
  nextBets(ctx) -> [{ type, fields, amount }], // Wetten für den nächsten Spin
  onResult(ctx, result) {}                   // optional, nach jedem Spin
}
```

### Kontext `ctx`
| Feld | Bedeutung |
|---|---|
| `bankroll` | aktueller Kontostand |
| `startBankroll` | Kontostand zu Lauf-Beginn |
| `spin` | Nummer des aktuellen Spins im Lauf |
| `history` | letzte Ergebnisse (Zahl und Farbe) |
| `limits` | Tischlimit min und max |
| `variant` | `european` oder `american` |
| `lastBets` | Wetten des letzten Spins |
| `state` | frei nutzbarer Speicher der Strategie, bleibt über Spins erhalten |

### Ergebnis `result`
`{ number, color }`, plus für jede Wette `{ bet, won, payout }`.

## Regeln
- `nextBets` gibt ein Array zurück. Ein leeres Array bedeutet: diesen Spin aussetzen.
- Ein Einsatz unter dem Minimum oder über dem Maximum des Tisches wird von der Engine abgelehnt. Die Strategie erhält dann einen Hinweis im Kontext.
- Die Strategie darf keinen Zufall verwenden. Zufall kommt nur aus dem Seed. So bleiben Läufe reproduzierbar.
- Die Strategie darf nicht auf Netzwerk, DOM oder Speicher außerhalb von `state` zugreifen.

## Mitgelieferte Beispiele
- `flat.js`: immer derselbe Einsatz
- `martingale.js`: Einsatz verdoppeln nach Verlust
- `dalembert.js`: Einsatz um eine Einheit erhöhen oder verringern
- `fibonacci.js`: Einsatz nach Fibonacci-Folge
- `custom-example.js`: Vorlage, die alle Felder zeigt

## Verwaltung im Browser
- **Speichern:** Strategie wird im localStorage abgelegt.
- **Download:** Strategie als `.js`-Datei oder `.json` (Name, Parameter, Code).
- **Upload:** Datei lesen, prüfen (Pflichtfelder vorhanden, Code lädt fehlerfrei) und übernehmen.
- Vor dem Ausführen wird der Code im Worker geladen. Syntaxfehler werden mit Zeile angezeigt.

## Strategie testen
- Im Manuell-Modus lassen sich Wetten einzeln prüfen (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).
- Im Debug-Modus lässt sich ein fester Verlauf vorgeben, um Grenzfälle gezielt auszulösen.
- Mit festem Seed läuft jede Strategie reproduzierbar.
