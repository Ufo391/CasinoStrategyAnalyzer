import { test, assert } from './harness.js';
import {
  compileStrategy, findSyntaxErrorLine, parseStrategyFile, strategyToJson, toFunctionBody, StrategyError,
} from '../engine/strategy-loader.js';
import { runSimulation } from '../engine/simulator.js';
import { BUILTIN_STRATEGIES } from '../strategies/index.js';
import { LIMIT_TEMPLATES } from '../engine/limits.js';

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

// ---------- Trinity ----------

/** Gesamteinsatz je Spin (ohne gefangene En-Prison-Einsätze). */
function stakes(compiled, forced, config = {}) {
  const r = runSimulation({
    runs: 1, startBankroll: 100000, limits: { min: 1, max: 100000 }, end: { spins: forced.length },
    forced: { values: forced }, record: { runs: 1, maxSpins: 1000 }, ...config,
  }, compiled.factory);
  return r.logs[0].spins.map((s) => Math.round(s.bets.filter((b) => b.type !== 'en_prison').reduce((a, b) => a + b.amount, 0) * 100) / 100);
}

/** Zahlen, die eine Wette abdeckt. */
function coveredBy(bet) {
  if (bet.type === 'dutzend') return Array.from({ length: 12 }, (_, i) => 12 * (bet.fields[0] - 1) + i + 1);
  if (bet.type === 'kolonne') return Array.from({ length: 12 }, (_, i) => 3 * i + bet.fields[0]);
  return bet.fields;
}

const zeros = (n) => new Array(n).fill(0);

test('trinity: Einsätze aggressiv 1, 1, 3, 3, 9, 9, 27 und vorsichtig 1, 1, 1, 3, 3, 9, 9', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const big = { startBankroll: 1000, limits: { min: 1, max: 1000 } };
  assert.deepEqual(stakes(c, zeros(7), big), [10, 10, 30, 30, 90, 90, 270], 'aggressiv; Modus bleibt im Zyklus, auch unter der Schwelle');
  assert.deepEqual(stakes(c, zeros(7), { ...big, params: { cautiousBelowPercent: 101 } }), [10, 10, 10, 30, 30, 90, 90], 'vorsichtig');
  assert.deepEqual(stakes(c, zeros(3), { ...big, baseBet: 5 }), [5, 5, 15]);
});

test('trinity: Zyklusergebnis bei Gewinn in Runde n (aggressiv ≥ +1 B, vorsichtig ≥ 0)', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const expected = {
    aggressive: [20, 10, 40, 10, 100, 10, 280, 10],
    cautious: [20, 10, 0, 30, 0, 90, 0, 270],
  };
  for (const [mode, profits] of Object.entries(expected)) {
    const params = { cautiousBelowPercent: mode === 'cautious' ? 1000 : 0 };
    const cfg = { runs: 1, startBankroll: 100000, limits: { min: 1, max: 100000 }, params, record: { runs: 1, maxSpins: 100 } };
    // Erster Durchlauf nur mit Verlusten: zeigt, welche Zahlen in Runde n gesetzt sind.
    const probe = runSimulation({ ...cfg, end: { spins: 8 }, forced: { values: zeros(8) } }, c.factory).logs[0].spins;
    for (let n = 1; n <= 8; n++) {
      const hit = coveredBy(probe[n - 1].bets[0])[0];
      const r = runSimulation({ ...cfg, end: { spins: n + 1 }, forced: { values: [...zeros(n - 1), hit, 0] } }, c.factory).logs[0].spins;
      assert.equal(r[n - 1].bankroll - 100000, profits[n - 1], `${mode}: Gewinn in Runde ${n}`);
      assert.equal(Math.round(r[n].bets.reduce((a, b) => a + b.amount, 0)), 10, `${mode}: nach dem Gewinn neuer Zyklus mit B`);
    }
  }
});

test('trinity: Modus wird zu Beginn jedes Zyklus neu bestimmt', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const cfg = { runs: 1, startBankroll: 1000, limits: { min: 1, max: 1000 }, params: { cautiousBelowPercent: 101 }, record: { runs: 1, maxSpins: 10 } };
  const first = runSimulation({ ...cfg, end: { spins: 1 }, forced: { values: [0] } }, c.factory).logs[0].spins[0];
  const hit = coveredBy(first.bets[0])[0];
  // 1000 < 1010 → vorsichtig; Gewinn in Runde 1 → 1020 ≥ 1010 → nächster Zyklus aggressiv
  assert.deepEqual(stakes(c, [hit, 0, 0, 0], { ...cfg, startBankroll: 1000 }), [10, 10, 10, 30]);
});

