// Infinity: Trinity für jedes Feld von 1:1 bis 35:1 (Herleitung: docs/TRINITY_ALLGEMEIN.md).
//
// Feld mit Auszahlung k:1 (m = 36 / (k + 1) Zahlen aus 1–36, nie 0 oder 00), Garantie g in
// Basiseinsätzen B. Daraus folgen
//   Spiele je Stufe  r = k + 1 − g
//   Faktor           f = (k + 1) / g
// Ein Zyklus beginnt mit B und endet mit dem ersten Treffer. Jede Einsatzstufe wird r-mal
// gespielt, dann mit f multipliziert.
//
//   aggressiv  (Kontostand bei Zyklusbeginn ≥ Schwelle): erste Stufe r-mal
//              → ein Treffer bringt über den ganzen Zyklus mindestens +g B
//   vorsichtig (Kontostand bei Zyklusbeginn < Schwelle): erste Stufe (k + 1)-mal
//              → ein Treffer bringt über den ganzen Zyklus mindestens ±0
//
// Beispiele (g = 1):  1:1 → 1, 2, 4, 8 … (Martingale)
//                     2:1 → B, B, 3B, 3B, 9B … (genau Trinity)
//                     5:1 → B fünfmal, 6B fünfmal, 36B fünfmal …
//                    35:1 → B 35-mal, 36B 35-mal …
// Mit g > 1 wird es flacher, z. B. 5:1 mit g = 3: B, B, B, 2B, 2B, 2B, 4B …
// Ist der Faktor krumm (z. B. 5:1 mit g = 4 → 1,5), wird jeder Einsatz auf Cent aufgerundet und
// mindestens so hoch gewählt, dass die Bilanzregel gilt: k × Einsatz ≥ Verluste im Zyklus + Garantie.
//
// Modus, Stufenschritt, Rest setzen und Tischmaximum wie bei Trinity:
// - Der Modus wird zu Beginn jedes Zyklus festgelegt (cautiousBelowPercent, tierStep, siehe Trinity).
// - Reicht das Guthaben nicht, wird der Rest gesetzt.
// - Das Tischmaximum gilt je Einzelwette: große Einsätze werden auf kleinere Wetten verteilt
//   (bis hin zu m Pleins). Passt selbst das nicht, endet der Zyklus und es geht mit B weiter.
//
// Tischminimum: gilt je Einzelwette. Der Basiseinsatz wird mindestens auf den kleinsten Rundeneinsatz
// angehoben, der sich setzen lässt (mit ganzer Wette das Minimum, bei 3:1 drei Streets, also 3 × Minimum).
// Lässt sich selbst der Basiseinsatz nicht setzen (z. B. Plein über dem Tischmaximum), bricht die
// Strategie mit einer Meldung ab, statt still auszusetzen.
//
// Platzierung (zufällig, aber aus dem Seed des Laufs abgeleitet, also reproduzierbar):
// - ganz: eine Wette, die genau m Zahlen abdeckt (einfache Chance, Dutzend oder Kolonne, Sixline,
//   Corner, Street, Split, Plein; für 3:1 gibt es keine, dort immer verteilt)
// - verteilt: Plein, Split, Street, Corner und Sixline, die zusammen genau m verschiedene Zahlen
//   abdecken. Jede Wette bekommt Einsatz × (ihre Zahlen / m), dadurch zahlt jeder Treffer k:1.
// Bei 1:1 gelten La Partage und En Prison nur für die ganze Wette (einfache Chance), nicht für
// verteilte Innenwetten.
//
// Mit Feld 2:1 und Garantie 1 spielt Infinity exakt wie Trinity (gleiche Wetten, gleicher Zufall).

/** Feld → Anzahl Zahlen m (Auszahlung k = 36 / m − 1). 3:1 gibt es nur als Kombination. */
const FIELDS = { '1:1': 18, '2:1': 12, '3:1': 9, '5:1': 6, '8:1': 4, '11:1': 3, '17:1': 2, '35:1': 1 };

/** Ganze Wetten je Anzahl Zahlen. */
const WHOLE = { 18: ['einfach'], 12: ['dutzend', 'kolonne'], 9: [], 6: ['sixline'], 4: ['corner'], 3: ['street'], 2: ['split'], 1: ['plein'] };
const EVEN_CHANCES = ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'];
const INSIDE_SIZES = [1, 2, 3, 4, 6];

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

