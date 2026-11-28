// Trinity: Martingale-ähnliche Progression auf Wetten, die beim Gewinn immer 2:1 auszahlen.
//
// Gesetzt werden immer genau 12 Zahlen aus 1–36 (nie 0 oder 00). Jede Einsatzstufe wird
// zweimal gespielt, danach wird verdreifacht. Ein Zyklus beginnt mit dem Basiseinsatz B und
// endet mit dem ersten Gewinn.
//
//   aggressiv  (Kontostand bei Zyklusbeginn ≥ Schwelle): B, B, 3B, 3B, 9B, 9B, 27B …
//              → ein Gewinn bringt über den ganzen Zyklus mindestens +1 B
//   vorsichtig (Kontostand bei Zyklusbeginn < Schwelle): B, B, B, 3B, 3B, 9B, 9B …
//              → ein Gewinn bringt über den ganzen Zyklus mindestens ±0
//
// Der Modus wird zu Beginn jedes Zyklus festgelegt und gilt bis zu dessen Ende.
//
// Ohne Stufen (Stufenschritt 0): vorsichtig, solange der Kontostand unter p % des
// Startkapitals liegt (p = cautiousBelowPercent).
//
// Mit Stufen (Stufenschritt S > 0, Startkapital C):
//   Stufe k beginnt bei C + k·S (Stufe 0 bei C, Stufe 1 bei C + S, …). Wird ein Stufenbeginn
//   erreicht, gilt die neue Stufe und es wird aggressiv gespielt.
//   Vorsichtig wird es unter der Schwelle der Stufe:
//     Stufe 0:   unter p % von C                (C = 1000, p = 50 % → unter 500)
//     Stufe ≥ 1: unter Stufenbeginn − p % von S (C = 1000, S = 5000, p = 50 % → 6000 − 2500 = 3500)
//   Einmal vorsichtig, bleibt es vorsichtig, bis entweder der Stufenbeginn wieder erreicht ist
//   (dann aggressiv) oder das Kapital auf den Beginn der Stufe darunter fällt (dann gilt
//   diese Stufe, wieder aggressiv; in Stufe 0 gibt es keine Stufe darunter).
//
// Reicht das Guthaben nicht für die nächste Stufe, wird der Rest gesetzt.
// Tischlimits gelten je Einzelwette, und zwar je Feldtyp (Dutzend 2:1, Sixline 5:1 … Plein 35:1 können
// verschiedene Grenzen haben), dazu Mindest- und Höchst-Gesamteinsatz je Spin für die ganze Runde.
// Große Einsätze werden auf kleinere Wetten verteilt (bis hin zu 12 Pleins). Passt selbst die feinste
// Aufteilung nicht mehr unter das Maximum, endet der Zyklus und es geht mit dem Basiseinsatz weiter.
// Der Basiseinsatz wird mindestens auf den kleinsten Rundeneinsatz angehoben, der sich setzen lässt.
// Reicht der Rest nicht mehr für eine Runde, geht er auf ein Dutzend; liegt er unter dessen Minimum,
// ist der Lauf pleite.
//
// Platzierung: zufällig, aber aus dem Seed des Laufs abgeleitet (also reproduzierbar):
// Dutzend, Kolonne oder verteilt auf Plein, Split, Street, Corner und Sixline, die zusammen
// genau 12 verschiedene Zahlen abdecken. Jede Wette bekommt Einsatz × (ihre Zahlen / 12).
// Dadurch zahlt jeder Treffer insgesamt das Dreifache des Rundeneinsatzes zurück, also 2:1.
// Es werden nur Aufteilungen gewählt, bei denen jeder Betrag in Cent aufgeht und im Tischlimit
// seines Feldtyps liegt.

/** Zufallsgenerator (Mulberry32) aus dem Seed des Laufs. Math.random ist in Strategien gesperrt. */
function createRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** Alle Innenwetten des Tisches ohne Null, sortiert nach Anzahl der abgedeckten Zahlen. */
function insideBetsByCount() {
  const byCount = { 1: [], 2: [], 3: [], 4: [], 6: [] };
  for (let n = 1; n <= 36; n++) {
    byCount[1].push({ type: 'plein', fields: [n] });
    if (n % 3 !== 0) byCount[2].push({ type: 'split', fields: [n, n + 1] });
    if (n <= 33) byCount[2].push({ type: 'split', fields: [n, n + 3] });
    if (n % 3 !== 0 && n <= 32) byCount[4].push({ type: 'corner', fields: [n, n + 1, n + 3, n + 4] });
  }
  for (let row = 0; row < 12; row++) {
    const s = 3 * row + 1;
    byCount[3].push({ type: 'street', fields: [s, s + 1, s + 2] });
    if (row < 11) byCount[6].push({ type: 'sixline', fields: [s, s + 1, s + 2, s + 3, s + 4, s + 5] });
  }
  return byCount;
}