test('trinity: jede Runde zahlt genau 2:1 auf 12 Zahlen aus 1–36', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  for (const limits of [{ min: 1, max: 1000 }, { min: 1, max: 50 }, { min: 0.5, max: 25 }]) {
    const r = runSimulation({
      runs: 6, seed: 7, startBankroll: 5000, limits, end: { spins: 300 }, record: { runs: 6, maxSpins: 2000 },
    }, c.factory);
    let checked = 0;
    for (const log of r.logs) {
      for (const s of log.spins) {
        if (s.bets.length === 0) continue;
        const stake = s.bets.reduce((a, b) => a + b.amount, 0);
        const numbers = s.bets.flatMap(coveredBy);
        assert.equal(numbers.length, 12, 'zwölf Zahlen');
        assert.equal(new Set(numbers).size, 12, 'keine Zahl doppelt');
        assert.ok(numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 36), 'nur 1–36, nie 0 oder 00');
        for (const b of s.bets) {
          assert.close(b.amount, (stake * coveredBy(b).length) / 12, 1e-9, 'Betrag proportional zu den Zahlen');
          assert.equal(Math.round(b.amount * 100), b.amount * 100, 'Betrag in Cent');
          assert.ok(b.amount >= limits.min && b.amount <= limits.max, `Tischlimit ${b.amount}`);
        }
        const payout = s.bets.reduce((a, b) => a + b.payout, 0);
        const expected = numbers.includes(s.number) ? 2 * stake : -stake;
        assert.close(payout, expected, 1e-6, `Auszahlung Spin ${s.spin}`);
        checked += 1;
      }
    }
    assert.ok(checked > 500, `genug Runden geprüft (${checked})`);
  }
});

test('trinity: Tischmaximum je Einzelwette, Rest setzen', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  // 810 passt auch als 12 Pleins (67,50) nicht unter 50 → neuer Zyklus mit 10
  assert.deepEqual(stakes(c, zeros(10), { startBankroll: 5000, limits: { min: 1, max: 50 } }), [10, 10, 30, 30, 90, 90, 270, 270, 10, 10]);
  // 100 Startkapital: nach 10, 10, 30, 30 bleibt 20 → Rest setzen, danach pleite
  const r = runSimulation({ runs: 1, startBankroll: 100, end: { spins: 10 }, forced: { values: zeros(10) }, record: { runs: 1, maxSpins: 20 } }, c.factory);
  assert.deepEqual(r.logs[0].spins.map((s) => s.bets.reduce((a, b) => a + b.amount, 0)), [10, 10, 30, 30, 20]);
  assert.equal(r.runs.reasons[0], 0, 'Pleite');
});

test('trinity: Platzierung zufällig, fest vorgebbar und reproduzierbar', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const types = (placement, seed = 3) => {
    const r = runSimulation({ runs: 3, seed, end: { spins: 200 }, params: { placement }, record: { runs: 3, maxSpins: 600 } }, c.factory);
    return r.logs.flatMap((l) => l.spins.map((s) => s.bets.map((b) => b.type).sort().join('+')));
  };
  const random = types('zufall');
  assert.ok(random.some((t) => t === 'dutzend') && random.some((t) => t === 'kolonne') && random.some((t) => !['dutzend', 'kolonne', ''].includes(t)), 'alle Arten kommen vor');
  assert.ok(types('dutzend').filter(Boolean).every((t) => t === 'dutzend'));
  assert.ok(types('kolonne').filter(Boolean).every((t) => t === 'kolonne'));
  assert.ok(types('verteilt').filter(Boolean).every((t) => !t.includes('dutzend') && !t.includes('kolonne')));
  assert.deepEqual(types('zufall'), random, 'gleicher Seed, gleiche Platzierung');
  assert.notEqual(types('zufall', 4).join(), random.join(), 'anderer Seed, andere Platzierung');
  assert.deepEqual(c.meta.paramOptions.placement, ['zufall', 'dutzend', 'kolonne', 'verteilt']);
  assert.equal(c.meta.paramLabels.cautiousBelowPercent, 'Vorsichtig unter %');
  assert.equal(c.meta.paramLabels.tierStep, 'Stufenschritt (€)');
  assert.ok(c.meta.paramHelp.tierStep.startsWith('0 = keine Stufen'), 'Erklärung hinter dem Info-Knopf');
  assert.equal(c.meta.params.tierStep, 0, 'Stufen sind standardmäßig aus');
});

test('loader: paramLabels und paramOptions werden geprüft', () => {
  const ok = compileStrategy('export default { name: "x", params: { a: "r" }, paramLabels: { a: "A" }, paramOptions: { a: ["r", "s"] }, nextBets() { return []; } }');
  assert.deepEqual(ok.meta.paramLabels, { a: 'A' });
  assert.deepEqual(ok.meta.paramOptions, { a: ['r', 's'] });
  assert.deepEqual(ok.meta.paramHelp, {});
  const help = compileStrategy('export default { name: "x", params: { a: 1 }, paramHelp: { a: "Erklärung" }, nextBets() { return []; } }');
  assert.deepEqual(help.meta.paramHelp, { a: 'Erklärung' });
  assert.throws(() => compileStrategy('export default { name: "x", paramHelp: { a: 1 }, nextBets() { return []; } }'), /paramHelp/);
  assert.deepEqual(compileStrategy('export default { name: "x", nextBets() { return []; } }').meta.paramOptions, {});
  assert.throws(() => compileStrategy('export default { name: "x", paramLabels: { a: 1 }, nextBets() {} }'), /paramLabels/);
  assert.throws(() => compileStrategy('export default { name: "x", paramOptions: { a: "r" }, nextBets() {} }'), /paramOptions/);
  assert.throws(() => compileStrategy('export default { name: "x", paramOptions: { a: [] }, nextBets() {} }'), /paramOptions/);
});

