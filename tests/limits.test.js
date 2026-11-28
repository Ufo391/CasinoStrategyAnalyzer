import { test, assert } from './harness.js';
import { createRoulette } from '../engine/games/roulette.js';
import { createRng } from '../engine/rng.js';
import { createForcedQueue } from '../engine/forced.js';
import { createTableSession } from '../engine/session.js';
import { runOne, normalizeConfig } from '../engine/simulator.js';
import {
  normalizeLimits, limitForPayout, betRange, smallestStake, minimumAlone, describeLimits, hasExtraLimits,
  groupsFor, LIMIT_GROUPS, LIMIT_TEMPLATES,
} from '../engine/limits.js';

const EU = createRoulette({ variant: 'european' });
const US = createRoulette({ variant: 'american' });

/** Typischer Tisch: innen ab 1, außen ab 5, Plein bis 100, 1:1 bis 3.000. */
const TABLE = {
  min: 1, max: 3000,
  types: { 35: { min: null, max: 100 }, 2: { min: 5, max: null }, 1: { min: 5, max: null } },
  total: { min: null, max: null },
};

function session({ game = EU, bankroll = 1000, limits = TABLE, forced = [] } = {}) {
  return createTableSession({ game, rng: createRng(1), startBankroll: bankroll, limits, forced: createForcedQueue(forced) });
}

test('limits: alte Form { min, max } bleibt gültig und unverändert wirksam', () => {
  const l = normalizeLimits({ min: 1, max: 1000 });
  assert.deepEqual(l, { min: 1, max: 1000, types: {}, total: { min: null, max: null } });
  assert.equal(hasExtraLimits(l), false);
  for (const g of LIMIT_GROUPS) assert.deepEqual(limitForPayout(l, g.payout), { min: 1, max: 1000 });
  assert.equal(smallestStake(l), 1);
  assert.equal(describeLimits(l), '1–1.000');
});

test('limits: Feldtyp übernimmt fehlende Werte vom Standard, leere Einträge fallen weg', () => {
  const l = normalizeLimits({ ...TABLE, types: { ...TABLE.types, 17: { min: '', max: null } } });
  assert.deepEqual(Object.keys(l.types).sort(), ['1', '2', '35']);
  assert.deepEqual(limitForPayout(l, 35), { min: 1, max: 100 });
  assert.deepEqual(limitForPayout(l, 17), { min: 1, max: 3000 });
  assert.deepEqual(limitForPayout(l, 1), { min: 5, max: 3000 });
  assert.equal(hasExtraLimits(l), true);
  assert.equal(describeLimits(l), '1–3.000 · 35:1 bis 100 · 2:1 ab 5 · 1:1 ab 5');
});

test('limits: ungültige Angaben werden mit Feldtyp gemeldet', () => {
  assert.throws(() => normalizeLimits({ min: 0, max: 10 }), /Tischminimum/);
  assert.throws(() => normalizeLimits({ min: 1, max: 100, types: { 1: { min: 200, max: null } } }), /1:1.*Minimum 200.*Maximum 100/);
  assert.throws(() => normalizeLimits({ min: 1, max: 100, types: { 1: { min: -1 } } }), /Minimum 1:1 muss größer 0/);
  assert.throws(() => normalizeLimits({ min: 1, max: 100, types: { 3: { min: 1 } } }), /Unbekannter Feldtyp/);
  assert.throws(() => normalizeLimits({ min: 1, max: 100, total: { min: 50, max: 20 } }), /Mindest-Gesamteinsatz 50/);
  assert.throws(() => normalizeLimits({ min: 5, max: 100, total: { max: 2 } }), /unter jedem Mindesteinsatz/);
});

