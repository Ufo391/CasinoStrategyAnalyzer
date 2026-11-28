// Optimization: tries combinations of strategy and table parameters and ranks them by a goal
// (see docs/OPTIMIERUNG.md). Pure module: candidate generation, metrics and ranking run in the
// worker, in the UI and in tests the same way.
import { normalizeLimits } from './limits.js';
import { createRng } from './rng.js';
import { median, END_REASONS } from './stats.js';

const BUST = END_REASONS.indexOf('bust');
const TARGET = END_REASONS.indexOf('target');

/**
 * Metrics a goal or a condition can use.
 * direction: 'max' = larger is better, 'min' = smaller is better.
 * unit: 'pct' (share 0–1, shown and entered in %), 'money', 'count'.
 * option: name of a global option the metric depends on.
 */
export const METRICS = Object.freeze({
  meanSpins: { label: 'Ø Spins je Lauf', group: 'Spins', direction: 'max', unit: 'count' },
  medianSpins: { label: 'Median Spins je Lauf', group: 'Spins', direction: 'max', unit: 'count' },
  spinShare: { label: 'Anteil Läufe mit mindestens N Spins', group: 'Spins', direction: 'max', unit: 'pct', option: 'spinMark' },
  peakShare: { label: 'Anteil Läufe mit großem Peak', group: 'Peak', direction: 'max', unit: 'pct', option: 'peakAmount' },
  meanPeak: { label: 'Ø Peak (Höchststand)', group: 'Peak', direction: 'max', unit: 'money' },
  medianPeak: { label: 'Median Peak', group: 'Peak', direction: 'max', unit: 'money' },
  meanPeakGain: { label: 'Ø Peak in % über Startkapital', group: 'Peak', direction: 'max', unit: 'pct' },
  maxPeak: { label: 'Höchster Peak aller Läufe', group: 'Peak', direction: 'max', unit: 'money' },
  meanFinal: { label: 'Ø Endkontostand', group: 'Endstand', direction: 'max', unit: 'money' },
  medianFinal: { label: 'Median Endkontostand', group: 'Endstand', direction: 'max', unit: 'money' },
  finalShare: { label: 'Anteil Läufe mit hohem Endkontostand', group: 'Endstand', direction: 'max', unit: 'pct', option: 'finalAmount' },
  meanProfitPct: { label: 'Ø Gewinn in % des Startkapitals', group: 'Endstand', direction: 'max', unit: 'pct' },
  profitRate: { label: 'Anteil Läufe im Plus', group: 'Endstand', direction: 'max', unit: 'pct' },
  targetRate: { label: 'Anteil Läufe am Zielkapital', group: 'Endstand', direction: 'max', unit: 'pct' },
  bustRate: { label: 'Pleite-Quote', group: 'Risiko', direction: 'min', unit: 'pct' },
  meanDrawdownPct: { label: 'Ø größter Drawdown in %', group: 'Risiko', direction: 'min', unit: 'pct' },
  largeDrawdownShare: { label: 'Anteil Läufe mit großem Drawdown', group: 'Risiko', direction: 'min', unit: 'pct', option: 'drawdownPercent' },
});

/** Thresholds of the metrics: spins, peak and final bankroll in absolute amounts, drawdown in % of the peak. */
export const DEFAULT_METRIC_OPTIONS = Object.freeze({ spinMark: 100, peakAmount: 1500, finalAmount: 1000, drawdownPercent: 50 });

/** Table and money settings that can vary. `path` is the key in the simulation configuration. */
export const CONFIG_DIMENSIONS = Object.freeze({
  baseBet: { label: 'Basiseinsatz', kind: 'number', path: 'baseBet' },
  'limits.min': { label: 'Tischminimum', kind: 'number', path: 'limits.min' },
  'limits.max': { label: 'Tischmaximum', kind: 'number', path: 'limits.max' },
  startBankroll: { label: 'Startkapital', kind: 'number', path: 'startBankroll' },
  variant: { label: 'Variante', kind: 'list', path: 'variant', values: ['european', 'american'] },
  rule: { label: 'Sonderregel', kind: 'list', path: 'rule', values: ['none', 'la_partage', 'en_prison'] },
});

export const MAX_VALUES_PER_DIMENSION = 200;
export const MAX_CANDIDATES = 2000;

function round6(x) {
  return Math.round(x * 1e6) / 1e6;
}

/**
 * Values of one dimension.
 * @param {{kind: 'number', min: number, max: number, step: number} | {kind: 'list', values: Array}} dim
 * @returns {Array} values; throws with a German message for an invalid range
 */
