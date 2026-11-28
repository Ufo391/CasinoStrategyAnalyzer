// Tischlimits (siehe docs/SPIELE.md#tischlimits).
//
// Ein Tisch hat drei Ebenen von Grenzen:
//  1. Standard: Minimum und Maximum je Einzelwette (`min`, `max`). Gilt für jede Wettart ohne eigene Grenze.
//  2. Je Feldtyp: eigene Grenzen je Auszahlung (`types`), z. B. 1:1 „5 bis 3.000“ oder 35:1 „1 bis 100“.
//     Ein leerer Wert (null) übernimmt den Standard.
//  3. Gesamteinsatz je Spin (`total`): Summe aller neuen Einsätze eines Spins, `min` und/oder `max`.
//     null = keine Grenze.
// Rein und ohne Abhängigkeiten zur Oberfläche: läuft im Worker, in der Oberfläche und in den Tests.

/** Feldtypen, nach Auszahlung gruppiert. Basket (6:1) gibt es nur am amerikanischen Tisch. */
export const LIMIT_GROUPS = Object.freeze([
  { key: '35', payout: 35, label: '35:1', name: 'Plein' },
  { key: '17', payout: 17, label: '17:1', name: 'Split' },
  { key: '11', payout: 11, label: '11:1', name: 'Street, Trio' },
  { key: '8', payout: 8, label: '8:1', name: 'Corner, First Four' },
  { key: '6', payout: 6, label: '6:1', name: 'Basket', variants: ['american'] },
  { key: '5', payout: 5, label: '5:1', name: 'Sixline' },
  { key: '2', payout: 2, label: '2:1', name: 'Dutzend, Kolonne' },
  { key: '1', payout: 1, label: '1:1', name: 'Einfache Chancen' },
].map((g) => Object.freeze(g)));

const GROUP_BY_KEY = new Map(LIMIT_GROUPS.map((g) => [g.key, g]));

/** Feldtypen, die es bei dieser Variante gibt. */
export function groupsFor(variant) {
  return LIMIT_GROUPS.filter((g) => !g.variants || g.variants.includes(variant));
}

