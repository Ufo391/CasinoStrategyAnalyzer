---
name: strategie-implementieren
description: Setzt eine Roulette-Einsatzstrategie für den Casino-Simulator in diesem Repo als JavaScript-Strategie um – aus einer Beschreibung in eigenen Worten oder dem Namen eines bekannten Systems (Paroli, Labouchère, Oscar's Grind, James Bond, 1-3-2-6, Grand Martingale, Dutzend-Systeme …). Prüft sie mit festen Ergebnissen, schreibt einen Test und macht sie in der App verfügbar. Unbedingt verwenden, wenn der Nutzer eine Strategie, ein Setz-System, eine Progression oder „so spiele ich“ als Code für den Simulator haben möchte, eine vorhandene Strategie ändern oder erweitern will oder eine .js/.json-Strategiedatei zum Hochladen braucht – auch wenn das Wort „Strategie“ nicht fällt (z. B. „bau mir was, das nach zwei Verlusten auf Schwarz verdoppelt“).
---

# Strategie implementieren

Ziel: aus der Idee des Nutzers eine Strategie-Datei, die in der App fehlerfrei läuft, reproduzierbar ist und **genau das tut, was gemeint war**. Der häufigste Fehler ist nicht kaputter Code, sondern eine Regel, die anders umgesetzt wird als gedacht (z. B. wann zurückgesetzt wird). Deshalb gehören Klären und Prüfen mit festen Ergebnissen fest dazu.

## Was du brauchst
- **Schnittstelle:** `docs/STRATEGIEN.md` – vor dem Schreiben lesen (Kontext `ctx`, Ergebnis `result`, Regeln).
- **Wett-Codes und Felder:** `docs/SPIELE.md` (z. B. `rot`, `plein` mit `fields: [17]`, `dutzend` mit `fields: [2]`).
- **Vorlagen:** `strategies/martingale.js` (einfache Progression), `strategies/custom-example.js` (alle Felder, mehrere Wetten, Verlauf).
- **Bekannte Systeme:** `references/bekannte-strategien.md` – lesen, wenn der Nutzer ein System beim Namen nennt. Dort stehen die üblichen Regeln und die Punkte, die man klären muss.
- **Prüfskript:** `scripts/check-strategy.mjs` (siehe Schritt 3).

## Ablauf

### 1. Idee verstehen
Kläre, was nicht eindeutig ist – gezielt und gebündelt, höchstens ein paar Fragen auf einmal. Typische Lücken:
- Worauf wird gesetzt (Wettart, Felder, mehrere Wetten gleichzeitig)?
- Einsatzhöhe und Progression: Was ist eine Einheit (meist der Basiseinsatz)? Was passiert nach Gewinn, nach Verlust?
- Wann wird zurückgesetzt? Was passiert über dem Tischmaximum oder wenn das Guthaben nicht reicht (neu beginnen, deckeln, Rest setzen, aussetzen)?
- Null: zählt sie als Verlust? Bei La Partage (`status: 'half'`) und En Prison (`'imprisoned'`, im Folgespin `'released'`) muss die Progression wissen, wie sie damit umgeht.
- Aussetzen: Gibt es Bedingungen, unter denen nicht gesetzt wird (z. B. erst nach drei gleichen Farben)?

Hat eine Lücke einen üblichen Standard, nimm ihn und nenne die Annahme am Ende, statt nachzufragen. Ende-Bedingungen wie Zielkapital oder Stop-Loss gehören **nicht** in die Strategie, sie werden im Simulationsformular eingestellt. Nur wenn die Strategie selbst aufhören soll (z. B. „nach +10 Einheiten nicht mehr setzen“), gibt `nextBets` dauerhaft `[]` zurück.

### 2. Datei schreiben
Lege `strategies/<name-in-kebab-case>.js` an:

```js
// <Name>: <eine Zeile, was die Strategie macht>.
export default {
  name: '<Anzeigename>',
  description: '<ein Satz für die Auswahl>',
  params: { baseBet: 10, betType: 'rot' /* weitere Stellschrauben */ },
  init(ctx) { /* Zustand in ctx.state anlegen */ },
  nextBets(ctx) { /* Array von Wetten, [] = aussetzen */ },
  onResult(ctx, result) { /* Progression fortschreiben */ },
};
```

Worauf es ankommt und warum:
- **Kommentare deutsch, Bezeichner englisch.** Nutzer lesen den Code im Editor der App; die Code-Konvention des Repos ist Englisch.
- **Stellschrauben in `params`.** Sie erscheinen als Felder im Simulationsformular, so lassen sich Varianten testen, ohne Code zu ändern. `baseBet` kommt aus dem Feld „Basiseinsatz“. Mit `paramLabels` (deutsche Beschriftung) und `paramOptions` (Auswahlliste) wird das Formular verständlich – nutze beides für Parameter mit sprechenden Namen oder festen Werten.
- **Zufall bei der Platzierung** (z. B. zufällige Felder): eigenen Generator aus `ctx.seed` bauen (Beispiel: `strategies/trinity.js`), nie `Math.random`.
- **Zustand nur in `ctx.state`, in `init` anlegen.** Jeder Lauf beginnt frisch; Zustand außerhalb würde Läufe vermischen.
- **Kein `Math.random`, keine Uhrzeit.** Zufall kommt nur aus dem Seed, sonst sind Läufe nicht reproduzierbar (die Engine wirft bei `Math.random` einen Fehler).
- **Nie mehr als `ctx.available` setzen und die Tischlimits je Wettart beachten:** `ctx.limitFor(type)` liefert `{ min, max }` der Wettart (Limit ihres Feldtyps, z. B. 1:1 oder 35:1; das Maximum schon durch den höchsten Gesamteinsatz begrenzt). `ctx.limits.total` hat `{ min, max }` für die Summe aller Wetten eines Spins (`null` = keine Grenze). Nicht `ctx.limits.min/max` verwenden: das ist nur der Standard für Wettarten ohne eigene Grenze. Übliches Muster für eine einzelne Wette: Einheit = `Math.max(ctx.params.baseBet, ctx.limitFor(type).min, ctx.limits.total.min ?? 0)`, über `ctx.limitFor(type).max` Progression neu beginnen (siehe `strategies/martingale.js`); für feste Muster mit mehreren Wetten `fitPattern` in `strategies/james-bond.js`. Abgelehnte Wetten verpuffen. Kann die Strategie ihr Minimum nicht mehr bezahlen, soll sie trotzdem ihre Wette zurückgeben (z. B. `Math.min(einsatz, ctx.available)`): Die Engine erkennt daran „pleite“. Gibt sie stattdessen `[]` zurück, setzt der Lauf bis zur Sicherheitsgrenze aus.
- **Ergebnis über `result.bets` auswerten**, nicht über die Farbe nachrechnen: `won`, `payout` und `status` berücksichtigen Null-Regeln korrekt. Einträge mit `bet.type === 'en_prison'` sind keine neuen Einsätze.
- Zahlen sind ganze Zahlen 0–36, die Doppel-Null ist der Text `'00'`. Farben: `'rot'`, `'schwarz'`, `'grün'`.

### 3. Mit festen Ergebnissen prüfen
```sh
node .claude/skills/strategie-implementieren/scripts/check-strategy.mjs strategies/<datei>.js --forced "2,2,2,1"
```
Mit `--spins 0` entfällt das Protokoll (nur Kurzsimulation). Das Skript lädt die Strategie wie die App, spielt die vorgegebenen Ergebnisse und zeigt je Spin Zahl, Wetten, Gewinn, Kontostand und abgelehnte Wetten. Danach folgt eine kurze Simulation (1.000 Läufe × 200 Spins) mit Kennzahlen, Ende-Gründen und Warnungen. Weitere Optionen: `--help`.

Wähle die Folgen so, dass jeder Zweig der Regeln vorkommt: Verlustserie, Gewinn, Reset, Tischmaximum (`--max 50`), knappes Guthaben (`--bankroll 60`), Null (`--forced "0,…"`, mit `--rule la_partage` oder `--rule en_prison`), Limits je Feldtyp (`--table online`, `--table spielbank`, `--table vegas`: es darf nichts abgelehnt werden). Rechne die erwarteten Einsätze vorher von Hand aus und vergleiche. Weicht etwas ab, korrigiere die Strategie – oder kläre mit dem Nutzer, falls die Regel selbst unklar war.

Warnsignale in der Ausgabe: viele abgelehnte Wetten, Läufe mit Ende „Sicherheitsgrenze“, Fehler mit Zeilennummer.

Nützliche Zahlen: Rot 1, 3, 5, 7, 9, 12 … · Schwarz 2, 4, 6, 8, 10, 11 … · 1. Dutzend 1–12, 2. Dutzend 13–24 · Kolonne 1: 1, 4, 7 …

### 4. Test ergänzen
Füge in `tests/strategies.test.js` einen Test nach dem Muster der vorhandenen Strategie-Tests hinzu (Hilfsfunktion `amounts(compiled, forced, config)` liefert die Einsätze je Spin). Nimm die Folgen aus Schritt 3 mit den von Hand berechneten Erwartungen. Dann:
```sh
node tests/run.mjs
```
Alle Tests müssen grün sein. Der Test sichert die Regeln gegen spätere Änderungen.

### 5. In der App verfügbar machen
- Trage `{ id: '<name>', file: '<datei>.js' }` in `strategies/index.js` ein. Nach dem nächsten Deployment erscheint die Strategie unter „Mitgeliefert“.
- Ergänze die Tabelle „Mitgelieferte Beispiele“ in `docs/STRATEGIEN.md` (Konvention: Doku im selben Commit).
- Will der Nutzer nur eine Datei zum Hochladen (ohne Repo-Änderung): Schritt 4 und 5 auslassen, die `.js`-Datei nennen oder mit `--json <ziel>.json` eine JSON-Datei erzeugen. Hochladen in der App: Strategien → Hochladen.
- Commit und Push nach den Regeln des Repos, wenn der Nutzer es möchte.

### 6. Bericht an den Nutzer (deutsch, kurz)
- Regeln der Strategie als Stichpunkte, so wie sie umgesetzt sind.
- Getroffene Annahmen.
- Parameter und was sie bewirken.
- Prüfung: die Testfolge mit den Einsätzen je Spin (kleine Tabelle) und die Kennzahlen der Kurzsimulation.
- Nutzung: in der Simulation auswählen bzw. hochladen.
- Ein Satz Einordnung: Keine Progression überwindet den Hausvorteil; die Simulation zeigt das Risikoprofil (Pleite-Quote, Drawdown).

## Eine vorhandene Strategie ändern
Gleicher Ablauf: zuerst den bestehenden Test laufen lassen, dann ändern, neue Folge im Prüfskript, Test anpassen oder ergänzen. Mitgelieferte Strategien nur ändern, wenn der Nutzer das will – sonst als neue Datei anlegen.
