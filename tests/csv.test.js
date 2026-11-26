import { test, assert } from './harness.js';
import {
  HISTORY_COLUMNS, SUMMARY_COLUMNS, escapeField, formatNumber, historyRows, historyCsv, summaryCsv, csvFileName, toCsv,
} from '../export/csv.js';
import { runSimulation, runSummaries } from '../engine/simulator.js';

/** Small RFC 4180 parser for the tests. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Column names of the first table below a heading in EXPORT.md. */
function docColumns(markdown, heading) {
  const start = markdown.indexOf(heading);
  assert.ok(start >= 0, `Abschnitt ${heading} in EXPORT.md`);
  const lines = markdown.slice(start).split('\n');
  const cols = [];
  let inTable = false;
  for (const line of lines.slice(1)) {
    if (line.startsWith('|')) {
      inTable = true;
      const m = line.match(/^\|\s*`([a-z_]+)`\s*\|/);
      if (m) cols.push(m[1]);
    } else if (inTable) break;
  }
  return cols;
}

test('csv: Kopfzeilen entsprechen EXPORT.md', async ({ readText }) => {
  const md = await readText('docs/EXPORT.md');
  assert.deepEqual([...HISTORY_COLUMNS], docColumns(md, '## Verlauf'));
  assert.deepEqual([...SUMMARY_COLUMNS], docColumns(md, '## Zusammenfassung'));
});

test('csv: Werte nach RFC 4180', () => {
  assert.equal(escapeField('abc'), 'abc');
  assert.equal(escapeField('a,b'), '"a,b"');
  assert.equal(escapeField('sagt "hallo"'), '"sagt ""hallo"""');
  assert.equal(escapeField('zwei\nzeilen'), '"zwei\nzeilen"');
  assert.equal(escapeField(true), 'true');
  assert.equal(escapeField(false), 'false');
  assert.equal(escapeField(null), '');
  assert.equal(escapeField('grün'), 'grün');
});

test('csv: Zahlen mit Punkt und ohne Exponent', () => {
  assert.equal(formatNumber(2.5), '2.5');
  assert.equal(formatNumber(-10), '-10');
  assert.equal(formatNumber(0.1 + 0.2), '0.3');
  assert.equal(formatNumber(-0), '0');
  assert.equal(formatNumber(1234567.891), '1234567.89');
  assert.equal(formatNumber(4294967295), '4294967295');
  assert.equal(formatNumber(1e-7), '0');
});

test('csv: Verlauf – eine Zeile pro Wette, leere Zeile bei ausgesetztem Spin', () => {
  const logs = [{
    run: 1,
    seed: 77,
    mode: 'debug',
    spins: [
      { spin: 1, number: 17, color: 'schwarz', forced: true, bankroll: 1350, bets: [
        { type: 'plein', fields: [17], amount: 10, payout: 350 },
        { type: 'rot', fields: [], amount: 10, payout: -10 },
        { type: 'split', fields: [17, 18], amount: 1, payout: 17 },
      ] },
      { spin: 2, number: '00', color: 'grün', forced: false, bankroll: 1350, bets: [] },
      { spin: 3, number: 0, color: 'grün', forced: false, bankroll: 1345, bets: [
        { type: 'rot', fields: [], amount: 10, payout: -5 },
      ] },
    ],
  }];
  const rows = historyRows('s1', logs);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows[0], ['s1', 'debug', 1, 77, 1, 'plein', '17', 10, 17, 'schwarz', 350, 1350, true]);
  assert.deepEqual(rows[2].slice(5, 8), ['split', '17;18', 1]);
  assert.deepEqual(rows[3], ['s1', 'debug', 1, 77, 2, '', '', '', '00', 'grün', '', 1350, false]);
  const text = historyCsv('s1', logs);
  assert.ok(!text.startsWith('﻿'), 'kein BOM');
  assert.ok(!text.includes('\r'), 'Zeilenende \\n');
  assert.ok(text.endsWith('\n'));
  const parsed = parseCsv(text);
  assert.deepEqual(parsed[0], [...HISTORY_COLUMNS]);
  assert.equal(parsed.length, 6);
  assert.deepEqual(parsed[5], ['s1', 'debug', '1', '77', '3', 'rot', '', '10', '0', 'grün', '-5', '1345', 'false']);
});

test('csv: Simulation → Verlauf und Zusammenfassung', () => {
  const strategy = { name: 'x', nextBets: (ctx) => (ctx.spin % 2 ? [{ type: 'rot', amount: 10 }, { type: 'plein', fields: [7], amount: 1 }] : []) };
  const r = runSimulation({ runs: 3, seed: 8, end: { spins: 6 }, record: { runs: 2, maxSpins: 100 }, forced: { values: [7] } }, strategy);
  const history = parseCsv(historyCsv('sid', r.logs));
  // 2 Läufe × (3 Spins mit 2 Wetten + 3 ausgesetzte Spins)
  assert.equal(history.length, 1 + 2 * (3 * 2 + 3));
  assert.equal(history[1][1], 'debug');
  assert.equal(history[1][12], 'true');
  assert.equal(history[1][8], '7');
  assert.equal(history[history.length - 1][1], 'simulation');
  const summary = parseCsv(summaryCsv('sid', runSummaries(r)));
  assert.deepEqual(summary[0], [...SUMMARY_COLUMNS]);
  assert.equal(summary.length, 4);
  assert.deepEqual(summary[1].slice(0, 2), ['sid', '1']);
  assert.equal(summary[1][3], '6');
  assert.equal(summary[1][6], 'spins');
  assert.equal(summary[1][7], '1');
  assert.equal(summary[2][7], '0');
  assert.equal(summary[1][2], String(r.runs.seeds[0]));
});

test('csv: Dateiname', () => {
  const d = new Date(2026, 10, 26, 12, 0, 0);
  assert.equal(csvFileName('verlauf', d, 12345), 'session-2026-11-26-12345-verlauf.csv');
  assert.equal(csvFileName('zusammenfassung', d, 1), 'session-2026-11-26-1-zusammenfassung.csv');
});

test('csv: toCsv mit Sonderzeichen in der Kopfzeile', () => {
  assert.equal(toCsv(['a', 'b,c'], [[1, 'x']]), 'a,"b,c"\n1,x\n');
});
