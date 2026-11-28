// Loads strategy code entered in the browser (see docs/STRATEGIEN.md).
// The code is compiled with `new Function` inside the worker. Browser globals such as
// fetch, self or localStorage are shadowed and Math.random throws. This is a guard
// against mistakes, not a security sandbox (see docs/ARCHITEKTUR.md).

export const STRATEGY_FILE_FORMAT = 'casino-strategy';
export const STRATEGY_FILE_VERSION = 1;

const SHADOWED_GLOBALS = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'postMessage', 'close',
  'self', 'globalThis', 'window', 'document', 'localStorage', 'sessionStorage', 'indexedDB', 'caches',
  'navigator', 'location', 'Worker', 'SharedWorker', 'BroadcastChannel', 'crypto', 'performance',
  'setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame', 'require', 'process', 'module', 'exports',
  'Math',
];

const RESULT_VAR = '__strategy__';

export class StrategyError extends Error {
  /**
   * @param {string} message
   * @param {{line?: number|null, phase?: 'syntax'|'load'|'runtime', method?: string}} [info]
   */
  constructor(message, { line = null, phase = 'load', method = null } = {}) {
    super(message);
    this.name = 'StrategyError';
    this.line = line;
    this.phase = phase;
    this.method = method;
  }

  toJSON() {
    return { name: this.name, message: this.message, line: this.line, phase: this.phase, method: this.method };
  }
}

function createSafeMath() {
  const safe = {};
  for (const key of Object.getOwnPropertyNames(Math)) safe[key] = Math[key];
  safe.random = () => {
    throw new Error('Math.random ist in Strategien nicht erlaubt. Zufall kommt nur aus dem Seed, damit Läufe reproduzierbar bleiben.');
  };
  return Object.freeze(safe);
}

const SAFE_MATH = createSafeMath();
const SHADOW_VALUES = SHADOWED_GLOBALS.map((name) => (name === 'Math' ? SAFE_MATH : undefined));

const EXPORT_DEFAULT = /(^|\n)([ \t]*)export[ \t]+default\b/;

/**
 * Turns the user code into a function body without changing line numbers.
 * Supported forms: `export default {...}`, `return {...}` or a bare object `{...}`.
 */
export function toFunctionBody(code, { withReturn = true } = {}) {
  const prefix = `"use strict";let ${RESULT_VAR};`;
  if (EXPORT_DEFAULT.test(code)) {
    const replaced = code.replace(EXPORT_DEFAULT, (_, start, indent) => `${start}${indent}${RESULT_VAR} =`);
    return prefix + replaced + (withReturn ? `\n;return ${RESULT_VAR};` : '');
  }
  if (code.trimStart().startsWith('{')) {
    return `${prefix}return (${code}\n);`;
  }
  return prefix + code;
}

function compileBody(body) {
  // eslint-disable-next-line no-new-func
  return new Function(...SHADOWED_GLOBALS, body);
}

function syntaxMessage(code) {
  try {
    compileBody(toFunctionBody(code, { withReturn: false }));
    return null;
  } catch (err) {
    return err.message;
  }
}

// Endings appended to a prefix of the code. A prefix without the error fails at the
// ending, and the two endings fail with different messages.
const PREFIX_ENDINGS = ['', '\n@'];

/**
 * Line (1-based) of a syntax error. Browsers do not report the line for `new Function`,
 * so the shortest prefix of the code that fails with the same message is searched.
 */
export function findSyntaxErrorLine(code) {
  const fullMessage = syntaxMessage(code);
  if (fullMessage === null) return null;
  const lines = code.split('\n');
  for (let n = 1; n <= lines.length; n++) {
    const prefix = lines.slice(0, n).join('\n');
    if (PREFIX_ENDINGS.every((ending) => syntaxMessage(prefix + ending) === fullMessage)) return n;
  }
  // Error at the end of the code (e.g. a missing bracket): last line with content.
  let last = lines.length;
  while (last > 1 && lines[last - 1].trim() === '') last -= 1;
  return last;
}

let lineOffset;
/** Number of lines the engine adds in front of a `new Function` body (browser dependent). */
function functionLineOffset() {
  if (lineOffset !== undefined) return lineOffset;
  lineOffset = null;
  try {
    compileBody('"use strict";\nthrow new Error("probe");')(...SHADOW_VALUES);
  } catch (err) {
    const line = stackLine(err);
    if (line !== null) lineOffset = line - 2;
  }
  return lineOffset;
}

function stackLine(err) {
  const stack = err && typeof err.stack === 'string' ? err.stack : '';
  const match = stack.match(/<anonymous>:(\d+):\d+/) || stack.match(/> (?:Function|eval):(\d+):\d+/);
  return match ? Number(match[1]) : null;
}

/** Line in the user code where a runtime error happened, if the browser reports it. */
export function runtimeErrorLine(err) {
  const offset = functionLineOffset();
  const line = stackLine(err);
  if (offset === null || line === null) return null;
  const result = line - offset;
  return result >= 1 ? result : null;
}

/** Wraps an error thrown by strategy code. */
export function wrapRuntimeError(err, method) {
  if (err instanceof StrategyError) return err;
  const message = err && err.message ? err.message : String(err);
  return new StrategyError(`Fehler in ${method}: ${message}`, {
    line: runtimeErrorLine(err),
    phase: 'runtime',
    method,
  });
}

function isPlainValue(value, depth = 0) {
  if (depth > 5) return false;
  if (value === null) return true;
  const t = typeof value;
  if (t === 'number') return Number.isFinite(value);
  if (t === 'string' || t === 'boolean') return true;
  if (Array.isArray(value)) return value.every((v) => isPlainValue(v, depth + 1));
  if (t === 'object') return Object.values(value).every((v) => isPlainValue(v, depth + 1));
  return false;
}

