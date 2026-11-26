# Manuelles Spielen und Debug

Zwei Funktionen für die Entwicklung: selbst spielen, um Strategien zu erarbeiten, und Ergebnisse gezielt vorgeben, um die Spiel-Logik zu prüfen.

## Manueller Modus
- Der Nutzer wählt Variante (0 oder 0/00), Startkapital und Tischlimit.
- Wetten werden über eine Tischansicht gesetzt, mit allen Wettarten aus [SPIELE.md](SPIELE.md).
- Mehrere Wetten pro Spin sind möglich.
- Nach dem Drehen werden Auszahlungen und Kontostand angezeigt.
- Der Verlauf wird mitgeschrieben und kann als CSV exportiert werden (siehe [EXPORT.md](EXPORT.md)).
- Der Nutzer kann die Session jederzeit beenden.

### Zweck
- Eigene Strategien ausprobieren, bevor sie als Code formalisiert werden.
- Prüfen, ob Auszahlungen und Feldzuordnung dem echten Tisch entsprechen.

## Debug-Modus: festes Ergebnis
- Vor dem nächsten Spin lässt sich ein Ergebnis festlegen, z. B. `31`.
- Das Ergebnis gilt nur für diesen einen Spin. Danach kehrt der Zufall zurück.
- Mehrere Ergebnisse lassen sich in eine Warteschlange legen, z. B. `[31, 0, 00]`.
- Jeder Spin mit festem Ergebnis wird im Export mit `forced = true` markiert.
- Im Simulationsmodus gilt das Gleiche: Die Warteschlange wird vor dem Lauf gefüllt.

### Zweck
- Gewinn- und Verlustfälle reproduzierbar auslösen.
- Grenzfälle prüfen, z. B. Zero-Regeln bei La Partage oder En Prison.
- Auszahlungen einzelner Wetten gezielt testen.

### Regeln
- Ungültige Werte werden abgelehnt, z. B. 37 bei europäisch.
- Der Debug-Modus ist sichtbar gekennzeichnet, damit nie versehentlich mit vorgegebenen Ergebnissen gewertet wird.
- Vorgegebene Ergebnisse werden nicht in die Statistik aufgenommen, es sei denn, der Nutzer aktiviert das ausdrücklich.

## Tests für die Spiel-Logik
Die Debug-Funktion ist die Grundlage für Tests. Jede Wettart erhält Testfälle mit festen Ergebnissen. Die erwarteten Auszahlungen stehen in [SPIELE.md](SPIELE.md). Details in [ENTWICKLUNG.md](ENTWICKLUNG.md).
