// Presets für „Spiel und Tisch“: Variante, Sonderregel, Startkapital, Basiseinsatz und Tischlimit (mit Limits
// je Feldtyp und je Spin) unter einem Namen speichern und laden. Gemeinsam für Simulator und Play (Play nutzt
// keinen Basiseinsatz). Nur die Tischlimits haben eigene Presets in ui/limits-editor.js.
import { h, money, toast } from './dom.js';
import * as storage from './storage.js';
import { hasExtraLimits } from '../engine/limits.js';

const KEY = 'tablePresets';
const VARIANTS = { european: 'Europäisch', american: 'Amerikanisch' };
const RULES = { none: 'ohne Sonderregel', la_partage: 'La Partage', en_prison: 'En Prison' };
const listeners = new Set();

/** Gespeicherte Presets: [{ name, variant, rule, startBankroll, baseBet?, min, max, types?, total? }]. */
export function list() {
  const items = storage.load(KEY, []);
  return Array.isArray(items) ? items : [];
}

function persist(items) {
  storage.save(KEY, items);
  for (const fn of listeners) fn(items);
}

/** Speichert unter einem Namen; ein vorhandenes Preset mit gleichem Namen wird ersetzt. */
export function save(name, values) {
  const clean = String(name).trim();
  if (!clean) throw new Error('Bitte einen Namen eingeben.');
  const items = list().filter((p) => p.name !== clean);
  items.push({ ...values, name: clean });
  items.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  persist(items);
}

export function remove(name) {
  persist(list().filter((p) => p.name !== name));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Kurzbeschreibung eines Presets für die Auswahlliste. */
export function describe(p) {
  const parts = [VARIANTS[p.variant] ?? p.variant, RULES[p.rule] ?? p.rule, `Start ${money(p.startBankroll)}`];
  if (p.baseBet !== undefined && p.baseBet !== null) parts.push(`Basis ${money(p.baseBet)}`);
  parts.push(`Tisch ${money(p.min)}–${money(p.max)}`);
  if (hasExtraLimits(p)) parts.push('Limits je Feldtyp');
  return parts.join(' · ');
}

/**
 * Bedienelement: Auswahl (lädt sofort), Name + Speichern, Löschen.
 * @param {{read: () => {values: object, error: string|null}, apply: (preset: object) => void, idPrefix: string}} options
 */
export function createPresetControl({ read, apply, idPrefix }) {
  const select = h('select', { id: `${idPrefix}-preset`, 'aria-label': 'Preset laden' });
  const name = h('input', { type: 'text', id: `${idPrefix}-preset-name`, placeholder: 'Name für neues Preset', autocomplete: 'off', 'aria-label': 'Name des Presets' });
  const remove_ = h('button', { type: 'button', class: 'btn small', title: 'Ausgewähltes Preset löschen' }, 'Löschen');
  const saveButton = h('button', { type: 'button', class: 'btn small' }, 'Speichern');
  const error = h('p', { class: 'field-error' });

  const render = () => {
    const items = list();
    const current = select.value;
    select.replaceChildren(
      h('option', { value: '' }, items.length ? 'Preset laden …' : 'Noch keine Presets'),
      ...items.map((p) => h('option', { value: p.name, selected: p.name === current }, `${p.name} – ${describe(p)}`)),
    );
    select.disabled = items.length === 0;
    remove_.disabled = !select.value;
  };

  select.addEventListener('change', () => {
    const preset = list().find((p) => p.name === select.value);
    remove_.disabled = !preset;
    if (!preset) return;
    apply(preset);
    name.value = preset.name;
    error.textContent = '';
    toast(`Preset „${preset.name}“ geladen`);
  });
  saveButton.addEventListener('click', () => {
    const { values, error: readError } = read();
    if (readError) {
      error.textContent = readError;
      return;
    }
    try {
      save(name.value, values);
    } catch (err) {
      error.textContent = err.message;
      return;
    }
    error.textContent = '';
    select.value = name.value.trim();
    render();
    toast(`Preset „${name.value.trim()}“ gespeichert`);
  });
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveButton.click();
    }
  });
  remove_.addEventListener('click', () => {
    if (!select.value) return;
    const gone = select.value;
    remove(gone);
    name.value = '';
    toast(`Preset „${gone}“ gelöscht`);
  });
  subscribe(render);
  render();

  return h('div', { class: 'presets' },
    h('div', { class: 'preset-row' }, select, remove_),
    h('div', { class: 'preset-row' }, name, saveButton),
    error);
}
