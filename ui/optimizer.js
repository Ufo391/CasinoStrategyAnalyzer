// Optimizer tab: varies strategy and table parameters, ranks the tries by a goal with conditions,
// confirms the best and worst with a new seed and more runs (see docs/OPTIMIERUNG.md).
import { hasExtraLimits } from '../engine/limits.js';
import { extrasText } from './limits-editor.js';
import { $, h, money, int, pct, duration, download, numberValue, toast } from './dom.js';
import * as store from './strategies.js';
import * as storage from './storage.js';
import { createTabs } from './tabs.js';
import {
  getSimulationSetup, applyVariedSettings, startSimulationFromForm, VARIANT_LABELS, RULE_LABELS,
} from './simulation.js';
import { normalizeConfig } from '../engine/simulator.js';
import {
  METRICS, DEFAULT_METRIC_OPTIONS, CONFIG_DIMENSIONS, expandDimension, buildCandidates, applyCandidate, invalidReason,
  conditionValue, meetsCondition, rankCandidates, sensitivity, confirmationSeed, MAX_CANDIDATES,
} from '../engine/optimizer.js';
import { optimizationCsv, optimizationFileName, CSV_VERSION } from '../export/csv.js';
import { setNavProgress, finishNavProgress } from './nav-progress.js';
import { playEvent } from './sound.js';

const KEY = 'optSettings';
const EVEN_CHANCES = ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'];
const SAFETY_CAP = 100_000;
const MONEY_KEYS = new Set(['baseBet', 'limits.min', 'limits.max', 'startBankroll']);
const OPTION_LABELS = {
  spinMark: ['Mindestens', 'Spins (für „Anteil Läufe mit mindestens N Spins“)'],
  peakAmount: ['Großer Peak ab', '€ (Höchststand eines Laufs)'],
  finalAmount: ['Hoher Endkontostand ab', '€'],
  drawdownPercent: ['Großer Drawdown ab', '% vom Höchststand'],
};

const DEFAULTS = {
  strategyId: null,
  space: {},
  goal: 'peakShare',
  options: { ...DEFAULT_METRIC_OPTIONS },
  conditions: [],
  budget: 60,
  runs: 200,
  finalists: 5,
  confirmRuns: 1000,
  workers: 'auto',
};

let settings = { ...DEFAULTS, ...(storage.load(KEY, {}) || {}) };
const storedOptions = settings.options ?? {};
delete storedOptions.peakPercent; // before v0.4 the peak threshold was a percentage
settings.options = { ...DEFAULT_METRIC_OPTIONS, ...storedOptions };
// Thresholds in € that were never set follow the start bankroll of the simulation form (see initOptimizer).
const unsetAmounts = ['peakAmount', 'finalAmount'].filter((k) => !(k in storedOptions));
let running = null;
let lastResult = null;
let goTo = () => {};

function save() {
  storage.save(KEY, settings);
}

// ---------- helpers ----------

function autoWorkers() {
  const n = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  return Math.max(1, Math.min(8, n - 1));
}

function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

function defaultRange(v) {
  if (!(v > 0)) return { min: 0, max: 100, step: 10 };
  const step = niceStep(v / 4);
  const min = Math.max(step, Math.round(v / 2 / step) * step);
  const max = Math.max(min + step, Math.round((v * 2) / step) * step);
  return { min, max, step };
}

function valueLabel(key, v) {
  if (key === 'variant') return VARIANT_LABELS[v] ?? String(v);
  if (key === 'rule') return RULE_LABELS[v] ?? String(v);
  if (typeof v === 'boolean') return v ? 'an' : 'aus';
  if (typeof v === 'number') return MONEY_KEYS.has(key) ? money(v) : v.toLocaleString('de-DE', { maximumFractionDigits: 4 });
  return String(v);
}

function fmt(metric, v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '–';
  const unit = METRICS[metric].unit;
  if (unit === 'pct') return pct(v);
  if (unit === 'money') return money(v);
  return Number.isInteger(v) ? int(v) : (Math.round(v * 10) / 10).toLocaleString('de-DE');
}

function directionText(metric) {
  return METRICS[metric].direction === 'max' ? 'höher ist besser' : 'niedriger ist besser';
}

function currentStrategy() {
  return store.get(settings.strategyId);
}

/** Parameters the optimizer can show for a strategy and the table. */
function describeDims(strategy, base) {
  const dims = [];
  if (strategy) {
    const params = store.effectiveParams(strategy);
    const labels = strategy.paramLabels ?? {};
    const helps = strategy.paramHelp ?? {};
    const options = strategy.paramOptions ?? {};
    for (const [k, v] of Object.entries(params)) {
      if (k === 'baseBet') continue;
      const key = `param.${k}`;
      const label = labels[k] ?? (k === 'betType' ? 'Wettart (betType)' : k);
      if (Array.isArray(options[k])) dims.push({ key, label, group: 'strategy', kind: 'list', choices: options[k], current: v, help: helps[k] });
      else if (typeof v === 'boolean') dims.push({ key, label, group: 'strategy', kind: 'list', choices: [true, false], current: v, help: helps[k] });
      else if (k === 'betType' && typeof v === 'string') dims.push({ key, label, group: 'strategy', kind: 'list', choices: EVEN_CHANCES, current: v, help: helps[k] });
      else if (typeof v === 'number') dims.push({ key, label, group: 'strategy', kind: 'number', current: v, help: helps[k] });
      else dims.push({ key, label, group: 'strategy', kind: 'fixed', current: v, help: helps[k] });
    }
  }
  for (const [key, d] of Object.entries(CONFIG_DIMENSIONS)) {
    const current = key === 'limits.min' ? base?.limits?.min : key === 'limits.max' ? base?.limits?.max : base?.[key];
    dims.push({ key, label: d.label, group: 'table', kind: d.kind, choices: d.values, current });
  }
  return dims;
}

