# Trinity verallgemeinert: jedes Feld, jede Auszahlung

Trinity setzt auf 2:1 (12 Zahlen), spielt jede Einsatzstufe zweimal und verdreifacht dann. Dieses Dokument zeigt, woher diese Zahlen kommen, wie man sie für jedes andere Feld herleitet (z. B. 5:1 auf eine Sixline) und was sich dabei am Verhalten ändert. Die Regeln des heutigen Trinity stehen in [STRATEGIEN.md](STRATEGIEN.md#trinity).

## Eselsbrücke
> **Das Feld zahlt A:1 → A Runden mit gleichem Einsatz, dann den Einsatz × (A + 1). Dann wieder A Runden, wieder × (A + 1) …**

| Feld | Stufen |
|---|---|
| 1:1 | 1 × 1B, 1 × 2B, 1 × 4B … (Martingale) |
| 2:1 | 2 × 1B, 2 × 3B, 2 × 9B … (Trinity) |
| 5:1 | 5 × 1B, 5 × 6B, 5 × 36B … |
| 7:1 | 7 × 1B, 7 × 8B, 7 × 64B … |
| 35:1 | 35 × 1B, 35 × 36B … |

- **Warum es aufgeht:** Kommt der Treffer in der letzten Runde einer Stufe, holt er genau alles Verlorene zurück plus 1 B; kommt er früher, bleibt mehr. Gleichbedeutend: **neue Stufe = alles bisher Verlorene + 1 B** (7:1: nach 7 × 1B verloren → 8B; nach 7 + 56 = 63 verloren → 64B).
- **Gilt für die aggressive Spielweise mit Garantie g = 1** (der Trinity-Fall). Vorsichtig: nur die erste Stufe eine Runde länger (A + 1 Runden), danach gleich. Mit größerem g wird es flacher, siehe [Die Garantie g in einfachen Worten](#die-garantie-g-in-einfachen-worten).
- **Schreibweise A:X:** Am Roulettetisch ist X immer 1, alle Auszahlungen sind k:1. Für Quoten mit X ≠ 1 (z. B. 3:2) gilt die Regel so nicht.
- **7:1 ist ein Gedankenexperiment:** Am Tisch gibt es kein 7:1-Feld (es bräuchte 4,5 Zahlen). Echte Felder: 1:1, 2:1, 5:1, 8:1, 11:1, 17:1, 35:1 und Kombinationen wie 3:1 (9 Zahlen). Nachrechnen lässt sich jedes k mit `node tools/trinity-allgemein.mjs plan --k 7`.

## Kurzfassung
- **Eine Regel trägt alles (Bilanzregel):** Jeder Treffer beendet den Zyklus und muss alle Verluste des Zyklus zurückholen plus einen Mindestgewinn g.
- **Formel:** Bei einem Feld mit Auszahlung k:1 und gewünschter Garantie g gilt
  - Spiele je Stufe **r = k + 1 − g**
  - Faktor zur nächsten Stufe **f = (k + 1) / g**
- **Reines Trinity auf einem k:1-Feld** (g = 1): jede Stufe **k-mal** spielen, dann **mal (k + 1)**. Vorsichtig (±0): die erste Stufe **(k + 1)-mal**.
- **Handregel ohne Formel (aggressiv):** Einsatz der nächsten Stufe = bisherige Verluste im Zyklus / g + 1. Bei g = 1 also: **alle bisherigen Verluste + 1**. Vorsichtig im reinen Trinity: genau die bisherigen Verluste.
- **5:1 (Sixline), rein:** B, B, B, B, B, dann 6B fünfmal, dann 36B fünfmal, 216B … Mit Faktor 2 statt 6 (g = 3): B dreimal, 2B dreimal, 4B dreimal …
- **Sonderfälle:** 1:1 ergibt genau Martingale (×2), 2:1 genau Trinity (zweimal, ×3), zwei Dutzende (0,5:1) genau „×3 nach jedem Fehlschlag“.
- **Deine Vermutung** (früher pleite, höhere Peaks): Früher pleite stimmt deutlich. Höhere Peaks gibt es nur als seltene Ausreißer; die Chance, einen bestimmten Peak zu erreichen, steigt nicht, bei Split und Plein fällt sie sogar (Abschnitt 7).

## 1. Begriffe
| Zeichen | Bedeutung | Trinity heute |
|---|---|---|
| m | Anzahl gesetzter Zahlen | 12 |
| k | Auszahlung k:1 (Gewinn je 1 Einsatz bei Treffer), k = 36 / m − 1 | 2 |
| p | Trefferchance je Runde, europäisch m / 37 | 32,4 % |
| B | Basiseinsatz (Einheit; alle Beträge unten in B) | Feld „Basiseinsatz“ |
| r | Spiele je Einsatzstufe | 2 |
| f | Faktor von einer Stufe zur nächsten | 3 |
| g | garantierter Mindestgewinn eines Zyklus (in B) | aggressiv 1, vorsichtig 0 |
| e | zusätzliche Spiele auf der ersten Stufe | aggressiv 0, vorsichtig 1 |

Ein **Zyklus** beginnt mit B und endet mit dem ersten Treffer. Eine **Stufe** ist eine Folge gleich hoher Einsätze.

### Die Garantie g in einfachen Worten
**Was g ist:** der Gewinn, der dir sicher bleibt, wenn ein Zyklus mit einem Treffer endet, egal in welcher Runde der Treffer kommt. Bei Trinity ist g = 1: Jeder abgeschlossene Zyklus bringt mindestens +1 B.

**Wie g den Plan formt (Puffer-Bild):** Ein Treffer bringt k Einsätze. Davon hältst du g als Gewinn zurück. Der Rest, k − g, ist dein **Puffer**: So viele Fehlschläge kannst du auf derselben Stufe zusätzlich bezahlen, bevor ein Treffer weniger als g übrig ließe. Darum spielst du eine Stufe 1 + (k − g) = **k + 1 − g** Runden. Ist der Puffer verbraucht, muss der Einsatz so weit steigen, dass ein Treffer wieder alles Verlorene plus g bringt und wieder denselben Puffer hat; daraus wird der Faktor **(k + 1) / g**.

| 5:1 mit | Puffer k − g | Runden je Stufe | Faktor | Charakter |
|---|---:|---:|---:|---|
| g = 1 | 4 | 5 | × 6 | lange Stufen, große Sprünge |
| g = 3 | 2 | 3 | × 2 | mittel |
| g = 5 | 0 | 1 | × 1,2 | jede Runde ein bisschen mehr |

**Wirkung:**
- **Kleines g** (1): lange Stufen, große Sprünge. Billig bei kurzen Fehlserien, sehr teuer bei langen. Frühe Treffer in einer hohen Stufe bringen große Überschüsse, daher hohe Peaks, aber öfter früh pleite.
- **Großes g**: kurze Stufen, kleine Schritte. Höherer Mindestgewinn je Zyklus, schon ab Runde 2 etwas höhere Einsätze, kaum Überschüsse, seltener früh pleite. Gemessen (Abschnitt 7, Sixline): pleite in den ersten 100 Runden bei g = 1 77,5 %, bei g = 3 55,7 %, bei g = 5 45,4 %.

**Warum es g braucht:** Ohne Garantie (g = 0) gibt es keine Stufen, die funktionieren. Eine Stufe hätte dann k + 1 Runden, und ein Treffer in deren letzter Runde holt nur die Verluste dieser einen Stufe zurück, nie die der Stufen davor, egal wie hoch der Einsatz ist (der Faktor wäre (k + 1) / 0, also unendlich). Erst ein Puffer von g > 0 je Stufe bezahlt das Hochstufen. Deshalb wird „vorsichtig (±0)“ anders gebaut: Nur die allererste Stufe bekommt eine Runde mehr, denn dort gibt es noch keine älteren Verluste; die weiteren Stufen bleiben wie bei g = 1.

**Wo einstellen:** In der Strategie Infinity heißt der Parameter „Garantie je Zyklus“ (1 bis k, Standard 1 = Trinity-Muster).

## 2. Die Bilanzregel
Ein Treffer mit Einsatz s bringt k × s Gewinn. Damit der Zyklus mit mindestens g endet, muss in jeder Runde n gelten:

> **k × Einsatz(n) ≥ Verluste vor Runde n + g**

Mehr steckt nicht dahinter. Trinity erfüllt die Regel mit g = 1 genau an der Grenze: In der jeweils letzten Runde einer Stufe bleibt genau g übrig, in den Runden davor mehr. Kontrolle (Ausgabe von `node tools/trinity-allgemein.mjs plan --zahlen 12 --runden 8`):

| Runde | Stufe | Einsatz | Verluste davor | Treffer bringt | Zyklusergebnis |
|---:|---:|---:|---:|---:|---:|
| 1 | 0 | 1 | 0 | 2 | +2 |
| 2 | 0 | 1 | 1 | 2 | +1 |
| 3 | 1 | 3 | 2 | 6 | +4 |
| 4 | 1 | 3 | 5 | 6 | +1 |
| 5 | 2 | 9 | 8 | 18 | +10 |
| 6 | 2 | 9 | 17 | 18 | +1 |
| 7 | 3 | 27 | 26 | 54 | +28 |
| 8 | 3 | 27 | 53 | 54 | +1 |

Am Ende jeder Stufe bleibt genau +1. Ein Treffer früher in einer Stufe bringt mehr: +4, +10, +28. Diese Überschüsse sind die Quelle der hohen Peaks.

## 3. Die Formel
### 3.1 Stufen, Faktor, Garantie
Trinity hält den Einsatz r Runden lang und multipliziert dann mit f. Aus der Bilanzregel folgt (Herleitung in 3.6):

| Gesucht | Formel | Trinity (k = 2) |
|---|---|---|
| Faktor (kleinster, der die Regel erfüllt) | f = (k + 1) / (k + 1 − r) | 3 / 1 = 3 |
| Garantie | g = k + 1 − r | 1 |
| umgekehrt: aus der Garantie | r = k + 1 − g, f = (k + 1) / g | r = 2, f = 3 |

Die Garantie ist die natürliche Stellschraube, weil sie auf jedem Feld dasselbe bedeutet: Mindestgewinn je Zyklus in B. Erlaubt ist 1 ≤ r ≤ k, also 1 ≤ g ≤ k (bei Feldern mit k < 1 nur r = 1, dann g = k). r muss ganzzahlig sein; bei krummem k (z. B. 3,5:1) hat g denselben Nachkommaanteil.

Ein größerer Faktor als f erfüllt die Regel auch, steigt aber schneller und braucht mehr Kapital. f aus der Formel ist das Minimum.

### 3.2 Vorsichtig (±0)
Jedes zusätzliche Spiel auf der ersten Stufe senkt die Garantie um 1 B: **g = k + 1 − r − e**. Für ±0 braucht man e = k + 1 − r = g zusätzliche Spiele. Die erste Stufe wird dann insgesamt **(k + 1)-mal** gespielt, unabhängig von r. Danach geht es mit denselben Stufen weiter. Trinity: k + 1 = 3, also B, B, B, 3B, 3B, 9B … ✓

### 3.3 Handregel
Ohne Formel lässt sich jede neue Stufe direkt ausrechnen:

> **Einsatz der neuen Stufe = (Verluste bisher + g) / (k + 1 − r)**, aggressiv also = Verluste bisher / g + 1

| Feld | g | nach Stufe 0 verloren | neue Stufe | nach Stufe 1 verloren | neue Stufe |
|---|---:|---:|---:|---:|---:|
| 2:1 (Trinity) | 1 | 2 | 2 + 1 = 3 | 2 + 6 = 8 | 9 |
| 5:1 | 1 | 5 | 6 | 5 + 30 = 35 | 36 |
| 5:1 | 3 | 3 | 3/3 + 1 = 2 | 3 + 6 = 9 | 4 |
| 2:1 vorsichtig | 0 | 3 | 3 / 1 = 3 | 3 + 6 = 9 | 9 |

Die Stufen wachsen dabei immer mit demselben Faktor f; die Handregel ist nur ein anderer Weg dorthin.

### 3.4 Ergebnis eines Zyklus
Treffer im Spiel s (1 bis r) der Stufe j ≥ 1:

> **Zyklusergebnis = g + f^j × (r − s)** (in B; f^j = f hoch j)

Auf Stufe 0 ist es k + 1 − s. Der Zusatz f^j × (r − s) ist der Überschuss eines frühen Treffers. Er wächst mit f und r, also mit k: Bei 5:1 bringt ein Treffer im ersten Spiel der Stufe 2 +145 B, bei Plein schon in Stufe 1 bis zu +1.225 B.

### 3.5 Kapital
Um die Stufen 0 bis J vollständig zu spielen, braucht ein Zyklus

> **Kapital(J) = (k + 1 − r) × (f^(J+1) − 1) + e** (in B; aggressiv ist k + 1 − r = g)

Trinity: 3^(J+1) − 1, also 2, 8, 26, 80 B. 5:1 rein: 6^(J+1) − 1, also 5, 35, 215 B. Wie viele Fehlschläge in Folge ein Kapital abdeckt und wie oft ein Zyklus daran scheitert, rechnet `plan … --kapital 100` aus.

### 3.6 Herleitung
1. In der letzten Runde der Stufe j (Einsatz f^j) sind bisher verloren: e (zusätzliche Startspiele) + r × (1 + f + … + f^(j−1)) + (r − 1) × f^j.
2. Mit der geometrischen Summe ist 1 + f + … + f^(j−1) = (f^j − 1) / (f − 1).
3. Treffer bringt k × f^j. Ergebnis = f^j × (k + 1 − r − r / (f − 1)) + r / (f − 1) − e.
4. Das Ergebnis muss für jede Stufe j mindestens g sein, auch für sehr große j. Dann darf die Klammer nicht negativ sein: f ≥ (k + 1) / (k + 1 − r). Mit Gleichheit (kleinster Faktor) fällt f^j heraus, und für jede Stufe bleibt r / (f − 1) − e = k + 1 − r − e = g.

Die Formeln sind im Repo geprüft: `tests/trinity-formel.test.js` rechnet für alle Felder und Varianten jede Gewinnrunde nach und vergleicht k = 2, g = 1 mit den echten Einsätzen von `strategies/trinity.js`.

### 3.7 Sonderfälle und Verwandte
| Feld | g | Ergebnis | Entspricht |
|---|---:|---|---|
| einfache Chance (1:1) | 1 | r = 1, f = 2: 1, 2, 4, 8 … | Martingale |
| Dutzend (2:1) | 1 | r = 2, f = 3 | Trinity |
| zwei Dutzende (0,5:1) | 0,5 | r = 1, f = 3: 1, 3, 9 … | Strategie „Zwei Dutzende“ |
| jedes Feld | k | r = 1, f = (k + 1) / k | flachste Form: Einsatz steigt jede Runde ein wenig, jeder Treffer bringt genau k. Für 2:1 ×1,5 je Runde, verwandt mit der Dutzend-Progression (dort auf ganze Einheiten gerundet) |

## 4. Beispiel 5:1 (Sixline, 6 Zahlen)
**Reine Variante, g = 1** (`node tools/trinity-allgemein.mjs plan --zahlen 6 --runden 16 --kapital 100`): jede Stufe fünfmal, dann ×6.

| Runde | Stufe | Einsatz | Verluste davor | Treffer bringt | Zyklusergebnis | Summe Einsätze |
|---:|---:|---:|---:|---:|---:|---:|
| 1–5 | 0 | 1 | 0 … 4 | 5 | +5 … +1 | 1 … 5 |
| 6 | 1 | 6 | 5 | 30 | +25 | 11 |
| 7 | 1 | 6 | 11 | 30 | +19 | 17 |
| 8 | 1 | 6 | 17 | 30 | +13 | 23 |
| 9 | 1 | 6 | 23 | 30 | +7 | 29 |
| 10 | 1 | 6 | 29 | 30 | +1 | 35 |
| 11 | 2 | 36 | 35 | 180 | +145 | 71 |
| 12 | 2 | 36 | 71 | 180 | +109 | 107 |
| 13 | 2 | 36 | 107 | 180 | +73 | 143 |
| 14 | 2 | 36 | 143 | 180 | +37 | 179 |
| 15 | 2 | 36 | 179 | 180 | +1 | 215 |
| 16 | 3 | 216 | 215 | 1.080 | +865 | 431 |

Vorsichtig: B sechsmal, dann 6B fünfmal, 36B fünfmal …

**Alle Varianten für 5:1** (Trefferchance 16,2 %, im Mittel 6,2 Runden bis zum Treffer):

| r | g | f | Einsätze Runde 1–12 | Summe nach 10 Fehlschlägen | nach 15 | Wachstum je Runde | 100 B decken | Zyklus scheitert |
|---:|---:|---:|---|---:|---:|---:|---:|---:|
| 5 | 1 | 6 | 1, 1, 1, 1, 1, 6, 6, 6, 6, 6, 36, 36 | 35 | 215 | 1,431 | 11 | 14,3 % |
| 4 | 2 | 3 | 1, 1, 1, 1, 3, 3, 3, 3, 9, 9, 9, 9 | 34 | 133 | 1,316 | 13 | 10,0 % |
| 3 | 3 | 2 | 1, 1, 1, 2, 2, 2, 4, 4, 4, 8, 8, 8 | 29 | 93 | 1,26 | 15 | 7,0 % |
| 2 | 4 | 1,5 | 1, 1, 1,5, 1,5, 2,25, 2,25, 3,38, 3,38, 5,06 … | 26,38 | 81,43 | 1,225 | 16 | 5,9 % |
| 1 | 5 | 1,2 | 1, 1,2, 1,44, 1,73, 2,07, 2,49 … | 25,96 | 72,04 | 1,2 | 16 | 5,9 % |

„Zyklus scheitert“ = Wahrscheinlichkeit, dass ein Zyklus mehr Fehlschläge in Folge braucht, als 100 B (z. B. 1.000 € bei B = 10 €) abdecken. Kleines r (großes g) heißt flacher: weniger Kapital bei langen Serien und ein höherer Mindestgewinn, dafür schon ab der zweiten Runde höhere Einsätze (nach 5 Fehlschlägen 7,44 statt 5) und kaum Überschüsse bei frühen Treffern. Großes r ist billig bei kurzen Serien und teuer bei langen.

## 5. Alle Felder
### 5.1 Jede Zahl von Zahlen ist ein Feld
Trinity setzt nicht nur Dutzende, sondern verteilt den Rundeneinsatz auf beliebige Innenwetten, die zusammen 12 Zahlen abdecken. Jede Wette bekommt den Anteil ihrer Zahlen (Einsatz × c / 12 für eine Wette mit c Zahlen). Das funktioniert für jedes m: Eine Wette mit c Zahlen zahlt 36 / c auf ihren Einsatz zurück, also kommt bei jedem Treffer Einsatz × c / m × 36 / c = 36 / m × Rundeneinsatz zurück, egal welche Teilwette trifft. **Jede Abdeckung von m Zahlen ist ein Feld mit k = 36 / m − 1**, auch Kombinationen wie drei Streets (9 Zahlen, 3:1) oder zwei Corner (8 Zahlen, 3,5:1).

### 5.2 Übersicht (reine Variante, Kapital 100 B)
Ausgabe von `node tools/trinity-allgemein.mjs felder --kapital 100`:

| Feld | Zahlen | k | Treffer | Ø Runden bis Treffer | r | f | g | Wachstum je Runde | 10 Fehlschläge in Folge | gedeckte Fehlschläge | Zyklus scheitert |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| zwei Dutzende | 24 | 0,5 | 64,9 % | 1,5 | 1 | 3 | 0,5 | 3 | 0,0 % | 4 | 1,5 % |
| einfache Chance | 18 | 1 | 48,6 % | 2,1 | 1 | 2 | 1 | 2 | 0,1 % | 6 | 1,8 % |
| Dutzend / Kolonne | 12 | 2 | 32,4 % | 3,1 | 2 | 3 | 1 | 1,732 | 2,0 % | 8 | 4,3 % |
| drei Streets | 9 | 3 | 24,3 % | 4,1 | 3 | 4 | 1 | 1,587 | 6,2 % | 9 | 8,1 % |
| zwei Corner | 8 | 3,5 | 21,6 % | 4,6 | 3 | 3 | 1,5 | 1,442 | 8,7 % | 11 | 6,9 % |
| Sixline | 6 | 5 | 16,2 % | 6,2 | 5 | 6 | 1 | 1,431 | 17,0 % | 11 | 14,3 % |
| Corner | 4 | 8 | 10,8 % | 9,3 | 8 | 9 | 1 | 1,316 | 31,9 % | 16 | 16,0 % |
| Street | 3 | 11 | 8,1 % | 12,3 | 11 | 12 | 1 | 1,253 | 42,9 % | 18 | 21,8 % |
| Split | 2 | 17 | 5,4 % | 18,5 | 17 | 18 | 1 | 1,185 | 57,4 % | 21 | 31,1 % |
| Plein | 1 | 35 | 2,7 % | 37 | 35 | 36 | 1 | 1,108 | 76,0 % | 36 | 37,3 % |

Amerikanisch (38 Felder, Option `--amerikanisch`) sinkt die Trefferchance auf m / 38; die Formeln für r, f und g bleiben gleich. Die Basket-Wette 0-00-1-2-3 zahlt nur 6:1 statt 6,2:1; für sie gilt die Formel mit k = 6, der Hausvorteil ist aber höher.

## 6. Was sich ändert, wenn k steigt
- **Der Erwartungswert bleibt gleich.** Europäisch kostet jede Wette im Mittel 2,7 % des Einsatzes, egal welches Feld. Ein anderes Feld verschiebt nur, wie sich Gewinne und Verluste verteilen.
- **Treffer werden seltener, Durststrecken länger.** 10 Fehlschläge in Folge: 2,0 % bei 2:1, 17,0 % bei 5:1, 76,0 % bei Plein.
- **Ein Zyklus scheitert öfter.** Mit 100 B: 4,3 % bei 2:1, 14,3 % bei 5:1, 37,3 % bei Plein. Das Kapital deckt bei großem k zwar mehr Runden ab, aber nicht so viel mehr, wie die Treffer seltener werden.
- **Frühe Treffer bringen viel mehr** (Abschnitt 3.4). Daraus entstehen die sehr hohen Peaks.
- **Das Tischmaximum greift früher.** Bei Verteilung auf einzelne Zahlen muss B × f^J / m unter dem Tischmaximum bleiben. Bei B = 10 € und Maximum 1.000 €: Trinity (2:1) schafft Stufe 6, 5:1 Stufe 3, Plein nur Stufe 1 (360 €); Stufe 2 bräuchte 12.960 € auf einer Zahl.

## 7. Messung zu deiner Vermutung
Vereinfachtes Modell mit der App-Engine: nur aggressiv, ohne Vorsicht und Stufenschritt, eine feste Wette je Feld, Start 1.000, B = 10, Tisch 1–100.000 (damit das Tischmaximum die Peaks nicht abschneidet), europäisch, 5.000 Läufe, Seed 7. Nachrechnen: `node tools/trinity-allgemein.mjs vergleich` bzw. `… vergleich --szenario verdoppeln`. Bei 5.000 Läufen schwanken Anteile um etwa ±1 Prozentpunkt.

**A: Lauf endet bei Pleite oder nach 2.000 Runden**

| Feld | k | r | f | Pleite in ≤ 100 Runden | Median Runden bis Pleite | Ø Peak | Peak ≥ 2.000 | Peak ≥ 5.000 | Peak ≥ 10.000 | höchster Peak |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| einfache Chance | 1 | 1 | 2 | 32,7 % | 178 | 2.659 | 42,3 % | 12,2 % | 2,7 % | 11.530 |
| Dutzend / Kolonne | 2 | 2 | 3 | 57,0 % | 76 | 4.025 | 43,4 % | 15,6 % | 7,4 % | 104.490 |
| Sixline | 5 | 5 | 6 | 77,5 % | 41 | 5.140 | 38,5 % | 15,1 % | 6,8 % | 956.160 |
| Corner | 8 | 8 | 9 | 81,9 % | 43 | 5.290 | 36,1 % | 12,8 % | 7,4 % | 1.762.640 |
| Street | 11 | 11 | 12 | 80,1 % | 44 | 5.335 | 42,2 % | 11,9 % | 6,0 % | 1.339.160 |
| Split | 17 | 17 | 18 | 83,1 % | 37 | 5.587 | 26,9 % | 14,3 % | 5,4 % | 2.144.600 |
| Plein | 35 | 35 | 36 | 81,4 % | 51 | 5.566 | 15,4 % | 7,9 % | 7,4 % | 2.509.260 |
| Dutzend / Kolonne | 2 | 1 | 1,5 | 38,5 % | 137 | 3.038 | 44,6 % | 14,3 % | 6,0 % | 15.140 |
| Sixline | 5 | 3 | 2 | 55,7 % | 80 | 3.989 | 44,4 % | 16,7 % | 7,8 % | 102.110 |
| Sixline | 5 | 1 | 1,2 | 45,4 % | 110 | 3.313 | 45,7 % | 15,6 % | 7,0 % | 20.351 |

**B: Lauf endet bei Pleite oder bei 2.000 (Kapital verdoppelt)**

| Feld | k | r | f | Verdoppelt | Pleite in ≤ 100 Runden | Median Runden bis Pleite |
|---|---:|---:|---:|---:|---:|---:|
| einfache Chance | 1 | 1 | 2 | 42,3 % | 32,7 % | 82 |
| Dutzend / Kolonne | 2 | 2 | 3 | 43,4 % | 53,0 % | 38 |
| Sixline | 5 | 5 | 6 | 38,5 % | 61,2 % | 24 |
| Corner | 8 | 8 | 9 | 36,1 % | 63,7 % | 29 |
| Street | 11 | 11 | 12 | 42,2 % | 57,7 % | 25 |
| Split | 17 | 17 | 18 | 26,9 % | 72,6 % | 28 |
| Plein | 35 | 35 | 36 | 15,4 % | 79,4 % | 44 |
| Dutzend / Kolonne | 2 | 1 | 1,5 | 44,6 % | 38,5 % | 66 |
| Sixline | 5 | 3 | 2 | 44,4 % | 53,0 % | 41 |
| Sixline | 5 | 1 | 1,2 | 45,7 % | 45,3 % | 52 |

**Ergebnis zur Vermutung**
- **„Pleiten treten früher ein“: ja.** Pleite innerhalb von 100 Runden steigt von 57,0 % (2:1) auf 77,5 % (5:1), der Median der Runden bis zur Pleite fällt von 76 auf 41. Ab etwa 5:1 ändert sich das kaum noch (rund 80 %, 37 bis 51 Runden).
- **„Peaks gehen höher“: nur die seltenen Ausreißer.** Der höchste Peak steigt von rund 100.000 (2:1) auf fast 1 Mio. (5:1) und 2,5 Mio. (Plein), der Ø Peak von 4.025 auf 5.140 bis 5.587. Der Anteil der Läufe, die einen bestimmten Peak erreichen, steigt aber nicht: Peak ≥ 2.000 hat 2:1 bei 43,4 %, 5:1 bei 38,5 %, Split bei 26,9 % und Plein bei 15,4 %. Peak ≥ 10.000 bleibt bei allen Feldern ab 2:1 zwischen 5 und 7,5 %. Das System wird mit steigendem k lotterieartiger: öfter früh pleite, selten ein riesiger Lauf.
- **Die Steilheit ist eine eigene Stellschraube.** Auf demselben Feld macht ein flacherer Plan (größeres g, kleineres r) das System ruhiger: Sixline mit Faktor 2 (g = 3) ist mit 55,7 % ungefähr so oft früh pleite wie das heutige Trinity (57,0 %), verdoppelt etwa gleich oft (44,4 % gegen 43,4 %) und erreicht ähnliche Spitzen (102.110 gegen 104.490). Dutzend mit g = 2 (×1,5 je Runde) ist deutlich seltener früh pleite als Trinity (38,5 % statt 57,0 %).
- Die Werte sind nicht ganz glatt (Street verdoppelt öfter als Corner), weil es stufig davon abhängt, welche Stufe mit großem Überschuss gerade noch ins Kapital passt. Mit einem anderen Verhältnis von Kapital zu B verschiebt sich das.
- Mehr als 50 % Verdoppeln ist mit keinem Feld möglich, weil der erwartete Endstand immer unter dem Startkapital liegt.

## 8. Was zu tun ist: Checkliste
### 8.1 Variante festlegen
1. **Feld wählen:** m Zahlen, k = 36 / m − 1 (Tabelle 5.2).
2. **Garantie wählen:** g = 1 für das reine Trinity, größer für einen flacheren Plan. Daraus r = k + 1 − g und f = (k + 1) / g (Abschnitt 3.1). r muss ganzzahlig und mindestens 1 sein.
3. **Vorsichtig festlegen:** erste Stufe (k + 1)-mal für ±0.
4. **Plan ausgeben und prüfen:** `node tools/trinity-allgemein.mjs plan --zahlen <m> --g <g> --kapital <Kapital in B>`. Die Spalte „Zyklusergebnis“ darf nie unter g fallen.
5. **Kapital und Tischlimit prüfen:** Wie viele Fehlschläge deckt das Kapital (Ausgabe „deckt … Fehlschläge“)? Bleibt B × f^J / m für die höchste nötige Stufe unter dem Tischmaximum, und B × c / m (Anteil der kleinsten Teilwette) über dem Tischminimum?
6. **Krumme Faktoren** (1,5, 1,2, 4,5 …): Einsätze in Cent aufrunden und dabei die Bilanzregel einhalten. Am sichersten: Einsatz = Maximum aus geplantem Betrag und (Verluste bisher + g) / k, aufgerundet.

### 8.2 Als Strategie in der App umsetzen
**Umgesetzt als Strategie „Infinity“** (`strategies/infinity.js`, Regeln in [STRATEGIEN.md](STRATEGIEN.md#infinity)) mit den Parametern `field` (1:1 bis 35:1) und `guarantee` (g). Die Punkte unten beschreiben, was sich gegenüber `strategies/trinity.js` geändert hat:
- **Parameter:** `field` (Auszahlung 1:1, 2:1, 3:1, 5:1, 8:1, 11:1, 17:1, 35:1, daraus m) und `guarantee` (g, auf 1 bis k begrenzt); r und f werden daraus berechnet. Felder mit krummem k (8 oder 24 Zahlen) sind nicht dabei, damit g ganzzahlig bleibt.
- **`multiplier(mode, step)`:** statt `3 ** Math.floor((step − 1) / 2)` allgemein `f ** Math.floor((step − 1) / r)`; vorsichtig `step <= k + 1 ? 1 : f ** (1 + Math.floor((step − k − 2) / r))`.
- **Platzierung:** In `usableSizes` und `spreadBets` die feste 12 durch m ersetzen (Anteil je Teilwette Einsatz × c / m, Abdeckung genau m Zahlen). Eine „ganze“ Wette gibt es für m = 18 (einfache Chance), 12 (Dutzend, Kolonne), 6 (Sixline), 4 (Corner), 3 (Street), 2 (Split) und 1 (Plein); für die anderen m nur Kombinationen. Bei einfachen Chancen gelten La Partage und En Prison, bei Innenwetten nicht.
- **Unverändert:** Zyklus endet beim Treffer, Rest setzen bei knappem Guthaben, Modus je Zyklus (`decideMode`), Stufenschritt-Logik, Zufall nur aus dem Seed.
- **Tests:** für einige (m, g) die Einsatzfolge, „jeder Treffer bringt mindestens g“, die Auszahlung k:1 jeder Platzierung und das Verhalten am Tischmaximum. Mit m = 12, g = 1 müssen dieselben Einsätze herauskommen wie bei Trinity.
- **Krumme Faktoren:** Einsatz = Maximum aus geplantem Betrag und (Verluste im Zyklus + g × B) / k, auf Cent aufgerundet. Bei 3:1 (keine ganze Wette) zusätzlich auf ein Vielfaches von 3 Cent.

### 8.3 In der App untersuchen
- **Simulation:** gleiche Einstellungen, nur Feld und Garantie ändern. Auswerten mit „Peaks & Drawdowns“ (Schwellen in €), Einzellauf „Höchster Peak“ und „Nicht pleite“, Fortsetzen für lange Läufe.
- **Optimierung:** Strategie Infinity, `field` und `guarantee` auf „variieren“ stellen, Ziel z. B. „Anteil Läufe mit großem Peak“, Bedingung „Pleite-Quote höchstens 50 %“. Der Reiter „Einfluss“ zeigt dann direkt, wie stark Feld und Steilheit jeweils wirken.
- **Realistisch prüfen:** einmal mit hohem Tischmaximum (wie in Abschnitt 7) und einmal mit dem echten Limit, weil hohe Felder sonst Stufen spielen, die am Tisch nicht erlaubt wären.

## 9. Werkzeug
`tools/trinity-allgemein.mjs` (Node, ohne Installation):

| Befehl | Ausgabe |
|---|---|
| `node tools/trinity-allgemein.mjs plan --zahlen 6` | reiner Plan für 6 Zahlen (5:1): r, f, g und je Runde Einsatz, Verluste, Zyklusergebnis |
| `… plan --zahlen 6 --g 3` | dasselbe mit Garantie 3 (r = 3, f = 2); alternativ `--r 3` oder `--k 5` statt `--zahlen` |
| `… plan --zahlen 12 --vorsichtig --runden 12 --kapital 100` | vorsichtige Variante, 12 Runden, Abdeckung durch 100 B |
| `… felder --kapital 100` | Tabelle 5.2 |
| `… vergleich` / `… vergleich --szenario verdoppeln --laeufe 5000` | Tabellen aus Abschnitt 7 |

Alle Beträge in B; `--amerikanisch` rechnet mit 38 Feldern.
