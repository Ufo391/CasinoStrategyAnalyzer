import { test, assert } from './harness.js';
import { runSimulation, runOne, replayRun, normalizeConfig, checkEnd, runSummaries, END_REASONS, HISTORY_LIMIT } from '../engine/simulator.js';
import { deriveSeed } from '../engine/rng.js';
import { StrategyError } from '../engine/strategy-loader.js';
import { summarize, histogram, median, outcomes, niceStep, rankRuns, countPeaks, countDrawdowns, RANKINGS } from '../engine/stats.js';

const flatRed = (amount = 10) => ({
  name: 'Flat Rot',
  nextBets: (ctx) => [{ type: 'rot', amount: Math.min(amount, ctx.available) }],
});
const idle = { name: 'Aussetzen', nextBets: () => [] };

function one(config, strategy = flatRed(), forced = []) {
  const cfg = normalizeConfig({ startBankroll: 100, limits: { min: 1, max: 100 }, ...config });
  return runOne({ cfg, strategy, seed: 1, forcedValues: forced });
}

const BLACK = 2;
const RED = 1;

test('ende: Pleite', () => {
  const r = one({}, flatRed(10), new Array(10).fill(BLACK));
  assert.equal(r.endReason, 'bust');
  assert.equal(r.spinsPlayed, 10);
  assert.equal(r.finalBankroll, 0);
});

test('ende: Pleite, wenn das Startkapital unter dem Mindesteinsatz liegt', () => {
  const r = one({ startBankroll: 3, limits: { min: 5, max: 100 } });
  assert.equal(r.endReason, 'bust');
  assert.equal(r.spinsPlayed, 0);
});

test('ende: Zielkapital', () => {
  const r = one({ end: { target: 130 } }, flatRed(10), [RED, RED, RED]);
  assert.equal(r.endReason, 'target');
  assert.equal(r.spinsPlayed, 3);
  assert.equal(r.finalBankroll, 130);
});

test('ende: feste Spinzahl', () => {
  const r = one({ end: { spins: 7 } });
  assert.equal(r.endReason, 'spins');
  assert.equal(r.spinsPlayed, 7);
});

test('ende: Stop-Loss', () => {
  const r = one({ end: { stopLoss: 30 } }, flatRed(10), [BLACK, BLACK, BLACK]);
  assert.equal(r.endReason, 'stop_loss');
  assert.equal(r.spinsPlayed, 3);
  assert.equal(r.finalBankroll, 70);
});

test('ende: Gewinnziel', () => {
  const r = one({ end: { winGoal: 20 } }, flatRed(10), [RED, RED]);
  assert.equal(r.endReason, 'win_goal');
  assert.equal(r.spinsPlayed, 2);
});

test('ende: Sicherheitsgrenze ist immer aktiv', () => {
  const r = one({ end: { safety: 50 } }, idle);
  assert.equal(r.endReason, 'safety');
  assert.equal(r.spinsPlayed, 50);
  const cfg = normalizeConfig({ end: { safety: undefined } });
  assert.equal(cfg.end.safety, 1_000_000);
});

test('ende: Pleite abgeschaltet läuft bis zur Sicherheitsgrenze', () => {
  const r = one({ end: { bust: false, safety: 40 } }, flatRed(10), new Array(10).fill(BLACK));
  assert.equal(r.finalBankroll, 0);
  assert.equal(r.endReason, 'safety');
  assert.equal(r.spinsPlayed, 40);
});

test('ende: kombiniert – die erste erfüllte Bedingung zählt', () => {
  // Spinzahl 2 greift vor dem Zielkapital 130.
  let r = one({ end: { target: 130, spins: 2 } }, flatRed(10), [RED, RED, RED]);
  assert.equal(r.endReason, 'spins');
  // Ziel nach 3 Spins vor Spinzahl 10.
  r = one({ end: { target: 130, spins: 10 } }, flatRed(10), [RED, RED, RED]);
  assert.equal(r.endReason, 'target');
  // Gleichzeitig: Stop-Loss vor Spinzahl.
  r = one({ end: { stopLoss: 20, spins: 2 } }, flatRed(10), [BLACK, BLACK]);
  assert.equal(r.endReason, 'stop_loss');
  // Gleichzeitig: Pleite vor Stop-Loss.
  r = one({ end: { stopLoss: 100 } }, flatRed(50), [BLACK, BLACK]);
  assert.equal(r.endReason, 'bust');
  // Gleichzeitig: Ziel vor Gewinnziel.
  r = one({ end: { target: 110, winGoal: 10 } }, flatRed(10), [RED]);
  assert.equal(r.endReason, 'target');
});

