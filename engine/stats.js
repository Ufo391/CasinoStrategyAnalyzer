// Evaluation of a simulation session (see docs/SIMULATION.md, section "Auswertung").
import { round2 } from './session.js';

/** End reasons in export order. The index is stored per run in result.runs.reasons. */
export const END_REASONS = Object.freeze(['bust', 'target', 'spins', 'stop_loss', 'win_goal', 'safety']);
const REASONS = END_REASONS;

export function median(sortedValues) {
  const n = sortedValues.length;
  if (n === 0) return null;
  const mid = n >> 1;
  return n % 2 === 1 ? sortedValues[mid] : (sortedValues[mid - 1] + sortedValues[mid]) / 2;
}

/** Rounds a step up to 1, 2, 2.5 or 5 times a power of ten, so bin edges are round numbers. */
export function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/**
 * Histogram with equal-width bins on round edges (e.g. 0–100, 100–200).
 * Each bin includes its lower edge; the last bin also includes the maximum.
 * @returns {{bins: Array<{from: number, to: number, count: number}>, min: number, max: number, width: number}}
 */
export function histogram(values, { bins: requested } = {}) {
  const n = values.length;
  if (n === 0) return { bins: [], min: null, max: null, width: null };
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) return { bins: [{ from: min, to: max, count: n }], min, max, width: 0 };
  const target = Math.max(1, Math.min(requested ?? Math.max(8, Math.min(40, Math.ceil(Math.sqrt(n)))), 60));
  const width = niceStep((max - min) / target);
  const start = Math.floor(min / width) * width;
  const count = Math.max(1, Math.floor((max - start) / width - 1e-9) + 1);
  const bins = Array.from({ length: count }, (_, i) => ({
    from: round2(start + i * width),
    to: round2(start + (i + 1) * width),
    count: 0,
  }));
  for (const v of values) {
    let index = Math.floor((v - start) / width + 1e-9);
    if (index >= count) index = count - 1;
    if (index < 0) index = 0;
    bins[index].count += 1;
  }
  return { bins, min, max, width };
}

/**
 * Distinct final values with their counts, if there are only a few of them
 * (e.g. every run ends with 0 or the target). Otherwise null.
 */
export function outcomes(values, maxDistinct = 12) {
  const counts = new Map();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
    if (counts.size > maxDistinct) return null;
  }
  return [...counts].map(([value, count]) => ({ value, count })).sort((a, b) => a.value - b.value);
}

/**
 * Key figures over all runs. Runs with forced results are left out unless includeForced is set.
 * @param {{finals, spins, drawdowns, reasons, forcedSpins}} runs typed arrays per run
 */