/**
 * Spielt Trinity zyklusweise ohne Engine: vor jedem Zyklus wird der Kontostand gesetzt,
 * dann zwei Verluste und ein Gewinn. Der dritte Einsatz zeigt die Spielweise (B = vorsichtig, 3B = aggressiv).
 */
function trinityModes(compiled, params, bankrolls, startBankroll = 1000) {
  const s = compiled.factory();
  const ctx = {
    startBankroll, bankroll: startBankroll, available: startBankroll, seed: 1, spin: 1, rejected: [], state: {},
    limits: { min: 1, max: 1e9, types: {}, total: { min: null, max: null } },
    limitFor: () => ({ min: 1, max: 1e9 }), // wie ctx.limitFor der Engine, ohne Limits je Feldtyp
    params: { baseBet: 10, placement: 'dutzend', ...params },
  };
  s.init(ctx);
  return bankrolls.map((b) => {
    const stakes = [];
    for (let k = 0; k < 3; k++) {
      ctx.bankroll = b;
      ctx.available = b;
      const stake = s.nextBets(ctx).reduce((a, bet) => a + bet.amount, 0);
      stakes.push(stake);
      s.onResult(ctx, { payout: k < 2 ? -stake : 2 * stake, bets: [] });
    }
    return `${b}:${stakes[2] === 10 ? 'V' : 'A'}${ctx.state.tier}`;
  });
}

test('trinity: Stufen – Beispiel Start 1.000, 50 %, Stufenschritt 5.000', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const seq = [1000, 600, 499, 800, 999, 1000, 6000, 3600, 3499, 4000, 5999, 6000, 3400, 2000, 1000, 600, 450, 11000, 8500, 8499, 6000, 3400, 1001, 1000];
  // A = aggressiv, V = vorsichtig, Zahl = Stufe
  assert.deepEqual(trinityModes(c, { cautiousBelowPercent: 50, tierStep: 5000 }, seq), [
    '1000:A0', '600:A0', '499:V0', '800:V0', '999:V0', '1000:A0', // Stufe 0: vorsichtig unter 500, bis wieder 1.000
    '6000:A1', '3600:A1', '3499:V1', '4000:V1', '5999:V1', '6000:A1', // Stufe 1: vorsichtig unter 3.500, bis wieder 6.000
    '3400:V1', '2000:V1', '1000:A0', '600:A0', '450:V0', // auf 1.000 gefallen: Stufe 0, aggressiv bis unter 500
    '11000:A2', '8500:A2', '8499:V2', '6000:A1', '3400:V1', '1001:V1', '1000:A0', // Stufe 2: vorsichtig unter 8.500
  ]);
});

test('trinity: Stufen – Schwelle = Stufenbeginn − % des Stufenschritts (30 %)', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const s = c.factory();
  const st = { tier: 0, cautious: false };
  const mode = (b) => `${s.decideMode(st, b, 1000, 30, 5000) === 'cautious' ? 'V' : 'A'}${st.tier}`;
  // Stufe 0: unter 30 % von 1.000 = 300; Stufe 1: unter 6.000 − 1.500 = 4.500
  assert.deepEqual([300, 299, 1000, 6000, 4500, 4499, 5999, 6000].map(mode), ['A0', 'V0', 'A0', 'A1', 'A1', 'V1', 'V1', 'A1']);
  // mehrere Stufen auf einmal
  assert.deepEqual([21000, 1000].map(mode), ['A4', 'A0']);
});

test('trinity: Stufenschritt 0 – bisherige Regel ohne Halten', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  assert.deepEqual(trinityModes(c, { cautiousBelowPercent: 50, tierStep: 0 }, [1000, 499, 500, 800, 6000, 3000]),
    ['1000:A0', '499:V0', '500:A0', '800:A0', '6000:A0', '3000:A0']);
  assert.deepEqual(trinityModes(c, { cautiousBelowPercent: 100 }, [999, 1000]), ['999:V0', '1000:A0']);
});

// ---------- weitere bekannte Systeme ----------

/** Wetten (Typ und Felder) und Endkontostand eines Laufs mit festen Ergebnissen. */
function played(compiled, forced, config = {}) {
  const r = runSimulation({
    runs: 1, startBankroll: 1000, limits: { min: 1, max: 1000 }, end: { spins: forced.length },
    forced: { values: forced }, record: { runs: 1, maxSpins: 1000 }, ...config,
  }, compiled.factory);
  return { spins: r.logs[0].spins, final: r.runs.finals[0] };
}