test('ende: checkEnd Reihenfolge', () => {
  const end = normalizeConfig({ end: { target: 100, spins: 5, stopLoss: 10, winGoal: 1 } }).end;
  const base = { bankroll: 100, available: 100, startBankroll: 100, spin: 5, minBet: 1, locked: false };
  assert.equal(checkEnd(end, base), 'target');
  assert.equal(checkEnd(end, { ...base, available: 0.5, bankroll: 0.5 }), 'bust');
  assert.equal(checkEnd(end, { ...base, available: 0.5, bankroll: 0.5, locked: true }), 'stop_loss');
  assert.equal(checkEnd(end, { ...base, bankroll: 99, available: 99 }), 'spins');
  assert.equal(checkEnd(end, { ...base, bankroll: 99, available: 99, spin: 4 }), null);
});

test('konfiguration: ungültige Werte werden abgelehnt', () => {
  assert.throws(() => normalizeConfig({ runs: 0 }), /Läufe/);
  assert.throws(() => normalizeConfig({ runs: 1.5 }), /Läufe/);
  assert.throws(() => normalizeConfig({ baseBet: 0 }), /Basiseinsatz/);
  assert.throws(() => normalizeConfig({ limits: { min: 10, max: 5 } }), /Tischmaximum/);
  assert.throws(() => normalizeConfig({ end: { target: -1 } }), /Zielkapital/);
  assert.throws(() => normalizeConfig({ end: { spins: 2.5 } }), /Spinzahl/);
  assert.throws(() => normalizeConfig({ end: { safety: 0 } }), /Sicherheitsgrenze/);
  assert.equal(normalizeConfig({ end: { target: '' } }).end.target, null);
});

test('seed: gleicher Seed ergibt identische Läufe', () => {
  const cfg = { runs: 50, seed: 4242, startBankroll: 200, end: { spins: 200 } };
  const a = runSimulation(cfg, flatRed(10));
  const b = runSimulation(cfg, flatRed(10));
  assert.deepEqual(a.runs.finals, b.runs.finals);
  assert.deepEqual(a.runs.spins, b.runs.spins);
  assert.deepEqual(a.runs.reasons, b.runs.reasons);
  assert.deepEqual(a.logs, b.logs);
  const c = runSimulation({ ...cfg, seed: 4243 }, flatRed(10));
  assert.notEqual(Array.from(a.runs.finals).join(), Array.from(c.runs.finals).join());
});

test('seed: jeder Lauf hat einen eigenen, abgeleiteten Seed', () => {
  const r = runSimulation({ runs: 5, seed: 9, end: { spins: 3 } }, idle);
  for (let i = 0; i < 5; i++) assert.equal(r.runs.seeds[i], deriveSeed(9, i + 1));
  // Einzellauf mit dem Lauf-Seed reproduziert den Lauf aus der Session.
  const single = runOne({ cfg: r.config, strategy: idle, run: 3, seed: r.runs.seeds[2], record: true });
  assert.deepEqual(single.log.map((s) => s.number), r.logs[2].spins.map((s) => s.number));
});

test('debug: vorgegebene Läufe sind markiert und zählen nicht in der Statistik', () => {
  const cfg = { runs: 10, seed: 3, end: { spins: 5 }, forced: { values: [0, 0], scope: 'first' } };
  const r = runSimulation(cfg, flatRed(10));
  assert.equal(r.runs.forcedSpins[0], 2);
  assert.equal(r.runs.forcedSpins[1], 0);
  assert.equal(r.logs[0].mode, 'debug');
  assert.equal(r.logs[1].mode, 'simulation');
  assert.equal(r.logs[0].spins[0].forced, true);
  assert.equal(r.logs[0].spins[0].number, 0);
  assert.equal(r.stats.count, 9);
  assert.equal(r.stats.excludedRuns, 1);
  const all = runSimulation({ ...cfg, forced: { values: [0], scope: 'all', includeInStats: true } }, flatRed(10));
  assert.ok(Array.from(all.runs.forcedSpins).every((v) => v === 1));
  assert.equal(all.stats.count, 10);
  const none = runSimulation({ ...cfg, forced: { values: [0], scope: 'all' } }, flatRed(10));
  assert.equal(none.stats.count, 0);
});

