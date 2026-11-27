// Checks that code and documentation use the same names and values.
import { test, assert } from './harness.js';
import { BET_TYPES } from '../engine/games/roulette.js';
import { END_REASONS } from '../engine/simulator.js';
import { CSV_VERSION } from '../export/csv.js';
import { METRICS } from '../engine/optimizer.js';

/** Rows of all markdown tables with a code column: | Name | `code` | ... | 35:1 | */
function betRows(markdown) {
  const rows = [];
  for (const line of markdown.split('\n')) {
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*`([a-z_]+)`\s*\|.*\|\s*(\d+):1\s*\|/);
    if (m) rows.push({ label: m[1], type: m[2], payout: Number(m[3]) });
  }
  return rows;
}

test('doku: Auszahlungen in SPIELE.md entsprechen dem Code', async ({ readText }) => {
  const md = await readText('docs/SPIELE.md');
  const rows = betRows(md);
  assert.ok(rows.length >= BET_TYPES.length, 'Tabelle gefunden');
  const byType = new Map(rows.map((r) => [r.type, r]));
  for (const t of BET_TYPES) {
    const row = byType.get(t.type);
    assert.ok(row, `${t.type} steht in SPIELE.md`);
    assert.equal(row.payout, t.payout, `Auszahlung ${t.type}`);
  }
  for (const r of rows) {
    const known = BET_TYPES.find((t) => t.type === r.type || (t.aliases ?? []).includes(r.type));
    assert.ok(known, `${r.type} aus SPIELE.md gibt es im Code`);
    assert.equal(r.payout, known.payout, `Auszahlung ${r.type}`);
  }
});

test('doku: Ende-Gründe in EXPORT.md entsprechen dem Code', async ({ readText }) => {
  const md = await readText('docs/EXPORT.md');
  const line = md.split('\n').find((l) => l.startsWith('| `end_reason`'));
  assert.ok(line, 'Zeile end_reason');
  const values = [...line.split('|')[2].matchAll(/`([a-z_]+)`/g)].map((m) => m[1]);
  assert.deepEqual(values, [...END_REASONS, 'manual']);
});

test('doku: CSV-Version in EXPORT.md', async ({ readText }) => {
  const md = await readText('docs/EXPORT.md');
  assert.ok(md.includes(`Version ${CSV_VERSION}`), `EXPORT.md nennt Version ${CSV_VERSION}`);
});

test('doku: alle Kennzahlen der Optimierung stehen in OPTIMIERUNG.md', async ({ readText }) => {
  const md = await readText('docs/OPTIMIERUNG.md');
  const documented = [...md.matchAll(/^\| [^|]+ \| `([A-Za-z]+)` \|/gm)].map((m) => m[1]);
  assert.deepEqual(documented, Object.keys(METRICS));
});
