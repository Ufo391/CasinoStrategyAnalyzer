// Trinity verallgemeinert auf jedes Feld (k:1). Rechnet Einsatzpläne und Risiko aus und startet eine
// vereinfachte Vergleichssimulation. Formeln und Herleitung: docs/TRINITY_ALLGEMEIN.md.
//
//   node tools/trinity-allgemein.mjs plan --zahlen 6            reiner Plan für Sixline (5:1), Garantie g = 1
//   node tools/trinity-allgemein.mjs plan --zahlen 6 --g 3      5:1 mit Garantie 3 B: jede Stufe dreimal, Faktor 2
//   node tools/trinity-allgemein.mjs plan --k 5 --r 3           dasselbe über r (Spiele je Stufe)
//   node tools/trinity-allgemein.mjs plan --zahlen 12 --vorsichtig --runden 12 --kapital 100
//   node tools/trinity-allgemein.mjs felder [--kapital 100]     Übersicht über alle Felder
//   node tools/trinity-allgemein.mjs vergleich [--szenario lang|verdoppeln] [--laeufe 5000]
//
// Einheiten: alle Beträge in B (Basiseinsatz). --kapital ist das Startkapital in B (1.000 € bei B = 10 € → 100).
// Trefferchance europäisch (37 Felder), mit --amerikanisch 38 Felder.
import { runSimulation } from '../engine/simulator.js';

// ---------- Formeln ----------

/** Auszahlung k:1 eines Feldes mit m Zahlen (auch für Kombinationen mit anteiligem Einsatz). */
export const payoutFor = (m) => 36 / m - 1;

/**
 * Kenngrößen einer Trinity-Variante.
 * k = Auszahlung, r = Spiele je Stufe, e = zusätzliche Spiele auf der ersten Stufe (vorsichtig: e = k + 1 − r).
 */
export function variant(k, r, e = 0) {
  if (!(r >= 1) || !(r < k + 1)) throw new Error(`r muss zwischen 1 und ${Math.floor(k + 1 - 1e-9)} liegen (k = ${String(k).replace('.', ',')}).`);
  const f = (k + 1) / (k + 1 - r); // kleinster Faktor, der die Bilanzregel erfüllt
  const g = k + 1 - r - e; // garantierter Mindestgewinn je Zyklus
  return { k, r, e, f, g, growth: f ** (1 / r) };
}

/** Einsatzplan: je Runde Stufe, Einsatz, Verluste davor, Zyklusergebnis bei Treffer, Summe der Einsätze. */
export function plan({ k, r, e = 0 }, rounds) {
  const { f } = variant(k, r, e);
  const rows = [];
  let losses = 0;
  for (let n = 1; n <= rounds; n++) {
    const first = r + e;
    const level = n <= first ? 0 : 1 + Math.floor((n - first - 1) / r);
    const stake = f ** level;
    rows.push({ n, level, stake, lossesBefore: losses, result: k * stake - losses, total: losses + stake });
    losses += stake;
  }
  return rows;
}

/** Kapital (in B), um die Stufen 0 bis J vollständig zu spielen. */
export function capitalForLevels({ k, r, e = 0 }, J) {
  const { f } = variant(k, r, e);
  return (k + 1 - r) * (f ** (J + 1) - 1) + e;
}

/** Wie viele Fehlschläge in Folge ein Kapital C (in B) vollständig abdeckt. */
export function coveredMisses(v, C) {
  let total = 0;
  let n = 0;
  for (const row of plan(v, 100000)) {
    if (total + row.stake > C + 1e-9) break;
    total += row.stake;
    n += 1;
  }
  return n;
}

// ---------- Ausgabe ----------