const INSIDE_BETS = insideBetsByCount();

/** Wettart je Anzahl Zahlen, für das Tischlimit des Feldtyps (Kolonne hat dieselbe Auszahlung wie Dutzend). */
const SIZE_TYPE = { 1: 'plein', 2: 'split', 3: 'street', 4: 'corner', 6: 'sixline', 12: 'dutzend' };
const SIZES = [1, 2, 3, 4, 6, 12];

/** Grenzen einer Wette über k Zahlen in Cent. */
function rangeCents(ctx, k) {
  const lim = ctx.limitFor(SIZE_TYPE[k]);
  return { min: Math.round(lim.min * 100), max: Math.round(lim.max * 100) };
}

/** Grenzen des Gesamteinsatzes je Spin in Cent (null = keine). */
function totalCents(ctx) {
  const t = ctx.limits.total;
  return { min: t.min === null ? null : Math.round(t.min * 100), max: t.max === null ? null : Math.round(t.max * 100) };
}

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Wettgrößen (Anzahl Zahlen je Wette), mit denen sich der Rundeneinsatz exakt aufteilen lässt:
 * Betrag je Wette = Einsatz × Zahlen / 12, in Cent ganzzahlig und im Tischlimit des Feldtyps.
 * Der ganze Rundeneinsatz muss außerdem im Gesamtlimit je Spin liegen.
 */
function usableSizes(stakeCents, ctx) {
  const total = totalCents(ctx);
  if (total.max !== null && stakeCents > total.max) return [];
  if (total.min !== null && stakeCents < total.min) return [];
  return SIZES.filter((k) => {
    if ((stakeCents * k) % 12 !== 0) return false;
    const amount = (stakeCents * k) / 12;
    const { min, max } = rangeCents(ctx, k);
    return amount >= min && amount <= max;
  });
}

/**
 * Kleinster Rundeneinsatz (Cent), der sich auf 12 Zahlen setzen lässt: je Wettgröße das Minimum ihres
 * Feldtyps (12 Pleins brauchen 12 × Plein-Minimum, ein Dutzend das Dutzend-Minimum), mindestens der
 * Mindest-Gesamteinsatz. Infinity, wenn nichts passt. Nur mit Standard-Limits ist das das Tischminimum.
 */
function minimumRoundCents(ctx) {
  const total = totalCents(ctx);
  let best = Infinity;
  for (const k of SIZES) {
    const { min, max } = rangeCents(ctx, k);
    const step = 12 / gcd(k, 12); // Einsatz × k / 12 muss in Cent aufgehen
    let stake = Math.max(Math.ceil((min * 12) / k), total.min ?? 0);
    stake = Math.ceil(stake / step) * step;
    if ((stake * k) / 12 > max || (total.max !== null && stake > total.max)) continue;
    best = Math.min(best, stake);
  }
  return best;
}

/** Zufällige Innenwetten, die zusammen genau 12 verschiedene Zahlen abdecken. */
function spreadBets(random, stakeCents, sizes) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const used = new Set();
    const bets = [];
    let left = 12;
    while (left > 0) {
      const fitting = sizes.filter((k) => k <= left);
      if (fitting.length === 0) break;
      const k = pick(random, fitting);
      const free = INSIDE_BETS[k].filter((b) => b.fields.every((n) => !used.has(n)));
      if (free.length === 0) break;
      const bet = pick(random, free);
      for (const n of bet.fields) used.add(n);
      bets.push({ type: bet.type, fields: [...bet.fields], amount: (stakeCents * k) / 12 / 100 });
      left -= k;
    }
    if (left === 0) return bets;
  }
  return null;
}

