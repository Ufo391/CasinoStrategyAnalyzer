import { test, assert } from './harness.js';
import {
  CASINO_COLORS, DEFAULT_CHIPS, MAX_CHIPS, pickChipColor, isLightColor, chipForAmount, chipLabel,
  validateChipValue, addChip, removeChip, normalizeChips, activeChips, setChipActive,
} from '../ui/chips.js';

const sequence = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test('jetons: neue Farbe ist eine noch freie Casino-Farbe', () => {
  const used = new Set(DEFAULT_CHIPS.map((c) => c.color));
  for (let k = 0; k < 50; k++) {
    const color = pickChipColor(DEFAULT_CHIPS, sequence(k / 50));
    assert.ok(CASINO_COLORS.some((c) => c.hex === color), 'typische Casino-Farbe');
    assert.ok(!used.has(color), `${color} ist noch frei`);
  }
});

test('jetons: sind alle Farben vergeben, wird eine vorhandene genommen', () => {
  const all = CASINO_COLORS.map((c, i) => ({ value: i + 1, color: c.hex, builtin: false }));
  const color = pickChipColor(all, sequence(0.5));
  assert.ok(CASINO_COLORS.some((c) => c.hex === color));
});

test('jetons: Hinzufügen, Prüfen, Entfernen', () => {
  let chips = normalizeChips(null);
  assert.equal(chips.length, DEFAULT_CHIPS.length);
  assert.equal(validateChipValue(50, chips), null);
  chips = addChip(chips, 50, sequence(0));
  assert.deepEqual(chips.map((c) => c.value), [1, 5, 10, 25, 50, 100, 500]);
  assert.equal(chips.find((c) => c.value === 50).builtin, false);
  assert.ok(/gibt es schon/.test(validateChipValue(50, chips)));
  assert.ok(/größer 0/.test(validateChipValue(0, chips)));
  assert.ok(/größer 0/.test(validateChipValue(Number.NaN, chips)));
  assert.ok(/Nachkommastellen/.test(validateChipValue(1.234, chips)));
  assert.equal(validateChipValue(2.5, chips), null);
  chips = removeChip(chips, 50);
  assert.equal(chips.length, DEFAULT_CHIPS.length);
  assert.equal(removeChip(chips, 10).length, DEFAULT_CHIPS.length, 'Standard-Jetons bleiben');
  let many = normalizeChips(null);
  for (let v = 1000; many.length < MAX_CHIPS; v += 1000) many = addChip(many, v, sequence(0.3));
  assert.ok(/Höchstens/.test(validateChipValue(99, many)));
});

test('jetons: gespeicherte Liste wird geprüft', () => {
  const stored = [
    { value: 1, color: '#000000', builtin: true },
    { value: 50, color: '#e2b007', builtin: false },
    { value: 50, color: '#d9578f', builtin: false },
    { value: 10, color: '#d9578f', builtin: false },
    { value: -3, color: '#d9578f' },
    { value: 75, color: 'rot' },
    null,
  ];
  const chips = normalizeChips(stored);
  assert.deepEqual(chips.map((c) => c.value), [1, 5, 10, 25, 50, 100, 500]);
  assert.equal(chips.find((c) => c.value === 1).color, '#f3f1ea', 'Standardfarbe bleibt');
  assert.equal(chips.find((c) => c.value === 50).color, '#e2b007');
});

test('jetons: Farbe auf dem Tisch je Einsatz', () => {
  const chips = addChip(normalizeChips(null), 50, sequence(0));
  assert.equal(chipForAmount(chips, 50).value, 50);
  assert.equal(chipForAmount(chips, 30).value, 25);
  assert.equal(chipForAmount(chips, 0.5).value, 1);
  assert.equal(chipForAmount(chips, 2000).value, 500);
  assert.equal(chipLabel(2.5), '2,5');
  assert.equal(chipLabel(1500), '1,5k');
  assert.equal(chipLabel(25000), '25k');
  assert.equal(isLightColor('#f3f1ea'), true);
  assert.equal(isLightColor('#e2b007'), true);
  assert.equal(isLightColor('#222222'), false);
  assert.equal(isLightColor('#1f5fbf'), false);
});

test('jetons: aktiv und inaktiv', () => {
  let chips = addChip(normalizeChips(null), 50, sequence(0));
  assert.equal(activeChips(chips).length, 7);
  let r = setChipActive(chips, 1, false);
  assert.equal(r.error, null);
  chips = r.chips;
  assert.deepEqual(activeChips(chips).map((c) => c.value), [5, 10, 25, 50, 100, 500]);
  assert.equal(chips.length, 7, 'inaktive Jetons bleiben in der Liste');
  for (const v of [5, 10, 25, 50, 100]) chips = setChipActive(chips, v, false).chips;
  assert.deepEqual(activeChips(chips).map((c) => c.value), [500]);
  r = setChipActive(chips, 500, false);
  assert.ok(/Mindestens ein Jeton/.test(r.error), 'letzter aktiver Jeton bleibt');
  assert.equal(activeChips(r.chips).length, 1);
  chips = setChipActive(chips, 25, true).chips;
  assert.deepEqual(activeChips(chips).map((c) => c.value), [25, 500]);
  assert.ok(setChipActive(chips, 7, true).error);
});

test('jetons: Aktiv-Zustand wird gespeichert und wiederhergestellt', () => {
  let chips = addChip(normalizeChips(null), 50, sequence(0));
  chips = setChipActive(chips, 1, false).chips;
  chips = setChipActive(chips, 50, false).chips;
  const restored = normalizeChips(JSON.parse(JSON.stringify(chips)));
  assert.equal(restored.find((c) => c.value === 1).active, false);
  assert.equal(restored.find((c) => c.value === 50).active, false);
  assert.equal(restored.find((c) => c.value === 10).active, true);
  // altes Format ohne "active" und nur mit eigenen Jetons
  const old = normalizeChips([{ value: 50, color: '#e2b007', builtin: false }]);
  assert.equal(old.find((c) => c.value === 50).active, true);
  assert.equal(activeChips(old).length, 7);
  // gelöschter einziger aktiver Jeton: es bleibt einer aktiv
  let only = addChip(normalizeChips(null), 50, sequence(0));
  for (const c of DEFAULT_CHIPS) only = setChipActive(only, c.value, false).chips;
  only = removeChip(only, 50);
  assert.deepEqual(activeChips(only).map((c) => c.value), [10]);
  // alles inaktiv gespeichert → einer wird aktiv
  const none = normalizeChips(DEFAULT_CHIPS.map((c) => ({ ...c, active: false })));
  assert.deepEqual(activeChips(none).map((c) => c.value), [10]);
});
