// Run loop, end conditions and bookkeeping (see docs/SIMULATION.md).
// Pure module: runs in the worker and in tests the same way.
import { createGame } from './games/index.js';
import { numberIndex } from './games/roulette.js';
import { createRng, deriveSeed } from './rng.js';
import { createForcedQueue } from './forced.js';
import { createTableSession, round2 } from './session.js';
import { normalizeLimits, betRange } from './limits.js';
import { wrapRuntimeError, StrategyError } from './strategy-loader.js';
import { summarize, END_REASONS, isLiquid, liquidRuns } from './stats.js';

export { END_REASONS, isLiquid, liquidRuns };

export const DEFAULT_SAFETY_LIMIT = 1_000_000;
export const MAX_SAFETY_LIMIT = 100_000_000;
export const MAX_RUNS = 1_000_000;
/** Number of past results kept in ctx.history. */
export const HISTORY_LIMIT = 100;

const DEFAULTS = Object.freeze({
  game: 'roulette',
  variant: 'european',
  rule: 'none',
  startBankroll: 1000,
  baseBet: 10,
  limits: { min: 1, max: 1000 },
  end: { bust: true, target: null, spins: null, stopLoss: null, winGoal: null, safety: DEFAULT_SAFETY_LIMIT },
  runs: 1000,
  seed: 1,
  forced: { values: [], scope: 'first', includeInStats: false },
  record: { runs: 5, maxSpins: 100_000 },
  params: {},
});

