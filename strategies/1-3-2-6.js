// 1-3-2-6: positive Progression über vier Gewinne, dann Gewinn sichern.
//
// Einfache Chance (betType). Einsätze nach Gewinnen in Folge: 1, 3, 2, 6 Einheiten. Nach dem
// vierten Gewinn (Serie +12 Einheiten) oder nach jedem Verlust zurück auf 1 Einheit.
// Ergebnis einer Serie bei einem Verlust im 1. Spin: −1, im 2.: −2, im 3.: +2, im 4.: ±0.
// Eine Serie kostet also höchstens 2 Einheiten.
//
// Tischmaximum überschritten: zurück auf 1 Einheit. Nicht genug Guthaben: den Rest setzen.
// La Partage (halber Verlust) zählt als Verlust. En Prison: ein gefangener Einsatz zählt weder
// als Gewinn noch als Verlust.
const STEPS = [1, 3, 2, 6];

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: '1-3-2-6',
  description: 'Nach Gewinnen 1, 3, 2, 6 Einheiten, nach dem vierten Gewinn oder einem Verlust zurück auf 1.',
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
    ctx.state.step = 0;
  },

  nextBets(ctx) {
    let amount = STEPS[ctx.state.step] * unitOf(ctx);
    if (amount > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.step = 0;
      amount = unitOf(ctx);
    }
    return [{ type: ctx.params.betType, amount: Math.min(amount, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    ctx.state.step = outcome.won ? (ctx.state.step + 1) % STEPS.length : 0;
  },
};
