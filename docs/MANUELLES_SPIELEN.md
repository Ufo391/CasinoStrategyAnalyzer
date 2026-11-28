# Manuelles Spielen und Debug

Zwei Funktionen für die Entwicklung: selbst spielen, um Strategien zu erarbeiten, und Ergebnisse gezielt vorgeben, um die Spiel-Logik zu prüfen.

## Manueller Modus (Play)
Bereich **Play** im Menü (Adresse `#manuell`), ganz links. Oben stehen die Tischeinstellungen, darunter die Karte „Let's Play“ mit dem Tisch.

- Der Nutzer wählt Variante (0 oder 0/00), Sonderregel, Startkapital, Tischlimit und optional einen Seed (Karte „Tischeinstellungen“). Eine neue Session übernimmt die Werte. Gespeicherte Presets aus „Spiel und Tisch“ lassen sich dort laden und neue anlegen (gemeinsam mit dem Simulator, siehe [SIMULATION.md](SIMULATION.md#aufbau-der-oberfläche)); der Basiseinsatz eines Presets wird in Play nicht gebraucht.
- **Tischlimits je Feldtyp und je Spin:** derselbe Bereich wie im Simulator, mit denselben Vorlagen und eigenen Limit-Presets (siehe [SPIELE.md](SPIELE.md#tischlimits) und [SIMULATION.md](SIMULATION.md#aufbau-der-oberfläche)). Sie gelten ab „Neue Session starten“. Die Kopfzeile des Tisches nennt „Limits je Feldtyp“, beim Überfahren alle Werte.
- Beim Setzen wird jede Wette sofort gegen Minimum und Maximum ihres Feldtyps und gegen den höchsten Gesamteinsatz geprüft; die Meldung nennt das Limit, z. B. „Einsatz 5 liegt unter dem Tischminimum 10 für Rot (1:1).“ Der Mindest-Gesamteinsatz wird erst beim Drehen geprüft, weil der Einsatz beim Setzen wächst: Liegt zu wenig auf dem Tisch, dreht das Rad nicht und eine Meldung erscheint.
- Wetten werden über eine Tischansicht gesetzt, mit allen Wettarten aus [SPIELE.md](SPIELE.md). Der Tisch steht hochkant, damit er auch auf dem Handy passt.
- Mehrere Wetten pro Spin sind möglich. Wiederholtes Tippen auf dieselbe Stelle erhöht den Einsatz.
- Nach dem Drehen werden Auszahlungen und Kontostand angezeigt.
- Der Verlauf wird mitgeschrieben, als Chart des Kontostands angezeigt und kann als CSV exportiert werden (siehe [EXPORT.md](EXPORT.md)).
- **Spins:** Unter dem Chart stehen alle Spins der Session in derselben Tabelle wie im Einzellauf des Simulators: Spin, Zahl, Gewinn, Kontostand, Wette, seitenweise (50 bis 1.000 je Seite) mit Sprung zu einem Spin. Nach jedem Spin springt sie auf die letzte Seite und hebt den neuesten Spin hervor.
- Läuft im Hintergrund eine Simulation oder Optimierung, zeigt die goldene Füllung der Beschriftung „Simulator“ bzw. „Optimizer“ oben den Fortschritt, ohne Play zu verlassen.
- Soundeffekte: ein kurzes Klacken beim Setzen eines Jetons, ein weiches Wusch beim Entfernen (auch Mülleimer, Rückgängig, × in der Liste). Nach jedem Spin aufsteigend bei Gewinn (Summe des Spins im Plus), absteigend bei Verlust, still bei ±0. Lautstärke, An/Aus und Musik stehen nur in den Einstellungen (siehe [EINSTELLUNGEN.md](EINSTELLUNGEN.md)).
- Der Nutzer kann die Session jederzeit beenden. Fällt das verfügbare Guthaben unter den kleinsten Einsatz des Tisches (kleinstes Minimum aller Feldtypen, mindestens der Mindest-Gesamteinsatz), endet die Session automatisch (Pleite).
- Die Session bleibt beim Neuladen der Seite erhalten.

### Bedienung des Tisches
| Stelle | Wette |
|---|---|
| Mitte einer Zahl | Plein |
| Linie zwischen zwei Zahlen | Split |
| Kreuzung von vier Zahlen | Corner |
| rechter Rand, Höhe einer Reihe | Street |
| rechter Rand, Linie zwischen zwei Reihen | Sixline |
| Linie zwischen Null und erster Reihe | Split mit Null |
| Kreuzungen an der Null-Linie | Trio |
| rechter Rand an der Null-Linie | First Four (europäisch) bzw. Basket (amerikanisch) |
| Linie zwischen 0 und 00 | Split 0/00 (amerikanisch) |
| linke Spalten, untere Reihe | einfache Chancen, Dutzende, Kolonnen |

- **Leiste unter dem Tisch:** Jeton-Auswahl, Schalter „Entfernen“, Mülleimer und auf dem Handy zusätzlich letzte Zahl, Kontostand, Einsatz und die runde Taste zum Drehen (Kreispfeil). Die Leiste bleibt beim Scrollen am unteren Rand sichtbar.
- **Jeton wählen:** Die Taste mit dem aktuellen Jeton öffnet eine Liste der aktiven Jetons. Standard sind 1 (weiß), 5 (rot), 10 (blau), 25 (grün), 100 (schwarz) und 500 (lila).
- **Jetons bearbeiten:** in den Einstellungen (Zahnrad, siehe [EINSTELLUNGEN.md](EINSTELLUNGEN.md)): eigene Jetons anlegen und löschen, Jetons aktiv oder inaktiv schalten. Der Link „Jetons bearbeiten“ in der Jeton-Liste führt dorthin.
- **Mülleimer:** nimmt alle Einsätze auf einmal vom Tisch (gefangene En-Prison-Einsätze bleiben).
- Auf dem Tisch hat jede Wette die Farbe des passenden Jetons; bei krummen Beträgen die des größten Jetons darunter.
- **Entfernen:** Das Symbol mit dem Minus ist ein Umschalter. Grau = aus (Tippen setzt Jetons), farbig = an (Tippen nimmt den gewählten Jetonwert wieder weg).
- Am Computer zeigt das Überfahren mit der Maus, welche Zahlen eine Wette abdeckt.
- „Wette per Eingabe“ setzt eine Wette über Wettart, Felder und Einsatz, z. B. für genaue Tests.
- „Rückgängig“, „Alle entfernen“ und „Letzte wiederholen“ helfen beim Setzen. „Wetten liegen lassen“ (Standard: an) lässt die Wetten nach dem Spin für den nächsten Spin liegen.
- Leertaste dreht am Rad (Computer). Am Computer steht die große Taste „Drehen“ rechts neben dem Tisch, auf dem Handy die runde Taste in der Leiste. Im Debug-Modus ist sie rot.

### Zweck
- Eigene Strategien ausprobieren, bevor sie als Code formalisiert werden.
- Prüfen, ob Auszahlungen und Feldzuordnung dem echten Tisch entsprechen.

## Debug-Modus: festes Ergebnis
- Nur sichtbar, wenn in den Einstellungen „Debug-Funktionen anzeigen“ eingeschaltet ist (Standard: aus). Wird der Schalter ausgeschaltet, leert Play die Warteschlange, damit keine verborgene Vorgabe den nächsten Spin bestimmt.
- Vor dem nächsten Spin lässt sich ein Ergebnis festlegen, z. B. `31`.
- Das Ergebnis gilt nur für diesen einen Spin. Danach kehrt der Zufall zurück.
- Mehrere Ergebnisse lassen sich in eine Warteschlange legen, z. B. `[31, 0, 00]`. Einzelne Einträge lassen sich wieder entfernen.
- Jeder Spin mit festem Ergebnis wird im Export mit `forced = true` markiert.
- Im Simulationsmodus gilt das Gleiche: Die Warteschlange wird vor dem Lauf gefüllt (siehe [SIMULATION.md](SIMULATION.md)).
- Der Zufallsgenerator läuft bei vorgegebenen Spins weiter. Die übrigen Spins sind deshalb dieselben wie ohne Vorgabe.

### Zweck
- Gewinn- und Verlustfälle reproduzierbar auslösen.
- Grenzfälle prüfen, z. B. Zero-Regeln bei La Partage oder En Prison.
- Auszahlungen einzelner Wetten gezielt testen.

### Regeln
- Ungültige Werte werden abgelehnt, z. B. 37 oder 00 bei europäisch.
- Der Debug-Modus ist sichtbar gekennzeichnet: roter Hinweis mit dem nächsten Ergebnis, roter „Drehen“-Knopf, markierte Spins im Verlauf.
- Vorgegebene Ergebnisse werden nicht in die Statistik aufgenommen, es sei denn, der Nutzer aktiviert das ausdrücklich (Simulation: „Debug-Läufe in die Statistik aufnehmen“).

## Tests für die Spiel-Logik
Die Debug-Funktion ist die Grundlage für Tests. Jede Wettart erhält Testfälle mit festen Ergebnissen. Die erwarteten Auszahlungen stehen in [SPIELE.md](SPIELE.md). Details in [ENTWICKLUNG.md](ENTWICKLUNG.md).
