#!/usr/bin/env node
// Checks a strategy file with the engine of this repo: load, protocol with forced results, short simulation.
// Usage: node check-strategy.mjs <datei.js|datei.json> [Optionen]   (--help for all options)
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = new URL('../../../../', import.meta.url);
const { compileStrategy, parseStrategyFile, strategyToJson, StrategyError } = await import(new URL('engine/strategy-loader.js', root));
const { runSimulation, normalizeConfig, END_REASONS } = await import(new URL('engine/simulator.js', root));
const { createRoulette } = await import(new URL('engine/games/roulette.js', root));
const { parseForcedInput } = await import(new URL('engine/forced.js', root));
const { LIMIT_TEMPLATES, describeLimits } = await import(new URL('engine/limits.js', root));

const HELP = `Prüft eine Strategie mit der Engine des Casino-Simulators.

  node check-strategy.mjs <datei.js|datei.json> [Optionen]

Optionen:
  --forced "2,2,1,0"   vorgegebene Ergebnisse für das Protokoll (Lauf 1)
  --spins N            Spins im Protokoll (Standard: Länge von --forced oder 15, 0 = kein Protokoll)
  --runs N             Läufe der Kurzsimulation (Standard 1000, 0 = keine)
  --sim-spins N        Spins je Lauf in der Kurzsimulation (Standard 200)
  --variant european|american     (Standard european)
  --rule none|la_partage|en_prison (Standard none)
  --bankroll N  --base N  --min N  --max N   (Standard 1000, 10, 1, 1000)
  --table online|spielbank|vegas  Tischlimits einer Vorlage (Limits je Feldtyp und je Spin),
                       ersetzt --min/--max
  --seed N             Seed (Standard 1)
  --param key=value    Parameter überschreiben, mehrfach möglich
  --json ziel.json     zusätzlich als .json-Datei zum Hochladen speichern
`;

function parseArgs(argv) {
  const opts = { params: {} };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--param') {
      const [key, ...value] = String(argv[++i] ?? '').split('=');
      const text = value.join('=');
      opts.params[key] = text === 'true' ? true : text === 'false' ? false : text !== '' && !Number.isNaN(Number(text)) ? Number(text) : text;
    } else if (a.startsWith('--')) opts[a.slice(2)] = argv[++i];
    else rest.push(a);
  }
  opts.file = rest[0];
  return opts;
}

/** Tischlimits aus --table (Vorlage) oder --min/--max. */
function tableLimits(o) {
  if (!o.table) return { min: Number(o.min ?? 1), max: Number(o.max ?? 1000) };
  const key = String(o.table).toLowerCase();
  const t = LIMIT_TEMPLATES.find((x) => x.name.toLowerCase().replace(/[^a-z]/g, '').startsWith(key.replace(/[^a-z]/g, '')));
  if (!t) {
    console.error(`Unbekannte Vorlage "${o.table}". Möglich: online, spielbank, vegas.`);
    process.exit(1);
  }
  return t.limits;
}

const fmt = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const sign = (n) => (n > 0 ? `+${fmt(n)}` : fmt(n));

function printError(err) {
  if (err instanceof StrategyError) {
    const where = [err.line && `Zeile ${err.line}`, err.run && `Lauf ${err.run}`, err.spin && `Spin ${err.spin}`].filter(Boolean).join(', ');
    console.error(`FEHLER (${err.phase}${where ? `, ${where}` : ''}): ${err.message}`);
  } else {
    console.error(`FEHLER: ${err.message}`);
  }
  process.exit(1);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help || !opts.file) {
  console.log(HELP);
  process.exit(opts.file ? 0 : 1);
}

const path = resolve(process.cwd(), opts.file);
let compiled;
let parsed;
try {
  parsed = parseStrategyFile(path, await readFile(path, 'utf8'));
  compiled = compileStrategy(parsed.code);
} catch (err) {
  printError(err);
}

const params = { ...compiled.meta.params, ...(parsed.params ?? {}), ...opts.params };
console.log(`Strategie: ${compiled.meta.name}`);
if (compiled.meta.description) console.log(`Beschreibung: ${compiled.meta.description}`);
console.log(`Parameter: ${JSON.stringify(params)}`);

const base = {
  variant: opts.variant ?? 'european',
  rule: opts.rule ?? 'none',
  startBankroll: Number(opts.bankroll ?? 1000),
  baseBet: Number(opts.base ?? params.baseBet ?? 10),
  limits: tableLimits(opts),
  seed: Number(opts.seed ?? 1),
  params,
};
const game = createRoulette({ variant: base.variant, rule: base.rule });
console.log(`Tischlimits: ${describeLimits(normalizeConfig(base).limits, { variant: base.variant })}`);