test('strategien: Paroli verdoppelt nach Gewinn, sichert nach drei Gewinnen', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'paroli.js');
  assert.deepEqual(amounts(c, [R, R, R, R, B, R]), [10, 20, 40, 10, 20, 10]);
  assert.deepEqual(amounts(c, [R, R, R], { limits: { min: 1, max: 30 } }), [10, 20, 10], 'über dem Maximum zurück');
  assert.deepEqual(amounts(c, [R, R, R], { params: { maxWins: 2 } }), [10, 20, 10]);
  assert.deepEqual(amounts(c, [0, R, R], { rule: 'en_prison' }), [10, 10, 20], 'gefangener Einsatz zählt nicht');
});

test('strategien: Labouchère streicht nach Gewinn, hängt nach Verlust an', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'labouchere.js');
  // [1,2,3,4] → 5, Verlust → [1..5] → 6, Verlust → [1..6] → 7, Gewinn → [2..5] → 7, Gewinn → [3,4] → 7, Gewinn → leer → neu 5
  assert.deepEqual(amounts(c, [B, B, R, R, R, R]), [50, 60, 70, 70, 70, 50]);
  assert.equal(played(c, [B, B, R, R, R]).final, 1100, 'leere Liste = Summe der Startliste gewonnen');
  assert.deepEqual(amounts(c, [R, R, R], { params: { sequence: '1, 1, 1' } }), [20, 10, 20], 'eine Zahl übrig = Einsatz');
  assert.deepEqual(amounts(c, [B, B], { limits: { min: 1, max: 55 } }), [50, 50], 'über dem Maximum neu beginnen');
});

test("strategien: Oscar's Grind +1 Einheit je Serie", async ({ readText }) => {
  const c = await loadBuiltin(readText, 'oscars-grind.js');
  assert.deepEqual(amounts(c, [B, B, R, B, R, R, R]), [10, 10, 10, 20, 20, 20, 10]);
  assert.equal(played(c, [B, B, R, B, R, R]).final, 1010, 'Serie endet mit +1 Einheit');
  // La Partage: −5, dann +10 (Serie +5), Einsatz nur noch 5 bis +1 Einheit, dann neue Serie
  assert.deepEqual(amounts(c, [0, R, R, R], { rule: 'la_partage' }), [10, 10, 5, 10]);
});

test('strategien: James Bond 14 / 5 / 1 Einheiten, optional verdoppeln', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'james-bond.js');
  const r = played(c, [25, 14, 0, 5]);
  assert.deepEqual(r.spins[0].bets.map((b) => [b.type, b.amount]), [['passe', 140], ['sixline', 50], ['plein', 10]]);
  assert.deepEqual(r.spins.map((s) => s.bets.reduce((a, b) => a + b.payout, 0)), [80, 100, 160, -200]);
  assert.equal(r.final, 1140);
  assert.deepEqual(amounts(c, [5, 20, 5, 5, 5], { params: { progression: 'verdoppeln' } }), [140, 280, 140, 280, 140], 'Verdoppeln endet, wenn das Guthaben nicht reicht');
  // Tischmaximum 100: Muster verkleinert, Passe = 100
  assert.equal(amounts(c, [25], { limits: { min: 1, max: 100 } })[0], 100);
  // Knappes Guthaben: alles im Verhältnis, nichts unter dem Tischminimum
  const tight = played(c, [5, 5], { startBankroll: 21 });
  assert.ok(tight.spins[0].bets.every((b) => b.amount >= 1));
});

test('strategien: Dutzend-Progression holt jede Serie mit +1 Einheit zurück', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'dutzend-progression.js');
  const misses = new Array(8).fill(1); // Zahl 1 = 1. Dutzend, gesetzt wird das 2.
  assert.deepEqual(amounts(c, [...misses, 13, 13]), [10, 10, 20, 30, 40, 60, 90, 140, 210, 10]);
  assert.equal(played(c, [...misses, 13]).final, 1020, 'Rückstand 400, Treffer 210 × 2 = 420');
  // Jede Serie endet mit mindestens +1 Einheit, solange Guthaben und Tischmaximum reichen
  const deep = { startBankroll: 100000, limits: { min: 1, max: 100000 } };
  for (let n = 0; n <= 12; n++) {
    assert.ok(played(c, [...new Array(n).fill(1), 13], deep).final >= 100010, `Treffer nach ${n} Fehlschlägen`);
  }
  // Kolonne 3, Tischmaximum 50: nach 40 beginnt die Serie neu
  assert.deepEqual(amounts(c, [1, 1, 1, 1, 1, 1, 3], { limits: { min: 1, max: 50 }, params: { kind: 'kolonne', field: 3 } }), [10, 10, 20, 30, 40, 10, 10]);
  assert.deepEqual(played(c, [3], { params: { kind: 'kolonne', field: 3 } }).spins[0].bets[0].fields, [3]);
});

