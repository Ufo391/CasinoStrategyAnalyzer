import { test, assert } from './harness.js';
import { createRng, deriveSeed, parseSeed, hashString, MAX_SEED } from '../engine/rng.js';

test('rng: gleicher Seed ergibt gleiche Folge', () => {
  const a = createRng(12345);
  const b = createRng(12345);
  for (let i = 0; i < 1000; i++) assert.equal(a.nextUint32(), b.nextUint32());
});

test('rng: verschiedene Seeds ergeben verschiedene Folgen', () => {
  const a = createRng(1);
  const b = createRng(2);
  const sa = Array.from({ length: 20 }, () => a.nextInt(37));
  const sb = Array.from({ length: 20 }, () => b.nextInt(37));
  assert.notEqual(sa.join(','), sb.join(','));
});

test('rng: next liegt in [0, 1), nextInt im Bereich', () => {
  const r = createRng(7);
  for (let i = 0; i < 10000; i++) {
    const x = r.next();
    assert.ok(x >= 0 && x < 1, 'next in [0,1)');
    const n = r.nextInt(38);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 38, 'nextInt in [0,38)');
  }
  assert.throws(() => r.nextInt(0), /nextInt/);
});

test('rng: Gleichverteilung über 37 Felder (Chi-Quadrat)', () => {
  const r = createRng(2026);
  const counts = new Array(37).fill(0);
  const draws = 370000;
  for (let i = 0; i < draws; i++) counts[r.nextInt(37)] += 1;
  const expected = draws / 37;
  const chi2 = counts.reduce((acc, c) => acc + ((c - expected) ** 2) / expected, 0);
  // 36 Freiheitsgrade, 99,9 %-Quantil ≈ 67,99
  assert.ok(chi2 < 67.99, `chi2 = ${chi2.toFixed(2)}`);
});

test('rng: parseSeed', () => {
  assert.equal(parseSeed('123'), 123);
  assert.equal(parseSeed(' 42 '), 42);
  assert.equal(parseSeed(0), 0);
  assert.equal(parseSeed(String(MAX_SEED)), MAX_SEED);
  assert.equal(parseSeed(String(MAX_SEED + 1)), hashString(String(MAX_SEED + 1)));
  assert.equal(parseSeed('hallo'), hashString('hallo'));
  assert.equal(parseSeed(''), null);
  assert.equal(parseSeed(null), null);
});

test('rng: deriveSeed ist deterministisch und je Lauf verschieden', () => {
  assert.equal(deriveSeed(99, 1), deriveSeed(99, 1));
  const seeds = new Set();
  for (let run = 1; run <= 1000; run++) seeds.add(deriveSeed(99, run));
  assert.equal(seeds.size, 1000);
  assert.notEqual(deriveSeed(99, 1), deriveSeed(100, 1));
});
