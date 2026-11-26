// Roulette: fields, bet types, payouts, variants and zero rules.
// Rules and names follow docs/SPIELE.md exactly. Pure module, no DOM.

export const VARIANTS = ['european', 'american'];
export const RULES = ['none', 'la_partage', 'en_prison'];
export const DOUBLE_ZERO = '00';

export const COLORS = Object.freeze({ RED: 'rot', BLACK: 'schwarz', GREEN: 'grün' });
export const RED_NUMBERS = Object.freeze([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const RED_SET = new Set(RED_NUMBERS);

/** Index used for lookup tables: 0–36 as they are, 00 is 37. */
export function numberIndex(n) {
  return n === DOUBLE_ZERO ? 37 : n;
}

/** Sort order of the real table: 0, 00, 1, 2, ..., 36. */
export function compareNumbers(a, b) {
  const ka = a === DOUBLE_ZERO ? 0.5 : a;
  const kb = b === DOUBLE_ZERO ? 0.5 : b;
  return ka - kb;
}

export function colorOf(n) {
  if (n === 0 || n === DOUBLE_ZERO) return COLORS.GREEN;
  return RED_SET.has(n) ? COLORS.RED : COLORS.BLACK;
}

/**
 * Catalog of all bet types. `fields` describes the format of bet.fields:
 * - 'numbers': the covered numbers, e.g. [17, 18]
 * - 'index':   [1], [2] or [3] for the first, second or third dozen/column
 * - 'none':    no fields needed, e.g. rot
 */
export const BET_TYPES = Object.freeze([
  { type: 'plein', label: 'Plein', category: 'inside', payout: 35, fields: 'numbers', size: 1 },
  { type: 'split', label: 'Split', category: 'inside', payout: 17, fields: 'numbers', size: 2 },
  { type: 'street', label: 'Street', category: 'inside', payout: 11, fields: 'numbers', size: 3 },
  { type: 'corner', label: 'Corner', category: 'inside', payout: 8, fields: 'numbers', size: 4 },
  { type: 'sixline', label: 'Sixline', category: 'inside', payout: 5, fields: 'numbers', size: 6 },
  { type: 'trio', label: 'Trio', category: 'inside', payout: 11, fields: 'numbers', size: 3 },
  { type: 'first_four', label: 'First Four', category: 'inside', payout: 8, fields: 'numbers', size: 4, variants: ['european'] },
  { type: 'basket', label: 'Basket', category: 'inside', payout: 6, fields: 'numbers', size: 5, variants: ['american'], aliases: ['five_number'] },
  { type: 'rot', label: 'Rot', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'schwarz', label: 'Schwarz', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'gerade', label: 'Gerade', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'ungerade', label: 'Ungerade', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'manque', label: 'Manque (1–18)', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'passe', label: 'Passe (19–36)', category: 'outside', payout: 1, fields: 'none', evenMoney: true },
  { type: 'dutzend', label: 'Dutzend', category: 'outside', payout: 2, fields: 'index' },
  { type: 'kolonne', label: 'Kolonne', category: 'outside', payout: 2, fields: 'index' },
].map((t) => Object.freeze(t)));

/** All valid field combinations of the inside bets for a variant, as on the real table. */
export function insideCombinations(variant) {
  const american = variant === 'american';
  const c = { plein: [], split: [], street: [], corner: [], sixline: [], trio: [], first_four: [], basket: [] };

  c.plein.push([0]);
  if (american) c.plein.push([DOUBLE_ZERO]);
  for (let n = 1; n <= 36; n++) c.plein.push([n]);

  // Splits: neighbours in a row (n, n+1) and in a column (n, n+3).
  for (let n = 1; n <= 36; n++) {
    if (n % 3 !== 0) c.split.push([n, n + 1]);
    if (n <= 33) c.split.push([n, n + 3]);
  }
  if (american) c.split.push([0, 1], [0, 2], [DOUBLE_ZERO, 2], [DOUBLE_ZERO, 3], [0, DOUBLE_ZERO]);
  else c.split.push([0, 1], [0, 2], [0, 3]);

  for (let row = 0; row < 12; row++) c.street.push([3 * row + 1, 3 * row + 2, 3 * row + 3]);

  for (let n = 1; n <= 32; n++) {
    if (n % 3 !== 0) c.corner.push([n, n + 1, n + 3, n + 4]);
  }

  for (let row = 0; row < 11; row++) {
    const s = 3 * row + 1;
    c.sixline.push([s, s + 1, s + 2, s + 3, s + 4, s + 5]);
  }

  if (american) c.trio.push([0, 1, 2], [0, DOUBLE_ZERO, 2], [DOUBLE_ZERO, 2, 3]);
  else c.trio.push([0, 1, 2], [0, 2, 3]);

  if (american) c.basket.push([0, DOUBLE_ZERO, 1, 2, 3]);
  else c.first_four.push([0, 1, 2, 3]);

  return c;
}

/** Numbers covered by an outside bet. */
export function outsideNumbers(type, index) {
  const all = Array.from({ length: 36 }, (_, i) => i + 1);
  switch (type) {
    case 'rot': return all.filter((n) => RED_SET.has(n));
    case 'schwarz': return all.filter((n) => !RED_SET.has(n));
    case 'gerade': return all.filter((n) => n % 2 === 0);
    case 'ungerade': return all.filter((n) => n % 2 === 1);
    case 'manque': return all.filter((n) => n <= 18);
    case 'passe': return all.filter((n) => n >= 19);
    case 'dutzend': return all.filter((n) => Math.ceil(n / 12) === index);
    case 'kolonne': return all.filter((n) => ((n - 1) % 3) + 1 === index);
    default: throw new Error(`Unknown outside bet: ${type}`);
  }
}

const VARIANT_LABELS = { european: 'europäischen', american: 'amerikanischen' };

function round2(x) {
  return Math.round(x * 100) / 100;
}

/**
 * Creates a roulette game.
 * @param {{variant?: 'european'|'american', rule?: 'none'|'la_partage'|'en_prison'}} options
 */
export function createRoulette({ variant = 'european', rule = 'none' } = {}) {
  if (!VARIANTS.includes(variant)) throw new Error(`Unbekannte Variante: ${variant}`);
  if (!RULES.includes(rule)) throw new Error(`Unbekannte Sonderregel: ${rule}`);

  const american = variant === 'american';
  const numbers = [0, ...(american ? [DOUBLE_ZERO] : []), ...Array.from({ length: 36 }, (_, i) => i + 1)];
  const wheelSize = numbers.length;
  const types = BET_TYPES.filter((t) => !t.variants || t.variants.includes(variant));

  const typeByName = new Map();
  for (const t of types) {
    typeByName.set(t.type, t);
    for (const alias of t.aliases ?? []) typeByName.set(alias, t);
  }

  // Valid inside combinations, keyed by the canonical field string "a;b".
  const combos = insideCombinations(variant);
  const comboKeys = new Map();
  for (const [type, list] of Object.entries(combos)) {
    comboKeys.set(type, new Set(list.map((fields) => [...fields].sort(compareNumbers).join(';'))));
  }

  const defCache = new Map();

  function isValidNumber(n) {
    if (n === DOUBLE_ZERO) return american;
    return Number.isInteger(n) && n >= 0 && n <= 36;
  }

  /** Parses "17", 17, "0" or "00". Returns null if the value does not exist on this table. */
  function parseNumber(value) {
    if (value === DOUBLE_ZERO) return american ? DOUBLE_ZERO : null;
    if (typeof value === 'number') return isValidNumber(value) ? value : null;
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (text === '00') return american ? DOUBLE_ZERO : null;
    if (!/^\d{1,2}$/.test(text)) return null;
    const n = Number(text);
    return isValidNumber(n) ? n : null;
  }

  function makeDef(meta, fields, covered) {
    const mask = new Uint8Array(38);
    for (const n of covered) mask[numberIndex(n)] = 1;
    return Object.freeze({
      type: meta.type,
      label: meta.label,
      payout: meta.payout,
      evenMoney: meta.evenMoney === true,
      fields: Object.freeze(fields),
      covered: Object.freeze(covered),
      mask,
    });
  }

  function fail(error) {
    return { ok: false, error };
  }

  /**
   * Checks type and fields of a bet and returns the normalized bet.
   * Table limits and bankroll are checked by the session, not here.
   * @returns {{ok: true, bet: {type, fields, amount}, def: object} | {ok: false, error: string}}
   */
  function validateBet(bet) {
    if (!bet || typeof bet !== 'object') return fail('Wette muss ein Objekt { type, fields, amount } sein.');
    const typeName = typeof bet.type === 'string' ? bet.type.trim().toLowerCase() : '';
    const meta = typeByName.get(typeName);
    if (!meta) {
      const known = BET_TYPES.find((t) => t.type === typeName || (t.aliases ?? []).includes(typeName));
      if (known) return fail(`Wettart "${typeName}" gibt es nur am ${VARIANT_LABELS[known.variants[0]]} Tisch.`);
      return fail(`Unbekannte Wettart "${bet.type}".`);
    }
    const amount = bet.amount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      return fail(`Einsatz muss eine Zahl größer 0 sein (erhalten: ${String(amount)}).`);
    }

    let rawFields = bet.fields;
    if (rawFields === undefined || rawFields === null) rawFields = [];
    else if (!Array.isArray(rawFields)) rawFields = [rawFields];

    let fields;
    let key;
    if (meta.fields === 'none') {
      fields = [];
      key = '';
    } else if (meta.fields === 'index') {
      const index = rawFields.length === 1 ? Number(rawFields[0]) : NaN;
      if (![1, 2, 3].includes(index)) {
        return fail(`${meta.label} braucht fields: [1], [2] oder [3] (erhalten: ${JSON.stringify(bet.fields)}).`);
      }
      fields = [index];
      key = String(index);
    } else {
      const parsed = rawFields.map(parseNumber);
      const invalid = rawFields.filter((_, i) => parsed[i] === null);
      if (invalid.length > 0) {
        return fail(`Ungültige Zahl(en) für ${meta.label}: ${invalid.join(', ')}.`);
      }
      fields = [...parsed].sort(compareNumbers);
      key = fields.join(';');
      if (!comboKeys.get(meta.type).has(key)) {
        return fail(`${meta.label} mit den Feldern ${key || '(leer)'} gibt es am ${VARIANT_LABELS[variant]} Tisch nicht.`);
      }
    }

    const cacheKey = `${meta.type}|${key}`;
    let def = defCache.get(cacheKey);
    if (!def) {
      const covered = meta.fields === 'numbers' ? fields : outsideNumbers(meta.type, fields[0]);
      def = makeDef(meta, fields, covered);
      defCache.set(cacheKey, def);
    }
    return { ok: true, bet: { type: meta.type, fields: [...def.fields], amount }, def };
  }

  function requireDef(bet) {
    const checked = validateBet(bet);
    if (!checked.ok) throw new Error(checked.error);
    return checked;
  }

  function spin(rng) {
    const number = numbers[rng.nextInt(wheelSize)];
    return { number, color: colorOf(number) };
  }

  /** Outcome of one bet against one result (without En Prison state). */
  function evaluate(def, amount, result) {
    if (def.mask[numberIndex(result.number)] === 1) {
      return { won: true, payout: round2(amount * def.payout), status: 'won' };
    }
    if (def.evenMoney && result.color === COLORS.GREEN) {
      if (rule === 'la_partage') return { won: false, payout: round2(-amount / 2), status: 'half' };
      if (rule === 'en_prison') return { won: false, payout: 0, status: 'imprisoned' };
    }
    return { won: false, payout: -amount, status: 'lost' };
  }

  /**
   * Win of a bet, without the stake. A loss is -bet.amount, La Partage gives -bet.amount / 2.
   * With En Prison an even-money bet on zero returns 0 here, see settle() for the follow-up spin.
   */
  function payout(bet, result) {
    const { bet: normalized, def } = requireDef(bet);
    return evaluate(def, normalized.amount, result).payout;
  }

  function createState() {
    return { prison: [] };
  }

  /** Stakes that are locked by En Prison and cannot be used for new bets. */
  function lockedAmount(state) {
    let sum = 0;
    for (const p of state.prison) sum += p.bet.amount;
    return round2(sum);
  }

  /**
   * Settles all bets of one spin.
   * @param {Array<{bet, def}>} entries validated bets of this spin
   * @param {{number, color}} result
   * @param {{prison: Array}} state game state, updated in place
   * @returns {{outcomes: Array<{bet, won, payout, status}>, total: number}}
   */
  function settle(entries, result, state) {
    const outcomes = [];
    let total = 0;
    const nextPrison = [];

    // Bets imprisoned on the last zero: freed on a win (stake back), lost otherwise.
    for (const p of state.prison) {
      const freed = p.def.mask[numberIndex(result.number)] === 1;
      const outcome = {
        bet: { type: 'en_prison', fields: [p.bet.type], amount: p.bet.amount },
        won: freed,
        payout: freed ? 0 : -p.bet.amount,
        status: freed ? 'released' : 'lost',
      };
      outcomes.push(outcome);
      total += outcome.payout;
    }

    for (const { bet, def } of entries) {
      const o = evaluate(def, bet.amount, result);
      outcomes.push({ bet, won: o.won, payout: o.payout, status: o.status });
      total += o.payout;
      if (o.status === 'imprisoned') nextPrison.push({ bet, def });
    }

    state.prison = nextPrison;
    return { outcomes, total: round2(total) };
  }

  /** German description for logs and UI, e.g. "Split 17/18" or "Dutzend 2 (13–24)". */
  function describeBet(bet) {
    if (bet.type === 'en_prison') return `En Prison (${bet.fields[0]})`;
    const meta = typeByName.get(bet.type) ?? BET_TYPES.find((t) => t.type === bet.type);
    if (!meta) return String(bet.type);
    if (meta.fields === 'none') return meta.label;
    if (meta.fields === 'index') {
      const i = Number(bet.fields[0]);
      if (meta.type === 'dutzend') return `Dutzend ${i} (${12 * i - 11}–${12 * i})`;
      return `Kolonne ${i}`;
    }
    return `${meta.label} ${[...bet.fields].sort(compareNumbers).join('/')}`;
  }

  return Object.freeze({
    name: 'roulette',
    label: 'Roulette',
    variant,
    variants: VARIANTS,
    rule,
    numbers: Object.freeze(numbers),
    bets: Object.freeze(types),
    combinations: combos,
    isValidNumber,
    parseNumber,
    parseResult: parseNumber,
    colorOf,
    spin,
    validateBet,
    payout,
    createState,
    lockedAmount,
    settle,
    describeBet,
    resultFor(number) {
      return { number, color: colorOf(number) };
    },
  });
}
