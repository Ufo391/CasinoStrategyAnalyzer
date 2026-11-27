// Runs simulations and strategy checks in the background (see docs/ARCHITEKTUR.md).
// Messages from the UI:
//   { type: 'check', id, code }            → { type: 'checked', id, ok, meta | error }
//   { type: 'start', code, config, segments? }
//                                          → 'started', 'progress' (repeated), then 'done' or 'error'
//                                            segments: optional Uint32Array, sections per run (loading a continued session)
//   { type: 'replay', code, config, run, options? }
//                                          → { type: 'replayed', result } with spin log and bankroll trace of one run
//                                            options: { segments, logFrom, maxLogSpins, traceSpins, stopWhenLogged }
//   { type: 'continue', code, config, list: [{ run, segments, logBudget }] }
//                                          → 'progress' (repeated), then { type: 'continued', results } (one per run)
//   { type: 'evaluate', id, code, config, metricOptions }
//                                          → { type: 'evaluated', id, metrics, durationMs } (optimization: one candidate)
// Abort: the UI terminates the worker, because a running simulation does not process messages.
import { compileStrategy, StrategyError } from './engine/strategy-loader.js';
import { runSimulation, replayRun, continueRuns } from './engine/simulator.js';
import { computeMetrics } from './engine/optimizer.js';

// The optimizer sends many candidates with the same code: compile it only once per worker.
let cached = { code: null, factory: null };
function factoryFor(code) {
  if (cached.code !== code) cached = { code, factory: compileStrategy(code).factory };
  return cached.factory;
}

function serializeError(err) {
  if (err instanceof StrategyError) {
    return { ...err.toJSON(), run: err.run ?? null, spin: err.spin ?? null };
  }
  return {
    name: (err && err.name) || 'Error',
    message: (err && err.message) || String(err),
    line: null,
    phase: 'engine',
    run: null,
    spin: null,
  };
}

self.onmessage = (event) => {
  const msg = event.data || {};
  if (msg.type === 'check') {
    try {
      const { meta } = compileStrategy(msg.code);
      self.postMessage({ type: 'checked', id: msg.id, ok: true, meta });
    } catch (err) {
      self.postMessage({ type: 'checked', id: msg.id, ok: false, error: serializeError(err) });
    }
    return;
  }

  if (msg.type === 'evaluate') {
    try {
      const t0 = Date.now();
      const result = runSimulation(msg.config, factoryFor(msg.code));
      self.postMessage({
        type: 'evaluated', id: msg.id, metrics: computeMetrics(result, msg.metricOptions), totalSpins: result.totalSpins, durationMs: Date.now() - t0,
      });
    } catch (err) {
      self.postMessage({ type: 'error', id: msg.id, error: serializeError(err) });
    }
    return;
  }

  if (msg.type === 'replay') {
    try {
      const { factory } = compileStrategy(msg.code);
      const result = replayRun(msg.config, factory, msg.run, msg.options ?? {});
      const t = result.trace;
      self.postMessage({ type: 'replayed', result }, t ? [t.bankroll.buffer, t.numbers.buffer, t.forced.buffer] : []);
    } catch (err) {
      self.postMessage({ type: 'error', error: serializeError(err) });
    }
    return;
  }

  if (msg.type === 'continue') {
    try {
      const { factory } = compileStrategy(msg.code);
      const results = continueRuns(msg.config, factory, msg.list, {
        onProgress: (p) => self.postMessage({ type: 'progress', ...p }),
      });
      for (const r of results) r.trace = null;
      self.postMessage({ type: 'continued', results });
    } catch (err) {
      self.postMessage({ type: 'error', error: serializeError(err) });
    }
    return;
  }

  if (msg.type === 'start') {
    try {
      const { factory, meta } = compileStrategy(msg.code);
      self.postMessage({ type: 'started', meta });
      const result = runSimulation(msg.config, factory, {
        onProgress: (p) => self.postMessage({ type: 'progress', ...p }),
        segments: msg.segments ?? null,
      });
      const r = result.runs;
      self.postMessage({ type: 'done', result }, [
        r.seeds.buffer, r.finals.buffer, r.spins.buffer, r.drawdowns.buffer, r.drawdownRatios.buffer, r.peaks.buffer,
        r.reasons.buffer, r.forcedSpins.buffer, r.segments.buffer,
      ]);
    } catch (err) {
      self.postMessage({ type: 'error', error: serializeError(err) });
    }
  }
};