/** Wählt zufällig eine Platzierung für den Rundeneinsatz oder null, wenn keine ins Tischlimit passt. */
function placeBets(random, stakeCents, ctx) {
  const sizes = usableSizes(stakeCents, ctx);
  const spreadSizes = sizes.filter((k) => k < 12);
  let options = [];
  if (sizes.includes(12)) options.push('dutzend', 'kolonne');
  if (spreadSizes.length > 0) options.push('verteilt');
  // Feste Vorgabe nur, wenn sie ins Tischlimit passt; sonst auf die übrigen Möglichkeiten ausweichen.
  const wanted = ctx.params.placement;
  if (wanted !== 'zufall' && options.includes(wanted)) options = [wanted];

  while (options.length > 0) {
    const choice = pick(random, options);
    if (choice === 'dutzend' || choice === 'kolonne') {
      return [{ type: choice, fields: [1 + Math.floor(random() * 3)], amount: stakeCents / 100 }];
    }
    const bets = spreadBets(random, stakeCents, spreadSizes);
    if (bets) return bets;
    options = options.filter((o) => o !== 'verteilt');
  }
  return null;
}

/** Faktor auf den Basiseinsatz für die n-te Runde eines Zyklus (ab 1). */
function multiplier(mode, step) {
  if (mode === 'cautious') return step <= 3 ? 1 : 3 ** Math.floor((step - 2) / 2); // 1, 1, 1, 3, 3, 9, 9 …
  return 3 ** Math.floor((step - 1) / 2); // 1, 1, 3, 3, 9, 9 …
}

/**
 * Spielweise für den nächsten Zyklus ('aggressive' oder 'cautious').
 * `state` hält Stufe und Vorsichts-Zustand ({ tier, cautious }) und wird angepasst.
 */
function decideMode(state, bankroll, startBankroll, percent, tierStep) {
  const p = percent / 100;
  if (!(tierStep > 0)) {
    state.tier = 0;
    state.cautious = bankroll < startBankroll * p; // bisherige Regel, ohne Halten
    return state.cautious ? 'cautious' : 'aggressive';
  }
  const tierStart = (k) => startBankroll + k * tierStep;
  // Nächste Stufe(n) erreicht: aufsteigen, aggressiv
  while (bankroll >= tierStart(state.tier + 1)) {
    state.tier += 1;
    state.cautious = false;
  }
  // Auf den Beginn der Stufe darunter gefallen: absteigen, aggressiv
  while (state.tier > 0 && bankroll <= tierStart(state.tier - 1)) {
    state.tier -= 1;
    state.cautious = false;
  }
  const threshold = state.tier === 0 ? startBankroll * p : tierStart(state.tier) - tierStep * p;
  if (state.cautious && bankroll >= tierStart(state.tier)) state.cautious = false; // Stufenbeginn wieder erreicht
  if (!state.cautious && bankroll < threshold) state.cautious = true;
  return state.cautious ? 'cautious' : 'aggressive';
}

function startCycle(ctx) {
  const st = ctx.state;
  st.mode = decideMode(st, ctx.bankroll, ctx.startBankroll, ctx.params.cautiousBelowPercent, ctx.params.tierStep);
  st.step = 1;
  st.cycles += 1;
}

