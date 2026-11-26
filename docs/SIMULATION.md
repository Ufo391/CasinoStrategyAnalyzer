# Simulation

## Ablauf
1. Konfiguration wählen: Spiel, Variante, Strategie, Startkapital, Einsatzregeln, Ende-Bedingung, Anzahl Läufe, Seed.
2. Worker startet. Pro Lauf werden Spins ausgeführt, bis die Ende-Bedingung greift.
3. Fortschritt wird angezeigt.
4. Ergebnis wird ausgewertet und kann exportiert werden.

## Ende-Bedingungen (variabel)
Ein Lauf endet nach der ersten erfüllten Bedingung. Jede Bedingung lässt sich einzeln ein- oder ausschalten.

| Bedingung | Beschreibung |
|---|---|
| **Pleite** | Kontostand kleiner als der Mindesteinsatz. Der Lauf endet. |
| **Zielkapital** | Kontostand erreicht einen festgelegten Wert, z. B. 2000. |
| **Feste Spinzahl** | Genau X Spins, z. B. 10. |
| **Stop-Loss** | Verlust erreicht einen festgelegten Betrag. |
| **Gewinnziel** | Gewinn erreicht einen festgelegten Betrag. |
| **Sicherheitsgrenze** | Maximale Spinzahl, z. B. 1.000.000. Verhindert endlose Läufe. |

Die Sicherheitsgrenze ist immer aktiv. Sie wird im Ergebnis gesondert vermerkt, damit ein Abbruch nicht als normales Ende zählt.

## Lauf-Anzahl
- Anzahl Läufe frei wählbar, z. B. 10.000.
- Jeder Lauf erhält einen eigenen Seed, abgeleitet vom Session-Seed. So bleibt die Session als Ganzes reproduzierbar.

## Seed
- Session-Seed wird vorgegeben oder zufällig erzeugt und angezeigt.
- Gleicher Seed, gleiche Konfiguration und gleiche Strategie ergeben exakt dasselbe Ergebnis.
- Der Zufallsgenerator ist deterministisch (siehe `engine/rng.js`). Die Implementierung wird in `ENTWICKLUNG.md` dokumentiert.

## Auswertung
- Endkontostand: Durchschnitt, Median, bester und schlechtester Lauf
- Pleite-Quote: Anteil der Läufe, die mit Pleite enden
- Maximaler Drawdown: größter Rückgang vom zwischenzeitlichen Höchststand
- Ende-Gründe: Anteil je Bedingung
- Histogramm der Endkontostände

## Debug-Modus
- Ein festgelegtes Ergebnis kann für den nächsten Spin vorgegeben werden (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)).
- Läufe mit vorgegebenen Ergebnissen sind im Export markiert und fließen nicht in die Auswertung ein.