test('strategie: Kontext enthält alle dokumentierten Felder', () => {
  const seen = [];
  const strategy = {
    name: 'Prüfer',
    params: { baseBet: 99, extra: 3 },
    init(ctx) {
      ctx.state.calls = 0;
    },
    nextBets(ctx) {
      seen.push({
        keys: Object.keys(ctx).sort(),
        spin: ctx.spin,
        historyLength: ctx.history.length,
        lastBets: ctx.lastBets.length,
        calls: ctx.state.calls,
        params: ctx.params,
      });
      return [{ type: 'rot', amount: 5 }];
    },
    onResult(ctx, result) {
      ctx.state.calls += 1;
      assert.equal(typeof result.number === 'number' || result.number === '00', true);
      assert.equal(result.bets.length, 1);
      assert.equal(ctx.lastBets.length, 1);
    },
  };
  const r = runSimulation({ runs: 1, seed: 1, baseBet: 7, end: { spins: 3 } }, strategy);
  assert.equal(r.runs.spins[0], 3);
  for (const key of ['bankroll', 'startBankroll', 'spin', 'history', 'limits', 'variant', 'lastBets', 'state']) {
    assert.ok(seen[0].keys.includes(key), `ctx.${key}`);
  }
  assert.deepEqual(seen.map((s) => s.spin), [1, 2, 3]);
  assert.deepEqual(seen.map((s) => s.historyLength), [0, 1, 2]);
  assert.deepEqual(seen.map((s) => s.calls), [0, 1, 2]);
  assert.deepEqual(seen.map((s) => s.lastBets), [0, 1, 1]);
  assert.equal(seen[0].params.baseBet, 7, 'Basiseinsatz aus der Konfiguration');
  assert.equal(seen[0].params.extra, 3);
});

test('strategie: Verlauf in ctx.history ist begrenzt', () => {
  let maxLength = 0;
  runSimulation({ runs: 1, end: { spins: HISTORY_LIMIT + 50 } }, {
    name: 'h',
    nextBets(ctx) {
      maxLength = Math.max(maxLength, ctx.history.length);
      return [];
    },
  });
  assert.equal(maxLength, HISTORY_LIMIT);
});

test('strategie: abgelehnte Wetten stehen als Hinweis im Kontext', () => {
  const hints = [];
  runSimulation({ runs: 1, limits: { min: 1, max: 50 }, end: { spins: 2 } }, {
    name: 'zu hoch',
    nextBets(ctx) {
      hints.push(ctx.rejected.map((r) => r.reason));
      return [{ type: 'rot', amount: 60 }];
    },
  });
  assert.equal(hints[0].length, 0);
  assert.equal(hints[1].length, 1);
  assert.ok(/Tischmaximum/.test(hints[1][0]));
});

test('strategie: jeder Lauf beginnt mit frischem Zustand', () => {
  const factory = () => ({
    name: 'Zähler',
    counter: 0,
    init(ctx) {
      assert.deepEqual(ctx.state, {});
      ctx.state.n = 0;
    },
    nextBets(ctx) {
      this.counter += 1;
      ctx.state.n += 1;
      return [];
    },
    onResult(ctx) {
      assert.equal(ctx.state.n, this.counter);
    },
  });
  const r = runSimulation({ runs: 3, end: { spins: 4 } }, factory);
  assert.deepEqual(Array.from(r.runs.spins), [4, 4, 4]);
});