/** Engine dimensions for all rows set to "variieren". Throws for invalid ranges. */
function buildDims(described) {
  const dims = [];
  for (const d of described) {
    const st = settings.space[d.key];
    if (!st || !st.vary || d.kind === 'fixed') continue;
    if (d.kind === 'number') {
      const def = defaultRange(d.current);
      const pick = (name) => (st[name] === undefined ? def[name] : st[name]);
      dims.push({
        key: d.key, label: d.label, kind: 'number', min: pick('min'), max: pick('max'), step: pick('step'),
      });
    } else {
      const chosen = (st.values ?? d.choices).filter((v) => d.choices.some((c) => c === v));
      dims.push({ key: d.key, label: d.label, kind: 'list', values: d.choices.filter((c) => chosen.includes(c)) });
    }
  }
  return dims;
}

// ---------- form ----------

let baseSetup = null;

function refreshBase() {
  baseSetup = getSimulationSetup();
  const c = baseSetup.config;
  const end = [];
  if (c.end.bust) end.push('Pleite');
  if (c.end.target) end.push(`Ziel ${money(c.end.target)}`);
  if (c.end.spins) end.push(`${int(c.end.spins)} Spins`);
  if (c.end.stopLoss) end.push(`Stop-Loss ${money(c.end.stopLoss)}`);
  if (c.end.winGoal) end.push(`Gewinnziel ${money(c.end.winGoal)}`);
  const info = $('#opt-base-info');
  info.replaceChildren(...[
    'Fixe Werte, Lauf-Ende und Seed kommen aus dem Simulationsformular: ',
    h('strong', {}, `${VARIANT_LABELS[c.variant]}, ${RULE_LABELS[c.rule]} · Start ${money(c.startBankroll)} · Basis ${money(c.baseBet)} · Tisch ${money(c.limits.min)}–${money(c.limits.max)}${hasExtraLimits(c.limits) ? ` (${extrasText(c.limits, c.variant)})` : ''} · ${end.join(', ') || 'kein Lauf-Ende'} · Seed ${c.seed}`),
    baseSetup.errors.length ? h('span', { class: 'field-error' }, ` – Fehler im Simulationsformular: ${baseSetup.errors.join(' ')}`) : null,
    !c.end.spins && !c.end.target ? h('span', { class: 'hint' }, ` Ohne feste Spinzahl oder Zielkapital kann ein Versuch lange dauern; je Lauf sind höchstens ${int(Math.min(c.end.safety, SAFETY_CAP))} Spins erlaubt.`) : null,
  ].filter(Boolean));
  renderSpace();
  updateSummaries();
}

function renderStrategySelect() {
  const select = $('#opt-strategy');
  if (!settings.strategyId || !store.get(settings.strategyId)) {
    settings.strategyId = getSimulationSetup().strategyId ?? store.selectable()[0]?.id ?? null;
  }
  // Nur aktive Strategien (siehe Plan), dazu die gewählte.
  const items = store.selectable(settings.strategyId);
  select.replaceChildren(...[['Mitgeliefert', items.filter((s) => s.builtin)], ['Eigene', items.filter((s) => !s.builtin)]]
    .filter(([, list]) => list.length)
    .map(([label, list]) => h('optgroup', { label }, list.map((s) => h('option', { value: s.id, selected: s.id === settings.strategyId }, store.optionLabel(s))))));
}

function rowCount(d) {
  try {
    const dims = buildDims([d]);
    if (dims.length === 0) return { n: 1, error: null };
    return { n: expandDimension(dims[0]).length, error: null };
  } catch (err) {
    return { n: 0, error: err.message };
  }
}

