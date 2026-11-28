import { test, assert } from './harness.js';
import {
  METRICS, expandDimension, countCombinations, buildCandidates, applyCandidate, invalidReason,
  computeMetrics, meetsCondition, conditionValue, rankCandidates, sensitivity, confirmationSeed,
} from '../engine/optimizer.js';
import { runSimulation, normalizeConfig } from '../engine/simulator.js';

const flat = { name: 'Flat Rot', params: { baseBet: 10 }, nextBets: (ctx) => [{ type: 'rot', amount: Math.min(ctx.params.baseBet, ctx.available) }] };

test('optimierung: Wertebereiche und Listen', () => {
  assert.deepEqual(expandDimension({ kind: 'number', min: 5, max: 20, step: 5 }), [5, 10, 15, 20]);
  assert.deepEqual(expandDimension({ kind: 'number', min: 0, max: 1, step: 0.3 }), [0, 0.3, 0.6, 0.9, 1], 'Obergrenze wird ergänzt');
  assert.deepEqual(expandDimension({ kind: 'number', min: 7, max: 7, step: 0 }), [7]);
  assert.deepEqual(expandDimension({ kind: 'list', values: ['a', 'b', 'a'] }), ['a', 'b']);
  assert.throws(() => expandDimension({ kind: 'number', label: 'X', min: 5, max: 1, step: 1 }), /größer als „bis“/);
  assert.throws(() => expandDimension({ kind: 'number', label: 'X', min: 1, max: 5, step: 0 }), /Schritt/);
  assert.throws(() => expandDimension({ kind: 'number', label: 'X', min: 0, max: 10000, step: 1 }), /zu viele/);
  assert.throws(() => expandDimension({ kind: 'list', label: 'X', values: [] }), /mindestens einen Wert/);
  assert.equal(countCombinations([
    { key: 'a', kind: 'number', min: 1, max: 3, step: 1 }, { key: 'b', kind: 'list', values: [true, false] },
  ]), 6);
});

test('optimierung: alle Kombinationen oder Zufallsauswahl', () => {
  const dims = [{ key: 'a', kind: 'number', min: 1, max: 3, step: 1 }, { key: 'b', kind: 'list', values: ['x', 'y'] }];
  const grid = buildCandidates(dims, { budget: 10 });
  assert.equal(grid.grid, true);
  assert.equal(grid.total, 6);
  assert.deepEqual(grid.candidates, [
    { a: 1, b: 'x' }, { a: 1, b: 'y' }, { a: 2, b: 'x' }, { a: 2, b: 'y' }, { a: 3, b: 'x' }, { a: 3, b: 'y' },
  ]);
  const big = [{ key: 'a', kind: 'number', min: 1, max: 100, step: 1 }, { key: 'b', kind: 'number', min: 1, max: 100, step: 1 }];
  const sample = buildCandidates(big, { budget: 50, seed: 3 });
  assert.equal(sample.grid, false);
  assert.equal(sample.total, 10000);
  assert.equal(sample.candidates.length, 50);
  assert.equal(new Set(sample.candidates.map((c) => `${c.a},${c.b}`)).size, 50, 'keine Doppelten');
  assert.deepEqual(buildCandidates(big, { budget: 50, seed: 3 }).candidates, sample.candidates, 'gleicher Seed, gleiche Auswahl');
  assert.notEqual(JSON.stringify(buildCandidates(big, { budget: 50, seed: 4 }).candidates), JSON.stringify(sample.candidates));
  assert.deepEqual(buildCandidates([], { budget: 5 }).candidates, [{}]);
});

test('optimierung: Kandidat auf die Konfiguration anwenden und prüfen', () => {
  const base = normalizeConfig({ startBankroll: 1000, baseBet: 10, limits: { min: 1, max: 1000 }, params: { betType: 'rot' } });
  const c = applyCandidate(base, { 'param.betType': 'schwarz', 'limits.min': 5, 'limits.max': 500, baseBet: 20, variant: 'american', rule: 'la_partage', startBankroll: 2000 });
  assert.equal(c.params.betType, 'schwarz');
  assert.deepEqual([c.limits.min, c.limits.max], [5, 500]);
  assert.equal(c.baseBet, 20);
  assert.equal(c.variant, 'american');
  assert.equal(c.rule, 'la_partage');
  assert.equal(c.startBankroll, 2000);
  assert.equal(base.limits.min, 1, 'Grundlage bleibt unverändert');
  assert.equal(base.params.betType, 'rot');
  assert.throws(() => applyCandidate(base, { foo: 1 }), /Unbekannter Parameter/);
  assert.equal(invalidReason(c), null);
  assert.ok(/unter Tischminimum/.test(invalidReason(applyCandidate(base, { baseBet: 0.5 }))));
  assert.ok(/über Tischmaximum/.test(invalidReason(applyCandidate(base, { baseBet: 2000 }))));
  assert.ok(/Tischminimum über/.test(invalidReason(applyCandidate(base, { 'limits.min': 50, 'limits.max': 20, baseBet: 30 }))));
});

