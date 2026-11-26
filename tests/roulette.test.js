import { test, assert } from './harness.js';
import { createRoulette, BET_TYPES, RED_NUMBERS, colorOf, outsideNumbers, insideCombinations } from '../engine/games/roulette.js';
import { createRng } from '../engine/rng.js';
import { createForcedQueue } from '../engine/forced.js';
import { createTableSession } from '../engine/session.js';

const EU = createRoulette({ variant: 'european' });
const US = createRoulette({ variant: 'american' });

/** Plays one spin with a forced result through the debug queue. */
function playForced(game, bets, number, startBankroll = 1000) {
  const session = createTableSession({
    game,
    rng: createRng(1),
    startBankroll,
    limits: { min: 1, max: 10000 },
    forced: createForcedQueue([number]),
  });
  return session.play(bets);
}

test('roulette: Felder und Farben', () => {
  assert.equal(EU.numbers.length, 37);
  assert.equal(US.numbers.length, 38);
  assert.ok(US.numbers.includes('00'));
  assert.ok(!EU.numbers.includes('00'));
  assert.equal(RED_NUMBERS.length, 18);
  assert.equal(colorOf(0), 'grün');
  assert.equal(colorOf('00'), 'grün');
  assert.equal(colorOf(1), 'rot');
  assert.equal(colorOf(2), 'schwarz');
  assert.equal(colorOf(36), 'rot');
  assert.equal(colorOf(10), 'schwarz');
  const black = EU.numbers.filter((n) => colorOf(n) === 'schwarz');
  assert.equal(black.length, 18);
});

test('roulette: Anzahl gültiger Felder je Innenwette (wie am echten Tisch)', () => {
  const eu = insideCombinations('european');
  const us = insideCombinations('american');
  assert.equal(eu.plein.length, 37);
  assert.equal(us.plein.length, 38);
  assert.equal(eu.split.length, 57 + 3, 'Split europäisch: 57 + 0/1, 0/2, 0/3');
  assert.equal(us.split.length, 57 + 5, 'Split amerikanisch: 57 + 0/1, 0/2, 00/2, 00/3, 0/00');
  assert.equal(eu.street.length, 12);
  assert.equal(eu.corner.length, 22);
  assert.equal(eu.sixline.length, 11);
  assert.deepEqual(eu.trio, [[0, 1, 2], [0, 2, 3]]);
  assert.deepEqual(us.trio, [[0, 1, 2], [0, '00', 2], ['00', 2, 3]]);
  assert.deepEqual(eu.first_four, [[0, 1, 2, 3]]);
  assert.deepEqual(us.first_four, []);
  assert.deepEqual(eu.basket, []);
  assert.deepEqual(us.basket, [[0, '00', 1, 2, 3]]);
});

test('roulette: Außenwetten decken die richtigen Zahlen ab', () => {
  assert.deepEqual(outsideNumbers('dutzend', 2), Array.from({ length: 12 }, (_, i) => i + 13));
  assert.deepEqual(outsideNumbers('kolonne', 1), [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]);
  assert.deepEqual(outsideNumbers('kolonne', 3), [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36]);
  assert.deepEqual(outsideNumbers('rot', 0), [...RED_NUMBERS]);
  assert.equal(outsideNumbers('manque').length, 18);
  assert.ok(outsideNumbers('passe').every((n) => n >= 19 && n <= 36));
  assert.ok(outsideNumbers('gerade').every((n) => n % 2 === 0));
  assert.ok(outsideNumbers('ungerade').every((n) => n % 2 === 1));
});