test('strategien: Zwei Dutzende verdreifachen nach Fehlschlag, Auswahl gegen letztes', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'zwei-dutzende.js');
  const r = played(c, [25, 0, 30, 5, 5], { startBankroll: 2000 });
  assert.deepEqual(r.spins.map((s) => s.bets.map((b) => b.amount)), [[10, 10], [30, 30], [90, 90], [270, 270], [10, 10]]);
  assert.equal(r.final, 2020, 'Treffer nach drei Fehlschlägen: +1 Einheit, dann noch +1');
  const pairs = played(c, [5, 20, 0, 30], { params: { choice: 'gegen letztes' } }).spins.map((s) => s.bets.map((b) => b.fields[0]));
  assert.deepEqual(pairs, [[1, 2], [2, 3], [1, 3], [1, 3]], 'nach Null bleibt die vorige Wahl');
  assert.deepEqual(played(c, [5], { params: { choice: '2+3', kind: 'kolonne' } }).spins[0].bets.map((b) => [b.type, b.fields[0]]), [['kolonne', 2], ['kolonne', 3]]);
  // Guthaben reicht nicht für zwei Wetten über dem Minimum: Rest auf eine
  const tight = played(c, [25, 25, 25], { startBankroll: 81, limits: { min: 1, max: 1000 } });
  assert.ok(tight.spins.every((s) => s.bets.every((b) => b.amount >= 1)));
});

test('strategien: Dutzend-Martingale verdoppelt (oder verdreifacht) nach Fehlschlag', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'dutzend-martingale.js');
  assert.deepEqual(amounts(c, [1, 1, 1, 13, 13]), [10, 20, 40, 80, 10]);
  assert.equal(played(c, [1, 1, 1, 13]).final, 1090, 'nach 3 Fehlschlägen: +2^3 + 1 Einheiten');
  assert.deepEqual(amounts(c, [1, 1, 13], { params: { factor: 3 } }), [10, 30, 90]);
  assert.deepEqual(amounts(c, [1, 1, 1, 1], { limits: { min: 1, max: 50 } }), [10, 20, 40, 10], 'über dem Maximum neue Serie');
  assert.deepEqual(played(c, [1], { params: { kind: 'kolonne', field: 1 } }).spins[0].bets[0].type, 'kolonne');
});

test('strategien: Romanovsky deckt 32 Zahlen ab, Treffer +1, Fehlschlag −8 Einheiten', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'romanovsky.js');
  const r = played(c, [5, 27, 25, 0, 20]);
  assert.deepEqual(r.spins.map((s) => s.bets.reduce((a, b) => a + b.payout, 0)), [10, -80, 10, -80, 10]);
  const covered = new Set();
  for (const b of r.spins[0].bets) for (const n of coveredBy(b)) covered.add(n);
  assert.equal(covered.size, 32);
  for (const n of [0, 27, 30, 33, 36]) assert.ok(!covered.has(n), `${n} frei`);
  // Andere Dutzende: Corner im ersten Dutzend
  const other = played(c, [1], { params: { dozens: '2+3' } }).spins[0].bets;
  assert.deepEqual(other.filter((b) => b.type === 'corner').map((b) => b.fields), [[1, 2, 4, 5], [7, 8, 10, 11]]);
  // Knappes Guthaben: im Verhältnis verkleinert, nichts über dem Guthaben
  const tight = played(c, [27], { startBankroll: 40 });
  assert.ok(tight.spins[0].bets.reduce((a, b) => a + b.amount, 0) <= 40);
});

test('strategien: Grand Martingale verdoppelt plus eine Einheit', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'grand-martingale.js');
  assert.deepEqual(amounts(c, [B, B, B, R, R]), [10, 30, 70, 150, 10]);
  assert.equal(played(c, [B, B, B, R]).final, 1040, '+1 Einheit je Runde der Serie');
  assert.deepEqual(amounts(c, [B, B, B], { limits: { min: 1, max: 50 } }), [10, 30, 10]);
  assert.deepEqual(amounts(c, [0, B], { rule: 'en_prison' }), [10, 10], 'gefangener Einsatz zählt nicht');
});

test('strategien: 1-3-2-6 nach Gewinnen, zurück nach viertem Gewinn oder Verlust', async ({ readText }) => {
  const c = await loadBuiltin(readText, '1-3-2-6.js');
  assert.deepEqual(amounts(c, [R, R, R, R, R, R, B, R]), [10, 30, 20, 60, 10, 30, 20, 10]);
  assert.equal(played(c, [R, R, R, R]).final, 1120, 'volle Serie +12 Einheiten');
  assert.equal(played(c, [R, R, R, B]).final, 1000, 'Verlust im vierten Spin: ±0');
  assert.deepEqual(amounts(c, [R, R], { limits: { min: 1, max: 20 } }), [10, 10], 'über dem Maximum zurück auf 1');
});

test("strategien: Contra-D'Alembert +1 nach Gewinn, −1 nach Verlust", async ({ readText }) => {
  const c = await loadBuiltin(readText, 'contra-dalembert.js');
  assert.deepEqual(amounts(c, [R, R, R, B, B, B, B]), [10, 20, 30, 40, 30, 20, 10]);
  assert.deepEqual(amounts(c, [B, B, R]), [10, 10, 10], 'nie unter 1 Einheit');
});

