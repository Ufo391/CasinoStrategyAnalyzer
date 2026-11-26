// Runs simulations and strategy checks in the background (see docs/ARCHITEKTUR.md).
// Messages from the UI:
//   { type: 'check', id, code }            → { type: 'checked', id, ok, meta | error }
//   { type: 'start', code, config }        → 'started', 'progress' (repeated), then 'done' or 'error'
// Abort: the UI terminates the worker, because a running simulation does not process messages.
import { compileStrategy, StrategyError } from './engine/strategy-loader.js';
import { runSimulation } from './engine/simulator.js';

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

  if (msg.type === 'start') {
    try {
      const { factory, meta } = compileStrategy(msg.code);
      self.postMessage({ type: 'started', meta });
      const result = runSimulation(msg.config, factory, {
        onProgress: (p) => self.postMessage({ type: 'progress', ...p }),
      });
      const r = result.runs;
      self.postMessage({ type: 'done', result }, [
        r.seeds.buffer, r.finals.buffer, r.spins.buffer, r.drawdowns.buffer, r.reasons.buffer, r.forcedSpins.buffer,
      ]);
    } catch (err) {
      self.postMessage({ type: 'error', error: serializeError(err) });
    }
  }
};
