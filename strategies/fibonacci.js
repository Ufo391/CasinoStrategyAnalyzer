// Fibonacci: Einsatz folgt der Reihe 1, 1, 2, 3, 5, 8, ... (mal Basiseinsatz).
// Nach Verlust einen Schritt vor, nach Gewinn zwei Schritte zurück.
export default {
  name: 'Fibonacci',
  description: 'Einsatz nach Fibonacci-Folge: nach Verlust einen Schritt vor, nach Gewinn zwei zurück.',
  params: {
    baseBet: 10,
    betType: 'rot',
  },
  paramLabels: {
    betType: 'Einfache Chance',
  },

  init(ctx) {
    ctx.state.sequence = [1, 1];
    ctx.state.step = 0;
  },

  nextBets(ctx) {
    const seq = ctx.state.sequence;
    while (seq.length <= ctx.state.step) seq.push(seq[seq.length - 1] + seq[seq.length - 2]);
    let amount = seq[ctx.state.step] * ctx.params.baseBet;
    if (amount > ctx.limits.max) {
      ctx.state.step = 0;
      amount = ctx.params.baseBet;
    }
    return [{ type: ctx.params.betType, amount: Math.min(amount, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    if (outcome.won) ctx.state.step = Math.max(0, ctx.state.step - 2);
    else ctx.state.step += 1;
  },
};
