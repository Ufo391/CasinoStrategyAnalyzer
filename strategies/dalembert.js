// D'Alembert: nach Verlust eine Einheit mehr, nach Gewinn eine Einheit weniger.
// Eine Einheit ist der Basiseinsatz. Der Einsatz fällt nie unter den Basiseinsatz.
export default {
  name: "D'Alembert",
  description: 'Nach Verlust +1 Einheit, nach Gewinn −1 Einheit (Einheit = Basiseinsatz).',
  params: {
    baseBet: 10,
    betType: 'rot',
  },
  paramLabels: {
    betType: 'Einfache Chance',
  },

  init(ctx) {
    ctx.state.units = 1;
  },

  nextBets(ctx) {
    let amount = ctx.state.units * ctx.params.baseBet;
    if (amount > ctx.limits.max) {
      ctx.state.units = 1;
      amount = ctx.params.baseBet;
    }
    return [{ type: ctx.params.betType, amount: Math.min(amount, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    if (outcome.won) ctx.state.units = Math.max(1, ctx.state.units - 1);
    else ctx.state.units += 1;
  },
};