function positiveOrNull(value, label) {
  if (value === null || value === undefined || value === '' || value === false) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} muss größer 0 sein.`);
  return n;
}

/** Fills defaults and checks the configuration. Throws with a German message. */
export function normalizeConfig(input = {}) {
  const cfg = {
    ...DEFAULTS,
    ...input,
    limits: { ...DEFAULTS.limits, ...(input.limits ?? {}) },
    end: { ...DEFAULTS.end, ...(input.end ?? {}) },
    forced: { ...DEFAULTS.forced, ...(input.forced ?? {}) },
    record: { ...DEFAULTS.record, ...(input.record ?? {}) },
    params: { ...(input.params ?? {}) },
  };
  cfg.startBankroll = Number(cfg.startBankroll);
  if (!Number.isFinite(cfg.startBankroll) || cfg.startBankroll < 0) throw new Error('Startkapital muss 0 oder größer sein.');
  cfg.baseBet = Number(cfg.baseBet);
  if (!Number.isFinite(cfg.baseBet) || cfg.baseBet <= 0) throw new Error('Basiseinsatz muss größer 0 sein.');
  cfg.limits = normalizeLimits(cfg.limits);
  cfg.runs = Number(cfg.runs);
  if (!Number.isInteger(cfg.runs) || cfg.runs < 1 || cfg.runs > MAX_RUNS) {
    throw new Error(`Anzahl Läufe muss eine ganze Zahl zwischen 1 und ${MAX_RUNS.toLocaleString('de-DE')} sein.`);
  }
  cfg.seed = Number(cfg.seed) >>> 0;

  const end = cfg.end;
  end.bust = end.bust !== false;
  end.target = positiveOrNull(end.target, 'Zielkapital');
  end.spins = positiveOrNull(end.spins, 'Feste Spinzahl');
  if (end.spins !== null && !Number.isInteger(end.spins)) throw new Error('Feste Spinzahl muss eine ganze Zahl sein.');
  end.stopLoss = positiveOrNull(end.stopLoss, 'Stop-Loss');
  end.winGoal = positiveOrNull(end.winGoal, 'Gewinnziel');
  end.safety = Number(end.safety ?? DEFAULT_SAFETY_LIMIT);
  if (!Number.isInteger(end.safety) || end.safety < 1 || end.safety > MAX_SAFETY_LIMIT) {
    throw new Error(`Sicherheitsgrenze muss eine ganze Zahl zwischen 1 und ${MAX_SAFETY_LIMIT.toLocaleString('de-DE')} sein.`);
  }

  if (!Array.isArray(cfg.forced.values)) throw new Error('Vorgegebene Ergebnisse müssen eine Liste sein.');
  if (!['first', 'all'].includes(cfg.forced.scope)) throw new Error('Debug-Geltung muss "first" oder "all" sein.');
  cfg.forced.includeInStats = cfg.forced.includeInStats === true;
  cfg.record.runs = Math.max(0, Math.floor(Number(cfg.record.runs) || 0));
  cfg.record.maxSpins = Math.max(0, Math.floor(Number(cfg.record.maxSpins) || 0));
  return cfg;
}

/**
 * Checks the end conditions before the next spin. Returns the reason or null.
 * If several conditions hold at the same time, the order of this function decides:
 * bust, stop_loss, target, win_goal, spins, safety.
 */
export function checkEnd(end, { bankroll, available, startBankroll, spin, minBet, locked }) {
  if (end.bust && available < minBet && !locked) return 'bust';
  if (end.stopLoss !== null && startBankroll - bankroll >= end.stopLoss) return 'stop_loss';
  if (end.target !== null && bankroll >= end.target) return 'target';
  if (end.winGoal !== null && bankroll - startBankroll >= end.winGoal) return 'win_goal';
  if (end.spins !== null && spin >= end.spins) return 'spins';
  if (spin >= end.safety) return 'safety';
  return null;
}

function freezeLimits(limits) {
  const types = {};
  for (const [key, value] of Object.entries(limits.types)) types[key] = Object.freeze({ ...value });
  return Object.freeze({ min: limits.min, max: limits.max, types: Object.freeze(types), total: Object.freeze({ ...limits.total }) });
}

/**
 * ctx.limitFor(type): Grenzen einer Einzelwette dieser Art, z. B. ctx.limitFor('rot') → { min: 5, max: 3000 }.
 * Feldtyp-Limit (sonst Standard); das Maximum ist zusätzlich durch den höchsten Gesamteinsatz je Spin begrenzt.
 * Nimmt den Namen der Wettart oder eine Wette { type, … }.
 */
function createLimitFor(game, limits) {
  const payoutByType = new Map();
  for (const t of game.bets) {
    payoutByType.set(t.type, t.payout);
    for (const alias of t.aliases ?? []) payoutByType.set(alias, t.payout);
  }
  const cache = new Map();
  return function limitFor(typeOrBet) {
    const name = String(typeof typeOrBet === 'object' && typeOrBet !== null ? typeOrBet.type : typeOrBet).trim().toLowerCase();
    let range = cache.get(name);
    if (!range) {
      const payout = payoutByType.get(name);
      if (payout === undefined) throw new Error(`limitFor: unbekannte Wettart "${name}".`);
      range = Object.freeze(betRange(limits, payout));
      cache.set(name, range);
    }
    return range;
  };
}

function compactBet(outcome) {
  return { type: outcome.bet.type, fields: outcome.bet.fields, amount: outcome.bet.amount, payout: outcome.payout };
}

/**
 * End conditions of a continuation segment: the run goes on as if a new session started with the
 * current bankroll. Spins and safety count from the segment start; target, stop-loss and win goal
 * are measured from the bankroll at the segment start (the target keeps its distance to the start bankroll).
 */
export function segmentEnd(end, startBankroll, segmentStartBankroll) {
  if (end.target === null || segmentStartBankroll === startBankroll) return end;
  return { ...end, target: end.target - startBankroll + segmentStartBankroll };
}

/**
 * Plays a single run.
 * @param {object} options
 * @param {object} options.cfg           normalized configuration
 * @param {Function|object} options.strategy  factory returning a fresh strategy object, or the object
 * @param {number} options.run           run number (1-based)
 * @param {number} options.seed          seed of this run
 * @param {Array} [options.forcedValues] forced results for this run
 * @param {boolean} [options.record]     keep a spin log
 * @param {number} [options.maxLogSpins] maximum number of spins in the log
 * @param {number} [options.traceSpins]  record the bankroll after each spin (for charts), up to this many spins
 * @param {number} [options.logFrom]     first spin (1-based) in the log, for paging through long runs
 * @param {boolean} [options.stopWhenLogged] stop as soon as the log is full (only the log is needed)
 * @param {number} [options.segments]    number of segments: 1 = normal run, 2 = continued once, ...
 *                                       Each further segment starts when an end condition other than bust holds.
 * @param {Function} [options.onTick]    called every 16384 spins with the spin count
 */
export function runOne({
  cfg, strategy, run = 1, seed, forcedValues = [], record = false, maxLogSpins = Infinity, traceSpins = 0,
  logFrom = 1, stopWhenLogged = false, segments = 1, onTick,
}) {
  const game = createGame(cfg.game, { variant: cfg.variant, rule: cfg.rule });
  const rng = createRng(seed);
  const session = createTableSession({
    game,
    rng,
    startBankroll: cfg.startBankroll,
    limits: cfg.limits,
    forced: createForcedQueue(forcedValues),
  });
  const s = typeof strategy === 'function' ? strategy() : strategy;
  const params = Object.freeze({ ...(s.params ?? {}), ...cfg.params, baseBet: cfg.baseBet });
  const limits = freezeLimits(session.limits);
  const limitFor = createLimitFor(game, session.limits);
  const ctx = {
    bankroll: session.bankroll,
    available: session.available(),
    startBankroll: session.startBankroll,
    spin: 0,
    run,
    seed,
    history: [],
    limits,
    limitFor,
    variant: cfg.variant,
    rule: cfg.rule,
    baseBet: cfg.baseBet,
    params,
    lastBets: [],
    lastResult: null,
    rejected: [],
    imprisoned: [],
    state: {},
  };

  const log = record ? [] : null;
  // Compact trace: bankroll[0] is the start, bankroll[i] the balance after spin i.
  const trace = traceSpins > 0 ? { bankroll: [session.bankroll], numbers: [], forced: [], truncated: false } : null;
  let logTruncated = false;
  let method = 'init';
  let endReason = null;
  let segment = 1;
  let segmentStartSpin = 0;
  let segmentStartBankroll = cfg.startBankroll;
  let end = cfg.end;

  try {
    if (typeof s.init === 'function') s.init(ctx);
    for (;;) {
      const locked = session.available() < session.bankroll;
      ctx.bankroll = session.bankroll;
      ctx.available = session.available();
      endReason = checkEnd(end, {
        bankroll: ctx.bankroll,
        available: ctx.available,
        startBankroll: segmentStartBankroll,
        spin: session.spin - segmentStartSpin,
        minBet: session.minStake,
        locked,
      });
      if (endReason !== null) {
        if (endReason === 'bust' || segment >= segments) break;
        // Continuation: the run goes on with fresh end conditions (strategy, RNG and bankroll continue).
        segment += 1;
        segmentStartSpin = session.spin;
        segmentStartBankroll = session.bankroll;
        end = segmentEnd(cfg.end, cfg.startBankroll, segmentStartBankroll);
        endReason = null;
        continue;
      }

      ctx.spin = session.spin + 1;
      method = 'nextBets';
      const bets = s.nextBets(ctx);
      if (!Array.isArray(bets)) {
        throw new StrategyError(
          `nextBets muss ein Array zurückgeben (erhalten: ${bets === null ? 'null' : typeof bets}). Leeres Array = aussetzen.`,
          { phase: 'runtime', method: 'nextBets' },
        );
      }
      method = 'engine';
      const checked = session.checkBets(bets);
      // Die Strategie will setzen, aber das Geld reicht für keine ihrer Wetten bis zum Minimum: pleite.
      if (end.bust && !locked && session.cannotAfford(checked)) {
        endReason = 'bust';
        break;
      }
      const rec = session.playChecked(checked);

      const entry = { number: rec.number, color: rec.color, forced: rec.forced };
      ctx.history.push(entry);
      if (ctx.history.length > HISTORY_LIMIT) ctx.history.shift();
      ctx.lastBets = rec.bets.filter((o) => o.bet.type !== 'en_prison').map((o) => o.bet);
      ctx.lastResult = entry;
      ctx.rejected = rec.rejected;
      ctx.imprisoned = session.imprisoned();
      ctx.bankroll = rec.bankroll;
      ctx.available = session.available();

      if (log && rec.spin >= logFrom) {
        if (log.length < maxLogSpins) {
          log.push({
            spin: rec.spin,
            number: rec.number,
            color: rec.color,
            forced: rec.forced,
            bankroll: rec.bankroll,
            bets: rec.bets.map(compactBet),
          });
        } else {
          logTruncated = true;
        }
      }

      if (typeof s.onResult === 'function') {
        method = 'onResult';
        s.onResult(ctx, {
          number: rec.number,
          color: rec.color,
          forced: rec.forced,
          bets: rec.bets,
          payout: rec.payout,
          rejected: rec.rejected,
          bankroll: rec.bankroll,
        });
      }
      if (trace) {
        if (trace.numbers.length < traceSpins) {
          trace.bankroll.push(rec.bankroll);
          trace.numbers.push(numberIndex(rec.number));
          trace.forced.push(rec.forced ? 1 : 0);
        } else {
          trace.truncated = true;
        }
      }
      if (onTick && (rec.spin & 0x3fff) === 0) onTick(rec.spin);
      if (stopWhenLogged && log && log.length >= maxLogSpins) break;
    }
  } catch (err) {
    if (method === 'engine' && !(err instanceof StrategyError)) throw err;
    const wrapped = wrapRuntimeError(err, method);
    wrapped.run = run;
    wrapped.spin = session.spin + (method === 'onResult' ? 0 : 1);
    throw wrapped;
  }

  return {
    run,
    seed,
    spinsPlayed: session.spin,
    finalBankroll: session.bankroll,
    maxDrawdown: session.maxDrawdown,
    maxDrawdownRatio: session.maxDrawdownRatio,
    peak: session.peak,
    endReason,
    segments: segment,
    forcedSpins: session.forcedSpins,
    log,
    logTruncated,
    trace: trace ? {
      bankroll: Float64Array.from(trace.bankroll),
      numbers: Uint8Array.from(trace.numbers),
      forced: Uint8Array.from(trace.forced),
      truncated: trace.truncated,
    } : null,
  };
}

/**
 * Plays a single run of a finished session again, e.g. to chart it.
 * Uses the run's derived seed and the session's forced values, so the result equals the original run.
 */
export function replayRun(config, strategy, run, {
  maxLogSpins = 5000, traceSpins = 2_000_000, logFrom = 1, stopWhenLogged = false, segments = 1,
} = {}) {
  const cfg = normalizeConfig(config);
  if (!Number.isInteger(run) || run < 1 || run > cfg.runs) {
    throw new Error(`Lauf ${run} gibt es nicht (1 bis ${cfg.runs}).`);
  }
  const forcedValues = cfg.forced.values.length > 0 && (cfg.forced.scope === 'all' || run === 1) ? cfg.forced.values : [];
  return runOne({
    cfg, strategy, run, seed: deriveSeed(cfg.seed, run), forcedValues, record: true, maxLogSpins, traceSpins,
    logFrom, stopWhenLogged, segments,
  });
}

/**
 * Continues runs of a finished session: each listed run is played again from the start with one more
 * segment than before (deterministic, so the earlier part is identical) and goes on until the next end.
 * @param {Array<{run: number, segments: number, logBudget?: number}>} list segments = new total
 * @returns {Array<object>} result of runOne per listed run (log only for runs with a logBudget > 0)
 */
export function continueRuns(config, strategy, list, { onProgress, progressInterval = 100, now = defaultNow } = {}) {
  const cfg = normalizeConfig(config);
  const started = now();
  let lastReport = started;
  let totalSpins = 0;
  const results = [];
  list.forEach((item, k) => {
    const { run } = item;
    if (!Number.isInteger(run) || run < 1 || run > cfg.runs) throw new Error(`Lauf ${run} gibt es nicht (1 bis ${cfg.runs}).`);
    const forcedValues = cfg.forced.values.length > 0 && (cfg.forced.scope === 'all' || run === 1) ? cfg.forced.values : [];
    const budget = Math.max(0, Math.floor(item.logBudget ?? 0));
    const r = runOne({
      cfg,
      strategy,
      run,
      seed: deriveSeed(cfg.seed, run),
      forcedValues,
      record: budget > 0,
      maxLogSpins: budget,
      segments: item.segments,
      onTick: onProgress ? (spinCount) => {
        const t = now();
        if (t - lastReport >= progressInterval) {
          lastReport = t;
          onProgress({ runsDone: k, runs: list.length, totalSpins: totalSpins + spinCount, elapsedMs: t - started });
        }
      } : undefined,
    });
    totalSpins += r.spinsPlayed;
    results.push(r);
    if (onProgress) {
      const t = now();
      if (t - lastReport >= progressInterval || k === list.length - 1) {
        lastReport = t;
        onProgress({ runsDone: k + 1, runs: list.length, totalSpins, elapsedMs: t - started });
      }
    }
  });
  return results;
}

function defaultNow() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

/**
 * Runs a whole session with many runs.
 * @param {object} config  see normalizeConfig
 * @param {Function|object} strategy  factory or object
 * @param {{onProgress?: Function, progressInterval?: number, now?: Function}} [options]
 * @returns {object} session result with typed arrays per run, spin logs and statistics
 */
export function runSimulation(config, strategy, { onProgress, progressInterval = 100, now = defaultNow, segments: segmentsPerRun = null } = {}) {
  const cfg = normalizeConfig(config);
  const n = cfg.runs;
  const seeds = new Uint32Array(n);
  const finals = new Float64Array(n);
  const spins = new Float64Array(n);
  const drawdowns = new Float64Array(n);
  const drawdownRatios = new Float64Array(n);
  const peaks = new Float64Array(n);
  const reasons = new Uint8Array(n);
  const forcedSpins = new Uint32Array(n);
  const segments = new Uint32Array(n);
  const logs = [];
  let logBudget = cfg.record.maxSpins;
  let logTruncated = false;
  let totalSpins = 0;

  const started = now();
  let lastReport = started;
  const report = (runsDone, currentSpins = 0) => {
    if (!onProgress) return;
    const t = now();
    if (t - lastReport < progressInterval && runsDone < n) return;
    lastReport = t;
    onProgress({ runsDone, runs: n, totalSpins: totalSpins + currentSpins, elapsedMs: t - started });
  };

  let strategyMeta = null;
  for (let i = 0; i < n; i++) {
    const run = i + 1;
    const seed = deriveSeed(cfg.seed, run);
    const forcedValues = cfg.forced.values.length > 0 && (cfg.forced.scope === 'all' || run === 1) ? cfg.forced.values : [];
    const record = run <= cfg.record.runs && logBudget > 0;
    const s = typeof strategy === 'function' ? strategy() : strategy;
    if (!strategyMeta) strategyMeta = { name: s.name, params: { ...(s.params ?? {}), ...cfg.params, baseBet: cfg.baseBet } };
    const result = runOne({
      cfg,
      strategy: s,
      run,
      seed,
      forcedValues,
      record,
      maxLogSpins: logBudget,
      segments: segmentsPerRun ? Math.max(1, segmentsPerRun[i] || 1) : 1,
      onTick: onProgress ? (spinCount) => report(i, spinCount) : undefined,
    });
    seeds[i] = seed;
    finals[i] = result.finalBankroll;
    spins[i] = result.spinsPlayed;
    drawdowns[i] = result.maxDrawdown;
    drawdownRatios[i] = result.maxDrawdownRatio;
    peaks[i] = result.peak;
    reasons[i] = END_REASONS.indexOf(result.endReason);
    forcedSpins[i] = result.forcedSpins;
    segments[i] = result.segments;
    totalSpins += result.spinsPlayed;
    if (result.log) {
      logs.push({ run, seed, mode: result.forcedSpins > 0 ? 'debug' : 'simulation', spins: result.log });
      logBudget -= result.log.length;
      if (result.logTruncated) logTruncated = true;
    } else if (run <= cfg.record.runs) {
      logTruncated = true;
    }
    report(run);
  }

  const runs = { seeds, finals, spins, drawdowns, drawdownRatios, peaks, reasons, forcedSpins, segments };
  return {
    config: cfg,
    strategy: strategyMeta,
    runs,
    logs,
    logTruncated,
    totalSpins,
    durationMs: round2(now() - started),
    stats: summarize(runs, { startBankroll: cfg.startBankroll, includeForced: cfg.forced.includeInStats }),
  };
}

/** Rows for the summary export, one per run. */
export function runSummaries(result) {
  const { seeds, finals, spins, drawdowns, reasons, forcedSpins, segments } = result.runs;
  const rows = [];
  for (let i = 0; i < finals.length; i++) {
    rows.push({
      run: i + 1,
      seed: seeds[i],
      spinsPlayed: spins[i],
      finalBankroll: finals[i],
      maxDrawdown: drawdowns[i],
      endReason: END_REASONS[reasons[i]],
      forcedSpins: forcedSpins[i],
      segments: segments ? segments[i] : 1,
    });
  }
  return rows;
}
