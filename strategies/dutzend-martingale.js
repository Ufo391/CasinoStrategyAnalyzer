// Dutzend-Martingale: Martingale auf ein Dutzend (oder eine Kolonne), 2:1.
//
// Nach jedem Fehlschlag wird der Einsatz mit dem Faktor multipliziert (Standard 2, also
// 1, 2, 4, 8, 16 … Einheiten), nach einem Treffer zurück auf 1 Einheit. Weil ein Treffer 2:1
// zahlt, bringt er schon mit Faktor 2 mehr als den Rückstand zurück: nach n Fehlschlägen
// +2^n + 1 Einheiten. Mit Faktor 3 (1, 3, 9, 27 …) noch mehr, aber das Kapital ist schneller weg.
// Null verliert (Sonderregeln gelten nur für einfache Chancen).
//
// Vergleich: dieselbe Wette wie die Dutzend-Progression (1, 1, 2, 3, 4, 6 … = gerade so viel,
// dass ein Treffer +1 Einheit bringt) und wie Trinity (B, B, 3B, 3B, 9B …). Unterschiedlich ist
// nur, wie steil der Einsatz steigt.
//
// Tischmaximum überschritten: neue Serie (der Rückstand wird abgeschrieben). Nicht genug
// Guthaben: den Rest setzen.

/** Dutzend oder Kolonne, je nach Parameter. */
function kindOf(ctx) {
  return ctx.params.kind === 'kolonne' ? 'kolonne' : 'dutzend';
}

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(kindOf(ctx)).min, ctx.limits.total.min ?? 0);
}

export default {
  name: 'Dutzend-Martingale',
  description: 'Ein Dutzend (oder eine Kolonne), nach Fehlschlag mal 2 (oder 3), nach Treffer zurück auf 1 Einheit.',
  params: {
    baseBet: 10,
    kind: 'dutzend',
    field: 2, // welches Dutzend bzw. welche Kolonne (1, 2 oder 3)
    factor: 2, // Erhöhung nach einem Fehlschlag
  },
  paramLabels: {
    kind: 'Wette',
    field: 'Nummer',
    factor: 'Faktor',
  },
  paramHelp: {
    field: 'Welches Dutzend bzw. welche Kolonne (1, 2 oder 3).',
    factor: 'Erhöhung nach einem Fehlschlag: 2 = 1, 2, 4, 8 …; 3 = 1, 3, 9, 27 …',
  },
  paramOptions: {
    kind: ['dutzend', 'kolonne'],
    field: [1, 2, 3],
    factor: [2, 3],
  },

  init(ctx) {
    ctx.state.bet = unitOf(ctx);
  },

  nextBets(ctx) {
    if (ctx.state.bet > ctx.limitFor(kindOf(ctx)).max) ctx.state.bet = unitOf(ctx);
    const field = [1, 2, 3].includes(Number(ctx.params.field)) ? Number(ctx.params.field) : 2;
    return [{ type: kindOf(ctx), fields: [field], amount: Math.min(ctx.state.bet, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets[0];
    if (!outcome) return;
    if (outcome.won) ctx.state.bet = unitOf(ctx);
    else ctx.state.bet = outcome.bet.amount * Math.max(1, Number(ctx.params.factor) || 2);
  },
};