export default {
  name: 'Trinity',
  description: 'Martingale-Variante auf 2:1-Wetten (12 Zahlen, nie 0): jede Stufe zweimal, dann ×3. Unter der Schwelle vorsichtig mit drei gleichen Starteinsätzen.',

  params: {
    baseBet: 10, // wird vom Feld „Basiseinsatz“ überschrieben
    cautiousBelowPercent: 100, // ohne Stufen: vorsichtig unter X % des Startkapitals; mit Stufen siehe oben
    tierStep: 0, // Stufenschritt in €, 0 = keine Stufen
    placement: 'zufall', // zufall, dutzend, kolonne oder verteilt
  },
  paramLabels: {
    cautiousBelowPercent: 'Vorsichtig unter %',
    tierStep: 'Stufenschritt (€)',
    placement: 'Platzierung',
  },
  paramHelp: {
    cautiousBelowPercent: 'Ohne Stufenschritt: vorsichtig spielen, solange der Kontostand bei Zyklusbeginn unter diesem Prozentsatz des Startkapitals liegt (0 = immer aggressiv). Mit Stufenschritt: Schwelle = Beginn der aktuellen Stufe minus dieser Prozentsatz des Stufenschritts.',
    tierStep: '0 = keine Stufen. Sonst beginnt Stufe k bei Startkapital + k × Stufenschritt. Wer einen Stufenbeginn erreicht, spielt wieder aggressiv; unter der Schwelle der Stufe vorsichtig, bis der Stufenbeginn wieder erreicht ist oder das Kapital auf die Stufe darunter fällt.',
    placement: 'zufall: je Runde Dutzend, Kolonne oder verteilt auf Innenwetten (12 Zahlen, aus dem Seed). Eine feste Vorgabe, die nicht ins Tischlimit passt, weicht aus.',
  },
  paramOptions: {
    placement: ['zufall', 'dutzend', 'kolonne', 'verteilt'],
  },

  init(ctx) {
    ctx.state.random = createRandom((ctx.seed ^ 0x7a1e5eed) >>> 0);
    ctx.state.step = 0; // 0 = nächste Runde beginnt einen neuen Zyklus
    ctx.state.mode = 'aggressive';
    ctx.state.cycles = 0;
    ctx.state.tier = 0; // aktuelle Stufe (nur mit Stufenschritt > 0)
    ctx.state.cautious = false; // vorsichtig, bis Stufenbeginn erreicht oder Stufe darunter
  },

  nextBets(ctx) {
    const st = ctx.state;
    const roundCents = minimumRoundCents(ctx);
    if (roundCents === Infinity) {
      throw new Error('Trinity: Mit diesen Tischlimits lassen sich keine 12 Zahlen setzen (Minimum und Maximum je Feldtyp '
        + 'und Gesamtlimit je Spin passen nicht zusammen). Tischlimits anpassen.');
    }
    // Basiseinsatz mindestens so hoch, dass sich die Runde im Tischlimit setzen lässt.
    const baseCents = Math.max(Math.round(ctx.params.baseBet * 100), roundCents);
    const availableCents = Math.floor(ctx.available * 100 + 1e-6);
    const dozenMaxCents = rangeCents(ctx, 12).max;
    // Rest auf ein Dutzend; unter dessen Minimum lehnt die Engine ab und wertet den Lauf als pleite.
    const restOnDozen = () => [{ type: 'dutzend', fields: [1], amount: Math.max(1, Math.min(availableCents, dozenMaxCents)) / 100 }];
    if (availableCents < roundCents) return restOnDozen();

    // Hat die Engine Wetten abgelehnt, beginnt sicherheitshalber ein neuer Zyklus.
    if (ctx.rejected.length > 0) st.step = 0;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (st.step === 0) startCycle(ctx);
      let stakeCents = baseCents * multiplier(st.mode, st.step);
      const rest = stakeCents > availableCents;
      if (rest) stakeCents = availableCents; // Guthaben reicht nicht: Rest setzen

      let bets = placeBets(st.random, stakeCents, ctx);
      if (!bets && rest) {
        // Der Rest lässt sich nicht exakt aufteilen: auf ein Vielfaches von 12 Cent abrunden.
        const even = Math.floor(availableCents / 12) * 12;
        if (even >= roundCents) bets = placeBets(st.random, even, ctx);
        // Mit Limits je Feldtyp kann das zu weit abrunden (z. B. zwei Sixlines brauchen nur gerade Cent):
        // den größten setzbaren Betrag knapp unter dem Rest suchen.
        // (Nur dann; mit Standard-Limits bleibt alles wie bisher.)
        const typed = Object.keys(ctx.limits.types).length > 0 || ctx.limits.total.min !== null || ctx.limits.total.max !== null;
        for (let s = availableCents; typed && !bets && s >= Math.max(roundCents, availableCents - 12); s--) {
          if (usableSizes(s, ctx).length > 0) bets = placeBets(st.random, s, ctx);
        }
        // Nur wenn das Geld knapp ist; über dem Maximum endet der Zyklus wie bisher (siehe unten).
        if (!bets && availableCents < baseCents) return restOnDozen();
      }
      if (bets) return bets;

      // Tischmaximum erreicht, auch fein verteilt: Zyklus endet, weiter mit dem Basiseinsatz.
      st.step = 0;
    }
    return [];
  },

  // Für Tests und zum Nachvollziehen der Stufenlogik.
  decideMode,

  onResult(ctx, result) {
    const st = ctx.state;
    if (result.payout > 0) st.step = 0; // Gewinn beendet den Zyklus
    else if (result.payout < 0) st.step += 1; // Verlust: nächste Runde im Zyklus
  },
};
