// Flat: immer derselbe Einsatz auf dieselbe einfache Chance.

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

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
    const amount = Math.min(unitOf(ctx), ctx.available);
    return [{ type: ctx.params.betType, amount }];
  },
};
