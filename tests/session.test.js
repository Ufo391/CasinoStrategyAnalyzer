import { test, assert } from './harness.js';
import { createRoulette } from '../engine/games/roulette.js';
import { createRng } from '../engine/rng.js';
import { createForcedQueue, parseForcedInput } from '../engine/forced.js';
import { createTableSession } from '../engine/session.js';

const EU = createRoulette({ variant: 'european' });
const US = createRoulette({ variant: 'american' });

function session({ game = EU, bankroll = 100, min = 5, max = 50, forced = [], seed = 1 } = {}) {
  return createTableSession({
    game, rng: createRng(seed), startBankroll: bankroll, limits: { min, max }, forced: createForcedQueue(forced),
  });
}

test('session: Tischlimit und Guthaben werden geprüft', () => {
  const s = session({ bankroll: 100, min: 5, max: 50 });
  const r = s.play([
    { type: 'rot', amount: 4 },
    { type: 'rot', amount: 51 },
    { type: 'schwarz', amount: 50 },
    { type: 'gerade', amount: 40 },
    { type: 'ungerade', amount: 20 },
    { type: 'plein', fields: [99], amount: 5 },
  ]);
  assert.equal(r.bets.length, 2, 'nur zwei Wetten angenommen');
  assert.deepEqual(r.bets.map((o) => o.bet.type), ['schwarz', 'gerade']);
  assert.equal(r.rejected.length, 4);
  assert.ok(/Tischminimum/.test(r.rejected[0].reason));
  assert.ok(/Tischmaximum/.test(r.rejected[1].reason));
  assert.ok(/Guthaben/.test(r.rejected[2].reason));
  assert.ok(/Ungültige Zahl/.test(r.rejected[3].reason));
  assert.equal(r.stake, 90);
});

test('session: mehrere Wetten pro Spin werden einzeln abgerechnet', () => {
  const s = session({ bankroll: 1000, min: 1, max: 100, forced: [17] });
  const r = s.play([
    { type: 'plein', fields: [17], amount: 10 },
    { type: 'split', fields: [17, 18], amount: 10 },
    { type: 'rot', amount: 10 },
    { type: 'schwarz', amount: 10 },
    { type: 'dutzend', fields: [2], amount: 10 },
  ]);
  assert.deepEqual(r.bets.map((o) => o.payout), [350, 170, -10, 10, 20]);
  assert.equal(r.payout, 540);
  assert.equal(r.bankroll, 1540);
});

test('session: festes Ergebnis gilt nur für einen Spin, Zufall läuft unverändert weiter', () => {
  const plain = session({ seed: 77 });
  const forced = session({ seed: 77, forced: [31] });
  const a = [];
  const b = [];
  for (let i = 0; i < 20; i++) {
    a.push(plain.play([]));
    b.push(forced.play([]));
  }
  assert.equal(b[0].number, 31);
  assert.equal(b[0].forced, true);
  assert.equal(b[1].forced, false);
  assert.equal(forced.forcedSpins, 1);
  for (let i = 1; i < 20; i++) assert.equal(b[i].number, a[i].number, `Spin ${i + 1} gleich`);
});

test('session: Warteschlange [31, 0, 00] im amerikanischen Spiel', () => {
  const { values, errors } = parseForcedInput('[31, 0, 00]', US.parseNumber);
  assert.deepEqual(values, [31, 0, '00']);
  assert.deepEqual(errors, []);
  const s = session({ game: US, forced: values });
  assert.deepEqual([s.play([]).number, s.play([]).number, s.play([]).number], [31, 0, '00']);
  assert.equal(s.play([]).forced, false);
});

test('session: ungültige Debug-Werte werden abgelehnt (37 und 00 bei europäisch)', () => {
  const { values, errors } = parseForcedInput('31; 37, 00 x 5', EU.parseNumber);
  assert.deepEqual(values, [31, 5]);
  assert.deepEqual(errors, ['37', '00', 'x']);
  const s = session({ forced: ['00'] });
  assert.throws(() => s.play([]), /00/);
});

test('session: Drawdown vom zwischenzeitlichen Höchststand', () => {
  // +10, +10, -10, -10, -10, +10 → Höchststand 120, Tiefpunkt 90 → Drawdown 30
  const s = session({ bankroll: 100, min: 1, max: 100, forced: [1, 1, 2, 2, 2, 1] });
  for (let i = 0; i < 6; i++) s.play([{ type: 'rot', amount: 10 }]);
  assert.equal(s.peak, 120);
  assert.equal(s.maxDrawdown, 30);
  assert.equal(s.bankroll, 100);
  assert.equal(s.spin, 6);
});

test('session: Wetten müssen ein Array sein', () => {
  const s = session();
  assert.throws(() => s.play({ type: 'rot', amount: 10 }), /Array/);
});

test('session: ungültiges Tischlimit', () => {
  assert.throws(() => session({ min: 0 }), /Tischlimit/);
  assert.throws(() => session({ min: 10, max: 5 }), /Tischlimit/);
});