// ---------- Infinity (Trinity für jedes Feld, docs/TRINITY_ALLGEMEIN.md) ----------

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const EVEN_CHANCE_TEST = {
  rot: (n) => RED_NUMBERS.has(n), schwarz: (n) => !RED_NUMBERS.has(n), gerade: (n) => n % 2 === 0,
  ungerade: (n) => n % 2 === 1, manque: (n) => n <= 18, passe: (n) => n >= 19,
};

/** Zahlen, die eine Wette abdeckt (auch einfache Chancen). */
function coveredNumbers(bet) {
  if (EVEN_CHANCE_TEST[bet.type]) return Array.from({ length: 36 }, (_, i) => i + 1).filter(EVEN_CHANCE_TEST[bet.type]);
  return coveredBy(bet);
}

test('infinity: 2:1 mit Garantie 1 spielt exakt wie Trinity', async ({ readText }) => {
  const trinity = await loadBuiltin(readText, 'trinity.js');
  const infinity = await loadBuiltin(readText, 'infinity.js');
  for (const params of [{}, { cautiousBelowPercent: 150 }, { cautiousBelowPercent: 50, tierStep: 300 }, { placement: 'verteilt' }]) {
    const config = { runs: 6, seed: 11, startBankroll: 1000, end: { spins: 300 }, record: { runs: 6, maxSpins: 100000 } };
    const t = runSimulation({ ...config, params: { ...params, placement: params.placement ?? 'zufall' } }, trinity.factory);
    const i = runSimulation({ ...config, params: { ...params, field: '2:1', guarantee: 1 } }, infinity.factory);
    assert.deepEqual([...i.runs.finals], [...t.runs.finals], `Endstände ${JSON.stringify(params)}`);
    assert.equal(JSON.stringify(i.logs), JSON.stringify(t.logs), `Wetten ${JSON.stringify(params)}`);
  }
});

test('infinity: Einsatzfolgen je Feld nach r = k + 1 − g und f = (k + 1) / g', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'infinity.js');
  const big = { startBankroll: 100000, limits: { min: 1, max: 100000 } };
  const run = (field, n, params = {}, extra = {}) => stakes(c, zeros(n), { ...big, ...extra, params: { field, ...params } });
  assert.deepEqual(run('1:1', 5), [10, 20, 40, 80, 160], '1:1 = Martingale');
  assert.deepEqual(run('2:1', 7), [10, 10, 30, 30, 90, 90, 270], '2:1 = Trinity');
  assert.deepEqual(run('3:1', 7, {}, { baseBet: 9 }), [9, 9, 9, 36, 36, 36, 144], '3:1: dreimal, ×4');
  assert.equal(run('3:1', 1)[0], 10.02, '3:1 ohne ganze Wette: auf 3 Cent aufgerundet');
  assert.deepEqual(run('5:1', 12), [10, 10, 10, 10, 10, 60, 60, 60, 60, 60, 360, 360], '5:1: fünfmal, ×6');
  assert.deepEqual(run('5:1', 7, { guarantee: 3 }), [10, 10, 10, 20, 20, 20, 40], '5:1, g = 3: dreimal, ×2');
  assert.deepEqual(run('5:1', 7, { guarantee: 4 }), [10, 10, 15, 15, 22.5, 22.5, 33.75], '5:1, g = 4: zweimal, ×1,5');
  assert.deepEqual(run('5:1', 12, { cautiousBelowPercent: 101 }), [10, 10, 10, 10, 10, 10, 60, 60, 60, 60, 60, 360], 'vorsichtig: erste Stufe 6-mal');
  const plein = run('35:1', 37);
  assert.deepEqual(plein.slice(0, 35), new Array(35).fill(10));
  assert.deepEqual(plein.slice(35), [360, 360], '35:1: 35-mal, ×36');
  assert.deepEqual(run('1:1', 3, { guarantee: 5 }), [10, 20, 40], 'Garantie über k wird auf k begrenzt');
  const s = c.factory().setup;
  assert.deepEqual(s({ field: '8:1', guarantee: 2 }), { m: 4, k: 8, g: 2, r: 7, f: 4.5 });
  assert.deepEqual(s({ field: '1:1', guarantee: 5 }), { m: 18, k: 1, g: 1, r: 1, f: 2 });
});

