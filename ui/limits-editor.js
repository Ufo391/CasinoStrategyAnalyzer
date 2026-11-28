// Limits je Feldtyp und je Spin: aufklappbarer Bereich unter Tischminimum/-maximum, gemeinsam für Simulator
// und Play. Mit eigenen Presets nur für Tischlimits (Vorlagen aus engine/limits.js plus eigene, im Browser
// gespeichert). Die Engine prüft dieselben Werte (engine/limits.js, engine/session.js).
import { h, toast, numberValue } from './dom.js';
import * as storage from './storage.js';
import {
  LIMIT_GROUPS, LIMIT_TEMPLATES, normalizeLimits, hasExtraLimits, describeLimits,
} from '../engine/limits.js';

const KEY = 'limitPresets';
const listeners = new Set();

// ---------- eigene Limit-Presets ----------

/** Eigene Limit-Presets: [{ name, limits: { min, max, types, total } }]. */
export function listOwn() {
  const items = storage.load(KEY, []);
  return Array.isArray(items) ? items.filter((p) => p && typeof p.name === 'string' && p.limits) : [];
}

function persist(items) {
  storage.save(KEY, items);
  for (const fn of listeners) fn(items);
}

/** Speichert unter einem Namen; gleicher Name ersetzt. Namen der Vorlagen sind reserviert. */
export function saveOwn(name, limits) {
  const clean = String(name).trim();
  if (!clean) throw new Error('Bitte einen Namen eingeben.');
  if (LIMIT_TEMPLATES.some((t) => t.name === clean)) throw new Error(`„${clean}“ ist eine Vorlage. Bitte einen anderen Namen wählen.`);
  const normalized = normalizeLimits(limits);
  const items = listOwn().filter((p) => p.name !== clean);
  items.push({ name: clean, limits: normalized });
  items.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  persist(items);
}

export function removeOwn(name) {
  persist(listOwn().filter((p) => p.name !== name));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------- Hilfen ----------

const fmt = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });

/** Leere Zusatz-Limits. */
export function emptyExtras() {
  return { types: {}, total: { min: null, max: null } };
}

/** Kurzer Zustand für Überschriften, z. B. „nur Standard“ oder „1:1 5–3.000 · gesamt bis 5.000“. */
export function extrasText(limits, variant) {
  if (!hasExtraLimits(limits)) return 'nur Standard';
  return describeLimits(limits, { variant }).split(' · ').slice(1).join(' · ');
}

// ---------- Bedienelement ----------

/**
 * @param {object} options
 * @param {string} options.idPrefix          Präfix für ids (sim, m)
 * @param {HTMLInputElement} options.minInput  Feld „Tischminimum“ (Standard je Wette)
 * @param {HTMLInputElement} options.maxInput  Feld „Tischmaximum“
 * @param {HTMLSelectElement} options.variantSelect  Variante (Basket gibt es nur amerikanisch)
 * @param {Function} [options.onChange]       nach jeder Änderung
 */
