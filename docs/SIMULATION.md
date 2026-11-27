# Simulation

## Ablauf
1. Konfiguration wählen: Spiel, Variante, Sonderregel, Strategie und ihre Parameter, Startkapital, Basiseinsatz, Tischlimit, Ende-Bedingung, Anzahl Läufe, Seed.
2. Worker startet. Pro Lauf werden Spins ausgeführt, bis die Ende-Bedingung greift.
3. Fortschritt wird angezeigt (Lauf, Spins, Dauer, geschätzte Restzeit). Abbrechen ist jederzeit möglich.
4. Ergebnis wird ausgewertet und kann exportiert werden. Jede fertige Simulation landet in der Vergleichsliste.

Welche Einstellungen für ein Ziel am besten oder schlechtesten funktionieren, sucht der Bereich **Optimierung** automatisch (siehe [OPTIMIERUNG.md](OPTIMIERUNG.md)). Er übernimmt die fixen Werte aus diesem Formular.

## Aufbau der Oberfläche
- **Formular** in aufklappbaren Abschnitten: Strategie, Spiel und Tisch, Lauf-Ende, Läufe und Seed, Erweitert (Debug und Verlauf aufzeichnen). Zugeklappt zeigt jeder Abschnitt eine Zusammenfassung, z. B. „Europäisch · La Partage · Start 1.000 · Basis 10 · Tisch 1–1.000“. Welche Abschnitte offen sind, merkt sich der Browser. Ist der Debug-Modus aktiv, zeigt „Erweitert“ einen roten Hinweis.
- **Ergebnis** in Reitern: Übersicht (Kennzahlen und Ende-Gründe), Verteilung, Peaks & Drawdowns, Einzellauf, Export. Ein Reiter wird erst beim ersten Öffnen berechnet; der zuletzt gewählte bleibt ausgewählt.
- **Vergleich** als aufklappbare Karte unter dem Ergebnis, mit Anzahl der Einträge.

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
- Peaks und Drawdowns (siehe unten): Anzahl der Läufe mit großem bzw. flachem Peak und Drawdown, Schwellen frei einstellbar.
- Einzellauf (siehe unten): Kontostand eines beliebigen Laufs als Linien-Chart, durchblätterbar nach Laufnummer oder als Rangliste.

## Begriffe
| Begriff | Bedeutung |
|---|---|
| Peak (Höchststand) | Der höchste Kontostand, den ein Lauf erreicht hat, zwischendurch oder am Ende. Mindestens das Startkapital. |
| Drawdown | Rückgang von einem vorherigen Höchststand bis zum folgenden Tief. Je Lauf zählt der größte, in € und in % des Höchststands davor. Ein Lauf, der pleitegeht, hat 100 %. |
| Endkontostand | Kontostand beim Ende des Laufs (Ende-Bedingung). |

Beispiel: Ein Lauf steigt von 1.000 auf 4.160 und endet bei 0. Peak 4.160, Drawdown 4.160 € (100 %), Endkontostand 0.

## Peaks und Drawdowns
Zwei Zählungen über alle Läufe der Auswertung. Die Schwellen lassen sich nach der Simulation ändern, ohne neu zu rechnen; sie werden im Browser gespeichert.
- **Großer Peak ab X % über Startkapital** (Standard 50 %): Läufe, deren Höchststand mindestens Startkapital × (1 + X %) erreichte, zählen als groß, die übrigen als flach. Bei 1.000 Startkapital und 50 % also ab 1.500.
- **Großer Drawdown ab Y % vom Höchststand** (Standard 50 %): Läufe, deren Kontostand irgendwann um mindestens Y % unter einen vorherigen Höchststand fiel, zählen als groß, die übrigen als flach.
- Ein dünner Balken zeigt das Verhältnis groß zu flach.

