// Minimal test harness without dependencies. Runs in Node (tests/run.mjs) and in the browser (tests/index.html).

const registered = [];

/** Registers a test. `fn` receives a context with `readText(path)` for files relative to the project root. */
export function test(name, fn) {
  registered.push({ name, fn });
}

export class AssertionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AssertionError';
  }
}

function show(value) {
  try {
    if (ArrayBuffer.isView(value)) return `${value.constructor.name}[${Array.from(value).join(', ')}]`;
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

export const assert = {
  ok(value, message = 'expected truthy value') {
    if (!value) throw new AssertionError(`${message} (got ${show(value)})`);
  },
  equal(actual, expected, message = '') {
    if (!Object.is(actual, expected)) {
      throw new AssertionError(`${message ? `${message}: ` : ''}expected ${show(expected)}, got ${show(actual)}`);
    }
  },
  notEqual(actual, expected, message = '') {
    if (Object.is(actual, expected)) throw new AssertionError(`${message ? `${message}: ` : ''}did not expect ${show(actual)}`);
  },
  deepEqual(actual, expected, message = '') {
    if (!deepEqual(actual, expected)) {
      throw new AssertionError(`${message ? `${message}: ` : ''}expected ${show(expected)}, got ${show(actual)}`);
    }
  },
  close(actual, expected, epsilon = 1e-9, message = '') {
    if (!(Math.abs(actual - expected) <= epsilon)) {
      throw new AssertionError(`${message ? `${message}: ` : ''}expected ${expected} ± ${epsilon}, got ${actual}`);
    }
  },
  throws(fn, check, message = 'expected function to throw') {
    let error;
    try {
      fn();
    } catch (err) {
      error = err;
    }
    if (!error) throw new AssertionError(message);
    if (check instanceof RegExp && !check.test(error.message)) {
      throw new AssertionError(`${message}: error message ${show(error.message)} does not match ${check}`);
    }
    if (typeof check === 'function' && !(check.prototype instanceof Error || check === Error) && check(error) === false) {
      throw new AssertionError(`${message}: error check failed for ${show(error.message)}`);
    }
    return error;
  },
};

/**
 * Runs all registered tests.
 * @param {{readText: (path: string) => Promise<string>, onResult?: (r: object) => void, filter?: string}} context
 */
export async function runTests({ readText, onResult, filter } = {}) {
  const results = [];
  const started = Date.now();
  for (const t of registered) {
    if (filter && !t.name.includes(filter)) continue;
    const t0 = Date.now();
    let error = null;
    try {
      await t.fn({ readText });
    } catch (err) {
      error = err;
    }
    const result = { name: t.name, ok: error === null, error, ms: Date.now() - t0 };
    results.push(result);
    if (onResult) onResult(result);
  }
  const failed = results.filter((r) => !r.ok).length;
  return { results, passed: results.length - failed, failed, ms: Date.now() - started };
}
