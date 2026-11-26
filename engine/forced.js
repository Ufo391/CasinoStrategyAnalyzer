// Debug: queue of forced results (see docs/MANUELLES_SPIELEN.md).
// A forced value replaces exactly one spin, afterwards chance returns.

/** Creates a queue. `values` must already be validated by the game. */
export function createForcedQueue(values = []) {
  const items = [...values];
  return {
    push(...more) {
      items.push(...more);
    },
    /** Removes and returns the next forced value, or undefined when empty. */
    next() {
      return items.length > 0 ? items.shift() : undefined;
    },
    peek() {
      return items[0];
    },
    get size() {
      return items.length;
    },
    clear() {
      items.length = 0;
    },
    list() {
      return [...items];
    },
  };
}

/**
 * Parses user input such as "31, 0, 00" into game results.
 * `parseValue(token)` comes from the game and returns null for invalid values.
 * Returns { values, errors } where errors lists the rejected tokens.
 */
export function parseForcedInput(text, parseValue) {
  const values = [];
  const errors = [];
  const tokens = String(text ?? '')
    .replace(/[[\]]/g, ' ')
    .split(/[\s,;]+/)
    .filter((t) => t !== '');
  for (const token of tokens) {
    const value = parseValue(token);
    if (value === null || value === undefined) errors.push(token);
    else values.push(value);
  }
  return { values, errors };
}