test('limits: Gesamtmaximum begrenzt die Einzelwette, Gesamtminimum den kleinsten Einsatz', () => {
  const l = normalizeLimits({ ...TABLE, total: { min: 10, max: 2000 } });
  assert.deepEqual(betRange(l, 1), { min: 5, max: 2000 }, '1:1 höchstens Gesamtmaximum');
  assert.deepEqual(betRange(l, 35), { min: 1, max: 100 });
  assert.equal(minimumAlone(l, 35), 10, 'allein muss auch ein Plein den Mindest-Gesamteinsatz erreichen');
  assert.equal(smallestStake(l), 10);
  assert.equal(smallestStake(normalizeLimits(TABLE)), 1);
});

test('limits: Basket (6:1) gibt es nur amerikanisch', () => {
  assert.ok(groupsFor('american').some((g) => g.key === '6'));
  assert.ok(!groupsFor('european').some((g) => g.key === '6'));
  // Nur Basket hat ein kleineres Minimum: zählt europäisch nicht als kleinster Einsatz.
  const l = normalizeLimits({ min: 5, max: 100, types: { 6: { min: 1, max: null } } });
  assert.equal(smallestStake(l, 'european'), 5);
  assert.equal(smallestStake(l, 'american'), 1);
});

test('limits: Vorlagen sind gültig und unterscheiden sich', () => {
  assert.equal(LIMIT_TEMPLATES.length, 3);
  for (const t of LIMIT_TEMPLATES) {
    assert.ok(hasExtraLimits(t.limits), t.name);
    assert.ok(t.note.length > 10);
    // Höchstgewinn je Wette steigt nicht mit der Auszahlung: Plein-Maximum × 35 ≤ 1:1-Maximum × 2 usw. ist
    // nicht verlangt, aber das Maximum muss mit weniger Auszahlung wachsen.
    const max = (p) => limitForPayout(t.limits, p).max;
    assert.ok(max(35) < max(17) && max(17) < max(11) && max(11) < max(8) && max(5) < max(2) && max(2) <= max(1), t.name);
  }
  const vegas = LIMIT_TEMPLATES.find((t) => t.name.startsWith('Las-Vegas'));
  assert.equal(vegas.limits.total.min, 10);
});

test('session: Limits je Feldtyp – Plein bis 100, außen ab 5', () => {
  const s = session();
  const r = s.play([
    { type: 'plein', fields: [17], amount: 150 },
    { type: 'plein', fields: [17], amount: 100 },
    { type: 'rot', amount: 2 },
    { type: 'rot', amount: 5 },
    { type: 'street', fields: [1, 2, 3], amount: 1 },
    { type: 'dutzend', fields: [1], amount: 4 },
  ]);
  assert.deepEqual(r.bets.map((o) => `${o.bet.type}:${o.bet.amount}`), ['plein:100', 'rot:5', 'street:1']);
  assert.deepEqual(r.rejected.map((x) => x.code), ['above_max', 'below_min', 'below_min']);
  assert.ok(/Tischmaximum 100 für Plein \(35:1\)/.test(r.rejected[0].reason), r.rejected[0].reason);
  assert.ok(/Tischminimum 5 für Rot \(1:1\)/.test(r.rejected[1].reason), r.rejected[1].reason);
  assert.equal(r.stake, 106);
});

test('session: höchster Gesamteinsatz je Spin – Wetten in Reihenfolge, die überzählige wird abgelehnt', () => {
  const s = session({ limits: { ...TABLE, total: { min: null, max: 50 } } });
  const r = s.play([
    { type: 'rot', amount: 30 },
    { type: 'schwarz', amount: 30 },
    { type: 'plein', fields: [0], amount: 20 },
  ]);
  assert.deepEqual(r.bets.map((o) => o.bet.type), ['rot', 'plein']);
  assert.equal(r.rejected[0].code, 'total_max');
  assert.ok(/50 je Spin/.test(r.rejected[0].reason));
  assert.equal(r.stake, 50);
});