// Representative bet, a winning and a losing number for every bet type.
const CASES = [
  { game: EU, bet: { type: 'plein', fields: [17] }, win: 17, lose: 18, payout: 35 },
  { game: US, bet: { type: 'plein', fields: ['00'] }, win: '00', lose: 0, payout: 35 },
  { game: EU, bet: { type: 'plein', fields: [0] }, win: 0, lose: 1, payout: 35 },
  { game: EU, bet: { type: 'split', fields: [17, 18] }, win: 18, lose: 19, payout: 17 },
  { game: EU, bet: { type: 'split', fields: [17, 20] }, win: 20, lose: 18, payout: 17 },
  { game: EU, bet: { type: 'split', fields: [0, 3] }, win: 0, lose: 1, payout: 17 },
  { game: US, bet: { type: 'split', fields: [0, '00'] }, win: '00', lose: 1, payout: 17 },
  { game: EU, bet: { type: 'street', fields: [13, 14, 15] }, win: 14, lose: 16, payout: 11 },
  { game: EU, bet: { type: 'corner', fields: [17, 18, 20, 21] }, win: 21, lose: 19, payout: 8 },
  { game: EU, bet: { type: 'sixline', fields: [31, 32, 33, 34, 35, 36] }, win: 34, lose: 30, payout: 5 },
  { game: EU, bet: { type: 'trio', fields: [0, 2, 3] }, win: 3, lose: 1, payout: 11 },
  { game: US, bet: { type: 'trio', fields: [0, '00', 2] }, win: '00', lose: 3, payout: 11 },
  { game: EU, bet: { type: 'first_four', fields: [0, 1, 2, 3] }, win: 0, lose: 4, payout: 8 },
  { game: US, bet: { type: 'basket', fields: [0, '00', 1, 2, 3] }, win: 2, lose: 4, payout: 6 },
  { game: US, bet: { type: 'five_number', fields: [0, '00', 1, 2, 3] }, win: '00', lose: 36, payout: 6 },
  { game: EU, bet: { type: 'rot' }, win: 1, lose: 2, payout: 1 },
  { game: EU, bet: { type: 'schwarz' }, win: 2, lose: 0, payout: 1 },
  { game: EU, bet: { type: 'gerade' }, win: 36, lose: 35, payout: 1 },
  { game: EU, bet: { type: 'ungerade' }, win: 35, lose: 0, payout: 1 },
  { game: EU, bet: { type: 'manque' }, win: 18, lose: 19, payout: 1 },
  { game: US, bet: { type: 'passe' }, win: 19, lose: '00', payout: 1 },
  { game: EU, bet: { type: 'dutzend', fields: [3] }, win: 25, lose: 24, payout: 2 },
  { game: EU, bet: { type: 'kolonne', fields: [2] }, win: 35, lose: 36, payout: 2 },
];

test('roulette: jede Wettart gewinnt und verliert mit festem Ergebnis', () => {
  for (const c of CASES) {
    const amount = 10;
    const bet = { ...c.bet, amount };
    const label = `${c.game.variant} ${bet.type} ${JSON.stringify(bet.fields ?? [])}`;
    const win = playForced(c.game, [bet], c.win);
    assert.equal(win.forced, true, `${label} forced`);
    assert.equal(win.bets.length, 1, `${label} accepted`);
    assert.equal(win.bets[0].won, true, `${label} gewinnt auf ${c.win}`);
    assert.equal(win.bets[0].payout, amount * c.payout, `${label} Auszahlung`);
    assert.equal(win.bankroll, 1000 + amount * c.payout, `${label} Kontostand nach Gewinn`);
    const lose = playForced(c.game, [bet], c.lose);
    assert.equal(lose.bets[0].won, false, `${label} verliert auf ${c.lose}`);
    assert.equal(lose.bets[0].payout, -amount, `${label} Verlust`);
    assert.equal(lose.bankroll, 1000 - amount, `${label} Kontostand nach Verlust`);
  }
  const covered = new Set(CASES.map((c) => (c.bet.type === 'five_number' ? 'basket' : c.bet.type)));
  for (const t of BET_TYPES) assert.ok(covered.has(t.type), `Testfall für ${t.type} vorhanden`);
});

test('roulette: alle Kombinationen gegen alle Ergebnisse (europäisch und amerikanisch)', () => {
  for (const game of [EU, US]) {
    const combos = insideCombinations(game.variant);
    const all = [];
    for (const [type, list] of Object.entries(combos)) for (const fields of list) all.push({ type, fields, covered: fields });
    for (const type of ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe']) {
      all.push({ type, fields: [], covered: outsideNumbers(type) });
    }
    for (const type of ['dutzend', 'kolonne']) {
      for (const i of [1, 2, 3]) all.push({ type, fields: [i], covered: outsideNumbers(type, i) });
    }
    const multiplier = Object.fromEntries(BET_TYPES.map((t) => [t.type, t.payout]));
    for (const b of all) {
      for (const n of game.numbers) {
        const p = game.payout({ type: b.type, fields: b.fields, amount: 1 }, game.resultFor(n));
        const expected = b.covered.includes(n) ? multiplier[b.type] : -1;
        if (p !== expected) {
          assert.equal(p, expected, `${game.variant} ${b.type} ${b.fields.join(';')} auf ${n}`);
        }
      }
    }
  }
});

test('roulette: Hausvorteil exakt (europäisch 1/37, amerikanisch 2/38, Basket 3/38)', () => {
  for (const game of [EU, US]) {
    const combos = insideCombinations(game.variant);
    for (const [type, list] of Object.entries(combos)) {
      for (const fields of list) {
        let sum = 0;
        for (const n of game.numbers) sum += game.payout({ type, fields, amount: 1 }, game.resultFor(n));
        const expected = game.variant === 'european' ? -1 : type === 'basket' ? -3 : -2;
        assert.equal(sum, expected, `${game.variant} ${type} ${fields.join(';')}`);
      }
    }
    for (const type of ['rot', 'dutzend']) {
      let sum = 0;
      for (const n of game.numbers) sum += game.payout({ type, fields: [1], amount: 1 }, game.resultFor(n));
      assert.equal(sum, game.variant === 'european' ? -1 : -2, `${game.variant} ${type}`);
    }
  }
});