function renderRow(d) {
  const st = settings.space[d.key] ?? {};
  const vary = Boolean(st.vary) && d.kind !== 'fixed';
  const countEl = h('span', { class: 'space-count' });
  const updateCount = () => {
    const { n, error } = rowCount(d);
    countEl.textContent = vary ? (error || `${int(n)} ${n === 1 ? 'Wert' : 'Werte'}`) : '';
    countEl.classList.toggle('field-error', Boolean(error));
    updateSummaries();
  };
  const setVary = (on) => {
    settings.space[d.key] = { ...(settings.space[d.key] ?? {}), vary: on };
    save();
    renderSpace();
    updateSummaries();
  };
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': `${d.label}: fix oder variieren` },
    h('button', { type: 'button', 'aria-pressed': String(!vary), onclick: () => setVary(false) }, 'fix'),
    h('button', {
      type: 'button', 'aria-pressed': String(vary), disabled: d.kind === 'fixed', title: d.kind === 'fixed' ? 'Dieser Parameter lässt sich nicht variieren' : null, onclick: () => setVary(true),
    }, 'variieren'));
  const head = h('div', { class: 'space-head' },
    h('span', { class: 'space-label', title: d.help || null }, d.label, h('small', {}, `aktuell ${valueLabel(d.key, d.current)}`)),
    seg);
  const row = h('div', { class: `space-row${vary ? ' varying' : ''}` }, head);
  if (vary && d.kind === 'number') {
    const def = defaultRange(d.current);
    const input = (name, label) => {
      const el = h('input', { type: 'number', step: 'any', value: String(st[name] ?? def[name]), inputmode: 'decimal', 'aria-label': `${d.label} ${label}` });
      el.addEventListener('input', () => {
        const v = numberValue(el);
        settings.space[d.key] = { ...(settings.space[d.key] ?? { vary: true }), [name]: v === null || Number.isNaN(v) ? null : v };
        save();
        updateCount();
      });
      return h('label', {}, label, el);
    };
    // Store the defaults once so the range is explicit.
    settings.space[d.key] = { min: def.min, max: def.max, step: def.step, ...st, vary: true };
    row.append(h('div', { class: 'space-range' }, input('min', 'von'), input('max', 'bis'), input('step', 'Schritt'), countEl));
  } else if (vary) {
    const chosen = st.values ?? d.choices;
    const boxes = d.choices.map((c) => {
      const cb = h('input', { type: 'checkbox' });
      cb.checked = chosen.some((v) => v === c);
      cb.addEventListener('change', () => {
        const values = d.choices.filter((x, i) => boxes[i].querySelector('input').checked);
        settings.space[d.key] = { ...(settings.space[d.key] ?? {}), vary: true, values };
        save();
        updateCount();
      });
      return h('label', { class: 'check small' }, cb, valueLabel(d.key, c));
    });
    row.append(h('div', { class: 'space-choices' }, boxes, countEl));
  }
  updateCount();
  return row;
}

let described = [];

function renderSpace() {
  const strategy = currentStrategy();
  described = describeDims(strategy, baseSetup?.config);
  const strat = described.filter((d) => d.group === 'strategy');
  $('#opt-space-strategy').replaceChildren(...(strat.length ? strat.map(renderRow) : [h('p', { class: 'hint' }, 'Diese Strategie hat außer dem Basiseinsatz keine Parameter.')]));
  $('#opt-space-table').replaceChildren(...described.filter((d) => d.group === 'table').map(renderRow));
}

function renderGoal() {
  const select = $('#opt-goal');
  const groups = [...new Set(Object.values(METRICS).map((m) => m.group))];
  select.replaceChildren(...groups.map((g) => h('optgroup', { label: g },
    Object.entries(METRICS).filter(([, m]) => m.group === g).map(([k, m]) => h('option', { value: k, selected: k === settings.goal }, `${m.label} (${m.direction === 'max' ? 'maximieren' : 'minimieren'})`)))));
  renderMetricOptions();
}

function renderMetricOptions() {
  const used = new Set([settings.goal, ...settings.conditions.map((c) => c.metric)].map((m) => METRICS[m]?.option).filter(Boolean));
  const box = $('#opt-metric-options');
  box.replaceChildren(...[...used].map((opt) => {
    const [before, after] = OPTION_LABELS[opt];
    const input = h('input', { type: 'number', min: '0', step: 'any', value: String(settings.options[opt]), inputmode: 'decimal', 'aria-label': `${before} ${after}` });
    input.addEventListener('input', () => {
      const v = numberValue(input);
      if (v !== null && !Number.isNaN(v) && v >= 0) {
        settings.options[opt] = v;
        save();
        updateSummaries();
      }
    });
    return h('label', { class: 'inline-option' }, before, input, after);
  }));
}

function renderConditions() {
  const box = $('#opt-conditions');
  box.replaceChildren(...settings.conditions.map((c, i) => {
    const metric = h('select', { 'aria-label': 'Kennzahl' }, Object.entries(METRICS).map(([k, m]) => h('option', { value: k, selected: k === c.metric }, m.label)));
    const op = h('select', { 'aria-label': 'Vergleich', class: 'op' }, [['>=', 'mindestens'], ['<=', 'höchstens']].map(([v, l]) => h('option', { value: v, selected: v === c.op }, l)));
    const unit = METRICS[c.metric].unit === 'pct' ? '%' : METRICS[c.metric].unit === 'money' ? '€' : '';
    const value = h('input', { type: 'number', step: 'any', value: String(c.value), inputmode: 'decimal', 'aria-label': 'Wert' });
    const update = () => {
      const v = numberValue(value);
      settings.conditions[i] = { metric: metric.value, op: op.value, value: v === null || Number.isNaN(v) ? 0 : v };
      save();
      updateSummaries();
    };
    metric.addEventListener('change', () => {
      settings.conditions[i] = { metric: metric.value, op: METRICS[metric.value].direction === 'max' ? '>=' : '<=', value: settings.conditions[i].value };
      save();
      renderConditions();
      renderMetricOptions();
      updateSummaries();
    });
    op.addEventListener('change', update);
    value.addEventListener('input', update);
    return h('div', { class: 'condition-row' }, metric, op, h('span', { class: 'cond-value' }, value, unit ? h('span', { class: 'unit' }, unit) : null),
      h('button', {
        type: 'button', class: 'icon-btn small danger', 'aria-label': 'Bedingung entfernen', title: 'Bedingung entfernen',
        onclick: () => {
          settings.conditions.splice(i, 1);
          save();
          renderConditions();
          renderMetricOptions();
          updateSummaries();
        },
      }, '×'));
  }));
}

