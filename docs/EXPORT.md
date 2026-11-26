# CSV-Export

Exportiert werden Verlauf und Zusammenfassung. Beides gilt für Simulation und manuelles Spielen.

## Verlauf (eine Zeile pro Spin)
Spalten in dieser Reihenfolge:

| Spalte | Beschreibung |
|---|---|
| `session_id` | eindeutige ID der Session |
| `mode` | `simulation`, `manual` oder `debug` |
| `run` | Nummer des Laufs (bei manuell `1`) |
| `seed` | Seed des Laufs |
| `spin` | Nummer des Spins im Lauf |
| `bet_type` | Wettart, z. B. `plein`, `split`, `rot` |
| `bet_fields` | Felder der Wette, z. B. `17` oder `17;18` |
| `bet_amount` | Einsatz |
| `result_number` | gezogene Zahl |
| `result_color` | `rot`, `schwarz` oder `grün` |
| `payout` | Gewinn (negativ bei Verlust) |
| `bankroll` | Kontostand nach dem Spin |
| `forced` | `true`, wenn das Ergebnis vorgegeben wurde |

## Zusammenfassung (eine Zeile pro Lauf)
| Spalte | Beschreibung |
|---|---|
| `session_id` | ID der Session |
| `run` | Nummer des Laufs |
| `seed` | Seed des Laufs |
| `spins_played` | gespielte Spins |
| `final_bankroll` | Endkontostand |
| `max_drawdown` | maximaler Rückgang |
| `end_reason` | `bust`, `target`, `spins`, `stop_loss`, `win_goal`, `safety` |
| `forced_spins` | Anzahl vorgegebener Spins im Lauf |

## Format
- Trennzeichen: Semikolon, Dezimaltrennzeichen Komma (deutsches Excel). Die Einstellung soll umschaltbar sein.
- Kodierung: UTF-8 mit BOM, damit Umlaute in Excel stimmen.
- Dateiname: `session-<datum>-<seed>-verlauf.csv` bzw. `...-zusammenfassung.csv`.

## Offene Punkte
- Soll Excel-Kompatibilität Vorrang vor Komma-Punkt-Standard haben?
