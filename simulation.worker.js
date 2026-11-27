// Runs simulations and strategy checks in the background (see docs/ARCHITEKTUR.md).
// Messages from the UI:
//   { type: 'check', id, code }            → { type: 'checked', id, ok, meta | error }
//   { type: 'start', code, config }        → 'started', 'progress' (repeated), then 'done' or 'error'
//   { type: 'replay', code, config, run }  → { type: 'replayed', result } with spin log and bankroll trace of one run
//   { type: 'evaluate', id, code, config, metricOptions }
//                                          → { type: 'evaluated', id, metrics, durationMs } (optimization: one candidate)
// Abort: the UI terminates the worker, because a running simulation does not process messages.
import { compileStrategy, StrategyError } from './engine/strategy-loader.js';
import { runSimulation, replayRun } from './engine/simulator.js';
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
      const result = replayRun(msg.config, factory, msg.run);
      const t = result.trace;
      self.postMessage({ type: 'replayed', result }, [t.bankroll.buffer, t.numbers.buffer, t.forced.buffer]);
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
      });
      const r = result.runs;
      self.postMessage({ type: 'done', result }, [
        r.seeds.buffer, r.finals.buffer, r.spins.buffer, r.drawdowns.buffer, r.drawdownRatios.buffer, r.peaks.buffer,
        r.reasons.buffer, r.forcedSpins.buffer,
      ]);
    } catch (err) {
      self.postMessage({ type: 'error', error: serializeError(err) });
    }
  }
};