function renderEffort() {
  $('#opt-budget').value = String(settings.budget);
  $('#opt-runs').value = String(settings.runs);
  $('#opt-finalists').value = String(settings.finalists);
  $('#opt-confirm-runs').value = String(settings.confirmRuns);
  const auto = autoWorkers();
  $('#opt-workers').replaceChildren(...[['auto', `Automatisch (${auto})`], ['1', '1'], ['2', '2'], ['4', '4'], ['8', '8']]
    .map(([v, l]) => h('option', { value: v, selected: String(settings.workers) === v }, l)));
}

function combinations() {
  try {
    const dims = buildDims(described);
    const total = dims.reduce((acc, d) => acc * expandDimension(d).length, 1);
    return { dims, total, error: null };
  } catch (err) {
    return { dims: [], total: 0, error: err.message };
  }
}

function updateSummaries() {
  const s = currentStrategy();
  const set = (key, text) => {
    const el = document.getElementById(`sum-${key}`);
    if (el) el.textContent = text;
  };
  set('opt-base', s ? s.name : '–');
  const { dims, total, error } = combinations();
  const tries = Math.min(total, settings.budget, MAX_CANDIDATES);
  const spaceText = error || (dims.length === 0
    ? 'nichts variabel'
    : `${dims.length} variabel · ${int(total)} Kombinationen${total > tries ? ` · ${int(tries)} zufällig ausgewählt` : ''}`);
  set('opt-space', spaceText);
  $('#opt-combos').textContent = error ? '' : (dims.length === 0
    ? 'Stelle mindestens einen Parameter auf „variieren“.'
    : `${int(total)} Kombinationen. ${total > tries ? `Es werden ${int(tries)} davon zufällig (aus dem Seed) ausgewählt.` : 'Alle werden ausprobiert.'}`);
  const condCount = settings.conditions.length;
  set('opt-goal', `${METRICS[settings.goal].label}${condCount ? ` · ${condCount} ${condCount === 1 ? 'Bedingung' : 'Bedingungen'}` : ''}`);
  set('opt-effort', `${int(tries)} Versuche × ${int(settings.runs)} Läufe · Bestätigung ${int(settings.finalists)}+${int(settings.finalists)} × ${int(settings.confirmRuns)}`);
}

// ---------- worker pool ----------

function createPool(size, code) {
  const workers = Array.from({ length: size }, () => new Worker(new URL('../simulation.worker.js', import.meta.url), { type: 'module' }));
  let stopped = false;
  let finish = null;
  return {
    run(tasks, onResult) {
      return new Promise((resolve) => {
        finish = resolve;
        if (tasks.length === 0) {
          resolve(true);
          return;
        }
        let next = 0;
        let done = 0;
        const feed = (w) => {
          if (stopped || next >= tasks.length) return;
          const task = tasks[next++];
          const complete = (data) => {
            if (stopped) return;
            onResult(task, data);
            done += 1;
            if (done === tasks.length) resolve(true);
            else feed(w);
          };
          w.onmessage = (e) => complete(e.data);
          w.onerror = (e) => {
            e.preventDefault();
            complete({ type: 'error', error: { message: e.message || 'Worker-Fehler' } });
          };
          w.postMessage({ type: 'evaluate', id: task.id, code, config: task.config, metricOptions: task.metricOptions });
        };
        workers.forEach(feed);
      });
    },
    terminate() {
      stopped = true;
      for (const w of workers) w.terminate();
      if (finish) finish(false);
    },
  };
}

// ---------- run ----------

function setRunning(on) {
  $('#opt-start').disabled = on;
  $('#opt-abort').disabled = !on;
  $('#opt-progress').hidden = !on;
  for (const el of document.querySelectorAll('#opt-form input, #opt-form select, #opt-form .seg button, #opt-add-condition')) el.disabled = on;
  if (!on) renderSpace();
}

/** Fortschritt einer Phase; `overall` (0 bis 1) über beide Phasen färbt „Optimizer“ in der Navigation. */
function progress(stage, done, total, startedAt, overall = null) {
  const share = total ? done / total : 0;
  if (overall !== null) setNavProgress('optimierung', overall);
  $('#opt-progress-bar').style.width = `${(share * 100).toFixed(1)}%`;
  const elapsed = Date.now() - startedAt;
  const eta = done > 0 && done < total ? ` · noch ca. ${duration((elapsed / done) * (total - done))}` : '';
  $('#opt-progress-text').textContent = `${stage}: ${int(done)} von ${int(total)} · ${duration(elapsed)}${eta}`;
}

function currentValue(key, base) {
  if (key.startsWith('param.')) return base.params[key.slice(6)];
  if (key === 'limits.min') return base.limits.min;
  if (key === 'limits.max') return base.limits.max;
  return base[key];
}

