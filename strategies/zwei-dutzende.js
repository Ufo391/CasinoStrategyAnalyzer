// Zwei Dutzende: zwei Dutzende (oder Kolonnen) gleichzeitig, also 24 von 37 Zahlen.
//
// Je Dutzend derselbe Einsatz s. Treffer: ein Dutzend zahlt 2:1 (+2 s), das andere verliert
// (−s), netto +s. Fehlschlag (das dritte Dutzend oder Null): −2 s.
// Nach einem Fehlschlag wird je Dutzend mit dem Faktor (Standard 3) erhöht: 1, 3, 9, 27 …
// Einheiten. Mit Faktor 3 bringt ein Treffer nach n Fehlschlägen netto +1 Einheit über den
// Rückstand. Ein Treffer beendet die Serie.
//
// Welche Dutzende: fest (1+2, 1+3, 2+3) oder „gegen letztes“: die beiden, die beim letzten
// Ergebnis nicht kamen (nach Null oder zu Beginn bleibt die vorige Wahl, anfangs 1+2).
// Das ändert die Gewinnchance nicht, jede Zahl kommt gleich wahrscheinlich.
//
// Vergleich zu Trinity: ebenfalls 2:1-Wetten mit Verdreifachen, aber 24 statt 12 Zahlen –
// häufiger Treffer, kleinerer Gewinn je Treffer.
//
// Tischmaximum überschritten: neue Serie. Nicht genug Guthaben: der Rest wird auf beide verteilt;
// reicht er dafür nicht mehr (unter dem Tischminimum je Wette), geht er auf das erste Dutzend.

function groupOf(kind, number) {
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1 || n > 36) return null; // 0 und 00
  return kind === 'kolonne' ? ((n - 1) % 3) + 1 : Math.ceil(n / 12);
}

export default {
  name: 'Zwei Dutzende',
  description: 'Zwei Dutzende (24 Zahlen) mit gleichem Einsatz, nach Fehlschlag mal 3 (1, 3, 9, 27 …), nach Treffer zurück.',
  params: {
    baseBet: 10,
    kind: 'dutzend',
    choice: '1+2',
    factor: 3, // Erhöhung je Dutzend nach einem Fehlschlag
  },
  paramLabels: {
    kind: 'Wette',
    choice: 'Welche zwei',
    factor: 'Faktor',
  },
  paramHelp: {
    choice: 'Feste Paare oder „gegen letztes“: die beiden, die beim letzten Ergebnis nicht kamen (nach Null bleibt die vorige Wahl).',
    factor: 'Erhöhung je Dutzend nach einem Fehlschlag. Mit 3 bringt jeder Treffer +1 Einheit über den Rückstand.',
  },
  paramOptions: {
    kind: ['dutzend', 'kolonne'],
    choice: ['1+2', '1+3', '2+3', 'gegen letztes'],
  },

  init(ctx) {
    ctx.state.step = 0;
    ctx.state.pair = [1, 2];
  },

  nextBets(ctx) {
    const kind = ctx.params.kind === 'kolonne' ? 'kolonne' : 'dutzend';
    if (ctx.params.choice === 'gegen letztes') {
      const last = ctx.lastResult ? groupOf(kind, ctx.lastResult.number) : null;
      if (last) ctx.state.pair = [1, 2, 3].filter((g) => g !== last);
    } else {
      const fixed = String(ctx.params.choice).split('+').map(Number).filter((g) => g >= 1 && g <= 3);
      ctx.state.pair = fixed.length === 2 && fixed[0] !== fixed[1] ? fixed : [1, 2];
    }
    // Tischlimit je Feldtyp: jedes Dutzend mindestens das Minimum, beide zusammen mindestens der
    // Mindest-Gesamteinsatz; über dem Maximum (je Dutzend oder gesamt) beginnt die Reihe neu.
    const lim = ctx.limitFor(kind);
    const totalMin = ctx.limits.total.min ?? 0;
    const totalMax = ctx.limits.total.max;
    const need = Math.max(lim.min, totalMin / 2);
    const unit = ctx.params.baseBet >= need ? ctx.params.baseBet : Math.ceil(need * 100 - 1e-9) / 100;
    let stake = unit * Math.max(1, ctx.params.factor) ** ctx.state.step;
    if (stake > lim.max || (totalMax !== null && 2 * stake > totalMax)) {
      ctx.state.step = 0;
      stake = unit;
    }
    const each = Math.min(stake, Math.floor((ctx.available / 2) * 100) / 100);
    if (each < lim.min || 2 * each < totalMin) {
      // Reicht nicht mehr für zwei: Rest auf ein Dutzend.
      return [{ type: kind, fields: [ctx.state.pair[0]], amount: Math.min(Math.max(stake, totalMin), ctx.available) }];
    }
    return ctx.state.pair.map((g) => ({ type: kind, fields: [g], amount: each }));
  },

  onResult(ctx, result) {
    if (result.bets.length === 0) return;
    if (result.bets.some((o) => o.won)) ctx.state.step = 0;
    else ctx.state.step += 1;
  },
};
