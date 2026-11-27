// Allgemeine Trinity-Formel (docs/TRINITY_ALLGEMEIN.md, tools/trinity-allgemein.mjs).
import { test, assert } from './harness.js';
import { compileStrategy } from '../engine/strategy-loader.js';
import { runSimulation } from '../engine/simulator.js';
import { variant, plan, capitalForLevels, coveredMisses, payoutFor } from '../tools/trinity-allgemein.mjs';

const close = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

test('trinity-formel: Bilanzregel – jeder Treffer bringt mindestens g, am Stufenende genau g', () => {
  for (const m of [24, 18, 12, 9, 8, 6, 4, 3, 2, 1]) {
    const k = payoutFor(m);
    for (let r = 1; r < k + 1; r++) {
      for (const e of [0, Math.floor(k + 1 - r + 1e-9)]) {
        const v = variant(k, r, e);
        const rows = plan(v, r + e + 5 * r);
        const min = Math.min(...rows.map((x) => x.result));
        assert.ok(close(min, v.g), `m=${m} r=${r} e=${e}: Minimum ${min} = g ${v.g}`);
        assert.ok(close(v.f, (k + 1) / (k + 1 - r)));
        // Zyklusergebnis = g + f^j (r − Spiel) ab Stufe 1
        rows.filter((x) => x.level > 0).forEach((x) => {
          const play = ((x.n - (r + e) - 1) % r) + 1;
          assert.ok(close(x.result, v.g + v.f ** x.level * (r - play)), `Formel Runde ${x.n}`);
        });
        // Handregel: neue Stufe = (Verluste bisher + g) / (k + 1 − r)
        for (let i = 1; i < rows.length; i++) {
          if (rows[i].level !== rows[i - 1].level) assert.ok(close(rows[i].stake, (rows[i].lossesBefore + v.g) / (k + 1 - r)), 'Handregel');
        }
        // Kapital für die Stufen 0 bis J
        for (let J = 0; J <= 3; J++) {
          const total = rows.filter((x) => x.level <= J).pop().total;
          assert.ok(close(capitalForLevels(v, J), total), `Kapital Stufe ${J}`);
        }
      }
    }
  }
});

test('trinity-formel: Sonderfälle – 1:1 ist Martingale, 2:1 ist Trinity, zwei Dutzende ×3', () => {
  assert.deepEqual(plan(variant(1, 1), 5).map((x) => x.stake), [1, 2, 4, 8, 16], '1:1, g = 1: Martingale');
  assert.deepEqual(plan(variant(2, 2), 7).map((x) => x.stake), [1, 1, 3, 3, 9, 9, 27], '2:1, g = 1: Trinity');
  assert.deepEqual(plan(variant(2, 2, 1), 7).map((x) => x.stake), [1, 1, 1, 3, 3, 9, 9], 'vorsichtig: erste Stufe 3-mal');
  assert.deepEqual(plan(variant(0.5, 1), 4).map((x) => x.stake), [1, 3, 9, 27], 'zwei Dutzende');
  assert.deepEqual(plan(variant(5, 5), 12).map((x) => x.stake), [1, 1, 1, 1, 1, 6, 6, 6, 6, 6, 36, 36], '5:1 rein');
  assert.equal(variant(5, 3).f, 2);
  assert.equal(variant(5, 3).g, 3);
  assert.equal(coveredMisses(variant(2, 2), 100), 8);
  assert.throws(() => variant(2, 3), /zwischen 1 und/);
});

test('trinity-formel: k = 2, g = 1 ergibt genau die Einsätze von strategies/trinity.js', async ({ readText }) => {
  const c = compileStrategy(await readText('strategies/trinity.js'));
  const run = (params) => runSimulation({
    runs: 1, startBankroll: 100000, limits: { min: 1, max: 100000 }, end: { spins: 9 },
    forced: { values: new Array(9).fill(0) }, record: { runs: 1, maxSpins: 100 }, params,
  }, c.factory).logs[0].spins.map((s) => Math.round(s.bets.reduce((a, b) => a + b.amount, 0) * 100) / 100);
  assert.deepEqual(run({}), plan(variant(2, 2), 9).map((x) => x.stake * 10), 'aggressiv');
  assert.deepEqual(run({ cautiousBelowPercent: 1000 }), plan(variant(2, 2, 1), 9).map((x) => x.stake * 10), 'vorsichtig');
});