/** Kenngrößen des gewählten Feldes: m, k, Garantie g (auf 1 bis k begrenzt), r, f. */
function setup(params) {
  const m = FIELDS[params.field] ?? 12;
  const k = 36 / m - 1;
  const g = Math.min(k, Math.max(1, Math.round(Number(params.guarantee) || 1)));
  return { m, k, g, r: k + 1 - g, f: (k + 1) / g };
}

/**
 * Teilwettgrößen (Zahlen je Wette), mit denen sich der Rundeneinsatz exakt auf m Zahlen aufteilen
 * lässt: Betrag = Einsatz × Zahlen / m, in Cent ganzzahlig und innerhalb des Tischlimits.
 */
function usableSizes(stakeCents, minCents, maxCents, m) {
  const sizes = INSIDE_SIZES.filter((c) => c < m);
  if (WHOLE[m].length > 0) sizes.push(m);
  return sizes.filter((c) => {
    if ((stakeCents * c) % m !== 0) return false;
    const amount = (stakeCents * c) / m;
    return amount >= minCents && amount <= maxCents;
  });
}

/** Zufällige Innenwetten, die zusammen genau m verschiedene Zahlen abdecken. */
function spreadBets(random, stakeCents, sizes, m) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const used = new Set();
    const bets = [];
    let left = m;
    while (left > 0) {
      const fitting = sizes.filter((c) => c <= left);
      if (fitting.length === 0) break;
      const c = pick(random, fitting);
      const free = INSIDE_BETS[c].filter((b) => b.fields.every((n) => !used.has(n)));
      if (free.length === 0) break;
      const bet = pick(random, free);
      for (const n of bet.fields) used.add(n);
      bets.push({ type: bet.type, fields: [...bet.fields], amount: (stakeCents * c) / m / 100 });
      left -= c;
    }
    if (left === 0) return bets;
  }
  return null;
}

/** Eine ganze Wette über m Zahlen. */
function wholeBet(random, choice, stakeCents, m) {
  const amount = stakeCents / 100;
  if (choice === 'dutzend' || choice === 'kolonne') return [{ type: choice, fields: [1 + Math.floor(random() * 3)], amount }];
  if (choice === 'einfach') return [{ type: pick(random, EVEN_CHANCES), amount }];
  const bet = pick(random, INSIDE_BETS[m]);
  return [{ type: bet.type, fields: [...bet.fields], amount }];
}

/** Wählt zufällig eine Platzierung für den Rundeneinsatz oder null, wenn keine ins Tischlimit passt. */
function placeBets(random, stakeCents, ctx, m) {
  const minCents = Math.round(ctx.limits.min * 100);
  const maxCents = Math.round(ctx.limits.max * 100);
  const sizes = usableSizes(stakeCents, minCents, maxCents, m);
  const spreadSizes = sizes.filter((c) => c < m);
  let options = [];
  if (sizes.includes(m) && WHOLE[m].length > 0) options.push(...WHOLE[m]);
  if (spreadSizes.length > 0) options.push('verteilt');
  // Feste Vorgabe nur, wenn sie ins Tischlimit passt; sonst auf die übrigen Möglichkeiten ausweichen.
  const wanted = ctx.params.placement;
  if (wanted === 'ganz' && options.some((o) => o !== 'verteilt')) options = options.filter((o) => o !== 'verteilt');
  if (wanted === 'verteilt' && options.includes('verteilt')) options = ['verteilt'];

  while (options.length > 0) {
    const choice = pick(random, options);
    if (choice !== 'verteilt') return wholeBet(random, choice, stakeCents, m);
    const bets = spreadBets(random, stakeCents, spreadSizes, m);
    if (bets) return bets;
    options = options.filter((o) => o !== 'verteilt');
  }
  return null;
}

/** Faktor auf den Basiseinsatz für die n-te Runde eines Zyklus (ab 1). */
function multiplier(mode, step, { k, r, f }) {
  if (mode === 'cautious') return step <= k + 1 ? 1 : f ** (1 + Math.floor((step - k - 2) / r));
  return f ** Math.floor((step - 1) / r);
}

/** Einsatz ohne Gleichteilbarkeit: für 3:1 (keine ganze Wette) auf ein Vielfaches aufrunden, das 3 Streets erlaubt. */
/** Ohne ganze Wette (3:1): größte Teilwette, die m glatt teilt (3:1 → Street mit 3 Zahlen). */
function splitSize(m) {
  return Math.max(...INSIDE_SIZES.filter((s) => m % s === 0 && s < m));
}