test('roulette: ungültige Wetten werden abgelehnt', () => {
  const invalid = [
    [EU, { type: 'split', fields: [1, 5], amount: 1 }],
    [EU, { type: 'split', fields: [3, 4], amount: 1 }],
    [EU, { type: 'split', fields: [17, 17], amount: 1 }],
    [EU, { type: 'street', fields: [2, 3, 4], amount: 1 }],
    [EU, { type: 'corner', fields: [3, 4, 6, 7], amount: 1 }],
    [EU, { type: 'sixline', fields: [2, 3, 4, 5, 6, 7], amount: 1 }],
    [EU, { type: 'plein', fields: ['00'], amount: 1 }],
    [EU, { type: 'plein', fields: [37], amount: 1 }],
    [EU, { type: 'plein', fields: [], amount: 1 }],
    [EU, { type: 'trio', fields: [0, 1, 3], amount: 1 }],
    [US, { type: 'trio', fields: [0, 2, 3], amount: 1 }],
    [US, { type: 'split', fields: [0, 3], amount: 1 }],
    [US, { type: 'first_four', fields: [0, 1, 2, 3], amount: 1 }],
    [EU, { type: 'basket', fields: [0, 1, 2, 3], amount: 1 }],
    [EU, { type: 'dutzend', fields: [4], amount: 1 }],
    [EU, { type: 'kolonne', fields: [], amount: 1 }],
    [EU, { type: 'rot', amount: 0 }],
    [EU, { type: 'rot', amount: -5 }],
    [EU, { type: 'rot', amount: '10' }],
    [EU, { type: 'farbe', amount: 1 }],
    [EU, null],
  ];
  for (const [game, bet] of invalid) {
    const r = game.validateBet(bet);
    assert.equal(r.ok, false, `${game.variant} ${JSON.stringify(bet)} muss ungültig sein`);
    assert.ok(typeof r.error === 'string' && r.error.length > 0, 'Fehlermeldung vorhanden');
  }
  assert.ok(/europäischen/.test(US.validateBet({ type: 'first_four', fields: [0, 1, 2, 3], amount: 1 }).error));
});

test('roulette: Feld-Formate werden normalisiert', () => {
  assert.deepEqual(EU.validateBet({ type: 'plein', fields: 17, amount: 5 }).bet, { type: 'plein', fields: [17], amount: 5 });
  assert.deepEqual(EU.validateBet({ type: 'split', fields: ['18', '17'], amount: 5 }).bet.fields, [17, 18]);
  assert.deepEqual(US.validateBet({ type: 'Five_Number', fields: [3, 2, 1, '00', 0], amount: 5 }).bet, {
    type: 'basket', fields: [0, '00', 1, 2, 3], amount: 5,
  });
  assert.deepEqual(EU.validateBet({ type: 'dutzend', fields: '2', amount: 5 }).bet.fields, [2]);
  assert.deepEqual(EU.validateBet({ type: 'rot', fields: [1, 2], amount: 5 }).bet.fields, []);
});

test('roulette: parseNumber', () => {
  assert.equal(EU.parseNumber('7'), 7);
  assert.equal(EU.parseNumber('07'), 7);
  assert.equal(EU.parseNumber('0'), 0);
  assert.equal(EU.parseNumber('00'), null);
  assert.equal(US.parseNumber('00'), '00');
  assert.equal(EU.parseNumber('37'), null);
  assert.equal(EU.parseNumber('-1'), null);
  assert.equal(EU.parseNumber('1.5'), null);
  assert.equal(EU.parseNumber(36), 36);
});

test('roulette: payout() gibt Gewinn ohne Einsatz zurück (Plein 10 → 350)', () => {
  assert.equal(EU.payout({ type: 'plein', fields: [17], amount: 10 }, EU.resultFor(17)), 350);
  assert.equal(EU.payout({ type: 'plein', fields: [17], amount: 10 }, EU.resultFor(16)), -10);
  assert.throws(() => EU.payout({ type: 'plein', fields: ['00'], amount: 10 }, EU.resultFor(0)));
});