// Wraps the strategy so that bets rejected by the engine (limit, money, invalid fields) are reported.
function withRejections(onRejected) {
  return () => {
    const s = compiled.factory();
    const original = s.onResult;
    s.onResult = function onResult(ctx, result) {
      if (result.rejected.length) onRejected(ctx.spin, result.rejected);
      if (typeof original === 'function') return original.call(this, ctx, result);
      return undefined;
    };
    return s;
  };
}

let rejected = 0;
const rejectReasons = new Map();
const counted = withRejections((spin, list) => {
  for (const r of list) {
    rejected += 1;
    rejectReasons.set(r.reason, (rejectReasons.get(r.reason) ?? 0) + 1);
  }
});

// Protocol of run 1
const { values: forced, errors } = parseForcedInput(opts.forced ?? '', game.parseNumber);
if (errors.length) printError(new Error(`Ungültige Ergebnisse für ${base.variant}: ${errors.join(', ')}`));
const spins = Number(opts.spins ?? (forced.length || 15));
if (spins > 0) try {
  const rejectedBySpin = new Map();
  const protocol = runSimulation({
    ...base, runs: 1, end: { spins }, forced: { values: forced, scope: 'first' }, record: { runs: 1, maxSpins: spins },
  }, withRejections((spin, list) => rejectedBySpin.set(spin, list)));
  const log = protocol.logs[0].spins;
  console.log(`\nProtokoll Lauf 1 (${forced.length ? `vorgegeben: ${forced.join(', ')}` : 'Zufall'}), Start ${fmt(base.startBankroll)}, Ende: ${END_REASONS[protocol.runs.reasons[0]]}`);
  console.log('Spin | Zahl          | Wetten                                   | Gewinn | Konto');
  for (const s of log) {
    const bets = s.bets.length ? s.bets.map((b) => `${game.describeBet(b)} ${fmt(b.amount)}${b.payout ? ` (${sign(b.payout)})` : ''}`).join(', ') : rejectedBySpin.has(s.spin) ? '– keine gültige Wette –' : '– aussetzen –';
    const payout = s.bets.reduce((a, b) => a + b.payout, 0);
    console.log(`${String(s.spin).padStart(4)} | ${`${s.number} ${s.color}${s.forced ? ' *' : ''}`.padEnd(13)} | ${bets.padEnd(40)} | ${sign(payout).padStart(6)} | ${fmt(s.bankroll)}`);
    for (const r of rejectedBySpin.get(s.spin) ?? []) {
      console.log(`     ABGELEHNT: ${JSON.stringify(r.bet)} – ${r.reason}`);
    }
  }
  if (forced.length) console.log('* = vorgegebenes Ergebnis');
} catch (err) {
  printError(err);
}

// Short simulation
const runs = Number(opts.runs ?? 1000);
if (runs > 0) {
  const simSpins = Number(opts['sim-spins'] ?? 200);
  try {
    const cfg = normalizeConfig({ ...base, runs, end: { spins: simSpins, safety: simSpins * 10 } });
    const r = runSimulation(cfg, counted);
    const st = r.stats;
    console.log(`\nKurzsimulation: ${runs} Läufe à höchstens ${simSpins} Spins (Seed ${cfg.seed}, ${r.durationMs} ms)`);
    console.log(`  Ø Endkontostand ${fmt(st.mean)} (Ø ${sign(st.meanProfit)}), Median ${fmt(st.median)}, Pleite ${(st.bustRate * 100).toFixed(1)} %, im Plus ${(st.profitRate * 100).toFixed(1)} %`);
    console.log(`  Ø max. Drawdown ${fmt(st.meanMaxDrawdown)}, Ø Spins ${st.meanSpins.toFixed(1)}`);
    console.log(`  Ende-Gründe: ${END_REASONS.filter((k) => st.endReasons[k].count).map((k) => `${k} ${st.endReasons[k].count}`).join(', ')}`);
    console.log(`  Abgelehnte Wetten: ${rejected}`);
    for (const [reason, count] of [...rejectReasons].sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`    ${count}× ${reason}`);
    const warnings = [];
    if (st.safetyRuns > 0) warnings.push(`${st.safetyRuns} Läufe an der Sicherheitsgrenze – setzt die Strategie irgendwann nicht mehr?`);
    if (rejected > runs) warnings.push('Viele abgelehnte Wetten – Einsätze gegen ctx.available und ctx.limits prüfen.');
    for (const w of warnings) console.log(`  WARNUNG: ${w}`);
  } catch (err) {
    printError(err);
  }
}

if (opts.json) {
  const out = resolve(process.cwd(), opts.json);
  await writeFile(out, `${strategyToJson({ name: compiled.meta.name, params, code: parsed.code })}\n`);
  console.log(`\nJSON gespeichert: ${out}`);
}
