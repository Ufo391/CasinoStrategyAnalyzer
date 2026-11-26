// Deterministic random number generator with a 32-bit seed.
// Algorithm: Mulberry32 (see docs/ENTWICKLUNG.md, section "Zufallsgenerator").
// The engine never uses Math.random, so identical seeds give identical runs.

export const MAX_SEED = 0xffffffff;

/** Avalanche mix of a 32-bit integer (finalizer of MurmurHash3). */
export function mix32(value) {
  let x = value >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/** FNV-1a hash of a string, used to turn text seeds into numbers. */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Normalizes user input to a seed in [0, 2^32 - 1].
 * Whole numbers in range are used as they are, everything else is hashed.
 * Returns null for empty input.
 */
export function parseSeed(input) {
  if (input === null || input === undefined) return null;
  const text = String(input).trim();
  if (text === '') return null;
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    if (Number.isSafeInteger(n) && n <= MAX_SEED) return n;
  }
  return hashString(text);
}

/** Seed of a single run, derived from the session seed and the run number (1-based). */
export function deriveSeed(sessionSeed, run) {
  return mix32((mix32(sessionSeed) + Math.imul(run, 0x9e3779b9)) >>> 0);
}

/** Creates a seeded generator. */
export function createRng(seed) {
  let state = seed >>> 0;

  function nextUint32() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  return {
    seed: seed >>> 0,
    nextUint32,
    /** Float in [0, 1). */
    next() {
      return nextUint32() / 4294967296;
    },
    /** Unbiased integer in [0, n) using rejection sampling. */
    nextInt(n) {
      if (!Number.isInteger(n) || n <= 0 || n > 4294967296) {
        throw new RangeError('nextInt needs an integer between 1 and 2^32');
      }
      const limit = 4294967296 - (4294967296 % n);
      let x;
      do {
        x = nextUint32();
      } while (x >= limit);
      return x % n;
    },
  };
}

/** Random session seed for the UI. Uses crypto when available. Not used inside the engine. */
export function randomSeed() {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    return c.getRandomValues(new Uint32Array(1))[0];
  }
  return Math.floor(Math.random() * 4294967296) >>> 0;
}