test('optimierung: Kennzahlen aus einer Simulation', () => {
  const r = runSimulation({ runs: 4, startBankroll: 100, end: { spins: 3 }, forced: { values: [1, 1, 2], scope: 'all', includeInStats: true } }, flat);
  // jeder Lauf: +10, +10, −10 → Peak 120, Ende 110, Drawdown 10/120
  const m = computeMetrics(r, { spinMark: 3, peakAmount: 120, finalAmount: 110, drawdownPercent: 10 });
  assert.equal(m.meanSpins, 3);
  assert.equal(m.medianSpins, 3);
  assert.equal(m.spinShare, 1);
  assert.equal(m.meanPeak, 120);
  assert.equal(m.maxPeak, 120);
  assert.close(m.meanPeakGain, 0.2);
  assert.equal(m.peakShare, 1, 'Peak 120 ≥ 120 €');
  assert.equal(m.finalShare, 1, 'Ende 110 ≥ 110 €');
  assert.equal(computeMetrics(r, { finalAmount: 110.01 }).finalShare, 0);
  assert.equal(m.meanFinal, 110);
  assert.close(m.meanProfitPct, 0.1);
  assert.equal(m.profitRate, 1);
  assert.equal(m.bustRate, 0);
  assert.close(m.meanDrawdownPct, 10 / 120);
  assert.equal(m.largeDrawdownShare, 0, '8,3 % < 10 %');
  assert.equal(computeMetrics(r, { peakAmount: 125 }).peakShare, 0);
  for (const key of Object.keys(METRICS)) assert.ok(key in m, `Kennzahl ${key}`);
});

test('optimierung: Bedingungen und Rangliste', () => {
  assert.equal(conditionValue('bustRate', 30), 0.3);
  assert.equal(conditionValue('meanSpins', 30), 30);
  assert.equal(meetsCondition({ bustRate: 0.3 }, { metric: 'bustRate', op: '<=', value: 0.3 }), true);
  assert.equal(meetsCondition({ bustRate: 0.31 }, { metric: 'bustRate', op: '<=', value: 0.3 }), false);
  assert.equal(meetsCondition({ meanSpins: null }, { metric: 'meanSpins', op: '>=', value: 1 }), false);
  const evaluated = [
    { candidate: { x: 1 }, metrics: { meanSpins: 50, bustRate: 0.1 } },
    { candidate: { x: 2 }, metrics: { meanSpins: 90, bustRate: 0.6 } },
    { candidate: { x: 3 }, metrics: { meanSpins: 70, bustRate: 0.2 } },
    { candidate: { x: 4 }, invalid: 'Basiseinsatz unter Tischminimum.', metrics: null },
    { candidate: { x: 5 }, metrics: { meanSpins: 70, bustRate: 0.05 } },
  ];
  const plain = rankCandidates(evaluated, 'meanSpins');
  assert.deepEqual(plain.map((e) => e.candidate.x), [2, 3, 5, 1, 4], 'Gleichstand nach Reihenfolge, ungültige zuletzt');
  assert.deepEqual(plain.map((e) => e.rank), [1, 2, 3, 4, 5]);
  const cond = rankCandidates(evaluated, 'meanSpins', [{ metric: 'bustRate', op: '<=', value: 0.3 }]);
  assert.deepEqual(cond.map((e) => `${e.candidate.x}${e.feasible ? '' : '!'}`), ['3', '5', '1', '2!', '4!']);
  const low = rankCandidates(evaluated, 'bustRate');
  assert.deepEqual(low.map((e) => e.candidate.x), [5, 1, 3, 2, 4], 'Pleite-Quote: kleiner ist besser');
});

test('optimierung: Einfluss je Parameter', () => {
  const dims = [{ key: 'a', kind: 'list', values: [1, 2] }, { key: 'b', kind: 'list', values: ['x', 'y'] }];
  const evaluated = [
    { candidate: { a: 1, b: 'x' }, metrics: { g: 10 } },
    { candidate: { a: 1, b: 'y' }, metrics: { g: 20 } },
    { candidate: { a: 2, b: 'x' }, metrics: { g: 30 } },
    { candidate: { a: 2, b: 'y' }, metrics: { g: 50 } },
    { candidate: { a: 2, b: 'y' }, invalid: 'x', metrics: null },
  ];
  const s = sensitivity(evaluated, dims, 'g');
  assert.deepEqual(s[0].values, [{ value: 1, mean: 15, count: 2 }, { value: 2, mean: 40, count: 2 }]);
  assert.deepEqual(s[1].values, [{ value: 'x', mean: 20, count: 2 }, { value: 'y', mean: 35, count: 2 }]);
});

test('optimierung: durchgerechnetes Beispiel – kleiner Einsatz bringt die meisten Spins', () => {
  const base = normalizeConfig({ runs: 200, seed: 9, startBankroll: 200, limits: { min: 1, max: 1000 }, end: { spins: 300 } });
  const dims = [{ key: 'baseBet', kind: 'number', min: 5, max: 40, step: 5 }];
  const { candidates } = buildCandidates(dims, { budget: 100 });
  const evaluated = candidates.map((candidate) => {
    const config = applyCandidate(base, candidate);
    return { candidate, metrics: computeMetrics(runSimulation(config, flat)) };
  });
  const ranked = rankCandidates(evaluated, 'meanSpins');
  assert.equal(ranked[0].candidate.baseBet, 5);
  assert.equal(ranked[ranked.length - 1].candidate.baseBet, 40);
  const byBust = rankCandidates(evaluated, 'bustRate');
  assert.equal(byBust[0].candidate.baseBet, 5, 'kleinster Einsatz geht am seltensten pleite');
  // gleicher Seed für alle Versuche: die Kugelfolgen sind identisch, nur die Einsätze unterscheiden sich
  const a = runSimulation({ ...applyCandidate(base, { baseBet: 5 }), runs: 1, record: { runs: 1, maxSpins: 20 } }, flat).logs[0].spins.map((s) => s.number);
  const b = runSimulation({ ...applyCandidate(base, { baseBet: 30 }), runs: 1, record: { runs: 1, maxSpins: 20 } }, flat).logs[0].spins.map((s) => s.number);
  assert.deepEqual(a.slice(0, 5), b.slice(0, 5));
  assert.notEqual(confirmationSeed(9), 9);
  assert.equal(confirmationSeed(9), confirmationSeed(9));
});
