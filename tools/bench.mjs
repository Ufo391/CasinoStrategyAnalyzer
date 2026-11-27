// Misst den Durchsatz der Engine (Spins je Sekunde, ein Kern) für einige Strategien.
// Aufruf: node tools/bench.mjs [strategie …]   (Standard: flat martingale trinity)
// Siehe docs/PERFORMANCE.md. Gleiche Maschine, gleiche Node-Version, sonst sind Zahlen nicht vergleichbar.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileStrategy } from '../engine/strategy-loader.js';
import { runSimulation } from '../engine/simulator.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['flat', 'martingale', 'trinity'];
const config = { runs: 2000, seed: 2, end: { spins: 1000 }, record: { runs: 0 } };

for (const name of names) {
  const { factory } = compileStrategy(readFileSync(`${root}strategies/${name}.js`, 'utf8'));
  runSimulation({ ...config, runs: 200, seed: 1 }, factory); // Aufwärmen (JIT)
  const t = performance.now();
  const r = runSimulation(config, factory);
  const ms = performance.now() - t;
  console.log(`${name.padEnd(22)} ${(r.totalSpins / ms / 1000).toFixed(2).padStart(6)} Mio. Spins/s  (${r.totalSpins.toLocaleString('de-DE')} Spins in ${ms.toFixed(0)} ms)`);
}
