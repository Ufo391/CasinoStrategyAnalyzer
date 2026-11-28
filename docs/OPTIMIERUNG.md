# Optimierung

Die Optimierung probiert Kombinationen von Strategie- und Tischparametern aus und zeigt, unter welchen Bedingungen ein Ziel am besten und am schlechtesten erreicht wird. Beispiele: „Mit welchem Basiseinsatz und welchem Tischlimit hält Martingale am längsten durch?“ oder „Bei welcher Einstellung von Trinity haben die meisten Läufe einen hohen Peak, ohne dass mehr als die Hälfte pleitegeht?“

Die Optimierung ändert nichts am Hausvorteil. Keine Kombination macht Roulette auf Dauer profitabel. Sie zeigt, wie stark Ziele wie Spieldauer, Peaks oder Pleite-Quote vom Zusammenspiel zwischen Tisch und Strategie abhängen.

## Ablauf
Bereich **Optimizer** in der Navigation (Adresse `#optimierung`). Das Formular hat vier aufklappbare Abschnitte, jeder zeigt zugeklappt eine Zusammenfassung.

1. **Grundlage:** Strategie wählen (zur Auswahl stehen die aktiven Strategien, siehe [STRATEGIEN.md](STRATEGIEN.md#verwaltung-im-browser)). Alle Werte, die fix bleiben, kommen aus dem Simulationsformular: Variante, Sonderregel, Startkapital, Basiseinsatz, Tischlimit, Lauf-Ende und Seed. Der Abschnitt zeigt sie an, der Link „Grundlage im Simulationsformular ändern“ springt dorthin.
2. **Was darf variieren:** Für jeden Parameter „fix“ oder „variieren“ wählen.
   - Strategie-Parameter: Zahlen mit von, bis und Schritt (höchstens 200 Werte je Parameter), Auswahllisten (z. B. Wettart, Platzierung) und Ja/Nein-Werte über Kontrollkästchen.
   - Tisch und Einsatz: Basiseinsatz, Tischminimum, Tischmaximum, Startkapital (je von/bis/Schritt), Variante und Sonderregel (Auswahl). Tischminimum und -maximum sind der Standard je Wette; die Limits je Feldtyp und je Spin kommen fix aus dem Simulator (siehe [SPIELE.md](SPIELE.md#tischlimits)) und stehen in der Grundlage. Ein Feldtyp mit eigener Grenze bleibt davon unberührt, wenn der Standard variiert.
   - Vorschlag für den Bereich einer Zahl: halber bis doppelter aktueller Wert in runden Schritten.
   - Unter den Parametern steht, wie viele Kombinationen sich ergeben.
3. **Ziel:** ein Hauptziel (wird maximiert oder minimiert) und beliebig viele Bedingungen (Kennzahl mindestens bzw. höchstens Wert). Anteile werden in % eingegeben. Manche Kennzahlen haben eine Schwelle, die nur dann eingeblendet wird (z. B. „Großer Peak ab 50 % über Startkapital“).
4. **Aufwand:** höchstens Versuche (Standard 60), Läufe je Versuch (200), wie viele beste und schlechteste Versuche bestätigt werden (je 5), Läufe zur Bestätigung (1.000), Anzahl paralleler Worker.

„Optimierung starten“ zeigt einen Fortschritt mit Restzeit, „Abbrechen“ beendet sofort. Den Gesamtfortschritt (Suche und Bestätigung zusammen) zeigt auch die Beschriftung „Optimizer“ oben im Menü: Sie füllt sich von links nach rechts gold, sodass der Stand aus jedem Bereich sichtbar ist. Start, Abbruch und Abschluss haben je einen Ton (siehe [EINSTELLUNGEN.md](EINSTELLUNGEN.md#soundeffekte)). Die Erklärung eines Parameters aus der Strategie (`paramHelp`) erscheint beim Überfahren seines Namens.

## Kennzahlen
Jede Kennzahl kann Hauptziel oder Bedingung sein. Schwellen für Peak und Endkontostand sind feste Beträge in €; variiert das Startkapital, bleibt die Schwelle gleich. Sie wird über alle Läufe eines Versuchs berechnet (Läufe mit vorgegebenen Debug-Ergebnissen gibt es in der Optimierung nicht).

| Kennzahl | Schlüssel | Besser | Bedeutung |
|---|---|---|---|
| Ø Spins je Lauf | `meanSpins` | höher | durchschnittliche Spieldauer |
| Median Spins je Lauf | `medianSpins` | höher | typische Spieldauer, unempfindlich gegen Ausreißer |
| Anteil Läufe mit mindestens N Spins | `spinShare` | höher | „möglichst viele Spins in möglichst vielen Läufen“; N ist einstellbar (Standard 100) |
| Anteil Läufe mit großem Peak | `peakShare` | höher | „hoher Peak in möglichst vielen Läufen“; Peak mindestens X € (Standard: 1,5 × Startkapital aus dem Simulationsformular) |
| Ø Peak (Höchststand) | `meanPeak` | höher | durchschnittlicher höchster Kontostand je Lauf |
| Median Peak | `medianPeak` | höher | typischer Peak |
| Ø Peak in % über Startkapital | `meanPeakGain` | höher | wie `meanPeak`, relativ zum Startkapital (vergleichbar, wenn das Startkapital variiert) |
| Höchster Peak aller Läufe | `maxPeak` | höher | der eine beste Ausreißer; stark vom Zufall abhängig |
| Ø Endkontostand | `meanFinal` | höher | durchschnittliches Ergebnis am Ende |
| Median Endkontostand | `medianFinal` | höher | typisches Ergebnis am Ende |
| Anteil Läufe mit hohem Endkontostand | `finalShare` | höher | Ende mit mindestens Z € (Standard: Startkapital aus dem Simulationsformular) |
| Ø Gewinn in % des Startkapitals | `meanProfitPct` | höher | negativ = Verlust; vergleichbar bei variablem Startkapital |
| Anteil Läufe im Plus | `profitRate` | höher | Ende über dem Startkapital |
| Anteil Läufe am Zielkapital | `targetRate` | höher | Lauf endete, weil das Zielkapital erreicht wurde (nur sinnvoll mit dieser Ende-Bedingung) |
| Pleite-Quote | `bustRate` | niedriger | Lauf endete mit Pleite |
| Ø größter Drawdown in % | `meanDrawdownPct` | niedriger | größter Rückgang vom vorherigen Höchststand, in % dieses Höchststands |
| Anteil Läufe mit großem Drawdown | `largeDrawdownShare` | niedriger | Drawdown mindestens Y % (Standard 50 %) |

Beispiele für Kombinationen:
- Möglichst lange spielen, aber nicht zu oft pleite: Ziel `spinShare` (N = 200), Bedingung Pleite-Quote höchstens 30 %.
- Möglichst oft einen hohen Peak: Ziel `peakShare` (X = 2.000 € bei 1.000 € Startkapital, also verdoppelt), Bedingung Ø Spins mindestens 50.
- Möglichst oft mit mindestens 1.200 € aufhören: Ziel `finalShare` (Z = 1.200 €), Bedingung Pleite-Quote höchstens 50 %.
- Möglichst wenig verlieren: Ziel `meanProfitPct`, Bedingung Anteil Läufe im Plus mindestens 40 %.

## Wie gesucht wird
- **Kombinationen:** Passen alle Kombinationen in „höchstens Versuche“, wird jede ausprobiert. Sonst wird eine zufällige Auswahl verschiedener Kombinationen gezogen, abgeleitet aus dem Seed und damit reproduzierbar. Höchstens 2.000 Versuche.
- **Referenz:** Zusätzlich läuft ein Versuch mit den aktuellen Werten aus dem Simulationsformular (markiert mit „aktuell“). Ist diese Kombination ohnehin unter den Versuchen, wird sie nur markiert und nicht doppelt gerechnet. Das Ergebnis zeigt, auf welchem Platz die eigenen Einstellungen landen.
- **Übersprungen** werden Kombinationen, die sich nicht sinnvoll spielen lassen: Tischminimum 0 oder über dem Tischmaximum, Basiseinsatz außerhalb des Tischlimits, Startkapital 0, Limits je Feldtyp, die zum variierten Standard nicht passen (z. B. Feldtyp-Minimum über dem variierten Maximum). Das Ergebnis nennt Anzahl und Grund.
- **Gleiche Kugelfolgen:** Alle Versuche verwenden denselben Seed. Lauf 17 sieht deshalb in jedem Versuch dieselben Zahlen (auch Strategien mit eigenem Zufall wie Trinity bekommen denselben Strategie-Seed). Unterschiede zwischen Versuchen kommen dadurch von den Parametern und kaum vom Zufall. Das macht den Vergleich mit wenigen Läufen deutlich genauer.
- **Rangfolge:** Zuerst alle Versuche, die jede Bedingung erfüllen, sortiert nach dem Hauptziel. Danach die übrigen, ebenfalls nach dem Hauptziel. Übersprungene stehen am Ende. Bei Gleichstand entscheidet die Reihenfolge der Versuche.
- **Bestätigung:** Die besten und schlechtesten gültigen Versuche (Anzahl einstellbar) und die Referenz laufen danach noch einmal mit einem **neuen Seed** und **mehr Läufen**. „Beste“ und „Schlechteste“ werden nach dem Ergebnis der Bestätigung sortiert. Grund: Wer viele Versuche vergleicht, findet oben fast immer auch Versuche, die nur Glück mit den Kugelfolgen hatten. Die Bestätigung zeigt den ehrlicheren Wert. Liegt er weit unter dem Wert der Suche, war der Platz eher Zufall. Der Seed der Bestätigung wird aus dem Seed der Suche abgeleitet und ist reproduzierbar. Mit 0 bei „Bestätigen“ entfällt dieser Schritt.
- **Spin-Grenze:** In der Optimierung sind höchstens 100.000 Spins je Lauf erlaubt (in der Simulation bis zu 100 Mio.), damit ein Versuch nicht beliebig lange dauert. Für schnelle Ergebnisse eine feste Spinzahl oder ein Zielkapital als Lauf-Ende setzen.
- **Parallel:** Die Versuche verteilen sich auf mehrere Web Worker (automatisch: Prozessorkerne − 1, höchstens 8). Jeder Worker lädt den Strategie-Code einmal und verwendet ihn für alle seine Versuche.

## Ergebnis
Oben stehen Strategie, variierte Parameter, Anzahl der Versuche, Läufe, Seeds und Dauer, dazu die Bedingungen und der Platz der eigenen Einstellungen. Hinweise erscheinen, wenn Versuche übersprungen wurden, wenn kein Versuch alle Bedingungen erfüllt oder wenn alle Versuche beim Hauptziel gleich abschneiden (z. B. Pleite-Quote überall 0 %, weil das Lauf-Ende nach wenigen Spins greift). Darunter die Reiter:

| Reiter | Inhalt |
|---|---|
| Beste | Karten der besten Versuche: variierte Werte, große Zahl = Ziel in der Bestätigung, darunter der Wert der Suche und der Platz dort, „erfüllt“ bzw. „verletzt“ für die Bedingungen, Pleite-Quote, Ø Spins, Ø Peak und Ø Endkontostand (aus der Bestätigung) |
| Schlechteste | dieselben Karten für die schlechtesten gültigen Versuche, der schlechteste zuerst |
| Einfluss | je variiertem Parameter und Wert der Durchschnitt des Ziels über alle Versuche mit diesem Wert. Die Balken zeigen die Abweichung vom Gesamtdurchschnitt (blau = besser, orange = schlechter). Der Parameter mit der größten Spanne steht oben, er wirkt am stärksten |
| Alle Versuche | Tabelle aller Versuche mit den Zahlen der Suche |
| Export | CSV mit einer Zeile pro Versuch, Format in [EXPORT.md](EXPORT.md) |

„Übernehmen“ setzt Strategie, Parameter und Tischwerte eines Versuchs ins Simulationsformular und wechselt dorthin. „Simulieren“ startet die Simulation zusätzlich sofort, mit Läufen und Seed aus dem Simulationsformular. So lässt sich jeder Versuch mit allen Auswertungen (Verteilung, Peaks, Einzellauf) genauer ansehen.

Der Reiter „Einfluss“ ist eine Näherung: Bei einer Zufallsauswahl kommen nicht alle Werte gleich oft vor, und Parameter können sich gegenseitig beeinflussen (z. B. wirkt ein hohes Tischmaximum nur bei hohem Startkapital). Die Zahl in Klammern nennt, auf wie vielen Versuchen ein Durchschnitt beruht.

## Tipps
- Erst grob suchen (große Schritte, 100–200 Läufe je Versuch), dann den Bereich um die besten Werte feiner absuchen.
- Wie genau ist ein Anteil? Die Schwankung beträgt etwa √(p·(1−p)/n). Bei 50 % und 200 Läufen sind das ±3,5 Prozentpunkte, bei 1.000 Läufen ±1,6. Unterschiede, die kleiner sind, sind in der Suche kaum von Zufall zu unterscheiden; die Bestätigung mit mehr Läufen hilft.
- Variiert das Startkapital, eignen sich relative Ziele (`meanPeakGain`, `meanProfitPct`, Anteile) besser als Beträge.
- Viele variable Parameter vervielfachen die Kombinationen. Lieber wenige Parameter mit sinnvollen Bereichen als alles auf einmal.

## Speicherung
Die Einstellungen des Formulars bleiben im Browser gespeichert (`casino-sim:optSettings`, siehe [ARCHITEKTUR.md](ARCHITEKTUR.md)). Ergebnisse werden nicht gespeichert; für später gibt es den CSV-Export.

## Technik
- `engine/optimizer.js` (rein, getestet in `tests/optimizer.test.js`): Kennzahlen (`METRICS`, `computeMetrics`), Bereiche und Kombinationen (`expandDimension`, `buildCandidates`), Konfiguration je Versuch (`applyCandidate`, `invalidReason`), Bedingungen und Rangfolge (`meetsCondition`, `rankCandidates`), Einfluss (`sensitivity`) und Seed der Bestätigung (`confirmationSeed`).
- Worker-Nachricht `{ type: 'evaluate', id, code, config, metricOptions }`: simuliert einen Versuch ohne Verlauf und antwortet mit `{ type: 'evaluated', id, metrics, totalSpins, durationMs }`.
- `ui/optimizer.js`: Formular, Worker-Pool, Ablauf (Suche, Bestätigung) und Darstellung. Übernehmen über `applyVariedSettings` in `ui/simulation.js`.