function optionalAmount(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} muss größer 0 sein.`);
  return n;
}

function fmt(n) {
  return n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

/**
 * Prüft Limits und füllt fehlende Teile. Wirft mit einer deutschen Meldung.
 * Ältere Konfigurationen ({ min, max }) bleiben gültig und verhalten sich wie bisher.
 * @param {{min: number, max: number, types?: object, total?: {min?: number|null, max?: number|null}}} input
 * @returns {{min: number, max: number, types: Object<string, {min: number|null, max: number|null}>, total: {min: number|null, max: number|null}}}
 */
export function normalizeLimits(input = {}) {
  const min = Number(input.min);
  const max = Number(input.max);
  if (!(min > 0)) throw new Error('Tischminimum muss größer 0 sein.');
  if (!(max >= min)) throw new Error('Tischmaximum muss mindestens so groß wie das Minimum sein.');
  const types = {};
  for (const [key, value] of Object.entries(input.types ?? {})) {
    const group = GROUP_BY_KEY.get(String(key));
    if (!group) throw new Error(`Unbekannter Feldtyp „${key}“ in den Tischlimits.`);
    const tMin = optionalAmount(value?.min, `Minimum ${group.label}`);
    const tMax = optionalAmount(value?.max, `Maximum ${group.label}`);
    if (tMin === null && tMax === null) continue;
    if ((tMin ?? min) > (tMax ?? max)) {
      throw new Error(`${group.label} (${group.name}): Minimum ${fmt(tMin ?? min)} liegt über dem Maximum ${fmt(tMax ?? max)}.`);
    }
    types[group.key] = { min: tMin, max: tMax };
  }
  const total = {
    min: optionalAmount(input.total?.min, 'Mindest-Gesamteinsatz'),
    max: optionalAmount(input.total?.max, 'Höchster Gesamteinsatz'),
  };
  if (total.min !== null && total.max !== null && total.min > total.max) {
    throw new Error(`Mindest-Gesamteinsatz ${fmt(total.min)} liegt über dem höchsten Gesamteinsatz ${fmt(total.max)}.`);
  }
  const result = { min, max, types, total };
  if (total.max !== null) {
    const smallest = Math.min(...LIMIT_GROUPS.map((g) => limitForPayout(result, g.payout).min));
    if (total.max < smallest) {
      throw new Error(`Höchster Gesamteinsatz ${fmt(total.max)} liegt unter jedem Mindesteinsatz (kleinster: ${fmt(smallest)}).`);
    }
  }
  return result;
}

/** Hat der Tisch Grenzen über den Standard hinaus (Feldtyp oder Gesamteinsatz)? */
export function hasExtraLimits(limits) {
  return Object.keys(limits?.types ?? {}).length > 0 || limits?.total?.min != null || limits?.total?.max != null;
}

/**
 * Grenzen einer Einzelwette mit dieser Auszahlung: Feldtyp-Limit, sonst Standard.
 * Das Gesamtlimit des Spins ist hier nicht enthalten (siehe `betRange`).
 */
export function limitForPayout(limits, payout) {
  const own = limits.types?.[String(payout)];
  return { min: own?.min ?? limits.min, max: own?.max ?? limits.max };
}

/**
 * Was eine einzelne Wette dieser Auszahlung höchstens kosten darf, wenn sie allein auf dem Tisch liegt, und
 * mindestens kosten muss: Feldtyp-Limit, das Maximum zusätzlich begrenzt durch den höchsten Gesamteinsatz.
 * Das ist der Wert von `ctx.limitFor(type)` für Strategien.
 */
export function betRange(limits, payout) {
  const { min, max } = limitForPayout(limits, payout);
  const totalMax = limits.total?.max ?? null;
  return { min, max: totalMax === null ? max : Math.min(max, totalMax) };
}

/**
 * Kleinster Betrag, mit dem an diesem Tisch überhaupt noch eine Wette möglich ist: das kleinste
 * Minimum aller Feldtypen der Variante, mindestens der Mindest-Gesamteinsatz. Darunter ist man pleite.
 */
export function smallestStake(limits, variant = 'european') {
  const smallest = Math.min(...groupsFor(variant).map((g) => limitForPayout(limits, g.payout).min));
  return Math.max(smallest, limits.total?.min ?? 0);
}

/**
 * Mindestbetrag für eine Wette dieser Auszahlung, wenn sie die einzige des Spins ist
 * (Feldtyp-Minimum, mindestens der Mindest-Gesamteinsatz).
 */
export function minimumAlone(limits, payout) {
  return Math.max(limitForPayout(limits, payout).min, limits.total?.min ?? 0);
}

/** Kurze Beschreibung, z. B. „1–1.000 · 1:1 5–3.000 · 35:1 bis 100 · gesamt bis 5.000“. */
export function describeLimits(limits, { variant = null } = {}) {
  const parts = [`${fmt(limits.min)}–${fmt(limits.max)}`];
  const groups = variant ? groupsFor(variant) : LIMIT_GROUPS;
  for (const g of groups) {
    const own = limits.types?.[g.key];
    if (!own) continue;
    if (own.min !== null && own.max !== null) parts.push(`${g.label} ${fmt(own.min)}–${fmt(own.max)}`);
    else if (own.min !== null) parts.push(`${g.label} ab ${fmt(own.min)}`);
    else parts.push(`${g.label} bis ${fmt(own.max)}`);
  }
  const t = limits.total ?? {};
  if (t.min != null && t.max != null) parts.push(`gesamt ${fmt(t.min)}–${fmt(t.max)}`);
  else if (t.min != null) parts.push(`gesamt ab ${fmt(t.min)}`);
  else if (t.max != null) parts.push(`gesamt bis ${fmt(t.max)}`);
  return parts.join(' · ');
}

/**
 * Vorlagen für Tischlimits (typische Tische, keine echten Casinos).
 * Die Beträge folgen dem üblichen Muster: Das Maximum je Feldtyp steigt mit der Zahl der abgedeckten Zahlen,
 * so dass der höchste mögliche Gewinn je Wette ungefähr gleich bleibt.
 */
export const LIMIT_TEMPLATES = Object.freeze([
  {
    name: 'Online-Tisch 0,10 €',
    note: 'Innen ab 0,10 €, außen ab 1 €, höchstens 5.000 € je Spin.',
    limits: {
      min: 0.1, max: 2500,
      types: {
        35: { min: null, max: 100 }, 17: { min: null, max: 200 }, 11: { min: null, max: 300 }, 8: { min: null, max: 400 },
        6: { min: null, max: 500 }, 5: { min: null, max: 600 }, 2: { min: 1, max: 1500 }, 1: { min: 1, max: 2500 },
      },
      total: { min: null, max: 5000 },
    },
  },
  {
    name: 'Spielbank 2 €',
    note: 'Klassischer europäischer Tisch: 2 € je Wette, Maximum Plein 100 €, einfache Chancen 3.000 €.',
    limits: {
      min: 2, max: 3000,
      types: {
        35: { min: null, max: 100 }, 17: { min: null, max: 200 }, 11: { min: null, max: 300 }, 8: { min: null, max: 400 },
        6: { min: null, max: 500 }, 5: { min: null, max: 600 }, 2: { min: null, max: 1500 }, 1: { min: null, max: 3000 },
      },
      total: { min: null, max: null },
    },
  },
  {
    name: 'Las-Vegas-Tisch 10 €',
    note: 'Innen ab 1 € je Wette, aber mindestens 10 € je Spin; außen ab 10 €; höchstens 10.000 € je Spin.',
    limits: {
      min: 1, max: 5000,
      types: {
        35: { min: null, max: 200 }, 17: { min: null, max: 400 }, 11: { min: null, max: 600 }, 8: { min: null, max: 800 },
        6: { min: null, max: 1000 }, 5: { min: null, max: 1200 }, 2: { min: 10, max: 2500 }, 1: { min: 10, max: 5000 },
      },
      total: { min: 10, max: 10000 },
    },
  },
].map((t) => Object.freeze({ ...t, limits: normalizeLimits(t.limits) })));
