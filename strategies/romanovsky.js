// Romanovsky: deckt 32 von 37 Zahlen ab (europäisch), feste Einsätze.
//
// Je Runde 8 Einheiten (Einheit = Basiseinsatz):
//   3 Einheiten auf jedes von zwei Dutzenden,
//   je 1 Einheit auf zwei Corner im dritten Dutzend (8 seiner 12 Zahlen).
// Jeder Treffer (32 Zahlen) bringt netto +1 Einheit, ein Fehlschlag (4 Zahlen und die Null)
// kostet 8 Einheiten. Bei Einheit 10: 31 von 37 Spins +10, sonst −80.
//
// Welche zwei Dutzende: Parameter (Standard 1 und 2, Corner dann im 3. Dutzend:
// 25/26/28/29 und 31/32/34/35 – frei bleiben 27, 30, 33, 36).
// Reicht das Guthaben nicht oder liegt ein Dutzend-Einsatz über dem Tischmaximum, wird das
// Muster im Verhältnis verkleinert. Teile unter dem Tischminimum entfallen; bleibt nichts
// übrig, geht der Rest auf das erste Dutzend.

/** Die zwei Corner im Dutzend d, die zusammen die ersten beiden Kolonnen dieses Dutzends abdecken. */
function corners(d) {
  const a = 12 * (d - 1) + 1;
  return [[a, a + 1, a + 3, a + 4], [a + 6, a + 7, a + 9, a + 10]];
}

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
  name: 'Romanovsky',
  description: 'Zwei Dutzende (je 3 Einheiten) und zwei Corner im dritten (je 1): 32 von 37 Zahlen, Treffer +1, sonst −8 Einheiten.',
  params: {
    baseBet: 10, // Einheit; eine Runde kostet 8 Einheiten
    dozens: '1+2',
  },
  paramLabels: {
    dozens: 'Dutzende',
  },
  paramHelp: {
    dozens: 'Die zwei Dutzende mit je 3 Einheiten. Die zwei Corner (je 1 Einheit) liegen im dritten Dutzend.',
  },
  paramOptions: {
    dozens: ['1+2', '1+3', '2+3'],
  },

  nextBets(ctx) {
    const pair = String(ctx.params.dozens).split('+').map(Number).filter((d) => d >= 1 && d <= 3);
    const [d1, d2] = pair.length === 2 && pair[0] !== pair[1] ? pair : [1, 2];
    const third = [1, 2, 3].find((d) => d !== d1 && d !== d2);
    const [c1, c2] = corners(third);
    const pattern = [
      { type: 'dutzend', fields: [d1], units: 3 },
      { type: 'dutzend', fields: [d2], units: 3 },
      { type: 'corner', fields: c1, units: 1 },
      { type: 'corner', fields: c2, units: 1 },
    ];
    const { unit, scale } = fitPattern(ctx, pattern, 1);
    const amount = (units) => Math.floor(units * unit * scale * 100) / 100;
    const bets = pattern.map((p) => ({ type: p.type, fields: [...p.fields], amount: amount(p.units) }))
      .filter((b) => b.amount >= ctx.limitFor(b.type).min);
    const sum = bets.reduce((acc, b) => acc + b.amount, 0);
    if (bets.length > 0 && sum >= (ctx.limits.total.min ?? 0) - 1e-9) return bets;
    // Muster passt nicht mehr ins Guthaben: Rest auf das erste Dutzend.
    return [{ type: 'dutzend', fields: [d1], amount: Math.min(ctx.available, ctx.limitFor('dutzend').max) }];
  },
};
