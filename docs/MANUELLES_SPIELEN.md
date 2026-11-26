# Manuelles Spielen und Debug

Zwei Funktionen für die Entwicklung: selbst spielen, um Strategien zu erarbeiten, und Ergebnisse gezielt vorgeben, um die Spiel-Logik zu prüfen.

## Manueller Modus
- Der Nutzer wählt Variante (0 oder 0/00), Sonderregel, Startkapital, Tischlimit und optional einen Seed (Bereich „Tisch-Einstellungen“). Eine neue Session übernimmt die Werte.
- Wetten werden über eine Tischansicht gesetzt, mit allen Wettarten aus [SPIELE.md](SPIELE.md). Der Tisch steht hochkant, damit er auch auf dem Handy passt.
- Mehrere Wetten pro Spin sind möglich. Wiederholtes Tippen auf dieselbe Stelle erhöht den Einsatz.
- Nach dem Drehen werden Auszahlungen und Kontostand angezeigt.
- Der Verlauf wird mitgeschrieben, als Chart des Kontostands angezeigt und kann als CSV exportiert werden (siehe [EXPORT.md](EXPORT.md)).
- Nach jedem Spin ertönt ein kurzer Sound: aufsteigend bei Gewinn (Summe des Spins im Plus), absteigend bei Verlust, still bei ±0.
- Über dem Tisch stehen Regler für die Lautstärke der Soundeffekte (mit An/Aus) und der Hintergrundmusik (sobald ein YouTube-Link gesetzt ist, mit Abspielen/Pause). Sie sind mit den Reglern in den Einstellungen verbunden (siehe [EINSTELLUNGEN.md](EINSTELLUNGEN.md)).
- Der Nutzer kann die Session jederzeit beenden. Fällt das verfügbare Guthaben unter das Tischminimum, endet die Session automatisch (Pleite).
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

- Jetonwert wählen: 1, 5, 10, 25, 100, 500 oder ein eigener Wert.
- „Antippen entfernt Jetons“ zieht beim Tippen den Jetonwert wieder ab.
- Am Computer zeigt das Überfahren mit der Maus, welche Zahlen eine Wette abdeckt.
- „Wette per Eingabe“ setzt eine Wette über Wettart, Felder und Einsatz, z. B. für genaue Tests.
- „Rückgängig“, „Alle entfernen“ und „Letzte wiederholen“ helfen beim Setzen. „Wetten liegen lassen“ (Standard: an) lässt die Wetten nach dem Spin für den nächsten Spin liegen.
- Leertaste dreht am Rad (Computer). Auf dem Handy liegt unter dem Tisch eine Leiste mit Kontostand und „Drehen“.

### Zweck
- Eigene Strategien ausprobieren, bevor sie als Code formalisiert werden.
- Prüfen, ob Auszahlungen und Feldzuordnung dem echten Tisch entsprechen.

## Debug-Modus: festes Ergebnis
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
