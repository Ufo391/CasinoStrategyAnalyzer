// Paroli (umgekehrtes Martingale): nach Gewinn verdoppeln, nach Verlust zurück zum Basiseinsatz.
//
// Einfache Chance (betType). Nach jedem Gewinn bleibt der Gewinn stehen, der Einsatz verdoppelt
// sich. Nach maxWins Gewinnen in Folge (üblich 3) wird der Gewinn gesichert und es geht wieder mit
// dem Basiseinsatz los. Ein Verlust kostet also höchstens den Basiseinsatz, eine Serie von drei
// Gewinnen bringt +7 Einheiten.
//
// Tischmaximum überschritten: Gewinn sichern, zurück zum Basiseinsatz. Nicht genug Guthaben:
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
  name: 'Paroli',
  description: 'Verdoppelt nach Gewinn, nach drei Gewinnen in Folge oder nach Verlust zurück zum Basiseinsatz.',
  params: {
    baseBet: 10,
    betType: 'rot',
    maxWins: 3, // nach so vielen Gewinnen in Folge Gewinn sichern
  },
  paramLabels: {
    betType: 'Einfache Chance',
    maxWins: 'Gewinne bis Reset',
  },
  paramHelp: {
    maxWins: 'Nach so vielen Gewinnen in Folge wird der Gewinn gesichert und wieder mit dem Basiseinsatz begonnen (üblich 3).',
  },
  paramOptions: {
    betType: ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'],
  },

  init(ctx) {
    ctx.state.bet = unitOf(ctx);
    ctx.state.wins = 0;
  },

  nextBets(ctx) {
    if (ctx.state.bet > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.bet = unitOf(ctx);
      ctx.state.wins = 0;
    }
    return [{ type: ctx.params.betType, amount: Math.min(ctx.state.bet, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    if (outcome.won) {
      ctx.state.wins += 1;
      if (ctx.state.wins >= Math.max(1, ctx.params.maxWins)) {
        ctx.state.bet = unitOf(ctx);
        ctx.state.wins = 0;
      } else {
        ctx.state.bet = outcome.bet.amount * 2;
      }
    } else {
      ctx.state.bet = unitOf(ctx);
      ctx.state.wins = 0;
    }
  },
};