async function start(event) {
  event.preventDefault();
  const error = $('#opt-error');
  error.textContent = '';
  const strategy = currentStrategy();
  if (!strategy) {
    error.textContent = 'Bitte eine Strategie wählen.';
    return;
  }
  if (strategy.error) {
    error.textContent = `Die Strategie hat Fehler: ${strategy.error.message}`;
    return;
  }
  refreshBase();
  if (baseSetup.errors.length) {
    error.textContent = `Simulationsformular: ${baseSetup.errors.join(' ')}`;
    return;
  }
  const { dims, error: dimError } = combinations();
  if (dimError) {
    error.textContent = dimError;
    return;
  }
  if (dims.length === 0) {
    error.textContent = 'Stelle mindestens einen Parameter auf „variieren“.';
    return;
  }

  const params = { ...store.effectiveParams(strategy) };
  delete params.baseBet;
  let base;
  try {
    base = normalizeConfig({
      ...baseSetup.config,
      params,
      runs: settings.runs,
      forced: { values: [], scope: 'first', includeInStats: false },
      record: { runs: 0, maxSpins: 0 },
      end: { ...baseSetup.config.end, safety: Math.min(baseSetup.config.end.safety, SAFETY_CAP) },
    });
  } catch (err) {
    error.textContent = err.message;
    return;
  }
  const goal = settings.goal;
  const conditions = settings.conditions.map((c) => ({ metric: c.metric, op: c.op, value: conditionValue(c.metric, c.value), entered: c.value }));
  const { candidates, total, grid } = buildCandidates(dims, { budget: settings.budget, seed: base.seed });
  const reference = Object.fromEntries(dims.map((d) => [d.key, currentValue(d.key, base)]));
  const entries = candidates.map((candidate, index) => ({ index, candidate, reference: false }));
  // The current settings are tried as well; if they are already one of the tries, that try is marked.
  const same = entries.find((e) => dims.every((d) => e.candidate[d.key] === reference[d.key]));
  if (same) same.reference = true;
  else entries.push({ index: entries.length, candidate: reference, reference: true });
  for (const e of entries) {
    e.config = applyCandidate(base, e.candidate);
    e.invalid = invalidReason(e.config);
    e.metrics = null;
  }

  const size = settings.workers === 'auto' ? autoWorkers() : Number(settings.workers) || 1;
  const startedAt = Date.now();
  setRunning(true);
  playEvent('start'); // im Klick: danach darf der Browser auch den Fertig-Sound spielen
  const pool = createPool(size, strategy.code);
  running = pool;

  // Phase 1: search with the same seed for all tries
  const todo = entries.filter((e) => !e.invalid);
  // Gesamtfortschritt nach Läufen gewichtet; die Zahl der Bestätigungen ist vorher nur geschätzt.
  const searchWeight = todo.length * settings.runs;
  const confirmEstimate = settings.finalists > 0 ? Math.min(todo.length, 2 * settings.finalists + 1) * settings.confirmRuns : 0;
  let done = 0;
  progress('Suche', 0, todo.length, startedAt, 0);
  const ok = await pool.run(todo.map((e) => ({ id: e.index, config: e.config, metricOptions: settings.options })), (task, msg) => {
    const entry = entries[task.id];
    if (msg.type === 'evaluated') entry.metrics = msg.metrics;
    else entry.invalid = `Fehler: ${msg.error?.message ?? 'unbekannt'}`;
    done += 1;
    progress('Suche', done, todo.length, startedAt, (done * settings.runs) / Math.max(1, searchWeight + confirmEstimate));
  });
  if (!ok) return;

  // Phase 2: confirm the best and worst with a new seed and more runs
  const ranked = rankCandidates(entries, goal, conditions);
  const valid = ranked.filter((e) => e.valid);
  // Without confirmation the lists still show the search results (5 each).
  const listSize = settings.finalists > 0 ? settings.finalists : 5;
  const k = Math.max(0, Math.min(listSize, Math.floor(valid.length / 2) || valid.length));
  const best = valid.slice(0, k);
  const worst = valid.slice(Math.max(k, valid.length - k)).reverse();
  const refEntry = ranked.find((e) => e.reference);
  const confirmSet = settings.finalists > 0
    ? [...new Map([...best, ...worst, ...(refEntry && refEntry.valid ? [refEntry] : [])].map((e) => [e.index, e])).values()]
    : [];
  const confirmSeed = confirmationSeed(base.seed);
  const confirmed = new Map();
  done = 0;
  if (confirmSet.length) {
    const totalWeight = searchWeight + confirmSet.length * settings.confirmRuns;
    progress('Bestätigung', 0, confirmSet.length, startedAt, searchWeight / totalWeight);
    const ok2 = await pool.run(confirmSet.map((e) => ({
      id: e.index, config: { ...e.config, runs: settings.confirmRuns, seed: confirmSeed }, metricOptions: settings.options,
    })), (task, msg) => {
      if (msg.type === 'evaluated') confirmed.set(task.id, msg.metrics);
      done += 1;
      progress('Bestätigung', done, confirmSet.length, startedAt, (searchWeight + done * settings.confirmRuns) / totalWeight);
    });
    if (!ok2) return;
  }
  pool.terminate();
  running = null;
  setRunning(false);
  finishNavProgress('optimierung', { ok: true });
  playEvent('done');

  for (const e of ranked) e.confirm = confirmed.get(e.index) ?? null;
  const dir = METRICS[goal].direction === 'max' ? -1 : 1;
  const confirmOrder = (list) => [...list].sort((a, b) => {
    const fa = a.confirm && conditions.every((c) => meetsCondition(a.confirm, c)) ? 0 : 1;
    const fb = b.confirm && conditions.every((c) => meetsCondition(b.confirm, c)) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const va = a.confirm?.[goal] ?? a.value;
    const vb = b.confirm?.[goal] ?? b.value;
    return va === vb ? a.rank - b.rank : dir * (va - vb);
  });

  lastResult = {
    strategyId: strategy.id,
    strategyName: strategy.name,
    base,
    dims,
    goal,
    conditions,
    options: { ...settings.options },
    ranked,
    best: settings.finalists > 0 ? confirmOrder(best) : best,
    worst: settings.finalists > 0 ? confirmOrder(worst).reverse() : worst,
    reference: refEntry ? { ...refEntry, confirm: confirmed.get(refEntry.index) ?? null } : null,
    total,
    grid,
    tries: candidates.length,
    confirmSeed,
    confirmRuns: settings.confirmRuns,
    finalists: settings.finalists,
    durationMs: Date.now() - startedAt,
    startedAt: new Date(startedAt),
  };
  renderResult(lastResult);
  toast('Optimierung fertig');
  if (window.innerWidth < 980) $('#opt-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function abort() {
  if (running) running.terminate();
  running = null;
  setRunning(false);
  finishNavProgress('optimierung', { ok: false });
  playEvent('abort');
  $('#opt-error').textContent = 'Optimierung abgebrochen.';
}

// ---------- results ----------

function feasibleText(r, metrics) {
  if (!r.conditions.length || !metrics) return null;
  const ok = r.conditions.every((c) => meetsCondition(metrics, c));
  return h('span', { class: `badge ${ok ? 'ok' : 'danger'}`, title: ok ? 'Alle Bedingungen erfüllt' : 'Mindestens eine Bedingung verletzt' }, ok ? 'erfüllt' : 'verletzt');
}

function applyEntry(r, entry, simulate) {
  try {
    applyVariedSettings(r.strategyId, entry.candidate);
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  goTo('simulation');
  if (simulate) startSimulationFromForm();
  else toast('Einstellungen in den Simulator übernommen');
}

const KPI_KEYS = ['bustRate', 'meanSpins', 'meanPeak', 'meanFinal'];

/** Best or worst candidates as cards: varied values, goal (search → confirmation), key figures, actions. */
function candidateCards(r, list, confirmed) {
  const kpis = KPI_KEYS.filter((k) => k !== r.goal);
  return h('div', { class: 'cand-list' }, list.map((e, i) => {
    const m = (confirmed && e.confirm) || e.metrics;
    const main = confirmed && e.confirm ? e.confirm[r.goal] : e.metrics?.[r.goal];
    return h('article', { class: `cand${e.reference ? ' reference' : ''}` },
      h('div', { class: 'cand-head' },
        h('span', { class: 'cand-pos', 'aria-label': `Position ${i + 1}` }, String(i + 1)),
        h('div', { class: 'cand-values' }, r.dims.map((d) => h('span', { class: 'cand-value' }, h('small', {}, d.label), valueLabel(d.key, e.candidate[d.key])))),
        e.reference ? h('span', { class: 'badge', title: 'Deine aktuellen Einstellungen' }, 'aktuell') : null),
      h('div', { class: 'cand-goal' },
        h('span', { class: 'cand-goal-value' }, fmt(r.goal, main)),
        h('span', { class: 'cand-goal-meta' },
          METRICS[r.goal].label,
          confirmed && e.confirm ? h('small', {}, `Bestätigung · Suche ${fmt(r.goal, e.metrics[r.goal])}, dort Platz ${int(e.rank)}`) : h('small', {}, `Suche · Platz ${int(e.rank)}`)),
        feasibleText(r, m)),
      h('dl', { class: 'cand-kpis' }, kpis.map((k) => h('div', {}, h('dt', {}, METRICS[k].label), h('dd', {}, fmt(k, m?.[k]))))),
      h('div', { class: 'cand-actions' },
        h('button', { type: 'button', class: 'btn small', onclick: () => applyEntry(r, e, false), title: 'Werte ins Simulationsformular übernehmen' }, 'Übernehmen'),
        h('button', { type: 'button', class: 'btn small primary', onclick: () => applyEntry(r, e, true), title: 'Übernehmen und Simulation starten' }, 'Simulieren')));
  }));
}

/** All candidates as a table (search figures). */
function entryTable(r, list) {
  const kpis = KPI_KEYS.filter((k) => k !== r.goal);
  const rows = list.map((e) => h('tr', { class: e.reference ? 'reference' : '' },
    h('td', { class: 'num' }, e.valid ? int(e.rank) : '–', e.reference ? h('span', { class: 'badge', title: 'Deine aktuellen Einstellungen' }, 'aktuell') : null),
    h('td', {}, h('button', {
      type: 'button', class: 'btn small', disabled: !e.valid, onclick: () => applyEntry(r, e, false), title: 'Werte ins Simulationsformular übernehmen',
    }, 'Übernehmen')),
    r.dims.map((d) => h('td', {}, valueLabel(d.key, e.candidate[d.key]))),
    h('td', { class: 'num strong' }, fmt(r.goal, e.metrics?.[r.goal])),
    r.conditions.length ? h('td', {}, e.invalid ? h('span', { class: 'hint' }, e.invalid) : feasibleText(r, e.metrics)) : null,
    kpis.map((k) => h('td', { class: 'num' }, fmt(k, e.metrics?.[k])))));
  return h('div', { class: 'table-scroll' }, h('table', { class: 'data opt-table' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'num' }, 'Platz'),
      h('th', {}, ''),
      r.dims.map((d) => h('th', {}, d.label)),
      h('th', { class: 'num' }, METRICS[r.goal].label),
      r.conditions.length ? h('th', {}, 'Bedingungen') : null,
      kpis.map((k) => h('th', { class: 'num' }, METRICS[k].label)))),
    h('tbody', {}, rows)));
}

