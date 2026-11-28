# Spiele

Dieses Dokument beschreibt die Spielregeln. Die Umsetzung steht in `engine/games/`. Die Spalte **Code** nennt den Namen, der im Code, in Strategien und im CSV-Export verwendet wird. Ein Test (`tests/docs.test.js`) prüft, dass Namen und Auszahlungen hier und im Code übereinstimmen.

## Gemeinsames Interface
```js
{
  name: "roulette",
  variants: ["european", "american"],
  bets: [...],                         // alle verfügbaren Wettarten der Variante
  spin(rng) -> { number, color },      // ein Ergebnis ziehen
  payout(bet, result) -> number,       // Gewinn ohne Einsatz, Verlust negativ
  validateBet(bet) -> { ok, bet, def } | { ok: false, error },
  createState() -> state,              // Zustand über Spins, z. B. En Prison
  settle(bets, result, state) -> { outcomes, total }
}
```
`payout` gibt den Gewinn zurück, nicht den Betrag inklusive Einsatz. Ein Verlust ist `-bet.amount`.

`settle` rechnet alle Wetten eines Spins ab und berücksichtigt Regeln, die über mehrere Spins wirken (En Prison). Jedes Ergebnis einer Wette hat die Form `{ bet, won, payout, status }`. Mögliche Werte für `status`: `won`, `lost`, `half` (La Partage), `imprisoned` (En Prison, Einsatz gefangen) und `released` (En Prison, Einsatz zurück).

## Roulette

### Varianten
| Variante | Code | Felder | Null-Felder |
|---|---|---|---|
| europäisch | `european` | 0–36 | 0 |
| amerikanisch | `american` | 0–36 plus 00 | 0 und 00 |

Farben: 0 und 00 sind grün. Rot sind 1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36, die übrigen Zahlen schwarz. Im Code heißen die Farben `rot`, `schwarz` und `grün`.

Zahlen sind im Code ganze Zahlen von 0 bis 36. Die Doppel-Null ist der Text `"00"`.

### Wettarten

**Innenwetten** – `fields` enthält die gesetzten Zahlen, z. B. `[17, 18]`. Die Reihenfolge ist egal.

| Wette | Code | Felder | Auszahlung | Variante |
|---|---|---|---|---|
| Plein | `plein` | 1 Zahl | 35:1 | beide |
| Split | `split` | 2 benachbarte Zahlen | 17:1 | beide |
| Street | `street` | 3 Zahlen in einer Reihe | 11:1 | beide |
| Corner | `corner` | 4 Zahlen im Quadrat | 8:1 | beide |
| Sixline | `sixline` | 6 Zahlen (zwei Reihen) | 5:1 | beide |
| Trio | `trio` | europäisch 0-1-2 oder 0-2-3, amerikanisch 0-1-2, 0-00-2 oder 00-2-3 | 11:1 | beide |
| First Four | `first_four` | 0-1-2-3 | 8:1 | nur europäisch |
| Basket | `basket` | 0-00-1-2-3 | 6:1 | nur amerikanisch |
| Five Number | `five_number` | anderer Name für Basket, wird als `basket` geführt | 6:1 | nur amerikanisch |

Gültige Felder wie am echten Tisch (Tischreihe = drei Zahlen, z. B. 1-2-3):
- **Split:** waagerecht benachbart (`n`, `n+1`, nicht über das Reihenende hinweg) oder senkrecht (`n`, `n+3`). Mit Null: europäisch 0-1, 0-2, 0-3; amerikanisch 0-1, 0-2, 00-2, 00-3 und 0-00. Insgesamt 60 (europäisch) bzw. 62 (amerikanisch).
- **Street:** 12 Reihen 1-2-3 bis 34-35-36.
- **Corner:** `n`, `n+1`, `n+3`, `n+4` für `n` nicht in der rechten Spalte, insgesamt 22.
- **Sixline:** zwei benachbarte Reihen, 1–6 bis 31–36, insgesamt 11.

**Außenwetten**
| Wette | Code | Felder | Auszahlung | Variante |
|---|---|---|---|---|
| Rot | `rot` | 18 Zahlen | 1:1 | beide |
| Schwarz | `schwarz` | 18 Zahlen | 1:1 | beide |
| Gerade | `gerade` | 18 Zahlen | 1:1 | beide |
| Ungerade | `ungerade` | 18 Zahlen | 1:1 | beide |
| Manque (1–18) | `manque` | 18 Zahlen | 1:1 | beide |
| Passe (19–36) | `passe` | 18 Zahlen | 1:1 | beide |
| Dutzend (1–12, 13–24, 25–36) | `dutzend` | 12 Zahlen, `fields: [1]`, `[2]` oder `[3]` | 2:1 | beide |
| Kolonne | `kolonne` | 12 Zahlen, `fields: [1]`, `[2]` oder `[3]` | 2:1 | beide |

Kolonne 1 enthält 1, 4, 7, …, 34, Kolonne 2 enthält 2, 5, 8, …, 35 und Kolonne 3 enthält 3, 6, 9, …, 36. Bei den einfachen Chancen (Rot bis Passe) bleibt `fields` leer. Auf 0 und 00 verlieren alle Außenwetten, ausgenommen die Sonderregeln unten.

**Sonderregeln (Variante, optional)**

Die Sonderregeln gelten nur für die einfachen Chancen (Rot, Schwarz, Gerade, Ungerade, Manque, Passe). Sie greifen bei jedem grünen Ergebnis, im amerikanischen Spiel also bei 0 und 00.

| Regel | Code | Wirkung |
|---|---|---|
| keine | `none` | Einfache Chancen verlieren auf Null. |
| La Partage | `la_partage` | Man erhält die Hälfte des Einsatzes zurück. Auszahlung `-bet.amount / 2`, Status `half`. |
| En Prison | `en_prison` | Klassische Regel, siehe unten. |

