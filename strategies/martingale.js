// Martingale: nach jedem Verlust den Einsatz verdoppeln, nach einem Gewinn zurück zum Basiseinsatz.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: 'Martingale',
  description: 'Verdoppelt nach Verlust, nach Gewinn zurück zum Basiseinsatz. Über dem Tischmaximum beginnt die Reihe neu.',
  params: {
    baseBet: 10,
    betType: 'rot',
  },
  paramLabels: {
    betType: 'Einfache Chance',
  },

  init(ctx) {
    ctx.state.bet = unitOf(ctx);
  },

  nextBets(ctx) {
    // Tischmaximum überschritten: Progression abbrechen und neu beginnen.
    if (ctx.state.bet > ctx.limitFor(ctx.params.betType).max) ctx.state.bet = unitOf(ctx);
    // Nicht genug Guthaben: den Rest setzen.
    const amount = Math.min(ctx.state.bet, ctx.available);
    return [{ type: ctx.params.betType, amount }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome) return;
    if (outcome.won) ctx.state.bet = unitOf(ctx);
    else if (outcome.status !== 'imprisoned') ctx.state.bet = outcome.bet.amount * 2;
  },
};
