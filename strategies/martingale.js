// Martingale: nach jedem Verlust den Einsatz verdoppeln, nach einem Gewinn zurück zum Basiseinsatz.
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
    ctx.state.bet = ctx.params.baseBet;
  },

  nextBets(ctx) {
    // Tischmaximum überschritten: Progression abbrechen und neu beginnen.
    if (ctx.state.bet > ctx.limits.max) ctx.state.bet = ctx.params.baseBet;
    // Nicht genug Guthaben: den Rest setzen.
    const amount = Math.min(ctx.state.bet, ctx.available);
    return [{ type: ctx.params.betType, amount }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome) return;
    if (outcome.won) ctx.state.bet = ctx.params.baseBet;
    else if (outcome.status !== 'imprisoned') ctx.state.bet = outcome.bet.amount * 2;
  },
};
