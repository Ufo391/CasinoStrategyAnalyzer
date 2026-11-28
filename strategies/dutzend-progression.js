// Dutzend-Progression: ein Dutzend (oder eine Kolonne), Einsatz steigt so, dass der nächste
// Treffer alle Verluste der Serie zurückholt und +1 Einheit bringt.
//
// Auszahlung 2:1, also bringt ein Treffer das Doppelte des Einsatzes. Einsatz in Einheiten
// (Einheit = Basiseinsatz): aufgerundet (bisheriger Verlust der Serie + 1) / 2.
// Ergibt die Reihe 1, 1, 2, 3, 4, 6, 9, 14, 21, 31, 47, 70 … – deutlich flacher als
// Verdreifachen, weil jeder Gewinn nur +1 Einheit über dem Rückstand liegen muss.
// Ein Treffer beendet die Serie, danach wieder 1 Einheit. Null verliert (Sonderregeln gelten
// nur für einfache Chancen).
//
// Vergleich zu Trinity: gleiche 2:1-Auszahlung auf 12 Zahlen, aber eine feste Wette und eine
// Progression, die nach jedem Verlust leicht steigt statt alle zwei Runden zu verdreifachen.
//
// Tischmaximum überschritten: neue Serie (der Rückstand wird abgeschrieben). Nicht genug
// Guthaben: den Rest setzen.

/** Dutzend oder Kolonne, je nach Parameter. */
function kindOf(ctx) {
  return ctx.params.kind === 'kolonne' ? 'kolonne' : 'dutzend';
}

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(kindOf(ctx)).min, ctx.limits.total.min ?? 0);
}

export default {
  name: 'Dutzend-Progression',
  description: 'Ein Dutzend (oder eine Kolonne), Einsatz 1, 1, 2, 3, 4, 6, 9, 14 … Einheiten: jeder Treffer holt die Serie mit +1 Einheit zurück.',
  params: {
    baseBet: 10,
    kind: 'dutzend',
    field: 2, // welches Dutzend bzw. welche Kolonne (1, 2 oder 3)
  },
  paramLabels: {
    kind: 'Wette',
    field: 'Nummer',
  },
  paramHelp: {
    field: 'Welches Dutzend bzw. welche Kolonne (1, 2 oder 3).',
  },
  paramOptions: {
    kind: ['dutzend', 'kolonne'],
    field: [1, 2, 3],
  },

  init(ctx) {
    ctx.state.lossUnits = 0; // Verlust der laufenden Serie in Einheiten
  },

  nextBets(ctx) {
    const unit = unitOf(ctx);
    let units = Math.ceil((ctx.state.lossUnits + 1) / 2);
    if (units * unit > ctx.limitFor(kindOf(ctx)).max) {
      ctx.state.lossUnits = 0;
      units = 1;
    }
    const field = [1, 2, 3].includes(Number(ctx.params.field)) ? Number(ctx.params.field) : 2;
    return [{ type: kindOf(ctx), fields: [field], amount: Math.min(units * unit, ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets[0];
    if (!outcome) return;
    if (outcome.won) ctx.state.lossUnits = 0;
    else ctx.state.lossUnits += outcome.bet.amount / unitOf(ctx); // tatsächlich gesetzt (auch Rest)
  },
};
