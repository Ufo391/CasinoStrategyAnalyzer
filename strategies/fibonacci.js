// Fibonacci: Einsatz folgt der Reihe 1, 1, 2, 3, 5, 8, ... (mal Basiseinsatz).
// Nach Verlust einen Schritt vor, nach Gewinn zwei Schritte zurück.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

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
    let amount = seq[ctx.state.step] * unitOf(ctx);
    if (amount > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.step = 0;
      amount = unitOf(ctx);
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