test('roulette: Spin zieht nur gültige Zahlen, 00 nur amerikanisch', () => {
  const rng = createRng(5);
  const seenEu = new Set();
  const seenUs = new Set();
  for (let i = 0; i < 5000; i++) {
    const r = EU.spin(rng);
    assert.ok(EU.isValidNumber(r.number));
    assert.equal(r.color, colorOf(r.number));
    seenEu.add(r.number);
    seenUs.add(US.spin(rng).number);
  }
  assert.equal(seenEu.size, 37);
  assert.equal(seenUs.size, 38);
  assert.ok(seenUs.has('00'));
});

test('roulette: La Partage halbiert einfache Chancen bei 0 und 00', () => {
  const eu = createRoulette({ variant: 'european', rule: 'la_partage' });
  const us = createRoulette({ variant: 'american', rule: 'la_partage' });
  for (const type of ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe']) {
    const r = playForced(eu, [{ type, amount: 10 }], 0);
    assert.equal(r.bets[0].payout, -5, `${type} auf 0`);
    assert.equal(r.bets[0].status, 'half');
    assert.equal(r.bankroll, 995);
  }
  assert.equal(playForced(us, [{ type: 'rot', amount: 10 }], '00').bets[0].payout, -5);
  assert.equal(playForced(eu, [{ type: 'rot', amount: 10 }], 2).bets[0].payout, -10, 'normaler Verlust');
  assert.equal(playForced(eu, [{ type: 'dutzend', fields: [1], amount: 10 }], 0).bets[0].payout, -10, 'Dutzend ohne Partage');
  assert.equal(playForced(eu, [{ type: 'plein', fields: [0], amount: 10 }], 0).bets[0].payout, 350);
  assert.equal(playForced(eu, [{ type: 'rot', amount: 5 }], 0).bets[0].payout, -2.5);
});

test('roulette: En Prison (klassisch) – Einsatz gefangen, dann zurück oder verloren', () => {
  const game = createRoulette({ variant: 'european', rule: 'en_prison' });
  const make = (forced) => createTableSession({
    game, rng: createRng(1), startBankroll: 100, limits: { min: 1, max: 100 }, forced: createForcedQueue(forced),
  });

  // 0, danach Rot: Einsatz kommt ohne Abzug zurück, kein Gewinn.
  let s = make([0, 1]);
  let r = s.play([{ type: 'rot', amount: 10 }]);
  assert.equal(r.bets[0].status, 'imprisoned');
  assert.equal(r.bets[0].payout, 0);
  assert.equal(r.bankroll, 100);
  assert.equal(s.available(), 90, 'gefangener Einsatz ist gesperrt');
  assert.deepEqual(s.imprisoned(), [{ type: 'rot', fields: [], amount: 10 }]);
  r = s.play([]);
  assert.equal(r.bets.length, 1);
  assert.deepEqual(r.bets[0].bet, { type: 'en_prison', fields: ['rot'], amount: 10 });
  assert.equal(r.bets[0].status, 'released');
  assert.equal(r.bets[0].payout, 0);
  assert.equal(r.bankroll, 100);
  assert.equal(s.available(), 100);

  // 0, danach Schwarz: Einsatz verloren.
  s = make([0, 2]);
  s.play([{ type: 'rot', amount: 10 }]);
  r = s.play([]);
  assert.equal(r.bets[0].status, 'lost');
  assert.equal(r.bankroll, 90);

  // 0, danach wieder 0: Einsatz verloren.
  s = make([0, 0]);
  s.play([{ type: 'rot', amount: 10 }]);
  r = s.play([]);
  assert.equal(r.bets[0].status, 'lost');
  assert.equal(r.bankroll, 90);
  assert.deepEqual(s.imprisoned(), []);

  // Gefangener Einsatz und neue Wette im selben Spin.
  s = make([0, 1]);
  s.play([{ type: 'rot', amount: 10 }]);
  r = s.play([{ type: 'rot', amount: 10 }]);
  assert.equal(r.bets.length, 2);
  assert.equal(r.payout, 10);
  assert.equal(r.bankroll, 110);

  // Innenwetten sind nicht betroffen.
  s = make([0]);
  r = s.play([{ type: 'plein', fields: [5], amount: 10 }]);
  assert.equal(r.bets[0].status, 'lost');
});

test('roulette: describeBet', () => {
  assert.equal(EU.describeBet({ type: 'split', fields: [18, 17] }), 'Split 17/18');
  assert.equal(EU.describeBet({ type: 'dutzend', fields: [2] }), 'Dutzend 2 (13–24)');
  assert.equal(EU.describeBet({ type: 'kolonne', fields: [3] }), 'Kolonne 3');
  assert.equal(EU.describeBet({ type: 'rot', fields: [] }), 'Rot');
  assert.equal(US.describeBet({ type: 'basket', fields: [0, '00', 1, 2, 3] }), 'Basket 0/00/1/2/3');
});