export function expandDimension(dim) {
  if (dim.kind === 'list') {
    const values = [...new Set(dim.values ?? [])];
    if (values.length === 0) throw new Error(`${dim.label ?? dim.key}: mindestens einen Wert wählen.`);
    return values;
  }
  const { min, max, step } = dim;
  if (![min, max, step].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    throw new Error(`${dim.label ?? dim.key}: von, bis und Schritt müssen Zahlen sein.`);
  }
  if (min > max) throw new Error(`${dim.label ?? dim.key}: „von“ ist größer als „bis“.`);
  if (min === max) return [min];
  if (!(step > 0)) throw new Error(`${dim.label ?? dim.key}: Schritt muss größer 0 sein.`);
  const count = Math.floor((max - min) / step + 1e-9) + 1;
  if (count > MAX_VALUES_PER_DIMENSION) {
    throw new Error(`${dim.label ?? dim.key}: ${count} Werte sind zu viele (höchstens ${MAX_VALUES_PER_DIMENSION}). Schritt vergrößern.`);
  }
  const values = Array.from({ length: count }, (_, i) => round6(min + i * step));
  if (values[values.length - 1] < max - 1e-9) values.push(round6(max));
  return values;
}

/** Number of combinations of all dimensions. */
export function countCombinations(dims) {
  return dims.reduce((acc, d) => acc * expandDimension(d).length, 1);
}

/**
 * Candidates to try: all combinations if they fit into the budget, otherwise a random selection
 * of distinct combinations (reproducible via seed).
 * @returns {{candidates: Array<object>, total: number, grid: boolean}} each candidate maps dimension key → value
 */
export function buildCandidates(dims, { budget, seed = 1 }) {
  const lists = dims.map(expandDimension);
  const total = lists.reduce((acc, l) => acc * l.length, 1);
  const limit = Math.max(1, Math.min(budget, MAX_CANDIDATES));
  const toCandidate = (indices) => Object.fromEntries(dims.map((d, k) => [d.key, lists[k][indices[k]]]));
  if (dims.length === 0) return { candidates: [{}], total: 1, grid: true };

  if (total <= limit) {
    const candidates = [];
    const indices = new Array(dims.length).fill(0);
    for (let n = 0; n < total; n++) {
      candidates.push(toCandidate(indices));
      for (let k = dims.length - 1; k >= 0; k--) {
        indices[k] += 1;
        if (indices[k] < lists[k].length) break;
        indices[k] = 0;
      }
    }
    return { candidates, total, grid: true };
  }

  const rng = createRng(seed ^ 0x0b71c0de);
  const seen = new Set();
  const candidates = [];
  let guard = 0;
  while (candidates.length < limit && guard < limit * 50) {
    guard += 1;
    const indices = lists.map((l) => rng.nextInt(l.length));
    const key = indices.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(toCandidate(indices));
  }
  return { candidates, total, grid: false };
}

/**
 * Simulation configuration for one candidate. Dimension keys starting with "param." set strategy
 * parameters, the others the table and money settings of CONFIG_DIMENSIONS.
 */
export function applyCandidate(baseConfig, candidate) {
  const config = {
    ...baseConfig,
    limits: { ...baseConfig.limits },
    end: { ...baseConfig.end },
    params: { ...(baseConfig.params ?? {}) },
  };
  for (const [key, value] of Object.entries(candidate)) {
    if (key.startsWith('param.')) {
      config.params[key.slice(6)] = value;
    } else if (key === 'limits.min' || key === 'limits.max') {
      config.limits[key.slice(7)] = value;
    } else if (CONFIG_DIMENSIONS[key]) {
      config[key] = value;
    } else {
      throw new Error(`Unbekannter Parameter: ${key}`);
    }
  }
  return config;
}

/**
 * Checks a configuration before it is simulated. Combinations that cannot be played sensibly
 * (e.g. base bet below the table minimum: every bet would be rejected) are skipped.
 * @returns {string|null} reason or null
 */
export function invalidReason(config) {
  if (!(config.limits.min > 0)) return 'Tischminimum muss größer 0 sein.';
  if (config.limits.min > config.limits.max) return 'Tischminimum über Tischmaximum.';
  try {
    normalizeLimits(config.limits); // Limits je Feldtyp und Gesamteinsatz müssen zum variierten Standard passen
  } catch (err) {
    return err.message;
  }
  if (!(config.baseBet > 0)) return 'Basiseinsatz muss größer 0 sein.';
  if (config.baseBet < config.limits.min) return 'Basiseinsatz unter Tischminimum.';
  if (config.baseBet > config.limits.max) return 'Basiseinsatz über Tischmaximum.';
  if (!(config.startBankroll > 0)) return 'Startkapital muss größer 0 sein.';
  return null;
}

