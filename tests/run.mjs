// Node test runner: node tests/run.mjs [filter]
import { readFile } from 'node:fs/promises';
import { runTests } from './harness.js';
import './all.js';

const root = new URL('../', import.meta.url);
const filter = process.argv[2];

const summary = await runTests({
  filter,
  readText: (path) => readFile(new URL(path, root), 'utf8'),
  onResult(r) {
    if (r.ok) {
      console.log(`  ok    ${r.name} (${r.ms} ms)`);
    } else {
      console.log(`  FAIL  ${r.name}`);
      console.log(`        ${r.error && r.error.stack ? r.error.stack.split('\n').slice(0, 4).join('\n        ') : r.error}`);
    }
  },
});

console.log(`\n${summary.passed} bestanden, ${summary.failed} fehlgeschlagen (${summary.ms} ms)`);
process.exit(summary.failed > 0 ? 1 : 0);
