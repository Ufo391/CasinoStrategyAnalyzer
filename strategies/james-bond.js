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
/**
 * Festes Muster [{ type, units }] innerhalb der Tischlimits: Einheit = Basiseinsatz, angehoben, bis jede Wette
 * das Minimum ihres Feldtyps und das Muster den Mindest-Gesamteinsatz erreicht. Skalierung = höchstens `wanted`,
 * so dass jede Wette unter dem Maximum ihres Feldtyps, die Summe unter dem Gesamtmaximum und im Guthaben bleibt.
 */
function fitPattern(ctx, pattern, wanted) {
  const totalUnits = pattern.reduce((sum, p) => sum + p.units, 0);
  let need = (ctx.limits.total.min ?? 0) / totalUnits;
  for (const p of pattern) need = Math.max(need, ctx.limitFor(p.type).min / p.units);
  const unit = ctx.params.baseBet >= need ? ctx.params.baseBet : Math.ceil(need * 100 - 1e-9) / 100;
  let scale = wanted;
  for (const p of pattern) scale = Math.min(scale, ctx.limitFor(p.type).max / (p.units * unit));
  if (ctx.limits.total.max !== null) scale = Math.min(scale, ctx.limits.total.max / (totalUnits * unit));
  scale = Math.min(scale, ctx.available / (totalUnits * unit));
  return { unit, scale };
}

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
    // Limits je Feldtyp: Passe (1:1), Sixline (5:1) und Plein (35:1) haben oft verschiedene Maxima.
    const pattern = [
      { type: 'passe', fields: [], units: 14 },
      { type: 'sixline', fields: [13, 14, 15, 16, 17, 18], units: 5 },
      { type: 'plein', fields: [0], units: 1 },
    ];
    // Verdoppelt passt nicht mehr (Tischmaximum einer der drei Wetten oder Guthaben): zurück auf 1.
    if (ctx.state.factor > 1 && fitPattern(ctx, pattern, ctx.state.factor).scale < ctx.state.factor) ctx.state.factor = 1;
    // Verkleinern, wenn selbst das einfache Muster nicht passt.
    const { unit, scale } = fitPattern(ctx, pattern, ctx.state.factor);
    const amount = (units) => Math.floor(units * unit * scale * 100) / 100;
    const bets = pattern.map((p) => (p.fields.length ? { type: p.type, fields: [...p.fields], amount: amount(p.units) } : { type: p.type, amount: amount(p.units) }))
      .filter((b) => b.amount >= ctx.limitFor(b.type).min);
    const sum = bets.reduce((acc, b) => acc + b.amount, 0);
    if (bets.length > 0 && sum >= (ctx.limits.total.min ?? 0) - 1e-9) return bets;
    // Muster passt nicht mehr ins Guthaben: Rest auf Passe.
    return [{ type: 'passe', amount: Math.min(ctx.available, ctx.limitFor('passe').max) }];
  },

  onResult(ctx, result) {
    if (ctx.params.progression !== 'verdoppeln') return;
    if (result.payout < 0) ctx.state.factor *= 2;
    else if (result.payout > 0) ctx.state.factor = 1;
  },
};
