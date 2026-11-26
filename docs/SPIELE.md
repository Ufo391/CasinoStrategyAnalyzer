# Spiele

Dieses Dokument beschreibt die Spielregeln. Die Umsetzung steht in `engine/games/`.

## Gemeinsames Interface
```js
{
  name: "roulette",
  variants: ["european", "american"],
  bets: [...],                       // alle verfügbaren Wettarten
  spin(rng) -> { number, color },    // ein Ergebnis ziehen
  payout(bet, result) -> number      // Auszahlung in Einsätzen
}
```
`payout` gibt den Gewinn zurück, nicht den Betrag inklusive Einsatz. Ein Verlust ist `-bet.amount`.

## Roulette

### Varianten
| Variante | Felder | Null-Felder |
|---|---|---|
| europäisch | 0–36 | 0 |
| amerikanisch | 0–36 plus 00 | 0 und 00 |

Farben: 0 und 00 sind grün. Rot und Schwarz folgen der üblichen Verteilung.

### Wettarten

**Innenwetten**
| Wette | Felder | Auszahlung |
|---|---|---|
| Plein | 1 Zahl | 35:1 |
| Split | 2 benachbarte Zahlen | 17:1 |
| Street | 3 Zahlen in einer Reihe | 11:1 |
| Corner | 4 Zahlen im Quadrat | 8:1 |
| Sixline | 6 Zahlen (zwei Reihen) | 5:1 |
| Trio | 0-2-3 oder 0-1-2 (europäisch) | 11:1 |
| First Four | 0-1-2-3 (nur amerikanisch) | 6:1 |
| Basket | 0-00-1-2-3 (nur amerikanisch) | 6:1 |
| Five Number | 0-00-1-2-3 wie Basket | 6:1 |

**Außenwetten**
| Wette | Felder | Auszahlung |
|---|---|---|
| Rot / Schwarz | 18 Zahlen | 1:1 |
| Gerade / Ungerade | 18 Zahlen | 1:1 |
| Manque (1–18) / Passe (19–36) | 18 Zahlen | 1:1 |
| Dutzend (1–12, 13–24, 25–36) | 12 Zahlen | 2:1 |
| Kolonne | 12 Zahlen | 2:1 |

**Sonderregeln (Variante, optional)**
- **La Partage:** Bei einer einfachen Chance und einem Ergebnis 0 erhält man die Hälfte des Einsatzes zurück.
- **En Prison:** Bei 0 bleibt der Einsatz für den nächsten Spin stehen. Gewinnt er dann, gibt es Auszahlung ohne Abzug.

### Hinweise
- Die Auszahlung enthält nicht den eigenen Einsatz. Beispiel: Plein mit 10 gewinnt 350, der Gesamtbetrag zurück ist 360.
- Die Hausvorteile unterscheiden sich: europäisch etwa 2,7 %, amerikanisch etwa 5,26 %.
- Die Wettarten müssen im Code exakt den Feldern des echten Tisches folgen. Das wird in Tests geprüft (siehe [ENTWICKLUNG.md](ENTWICKLUNG.md)).

## Blackjack (Phase 3)
Noch nicht spezifiziert. Hier kommen später Regeln, Varianten und Auszahlungen hinein.
