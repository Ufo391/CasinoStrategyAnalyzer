// D'Alembert: nach Verlust eine Einheit mehr, nach Gewinn eine Einheit weniger.
// Eine Einheit ist der Basiseinsatz. Der Einsatz fällt nie unter den Basiseinsatz.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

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
    let amount = ctx.state.units * unitOf(ctx);
    if (amount > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.units = 1;
      amount = unitOf(ctx);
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