export function summarize(runs, { startBankroll, includeForced = false, bins } = {}) {
  const total = runs.finals.length;
  const included = [];
  for (let i = 0; i < total; i++) {
    if (includeForced || runs.forcedSpins[i] === 0) included.push(i);
  }
  const forcedRuns = runs.forcedSpins.reduce((acc, v) => acc + (v > 0 ? 1 : 0), 0);
  const count = included.length;
  const reasonCounts = Object.fromEntries(REASONS.map((r) => [r, 0]));

  if (count === 0) {
    return {
      runs: total,
      count: 0,
      forcedRuns,
      excludedRuns: total,
      includeForced,
      endReasons: Object.fromEntries(REASONS.map((r) => [r, { count: 0, share: 0 }])),
      histogram: { bins: [], min: null, max: null, width: null },
      outcomes: [],
    };
  }

  const finals = new Float64Array(count);
  let sum = 0;
  let sumSq = 0;
  let best = included[0];
  let worst = included[0];
  let ddSum = 0;
  let ddMax = 0;
  let ddMaxRun = included[0];
  let spinSum = 0;
  let spinMax = 0;
  let spinMaxRun = included[0];
  let inProfit = 0;
  const peaks = runs.peaks ?? null;
  let peakSum = 0;
  let peakMax = included[0];
  for (let k = 0; k < count; k++) {
    const i = included[k];
    const f = runs.finals[i];
    finals[k] = f;
    sum += f;
    sumSq += f * f;
    if (f > runs.finals[best]) best = i;
    if (f < runs.finals[worst]) worst = i;
    const dd = runs.drawdowns[i];
    ddSum += dd;
    if (dd > ddMax) {
      ddMax = dd;
      ddMaxRun = i;
    }
    spinSum += runs.spins[i];
    if (runs.spins[i] > spinMax) {
      spinMax = runs.spins[i];
      spinMaxRun = i;
    }
    if (peaks) {
      peakSum += peaks[i];
      if (peaks[i] > peaks[peakMax]) peakMax = i;
    }
    if (f > startBankroll) inProfit += 1;
    reasonCounts[REASONS[runs.reasons[i]]] += 1;
  }
  let bestTies = 0;
  let worstTies = 0;
  for (const i of included) {
    if (runs.finals[i] === runs.finals[best]) bestTies += 1;
    if (runs.finals[i] === runs.finals[worst]) worstTies += 1;
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const sorted = Float64Array.from(finals).sort();

  return {
    runs: total,
    count,
    forcedRuns,
    excludedRuns: total - count,
    includeForced,
    startBankroll,
    mean: round2(mean),
    median: round2(median(sorted)),
    stdDev: round2(Math.sqrt(variance)),
    best: { run: best + 1, value: runs.finals[best], ties: bestTies },
    worst: { run: worst + 1, value: runs.finals[worst], ties: worstTies },
    meanPeak: peaks ? round2(peakSum / count) : null,
    maxPeak: peaks ? { run: peakMax + 1, value: peaks[peakMax] } : null,
    meanProfit: round2(mean - startBankroll),
    profitRate: inProfit / count,
    bustRate: reasonCounts.bust / count,
    meanMaxDrawdown: round2(ddSum / count),
    maxDrawdown: { run: ddMaxRun + 1, value: ddMax },
    meanSpins: spinSum / count,
    maxSpins: spinMax,
    maxSpinsRun: spinMaxRun + 1,
    safetyRuns: reasonCounts.safety,
    endReasons: Object.fromEntries(REASONS.map((r) => [r, { count: reasonCounts[r], share: reasonCounts[r] / count }])),
    histogram: histogram(finals, { bins }),
    outcomes: outcomes(finals),
  };
}

const BUST = REASONS.indexOf('bust');

/** A run can be continued if it did not go bust and still has at least the table minimum. */
export function isLiquid(runs, i, minBet = 0) {
  return runs.reasons[i] !== BUST && runs.finals[i] >= minBet - 1e-9;
}

/** Indices (0-based) of all runs that can be continued (including runs with forced results). */
export function liquidRuns(runs, minBet = 0) {
  const list = [];
  for (let i = 0; i < runs.finals.length; i++) if (isLiquid(runs, i, minBet)) list.push(i);
  return list;
}

/**
 * Orders for browsing runs. `desc` = largest value first.
 * `liquid` is a filter: runs that are not bust, by run number.
 */
export const RANKINGS = Object.freeze({
  run: { label: 'Laufnummer', key: null },
  liquid: { label: 'Nicht pleite (Laufnummer)', key: null, filter: 'liquid' },
  peak: { label: 'Höchster Peak', key: 'peaks', desc: true },
  final: { label: 'Höchster Endstand', key: 'finals', desc: true },
  finalLow: { label: 'Niedrigster Endstand', key: 'finals', desc: false },
  drawdown: { label: 'Größter Drawdown (€)', key: 'drawdowns', desc: true },
  drawdownPct: { label: 'Größter Drawdown (%)', key: 'drawdownRatios', desc: true },
  spins: { label: 'Meiste Spins', key: 'spins', desc: true },
});

/** Indices of the runs counted in the evaluation (forced runs only if includeForced). */
export function includedRuns(runs, includeForced = false) {
  const list = [];
  for (let i = 0; i < runs.finals.length; i++) {
    if (includeForced || runs.forcedSpins[i] === 0) list.push(i);
  }
  return list;
}

/**
 * Run indices (0-based) in the order of a ranking. Ties keep the run order.
 * The order "run" contains all runs, the others only the included ones.
 */
export function rankRuns(runs, order, { includeForced = false, minBet = 0 } = {}) {
  const def = RANKINGS[order];
  if (!def) throw new Error(`Unbekannte Sortierung: ${order}`);
  if (def.filter === 'liquid') return liquidRuns(runs, minBet);
  if (!def.key) return Array.from({ length: runs.finals.length }, (_, i) => i);
  const values = runs[def.key];
  if (!values) return [];
  const list = includedRuns(runs, includeForced);
  const sign = def.desc ? -1 : 1;
  return list.sort((a, b) => (values[a] === values[b] ? a - b : sign * (values[a] - values[b])));
}

/**
 * Peaks: runs whose highest bankroll reached at least `amount` (absolute, e.g. 1500) are "large",
 * the others are "flat".
 */
export function countPeaks(runs, { amount, includeForced = false }) {
  const list = includedRuns(runs, includeForced);
  let large = 0;
  for (const i of list) if (runs.peaks[i] >= amount - 1e-9) large += 1;
  return { large, flat: list.length - large, total: list.length, limit: amount };
}

/** Final bankroll: runs that ended with at least `amount` (absolute) and the others. */
export function countFinals(runs, { amount, includeForced = false }) {
  const list = includedRuns(runs, includeForced);
  let above = 0;
  for (const i of list) if (runs.finals[i] >= amount - 1e-9) above += 1;
  return { above, below: list.length - above, total: list.length, limit: amount };
}

/**
 * Drawdowns: runs whose bankroll fell at least `percent` % below a previous peak ("large"),
 * the others are "flat".
 */
export function countDrawdowns(runs, { percent, includeForced = false }) {
  const list = includedRuns(runs, includeForced);
  const limit = percent / 100;
  let large = 0;
  for (const i of list) if (runs.drawdownRatios[i] >= limit - 1e-9) large += 1;
  return { large, flat: list.length - large, total: list.length };
}