function roundForPlacement(stakeCents, m) {
  if (WHOLE[m].length > 0) return stakeCents;
  const unit = m / splitSize(m);
  return Math.ceil(stakeCents / unit) * unit;
}

/**
 * Kleinster Rundeneinsatz, der sich auf m Zahlen setzen lässt: Das Tischminimum gilt je Einzelwette.
 * Mit ganzer Wette reicht das Minimum; 3:1 braucht 3 Streets mit je mindestens dem Minimum.
 */
function minimumRoundCents(m, minCents) {
  if (WHOLE[m].length > 0) return minCents;
  return minCents * (m / splitSize(m));
}

/**
 * Spielweise für den nächsten Zyklus ('aggressive' oder 'cautious'), wie bei Trinity.
 * `state` hält Stufe und Vorsichts-Zustand ({ tier, cautious }) und wird angepasst.
 */
function decideMode(state, bankroll, startBankroll, percent, tierStep) {
  const p = percent / 100;
  if (!(tierStep > 0)) {
    state.tier = 0;
    state.cautious = bankroll < startBankroll * p;
    return state.cautious ? 'cautious' : 'aggressive';
  }
  const tierStart = (n) => startBankroll + n * tierStep;
  while (bankroll >= tierStart(state.tier + 1)) {
    state.tier += 1;
    state.cautious = false;
  }
  while (state.tier > 0 && bankroll <= tierStart(state.tier - 1)) {
    state.tier -= 1;
    state.cautious = false;
  }
  const threshold = state.tier === 0 ? startBankroll * p : tierStart(state.tier) - tierStep * p;
  if (state.cautious && bankroll >= tierStart(state.tier)) state.cautious = false;
  if (!state.cautious && bankroll < threshold) state.cautious = true;
  return state.cautious ? 'cautious' : 'aggressive';
}

function startCycle(ctx) {
  const st = ctx.state;
  st.mode = decideMode(st, ctx.bankroll, ctx.startBankroll, ctx.params.cautiousBelowPercent, ctx.params.tierStep);
  st.step = 1;
  st.lossCents = 0;
  st.cycles += 1;
}

