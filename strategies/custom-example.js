// Vorlage für eigene Strategien. Zeigt alle Felder der Schnittstelle (siehe docs/STRATEGIEN.md).
//
// Idee: Nach mehreren gleichen Farben in Folge auf die Gegenfarbe setzen.
// Zusätzlich ein kleiner Einsatz auf das Dutzend, das am längsten nicht kam.
//
// Wichtig:
// - Kein Math.random: Zufall kommt nur aus dem Seed, sonst sind Läufe nicht reproduzierbar.
// - Kein Zugriff auf Netzwerk, Seite oder Speicher. Eigene Daten gehören in ctx.state.
// - nextBets gibt immer ein Array zurück. [] heißt: diesen Spin aussetzen.
export default {
  // Pflicht: Name der Strategie
  name: 'Eigene Strategie (Vorlage)',

  // Optional: kurze Beschreibung für die Auswahl
  description: 'Nach X gleichen Farben auf die Gegenfarbe, dazu das längste fehlende Dutzend.',

  // Optional: Parameter, in der Oberfläche änderbar. baseBet kommt aus dem Feld "Basiseinsatz".
  params: {
    baseBet: 10,
    streakLength: 3, // so viele gleiche Farben in Folge abwarten
    dozenBet: true, // zusätzlich auf ein Dutzend setzen
  },
  // Optional: kurze Beschriftungen im Formular und längere Erklärungen hinter dem Info-Knopf.
  paramLabels: {
    streakLength: 'Serie',
    dozenBet: 'Dutzend dazu',
  },
  paramHelp: {
    streakLength: 'So viele gleiche Farben in Folge abwarten, dann auf die Gegenfarbe setzen.',
    dozenBet: 'Zusätzlich auf das Dutzend setzen, das am längsten nicht kam.',
  },

  // Optional: wird zu Beginn jedes Laufs aufgerufen
  init(ctx) {
    ctx.state.streakColor = null; // Farbe der aktuellen Serie
    ctx.state.streak = 0; // Länge der aktuellen Serie
    ctx.state.dozenLastSeen = [0, 0, 0]; // Spin, in dem Dutzend 1, 2, 3 zuletzt kam
    ctx.state.rejectedCount = 0;
  },

  // Pflicht: Wetten für den nächsten Spin
  nextBets(ctx) {
    // ctx.bankroll       aktueller Kontostand
    // ctx.available      davon frei verfügbar (ohne gefangene En-Prison-Einsätze)
    // ctx.startBankroll  Kontostand zu Lauf-Beginn
    // ctx.spin           Nummer des kommenden Spins (ab 1)
    // ctx.history        letzte Ergebnisse, älteste zuerst: [{ number, color, forced }]
    // ctx.limits         Tischlimits: { min, max } Standard je Wette, types (je Feldtyp), total (je Spin)
    // ctx.limitFor(type) Grenzen einer Wette dieser Art, z. B. ctx.limitFor('rot') → { min: 5, max: 3000 }
    // ctx.variant        'european' oder 'american'
    // ctx.rule           'none', 'la_partage' oder 'en_prison'
    // ctx.lastBets       Wetten des letzten Spins
    // ctx.rejected       abgelehnte Wetten des letzten Spins: [{ bet, reason }]
    // ctx.imprisoned     gefangene Einsätze bei En Prison
    // ctx.params         Parameter (siehe oben)
    // ctx.state          freier Speicher, bleibt über Spins erhalten

    if (ctx.rejected.length > 0) ctx.state.rejectedCount += ctx.rejected.length;

    if (ctx.state.streak < ctx.params.streakLength) return []; // aussetzen

    const opposite = ctx.state.streakColor === 'rot' ? 'schwarz' : 'rot';
    // Innerhalb der Tischlimits der Wettart (Minimum und Maximum je Feldtyp).
    const even = ctx.limitFor(opposite);
    const base = Math.min(Math.max(ctx.params.baseBet, even.min), even.max);
    const bets = [{ type: opposite, amount: base }];

    if (ctx.params.dozenBet) {
      const seen = ctx.state.dozenLastSeen;
      const oldest = seen.indexOf(Math.min(...seen)) + 1; // 1, 2 oder 3
      const dozen = ctx.limitFor('dutzend');
      bets.push({ type: 'dutzend', fields: [oldest], amount: Math.min(Math.max(dozen.min, base / 2), dozen.max) });
    }

    // Weitere Beispiele für Wettarten:
    // { type: 'plein', fields: [17], amount: 5 }
    // { type: 'split', fields: [17, 18], amount: 5 }
    // { type: 'corner', fields: [17, 18, 20, 21], amount: 5 }
    // { type: 'kolonne', fields: [2], amount: 5 }

    // Nicht mehr setzen, als frei verfügbar ist.
    const total = bets.reduce((sum, b) => sum + b.amount, 0);
    return total <= ctx.available ? bets : [];
  },

  // Optional: nach jedem Spin. result = { number, color, forced, bets: [{ bet, won, payout, status }], payout, bankroll }
  onResult(ctx, result) {
    if (result.color === 'grün') {
      ctx.state.streakColor = null;
      ctx.state.streak = 0;
    } else if (result.color === ctx.state.streakColor) {
      ctx.state.streak += 1;
    } else {
      ctx.state.streakColor = result.color;
      ctx.state.streak = 1;
    }
    if (typeof result.number === 'number' && result.number > 0) {
      ctx.state.dozenLastSeen[Math.ceil(result.number / 12) - 1] = ctx.spin;
    }
  },
};