const de = (x, d = 2) => (Number.isInteger(x) ? x.toLocaleString('de-DE') : x.toLocaleString('de-DE', { maximumFractionDigits: d }));
const pct = (x) => `${(x * 100).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const FIELD_NAMES = {
  24: 'zwei Dutzende', 18: 'einfache Chance', 12: 'Dutzend / Kolonne', 9: 'drei Streets', 8: 'zwei Corner',
  6: 'Sixline', 4: 'Corner', 3: 'Street', 2: 'Split', 1: 'Plein',
};

function args() {
  const a = process.argv.slice(3);
  const opt = {};
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const key = a[i].slice(2);
    const next = a[i + 1];
    if (next === undefined || next.startsWith('--')) opt[key] = true;
    else { opt[key] = next; i++; }
  }
  return opt;
}

function cmdPlan(o) {
  const m = o.zahlen !== undefined ? Number(o.zahlen) : null;
  const k = o.k !== undefined ? Number(o.k) : payoutFor(m ?? 12);
  const numbers = m ?? 36 / (k + 1);
  // Stellschraube: Garantie g (r = k + 1 − g) oder direkt r; ohne Angabe die reine Variante.
  const r = o.g !== undefined ? k + 1 - Number(o.g) : o.r !== undefined ? Number(o.r) : Math.max(1, Math.floor(k + 1e-9));
  if (!Number.isInteger(Math.round(r * 1e9) / 1e9)) throw new Error(`r = k + 1 − g = ${String(r).replace('.', ',')} ist keine ganze Zahl. g so wählen, dass r ganzzahlig ist.`);
  const e = o.vorsichtig ? k + 1 - r : Number(o.e ?? 0);
  const v = variant(k, r, e);
  const rounds = Number(o.runden ?? Math.min(3 * r + e, 40));
  const slots = o.amerikanisch ? 38 : 37;
  const p = numbers / slots;
  console.log(`Feld: ${de(numbers)} Zahlen, Auszahlung ${de(k)}:1, Trefferchance ${pct(p)} (${slots} Felder), im Mittel ${de(1 / p, 1)} Runden bis zum Treffer`);
  console.log(`Spiele je Stufe r = k+1−g = ${r}${e ? `, erste Stufe ${r + e}-mal (vorsichtig)` : ''} · Faktor f = (k+1)/(k+1−r) = ${de(v.f, 4)} · Garantie je Zyklus ${de(v.g, 4)} B · Wachstum je Runde ${de(v.growth, 3)}`);
  console.log('');
  console.log('Runde | Stufe | Einsatz | Verluste davor | Treffer bringt | Zyklusergebnis | Summe Einsätze');
  for (const row of plan(v, rounds)) {
    console.log(`${String(row.n).padStart(5)} | ${String(row.level).padStart(5)} | ${de(row.stake).padStart(7)} | ${de(row.lossesBefore).padStart(14)} | ${de(k * row.stake).padStart(14)} | ${(row.result === 0 ? '±0' : ('+' + de(row.result)).replace('+-', '−')).padStart(14)} | ${de(row.total).padStart(14)}`);
  }
  if (o.kapital !== undefined) {
    const C = Number(o.kapital);
    const N = coveredMisses(v, C);
    console.log('');
    console.log(`Kapital ${de(C)} B deckt ${N} Fehlschläge in Folge. Wahrscheinlichkeit, dass ein Zyklus mehr braucht: (1 − p)^${N} = ${pct((1 - p) ** N)}`);
  }
}

function cmdFields(o) {
  const C = Number(o.kapital ?? 100);
  const slots = o.amerikanisch ? 38 : 37;
  console.log(`Reine Variante je Feld (r = größte ganze Zahl ≤ k, mindestens 1), Kapital ${de(C)} B, ${slots} Felder`);
  console.log('| Feld | Zahlen | k | Treffer | Ø Runden bis Treffer | r | f | g | Wachstum je Runde | 10 Fehlschläge in Folge | gedeckte Fehlschläge | Zyklus scheitert |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const m of [24, 18, 12, 9, 8, 6, 4, 3, 2, 1]) {
    const k = payoutFor(m);
    const r = Math.max(1, Math.floor(k + 1e-9));
    const v = variant(k, r);
    const p = m / slots;
    const N = coveredMisses(v, C);
    console.log(`| ${FIELD_NAMES[m]} | ${m} | ${de(k)} | ${pct(p)} | ${de(1 / p, 1)} | ${r} | ${de(v.f, 2)} | ${de(v.g, 2)} | ${de(v.growth, 3)} | ${pct((1 - p) ** 10)} | ${N} | ${pct((1 - p) ** N)} |`);
  }
}

// ---------- vereinfachte Vergleichssimulation ----------

/** Eine feste Wette je Feldgröße (für die Simulation reicht eine; die Lage der Zahlen ändert die Chancen nicht). */
const SIM_BETS = {
  18: { type: 'rot' },
  12: { type: 'dutzend', fields: [1] },
  6: { type: 'sixline', fields: [1, 2, 3, 4, 5, 6] },
  4: { type: 'corner', fields: [1, 2, 4, 5] },
  3: { type: 'street', fields: [1, 2, 3] },
  2: { type: 'split', fields: [1, 2] },
  1: { type: 'plein', fields: [17] },
};

/** Trinity auf m Zahlen, nur aggressiv (ohne Vorsicht und Stufen), Rest setzen, Treffer beendet den Zyklus. */
function simStrategy(m, r) {
  const { f } = variant(payoutFor(m), r);
  return {
    name: `Trinity ${m} Zahlen r=${r}`,
    init(ctx) { ctx.state.n = 0; },
    nextBets(ctx) {
      const level = Math.floor(ctx.state.n / r);
      let stake = Math.ceil(ctx.params.baseBet * f ** level * 100 - 1e-6) / 100;
      if (stake > ctx.available) stake = Math.floor(ctx.available * 100) / 100;
      if (stake < ctx.limits.min) return [];
      return [{ ...SIM_BETS[m], amount: stake }];
    },
    onResult(ctx, result) {
      if (result.payout > 0) ctx.state.n = 0;
      else if (result.payout < 0) ctx.state.n += 1;
    },
  };
}

function cmdCompare(o) {
  const runs = Number(o.laeufe ?? 5000);
  const doubling = o.szenario === 'verdoppeln';
  const end = doubling ? { bust: true, target: 2000, safety: 1000000 } : { bust: true, spins: 2000 };
  console.log(`Szenario ${doubling ? 'B: Pleite oder Kapital verdoppelt (2.000)' : 'A: Pleite oder 2.000 Runden'} · Start 1.000, B = 10, Tisch 1–100.000, europäisch, ${runs.toLocaleString('de-DE')} Läufe, Seed 7`);
  console.log('| Feld | k | r | f | Pleite in ≤ 100 Runden | Median Runden bis Pleite | Ø Peak | Peak ≥ 2.000 | Peak ≥ 5.000 | Peak ≥ 10.000 | höchster Peak |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  const cases = [[18, 1], [12, 2], [6, 5], [4, 8], [3, 11], [2, 17], [1, 35], [12, 1], [6, 3], [6, 1]];
  for (const [m, r] of cases) {
    const k = payoutFor(m);
    const { f } = variant(k, r);
    const res = runSimulation({
      runs, seed: 7, startBankroll: 1000, baseBet: 10, limits: { min: 1, max: 100000 }, end, record: { runs: 0 },
    }, () => simStrategy(m, r));
    const R = res.runs;
    const bustSpins = [];
    let early = 0;
    let peakSum = 0;
    let maxPeak = 0;
    const over = { 2000: 0, 5000: 0, 10000: 0 };
    for (let i = 0; i < runs; i++) {
      if (R.reasons[i] === 0) {
        bustSpins.push(R.spins[i]);
        if (R.spins[i] <= 100) early += 1;
      }
      peakSum += R.peaks[i];
      maxPeak = Math.max(maxPeak, R.peaks[i]);
      for (const t of Object.keys(over)) if (R.peaks[i] >= Number(t)) over[t] += 1;
    }
    bustSpins.sort((a, b) => a - b);
    const median = bustSpins.length ? bustSpins[Math.floor(bustSpins.length / 2)] : null;
    console.log(`| ${FIELD_NAMES[m]} | ${de(k)} | ${r} | ${de(f, 2)} | ${pct(early / runs)} | ${median === null ? '–' : de(median)} | ${de(Math.round(peakSum / runs))} | ${pct(over[2000] / runs)} | ${pct(over[5000] / runs)} | ${pct(over[10000] / runs)} | ${de(Math.round(maxPeak))} |`);
  }
}

// Nur als Programm ausführen, nicht beim Import (Tests laufen auch im Browser, dort gibt es kein process).
let isMain = false;
if (typeof process !== 'undefined' && process.argv?.[1]) {
  const { fileURLToPath } = await import('node:url');
  isMain = fileURLToPath(import.meta.url) === process.argv[1];
}
if (isMain) {
  const command = process.argv[2];
  try {
    if (command === 'plan') cmdPlan(args());
    else if (command === 'felder') cmdFields(args());
    else if (command === 'vergleich') cmdCompare(args());
    else console.log('Befehle: plan, felder, vergleich. Beispiele stehen oben in tools/trinity-allgemein.mjs und in docs/TRINITY_ALLGEMEIN.md.');
  } catch (err) {
    console.error(`Fehler: ${err.message}`);
    process.exitCode = 1;
  }
}