export default {
  name: 'Infinity',
  description: 'Trinity für jedes Feld von 1:1 bis 35:1: jede Stufe k + 1 − g mal, dann × (k + 1) / g. Bei 2:1 und Garantie 1 genau wie Trinity.',

  params: {
    baseBet: 10, // wird vom Feld „Basiseinsatz“ überschrieben
    field: '2:1', // Auszahlung des Feldes, 1:1 bis 35:1
    guarantee: 1, // Mindestgewinn je Zyklus in Basiseinsätzen (1 bis k), 1 = Muster wie Trinity
    cautiousBelowPercent: 100, // ohne Stufen: vorsichtig unter X % des Startkapitals; mit Stufen siehe Trinity
    tierStep: 0, // Stufenschritt in €, 0 = keine Stufen
    placement: 'zufall', // zufall, ganz oder verteilt
  },
  paramLabels: {
    field: 'Feld',
    guarantee: 'Garantie',
    cautiousBelowPercent: 'Vorsichtig unter %',
    tierStep: 'Stufenschritt (€)',
    placement: 'Platzierung',
  },
  paramHelp: {
    field: 'Auszahlung des Feldes k:1. Gesetzt werden 36 / (k + 1) Zahlen: 1:1 = 18, 2:1 = 12, 3:1 = 9, 5:1 = 6, 8:1 = 4, 11:1 = 3, 17:1 = 2, 35:1 = 1.',
    guarantee: 'Mindestgewinn je Zyklus in Basiseinsätzen (1 bis k). 1 = Muster wie Trinity: jede Stufe k-mal, dann × (k + 1). Größer = flacher: jede Stufe (k + 1 − g)-mal, dann × (k + 1) / g.',
    cautiousBelowPercent: 'Ohne Stufenschritt: vorsichtig spielen, solange der Kontostand bei Zyklusbeginn unter diesem Prozentsatz des Startkapitals liegt (0 = immer aggressiv). Mit Stufenschritt: Schwelle = Beginn der aktuellen Stufe minus dieser Prozentsatz des Stufenschritts.',
    tierStep: '0 = keine Stufen. Sonst beginnt Stufe k bei Startkapital + k × Stufenschritt. Wer einen Stufenbeginn erreicht, spielt wieder aggressiv; unter der Schwelle der Stufe vorsichtig, bis der Stufenbeginn wieder erreicht ist oder das Kapital auf die Stufe darunter fällt.',
    placement: 'zufall: je Runde ganze Wette oder verteilt (aus dem Seed). ganz: eine Wette über alle Zahlen des Feldes. verteilt: Innenwetten mit anteiligem Einsatz.',
  },
  paramOptions: {
    field: Object.keys(FIELDS),
    placement: ['zufall', 'ganz', 'verteilt'],
  },

  init(ctx) {
    // Gleicher Startwert wie Trinity: bei 2:1 entstehen dieselben Platzierungen.
    ctx.state.random = createRandom((ctx.seed ^ 0x7a1e5eed) >>> 0);
    ctx.state.setup = setup(ctx.params);
    ctx.state.step = 0; // 0 = nächste Runde beginnt einen neuen Zyklus
    ctx.state.mode = 'aggressive';
    ctx.state.lossCents = 0; // Verluste des laufenden Zyklus
    ctx.state.cycles = 0;
    ctx.state.tier = 0;
    ctx.state.cautious = false;
  },

  nextBets(ctx) {
    const st = ctx.state;
    const { m, k, g } = st.setup;
    const minCents = Math.round(ctx.limits.min * 100);
    // Basiseinsatz mindestens so hoch, dass jede Teilwette das Tischminimum erreicht (3:1: 3 × Minimum).
    const baseCents = Math.max(Math.round(ctx.params.baseBet * 100), minimumRoundCents(m, minCents));
    const availableCents = Math.floor(ctx.available * 100 + 1e-6);
    if (availableCents < minCents) return [];

    // Hat die Engine Wetten abgelehnt, beginnt sicherheitshalber ein neuer Zyklus.
    if (ctx.rejected.length > 0) st.step = 0;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (st.step === 0) startCycle(ctx);
      // Geplanter Einsatz, aufgerundet; mindestens so viel, dass ein Treffer die Bilanzregel erfüllt.
      const planned = Math.ceil(baseCents * multiplier(st.mode, st.step, st.setup) - 1e-6);
      const guaranteeCents = st.mode === 'cautious' ? 0 : g * baseCents;
      const needed = Math.ceil((st.lossCents + guaranteeCents) / k - 1e-6);
      let stakeCents = roundForPlacement(Math.max(planned, needed), m);
      const rest = stakeCents > availableCents;
      if (rest) stakeCents = availableCents; // Guthaben reicht nicht: Rest setzen

      let bets = placeBets(st.random, stakeCents, ctx, m);
      if (!bets && rest) {
        // Der Rest lässt sich nicht exakt aufteilen: abrunden (mit ganzer Wette auf ein Vielfaches
        // von m Cent wie bei Trinity, bei 3:1 auf ein Vielfaches von 3 Cent für drei Streets).
        const unit = WHOLE[m].length > 0 ? m : m / splitSize(m);
        const even = Math.floor(availableCents / unit) * unit;
        if (even >= minCents) bets = placeBets(st.random, even, ctx, m);
        // 3:1 und der Rest reicht nicht mehr für drei Streets über dem Minimum: Rest auf eine Street,
        // sonst würde der Lauf mit Restgeld endlos aussetzen.
        if (!bets && WHOLE[m].length === 0) {
          const street = pick(st.random, INSIDE_BETS[3]);
          bets = [{ type: street.type, fields: [...street.fields], amount: Math.min(availableCents, Math.round(ctx.limits.max * 100)) / 100 }];
        }
      }
      if (bets) return bets;

      if (attempt === 1 && !rest) {
        // Selbst der Basiseinsatz passt nicht ins Tischlimit: lieber deutlich melden als still aussetzen.
        throw new Error(`Infinity: Der Einsatz ${(stakeCents / 100).toLocaleString('de-DE')} lässt sich auf ${ctx.params.field} `
          + `mit Tischlimit ${ctx.limits.min.toLocaleString('de-DE')}–${ctx.limits.max.toLocaleString('de-DE')} nicht platzieren. `
          + 'Basiseinsatz oder Tischlimit anpassen.');
      }
      // Tischmaximum erreicht, auch fein verteilt: Zyklus endet, weiter mit dem Basiseinsatz.
      st.step = 0;
    }
    return [];
  },

  // Für Tests und zum Nachvollziehen.
  decideMode,
  setup,

  onResult(ctx, result) {
    const st = ctx.state;
    if (result.payout > 0) st.step = 0; // Treffer beendet den Zyklus
    else if (result.payout < 0) {
      st.step += 1; // Verlust: nächste Runde im Zyklus
      st.lossCents += Math.round(-result.payout * 100);
    }
  },
};