function influencePanel(panel, r) {
  const valid = r.ranked.filter((e) => e.valid && !e.reference && e.metrics[r.goal] !== null);
  if (valid.length === 0) {
    panel.append(h('p', { class: 'empty' }, 'Keine gültigen Versuche.'));
    return;
  }
  const overall = valid.reduce((acc, e) => acc + e.metrics[r.goal], 0) / valid.length;
  const better = METRICS[r.goal].direction === 'max' ? 1 : -1;
  const data = sensitivity(valid, r.dims, r.goal)
    .filter((d) => d.values.length > 0)
    .map((d) => {
      const means = d.values.map((v) => v.mean);
      return { ...d, spread: Math.max(...means) - Math.min(...means) };
    })
    .sort((a, b) => b.spread - a.spread);
  const maxDev = Math.max(...data.flatMap((d) => d.values.map((v) => Math.abs(v.mean - overall)))) || 1;
  panel.append(h('p', { class: 'hint' },
    `Durchschnitt von „${METRICS[r.goal].label}“ je Wert eines Parameters, über alle ${int(valid.length)} gültigen Versuche der Suche. `,
    `Die Balken zeigen die Abweichung vom Gesamtdurchschnitt (${fmt(r.goal, overall)}): `,
    h('span', { class: 'legend-swatch good' }), ' besser, ', h('span', { class: 'legend-swatch bad' }), ' schlechter. ',
    'Oben steht der Parameter mit der größten Spanne, er wirkt am stärksten. In Klammern: Anzahl Versuche mit diesem Wert.'));
  for (const dim of data) {
    const bestMean = better > 0 ? Math.max(...dim.values.map((v) => v.mean)) : Math.min(...dim.values.map((v) => v.mean));
    panel.append(h('div', { class: 'influence' },
      h('h4', {}, dim.label, h('small', {}, `Spanne ${fmt(r.goal, dim.spread)}`)),
      h('div', { class: 'influence-rows' }, dim.values.map((v) => {
        const dev = v.mean - overall;
        const w = (Math.abs(dev) / maxDev) * 50;
        const good = dev * better >= 0;
        const style = dev >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
        return h('div', { class: `influence-row${v.mean === bestMean ? ' best' : ''}` },
          h('span', { class: 'influence-label' }, valueLabel(dim.key, v.value)),
          h('span', { class: 'influence-track' }, h('span', { class: `influence-bar ${good ? 'good' : 'bad'}`, style })),
          h('span', { class: 'influence-value' }, fmt(r.goal, v.mean), h('small', {}, ` (${int(v.count)})`)));
      }))));
  }
}

