import { test, assert } from './harness.js';
import {
  compileStrategy, findSyntaxErrorLine, parseStrategyFile, strategyToJson, toFunctionBody, StrategyError,
} from '../engine/strategy-loader.js';
import { runSimulation } from '../engine/simulator.js';
import { BUILTIN_STRATEGIES } from '../strategies/index.js';

async function loadBuiltin(readText, file) {
  return compileStrategy(await readText(`strategies/${file}`));
}

/** Bet amounts of the first run with the given forced results. */
function amounts(compiled, forced, config = {}) {
  const r = runSimulation({
    runs: 1, startBankroll: 1000, limits: { min: 1, max: 1000 }, end: { spins: forced.length },
    forced: { values: forced }, record: { runs: 1, maxSpins: 1000 }, ...config,
  }, compiled.factory);
  return r.logs[0].spins.map((s) => (s.bets[0] ? s.bets[0].amount : 0));
}

const R = 1; // rot
const B = 2; // schwarz

test('strategien: alle mitgelieferten Strategien laden fehlerfrei', async ({ readText }) => {
  for (const s of BUILTIN_STRATEGIES) {
    const c = await loadBuiltin(readText, s.file);
    assert.ok(c.meta.name.length > 0, `${s.file} hat einen Namen`);
    assert.ok(typeof c.factory === 'function');
    const r = runSimulation({ runs: 20, seed: 5, end: { spins: 200 } }, c.factory);
    assert.equal(r.stats.count, 20, `${s.file} läuft`);
    // Gleiche Datei als ES-Modul importierbar
    const mod = await import(`../strategies/${s.file}`);
    assert.equal(mod.default.name, c.meta.name);
  }
});

test('strategien: Flat setzt immer den Basiseinsatz', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'flat.js');
  assert.deepEqual(amounts(c, [B, R, B, B]), [10, 10, 10, 10]);
  assert.deepEqual(amounts(c, [B, R], { baseBet: 25 }), [25, 25]);
});

test('strategien: Martingale verdoppelt nach Verlust und beginnt über dem Maximum neu', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'martingale.js');
  assert.deepEqual(amounts(c, [B, B, R, B, R]), [10, 20, 40, 10, 20]);
  assert.deepEqual(amounts(c, [B, B, B, B, B], { limits: { min: 1, max: 50 } }), [10, 20, 40, 10, 20]);
  // Nicht genug Guthaben: Rest setzen
  assert.deepEqual(amounts(c, [B, B, B, B], { startBankroll: 50 }), [10, 20, 20]);
});

test("strategien: D'Alembert +1 nach Verlust, −1 nach Gewinn", async ({ readText }) => {
  const c = await loadBuiltin(readText, 'dalembert.js');
  assert.deepEqual(amounts(c, [B, B, B, R, R, R, R]), [10, 20, 30, 40, 30, 20, 10]);
});

test('strategien: Fibonacci vor nach Verlust, zwei zurück nach Gewinn', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'fibonacci.js');
  assert.deepEqual(amounts(c, [B, B, B, B, R, R]), [10, 10, 20, 30, 50, 20]);
});

test('strategien: Martingale bei En Prison – gefangener Einsatz ist kein Verlust', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'martingale.js');
  assert.deepEqual(amounts(c, [0, R, B], { rule: 'en_prison' }), [10, 10, 10]);
});

test('strategien: Vorlage setzt nach drei gleichen Farben auf die Gegenfarbe', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'custom-example.js');
  const r = runSimulation({
    runs: 1, end: { spins: 5 }, forced: { values: [R, R, R, B, B] }, record: { runs: 1, maxSpins: 100 },
  }, c.factory);
  const spins = r.logs[0].spins;
  assert.deepEqual(spins.slice(0, 3).map((s) => s.bets.length), [0, 0, 0]);
  assert.deepEqual(spins[3].bets.map((b) => b.type), ['schwarz', 'dutzend']);
  assert.equal(spins[3].bets[0].payout, 10);
  assert.equal(spins[4].bets.length, 0, 'Serie gebrochen: aussetzen');
});

test('loader: Formen export default, return und Objekt', () => {
  assert.equal(compileStrategy('export default { name: "A", nextBets() { return []; } };').meta.name, 'A');
  assert.equal(compileStrategy('export default\n{ name: "A2", nextBets() { return []; } };').meta.name, 'A2');
  assert.equal(compileStrategy('const x = 1;\nreturn { name: "B" + x, nextBets() { return []; } };').meta.name, 'B1');
  assert.equal(compileStrategy('{ name: "C", nextBets() { return []; } }').meta.name, 'C');
  assert.equal(compileStrategy('export default function () { return { name: "D", nextBets() { return []; } }; }').meta.name, 'D');
  assert.deepEqual(compileStrategy('export default { name: "E", params: { baseBet: 5, t: "rot" }, nextBets() { return []; } }').meta.params, { baseBet: 5, t: 'rot' });
});