test('strategie: Fehler werden mit Lauf, Spin und Methode gemeldet', () => {
  const err = assert.throws(() => runSimulation({ runs: 2, end: { spins: 5 } }, {
    name: 'kaputt',
    nextBets(ctx) {
      if (ctx.spin === 3) throw new Error('Absicht');
      return [];
    },
  }));
  assert.ok(err instanceof StrategyError);
  assert.equal(err.method, 'nextBets');
  assert.equal(err.run, 1);
  assert.equal(err.spin, 3);
  assert.ok(/Absicht/.test(err.message));
  const notArray = assert.throws(() => runSimulation({ runs: 1 }, { name: 'x', nextBets: () => null }));
  assert.ok(/Array/.test(notArray.message));
});

test('aufzeichnung: Verlauf für die ersten Läufe mit Obergrenze', () => {
  const r = runSimulation({ runs: 5, end: { spins: 10 }, record: { runs: 3, maxSpins: 25 } }, flatRed(10));
  assert.equal(r.logs.length, 3);
  assert.deepEqual(r.logs.map((l) => l.spins.length), [10, 10, 5]);
  assert.equal(r.logTruncated, true);
  const spin = r.logs[0].spins[0];
  assert.deepEqual(Object.keys(spin).sort(), ['bankroll', 'bets', 'color', 'forced', 'number', 'spin']);
  assert.deepEqual(Object.keys(spin.bets[0]).sort(), ['amount', 'fields', 'payout', 'type']);
});

test('auswertung: Kennzahlen', () => {
  const runs = {
    finals: Float64Array.from([0, 50, 100, 150, 300]),
    spins: Float64Array.from([10, 20, 30, 40, 50]),
    drawdowns: Float64Array.from([100, 60, 20, 10, 5]),
    reasons: Uint8Array.from([0, 2, 2, 2, 1]),
    forcedSpins: Uint32Array.from([0, 0, 0, 0, 0]),
  };
  const s = summarize(runs, { startBankroll: 100 });
  assert.equal(s.count, 5);
  assert.equal(s.mean, 120);
  assert.equal(s.median, 100);
  assert.deepEqual(s.best, { run: 5, value: 300, ties: 1 });
  assert.deepEqual(s.worst, { run: 1, value: 0, ties: 1 });
  assert.equal(s.bustRate, 0.2);
  assert.equal(s.profitRate, 0.4);
  assert.equal(s.meanMaxDrawdown, 39);
  assert.deepEqual(s.maxDrawdown, { run: 1, value: 100 });
  assert.equal(s.endReasons.spins.count, 3);
  assert.close(s.endReasons.spins.share, 0.6);
  assert.equal(s.meanSpins, 30);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  const h = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], { bins: 5 });
  assert.deepEqual(h.bins.map((b) => b.count), [2, 2, 2, 2, 2]);
  assert.equal(h.bins.reduce((a, b) => a + b.count, 0), 10);
  assert.deepEqual(histogram([5, 5, 5]).bins, [{ from: 5, to: 5, count: 3 }]);
  assert.deepEqual(s.outcomes, [{ value: 0, count: 1 }, { value: 50, count: 1 }, { value: 100, count: 1 }, { value: 150, count: 1 }, { value: 300, count: 1 }]);
});

test('auswertung: Histogramm mit runden Klassengrenzen', () => {
  assert.deepEqual([niceStep(0.7), niceStep(1.8), niceStep(2.3), niceStep(4), niceStep(7), niceStep(55), niceStep(230)], [1, 2, 2.5, 5, 10, 100, 250]);
  const values = [0, 0, 0, 12, 480, 990, 1000, 1010, 1640];
  const h = histogram(values, { bins: 16 });
  assert.equal(h.width, 200, 'Klassenbreite: 1640 / 16 = 102,5 → 200');
  assert.deepEqual(h.bins.map((b) => b.from), [0, 200, 400, 600, 800, 1000, 1200, 1400, 1600]);
  assert.equal(h.bins[h.bins.length - 1].to, 1800);
  assert.deepEqual(h.bins.map((b) => b.count), [4, 0, 1, 0, 1, 2, 0, 0, 1]);
  assert.equal(h.bins.reduce((a, b) => a + b.count, 0), values.length);
  // Grenzwert gehört zur oberen Klasse, das Maximum zur letzten
  const edge = histogram([0, 100, 200], { bins: 2 });
  assert.deepEqual(edge.bins.map((b) => [b.from, b.to, b.count]), [[0, 100, 1], [100, 200, 2]]);
});

