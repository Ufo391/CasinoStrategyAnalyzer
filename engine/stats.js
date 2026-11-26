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

/**
 * Histogram with equal-width bins.
 * @returns {{bins: Array<{from: number, to: number, count: number}>, min: number, max: number}}
 */
export function histogram(values, { bins: requested } = {}) {
  const n = values.length;
  if (n === 0) return { bins: [], min: null, max: null };
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) return { bins: [{ from: min, to: max, count: n }], min, max };
  const count = Math.max(1, Math.min(requested ?? Math.ceil(Math.sqrt(n)), 60));
  const width = (max - min) / count;
  const bins = Array.from({ length: count }, (_, i) => ({
    from: round2(min + i * width),
    to: round2(i === count - 1 ? max : min + (i + 1) * width),
    count: 0,
  }));
  for (const v of values) {
    let index = Math.floor((v - min) / width);
    if (index >= count) index = count - 1;
    bins[index].count += 1;
  }
  return { bins, min, max };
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
      histogram: { bins: [], min: null, max: null },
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
  let inProfit = 0;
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
    if (runs.spins[i] > spinMax) spinMax = runs.spins[i];
    if (f > startBankroll) inProfit += 1;
    reasonCounts[REASONS[runs.reasons[i]]] += 1;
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
    best: { run: best + 1, value: runs.finals[best] },
    worst: { run: worst + 1, value: runs.finals[worst] },
    meanProfit: round2(mean - startBankroll),
    profitRate: inProfit / count,
    bustRate: reasonCounts.bust / count,
    meanMaxDrawdown: round2(ddSum / count),
    maxDrawdown: { run: ddMaxRun + 1, value: ddMax },
    meanSpins: spinSum / count,
    maxSpins: spinMax,
    safetyRuns: reasonCounts.safety,
    endReasons: Object.fromEntries(REASONS.map((r) => [r, { count: reasonCounts[r], share: reasonCounts[r] / count }])),
    histogram: histogram(finals, { bins }),
  };
}