test('loader: Zeilennummern bleiben erhalten', () => {
  const code = 'line1;\nline2;\n  export default {\nx';
  const body = toFunctionBody(code, { withReturn: false });
  assert.equal(body.split('\n').length, code.split('\n').length);
});

test('loader: Syntaxfehler mit Zeile', () => {
  const code = [
    'export default {',
    '  name: "Fehler",',
    '  nextBets(ctx) {',
    '    const a = ;',
    '    return [];',
    '  },',
    '};',
  ].join('\n');
  const err = assert.throws(() => compileStrategy(code));
  assert.ok(err instanceof StrategyError);
  assert.equal(err.phase, 'syntax');
  assert.equal(err.line, 4);
  assert.equal(findSyntaxErrorLine('export default {\n  name: "x",\n  nextBets() {\n    return [];\n'), 4);
  assert.equal(findSyntaxErrorLine('export default { name: "ok", nextBets() { return []; } };'), null);
});

test('loader: Laufzeitfehler mit Zeile', () => {
  const code = [
    'export default {',
    '  name: "Laufzeit",',
    '  nextBets(ctx) {',
    '    if (ctx.spin > 1) {',
    '      return ctx.gibtsNicht.length;',
    '    }',
    '    return [];',
    '  },',
    '};',
  ].join('\n');
  const c = compileStrategy(code);
  const err = assert.throws(() => runSimulation({ runs: 1, end: { spins: 5 } }, c.factory));
  assert.equal(err.phase, 'runtime');
  assert.equal(err.method, 'nextBets');
  assert.equal(err.line, 5);
  assert.equal(err.spin, 2);
});

test('loader: Pflichtfelder werden geprüft', () => {
  assert.throws(() => compileStrategy(''), /leer/);
  assert.throws(() => compileStrategy('export default { nextBets() { return []; } }'), /name/);
  assert.throws(() => compileStrategy('export default { name: "x" }'), /nextBets/);
  assert.throws(() => compileStrategy('export default { name: "x", nextBets: 5 }'), /nextBets/);
  assert.throws(() => compileStrategy('export default { name: "x", nextBets() {}, init: 1 }'), /init/);
  assert.throws(() => compileStrategy('export default { name: "x", nextBets() {}, params: [1] }'), /params/);
  assert.throws(() => compileStrategy('export default { name: "x", nextBets() {}, params: { f() {} } }'), /params/);
  assert.throws(() => compileStrategy('export default 5'), /Objekt/);
  assert.throws(() => compileStrategy('throw new Error("beim Laden")'), /beim Laden/);
});

test('loader: kein Zufall, kein Netzwerk, keine Seite', () => {
  const c = compileStrategy(`export default {
    name: "Umgebung",
    params: { seen: "" },
    nextBets(ctx) {
      ctx.state.info = [typeof fetch, typeof self, typeof globalThis, typeof localStorage, typeof XMLHttpRequest].join();
      return [];
    },
    onResult(ctx) { if (ctx.state.info !== "undefined,undefined,undefined,undefined,undefined") throw new Error(ctx.state.info); },
  };`);
  runSimulation({ runs: 1, end: { spins: 2 } }, c.factory);
  const r = compileStrategy('export default { name: "Zufall", nextBets() { return Math.random() < 0.5 ? [] : []; } }');
  assert.throws(() => runSimulation({ runs: 1, end: { spins: 2 } }, r.factory), /Math\.random/);
  const m = compileStrategy('export default { name: "Math", nextBets() { return Math.max(1, 2) === 2 ? [] : null; } }');
  runSimulation({ runs: 1, end: { spins: 2 } }, m.factory);
});

test('datei: JSON Download und Upload', () => {
  const code = 'export default { name: "Datei", params: { baseBet: 5 }, nextBets() { return []; } };';
  const json = strategyToJson({ name: 'Datei', params: { baseBet: 5 }, code });
  const data = JSON.parse(json);
  assert.equal(data.format, 'casino-strategy');
  assert.equal(data.version, 1);
  const parsed = parseStrategyFile('datei.json', json);
  assert.deepEqual(parsed, { name: 'Datei', params: { baseBet: 5 }, code });
  assert.equal(compileStrategy(parsed.code).meta.name, 'Datei');
  assert.deepEqual(parseStrategyFile('x.js', code), { name: null, params: null, code });
  assert.throws(() => parseStrategyFile('x.json', '{ kaputt'), /JSON/);
  assert.throws(() => parseStrategyFile('x.json', '{"name":"a"}'), /code/);
  assert.throws(() => parseStrategyFile('x.json', '{"code":"x","params":[1]}'), /params/);
  assert.throws(() => parseStrategyFile('x.js', '   '), /leer/);
});