test('auswertung: wenige Endstände werden einzeln gezählt', () => {
  assert.deepEqual(outcomes([0, 2000, 0, 0, 2000]), [{ value: 0, count: 3 }, { value: 2000, count: 2 }]);
  assert.deepEqual(outcomes([0, 0, 0]), [{ value: 0, count: 3 }]);
  assert.equal(outcomes(Array.from({ length: 13 }, (_, i) => i)), null);
  const runs = {
    finals: Float64Array.from([0, 0, 0]), spins: Float64Array.from([5, 6, 7]), drawdowns: Float64Array.from([100, 100, 100]),
    reasons: Uint8Array.from([0, 0, 0]), forcedSpins: Uint32Array.from([0, 0, 0]),
  };
  const s = summarize(runs, { startBankroll: 100 });
  assert.deepEqual(s.outcomes, [{ value: 0, count: 3 }]);
});

test('auswertung: Zusammenfassung je Lauf', () => {
  const r = runSimulation({ runs: 4, seed: 11, end: { spins: 20 } }, flatRed(10));
  const rows = runSummaries(r);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].run, 1);
  assert.equal(rows[0].spinsPlayed, 20);
  assert.ok(END_REASONS.includes(rows[0].endReason));
  assert.equal(r.totalSpins, 80);
  assert.equal(r.stats.mean, Math.round((rows.reduce((a, x) => a + x.finalBankroll, 0) / 4) * 100) / 100);
});

test('fortschritt: wird gemeldet und endet bei allen Läufen', () => {
  const reports = [];
  let t = 0;
  runSimulation({ runs: 20, end: { spins: 10 } }, idle, {
    onProgress: (p) => reports.push(p),
    progressInterval: 5,
    now: () => (t += 1),
  });
  assert.ok(reports.length >= 2);
  assert.equal(reports[reports.length - 1].runsDone, 20);
  assert.equal(reports[reports.length - 1].totalSpins, 200);
});

test('einzellauf: Verlauf des Kontostands und Nachspielen eines Laufs', () => {
  const cfg = { runs: 20, seed: 77, startBankroll: 200, end: { spins: 150 }, forced: { values: [0, 17], scope: 'first' } };
  const r = runSimulation(cfg, flatRed(10));
  for (const run of [1, 7, 20]) {
    const replay = replayRun(cfg, flatRed(10), run);
    assert.equal(replay.seed, r.runs.seeds[run - 1], `Seed Lauf ${run}`);
    assert.equal(replay.finalBankroll, r.runs.finals[run - 1], `Endkontostand Lauf ${run}`);
    assert.equal(replay.spinsPlayed, r.runs.spins[run - 1], `Spins Lauf ${run}`);
    assert.equal(replay.maxDrawdown, r.runs.drawdowns[run - 1], `Drawdown Lauf ${run}`);
    const t = replay.trace;
    assert.equal(t.bankroll.length, replay.spinsPlayed + 1);
    assert.equal(t.bankroll[0], 200);
    assert.equal(t.bankroll[t.bankroll.length - 1], replay.finalBankroll);
    assert.deepEqual(Array.from(t.bankroll.slice(1, 11)), replay.log.slice(0, 10).map((s) => s.bankroll));
  }
  const first = replayRun(cfg, flatRed(10), 1);
  assert.deepEqual(Array.from(first.trace.numbers.slice(0, 2)), [0, 17]);
  assert.deepEqual(Array.from(first.trace.forced.slice(0, 3)), [1, 1, 0]);
  const us = replayRun({ ...cfg, variant: 'american', forced: { values: ['00'] } }, flatRed(10), 1);
  assert.equal(us.trace.numbers[0], 37, '00 wird als 37 gespeichert');
  const capped = replayRun(cfg, flatRed(10), 2, { traceSpins: 10 });
  assert.equal(capped.trace.bankroll.length, 11);
  assert.equal(capped.trace.truncated, true);
  assert.throws(() => replayRun(cfg, flatRed(10), 21), /Lauf 21/);
});