/** Checks the required fields of a strategy object. Throws StrategyError. */
export function validateStrategyObject(value) {
  if (!value || typeof value !== 'object') {
    throw new StrategyError('Die Strategie muss ein Objekt liefern, z. B. export default { name, nextBets(ctx) { ... } }.');
  }
  if (typeof value.name !== 'string' || value.name.trim() === '') {
    throw new StrategyError('Pflichtfeld "name" fehlt oder ist leer.');
  }
  if (typeof value.nextBets !== 'function') {
    throw new StrategyError('Pflichtfeld "nextBets(ctx)" fehlt oder ist keine Funktion.');
  }
  for (const optional of ['init', 'onResult']) {
    if (value[optional] !== undefined && typeof value[optional] !== 'function') {
      throw new StrategyError(`"${optional}" muss eine Funktion sein.`);
    }
  }
  if (value.params !== undefined) {
    if (!value.params || typeof value.params !== 'object' || Array.isArray(value.params)) {
      throw new StrategyError('"params" muss ein Objekt sein, z. B. { baseBet: 10 }.');
    }
    if (!isPlainValue(value.params)) {
      throw new StrategyError('"params" darf nur Zahlen, Texte, Wahrheitswerte, Listen und Objekte enthalten.');
    }
  }
  if (value.paramLabels !== undefined) {
    const labels = value.paramLabels;
    if (!labels || typeof labels !== 'object' || Array.isArray(labels) || !Object.values(labels).every((v) => typeof v === 'string')) {
      throw new StrategyError('"paramLabels" muss ein Objekt mit Texten sein, z. B. { betType: \'Wettart\' }.');
    }
  }
  if (value.paramHelp !== undefined) {
    const help = value.paramHelp;
    if (!help || typeof help !== 'object' || Array.isArray(help) || !Object.values(help).every((v) => typeof v === 'string')) {
      throw new StrategyError('"paramHelp" muss ein Objekt mit Texten sein, z. B. { betType: \'Auf welche Chance gesetzt wird.\' }.');
    }
  }
  if (value.paramOptions !== undefined) {
    const options = value.paramOptions;
    if (!options || typeof options !== 'object' || Array.isArray(options)
      || !Object.values(options).every((v) => Array.isArray(v) && v.length > 0 && isPlainValue(v))) {
      throw new StrategyError('"paramOptions" muss ein Objekt mit Listen sein, z. B. { betType: [\'rot\', \'schwarz\'] }.');
    }
  }
  return value;
}

/**
 * Compiles strategy code.
 * @returns {{factory: () => object, meta: {name: string, params: object, description: string}}}
 *   `factory` returns a fresh strategy object for every run.
 * @throws {StrategyError} with line number for syntax errors
 */
export function compileStrategy(code) {
  if (typeof code !== 'string' || code.trim() === '') {
    throw new StrategyError('Der Code ist leer.');
  }
  let fn;
  try {
    fn = compileBody(toFunctionBody(code));
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new StrategyError(`Syntaxfehler: ${err.message}`, { line: findSyntaxErrorLine(code), phase: 'syntax' });
    }
    throw err;
  }

  const factory = () => {
    let value;
    try {
      value = fn(...SHADOW_VALUES);
      if (typeof value === 'function') value = value();
    } catch (err) {
      throw new StrategyError(`Fehler beim Laden: ${err.message}`, { line: runtimeErrorLine(err), phase: 'load' });
    }
    return validateStrategyObject(value);
  };

  const sample = factory();
  return {
    factory,
    meta: {
      name: sample.name.trim(),
      params: JSON.parse(JSON.stringify(sample.params ?? {})),
      description: typeof sample.description === 'string' ? sample.description : '',
      paramLabels: { ...(sample.paramLabels ?? {}) },
      paramHelp: { ...(sample.paramHelp ?? {}) },
      paramOptions: JSON.parse(JSON.stringify(sample.paramOptions ?? {})),
    },
  };
}

/** Content of a downloadable .json file. */
export function strategyToJson({ name, params = {}, code }) {
  return JSON.stringify(
    { format: STRATEGY_FILE_FORMAT, version: STRATEGY_FILE_VERSION, name, params, code },
    null,
    2,
  );
}

/**
 * Reads an uploaded .js or .json file.
 * @returns {{name: string|null, params: object|null, code: string}}
 * @throws {StrategyError} if required fields are missing
 */
export function parseStrategyFile(fileName, text) {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.json')) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      throw new StrategyError(`Die JSON-Datei ist ungültig: ${err.message}`);
    }
    if (!data || typeof data !== 'object') throw new StrategyError('Die JSON-Datei enthält kein Objekt.');
    if (typeof data.code !== 'string' || data.code.trim() === '') {
      throw new StrategyError('Pflichtfeld "code" fehlt in der JSON-Datei.');
    }
    if (data.name !== undefined && typeof data.name !== 'string') {
      throw new StrategyError('"name" muss ein Text sein.');
    }
    if (data.params !== undefined && (typeof data.params !== 'object' || data.params === null || Array.isArray(data.params))) {
      throw new StrategyError('"params" muss ein Objekt sein.');
    }
    return { name: data.name ?? null, params: data.params ?? null, code: data.code };
  }
  if (typeof text !== 'string' || text.trim() === '') throw new StrategyError('Die Datei ist leer.');
  return { name: null, params: null, code: text };
}