test('infinity: jeder Treffer zahlt k:1 und beendet den Zyklus mit mindestens g', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'infinity.js');
  const variants = [
    ['1:1', 1], ['2:1', 1], ['3:1', 1], ['5:1', 1], ['8:1', 1], ['11:1', 1], ['17:1', 1], ['35:1', 1],
    ['5:1', 3], ['5:1', 4], ['8:1', 2], ['11:1', 5], ['17:1', 6], ['35:1', 9],
  ];
  for (const [field, guarantee] of variants) {
    const { m, k, g } = c.factory().setup({ field, guarantee });
    const r = runSimulation({
      runs: 10, seed: 3, startBankroll: 1e9, baseBet: 10, limits: { min: 1, max: 1e9 }, end: { spins: 150 },
      record: { runs: 10, maxSpins: 100000 }, params: { field, guarantee, cautiousBelowPercent: 0 },
    }, c.factory);
    let hits = 0;
    for (const log of r.logs) {
      let before = 1e9;
      let cycleStart = before;
      let rest = false;
      for (const s of log.spins) {
        const stake = s.bets.reduce((a, b) => a + b.amount, 0);
        if (Math.abs(stake - before) < 0.005) rest = true; // alles gesetzt: Garantie gilt nicht
        const covered = new Set(s.bets.flatMap((b) => coveredNumbers(b)));
        assert.equal(covered.size, m, `${field}: ${m} Zahlen abgedeckt`);
        assert.ok(!covered.has(0), 'nie auf 0');
        const payout = s.bets.reduce((a, b) => a + b.payout, 0);
        if (covered.has(s.number)) {
          hits += 1;
          assert.ok(Math.abs(payout - k * stake) < 0.011, `${field}: Treffer zahlt ${k}:1 (${payout} bei ${stake})`);
          if (!rest) assert.ok(s.bankroll - cycleStart >= g * 10 - 0.005, `${field} g=${g}: Zyklus ${s.bankroll - cycleStart} ≥ ${g * 10}`);
          cycleStart = s.bankroll;
          rest = false;
        } else {
          assert.ok(Math.abs(payout + stake) < 0.005, 'Fehlschlag kostet den Einsatz');
        }
        before = s.bankroll;
      }
    }
    assert.ok(hits > 0, `${field}: Treffer kommen vor`);
  }
});

test('infinity: Platzierung ganz und verteilt, Tischmaximum beendet den Zyklus', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'infinity.js');
  const spinsOf = (params, n = 40) => runSimulation({
    runs: 1, seed: 5, startBankroll: 100000, limits: { min: 1, max: 100000 }, end: { spins: n }, record: { runs: 1, maxSpins: 1000 }, params,
  }, c.factory).logs[0].spins;
  assert.ok(spinsOf({ field: '5:1', placement: 'ganz' }).every((s) => s.bets.length === 1 && s.bets[0].type === 'sixline'));
  assert.ok(spinsOf({ field: '1:1', placement: 'ganz' }).every((s) => s.bets.length === 1 && EVEN_CHANCE_TEST[s.bets[0].type]));
  assert.ok(spinsOf({ field: '5:1', placement: 'verteilt' }).every((s) => s.bets.length >= 2 && s.bets.every((b) => !['sixline', 'dutzend', 'kolonne'].includes(b.type))));
  assert.ok(spinsOf({ field: '3:1', placement: 'ganz' }).every((s) => s.bets.length >= 2), '3:1 hat keine ganze Wette');
  assert.ok(spinsOf({ field: '35:1', placement: 'verteilt' }).every((s) => s.bets.length === 1 && s.bets[0].type === 'plein'), 'eine Zahl lässt sich nicht verteilen');
  // Plein, Tischmaximum 100: Stufe 1 (360) passt nicht → neuer Zyklus mit B
  assert.deepEqual(stakes(c, zeros(37), { startBankroll: 100000, limits: { min: 1, max: 100 }, params: { field: '35:1' } }), new Array(37).fill(10));
  // 5:1, Tischmaximum 100: 60 passt als Sixline, 360 nur auf 6 Pleins verteilt (je 60)
  const spread = stakes(c, zeros(11), { startBankroll: 100000, limits: { min: 1, max: 100 }, params: { field: '5:1' } });
  assert.deepEqual(spread, [10, 10, 10, 10, 10, 60, 60, 60, 60, 60, 360]);
});

test('infinity: 3:1 mit Basiseinsatz = Tischminimum setzt drei Streets, Rest und Fehlermeldung', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'infinity.js');
  // Einstellungen aus der Rückmeldung: Start 100, B = 0,10, Tisch 0,10–1.200
  const r = runSimulation({
    runs: 20, seed: 4, startBankroll: 100, baseBet: 0.1, limits: { min: 0.1, max: 1200 }, end: { spins: 300 },
    record: { runs: 3, maxSpins: 5000 }, params: { field: '3:1', tierStep: 50 },
  }, c.factory);
  assert.ok([...r.runs.finals].some((f) => f !== 100), 'es wird gesetzt');
  const first = r.logs[0].spins[0];
  assert.equal(Math.round(first.bets.reduce((a, b) => a + b.amount, 0) * 100), 30, 'Rundeneinsatz 3 × Tischminimum');
  for (const log of r.logs) for (const s of log.spins) for (const b of s.bets) assert.ok(b.amount >= 0.1 - 1e-9, 'jede Teilwette ≥ Tischminimum');
  // Rest unter 3 × Minimum: geht auf eine Street statt endlos auszusetzen
  const tight = runSimulation({
    runs: 1, startBankroll: 0.25, baseBet: 0.1, limits: { min: 0.1, max: 1200 }, end: { spins: 2 }, forced: { values: [35, 35] },
    record: { runs: 1, maxSpins: 10 }, params: { field: '3:1' },
  }, c.factory);
  assert.deepEqual(tight.logs[0].spins[0].bets.map((b) => [b.type, b.amount]), [['street', 0.25]]);
  // Basiseinsatz lässt sich gar nicht setzen: deutliche Meldung statt stillem Aussetzen
  assert.throws(() => runSimulation({
    runs: 1, startBankroll: 10000, baseBet: 2000, limits: { min: 1, max: 1000 }, end: { spins: 5 }, params: { field: '35:1' },
  }, c.factory), /nicht platzieren/);
});

