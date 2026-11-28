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
    const unit = ctx.params.baseBet;
    const scale = Math.min(1, ctx.limits.max / (3 * unit), ctx.available / (8 * unit));
    const amount = (units) => Math.floor(units * unit * scale * 100) / 100;
    const [c1, c2] = corners(third);
    const bets = [
      { type: 'dutzend', fields: [d1], amount: amount(3) },
      { type: 'dutzend', fields: [d2], amount: amount(3) },
      { type: 'corner', fields: c1, amount: amount(1) },
      { type: 'corner', fields: c2, amount: amount(1) },
    ].filter((b) => b.amount >= ctx.limits.min);
    if (bets.length > 0) return bets;
    return [{ type: 'dutzend', fields: [d1], amount: Math.min(ctx.available, ctx.limits.max) }];
  },
};