/** All metrics of a finished simulation (result of runSimulation). */
export function computeMetrics(result, options = {}) {
  const opts = { ...DEFAULT_METRIC_OPTIONS, ...options };
  const { runs, config } = result;
  const start = config.startBankroll;
  const include = config.forced.includeInStats;
  const idx = [];
  for (let i = 0; i < runs.finals.length; i++) if (include || runs.forcedSpins[i] === 0) idx.push(i);
  const n = idx.length;
  if (n === 0) return Object.fromEntries(Object.keys(METRICS).map((k) => [k, null]));
  const pick = (arr) => idx.map((i) => arr[i]);
  const spins = pick(runs.spins);
  const peaks = pick(runs.peaks);
  const finals = pick(runs.finals);
  const ratios = pick(runs.drawdownRatios);
  const reasons = pick(runs.reasons);
  const sum = (arr) => arr.reduce((a, b) => a + b, 0);
  const share = (pred) => {
    let c = 0;
    for (let k = 0; k < n; k++) if (pred(k)) c += 1;
    return c / n;
  };
  const sorted = (arr) => Float64Array.from(arr).sort();
  const peakLimit = opts.peakAmount;
  const finalLimit = opts.finalAmount;
  const ddLimit = opts.drawdownPercent / 100;
  return {
    meanSpins: sum(spins) / n,
    medianSpins: median(sorted(spins)),
    spinShare: share((k) => spins[k] >= opts.spinMark),
    peakShare: share((k) => peaks[k] >= peakLimit - 1e-9),
    meanPeak: sum(peaks) / n,
    medianPeak: median(sorted(peaks)),
    meanPeakGain: start > 0 ? sum(peaks) / n / start - 1 : 0,
    maxPeak: peaks.reduce((a, b) => (b > a ? b : a), -Infinity),
    meanFinal: sum(finals) / n,
    medianFinal: median(sorted(finals)),
    finalShare: share((k) => finals[k] >= finalLimit - 1e-9),
    meanProfitPct: start > 0 ? sum(finals) / n / start - 1 : 0,
    profitRate: share((k) => finals[k] > start),
    targetRate: share((k) => reasons[k] === TARGET),
    bustRate: share((k) => reasons[k] === BUST),
    meanDrawdownPct: sum(ratios) / n,
    largeDrawdownShare: share((k) => ratios[k] >= ddLimit - 1e-9),
  };
}

/** Converts a condition value as entered (% for shares) into the metric unit. */
export function conditionValue(metric, entered) {
  return METRICS[metric].unit === 'pct' ? entered / 100 : entered;
}

/** True if the metrics meet the condition { metric, op: '>=' | '<=', value } (value in metric units). */
export function meetsCondition(metrics, condition) {
  const v = metrics[condition.metric];
  if (v === null || v === undefined || Number.isNaN(v)) return false;
  return condition.op === '>=' ? v >= condition.value - 1e-12 : v <= condition.value + 1e-12;
}

/**
 * Sorts evaluated candidates: first those meeting all conditions, ordered by the goal, then the others.
 * Invalid (skipped) candidates come last.
 * @param {Array<{metrics: object|null, invalid?: string}>} evaluated
 * @returns {Array} new array, each entry with `feasible` and `rank` (1-based)
 */
export function rankCandidates(evaluated, goal, conditions = []) {
  const dir = METRICS[goal].direction === 'max' ? -1 : 1;
  const scored = evaluated.map((e, index) => {
    const valid = !e.invalid && e.metrics;
    const value = valid ? e.metrics[goal] : null;
    const feasible = Boolean(valid && conditions.every((c) => meetsCondition(e.metrics, c)));
    return { ...e, index: e.index ?? index, value, feasible, valid: Boolean(valid) };
  });
  const group = (e) => (e.valid ? (e.feasible ? 0 : 1) : 2);
  scored.sort((a, b) => {
    if (group(a) !== group(b)) return group(a) - group(b);
    if (!a.valid) return a.index - b.index;
    if (a.value === b.value) return a.index - b.index;
    if (a.value === null) return 1;
    if (b.value === null) return -1;
    return dir * (a.value - b.value);
  });
  return scored.map((e, k) => ({ ...e, rank: k + 1 }));
}

/**
 * Effect of each varied parameter: mean goal value per parameter value over all valid candidates.
 * @returns {Array<{key, values: Array<{value, mean, count}>}>}
 */
export function sensitivity(evaluated, dims, goal) {
  return dims.map((d) => {
    const groups = new Map();
    for (const e of evaluated) {
      if (e.invalid || !e.metrics || e.metrics[goal] === null) continue;
      const v = e.candidate[d.key];
      const g = groups.get(v) ?? { sum: 0, count: 0 };
      g.sum += e.metrics[goal];
      g.count += 1;
      groups.set(v, g);
    }
    const order = expandDimension(d);
    const values = order.filter((v) => groups.has(v)).map((v) => ({ value: v, mean: groups.get(v).sum / groups.get(v).count, count: groups.get(v).count }));
    return { key: d.key, label: d.label ?? d.key, values };
  });
}

/** Seed for the confirmation runs: different from the search seed, but reproducible. */
export function confirmationSeed(seed) {
  return (Math.imul((seed >>> 0) ^ 0x5bd1e995, 0x27d4eb2d) >>> 0) || 1;
}
