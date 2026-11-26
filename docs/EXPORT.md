# CSV-Export

Format-Version 1.0. Exportiert werden Verlauf und Zusammenfassung. Beides gilt für Simulation und manuelles Spielen. Die Umsetzung steht in `export/csv.js`, ein Test (`tests/csv.test.js`) prüft die Spalten gegen dieses Dokument.

## Verlauf (eine Zeile pro Wette)
Pro Spin sind mehrere Wetten möglich. Deshalb hat der Verlauf **eine Zeile pro Wette**. Alle Zeilen eines Spins haben dieselbe Spin-Nummer, dasselbe Ergebnis und denselben Kontostand. Ein ausgesetzter Spin (keine Wette) ist eine Zeile mit leeren Wett-Spalten.

Spalten in dieser Reihenfolge:

| Spalte | Beschreibung |
|---|---|
| `session_id` | eindeutige ID der Session |
| `mode` | `simulation`, `manual` oder `debug` |
| `run` | Nummer des Laufs (bei manuell `1`) |
| `seed` | Seed des Laufs |
| `spin` | Nummer des Spins im Lauf |
| `bet_type` | Wettart, z. B. `plein`, `split`, `rot` (Codes aus [SPIELE.md](SPIELE.md)) |
| `bet_fields` | Felder der Wette, z. B. `17` oder `17;18` |
| `bet_amount` | Einsatz |
| `result_number` | gezogene Zahl (`0`–`36` oder `00`) |
| `result_color` | `rot`, `schwarz` oder `grün` |
| `payout` | Gewinn (negativ bei Verlust) |
| `bankroll` | Kontostand nach dem Spin |
| `forced` | `true`, wenn das Ergebnis vorgegeben wurde |

Details:
- `mode` ist `debug` für jeden Lauf, der mindestens einen vorgegebenen Spin enthält, sonst `simulation` bzw. `manual`. Welcher Spin vorgegeben war, zeigt `forced`.
- `bet_fields`: Innenwetten listen die Zahlen in Tisch-Reihenfolge (`0;00;1;2;3`), Dutzend und Kolonne die Nummer (`1`, `2`, `3`), einfache Chancen bleiben leer.
- **En Prison:** Ein gefangener Einsatz steht im Null-Spin mit `payout = 0`. Im nächsten Spin folgt eine eigene Zeile mit `bet_type = en_prison`, `bet_fields` = ursprüngliche Wettart (z. B. `rot`), `bet_amount` = gefangener Einsatz und `payout = 0` (zurück) oder `-bet_amount` (verloren). Diese Zeile ist kein neuer Einsatz.
- Die Summe aller `payout` eines Spins ergibt die Änderung von `bankroll`.

## Zusammenfassung (eine Zeile pro Lauf)
| Spalte | Beschreibung |
|---|---|
| `session_id` | ID der Session |
| `run` | Nummer des Laufs |
| `seed` | Seed des Laufs |
| `spins_played` | gespielte Spins |
| `final_bankroll` | Endkontostand |
| `max_drawdown` | maximaler Rückgang |
| `end_reason` | `bust`, `target`, `spins`, `stop_loss`, `win_goal`, `safety`, `manual` |
| `forced_spins` | Anzahl vorgegebener Spins im Lauf |

`manual` steht nur im manuellen Modus und bedeutet: vom Nutzer beendet bzw. beim Export noch offen. Die übrigen Werte entsprechen den Ende-Bedingungen in [SIMULATION.md](SIMULATION.md).

## Umfang bei Simulationen
- Die Zusammenfassung enthält immer alle Läufe.
- Der Verlauf wird nur für die ersten Läufe aufgezeichnet (Einstellung „Verlauf aufzeichnen“, Standard 5 Läufe, höchstens 100.000 Spins insgesamt). So bleibt die Datei auch bei 10.000 Läufen handhabbar. Wird die Grenze erreicht, weist die Oberfläche darauf hin.

## Format
- Standard-CSV: Trennzeichen Komma, Dezimaltrennzeichen Punkt, Kodierung UTF-8 ohne BOM, Zeilenende `\n` (auch nach der letzten Zeile).
- Erste Zeile ist immer die Kopfzeile mit den Spaltennamen aus den Tabellen oben.
- Werte mit Komma, Anführungszeichen oder Zeilenumbruch werden nach RFC 4180 in Anführungszeichen gesetzt.
- Zahlen ohne Exponent, höchstens zwei Nachkommastellen. Wahrheitswerte als `true` / `false`.
- Dateiname: `session-<datum>-<seed>-verlauf.csv` bzw. `...-zusammenfassung.csv`, Datum als `JJJJ-MM-TT`, Seed ist der Session-Seed.
- Ziel ist eine Auswertung durch einen KI-Skill. Das Format bleibt deshalb stabil. Änderungen werden hier dokumentiert und in der Versionsangabe vermerkt.

## Versionen
| Version | Änderung |
|---|---|
| 1.0 | Erste Fassung: eine Zeile pro Wette, `en_prison`-Zeilen, End-Grund `manual` |
