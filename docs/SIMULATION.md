# Simulation

Bereich **Simulator** im Menü (Adresse `#simulation`).

## Ablauf
1. Konfiguration wählen: Spiel, Variante, Sonderregel, Strategie und ihre Parameter, Startkapital, Basiseinsatz, Tischlimit, Ende-Bedingung, Anzahl Läufe, Seed.
2. Worker startet. Pro Lauf werden Spins ausgeführt, bis die Ende-Bedingung greift.
3. Fortschritt wird angezeigt (Lauf, Spins, Dauer, geschätzte Restzeit). Abbrechen ist jederzeit möglich.
4. Ergebnis wird ausgewertet und kann exportiert werden. Jede fertige Simulation landet in der Vergleichsliste.
5. Läufe, die nicht pleite sind, lassen sich beliebig oft weiterspielen (siehe [Fortsetzen](#fortsetzen)).

Welche Einstellungen für ein Ziel am besten oder schlechtesten funktionieren, sucht der Bereich **Optimizer** automatisch (siehe [OPTIMIERUNG.md](OPTIMIERUNG.md)). Er übernimmt die fixen Werte aus diesem Formular.

## Aufbau der Oberfläche
- **Formular** in aufklappbaren Abschnitten: Strategie, Spiel und Tisch, Lauf-Ende, Läufe und Seed, Erweitert (Debug und Verlauf aufzeichnen). Zugeklappt zeigt jeder Abschnitt eine Zusammenfassung, z. B. „Europäisch · La Partage · Start 1.000 · Basis 10 · Tisch 1–1.000“. Welche Abschnitte offen sind, merkt sich der Browser. „Erweitert“ erscheint nur, wenn in den Einstellungen „Debug-Funktionen anzeigen“ an ist (siehe [Debug-Modus](#debug-modus)).
- **Strategie:** Die Auswahl zeigt nur aktive Strategien (Schalter im Bereich Plan, siehe [STRATEGIEN.md](STRATEGIEN.md#verwaltung-im-browser)). Parameter tragen kurze Beschriftungen; das „i“ daneben klappt eine Erklärung auf (`paramHelp` der Strategie). Lange Beschreibungen sind auf zwei Zeilen gekürzt, „mehr“ zeigt den ganzen Text.
- **Presets für „Spiel und Tisch“:** Variante, Sonderregel, Startkapital, Basiseinsatz, Tischminimum und -maximum samt Limits je Feldtyp und je Spin unter einem Namen speichern („Speichern“), über die Auswahl laden, „Löschen“ entfernt das gewählte Preset. Gleicher Name ersetzt ein Preset. Die Presets gelten auch in Play (dort ohne Basiseinsatz). Gespeichert unter `casino-sim:tablePresets`. Presets aus Version 0.5 (ohne Limits je Feldtyp) lassen diese beim Laden unverändert.
- **Limits je Feldtyp und je Spin:** aufklappbarer Bereich unter Tischminimum und -maximum (Regeln in [SPIELE.md](SPIELE.md#tischlimits)). Die Tabelle hat je Auszahlung (35:1 Plein bis 1:1 einfache Chancen) Minimum und Maximum; ein leeres Feld übernimmt den Standard, der als grauer Platzhalter steht. 6:1 (Basket) erscheint nur am amerikanischen Tisch. Darunter Mindest- und Höchst-Gesamteinsatz je Spin. Zugeklappt zeigt der Bereich die gesetzten Limits, z. B. „35:1 bis 100 · 1:1 5–3.000“; „Nur Standard“ leert alle Felder.
- **Limit-Presets:** eigene Presets nur für die Tischlimits (Standard, Feldtypen, Gesamteinsatz), getrennt von „Spiel und Tisch“. Drei Vorlagen sind fest eingebaut (Online-Tisch 0,10 €, Spielbank 2 €, Las-Vegas-Tisch 10 €, siehe [SPIELE.md](SPIELE.md#tischlimits)); beim Auswählen steht eine kurze Beschreibung darunter. Vorlagen lassen sich nicht löschen oder überschreiben, aber als Ausgangspunkt laden, ändern und unter eigenem Namen speichern. Simulator und Play teilen sich die Limit-Presets (`casino-sim:limitPresets`).
- **Ergebnis** in Reitern: Übersicht (Kennzahlen und Ende-Gründe), Einzellauf, Peaks & Drawdowns, Verteilung, Export. Ein Reiter wird erst beim ersten Öffnen berechnet; der zuletzt gewählte bleibt ausgewählt.
- **Kacheln der Übersicht** in dieser Reihenfolge: Ø Endkontostand, Median, Im Plus, Pleite-Quote, Nicht pleite, Bester Lauf, Schlechtester Lauf, Höchster Peak, Ø Höchststand, Ø max. Drawdown, Größter Drawdown, Ø Spins, Standardabweichung. Erst das Ergebnis, dann das Risiko, dann die Extreme, zuletzt Dauer und Streuung. „Kacheln anpassen“ blendet einzelne Kacheln ein und aus; die Auswahl bleibt gespeichert (`casino-sim:kpiHidden`).
- **Fortschritt im Menü:** Während der Simulation füllt sich die Beschriftung „Simulator“ oben von links nach rechts gold (halb gold = halb fertig), auch wenn gerade ein anderer Bereich offen ist, etwa Play. Beim Überfahren steht der Prozentwert als Hinweis. Nach dem Abschluss leuchtet das Wort kurz ganz gold; bei Abbruch oder Fehler wird es sofort wieder normal. Start, Abbruch und Abschluss haben je einen Ton (siehe [EINSTELLUNGEN.md](EINSTELLUNGEN.md#soundeffekte)).
- **Würfel neben „Simulation starten“:** setzt einen neuen zufälligen Seed, ohne den Abschnitt „Läufe und Seed“ aufzuklappen. Der Würfel im Abschnitt selbst bleibt.
- **Vergleich** als aufklappbare Karte unter dem Ergebnis, mit Anzahl der Einträge.

## Ende-Bedingungen (variabel)
Ein Lauf endet nach der ersten erfüllten Bedingung. Jede Bedingung lässt sich einzeln ein- oder ausschalten. Geprüft wird vor jedem Spin, also auch vor dem ersten.

| Bedingung | Code | Beschreibung |
|---|---|---|
| **Pleite** | `bust` | Frei verfügbares Guthaben kleiner als der kleinste Einsatz des Tisches (kleinstes Minimum aller Feldtypen, mindestens der Mindest-Gesamteinsatz) und kein Einsatz mehr gefangen (En Prison). Ebenso, wenn die Strategie setzen will, das Geld aber für keine ihrer Wetten bis zu deren Minimum reicht. Der Lauf endet. |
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
- Endkontostand: Durchschnitt, Median, Standardabweichung, bester und schlechtester Lauf (bei Gleichstand mit Hinweis „einer von N“)
- Ø Gewinn bzw. Verlust je Lauf und Anteil der Läufe im Plus
- Pleite-Quote: Anteil der Läufe, die mit Pleite enden
- Peak: höchster Kontostand eines Laufs, zwischendurch oder am Ende. Angezeigt: höchster Peak aller Läufe und Ø Höchststand
- Maximaler Drawdown: größter Rückgang vom zwischenzeitlichen Höchststand, als Durchschnitt und größter Wert
- Ø und maximale Spins je Lauf (mit Laufnummer)
- Ende-Gründe: Anteil je Bedingung
- Verteilung der Endkontostände: Wie viele Läufe endeten mit welchem Kontostand? Orange = unter dem Startkapital (Verlust), blau = darüber (Gewinn), dazu eine Linie beim Startkapital. Auch als Tabelle.
  - Gibt es nur wenige verschiedene Endstände (höchstens 12), steht für jeden Wert ein eigener Balken mit Anzahl und Anteil. Beispiel: Mit „Pleite“ plus „Zielkapital 2000“ endet jeder Lauf bei 0 oder bei 2.000, also zwei Balken. Nur mit „Pleite“ endet jeder Lauf bei 0, also ein Balken.
  - Sonst ein Histogramm mit runden Klassengrenzen (z. B. 0–100, 100–200). Ein Balken zählt die Läufe, deren Endkontostand im Bereich liegt (untere Grenze eingeschlossen).
- Hinweis, wenn in keinem Lauf gesetzt wurde (Kontostand überall unverändert): meist passt der Einsatz nicht ins Tischlimit, oder die Strategie wartet auf eine Bedingung, die nie eintritt.
- Nicht pleite: Anzahl der Läufe, die noch Geld haben (mindestens den kleinsten Einsatz des Tisches) und deshalb fortgesetzt werden können.
- Peaks, Drawdowns und Endkontostand (siehe unten): Anzahl der Läufe über einstellbaren Schwellen.
- Einzellauf (siehe unten): Kontostand eines beliebigen Laufs als Linien-Chart, durchblätterbar nach Laufnummer oder als Rangliste.

## Begriffe
| Begriff | Bedeutung |
|---|---|
| Peak (Höchststand) | Der höchste Kontostand, den ein Lauf erreicht hat, zwischendurch oder am Ende. Mindestens das Startkapital. |
| Drawdown | Rückgang von einem vorherigen Höchststand bis zum folgenden Tief. Je Lauf zählt der größte, in € und in % des Höchststands davor. Ein Lauf, der pleitegeht, hat 100 %. |
| Endkontostand | Kontostand beim Ende des Laufs (Ende-Bedingung). |

Beispiel: Ein Lauf steigt von 1.000 auf 4.160 und endet bei 0. Peak 4.160, Drawdown 4.160 € (100 %), Endkontostand 0.

## Peaks, Drawdowns und Endkontostand
Drei Zählungen über alle Läufe der Auswertung (Reiter „Peaks & Drawdowns“). Die Schwellen lassen sich nach der Simulation ändern, ohne neu zu rechnen; sie werden im Browser gespeichert.
- **Großer Peak ab X €** (Standard: 1,5 × Startkapital): Läufe, deren Höchststand mindestens X € erreichte, zählen als groß, die übrigen als flach. Der Hinweis nennt, wie viel Prozent über dem Startkapital das ist.
- **Großer Drawdown ab Y % vom Höchststand** (Standard 50 %): Läufe, deren Kontostand irgendwann um mindestens Y % unter einen vorherigen Höchststand fiel, zählen als groß, die übrigen als flach.
- **Endkontostand ab Z €** (Standard: Startkapital): Läufe, die mit mindestens Z € endeten, und die übrigen.
- Ein dünner Balken zeigt jeweils das Verhältnis.

## Einzellauf
- Linien-Chart des Kontostands über alle Spins eines Laufs. Die Kopfzeile nennt Seed, Ende-Grund, Spins, Endkontostand, Peak, größten Drawdown und bei fortgesetzten Läufen die Zahl der Abschnitte.
- **Spins seitenweise:** Unter dem Chart stehen alle Spins des Laufs in der Spaltenfolge Spin, Zahl, Gewinn, Kontostand, Wette, aufgeteilt in Seiten (50, 100, 300 oder 1.000 je Seite). « ‹ › » blättern, das Feld „Seite“ springt direkt, das Feld „Spin“ springt zur Seite mit diesem Spin und hebt ihn hervor. Spins ohne gespeicherten Verlauf werden für die gewünschte Seite im Hintergrund nachgespielt; der Lauf wird dafür nur bis zum Ende der Seite gerechnet.
- **Reihenfolge:** Laufnummer, „Nicht pleite“ (nur Läufe, die noch Geld haben, nach Laufnummer) oder eine Rangliste: höchster Peak, höchster Endstand, niedrigster Endstand, größter Drawdown (€ oder %), meiste Spins. Bei Gleichstand kommt die kleinere Laufnummer zuerst. Ranglisten enthalten nur Läufe der Auswertung (ohne Debug-Läufe, außer sie sind eingeschlossen).
- **Blätterleiste:** springt zum ersten (« ), vorherigen (‹), nächsten (›) oder letzten (») Eintrag der gewählten Reihenfolge und zeigt den Lauf sofort an. Dazwischen steht die Laufnummer bzw. der Platz zum direkten Eingeben. Pfeiltasten links/rechts blättern, wenn die Leiste den Fokus hat.
- **Top-Liste:** Bei einer Rangliste stehen die ersten X Läufe (Standard 10, höchstens 100) mit ihrem Wert darunter; ein Klick zeigt den Lauf.
- Läufe ohne gespeicherten Verlauf werden mit ihrem Seed im Hintergrund exakt nachgespielt.

### Den Chart lesen
- Die Linie ist der Kontostand nach jedem Spin, links beginnt sie beim Startkapital (Spin 0). Die waagerechte Linie „Start“ markiert das Startkapital: Liegt die Kurve darüber, ist der Lauf zu diesem Zeitpunkt im Plus.
- Über dem Chart stehen Höchststand und Tiefststand mit dem Spin, in dem sie erreicht wurden, und der Endkontostand. Rechts am Ende der Linie steht der Endkontostand.
- Mit der Maus (oder den Pfeiltasten, wenn der Chart den Fokus hat) zeigt ein Hinweis je Spin Kontostand, Änderung und gezogene Zahl.
- **Bester Lauf** = höchster Endkontostand, **schlechtester Lauf** = niedrigster Endkontostand. Es zählt nur der Stand am Ende, nicht der Verlauf. Der beste Lauf ist also nicht unbedingt der mit dem höchsten Peak: Ein Lauf kann zwischendurch auf 4.000 steigen und trotzdem bei 0 enden. Für den höchsten Zwischenstand gibt es die Rangliste „Höchster Peak“.
- Enden viele Läufe mit demselben Wert (typisch: viele Pleiten mit 0), ist der „schlechteste“ einfach der erste davon; die Kennzahl zeigt dann „einer von N“. Aussagekräftiger ist dann die Rangliste „Größter Drawdown“ oder die Verteilung der Endkontostände.

## Fortsetzen
Nach einer Simulation steht über den Reitern, wie viele Läufe nicht pleite sind, mit dem Knopf „… weiter simulieren“. Er spielt jeden dieser Läufe mit denselben Einstellungen und Ende-Bedingungen weiter, als ob mit dem aktuellen Kontostand eine neue Session begänne. Das geht so oft, bis kein Lauf mehr liquide ist.

- **Nicht pleite (liquide):** Ende-Grund ist nicht „Pleite“ und der Kontostand ist mindestens der kleinste Einsatz des Tisches (siehe [SPIELE.md](SPIELE.md#tischlimits)). Läufe, die mit Zielkapital, Spinzahl, Stop-Loss, Gewinnziel oder Sicherheitsgrenze endeten, zählen dazu.
- **Ende-Bedingungen je Abschnitt:** Feste Spinzahl und Sicherheitsgrenze zählen ab dem Beginn des Abschnitts (100 Spins = 100 weitere Spins). Stop-Loss und Gewinnziel gelten ab dem Kontostand zu Beginn des Abschnitts. Das Zielkapital behält seinen Abstand zum Startkapital: Ziel 2.000 bei 1.000 Start heißt im nächsten Abschnitt „+1.000 ab dem aktuellen Stand“. Pleite beendet einen Lauf endgültig.
- **Strategie und Zufall laufen weiter:** Der Lauf wird nicht neu gestartet. Die Strategie behält ihren Zustand (z. B. die Progression), sieht weiterhin das ursprüngliche Startkapital und bekommt die nächsten Zahlen derselben Kugelfolge. Technisch wird jeder fortgesetzte Lauf mit seinem Seed von vorn gespielt und läuft dann einen Abschnitt weiter; der erste Teil ist dadurch exakt derselbe.
- **Auswertung:** Endkontostand, Spins, Peak und Drawdown gelten danach für den ganzen Lauf über alle Abschnitte. Alle Reiter, der Vergleich und der Export werden aktualisiert. Die Zusammenfassung (CSV) nennt je Lauf die Zahl der Abschnitte (`segments`).
- Im Einzellauf zeigt die Reihenfolge „Nicht pleite“ genau diese Läufe.

## Vergleich, Speichern und Laden
Jede fertige Simulation wird mit Strategie, Parametern, Einstellungen und Kennzahlen in einer Liste gespeichert (die letzten 30, im Browser). Die Spalte „Liquide“ zeigt, wie viele Läufe nicht pleite sind.
- **Laden** zeigt das Ergebnis dieser Session wieder an, mit allen Reitern, Charts, Einzelläufen und Export. Fortgesetzte Läufe sind dabei; nicht-pleite Läufe lassen sich auch nach dem Laden weiter fortsetzen. Das Ergebnis trägt den Hinweis „geladen“.
- **Übernehmen** lädt nur die Einstellungen in das Formular, z. B. um eine Strategie mit demselben Seed gegen eine andere laufen zu lassen.
- Gespeichert wird im Browser (IndexedDB): Einstellungen, der Strategie-Code zum Zeitpunkt der Simulation (spätere Änderungen an der Strategie verändern eine gespeicherte Session nicht), die Abschnitte je Lauf und das Ergebnis. Sessions mit mehr als 200.000 Läufen werden ohne Ergebnis gespeichert und beim Laden mit demselben Seed neu berechnet, mit identischem Ergebnis.
- Entfernen (×) und „Leeren“ löschen auch die gespeicherten Daten. Einträge aus Versionen vor 0.4 haben keine gespeicherten Daten und lassen sich nur übernehmen.

## Verlauf aufzeichnen
Der Verlauf je Spin wird nur für die ersten Läufe gespeichert (Standard: 5 Läufe, höchstens 100.000 Spins). Die Zusammenfassung enthält immer alle Läufe. Wird ein aufgezeichneter Lauf fortgesetzt, wird sein Verlauf neu aufgezeichnet, solange die Grenze reicht. Details in [EXPORT.md](EXPORT.md).

## Debug-Modus
- Nur verfügbar, wenn in den Einstellungen „Debug-Funktionen anzeigen“ eingeschaltet ist. Ist der Schalter aus, ist „Erweitert“ ausgeblendet und eine früher eingetragene Folge wird nicht angewendet, damit ausgeblendete Vorgaben kein Ergebnis verändern.
- Ergebnisse lassen sich als Folge vorgeben, z. B. `31, 0, 00` (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)). Sie ersetzen die ersten Spins eines Laufs.
- Geltung wählbar: nur Lauf 1 (Standard) oder jeder Lauf.
- Läufe mit vorgegebenen Ergebnissen sind im Export markiert (`mode = debug`, `forced = true`) und fließen nicht in die Auswertung ein, es sei denn, „Debug-Läufe in die Statistik aufnehmen“ ist aktiviert.
- Ist der Debug-Modus aktiv, ist der Start-Knopf rot beschriftet und das Ergebnis trägt einen Hinweis.