test('auswertung: Peak und prozentualer Drawdown je Lauf', () => {
  // +10, +10, -10, -10, -10, -10 → Peak 120, Tief 80: Drawdown 40 = 1/3 vom Peak
  const r = runSimulation({ runs: 2, startBankroll: 100, end: { spins: 6 }, forced: { values: [1, 1, 2, 2, 2, 2], scope: 'all' } }, flatRed(10));
  assert.equal(r.runs.peaks[0], 120);
  assert.equal(r.runs.drawdowns[0], 40);
  assert.close(r.runs.drawdownRatios[0], 40 / 120);
  // Pleite: 100 % Rückgang
  const bust = runSimulation({ runs: 1, startBankroll: 30, end: { spins: 10 }, forced: { values: [2, 2, 2], includeInStats: true } }, flatRed(10));
  assert.equal(bust.runs.peaks[0], 30);
  assert.equal(bust.runs.drawdownRatios[0], 1);
  const s = summarize(r.runs, { startBankroll: 100, includeForced: true });
  assert.deepEqual(s.maxPeak, { run: 1, value: 120 });
  assert.equal(s.meanPeak, 120);
});

test('auswertung: Ranglisten und Zählung großer und flacher Peaks und Drawdowns', () => {
  const runs = {
    finals: Float64Array.from([0, 150, 0, 300, 90]),
    peaks: Float64Array.from([180, 160, 100, 320, 250]),
    drawdowns: Float64Array.from([180, 40, 100, 50, 160]),
    drawdownRatios: Float64Array.from([1, 0.25, 1, 50 / 320, 0.64]),
    spins: Float64Array.from([40, 200, 10, 200, 90]),
    reasons: Uint8Array.from([0, 2, 0, 2, 2]),
    forcedSpins: Uint32Array.from([0, 0, 0, 0, 3]),
  };
  const ranked = (order, opts) => rankRuns(runs, order, opts).map((i) => i + 1);
  assert.deepEqual(ranked('run'), [1, 2, 3, 4, 5], 'Laufnummer: alle Läufe');
  assert.deepEqual(ranked('peak'), [4, 1, 2, 3], 'Debug-Lauf 5 fehlt');
  assert.deepEqual(ranked('peak', { includeForced: true }), [4, 5, 1, 2, 3]);
  assert.deepEqual(ranked('final'), [4, 2, 1, 3], 'Gleichstand: kleinere Laufnummer zuerst');
  assert.deepEqual(ranked('finalLow'), [1, 3, 2, 4]);
  assert.deepEqual(ranked('drawdown'), [1, 3, 4, 2]);
  assert.deepEqual(ranked('drawdownPct'), [1, 3, 2, 4]);
  assert.deepEqual(ranked('spins'), [2, 4, 1, 3]);
  assert.throws(() => rankRuns(runs, 'gibtsnicht'), /Sortierung/);
  assert.ok(Object.keys(RANKINGS).includes('peak'));
  // Peaks: groß ab 50 % über 100 → ab 150
  assert.deepEqual(countPeaks(runs, { startBankroll: 100, percent: 50 }), { large: 3, flat: 1, total: 4, limit: 150 });
  assert.deepEqual(countPeaks(runs, { startBankroll: 100, percent: 0 }), { large: 4, flat: 0, total: 4, limit: 100 });
  assert.equal(countPeaks(runs, { startBankroll: 100, percent: 50, includeForced: true }).large, 4);
  // Drawdowns: groß ab 50 % vom Höchststand
  assert.deepEqual(countDrawdowns(runs, { percent: 50 }), { large: 2, flat: 2, total: 4 });
  assert.deepEqual(countDrawdowns(runs, { percent: 25 }), { large: 3, flat: 1, total: 4 });
  const s = summarize(runs, { startBankroll: 100 });
  assert.deepEqual(s.worst, { run: 1, value: 0, ties: 2 }, 'zwei Läufe enden bei 0');
  assert.equal(s.maxSpinsRun, 2);
  assert.deepEqual(s.maxPeak, { run: 4, value: 320 });
});
