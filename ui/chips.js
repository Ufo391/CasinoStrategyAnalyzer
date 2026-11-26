// Chips for manual play: default set, own chips, colours. Pure module without DOM (tested in tests/chips.test.js).

/** Typical casino chip colours. New chips take an unused one at random. */
export const CASINO_COLORS = Object.freeze([
  { name: 'Weiß', hex: '#f3f1ea' },
  { name: 'Rot', hex: '#c0392b' },
  { name: 'Blau', hex: '#1f5fbf' },
  { name: 'Grün', hex: '#1d7a3e' },
  { name: 'Schwarz', hex: '#222222' },
  { name: 'Lila', hex: '#6b3fa0' },
  { name: 'Gelb', hex: '#e2b007' },
  { name: 'Orange', hex: '#e07020' },
  { name: 'Rosa', hex: '#d9578f' },
  { name: 'Hellblau', hex: '#3ea0d8' },
  { name: 'Braun', hex: '#7a4a24' },
  { name: 'Grau', hex: '#8a8f8c' },
  { name: 'Bordeaux', hex: '#7b1e2b' },
  { name: 'Türkis', hex: '#12898c' },
]);

/** Default set, coloured as in many casinos. Default chips cannot be deleted. */
export const DEFAULT_CHIPS = Object.freeze([
  { value: 1, color: '#f3f1ea', builtin: true },
  { value: 5, color: '#c0392b', builtin: true },
  { value: 10, color: '#1f5fbf', builtin: true },
  { value: 25, color: '#1d7a3e', builtin: true },
  { value: 100, color: '#222222', builtin: true },
  { value: 500, color: '#6b3fa0', builtin: true },
].map((c) => Object.freeze(c)));

export const MAX_CHIPS = 16;
export const MAX_CHIP_VALUE = 1_000_000;

/** Picks a random casino colour, preferring colours no chip uses yet. */
export function pickChipColor(chips, random = Math.random) {
  const used = new Set(chips.map((c) => c.color.toLowerCase()));
  const free = CASINO_COLORS.filter((c) => !used.has(c.hex.toLowerCase()));
  const pool = free.length > 0 ? free : CASINO_COLORS;
  return pool[Math.floor(random() * pool.length) % pool.length].hex;
}

/** Dark text on light chips (white, yellow), white text otherwise. */
export function isLightColor(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6;
}

/** Chip colour for a bet amount: exact chip, else the largest chip below it, else the smallest chip. */
export function chipForAmount(chips, amount) {
  const sorted = [...chips].sort((a, b) => a.value - b.value);
  if (sorted.length === 0) return { value: amount, color: '#8a8f8c' };
  const exact = sorted.find((c) => c.value === amount);
  if (exact) return exact;
  let best = sorted[0];
  for (const c of sorted) if (c.value <= amount) best = c;
  return best;
}

/** Short label: 1, 2,5, 25, 1k, 2,5k, 10k */
export function chipLabel(amount) {
  if (amount >= 10000) return `${Math.round(amount / 1000)}k`;
  if (amount >= 1000) return `${(Math.round(amount / 100) / 10).toString().replace('.', ',')}k`;
  return String(Math.round(amount * 100) / 100).replace('.', ',');
}

/** Returns an error message for a new chip value, or null if it is fine. */
export function validateChipValue(value, chips) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 'Der Wert muss größer 0 sein.';
  if (value > MAX_CHIP_VALUE) return `Höchstens ${MAX_CHIP_VALUE.toLocaleString('de-DE')}.`;
  if (Math.round(value * 100) !== value * 100) return 'Höchstens zwei Nachkommastellen.';
  if (chips.some((c) => c.value === value)) return `Einen Jeton ${chipLabel(value)} gibt es schon.`;
  if (chips.length >= MAX_CHIPS) return `Höchstens ${MAX_CHIPS} Jetons.`;
  return null;
}

/** Adds a chip with a random colour; returns the new, sorted list. */
export function addChip(chips, value, random = Math.random) {
  const chip = { value, color: pickChipColor(chips, random), builtin: false };
  return [...chips, chip].sort((a, b) => a.value - b.value);
}

/** Removes an own chip; default chips stay. */
export function removeChip(chips, value) {
  return chips.filter((c) => c.builtin || c.value !== value);
}

/** Checks stored chips and falls back to the default set. */
export function normalizeChips(stored) {
  if (!Array.isArray(stored)) return DEFAULT_CHIPS.map((c) => ({ ...c }));
  const own = stored.filter((c) => c && !c.builtin && typeof c.value === 'number' && c.value > 0
    && typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color));
  const values = new Set(DEFAULT_CHIPS.map((c) => c.value));
  const unique = own.filter((c) => !values.has(c.value) && values.add(c.value));
  return [...DEFAULT_CHIPS.map((c) => ({ ...c })), ...unique.map((c) => ({ value: c.value, color: c.color, builtin: false }))]
    .sort((a, b) => a.value - b.value)
    .slice(0, MAX_CHIPS);
}