**En Prison (klassisch):**
1. Fällt Null, wird der Einsatz „gefangen“ (Status `imprisoned`, Auszahlung `0`). Er bleibt auf dem Tisch und kann nicht für neue Wetten genutzt werden.
2. Im nächsten Spin wird der gefangene Einsatz automatisch mitgespielt. Die Strategie setzt ihn nicht neu.
3. Gewinnt die Chance, erhält man den Einsatz ohne Abzug zurück, aber keinen Gewinn (Status `released`, Auszahlung `0`).
4. Verliert die Chance oder fällt wieder Null, ist der Einsatz verloren (Status `lost`, Auszahlung `-bet.amount`).

Der gefangene Einsatz zählt weiter zum Kontostand, ist aber nicht frei verfügbar (`ctx.available`). Im Export erscheint seine Abrechnung als eigene Zeile mit `bet_type = en_prison` (siehe [EXPORT.md](EXPORT.md)).

### Hinweise
- Die Auszahlung enthält nicht den eigenen Einsatz. Beispiel: Plein mit 10 gewinnt 350, der Gesamtbetrag zurück ist 360.
- Die Hausvorteile unterscheiden sich: europäisch 1/37 ≈ 2,70 %, amerikanisch 2/38 ≈ 5,26 %. Ausnahme Basket: 3/38 ≈ 7,89 %. Die Tests prüfen das exakt für jede gültige Wette.
- Die Wettarten folgen im Code exakt den Feldern des echten Tisches. Das wird in Tests geprüft (siehe [ENTWICKLUNG.md](ENTWICKLUNG.md)).
- Eine ungültige Wette (falsche Felder, Wettart der anderen Variante, Einsatz nicht größer 0) wird mit einer deutschen Fehlermeldung abgelehnt.

### Tischlimits
Echte Tische haben nicht nur ein Minimum und Maximum, sondern Grenzen je Feldtyp und oft für den Gesamteinsatz. Der Simulator bildet drei Ebenen ab (Code: `engine/limits.js`, Prüfung in `engine/session.js`):

1. **Standard** (Tischminimum, Tischmaximum): gilt je Einzelwette für jede Wettart ohne eigene Grenze. Ältere Einstellungen bestehen nur daraus und verhalten sich genau wie früher.
2. **Je Feldtyp**, gruppiert nach Auszahlung: 35:1 (Plein), 17:1 (Split), 11:1 (Street, Trio), 8:1 (Corner, First Four), 6:1 (Basket, nur amerikanisch), 5:1 (Sixline), 2:1 (Dutzend, Kolonne), 1:1 (einfache Chancen). Minimum und Maximum je Gruppe sind einzeln einstellbar; ein leerer Wert übernimmt den Standard.
3. **Gesamteinsatz je Spin**: Summe aller neuen Einsätze eines Spins, mindestens und/oder höchstens (leer = keine Grenze). Gefangene En-Prison-Einsätze zählen nicht mit.

Prüfung beim Setzen, Wette für Wette in der übergebenen Reihenfolge:
- Einsatz unter dem Minimum oder über dem Maximum seines Feldtyps: Wette abgelehnt.
- Wette würde den höchsten Gesamteinsatz überschreiten: diese Wette abgelehnt, frühere bleiben.
- Nicht genug Guthaben: Wette abgelehnt.
- Liegt die Summe der angenommenen Wetten danach unter dem Mindest-Gesamteinsatz, werden alle abgelehnt; der Spin läuft ohne Einsatz.

Jede Ablehnung hat eine Meldung, z. B. „Einsatz 5 liegt unter dem Tischminimum 10 für Rot (1:1).“, und einen Code (`below_min`, `above_max`, `total_max`, `total_min`, `funds`, `invalid`).

**Pleite** ist, wer den kleinsten Einsatz des Tisches nicht mehr bezahlen kann: das kleinste Minimum aller Feldtypen der Variante, mindestens der Mindest-Gesamteinsatz. In der Simulation endet ein Lauf außerdem als pleite, wenn die Strategie setzen will, das Geld aber für keine ihrer Wetten bis zu deren Minimum reicht (z. B. Martingale auf Rot mit 3 € Rest an einem Tisch mit 5 € Minimum für 1:1). Sonst würde der Lauf bis zur Sicherheitsgrenze aussetzen.

Vorlagen (typische Tische, keine echten Casinos; das Maximum steigt mit der Zahl der abgedeckten Zahlen):

| Vorlage | Standard | 35:1 | 17:1 | 11:1 | 8:1 | 6:1 | 5:1 | 2:1 | 1:1 | je Spin |
|---|---|---|---|---|---|---|---|---|---|---|
| Online-Tisch 0,10 € | 0,10–2.500 | bis 100 | bis 200 | bis 300 | bis 400 | bis 500 | bis 600 | 1–1.500 | 1–2.500 | bis 5.000 |
| Spielbank 2 € | 2–3.000 | bis 100 | bis 200 | bis 300 | bis 400 | bis 500 | bis 600 | bis 1.500 | bis 3.000 | – |
| Las-Vegas-Tisch 10 € | 1–5.000 | bis 200 | bis 400 | bis 600 | bis 800 | bis 1.000 | bis 1.200 | 10–2.500 | 10–5.000 | 10–10.000 |

Am Las-Vegas-Tisch kosten Innenwetten ab 1 € je Wette, zusammen müssen aber mindestens 10 € auf dem Tisch liegen.

## Blackjack (Phase 3)
Noch nicht spezifiziert. Hier kommen später Regeln, Varianten und Auszahlungen hinein.
