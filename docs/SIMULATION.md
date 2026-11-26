# Simulation

## Ablauf
1. Konfiguration wählen: Spiel, Variante, Sonderregel, Strategie und ihre Parameter, Startkapital, Basiseinsatz, Tischlimit, Ende-Bedingung, Anzahl Läufe, Seed.
2. Worker startet. Pro Lauf werden Spins ausgeführt, bis die Ende-Bedingung greift.
3. Fortschritt wird angezeigt (Lauf, Spins, Dauer, geschätzte Restzeit). Abbrechen ist jederzeit möglich.
4. Ergebnis wird ausgewertet und kann exportiert werden. Jede fertige Simulation landet in der Vergleichsliste.

## Ende-Bedingungen (variabel)
Ein Lauf endet nach der ersten erfüllten Bedingung. Jede Bedingung lässt sich einzeln ein- oder ausschalten. Geprüft wird vor jedem Spin, also auch vor dem ersten.

| Bedingung | Code | Beschreibung |
|---|---|---|
| **Pleite** | `bust` | Frei verfügbares Guthaben kleiner als der Mindesteinsatz und kein Einsatz mehr gefangen (En Prison). Der Lauf endet. |
| **Zielkapital** | `target` | Kontostand erreicht einen festgelegten Wert, z. B. 2000. |
| **Feste Spinzahl** | `spins` | Genau X Spins, z. B. 10. |
| **Stop-Loss** | `stop_loss` | Verlust (Startkapital − Kontostand) erreicht einen festgelegten Betrag. |
| **Gewinnziel** | `win_goal` | Gewinn (Kontostand − Startkapital) erreicht einen festgelegten Betrag. |
| **Sicherheitsgrenze** | `safety` | Maximale Spinzahl, Standard 1.000.000. Verhindert endlose Läufe. |

Die Sicherheitsgrenze ist immer aktiv (einstellbar bis 100.000.000). Sie wird im Ergebnis gesondert vermerkt, damit ein Abbruch nicht als normales Ende zählt.

Sind mehrere Bedingungen gleichzeitig erfüllt, gilt diese Reihenfolge: Pleite, Stop-Loss, Zielkapital, Gewinnziel, feste Spinzahl, Sicherheitsgrenze.

## Lauf-Anzahl
- Anzahl Läufe frei wählbar, 1 bis 1.000.000, z. B. 10.000.
- Jeder Lauf erhält einen eigenen Seed, abgeleitet vom Session-Seed. So bleibt die Session als Ganzes reproduzierbar, und jeder Lauf lässt sich mit seinem Seed einzeln nachspielen.

## Seed
- Session-Seed wird vorgegeben oder zufällig erzeugt und angezeigt. Er ist eine ganze Zahl von 0 bis 4.294.967.295. Text wird in eine Zahl umgerechnet (Hash).
- Gleicher Seed, gleiche Konfiguration und gleiche Strategie ergeben exakt dasselbe Ergebnis.
- Der Zufallsgenerator ist deterministisch (siehe `engine/rng.js`). Die Implementierung ist in [ENTWICKLUNG.md](ENTWICKLUNG.md) dokumentiert.

## Auswertung
- Endkontostand: Durchschnitt, Median, Standardabweichung, bester und schlechtester Lauf
- Ø Gewinn bzw. Verlust je Lauf und Anteil der Läufe im Plus
- Pleite-Quote: Anteil der Läufe, die mit Pleite enden
- Maximaler Drawdown: größter Rückgang vom zwischenzeitlichen Höchststand, als Durchschnitt und größter Wert
- Ø und maximale Spins je Lauf
- Ende-Gründe: Anteil je Bedingung
- Verteilung der Endkontostände: Wie viele Läufe endeten mit welchem Kontostand? Orange = unter dem Startkapital (Verlust), blau = darüber (Gewinn), dazu eine Linie beim Startkapital. Auch als Tabelle.
  - Gibt es nur wenige verschiedene Endstände (höchstens 12), steht für jeden Wert ein eigener Balken mit Anzahl und Anteil. Beispiel: Mit „Pleite“ plus „Zielkapital 2000“ endet jeder Lauf bei 0 oder bei 2.000, also zwei Balken. Nur mit „Pleite“ endet jeder Lauf bei 0, also ein Balken.
  - Sonst ein Histogramm mit runden Klassengrenzen (z. B. 0–100, 100–200). Ein Balken zählt die Läufe, deren Endkontostand im Bereich liegt (untere Grenze eingeschlossen).
- Einzellauf: Kontostand über die Spins eines beliebigen Laufs als Linien-Chart, dazu die Spins mit Wetten, Gewinn und Kontostand (erste 300). Eine Blätterleiste über dem Chart springt zum ersten (« ), vorherigen (‹), nächsten (›) oder letzten (») Lauf und zeigt ihn sofort an; dazwischen steht die Laufnummer zum direkten Eingeben. Pfeiltasten links/rechts blättern, wenn die Leiste den Fokus hat. Schnellwahl für besten, schlechtesten Lauf und Lauf mit dem größten Drawdown. Läufe ohne gespeicherten Verlauf werden mit ihrem Seed im Hintergrund exakt nachgespielt.

## Vergleich
Jede fertige Simulation wird mit Strategie, Parametern, Einstellungen und Kennzahlen in einer Liste gespeichert (die letzten 30, im Browser). „Übernehmen“ lädt die Einstellungen eines Eintrags zurück in das Formular, z. B. um eine Strategie mit demselben Seed gegen eine andere laufen zu lassen.

## Verlauf aufzeichnen
Der Verlauf je Spin wird nur für die ersten Läufe gespeichert (Standard: 5 Läufe, höchstens 100.000 Spins). Die Zusammenfassung enthält immer alle Läufe. Details in [EXPORT.md](EXPORT.md).

## Debug-Modus
- Ergebnisse lassen sich als Folge vorgeben, z. B. `31, 0, 00` (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)). Sie ersetzen die ersten Spins eines Laufs.
- Geltung wählbar: nur Lauf 1 (Standard) oder jeder Lauf.
- Läufe mit vorgegebenen Ergebnissen sind im Export markiert (`mode = debug`, `forced = true`) und fließen nicht in die Auswertung ein, es sei denn, „Debug-Läufe in die Statistik aufnehmen“ ist aktiviert.
- Ist der Debug-Modus aktiv, ist der Start-Knopf rot beschriftet und das Ergebnis trägt einen Hinweis.