test('session: Mindest-Gesamteinsatz – zu wenig auf dem Tisch, alle Wetten abgelehnt', () => {
  const s = session({ limits: { ...TABLE, total: { min: 10, max: null } } });
  const low = s.play([{ type: 'plein', fields: [1], amount: 3 }, { type: 'plein', fields: [2], amount: 3 }]);
  assert.equal(low.bets.length, 0);
  assert.deepEqual(low.rejected.map((x) => x.code), ['total_min', 'total_min']);
  assert.equal(low.stake, 0);
  assert.equal(low.bankroll, 1000, 'nichts gesetzt, nichts verloren');
  const ok = s.play([{ type: 'plein', fields: [1], amount: 5 }, { type: 'plein', fields: [2], amount: 5 }]);
  assert.equal(ok.bets.length, 2);
  assert.equal(ok.stake, 10);
});

test('session: kleinster Einsatz und „kann nicht mehr setzen“', () => {
  const s = session({ bankroll: 3 });
  assert.equal(s.minStake, 1, 'innen ab 1');
  const want = s.checkBets([{ type: 'rot', amount: 3 }]);
  assert.ok(s.cannotAfford(want), '3 reichen nicht für Rot ab 5');
  assert.ok(!s.cannotAfford(s.checkBets([{ type: 'plein', fields: [1], amount: 0.5 }])), 'Plein ab 1 wäre bezahlbar');
  assert.ok(!s.cannotAfford(s.checkBets([{ type: 'plein', fields: [1], amount: 1 }])), 'angenommen');
  const rich = session({ bankroll: 1000 });
  assert.ok(!rich.cannotAfford(rich.checkBets([{ type: 'rot', amount: 2 }])), 'zu kleiner Einsatz bei genug Geld ist nicht pleite');
  const us = session({ game: US, limits: { min: 5, max: 100, types: { 6: { min: 1, max: null } } }, bankroll: 2 });
  assert.equal(us.minStake, 1);
});

test('simulation: Strategie, deren Minimum nicht mehr bezahlbar ist, endet pleite statt endlos auszusetzen', () => {
  const cfg = normalizeConfig({ startBankroll: 12, baseBet: 5, limits: TABLE, end: { bust: true, safety: 10_000 } });
  const martingale = {
    name: 'M',
    init(ctx) { ctx.state.bet = 5; },
    nextBets(ctx) { return [{ type: 'rot', amount: Math.min(ctx.state.bet, ctx.available) }]; },
    onResult(ctx, r) { ctx.state.bet = r.payout > 0 ? 5 : ctx.state.bet * 2; },
  };
  const r = runOne({ cfg, strategy: martingale, seed: 3 });
  assert.equal(r.endReason, 'bust');
  assert.ok(r.finalBankroll < 5, `Rest ${r.finalBankroll} unter dem 1:1-Minimum`);
  assert.ok(r.spinsPlayed < 100);
});

test('simulation: ctx.limitFor liefert die Grenzen je Wettart', () => {
  const cfg = normalizeConfig({ runs: 1, limits: { ...TABLE, total: { min: null, max: 2000 } }, end: { spins: 1 } });
  let seen = null;
  runOne({
    cfg,
    seed: 1,
    strategy: {
      name: 'L',
      nextBets(ctx) {
        seen = {
          rot: ctx.limitFor('rot'), plein: ctx.limitFor('plein'), dutzend: ctx.limitFor({ type: 'dutzend', fields: [1] }),
          total: ctx.limits.total, standard: [ctx.limits.min, ctx.limits.max], frozen: Object.isFrozen(ctx.limits.types),
        };
        return [];
      },
    },
  });
  assert.deepEqual(seen.rot, { min: 5, max: 2000 });
  assert.deepEqual(seen.plein, { min: 1, max: 100 });
  assert.deepEqual(seen.dutzend, { min: 5, max: 2000 });
  assert.deepEqual(seen.total, { min: null, max: 2000 });
  assert.deepEqual(seen.standard, [1, 3000]);
  assert.ok(seen.frozen);
});
