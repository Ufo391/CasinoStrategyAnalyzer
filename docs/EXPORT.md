# CSV-Export

Format-Version 1.1. Exportiert werden Verlauf und Zusammenfassung (Simulation und manuelles Spielen) sowie die Versuche einer Optimierung. Die Umsetzung steht in `export/csv.js`, ein Test (`tests/csv.test.js`) prüft die Spalten gegen dieses Dokument.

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
| `segments` | Anzahl Abschnitte: `1` = normal, `2` = einmal fortgesetzt usw. (siehe „Fortsetzen“ in [SIMULATION.md](SIMULATION.md)) |

`manual` steht nur in Play (manueller Modus) und bedeutet: vom Nutzer beendet bzw. beim Export noch offen. Die übrigen Werte entsprechen den Ende-Bedingungen in [SIMULATION.md](SIMULATION.md).

## Umfang bei Simulationen
- Die Zusammenfassung enthält immer alle Läufe.
- Der Verlauf wird nur für die ersten Läufe aufgezeichnet (Einstellung „Verlauf aufzeichnen“, Standard 5 Läufe, höchstens 100.000 Spins insgesamt). So bleibt die Datei auch bei 10.000 Läufen handhabbar. Wird die Grenze erreicht, weist die Oberfläche darauf hin.

## Optimierung (eine Zeile pro Versuch)
Export aus dem Reiter „Export“ im Ergebnis einer Optimierung (siehe [OPTIMIERUNG.md](OPTIMIERUNG.md)). Eine Zeile pro Versuch, in der Reihenfolge der Rangliste, inklusive des Versuchs mit den aktuellen Einstellungen und der übersprungenen Versuche.

| Spalte | Beschreibung |
|---|---|
| `rank` | Platz in der Rangliste der Suche, leer bei übersprungenen Versuchen |
| `valid` | `false`, wenn der Versuch übersprungen wurde |
| `feasible` | `true`, wenn alle Bedingungen erfüllt sind |
| `current` | `true` für den Versuch mit den aktuellen Werten aus dem Simulationsformular |
| `skip_reason` | Grund, warum ein Versuch übersprungen wurde, sonst leer |
| *Parameter-Spalten* | eine Spalte je variiertem Parameter, siehe unten |
| `goal` | Hauptziel als Spaltenname der Kennzahl, z. B. `bust_rate` |
| `goal_search` | Wert des Hauptziels in der Suche |
| `goal_confirmation` | Wert des Hauptziels in der Bestätigung, leer, wenn der Versuch nicht bestätigt wurde |
| *Kennzahl-Spalten* | alle Kennzahlen der Suche, siehe unten |

### Parameter-Spalten
Nur die variierten Parameter, in der Reihenfolge des Formulars.

| Spalte | Parameter |
|---|---|
| `param_<name>` | Strategie-Parameter, z. B. `param_betType` oder `param_cautiousBelowPercent` |
| `base_bet` | Basiseinsatz |
| `table_min` | Tischminimum |
| `table_max` | Tischmaximum |
| `start_bankroll` | Startkapital |
| `variant` | `european` oder `american` |
| `rule` | `none`, `la_partage` oder `en_prison` |

### Kennzahl-Spalten
Anteile und Prozentwerte stehen in **Prozent** (0–100, z. B. `62.5`), damit die zwei Nachkommastellen genau genug sind. Beträge in Währungseinheiten. Die Schwellen N, X, Y und Z stehen nicht in der Datei, sondern im Formular der Optimierung.

| Spalte | Kennzahl | Einheit |
|---|---|---|
| `mean_spins` | Ø Spins je Lauf | Anzahl |
| `median_spins` | Median Spins je Lauf | Anzahl |
| `spin_share` | Anteil Läufe mit mindestens N Spins | % |
| `peak_share` | Anteil Läufe mit Peak mindestens X € | % |
| `mean_peak` | Ø Peak (Höchststand) | Betrag |
| `median_peak` | Median Peak | Betrag |
| `mean_peak_gain` | Ø Peak in % über dem Startkapital | % |
| `max_peak` | höchster Peak aller Läufe | Betrag |
| `mean_final` | Ø Endkontostand | Betrag |
| `median_final` | Median Endkontostand | Betrag |
| `final_share` | Anteil Läufe mit Endkontostand mindestens Z € | % |
| `mean_profit_pct` | Ø Gewinn in % des Startkapitals (negativ = Verlust) | % |
| `profit_rate` | Anteil Läufe im Plus | % |
| `target_rate` | Anteil Läufe am Zielkapital | % |
| `bust_rate` | Pleite-Quote | % |
| `mean_drawdown_pct` | Ø größter Drawdown in % des vorherigen Höchststands | % |
| `large_drawdown_share` | Anteil Läufe mit Drawdown mindestens Y % | % |

## Format
- Standard-CSV: Trennzeichen Komma, Dezimaltrennzeichen Punkt, Kodierung UTF-8 ohne BOM, Zeilenende `\n` (auch nach der letzten Zeile).
- Erste Zeile ist immer die Kopfzeile mit den Spaltennamen aus den Tabellen oben.
- Werte mit Komma, Anführungszeichen oder Zeilenumbruch werden nach RFC 4180 in Anführungszeichen gesetzt.
- Zahlen ohne Exponent, höchstens zwei Nachkommastellen. Wahrheitswerte als `true` / `false`.
- Dateiname: `session-<datum>-<seed>-verlauf.csv` bzw. `...-zusammenfassung.csv`, Datum als `JJJJ-MM-TT`, Seed ist der Session-Seed. Optimierung: `optimierung-<datum>-<seed>.csv` mit dem Seed der Suche.
- Ziel ist eine Auswertung durch einen KI-Skill. Das Format bleibt deshalb stabil. Änderungen werden hier dokumentiert und in der Versionsangabe vermerkt.

## Versionen
| Version | Änderung |
|---|---|
| 1.0 | Erste Fassung: eine Zeile pro Wette, `en_prison`-Zeilen, End-Grund `manual` |
| 1.1 | Neu: Export der Optimierung (eine Zeile pro Versuch). Zusammenfassung: neue letzte Spalte `segments` für fortgesetzte Läufe; `spins_played`, `final_bankroll` und `max_drawdown` gelten dann für den ganzen Lauf über alle Abschnitte. Verlauf unverändert |
