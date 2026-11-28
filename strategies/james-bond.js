// James Bond: festes Muster, das 25 der 37 Zahlen abdeckt (europäisch).
//
// Je Runde 20 Einheiten (Einheit = Basiseinsatz):
//   14 Einheiten auf Passe (19–36), 5 auf die Sixline 13–18, 1 auf Plein 0.
// Ergebnis bei Einheit 10 (Einsatz 200):
//   19–36: +80 · 13–18: +100 · 0: +160 · 1–12: −200
//
// Progression (Parameter): keine (immer gleich) oder nach einer Verlustrunde verdoppeln, nach
// einer Gewinnrunde zurück. Verdoppeln endet, wenn eine Wette über das Tischmaximum ginge oder
// das Guthaben nicht reicht (dann wieder einfacher Einsatz).
// Reicht das Guthaben nicht für 20 Einheiten oder liegt die Passe-Wette über dem Tischmaximum,
// wird das ganze Muster im selben Verhältnis verkleinert. Teile unter dem Tischminimum entfallen;
// bleibt gar nichts übrig, geht der Rest auf Passe.
export default {
  name: 'James Bond',
  description: 'Festes Muster: 14 Einheiten Passe, 5 Sixline 13–18, 1 Plein 0. Optional verdoppeln nach Verlust.',
  params: {
    baseBet: 10, // Einheit; eine Runde kostet 20 Einheiten
    progression: 'keine',
  },
  paramLabels: {
    progression: 'Progression',
  },
  paramHelp: {
    progression: 'Nach einer Verlustrunde: keine Änderung oder verdoppeln (bis Tischmaximum oder Guthaben nicht mehr reichen).',
  },
  paramOptions: {
    progression: ['keine', 'verdoppeln'],
  },

  init(ctx) {
    ctx.state.factor = 1;
  },

  nextBets(ctx) {
    const unit = ctx.params.baseBet;
    const fits = (f) => 14 * unit * f <= ctx.limits.max && 20 * unit * f <= ctx.available;
    if (ctx.state.factor > 1 && !fits(ctx.state.factor)) ctx.state.factor = 1;
    // Verkleinern, wenn selbst das einfache Muster nicht passt.
    const scale = Math.min(ctx.state.factor, ctx.limits.max / (14 * unit), ctx.available / (20 * unit));
    const amount = (units) => Math.floor(units * unit * scale * 100) / 100;
    const bets = [
      { type: 'passe', amount: amount(14) },
      { type: 'sixline', fields: [13, 14, 15, 16, 17, 18], amount: amount(5) },
      { type: 'plein', fields: [0], amount: amount(1) },
    ].filter((b) => b.amount >= ctx.limits.min);
    if (bets.length > 0) return bets;
    return [{ type: 'passe', amount: Math.min(ctx.available, ctx.limits.max) }];
  },

  onResult(ctx, result) {
    if (ctx.params.progression !== 'verdoppeln') return;
    if (result.payout < 0) ctx.state.factor *= 2;
    else if (result.payout > 0) ctx.state.factor = 1;
  },
};
