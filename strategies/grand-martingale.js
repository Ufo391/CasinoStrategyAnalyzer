// Grand Martingale: wie Martingale, aber nach Verlust verdoppeln und eine Einheit dazu.
//
// Einfache Chance (betType). Einsätze nach Verlusten: 1, 3, 7, 15, 31 … Einheiten. Ein Gewinn
// bringt so nicht nur +1 Einheit wie beim Martingale, sondern +1 Einheit je gespielter Runde
// der Serie. Nach einem Gewinn zurück auf 1 Einheit.
//
// Tischmaximum überschritten: neue Serie. Nicht genug Guthaben: den Rest setzen.
// La Partage (halber Verlust) zählt als Verlust. En Prison: ein gefangener Einsatz zählt weder
// als Gewinn noch als Verlust.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: 'Grand Martingale',
  description: 'Nach Verlust verdoppeln plus eine Einheit (1, 3, 7, 15 …), nach Gewinn zurück zum Basiseinsatz.',
  params: {
    baseBet: 10,
    betType: 'rot',
  },
  paramLabels: {
    betType: 'Einfache Chance',
  },
  paramOptions: {
    betType: ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'],
  },

  init(ctx) {
    ctx.state.bet = unitOf(ctx);
  },

  nextBets(ctx) {
    if (ctx.state.bet > ctx.limitFor(ctx.params.betType).max) ctx.state.bet = unitOf(ctx);
    return [{ type: ctx.params.betType, amount: Math.min(ctx.state.bet, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    if (outcome.won) ctx.state.bet = unitOf(ctx);
    else ctx.state.bet = outcome.bet.amount * 2 + unitOf(ctx);
  },
};