## Einzellauf
- Linien-Chart des Kontostands über alle Spins eines Laufs, dazu die Spins mit Wetten, Gewinn und Kontostand (erste 300). Die Kopfzeile nennt Seed, Ende-Grund, Spins, Endkontostand, Peak und größten Drawdown.
- **Reihenfolge:** Laufnummer oder eine Rangliste: höchster Peak, höchster Endstand, niedrigster Endstand, größter Drawdown (€ oder %), meiste Spins. Bei Gleichstand kommt die kleinere Laufnummer zuerst. Ranglisten enthalten nur Läufe der Auswertung (ohne Debug-Läufe, außer sie sind eingeschlossen).
- **Blätterleiste:** springt zum ersten (« ), vorherigen (‹), nächsten (›) oder letzten (») Eintrag der gewählten Reihenfolge und zeigt den Lauf sofort an. Dazwischen steht die Laufnummer bzw. der Platz zum direkten Eingeben. Pfeiltasten links/rechts blättern, wenn die Leiste den Fokus hat.
- **Top-Liste:** Bei einer Rangliste stehen die ersten X Läufe (Standard 10, höchstens 100) mit ihrem Wert darunter; ein Klick zeigt den Lauf.
- Läufe ohne gespeicherten Verlauf werden mit ihrem Seed im Hintergrund exakt nachgespielt.

### Den Chart lesen
- Die Linie ist der Kontostand nach jedem Spin, links beginnt sie beim Startkapital (Spin 0). Die waagerechte Linie „Start“ markiert das Startkapital: Liegt die Kurve darüber, ist der Lauf zu diesem Zeitpunkt im Plus.
- Über dem Chart stehen Höchststand und Tiefststand mit dem Spin, in dem sie erreicht wurden, und der Endkontostand. Rechts am Ende der Linie steht der Endkontostand.
- Mit der Maus (oder den Pfeiltasten, wenn der Chart den Fokus hat) zeigt ein Hinweis je Spin Kontostand, Änderung und gezogene Zahl.
- **Bester Lauf** = höchster Endkontostand, **schlechtester Lauf** = niedrigster Endkontostand. Es zählt nur der Stand am Ende, nicht der Verlauf. Der beste Lauf ist also nicht unbedingt der mit dem höchsten Peak: Ein Lauf kann zwischendurch auf 4.000 steigen und trotzdem bei 0 enden. Für den höchsten Zwischenstand gibt es die Rangliste „Höchster Peak“.
- Enden viele Läufe mit demselben Wert (typisch: viele Pleiten mit 0), ist der „schlechteste“ einfach der erste davon; die Kennzahl zeigt dann „einer von N“. Aussagekräftiger ist dann die Rangliste „Größter Drawdown“ oder die Verteilung der Endkontostände.

## Vergleich
Jede fertige Simulation wird mit Strategie, Parametern, Einstellungen und Kennzahlen in einer Liste gespeichert (die letzten 30, im Browser). „Übernehmen“ lädt die Einstellungen eines Eintrags zurück in das Formular, z. B. um eine Strategie mit demselben Seed gegen eine andere laufen zu lassen.

## Verlauf aufzeichnen
Der Verlauf je Spin wird nur für die ersten Läufe gespeichert (Standard: 5 Läufe, höchstens 100.000 Spins). Die Zusammenfassung enthält immer alle Läufe. Details in [EXPORT.md](EXPORT.md).

## Debug-Modus
- Ergebnisse lassen sich als Folge vorgeben, z. B. `31, 0, 00` (siehe [MANUELLES_SPIELEN.md](MANUELLES_SPIELEN.md)). Sie ersetzen die ersten Spins eines Laufs.
- Geltung wählbar: nur Lauf 1 (Standard) oder jeder Lauf.
- Läufe mit vorgegebenen Ergebnissen sind im Export markiert (`mode = debug`, `forced = true`) und fließen nicht in die Auswertung ein, es sei denn, „Debug-Läufe in die Statistik aufnehmen“ ist aktiviert.
- Ist der Debug-Modus aktiv, ist der Start-Knopf rot beschriftet und das Ergebnis trägt einen Hinweis.