// ---------- Tischlimits je Feldtyp ----------

/** Zählt abgelehnte Wetten je Grund, ohne die Strategie zu verändern. */
function countingRejections(compiled, codes) {
  return () => {
    const s = compiled.factory();
    const original = s.onResult;
    return {
      ...s,
      onResult(ctx, result) {
        for (const r of result.rejected) codes[r.code] = (codes[r.code] ?? 0) + 1;
        if (original) original.call(this, ctx, result);
      },
    };
  };
}

test('strategien: alle halten die Vorlagen für Tischlimits ein (nichts abgelehnt, kein endloses Aussetzen)', async ({ readText }) => {
  const extra = {
    'infinity.js': [{ field: '3:1' }, { field: '1:1' }, { field: '35:1' }, { field: '8:1', placement: 'verteilt' }],
    'trinity.js': [{ placement: 'verteilt' }],
    'james-bond.js': [{ progression: 'verdoppeln' }],
  };
  for (const t of LIMIT_TEMPLATES) {
    for (const s of BUILTIN_STRATEGIES) {
      const compiled = await loadBuiltin(readText, s.file);
      for (const params of [{}, ...(extra[s.file] ?? [])]) {
        for (const baseBet of [t.limits.min, 5]) {
          const codes = {};
          const r = runSimulation({
            runs: 12, seed: 5, startBankroll: 400, baseBet, limits: t.limits, params, end: { bust: true, spins: 250, safety: 5000 },
          }, countingRejections(compiled, codes));
          const where = `${t.name}, ${s.file}, ${JSON.stringify(params)}, Basis ${baseBet}`;
          assert.deepEqual(codes, {}, `keine abgelehnten Wetten: ${where}`);
          assert.equal(r.stats.safetyRuns ?? 0, 0, `kein Lauf bis zur Sicherheitsgrenze: ${where}`);
          assert.ok(Array.from(r.runs.finals).some((x, i) => x !== 400 || r.runs.drawdowns[i] > 0), `es wird gesetzt: ${where}`);
        }
      }
    }
  }
});

test('strategien: Martingale hebt auf das 1:1-Minimum an und beginnt über dem 1:1-Maximum neu', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'martingale.js');
  const limits = { min: 1, max: 1000, types: { 1: { min: 5, max: 40 } } };
  assert.deepEqual(amounts(c, [B, B, B, B, R], { limits, baseBet: 2 }), [5, 10, 20, 40, 5]);
});

test('strategien: James Bond hält das Plein-Maximum ein und hebt auf das Plein-Minimum an', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'james-bond.js');
  const limits = { min: 2, max: 3000, types: { 35: { min: null, max: 5 } } };
  const r = runSimulation({
    runs: 1, startBankroll: 10000, baseBet: 1, limits, params: { progression: 'verdoppeln' }, end: { spins: 6 },
    forced: { values: [1, 1, 1, 1, 1, 1] }, record: { runs: 1, maxSpins: 10 },
  }, c.factory);
  const spins = r.logs[0].spins.map((s) => s.bets.map((b) => b.amount));
  assert.deepEqual(spins[0], [28, 10, 2], 'Einheit 2 (Plein-Minimum)');
  assert.deepEqual(spins[1], [56, 20, 4], 'verdoppelt');
  assert.deepEqual(spins[2], [28, 10, 2], 'Plein 8 läge über dem Maximum 5: zurück auf 1');
});

test('strategien: Trinity setzt bei 0,10-€-Innenwetten und 1-€-Dutzend zwei Sixlines statt eines Dutzends', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'trinity.js');
  const online = LIMIT_TEMPLATES.find((t) => t.name.startsWith('Online')).limits;
  const r = runSimulation({
    runs: 1, startBankroll: 100, baseBet: 0.1, limits: online, end: { spins: 1 }, record: { runs: 1, maxSpins: 10 },
  }, c.factory);
  const bets = r.logs[0].spins[0].bets;
  assert.equal(bets.reduce((a, b) => a + b.amount, 0), 0.2, 'kleinster setzbarer Rundeneinsatz 0,20');
  assert.ok(bets.every((b) => b.amount >= 0.1 && b.type !== 'dutzend'));
});

test('strategien: Zwei Dutzende erreichen zusammen den Mindest-Gesamteinsatz', async ({ readText }) => {
  const c = await loadBuiltin(readText, 'zwei-dutzende.js');
  const limits = { min: 1, max: 1000, total: { min: 10, max: null } };
  const r = runSimulation({ runs: 1, startBankroll: 1000, baseBet: 1, limits, end: { spins: 1 }, record: { runs: 1, maxSpins: 10 } }, c.factory);
  assert.deepEqual(r.logs[0].spins[0].bets.map((b) => b.amount), [5, 5]);
});