function exportCsv(r) {
  download(optimizationFileName(r.startedAt, r.base.seed), optimizationCsv(r.ranked, r.dims, r.goal), 'text/csv');
}

function renderResult(r) {
  const box = $('#opt-results');
  box.textContent = '';
  const invalid = r.ranked.filter((e) => !e.valid);
  const feasible = r.ranked.filter((e) => e.valid && e.feasible);
  const valid = r.ranked.filter((e) => e.valid);
  const reasons = [...new Set(invalid.map((e) => e.invalid))];
  box.append(...[
    h('div', { class: 'card-head' }, h('h2', {}, `Ergebnis: ${METRICS[r.goal].label}`), h('span', { class: 'badge' }, directionText(r.goal))),
    h('p', { class: 'meta-line' },
      `${r.strategyName} · variiert: ${r.dims.map((d) => d.label).join(', ')} · ${int(r.tries)} Versuche (${r.grid ? 'alle Kombinationen' : `Zufallsauswahl aus ${int(r.total)}`}) à ${int(r.base.runs)} Läufe · Seed ${r.base.seed} · `,
      r.finalists > 0 ? `Bestätigung: ${int(r.confirmRuns)} Läufe, Seed ${r.confirmSeed} · ` : '',
      `Dauer ${duration(r.durationMs)}`),
    r.conditions.length ? h('p', { class: 'meta-line' }, 'Bedingungen: ', r.conditions.map((c) => `${METRICS[c.metric].label} ${c.op === '>=' ? 'mindestens' : 'höchstens'} ${METRICS[c.metric].unit === 'pct' ? `${c.entered} %` : METRICS[c.metric].unit === 'money' ? money(c.entered) : c.entered}`).join(' · ')) : null,
  ].filter(Boolean));
  if (invalid.length) {
    box.append(h('div', { class: 'notice warn' }, `${int(invalid.length)} ${invalid.length === 1 ? 'Versuch wurde' : 'Versuche wurden'} übersprungen: ${reasons.slice(0, 3).join(' ')}`));
  }
  const values = valid.map((e) => e.value);
  if (valid.length > 1 && Math.max(...values) - Math.min(...values) < 1e-12) {
    box.append(h('div', { class: 'notice info' }, `Alle gültigen Versuche erreichen beim Hauptziel denselben Wert (${fmt(r.goal, values[0])}). Beste und Schlechteste unterscheiden sich dann nur durch die Reihenfolge. Wähle ein anderes Ziel, ändere das Lauf-Ende oder erweitere die Bereiche.`));
  }
  if (r.conditions.length && valid.length && feasible.length === 0) {
    box.append(h('div', { class: 'notice danger' }, 'Kein Versuch erfüllt alle Bedingungen. Die Rangliste zeigt die Versuche trotzdem, sortiert nach dem Ziel.'));
  }
  if (r.reference && r.reference.valid) {
    box.append(h('p', { class: 'reference-line' },
      'Deine aktuellen Einstellungen: ', h('strong', {}, `Platz ${int(r.reference.rank)} von ${int(valid.length)}`),
      ` (${fmt(r.goal, r.reference.metrics[r.goal])}${r.reference.confirm ? `, bestätigt ${fmt(r.goal, r.reference.confirm[r.goal])}` : ''})`));
  }
  if (valid.length === 0) {
    box.append(h('p', { class: 'empty' }, 'Kein gültiger Versuch. Prüfe die Bereiche (z. B. Basiseinsatz innerhalb des Tischlimits).'));
    return;
  }
  const confirmed = r.finalists > 0;
  const tabs = createTabs([
    {
      id: 'best',
      label: 'Beste',
      render: (panel) => {
        panel.append(h('p', { class: 'hint' }, confirmed
          ? `Die ${int(r.best.length)} besten Versuche der Suche, mit neuem Seed und ${int(r.confirmRuns)} Läufen nachgerechnet und danach sortiert. Die große Zahl ist die Bestätigung. Liegt sie weit unter dem Wert der Suche, war der Versuch eher Glück.`
          : 'Die besten Versuche der Suche.'));
        panel.append(candidateCards(r, r.best, confirmed));
      },
    },
    {
      id: 'worst',
      label: 'Schlechteste',
      render: (panel) => {
        panel.append(h('p', { class: 'hint' }, `Die schlechtesten gültigen Versuche, der schlechteste zuerst${confirmed ? ', ebenfalls nachgerechnet' : ''}. Zeigt, unter welchen Bedingungen das Ziel am wenigsten erreicht wird.`));
        panel.append(candidateCards(r, r.worst, confirmed));
      },
    },
    { id: 'influence', label: 'Einfluss', render: (panel) => influencePanel(panel, r) },
    {
      id: 'all',
      label: 'Alle Versuche',
      render: (panel) => {
        panel.append(h('p', { class: 'hint' }, `${int(r.ranked.length)} Versuche nach Rang, mit den Zahlen der Suche (inkl. deiner aktuellen Einstellungen). ${r.conditions.length ? 'Erst die, die alle Bedingungen erfüllen, dann die übrigen. ' : ''}Übersprungene stehen am Ende.`));
        panel.append(entryTable(r, r.ranked));
      },
    },
    {
      id: 'export',
      label: 'Export',
      render: (panel) => panel.append(
        h('p', { class: 'hint' }, `CSV mit einer Zeile pro Versuch: Rang, variierte Werte, Ziel in Suche und Bestätigung und alle Kennzahlen der Suche. Anteile stehen in Prozent. CSV-Format ${CSV_VERSION}, beschrieben in docs/EXPORT.md.`),
        h('button', { type: 'button', class: 'btn', onclick: () => exportCsv(r) }, `CSV aller Versuche (${int(r.ranked.length)})`)),
    },
  ], { storageKey: 'optResultTab' });
  box.append(tabs.el);
}

