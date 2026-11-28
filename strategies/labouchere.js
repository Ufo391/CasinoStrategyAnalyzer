// Labouchère (Streichsystem): Einsatz = erste + letzte Zahl einer Liste, mal Basiseinsatz.
//
// Einfache Chance (betType). Startliste z. B. 1, 2, 3, 4 (Einheiten). Gewinn: erste und letzte
// Zahl streichen. Verlust: den Einsatz (in Einheiten) hinten anhängen. Ist die Liste leer, ist die
// Summe der Startliste gewonnen (bei 1, 2, 3, 4 also +10 Einheiten) und die Liste beginnt neu.
// Steht nur noch eine Zahl in der Liste, ist sie der Einsatz.
//
// Tischmaximum überschritten: Liste neu beginnen (der Rückstand wird abgeschrieben). Nicht genug
// Guthaben: den Rest setzen. La Partage (halber Verlust) zählt als Verlust. En Prison: ein
// gefangener Einsatz zählt weder als Gewinn noch als Verlust.

/** "1, 2, 3, 4" → [1, 2, 3, 4]; ungültige Einträge werden übergangen, leere Liste → [1]. */
function parseList(text) {
  const list = String(text).split(/[,;\s]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  return list.length ? list : [1];
}

/**
 * Einheit: der Basiseinsatz, mindestens das Minimum der Wettart am Tisch (Tischlimit je Feldtyp;
 * liegt die Wette allein auf dem Tisch, auch der Mindest-Gesamteinsatz je Spin).
 */
function unitOf(ctx) {
  return Math.max(ctx.params.baseBet, ctx.limitFor(ctx.params.betType).min, ctx.limits.total.min ?? 0);
}

export default {
  name: 'Labouchère',
  description: 'Streichsystem: Einsatz = erste + letzte Zahl der Liste; Gewinn streicht beide, Verlust hängt den Einsatz an.',
  params: {
    baseBet: 10,
    betType: 'rot',
    sequence: '1, 2, 3, 4', // Startliste in Einheiten
  },
  paramLabels: {
    betType: 'Einfache Chance',
    sequence: 'Startliste',
  },
  paramHelp: {
    sequence: 'Zahlen in Basiseinsätzen, mit Komma getrennt, z. B. 1, 2, 3, 4. Einsatz = erste + letzte Zahl; die Summe ist der Gewinn einer abgeschlossenen Liste.',
  },
  paramOptions: {
    betType: ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'],
  },

  init(ctx) {
    ctx.state.start = parseList(ctx.params.sequence);
    ctx.state.list = ctx.state.start.slice();
    ctx.state.cycles = 0; // abgeschlossene Listen
  },

  nextBets(ctx) {
    const list = ctx.state.list;
    let units = list.length === 1 ? list[0] : list[0] + list[list.length - 1];
    if (units * unitOf(ctx) > ctx.limitFor(ctx.params.betType).max) {
      ctx.state.list = ctx.state.start.slice();
      const fresh = ctx.state.list;
      units = fresh.length === 1 ? fresh[0] : fresh[0] + fresh[fresh.length - 1];
    }
    ctx.state.units = units;
    return [{ type: ctx.params.betType, amount: Math.min(units * unitOf(ctx), ctx.available) }];
  },

  onResult(ctx, result) {
    const outcome = result.bets.find((o) => o.bet.type === ctx.params.betType);
    if (!outcome || outcome.status === 'imprisoned') return;
    const list = ctx.state.list;
    if (outcome.won) {
      list.shift();
      list.pop();
      if (list.length === 0) {
        ctx.state.cycles += 1;
        ctx.state.list = ctx.state.start.slice();
      }
    } else {
      list.push(ctx.state.units);
    }
  },
};
