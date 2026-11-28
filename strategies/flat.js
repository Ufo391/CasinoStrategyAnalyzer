// Flat: immer derselbe Einsatz auf dieselbe einfache Chance.
export default {
  name: 'Flat',
  description: 'Setzt jeden Spin den Basiseinsatz auf dieselbe Chance.',
  params: {
    baseBet: 10, // wird vom Feld "Basiseinsatz" überschrieben
    betType: 'rot', // rot, schwarz, gerade, ungerade, manque oder passe
  },
  paramLabels: {
    betType: 'Einfache Chance',
  },

  nextBets(ctx) {
    // Reicht das Guthaben nicht mehr, wird der Rest gesetzt.
    const amount = Math.min(ctx.params.baseBet, ctx.available);
    return [{ type: ctx.params.betType, amount }];
  },
};
