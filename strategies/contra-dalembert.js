// Contra-D'Alembert: Umkehrung von D'Alembert – nach Gewinn eine Einheit mehr, nach Verlust
// eine weniger (nie unter 1 Einheit).
//
// Einfache Chance (betType). Setzt in Gewinnphasen langsam mehr und in Verlustphasen
// langsam weniger. Tischmaximum überschritten: zurück auf 1 Einheit. Nicht genug Guthaben:
// den Rest setzen. La Partage (halber Verlust) zählt als Verlust. En Prison: ein gefangener
// Einsatz zählt weder als Gewinn noch als Verlust.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: "Contra-D'Alembert",
  description: 'Nach Gewinn eine Einheit mehr, nach Verlust eine weniger (mindestens 1 Einheit).',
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
    ctx.state.units = 1;
  },

  nextBets(ctx) {
    if (ctx.state.units * unitOf(ctx) > ctx.limitFor(ctx.params.betType).max) ctx.state.units = 1;
    return [{ type: ctx.params.betType, amount: Math.min(ctx.state.units * unitOf(ctx), ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    ctx.state.units = outcome.won ? ctx.state.units + 1 : Math.max(1, ctx.state.units - 1);
  },
};
