// Oscar's Grind: in jeder Serie genau +1 Einheit gewinnen, mit kleinen Einsätzen.
//
// Einfache Chance (betType), Einheit = Basiseinsatz. Eine Serie beginnt mit 1 Einheit.
//   Gewinn: Einsatz um 1 Einheit erhöhen – aber nur so weit, dass ein weiterer Gewinn die
//           Serie mit höchstens +1 Einheit abschließt.
//   Verlust: Einsatz bleibt gleich.
//   Serienergebnis ≥ +1 Einheit: Serie fertig, neue Serie mit 1 Einheit.
// Das Serienergebnis ist die tatsächliche Änderung des Kontostands seit Serienbeginn (damit
// zählen La Partage und En Prison richtig).
//
// Tischmaximum überschritten: neue Serie (der Rückstand wird abgeschrieben). Nicht genug
// Guthaben: den Rest setzen.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: "Oscar's Grind",
  description: 'Je Serie +1 Einheit: nach Gewinn eine Einheit mehr (bis höchstens +1 erreicht ist), nach Verlust gleich.',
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
    ctx.state.seriesProfit = 0;
    ctx.state.series = 0; // abgeschlossene Serien
  },

  nextBets(ctx) {
    if (ctx.state.bet > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.bet = unitOf(ctx);
      ctx.state.seriesProfit = 0;
    }
    return [{ type: ctx.params.betType, amount: Math.min(ctx.state.bet, ctx.available) }];
  },

  onResult(ctx, result) {
    const unit = unitOf(ctx);
    ctx.state.seriesProfit = Math.round((ctx.state.seriesProfit + result.payout) * 100) / 100;
    if (ctx.state.seriesProfit >= unit - 1e-9) {
      ctx.state.series += 1;
      ctx.state.seriesProfit = 0;
      ctx.state.bet = unit;
      return;
    }
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (outcome && outcome.won) {
      ctx.state.bet = Math.min(outcome.bet.amount + unit, unit - ctx.state.seriesProfit);
    }
  },
};