export function createLimitsEditor({ idPrefix, minInput, maxInput, variantSelect, onChange = () => {} }) {
  const rows = new Map(); // key → { row, min, max }
  const numberInput = (id, label) => h('input', {
    type: 'number', id, min: '0.01', step: 'any', inputmode: 'decimal', 'aria-label': label,
  });

  const tbody = h('tbody', {}, LIMIT_GROUPS.map((g) => {
    const min = numberInput(`${idPrefix}-lim-${g.key}-min`, `Minimum ${g.label} ${g.name}`);
    const max = numberInput(`${idPrefix}-lim-${g.key}-max`, `Maximum ${g.label} ${g.name}`);
    const row = h('tr', {},
      h('th', { scope: 'row' }, h('strong', {}, g.label), h('small', {}, g.name)),
      h('td', {}, min),
      h('td', {}, max));
    rows.set(g.key, { row, min, max, group: g });
    return row;
  }));
  const totalMin = numberInput(`${idPrefix}-lim-total-min`, 'Mindest-Gesamteinsatz je Spin');
  const totalMax = numberInput(`${idPrefix}-lim-total-max`, 'Höchster Gesamteinsatz je Spin');
  totalMin.placeholder = 'keiner';
  totalMax.placeholder = 'keiner';
  const state = h('small', { class: 'limits-state' });
  const error = h('p', { class: 'field-error limits-error', role: 'alert' });

  // Presets nur für Tischlimits
  const select = h('select', { id: `${idPrefix}-limit-preset`, 'aria-label': 'Limit-Preset laden' });
  const note = h('p', { class: 'hint limits-note' });
  const name = h('input', { type: 'text', id: `${idPrefix}-limit-preset-name`, placeholder: 'Name für neues Limit-Preset', autocomplete: 'off', 'aria-label': 'Name des Limit-Presets' });
  const removeButton = h('button', { type: 'button', class: 'btn small', title: 'Eigenes Limit-Preset löschen' }, 'Löschen');
  const saveButton = h('button', { type: 'button', class: 'btn small' }, 'Speichern');
  const presetError = h('p', { class: 'field-error' });

  const findPreset = (value) => {
    if (value.startsWith('t:')) return LIMIT_TEMPLATES.find((t) => t.name === value.slice(2)) ?? null;
    if (value.startsWith('o:')) return listOwn().find((p) => p.name === value.slice(2)) ?? null;
    return null;
  };

  function renderPresets() {
    const current = select.value;
    const own = listOwn();
    select.replaceChildren(
      h('option', { value: '' }, 'Limit-Preset laden …'),
      h('optgroup', { label: 'Vorlagen' }, LIMIT_TEMPLATES.map((t) => h('option', { value: `t:${t.name}`, title: t.note }, t.name))),
      own.length ? h('optgroup', { label: 'Eigene' }, own.map((p) => h('option', { value: `o:${p.name}` }, p.name))) : null,
    );
    if (findPreset(current)) select.value = current;
    removeButton.disabled = !select.value.startsWith('o:');
  }

  /** Zusatz-Limits aus den Feldern (ungeprüft, leere Felder = null). */
  function extras() {
    const value = (input) => {
      const v = numberValue(input);
      return v === null || Number.isNaN(v) ? null : v;
    };
    const types = {};
    for (const [key, r] of rows) {
      const min = value(r.min);
      const max = value(r.max);
      if (min !== null || max !== null) types[key] = { min, max };
    }
    return { types, total: { min: value(totalMin), max: value(totalMax) } };
  }

  /** Vollständige, geprüfte Limits (Standard aus Tischminimum/-maximum). */
  function read() {
    const bad = [...rows.values()].flatMap((r) => [r.min, r.max]).concat([totalMin, totalMax])
      .find((input) => Number.isNaN(numberValue(input)));
    if (bad) return { limits: null, error: `${bad.getAttribute('aria-label')} ist keine Zahl.` };
    try {
      const limits = normalizeLimits({ min: numberValue(minInput), max: numberValue(maxInput), ...extras() });
      return { limits, error: null };
    } catch (err) {
      return { limits: null, error: err.message };
    }
  }

  function setExtras({ types = {}, total = {} } = {}) {
    for (const [key, r] of rows) {
      const t = types?.[key];
      r.min.value = t?.min == null ? '' : String(t.min);
      r.max.value = t?.max == null ? '' : String(t.max);
    }
    totalMin.value = total?.min == null ? '' : String(total.min);
    totalMax.value = total?.max == null ? '' : String(total.max);
    refresh();
  }

  /** Setzt Standard und Zusatz-Limits (Preset laden, Vergleichseintrag übernehmen). */
  function apply(limits) {
    minInput.value = String(limits.min);
    maxInput.value = String(limits.max);
    setExtras(limits);
  }

  /** Platzhalter (= Standard), Basket-Zeile und Zustand aktualisieren, Fehler anzeigen. */
  function refresh() {
    const variant = variantSelect.value;
    const stdMin = numberValue(minInput);
    const stdMax = numberValue(maxInput);
    for (const r of rows.values()) {
      r.min.placeholder = stdMin > 0 ? fmt(stdMin) : 'Standard';
      r.max.placeholder = stdMax > 0 ? fmt(stdMax) : 'Standard';
      r.row.hidden = Boolean(r.group.variants && !r.group.variants.includes(variant));
    }
    const { limits, error: problem } = read();
    error.textContent = problem && (hasExtraLimits(extras()) || problem.includes('Feldtyp')) ? problem : '';
    state.textContent = limits ? extrasText(limits, variant) : 'bitte prüfen';
    el.classList.toggle('has-extras', Boolean(limits && hasExtraLimits(limits)));
  }

  select.addEventListener('change', () => {
    const preset = findPreset(select.value);
    removeButton.disabled = !select.value.startsWith('o:');
    note.textContent = preset?.note ?? '';
    if (!preset) return;
    apply(preset.limits);
    name.value = select.value.startsWith('o:') ? preset.name : '';
    presetError.textContent = '';
    onChange();
    toast(`Tischlimits „${preset.name}“ geladen`);
  });
  saveButton.addEventListener('click', () => {
    const { limits, error: problem } = read();
    if (problem) {
      presetError.textContent = problem;
      return;
    }
    try {
      saveOwn(name.value, limits);
    } catch (err) {
      presetError.textContent = err.message;
      return;
    }
    presetError.textContent = '';
    renderPresets();
    select.value = `o:${name.value.trim()}`;
    removeButton.disabled = false;
    note.textContent = '';
    toast(`Limit-Preset „${name.value.trim()}“ gespeichert`);
  });
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveButton.click();
    }
  });
  removeButton.addEventListener('click', () => {
    const preset = findPreset(select.value);
    if (!preset || !select.value.startsWith('o:')) return;
    removeOwn(preset.name);
    select.value = '';
    name.value = '';
    note.textContent = '';
    toast(`Limit-Preset „${preset.name}“ gelöscht`);
  });
  const resetButton = h('button', {
    type: 'button', class: 'btn small',
    onclick: () => {
      setExtras(emptyExtras());
      select.value = '';
      note.textContent = '';
      onChange();
    },
  }, 'Nur Standard');

  const changed = () => {
    refresh();
    onChange();
  };
  for (const r of rows.values()) {
    r.min.addEventListener('input', changed);
    r.max.addEventListener('input', changed);
  }
  totalMin.addEventListener('input', changed);
  totalMax.addEventListener('input', changed);
  minInput.addEventListener('input', refresh);
  maxInput.addEventListener('input', refresh);
  variantSelect.addEventListener('change', refresh);
  subscribe(renderPresets);

  const el = h('details', { class: 'limits-editor', id: `${idPrefix}-limits-box` },
    h('summary', {}, h('span', { class: 'limits-title' }, 'Limits je Feldtyp und je Spin'), state),
    h('div', { class: 'limits-body' },
      h('div', { class: 'presets limit-presets' },
        h('div', { class: 'preset-row' }, select, removeButton),
        note,
        h('div', { class: 'preset-row' }, name, saveButton),
        presetError),
      h('p', { class: 'hint' }, 'Je Einzelwette, nach Auszahlung. Leer = Standard (Tischminimum und -maximum oben). '
        + 'Der Gesamteinsatz ist die Summe aller Wetten eines Spins.'),
      h('div', { class: 'table-scroll' }, h('table', { class: 'data limits-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Feldtyp'), h('th', {}, 'Minimum'), h('th', {}, 'Maximum'))),
        tbody)),
      h('div', { class: 'grid2 limits-total' },
        h('label', {}, 'Gesamteinsatz je Spin: mindestens', totalMin),
        h('label', {}, 'Gesamteinsatz je Spin: höchstens', totalMax)),
      error,
      h('div', { class: 'actions' }, resetButton)));

  renderPresets();
  refresh();
  return { el, extras, read, setExtras, apply, refresh };
}