// ---------- init ----------

export function initOptimizer({ goTo: navigate }) {
  goTo = navigate;
  renderStrategySelect();
  refreshBase();
  const startBankroll = baseSetup?.config?.startBankroll;
  if (startBankroll > 0) {
    if (unsetAmounts.includes('peakAmount')) settings.options.peakAmount = Math.round(startBankroll * 1.5);
    if (unsetAmounts.includes('finalAmount')) settings.options.finalAmount = startBankroll;
  }
  renderGoal();
  renderConditions();
  renderEffort();
  updateSummaries();

  store.subscribe(() => {
    renderStrategySelect();
    renderSpace();
    updateSummaries();
  });
  window.addEventListener('hashchange', () => {
    if (location.hash === '#optimierung' && !running) refreshBase();
  });
  $('#opt-strategy').addEventListener('change', (e) => {
    settings.strategyId = e.target.value;
    save();
    renderSpace();
    updateSummaries();
  });
  $('#opt-goal').addEventListener('change', (e) => {
    settings.goal = e.target.value;
    save();
    renderMetricOptions();
    updateSummaries();
  });
  $('#opt-add-condition').addEventListener('click', () => {
    settings.conditions.push({ metric: 'bustRate', op: '<=', value: 50 });
    save();
    renderConditions();
    renderMetricOptions();
    updateSummaries();
  });
  const effort = [['opt-budget', 'budget', 1, MAX_CANDIDATES], ['opt-runs', 'runs', 10, 100000], ['opt-finalists', 'finalists', 0, 50], ['opt-confirm-runs', 'confirmRuns', 10, 1000000]];
  for (const [id, key, min, max] of effort) {
    $(`#${id}`).addEventListener('input', (e) => {
      const v = Math.floor(numberValue(e.target));
      if (Number.isFinite(v) && v >= min && v <= max) {
        settings[key] = v;
        save();
        updateSummaries();
      }
    });
  }
  $('#opt-workers').addEventListener('change', (e) => {
    settings.workers = e.target.value;
    save();
  });
  $('#opt-goto-sim').addEventListener('click', () => goTo('simulation'));
  $('#opt-form').addEventListener('submit', start);
  $('#opt-abort').addEventListener('click', abort);
  for (const el of document.querySelectorAll('#opt-form .form-section')) {
    const key = el.dataset.section;
    const saved = storage.load('optSections', {}) || {};
    if (key in saved) el.open = saved[key];
    el.addEventListener('toggle', () => {
      const state = storage.load('optSections', {}) || {};
      state[key] = el.open;
      storage.save('optSections', state);
    });
  }
}
