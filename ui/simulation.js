// Simulation tab: configuration form, worker control, evaluation and comparison.
import { $, h, money, signedMoney, int, pct, duration, download, numberValue, sessionId, toast } from './dom.js';
import * as store from './strategies.js';
import * as storage from './storage.js';
import { renderDistribution } from './histogram.js';
import { createTabs } from './tabs.js';
import { createRoulette, numberIndex } from '../engine/games/roulette.js';
import { createBankrollChart } from './linechart.js';
import { parseForcedInput } from '../engine/forced.js';
import { parseSeed, randomSeed } from '../engine/rng.js';
import {
  END_REASONS, RANKINGS, rankRuns, countPeaks, countDrawdowns, countFinals, liquidRuns, summarize,
} from '../engine/stats.js';
import { runSummaries } from '../engine/simulator.js';
import * as sessions from './session-store.js';
import { setNavProgress, finishNavProgress } from './nav-progress.js';
import { playEvent } from './sound.js';
import * as appSettings from './settings-store.js';
import { createPresetControl } from './table-presets.js';
import { createSpinPager } from './spin-table.js';
import { createLimitsEditor } from './limits-editor.js';
import { smallestStake, hasExtraLimits, describeLimits } from '../engine/limits.js';
import { historyCsv, summaryCsv, csvFileName, CSV_VERSION } from '../export/csv.js';

const SETTINGS_KEY = 'simSettings';
const LIMITS_KEY = 'simLimitExtras'; // Limits je Feldtyp und je Spin (Standard steht in simSettings)
const KPI_HIDDEN_KEY = 'kpiHidden';
const COMPARE_KEY = 'comparisons';
const MAX_COMPARISONS = 30;

export const REASON_LABELS = {
  bust: 'Pleite',
  target: 'Zielkapital',
  spins: 'Feste Spinzahl',
  stop_loss: 'Stop-Loss',
  win_goal: 'Gewinnziel',
  safety: 'Sicherheitsgrenze',
  manual: 'Vom Nutzer beendet',
};
export const VARIANT_LABELS = { european: 'Europäisch', american: 'Amerikanisch' };
export const RULE_LABELS = { none: 'ohne Sonderregel', la_partage: 'La Partage', en_prison: 'En Prison' };
const EVEN_CHANCES = ['rot', 'schwarz', 'gerade', 'ungerade', 'manque', 'passe'];

const FIELD_IDS = [
  'sim-variant', 'sim-rule', 'sim-strategy', 'sim-bankroll', 'sim-basebet', 'sim-min', 'sim-max',
  'end-bust', 'end-target-on', 'end-target', 'end-spins-on', 'end-spins', 'end-stoploss-on', 'end-stoploss',
  'end-wingoal-on', 'end-wingoal', 'end-safety', 'sim-runs', 'sim-seed', 'sim-forced', 'sim-forced-scope',
  'sim-forced-stats', 'sim-record-runs', 'sim-record-max',
];
const END_TOGGLES = [['end-target-on', 'end-target'], ['end-spins-on', 'end-spins'], ['end-stoploss-on', 'end-stoploss'], ['end-wingoal-on', 'end-wingoal']];

let worker = null;
let stallTimer = null;
let lastMessageAt = 0;
let lastResult = null;
let onOpenEditor = () => {};
let limitsEditor = null;

/** Kleinster Einsatz, mit dem an diesem Tisch noch gesetzt werden kann (darunter pleite, nicht fortsetzbar). */
function minStakeOf(config) {
  return smallestStake(config.limits, config.variant);
}

// ---------- settings ----------

function saveSettings() {
  const values = {};
  for (const id of FIELD_IDS) {
    const el = document.getElementById(id);
    values[id] = el.type === 'checkbox' ? el.checked : el.value;
  }
  storage.save(SETTINGS_KEY, values);
  if (limitsEditor) storage.save(LIMITS_KEY, limitsEditor.extras());
}

function restoreSettings(values) {
  if (!values) return;
  for (const id of FIELD_IDS) {
    const el = document.getElementById(id);
    if (!el || !(id in values)) continue;
    if (el.type === 'checkbox') el.checked = values[id] === true;
    else el.value = values[id];
  }
}

function updateEndRows() {
  for (const [toggle, input] of END_TOGGLES) {
    const on = $(`#${toggle}`).checked;
    $(`#${input}`).disabled = !on;
    $(`#${input}`).closest('.end-row').classList.toggle('off', !on);
  }
}

const SECTIONS_KEY = 'simSections';

/** Short summary of each form section, visible while the section is closed. */
function updateSummaries() {
  const n = (id) => numberValue($(`#${id}`));
  const s = selectedStrategy();
  const set = (key, text) => {
    const el = document.getElementById(`sum-${key}`);
    if (el) el.textContent = text;
  };
  if (s) {
    const params = store.effectiveParams(s);
    const extra = Object.entries(params).filter(([k]) => k !== 'baseBet').map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`);
    set('strategy', [s.name, ...extra].join(' · '));
  }
  const extras = limitsEditor && hasExtraLimits(limitsEditor.extras()) ? ' · Limits je Feldtyp' : '';
  set('table', `${VARIANT_LABELS[$('#sim-variant').value]} · ${RULE_LABELS[$('#sim-rule').value]} · Start ${money(n('sim-bankroll'))} · Basis ${money(n('sim-basebet'))} · Tisch ${money(n('sim-min'))}–${money(n('sim-max'))}${extras}`);
  const end = [];
  if ($('#end-bust').checked) end.push('Pleite');
  if ($('#end-target-on').checked) end.push(`Ziel ${money(n('end-target'))}`);
  if ($('#end-spins-on').checked) end.push(`${int(n('end-spins'))} Spins`);
  if ($('#end-stoploss-on').checked) end.push(`Stop-Loss ${money(n('end-stoploss'))}`);
  if ($('#end-wingoal-on').checked) end.push(`Gewinnziel ${money(n('end-wingoal'))}`);
  end.push(`max. ${int(n('end-safety'))}`);
  set('end', end.join(' · '));
  const seed = $('#sim-seed').value.trim();
  set('runs', `${int(n('sim-runs'))} Läufe · Seed ${seed || 'zufällig'}`);
  const debug = debugOn() && $('#sim-forced').value.trim() !== '';
  const advanced = document.getElementById('sum-advanced');
  if (advanced) {
    advanced.replaceChildren(
      debug ? h('span', { class: 'badge danger' }, 'Debug aktiv') : 'Debug aus',
      ` · Verlauf ${int(n('sim-record-runs'))} Läufe`);
  }
}

function initSections() {
  const saved = storage.load(SECTIONS_KEY, null);
  for (const el of document.querySelectorAll('#sim-form .form-section')) {
    const key = el.dataset.section;
    if (saved && key in saved) el.open = saved[key];
    el.addEventListener('toggle', () => {
      const state = storage.load(SECTIONS_KEY, {}) || {};
      state[key] = el.open;
      storage.save(SECTIONS_KEY, state);
    });
  }
}

/** Debug-Funktionen nur mit eingeschaltetem Debug-Schalter in den Einstellungen. */
function debugOn() {
  return appSettings.get().debugEnabled === true;
}

function updateDebugBadge() {
  $('#sim-debug').hidden = !debugOn();
  const active = debugOn() && $('#sim-forced').value.trim() !== '';
  $('#sim-debug-badge').hidden = !active;
  const start = $('#sim-start');
  start.classList.toggle('debug', active);
  start.classList.toggle('primary', !active);
  start.textContent = active ? 'Simulation starten (Debug)' : 'Simulation starten';
  updateSummaries();
}

// ---------- strategy selection and parameters ----------

/**
 * Auswahl der Strategie: nur aktive (siehe Plan), dazu die gewählte. `wanted` wählt eine bestimmte
 * Strategie aus, auch eine inaktive (z. B. aus einem Vergleichseintrag oder „Im Simulator verwenden“).
 */
function renderStrategyOptions(wanted = null) {
  const select = $('#sim-strategy');
  const current = wanted ?? (select.value || storage.load(SETTINGS_KEY, {})?.['sim-strategy']);
  select.textContent = '';
  const items = store.selectable(current);
  const groups = [['Mitgeliefert', items.filter((s) => s.builtin)], ['Eigene', items.filter((s) => !s.builtin)]];
  for (const [label, list] of groups) {
    if (list.length === 0) continue;
    const group = h('optgroup', { label });
    for (const s of list) group.append(h('option', { value: s.id }, store.optionLabel(s)));
    select.append(group);
  }
  if (current && items.some((s) => s.id === current)) select.value = current;
  renderParams();
}

function selectedStrategy() {
  return store.get($('#sim-strategy').value);
}

/**
 * Formularfeld für einen Strategie-Parameter: kurze Beschriftung, optional ein Info-Knopf, der die
 * längere Erklärung aus paramHelp aufklappt (Tooltips gibt es auf dem Handy nicht).
 */
function paramField({ id, label, help, input, check = false }) {
  input.id = id;
  let info = null;
  let helpText = null;
  if (help) {
    helpText = h('p', { class: 'param-help', id: `${id}-help`, hidden: true }, help);
    info = h('button', {
      type: 'button', class: 'info-btn', 'aria-label': `Erklärung zu ${label}`, 'aria-expanded': 'false', 'aria-controls': `${id}-help`, title: help,
    }, 'i');
    info.addEventListener('click', () => {
      const open = helpText.hidden;
      helpText.hidden = !open;
      info.setAttribute('aria-expanded', String(open));
    });
  }
  if (check) {
    return h('div', { class: 'param-field check-field' },
      h('div', { class: 'param-head' }, h('label', { class: 'check', for: id }, input, label), info), helpText);
  }
  return h('div', { class: 'param-field' }, h('div', { class: 'param-head' }, h('label', { for: id }, label), info), input, helpText);
}

/** Beschreibung der Strategie: lange Texte auf zwei Zeilen gekürzt, „mehr“ klappt sie auf. */
function renderDescription(s) {
  const box = $('#sim-strategy-desc');
  const text = s ? (s.error ? `Fehler: ${s.error.message}` : s.description) : '';
  box.classList.toggle('field-error', Boolean(s && s.error));
  const long = text.length > 90 && !(s && s.error);
  const span = h('span', { class: long ? 'clamp-2' : '' }, text);
  if (!long) {
    box.replaceChildren(span);
    return;
  }
  const more = h('button', { type: 'button', class: 'btn-link more-btn', 'aria-expanded': 'false' }, 'mehr');
  more.addEventListener('click', () => {
    const open = span.classList.toggle('clamp-2') === false;
    more.textContent = open ? 'weniger' : 'mehr';
    more.setAttribute('aria-expanded', String(open));
  });
  box.replaceChildren(span, ' ', more);
}

function renderParams() {
  const container = $('#sim-params');
  container.textContent = '';
  const s = selectedStrategy();
  renderDescription(s);
  if (!s) return;
  const params = store.effectiveParams(s);
  const labels = s.paramLabels ?? {};
  const help = s.paramHelp ?? {};
  const choices = s.paramOptions ?? {};
  for (const [key, value] of Object.entries(params)) {
    if (key === 'baseBet') continue;
    const label = labels[key] ?? key;
    const id = `sim-param-${key}`;
    let input;
    if (typeof value === 'boolean') {
      input = h('input', { type: 'checkbox', 'data-param': key, 'data-kind': 'boolean' });
      input.checked = value;
      container.append(paramField({ id, label, help: help[key], input, check: true }));
      continue;
    }
    if (Array.isArray(choices[key]) && (typeof value === 'string' || typeof value === 'number')) {
      const kind = typeof value === 'number' ? 'number' : 'string';
      const list = choices[key].some((o) => o === value) ? choices[key] : [...choices[key], value];
      input = h('select', { 'data-param': key, 'data-kind': kind },
        list.map((o) => h('option', { value: String(o), selected: o === value }, String(o))));
    } else if (key === 'betType' && typeof value === 'string') {
      input = h('select', { 'data-param': key, 'data-kind': 'string' },
        EVEN_CHANCES.map((t) => h('option', { value: t, selected: t === value }, t)));
      if (!EVEN_CHANCES.includes(value)) input.append(h('option', { value, selected: true }, value));
    } else if (typeof value === 'number') {
      input = h('input', { type: 'number', step: 'any', value: String(value), 'data-param': key, 'data-kind': 'number', inputmode: 'decimal' });
    } else if (typeof value === 'string') {
      input = h('input', { type: 'text', value, 'data-param': key, 'data-kind': 'string' });
    } else {
      input = h('input', { type: 'text', value: JSON.stringify(value), 'data-param': key, 'data-kind': 'json' });
    }
    container.append(paramField({ id, label, help: help[key], input }));
  }
  if (container.children.length === 0) container.append(h('p', { class: 'hint' }, 'Keine weiteren Parameter.'));
}

function readParams() {
  const s = selectedStrategy();
  if (!s) return { values: {}, error: null };
  const values = {};
  for (const el of document.querySelectorAll('#sim-params [data-param]')) {
    const key = el.dataset.param;
    const kind = el.dataset.kind;
    if (kind === 'boolean') values[key] = el.checked;
    else if (kind === 'number') {
      const n = numberValue(el);
      if (n === null || Number.isNaN(n)) return { values, error: `Parameter ${key} muss eine Zahl sein.` };
      values[key] = n;
    } else if (kind === 'json') {
      try {
        values[key] = JSON.parse(el.value);
      } catch {
        return { values, error: `Parameter ${key} ist kein gültiges JSON.` };
      }
    } else values[key] = el.value;
  }
  return { values, error: null };
}

function storeParams() {
  const s = selectedStrategy();
  if (!s) return;
  const { values, error } = readParams();
  if (error) return;
  const overrides = {};
  for (const [key, value] of Object.entries(values)) {
    if (JSON.stringify(value) !== JSON.stringify(s.defaults?.[key])) overrides[key] = value;
  }
  store.setParams(s.id, overrides);
}

// ---------- configuration ----------

function readConfig() {
  const errors = [];
  const num = (id, label, { required = true } = {}) => {
    const v = numberValue($(`#${id}`));
    if (v === null && required) errors.push(`${label} fehlt.`);
    else if (Number.isNaN(v)) errors.push(`${label} ist keine Zahl.`);
    return v;
  };
  const variant = $('#sim-variant').value;
  const rule = $('#sim-rule').value;
  const end = {
    bust: $('#end-bust').checked,
    target: $('#end-target-on').checked ? num('end-target', 'Zielkapital') : null,
    spins: $('#end-spins-on').checked ? num('end-spins', 'Feste Spinzahl') : null,
    stopLoss: $('#end-stoploss-on').checked ? num('end-stoploss', 'Stop-Loss') : null,
    winGoal: $('#end-wingoal-on').checked ? num('end-wingoal', 'Gewinnziel') : null,
    safety: num('end-safety', 'Sicherheitsgrenze'),
  };

  let seed = parseSeed($('#sim-seed').value);
  if (seed === null) seed = randomSeed();
  $('#sim-seed').value = String(seed);

  const game = createRoulette({ variant, rule });
  // Ohne Debug-Schalter keine vorgegebenen Ergebnisse, auch wenn im ausgeblendeten Feld noch etwas steht.
  const forcedText = debugOn() ? $('#sim-forced').value : '';
  const { values: forcedValues, errors: forcedErrors } = parseForcedInput(forcedText, game.parseNumber);
  $('#sim-forced-error').textContent = forcedErrors.length
    ? `Ungültig bei ${VARIANT_LABELS[variant].toLowerCase()}em Roulette: ${forcedErrors.join(', ')}`
    : '';
  if (forcedErrors.length) errors.push('Vorgegebene Ergebnisse enthalten ungültige Werte.');

  const { values: params, error: paramError } = readParams();
  if (paramError) errors.push(paramError);

  // Tischlimits: Standard aus Minimum/Maximum, dazu Limits je Feldtyp und je Spin aus dem Editor.
  let limits = { min: num('sim-min', 'Tischminimum'), max: num('sim-max', 'Tischmaximum') };
  if (limitsEditor && limits.min !== null && limits.max !== null && !Number.isNaN(limits.min) && !Number.isNaN(limits.max)) {
    const read = limitsEditor.read();
    if (read.error) errors.push(read.error);
    else limits = read.limits;
  }

  const config = {
    game: 'roulette',
    variant,
    rule,
    startBankroll: num('sim-bankroll', 'Startkapital'),
    baseBet: num('sim-basebet', 'Basiseinsatz'),
    limits,
    end,
    runs: num('sim-runs', 'Anzahl Läufe'),
    seed,
    forced: { values: forcedValues, scope: $('#sim-forced-scope').value, includeInStats: $('#sim-forced-stats').checked },
    record: { runs: num('sim-record-runs', 'Läufe mit Verlauf') ?? 0, maxSpins: num('sim-record-max', 'Höchstens Spins') ?? 0 },
    params,
  };
  return { config, errors };
}

function endSummary(end) {
  const parts = [];
  if (end.bust) parts.push('Pleite');
  if (end.target !== null) parts.push(`Ziel ${money(end.target)}`);
  if (end.spins !== null) parts.push(`${int(end.spins)} Spins`);
  if (end.stopLoss !== null) parts.push(`Stop-Loss ${money(end.stopLoss)}`);
  if (end.winGoal !== null) parts.push(`Gewinnziel ${money(end.winGoal)}`);
  parts.push(`max. ${int(end.safety)} Spins`);
  return parts.join(' · ');
}

// ---------- worker ----------

function setRunning(running) {
  $('#sim-start').disabled = running;
  $('#sim-new-seed').disabled = running;
  $('#sim-abort').disabled = !running;
  $('#sim-progress').hidden = !running;
  for (const el of document.querySelectorAll('#sim-form input, #sim-form select')) {
    if (el.id !== 'sim-abort') el.disabled = running || el.dataset.alwaysDisabled === 'true';
  }
  if (!running) updateEndRows();
}

function stopWorker() {
  if (worker) worker.terminate();
  worker = null;
  clearInterval(stallTimer);
  stallTimer = null;
}

function showProgress(p) {
  const share = p.runs > 0 ? p.runsDone / p.runs : 0;
  $('#sim-progress-bar').style.width = `${(share * 100).toFixed(1)}%`;
  setNavProgress('simulation', share);
  let text = `Lauf ${int(Math.min(p.runsDone + 1, p.runs))} von ${int(p.runs)} · ${int(p.totalSpins)} Spins · ${duration(p.elapsedMs)}`;
  if (p.runsDone > 0 && p.runsDone < p.runs) {
    text += ` · noch ca. ${duration((p.elapsedMs / p.runsDone) * (p.runs - p.runsDone))}`;
  }
  $('#sim-progress-text').textContent = text;
}

/**
 * Runs a worker job with progress display: a new simulation, a loaded session that is simulated again,
 * or the continuation of runs. `onResult` receives the 'done' or 'continued' message.
 */
function startJob(message, { strategy, total, onResult, onError }) {
  stopWorker();
  setRunning(true);
  playEvent('start'); // im Klick: danach darf der Browser auch den Fertig-Sound spielen
  showProgress({ runsDone: 0, runs: total, totalSpins: 0, elapsedMs: 0 });
  let meta = null;
  lastMessageAt = Date.now();

  worker = new Worker(new URL('../simulation.worker.js', import.meta.url), { type: 'module' });
  stallTimer = setInterval(() => {
    const quiet = Date.now() - lastMessageAt;
    if (quiet > 5000) {
      $('#sim-progress-text').textContent = `Keine Rückmeldung seit ${Math.round(quiet / 1000)} s. Sehr lange Läufe oder eine Endlosschleife in der Strategie? Abbrechen ist jederzeit möglich.`;
    }
  }, 1000);
  const fail = (error) => {
    stopWorker();
    setRunning(false);
    finishNavProgress('simulation', { ok: false });
    playEvent('abort');
    if (onError) onError(error);
    else renderError(error, strategy);
  };
  worker.onmessage = (e) => {
    const msg = e.data;
    lastMessageAt = Date.now();
    if (msg.type === 'started') meta = msg.meta;
    else if (msg.type === 'progress') showProgress(msg);
    else if (msg.type === 'done' || msg.type === 'continued') {
      stopWorker();
      setRunning(false);
      finishNavProgress('simulation', { ok: true });
      playEvent('done');
      onResult(msg, meta);
    } else if (msg.type === 'error') fail(msg.error);
  };
  worker.onerror = (e) => {
    e.preventDefault();
    fail({ message: e.message || 'Der Worker konnte nicht gestartet werden.', phase: 'engine' });
  };
  worker.postMessage(message);
}

function showLoadedResult(result, text) {
  lastResult = result;
  renderResult(result);
  toast(text);
  if (window.innerWidth < 980) $('#sim-results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function start(event) {
  event.preventDefault();
  $('#sim-error').textContent = '';
  const strategy = selectedStrategy();
  if (!strategy) {
    $('#sim-error').textContent = 'Bitte eine Strategie wählen.';
    return;
  }
  const { config, errors } = readConfig();
  if (errors.length) {
    $('#sim-error').textContent = errors.join(' ');
    return;
  }
  saveSettings();
  storeParams();

  const id = sessionId('sim');
  const startedAt = new Date();
  const code = strategy.code;
  startJob({ type: 'start', code, config }, {
    strategy,
    total: config.runs,
    onResult: (msg, meta) => {
      const result = {
        ...msg.result, sessionId: id, startedAt, code, strategyId: strategy.id, strategyName: meta?.name ?? strategy.name, continuations: 0,
      };
      addComparison(result);
      persistSession(result);
      showLoadedResult(result, 'Simulation fertig');
    },
  });
}

// ---------- continue runs that are not bust ----------

/** Writes the continued runs into the session result and recomputes the statistics. */
function applyContinuation(result, results) {
  const { runs, config } = result;
  let truncated = false;
  for (const r of results) {
    const i = r.run - 1;
    runs.finals[i] = r.finalBankroll;
    runs.spins[i] = r.spinsPlayed;
    runs.drawdowns[i] = r.maxDrawdown;
    runs.drawdownRatios[i] = r.maxDrawdownRatio;
    runs.peaks[i] = r.peak;
    runs.reasons[i] = END_REASONS.indexOf(r.endReason);
    runs.forcedSpins[i] = r.forcedSpins;
    runs.segments[i] = r.segments;
    const k = result.logs.findIndex((l) => l.run === r.run);
    if (r.log) {
      const entry = { run: r.run, seed: r.seed, mode: r.forcedSpins > 0 ? 'debug' : 'simulation', spins: r.log };
      if (k >= 0) result.logs[k] = entry;
      else {
        result.logs.push(entry);
        result.logs.sort((a, b) => a.run - b.run);
      }
      if (r.logTruncated) truncated = true;
    } else if (k >= 0) {
      result.logs.splice(k, 1);
      truncated = true;
    }
  }
  if (truncated) result.logTruncated = true;
  result.totalSpins = runs.spins.reduce((a, b) => a + b, 0);
  result.continuations = (result.continuations ?? 0) + 1;
  result.stats = summarize(runs, { startBankroll: config.startBankroll, includeForced: config.forced.includeInStats });
}

/** Continues every run that is not bust by one more segment with the same settings and end conditions. */
function continueSession(result) {
  const { config, runs } = result;
  const list = liquidRuns(runs, minStakeOf(config));
  if (list.length === 0) return;
  if (!runs.segments) runs.segments = new Uint32Array(runs.finals.length).fill(1);
  const logLength = new Map(result.logs.map((l) => [l.run, l.spins.length]));
  const totalLog = [...logLength.values()].reduce((a, b) => a + b, 0);
  const items = list.map((i) => {
    const run = i + 1;
    const recorded = run <= config.record.runs;
    return {
      run,
      segments: runs.segments[i] + 1,
      logBudget: recorded ? Math.max(0, config.record.maxSpins - (totalLog - (logLength.get(run) ?? 0))) : 0,
    };
  });
  $('#sim-error').textContent = '';
  startJob({ type: 'continue', code: result.code, config, list: items }, {
    strategy: store.get(result.strategyId),
    total: items.length,
    onResult: (msg) => {
      applyContinuation(result, msg.results);
      updateComparison(result);
      persistSession(result);
      const left = liquidRuns(runs, minStakeOf(config)).length;
      showLoadedResult(result, left ? `Fortgesetzt · ${runsText(left)} noch nicht pleite` : 'Fortgesetzt · alle Läufe sind pleite');
    },
    onError: (error) => {
      $('#sim-error').textContent = `Fortsetzen fehlgeschlagen: ${error.message}`;
    },
  });
}

function abort() {
  stopWorker();
  setRunning(false);
  finishNavProgress('simulation', { ok: false });
  playEvent('abort');
  $('#sim-error').textContent = 'Abgebrochen. Ein angezeigtes Ergebnis bleibt unverändert.';
}

// ---------- results ----------

function renderError(error, strategy) {
  const box = $('#sim-results');
  box.textContent = '';
  const where = [];
  if (error.line) where.push(`Zeile ${error.line}`);
  if (error.run) where.push(`Lauf ${int(error.run)}`);
  if (error.spin) where.push(`Spin ${int(error.spin)}`);
  const title = error.phase === 'syntax' ? 'Syntaxfehler in der Strategie'
    : error.phase === 'engine' ? 'Fehler in der Simulation' : 'Fehler in der Strategie';
  box.append(
    h('h2', {}, 'Ergebnis'),
    h('div', { class: 'notice danger' },
      h('strong', {}, title), where.length ? ` (${where.join(', ')})` : '', h('br'), error.message),
    error.phase !== 'engine' && strategy
      ? h('button', { type: 'button', class: 'btn', onclick: () => onOpenEditor(strategy.id, error.line) }, 'Im Editor zeigen')
      : null,
  );
}

/** "Lauf 3" or "Lauf 3 · einer von 611" if several runs share the value. */
function tieText(entry) {
  return entry.ties > 1 ? `Lauf ${int(entry.run)} · einer von ${int(entry.ties)}` : `Lauf ${int(entry.run)}`;
}

function signedPct(share) {
  return `${share > 0 ? '+' : share < 0 ? '−' : '±'}${pct(Math.abs(share))}`;
}

function runsText(n) {
  return `${int(n)} ${n === 1 ? 'Lauf' : 'Läufe'}`;
}

function kpi(label, value, sub, tone) {
  return h('div', { class: `kpi${tone ? ` ${tone}` : ''}` }, h('small', {}, label), h('strong', {}, value), sub ? h('span', {}, sub) : null);
}

function renderResult(result) {
  const { stats, config } = result;
  const box = $('#sim-results');
  box.textContent = '';
  const params = result.strategy?.params ?? {};
  const paramText = Object.entries(params).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');

  const liquid = liquidRuns(result.runs, minStakeOf(config)).length;
  const continued = result.continuations ?? 0;
  box.append(...[
    h('div', { class: 'card-head' },
      h('h2', {}, `Ergebnis: ${result.strategyName}`),
      h('span', { class: 'badges' },
        config.forced.values.length ? h('span', { class: 'badge danger' }, 'Debug') : null,
        continued ? h('span', { class: 'badge', title: 'Nicht-pleite Läufe wurden weitergespielt' }, `${int(continued)}× fortgesetzt`) : null,
        result.loaded ? h('span', { class: 'badge', title: 'Aus dem Vergleich geladen' }, 'geladen') : null)),
    h('p', { class: 'meta-line' },
      `${VARIANT_LABELS[config.variant]}, ${RULE_LABELS[config.rule]} · ${int(config.runs)} Läufe · Seed ${config.seed} · `,
      `Start ${money(config.startBankroll)}, Basis ${money(config.baseBet)}, Tisch ${describeLimits(config.limits, { variant: config.variant })} · `,
      `${endSummary(config.end)} · ${int(result.totalSpins)} Spins${continued ? '' : ` in ${duration(result.durationMs)}`}`,
      result.startedAt ? ` · ${new Date(result.startedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : ''),
    paramText ? h('p', { class: 'meta-line' }, `Parameter: ${paramText}`) : null,
  ].filter(Boolean));

  if (liquid > 0) {
    box.append(h('div', { class: 'continue-bar' },
      h('div', {},
        h('strong', {}, `${runsText(liquid)} ${liquid === 1 ? 'ist' : 'sind'} nicht pleite.`),
        h('span', { class: 'hint' }, ' Weiter simulieren spielt jeden davon mit denselben Einstellungen weiter, bis wieder eine Ende-Bedingung greift. Spins, Ziel, Stop-Loss und Gewinnziel zählen ab dem aktuellen Kontostand.')),
      h('button', { type: 'button', class: 'btn primary small', id: 'sim-continue', onclick: () => continueSession(result) },
        `${runsText(liquid)} weiter simulieren`)));
  } else if (continued) {
    box.append(h('div', { class: 'notice info' }, 'Alle Läufe sind pleite. Es gibt nichts mehr fortzusetzen.'));
  }

  if (stats.forcedRuns > 0) {
    box.append(h('div', { class: 'notice danger' },
      stats.includeForced
        ? `Debug: ${runsText(stats.forcedRuns)} mit vorgegebenen Ergebnissen ${stats.forcedRuns === 1 ? 'ist' : 'sind'} in der Auswertung enthalten.`
        : `Debug: ${runsText(stats.forcedRuns)} mit vorgegebenen Ergebnissen ${stats.forcedRuns === 1 ? 'ist' : 'sind'} nicht in der Auswertung enthalten.`));
  }
  // Kontostand in keinem Lauf je verändert: Die Strategie hat nie gesetzt (meist Tischlimit oder Basiseinsatz).
  const untouched = (i) => result.runs.finals[i] === config.startBankroll && result.runs.drawdowns[i] === 0
    && (!result.runs.peaks || result.runs.peaks[i] === config.startBankroll);
  let idle = 0;
  for (let i = 0; i < result.runs.finals.length; i++) if (untouched(i)) idle += 1;
  if (idle > 0 && idle === result.runs.finals.length) {
    box.append(h('div', { class: 'notice warn' },
      `In keinem Lauf wurde gesetzt: Der Kontostand blieb überall bei ${money(config.startBankroll)}. `
      + 'Meist passt der Einsatz nicht ins Tischlimit (das Minimum gilt je Einzelwette, auch für aufgeteilte Einsätze) '
      + 'oder die Strategie wartet auf eine Bedingung, die nie eintritt.'));
  }
  if (stats.safetyRuns > 0) {
    box.append(h('div', { class: 'notice warn' },
      `${runsText(stats.safetyRuns)} ${stats.safetyRuns === 1 ? 'wurde' : 'wurden'} durch die Sicherheitsgrenze (${int(config.end.safety)} Spins) abgebrochen und ${stats.safetyRuns === 1 ? 'hat' : 'haben'} kein normales Ende.`));
  }
  if (result.logTruncated) {
    box.append(h('div', { class: 'notice info' },
      `Der Verlauf wurde nur teilweise aufgezeichnet (Grenze: ${int(config.record.runs)} Läufe, ${int(config.record.maxSpins)} Spins). Die Zusammenfassung enthält alle Läufe.`));
  }

  const overview = (panel) => {
    if (stats.count === 0) {
      panel.append(h('p', { class: 'empty' }, 'Keine Läufe in der Auswertung. Alle Läufe enthalten vorgegebene Ergebnisse.'));
      return;
    }
    const tone = (v) => (v > config.startBankroll ? 'good' : v < config.startBankroll ? 'bad' : '');
    // Reihenfolge: Ergebnis, Spitzen, Risiko, Dauer. Jede Kachel lässt sich ausblenden (gespeichert).
    const tiles = [
      ['mean', () => kpi('Ø Endkontostand', money(stats.mean), `${signedMoney(stats.meanProfit)} je Lauf`, tone(stats.mean))],
      ['median', () => kpi('Median', money(stats.median), 'Endkontostand', tone(stats.median))],
      ['profit', () => kpi('Im Plus', pct(stats.profitRate), 'Ende über Startkapital')],
      ['bust', () => kpi('Pleite-Quote', pct(stats.bustRate), runsText(stats.endReasons.bust.count), stats.bustRate > 0 ? 'bad' : '')],
      ['liquid', () => kpi('Nicht pleite', int(liquid), `${pct(config.runs ? liquid / config.runs : 0)} der Läufe · fortsetzbar`, liquid > 0 ? 'good' : '')],
      ['best', () => kpi('Bester Lauf', money(stats.best.value), tieText(stats.best))],
      ['worst', () => kpi('Schlechtester Lauf', money(stats.worst.value), tieText(stats.worst))],
      ['maxPeak', () => (stats.maxPeak ? kpi('Höchster Peak', money(stats.maxPeak.value), `Lauf ${int(stats.maxPeak.run)}`) : null)],
      ['meanPeak', () => (stats.meanPeak !== null && stats.meanPeak !== undefined ? kpi('Ø Höchststand', money(stats.meanPeak), 'je Lauf, zwischendurch oder am Ende') : null)],
      ['meanDrawdown', () => kpi('Ø max. Drawdown', money(stats.meanMaxDrawdown), 'Rückgang vom Höchststand')],
      ['maxDrawdown', () => kpi('Größter Drawdown', money(stats.maxDrawdown.value), `Lauf ${int(stats.maxDrawdown.run)}`)],
      ['spins', () => kpi('Ø Spins', int(stats.meanSpins), `max. ${int(stats.maxSpins)} (Lauf ${int(stats.maxSpinsRun)})`)],
      ['stdDev', () => kpi('Standardabw.', money(stats.stdDev), 'der Endkontostände')],
    ].map(([id, make]) => ({ id, el: make() })).filter((t) => t.el);
    const hidden = new Set(storage.load(KPI_HIDDEN_KEY, []) || []);
    const grid = h('div', { class: 'kpis' });
    const renderTiles = () => {
      const shown = tiles.filter((t) => !hidden.has(t.id));
      grid.replaceChildren(...(shown.length ? shown.map((t) => t.el)
        : [h('p', { class: 'empty' }, 'Alle Kacheln sind ausgeblendet. „Kacheln anpassen“ blendet sie wieder ein.')]));
    };
    const picker = h('div', { class: 'kpi-picker', hidden: true },
      tiles.map((t) => {
        const box = h('input', { type: 'checkbox' });
        box.checked = !hidden.has(t.id);
        box.addEventListener('change', () => {
          if (box.checked) hidden.delete(t.id);
          else hidden.add(t.id);
          storage.save(KPI_HIDDEN_KEY, [...hidden]);
          renderTiles();
        });
        return h('label', { class: 'check small' }, box, t.el.querySelector('small').textContent);
      }));
    const toggle = h('button', { type: 'button', class: 'btn-link', 'aria-expanded': 'false' }, 'Kacheln anpassen');
    toggle.addEventListener('click', () => {
      picker.hidden = !picker.hidden;
      toggle.setAttribute('aria-expanded', String(!picker.hidden));
    });
    renderTiles();
    panel.append(h('div', { class: 'kpi-tools' }, toggle), picker, grid);
    panel.append(h('h3', {}, 'Ende-Gründe'));
    const bars = h('div', { class: 'reason-bars' });
    for (const reason of END_REASONS) {
      const r = stats.endReasons[reason];
      if (r.count === 0) continue;
      bars.append(h('div', { class: 'reason' },
        h('span', {}, REASON_LABELS[reason]),
        h('div', { class: 'track' }, h('div', { class: `fill ${reason}`, style: `width:${(r.share * 100).toFixed(2)}%` })),
        h('span', { class: 'value' }, `${pct(r.share)} (${int(r.count)})`)));
    }
    panel.append(bars);
  };

  const exportPanel = (panel) => {
    panel.append(
      h('p', { class: 'hint' }, 'Standard-CSV (Komma, Punkt, UTF-8). Der Verlauf hat eine Zeile pro Wette, die Zusammenfassung eine Zeile pro Lauf.'),
      h('div', { class: 'actions compact' },
        h('button', { type: 'button', class: 'btn', onclick: exportHistory, disabled: result.logs.length === 0 }, `CSV Verlauf (${runsText(result.logs.length)})`),
        h('button', { type: 'button', class: 'btn', onclick: exportSummary }, `CSV Zusammenfassung (${runsText(config.runs)})`)),
      h('p', { class: 'hint' }, `Session ${result.sessionId} · CSV-Format ${CSV_VERSION}`));
  };

  const tabs = [
    { id: 'overview', label: 'Übersicht', render: overview },
    { id: 'run', label: 'Einzellauf', render: (panel) => renderRunSection(panel, result) },
    stats.count > 0 && result.runs.peaks && result.runs.drawdownRatios ? { id: 'peaks', label: 'Peaks & Drawdowns', render: (panel) => renderPeakSection(panel, result) } : null,
    stats.count > 0 ? {
      id: 'distribution',
      label: 'Verteilung',
      render: (panel) => {
        panel.append(h('h3', {}, `Verteilung der Endkontostände (${runsText(stats.count)})`));
        panel.append(renderDistribution(stats, { startBankroll: config.startBankroll, total: stats.count }));
      },
    } : null,
    { id: 'export', label: 'Export', render: exportPanel },
  ].filter(Boolean);
  box.append(createTabs(tabs, { storageKey: 'simResultTab' }).el);
}

const THRESHOLD_KEY = 'evalThresholds';

/** Thin bar with two parts: share of large (coloured) and flat (grey) runs. */
function splitBar(large, total, kind) {
  const share = total > 0 ? (large / total) * 100 : 0;
  return h('div', { class: 'split-bar', role: 'img', 'aria-label': `${pct(total ? large / total : 0)} groß` },
    h('span', { class: `part ${kind}`, style: `width:${share.toFixed(2)}%` }),
    h('span', { class: 'part flat', style: `width:${(100 - share).toFixed(2)}%` }));
}

/** Number input for a threshold; returns null for an invalid entry. */
function thresholdValue(input, { max = Infinity } = {}) {
  const v = numberValue(input);
  return v !== null && !Number.isNaN(v) && v >= 0 && v <= max ? v : null;
}

/**
 * Counts of runs above thresholds: peak (€), drawdown (% of the peak) and final bankroll (€).
 * The thresholds can be changed without a new simulation.
 */
function renderPeakSection(box, result) {
  const { config, runs } = result;
  const includeForced = config.forced.includeInStats;
  const saved = storage.load(THRESHOLD_KEY, {}) || {};
  const start = config.startBankroll;
  const field = (value, label, extra = {}) => h('input', {
    type: 'number', min: '0', step: 'any', value: String(value), inputmode: 'decimal', 'aria-label': label, ...extra,
  });
  const peakInput = field(saved.peakAmount ?? Math.round(start * 1.5), 'Großer Peak ab Betrag in Euro');
  const ddInput = field(saved.drawdown ?? 50, 'Großer Drawdown ab Prozent vom Höchststand', { max: '100' });
  const finalInput = field(saved.finalAmount ?? start, 'Endkontostand ab Betrag in Euro');
  const peakOut = h('div');
  const ddOut = h('div');
  const finalOut = h('div');
  const invalid = (text) => h('p', { class: 'field-error' }, text);

  const update = () => {
    const peak = thresholdValue(peakInput);
    const dd = thresholdValue(ddInput, { max: 100 });
    const fin = thresholdValue(finalInput);
    if (peak !== null) {
      const c = countPeaks(runs, { amount: peak, includeForced });
      peakOut.replaceChildren(
        h('p', { class: 'count-line' }, h('strong', {}, int(c.large)), ` große (${pct(c.total ? c.large / c.total : 0)}) · `, h('strong', {}, int(c.flat)), ' flache'),
        splitBar(c.large, c.total, 'profit'),
        h('p', { class: 'hint' }, `Groß = Höchststand von mindestens ${money(peak)}${start > 0 ? ` (${signedPct(peak / start - 1)} zum Startkapital)` : ''}.`));
    } else peakOut.replaceChildren(invalid('Bitte einen Betrag ab 0 eingeben.'));
    if (dd !== null) {
      const c = countDrawdowns(runs, { percent: dd, includeForced });
      ddOut.replaceChildren(
        h('p', { class: 'count-line' }, h('strong', {}, int(c.large)), ` große (${pct(c.total ? c.large / c.total : 0)}) · `, h('strong', {}, int(c.flat)), ' flache'),
        splitBar(c.large, c.total, 'loss'),
        h('p', { class: 'hint' }, `Groß = Kontostand fiel irgendwann um mindestens ${String(dd).replace('.', ',')} % unter einen vorherigen Höchststand. Pleite = 100 %.`));
    } else ddOut.replaceChildren(invalid('Bitte eine Zahl von 0 bis 100 eingeben.'));
    if (fin !== null) {
      const c = countFinals(runs, { amount: fin, includeForced });
      finalOut.replaceChildren(
        h('p', { class: 'count-line' }, h('strong', {}, int(c.above)), ` ab ${money(fin)} (${pct(c.total ? c.above / c.total : 0)}) · `, h('strong', {}, int(c.below)), ' darunter'),
        splitBar(c.above, c.total, 'profit'),
        h('p', { class: 'hint' }, `Gezählt wird der Kontostand am Ende des Laufs${start > 0 ? ` (${money(fin)} = ${signedPct(fin / start - 1)} zum Startkapital)` : ''}.`));
    } else finalOut.replaceChildren(invalid('Bitte einen Betrag ab 0 eingeben.'));
    storage.save(THRESHOLD_KEY, { peakAmount: numberValue(peakInput), drawdown: numberValue(ddInput), finalAmount: numberValue(finalInput) });
  };
  for (const input of [peakInput, ddInput, finalInput]) input.addEventListener('input', update);

  const card = (label, input, unit, out) => h('div', { class: 'threshold-card' },
    h('label', { class: 'threshold-label' }, label, input, unit), out);
  box.append(
    h('h3', {}, 'Peaks, Drawdowns und Endkontostand'),
    h('p', { class: 'hint' }, 'Peak = höchster Kontostand eines Laufs, zwischendurch oder am Ende. Drawdown = größter Rückgang von einem vorherigen Höchststand, hier in % dieses Höchststands. Gezählt wird je Lauf; die Schwellen lassen sich jederzeit ändern.'),
    h('div', { class: 'threshold-grid' },
      card('Großer Peak ab', peakInput, '€', peakOut),
      card('Großer Drawdown ab', ddInput, '% vom Höchststand', ddOut),
      card('Endkontostand ab', finalInput, '€', finalOut)),
  );
  update();
}

let replayWorker = null;
let replayToken = 0;

/** Plays one run of a session again in a worker. */
function replayRequest(result, run, options) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('../simulation.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      w.terminate();
      if (e.data.type === 'replayed') resolve(e.data.result);
      else reject(new Error(e.data.error?.message ?? 'Lauf konnte nicht nachgespielt werden.'));
    };
    w.onerror = (e) => {
      e.preventDefault();
      w.terminate();
      reject(new Error(e.message || 'Lauf konnte nicht nachgespielt werden.'));
    };
    w.postMessage({ type: 'replay', code: result.code, config: result.config, run, options });
  });
}

/** Text of a run's value in a ranking, e.g. "Peak 4.160". */
function rankValue(runs, order, i) {
  switch (order) {
    case 'peak': return `Peak ${money(runs.peaks[i])}`;
    case 'final':
    case 'finalLow': return `Ende ${money(runs.finals[i])}`;
    case 'drawdown': return `Drawdown ${money(runs.drawdowns[i])}`;
    case 'drawdownPct': return `Drawdown ${pct(runs.drawdownRatios[i])}`;
    case 'spins': return `${int(runs.spins[i])} Spins`;
    case 'liquid': return `Ende ${money(runs.finals[i])}`;
    default: return '';
  }
}

/**
 * Chart and spin table of one run. Runs can be browsed by run number or by a ranking
 * (highest peak, final bankroll, drawdown, spins). Runs without a stored log are played again in a worker.
 */
function renderRunSection(box, result) {
  const { config, runs } = result;
  const includeForced = config.forced.includeInStats;
  const game = createRoulette({ variant: config.variant, rule: config.rule });
  const orders = Object.entries(RANKINGS).filter(([, d]) => !d.key || runs[d.key]);
  const savedOrder = storage.load('runOrder', 'run');
  let order = orders.some(([k]) => k === savedOrder) ? savedOrder : 'run';
  let ranking = [];
  let position = 0;

  const orderSelect = h('select', { 'aria-label': 'Reihenfolge der Läufe' },
    orders.map(([k, d]) => h('option', { value: k, selected: k === order }, d.label)));
  const posInput = h('input', { type: 'number', min: '1', step: '1', value: '1', inputmode: 'numeric', 'aria-label': 'Laufnummer' });
  const posLabel = h('span', { class: 'pager-label' }, 'Lauf');
  const posTotal = h('span', {});
  const pageButton = (label, text, target) => h('button', {
    type: 'button', class: 'btn small pager-btn', 'aria-label': label, title: label, onclick: () => go(target()),
  }, text);
  const firstButton = pageButton('Erster', '«', () => 0);
  const prevButton = pageButton('Vorheriger', '‹', () => position - 1);
  const nextButton = pageButton('Nächster', '›', () => position + 1);
  const lastButton = pageButton('Letzter', '»', () => ranking.length - 1);
  const topCount = h('input', { type: 'number', min: '1', max: '100', step: '1', value: String(storage.load('runTopCount', 10) || 10), inputmode: 'numeric', 'aria-label': 'Anzahl in der Liste' });
  const topBox = h('div', { class: 'top-list' });
  const rankInfo = h('p', { class: 'meta-line rank-info' });
  const info = h('div');
  const chart = createBankrollChart({ startBankroll: config.startBankroll });
  const tableBox = h('div');

  /** Shows run `run` (1-based) in chart and spin pages. */
  const show = (run) => {
    const token = ++replayToken;
    const i = run - 1;
    const total = runs.spins[i];
    const segments = runs.segments ? runs.segments[i] : 1;
    const meta = [
      `Lauf ${int(run)}`, `Seed ${runs.seeds[i]}`, `Ende: ${REASON_LABELS[END_REASONS[runs.reasons[i]]]}`,
      `${int(total)} Spins`, `Endkontostand ${money(runs.finals[i])}`,
      runs.peaks ? `Peak ${money(runs.peaks[i])}` : null,
      `max. Drawdown ${money(runs.drawdowns[i])}${runs.drawdownRatios ? ` (${pct(runs.drawdownRatios[i])})` : ''}`,
      segments > 1 ? `${int(segments)} Abschnitte (${int(segments - 1)}× fortgesetzt)` : null,
    ].filter(Boolean).join(' · ');
    const forcedNote = runs.forcedSpins[i] > 0 ? h('span', { class: 'badge danger' }, 'Debug') : null;

    // Spins already known: the stored log or chunks played again in the worker.
    const chunks = [];
    const fetchSpins = async (from, count) => {
      const to = from + count - 1;
      const hit = chunks.find((c) => c.from <= from && c.from + c.spins.length - 1 >= Math.min(to, total));
      if (hit) return hit.spins.slice(from - hit.from, from - hit.from + count);
      const r = await replayRequest(result, run, {
        segments, logFrom: from, maxLogSpins: Math.max(count, 2000), stopWhenLogged: true, traceSpins: 0,
      });
      chunks.push({ from, spins: r.log });
      if (chunks.length > 6) chunks.splice(1, 1);
      return r.log.slice(0, count);
    };

    const draw = (bankroll, numbers, forced, note) => {
      if (token !== replayToken) return;
      info.replaceChildren(...[h('p', { class: 'meta-line' }, meta, ' ', forcedNote), note ? h('p', { class: 'hint' }, note) : null].filter(Boolean));
      chart.update(bankroll, { numbers, forced });
      const pager = createSpinPager(game, total, fetchSpins);
      tableBox.replaceChildren(pager.el);
      pager.load(0);
    };

    const log = result.logs.find((l) => l.run === run);
    if (log && log.spins.length === total) {
      chunks.push({ from: 1, spins: log.spins });
      const bankroll = Float64Array.from([config.startBankroll, ...log.spins.map((s) => s.bankroll)]);
      draw(bankroll, log.spins.map((s) => numberIndex(s.number)), log.spins.map((s) => (s.forced ? 1 : 0)), null);
      return;
    }

    if (replayWorker) replayWorker.terminate();
    info.replaceChildren(h('p', { class: 'hint' }, `Lauf ${int(run)} wird nachgespielt …`));
    replayWorker = new Worker(new URL('../simulation.worker.js', import.meta.url), { type: 'module' });
    replayWorker.onmessage = (e) => {
      const msg = e.data;
      replayWorker.terminate();
      replayWorker = null;
      if (token !== replayToken) return;
      if (msg.type === 'replayed') {
        const r = msg.result;
        chunks.push({ from: 1, spins: r.log });
        const note = r.trace.truncated ? `Der Chart zeigt die ersten ${int(r.trace.bankroll.length - 1)} Spins.` : null;
        draw(r.trace.bankroll, r.trace.numbers, r.trace.forced, note);
      } else if (msg.type === 'error') {
        info.replaceChildren(h('div', { class: 'notice danger' }, `Lauf konnte nicht nachgespielt werden: ${msg.error.message}`));
      }
    };
    replayWorker.onerror = (e) => {
      e.preventDefault();
      info.replaceChildren(h('div', { class: 'notice danger' }, 'Lauf konnte nicht nachgespielt werden.'));
    };
    replayWorker.postMessage({ type: 'replay', code: result.code, config, run, options: { segments } });
  };

  const renderTop = () => {
    if (order === 'run' || order === 'liquid') {
      topBox.replaceChildren();
      return;
    }
    const n = Math.max(1, Math.min(100, Math.floor(numberValue(topCount) || 10)));
    storage.save('runTopCount', n);
    topBox.replaceChildren(
      h('div', { class: 'top-head' }, h('span', {}, 'Top'), topCount, h('span', { class: 'hint' }, `nach ${RANKINGS[order].label}`)),
      h('ol', { class: 'top-items' }, ranking.slice(0, n).map((i, rank) => h('li', {},
        h('button', {
          type: 'button', class: 'top-item', 'aria-current': String(rank === position), onclick: () => go(rank),
        }, h('span', { class: 'top-rank' }, `${rank + 1}.`), h('span', {}, `Lauf ${int(i + 1)}`), h('span', { class: 'top-value' }, rankValue(runs, order, i)))))));
  };

  /** Moves to position `pos` (0-based) in the current order. */
  const go = (pos) => {
    if (ranking.length === 0) {
      rankInfo.textContent = order === 'liquid' ? 'Kein Lauf ist mehr liquide, alle sind pleite.' : 'Keine Läufe in der Auswertung (alle enthalten vorgegebene Ergebnisse).';
      info.replaceChildren();
      chart.update(null);
      tableBox.replaceChildren();
      return;
    }
    if (!Number.isInteger(pos) || pos < 0 || pos >= ranking.length) {
      rankInfo.textContent = `Bitte eine Zahl von 1 bis ${int(ranking.length)} eingeben.`;
      return;
    }
    position = pos;
    posInput.value = String(pos + 1);
    firstButton.disabled = pos === 0;
    prevButton.disabled = pos === 0;
    nextButton.disabled = pos === ranking.length - 1;
    lastButton.disabled = pos === ranking.length - 1;
    const i = ranking[pos];
    rankInfo.textContent = order === 'run' ? ''
      : order === 'liquid' ? `${int(pos + 1)}. von ${int(ranking.length)} Läufen, die nicht pleite sind: Lauf ${int(i + 1)}, ${rankValue(runs, order, i)}`
        : `Platz ${int(pos + 1)} von ${int(ranking.length)} nach ${RANKINGS[order].label}: Lauf ${int(i + 1)}, ${rankValue(runs, order, i)}`;
    for (const item of topBox.querySelectorAll('.top-item')) item.setAttribute('aria-current', 'false');
    const current = topBox.querySelectorAll('.top-item')[pos];
    if (current) current.setAttribute('aria-current', 'true');
    show(i + 1);
  };

  const setOrder = (next) => {
    order = next;
    storage.save('runOrder', order);
    ranking = rankRuns(runs, order, { includeForced, minBet: minStakeOf(config) });
    posLabel.textContent = order === 'run' ? 'Lauf' : order === 'liquid' ? 'Nr.' : 'Platz';
    posInput.setAttribute('aria-label', order === 'run' ? 'Laufnummer' : 'Platz in der Rangliste');
    posInput.max = String(Math.max(1, ranking.length));
    posTotal.textContent = `von ${int(ranking.length)}`;
    firstButton.title = order === 'run' ? 'Erster Lauf' : 'Platz 1';
    renderTop();
    go(0);
  };

  const pager = h('nav', { class: 'run-pager', 'aria-label': 'Läufe durchblättern' },
    firstButton, prevButton,
    h('label', { class: 'pager-input' }, posLabel, posInput, posTotal),
    nextButton, lastButton);
  box.append(
    h('h3', {}, 'Einzellauf'),
    h('p', { class: 'hint' }, 'Kontostand über die Spins eines Laufs. Die Reihenfolge bestimmt, wie ‹ und › blättern: nach Laufnummer, nur Läufe, die nicht pleite sind, oder als Rangliste (z. B. höchster Peak zuerst). Läufe ohne gespeicherten Verlauf werden mit ihrem Seed im Hintergrund exakt nachgespielt. Unter dem Chart lassen sich alle Spins seitenweise ansehen.'),
    h('div', { class: 'run-order' }, h('label', {}, 'Reihenfolge', orderSelect)),
    pager,
    rankInfo,
    topBox,
    info, chart.el, tableBox,
  );
  orderSelect.addEventListener('change', () => setOrder(orderSelect.value));
  topCount.addEventListener('change', () => {
    renderTop();
    go(position);
  });
  posInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go(Number(posInput.value) - 1);
    }
  });
  posInput.addEventListener('change', () => go(Number(posInput.value) - 1));
  // Arrow keys page while the pager has focus (not inside the number field).
  pager.addEventListener('keydown', (e) => {
    if (e.target === posInput) return;
    if (e.key === 'ArrowLeft' && position > 0) go(position - 1);
    if (e.key === 'ArrowRight' && position < ranking.length - 1) go(position + 1);
  });
  setOrder(order);
}

function exportHistory() {
  if (!lastResult) return;
  download(csvFileName('verlauf', lastResult.startedAt, lastResult.config.seed), historyCsv(lastResult.sessionId, lastResult.logs), 'text/csv');
}

function exportSummary() {
  if (!lastResult) return;
  download(csvFileName('zusammenfassung', lastResult.startedAt, lastResult.config.seed), summaryCsv(lastResult.sessionId, runSummaries(lastResult)), 'text/csv');
}

// ---------- comparison ----------

function comparisonStats(s) {
  return s.count > 0 ? {
    count: s.count, mean: s.mean, median: s.median, bustRate: s.bustRate, profitRate: s.profitRate,
    meanMaxDrawdown: s.meanMaxDrawdown, meanSpins: s.meanSpins,
  } : { count: 0 };
}

/** Stores the whole session (IndexedDB) so it can be loaded from the comparison list. */
function persistSession(result) {
  sessions.saveSession(result).catch((err) => {
    console.warn('Session nicht gespeichert', err);
    toast(`Session konnte nicht gespeichert werden: ${err.message}`, 'error');
  });
}

/** Updates the comparison entry of a session after it was continued. */
function updateComparison(result) {
  const list = storage.load(COMPARE_KEY, []) || [];
  const entry = list.find((e) => e.id === result.sessionId);
  if (!entry) return;
  entry.stats = comparisonStats(result.stats);
  entry.continuations = result.continuations ?? 0;
  entry.liquid = liquidRuns(result.runs, minStakeOf(result.config)).length;
  storage.save(COMPARE_KEY, list);
  renderComparisons();
}

async function loadComparison(entry) {
  let record;
  try {
    record = await sessions.loadSession(entry.id);
  } catch (err) {
    toast(`Laden nicht möglich: ${err.message}`, 'error');
    return;
  }
  if (!record) {
    toast('Für diesen Eintrag sind keine Daten gespeichert (Sessions werden ab Version 0.4 gespeichert, oder der Browser-Speicher wurde geleert).', 'error');
    return;
  }
  const base = {
    sessionId: record.id,
    startedAt: new Date(record.startedAt),
    code: record.code,
    strategyId: record.strategyId,
    strategyName: record.strategyName,
    strategy: record.strategy,
    continuations: record.continuations ?? 0,
    config: record.config,
    loaded: true,
  };
  if (record.result) {
    const result = { ...record.result, ...base };
    if (!result.runs.segments) result.runs.segments = new Uint32Array(result.runs.finals.length).fill(1);
    showLoadedResult(result, 'Session geladen');
    return;
  }
  // Very large sessions are not stored with results: simulate again (same seed and code, same result).
  $('#sim-error').textContent = '';
  startJob({ type: 'start', code: record.code, config: record.config, segments: record.segments }, {
    strategy: store.get(record.strategyId),
    total: record.config.runs,
    onResult: (msg) => showLoadedResult({ ...msg.result, ...base }, 'Session neu berechnet und geladen'),
  });
}

function addComparison(result) {
  const s = result.stats;
  const entry = {
    id: result.sessionId,
    date: result.startedAt.toISOString(),
    strategyId: result.strategyId,
    strategyName: result.strategyName,
    params: result.strategy?.params ?? {},
    config: result.config,
    stats: comparisonStats(s),
    continuations: result.continuations ?? 0,
    liquid: liquidRuns(result.runs, minStakeOf(result.config)).length,
  };
  const list = [entry, ...(storage.load(COMPARE_KEY, []) || [])].slice(0, MAX_COMPARISONS);
  storage.save(COMPARE_KEY, list);
  sessions.pruneSessions(list.map((e) => e.id)).catch(() => {});
  renderComparisons();
}

function applyConfig(entry) {
  const c = entry.config;
  const set = (id, v) => { $(`#${id}`).value = v === null || v === undefined ? '' : String(v); };
  set('sim-variant', c.variant);
  set('sim-rule', c.rule);
  if (store.get(entry.strategyId)) {
    renderStrategyOptions(entry.strategyId);
    const s = store.get(entry.strategyId);
    const overrides = {};
    for (const [k, v] of Object.entries(entry.params)) {
      if (k !== 'baseBet' && JSON.stringify(v) !== JSON.stringify(s.defaults?.[k])) overrides[k] = v;
    }
    store.setParams(s.id, overrides);
  } else {
    toast('Die Strategie dieses Eintrags gibt es nicht mehr.', 'error');
  }
  set('sim-bankroll', c.startBankroll);
  set('sim-basebet', c.baseBet);
  set('sim-min', c.limits.min);
  set('sim-max', c.limits.max);
  if (limitsEditor) limitsEditor.setExtras(c.limits);
  $('#end-bust').checked = c.end.bust;
  for (const [key, toggle, input] of [['target', 'end-target-on', 'end-target'], ['spins', 'end-spins-on', 'end-spins'], ['stopLoss', 'end-stoploss-on', 'end-stoploss'], ['winGoal', 'end-wingoal-on', 'end-wingoal']]) {
    $(`#${toggle}`).checked = c.end[key] !== null;
    if (c.end[key] !== null) set(input, c.end[key]);
  }
  set('end-safety', c.end.safety);
  set('sim-runs', c.runs);
  set('sim-seed', c.seed);
  set('sim-forced', c.forced.values.join(', '));
  set('sim-forced-scope', c.forced.scope);
  $('#sim-forced-stats').checked = c.forced.includeInStats;
  set('sim-record-runs', c.record.runs);
  set('sim-record-max', c.record.maxSpins);
  updateEndRows();
  updateDebugBadge();
  renderParams();
  saveSettings();
  $('#sim-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast('Einstellungen übernommen');
}

function renderComparisons() {
  const body = $('#sim-compare-body');
  body.textContent = '';
  const list = storage.load(COMPARE_KEY, []) || [];
  $('#sim-compare-clear').hidden = list.length === 0;
  $('#sim-compare-count').textContent = list.length ? `${int(list.length)} ${list.length === 1 ? 'Eintrag' : 'Einträge'}` : 'leer';
  if (list.length === 0) {
    body.append(h('p', { class: 'empty' }, 'Jede fertige Simulation erscheint hier. So lassen sich Strategien und Einstellungen nebeneinander vergleichen.'));
    return;
  }
  const remove = (id) => {
    storage.save(COMPARE_KEY, (storage.load(COMPARE_KEY, []) || []).filter((e) => e.id !== id));
    sessions.deleteSession(id).catch(() => {});
    renderComparisons();
  };
  const rows = list.map((e) => {
    const s = e.stats;
    const c = e.config;
    const params = Object.entries(e.params).filter(([k]) => k !== 'baseBet').map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');
    return h('tr', {},
      h('td', {}, h('strong', {}, e.strategyName), c.forced.values.length ? ' ' : null, c.forced.values.length ? h('span', { class: 'badge danger' }, 'Debug') : null,
        e.continuations ? ' ' : null, e.continuations ? h('span', { class: 'badge', title: 'Nicht-pleite Läufe wurden weitergespielt' }, `${int(e.continuations)}× fortgesetzt`) : null,
        h('br'), h('small', { class: 'hint' }, `${VARIANT_LABELS[c.variant]}, ${RULE_LABELS[c.rule]}${params ? ` · ${params}` : ''}`)),
      h('td', {}, h('small', {}, `Start ${money(c.startBankroll)} · Basis ${money(c.baseBet)}`, h('br'), endSummary(c.end))),
      h('td', { class: 'num' }, int(c.runs), h('br'), h('small', { class: 'hint' }, `Seed ${c.seed}`)),
      h('td', { class: 'num' }, s.count ? money(s.mean) : '–'),
      h('td', { class: 'num' }, s.count ? money(s.median) : '–'),
      h('td', { class: 'num' }, s.count ? pct(s.bustRate) : '–'),
      h('td', { class: 'num' }, s.count ? pct(s.profitRate) : '–'),
      h('td', { class: 'num' }, s.count ? money(s.meanMaxDrawdown) : '–'),
      h('td', { class: 'num' }, typeof e.liquid === 'number' ? int(e.liquid) : '–'),
      h('td', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn small', onclick: () => loadComparison(e), title: 'Ergebnis dieser Session wieder anzeigen (Charts, Auswertung, Fortsetzen)' }, 'Laden'),
        h('button', { type: 'button', class: 'btn small', onclick: () => applyConfig(e), title: 'Einstellungen in das Formular übernehmen' }, 'Übernehmen'),
        h('button', { type: 'button', class: 'btn small', onclick: () => remove(e.id), 'aria-label': 'Eintrag entfernen', title: 'Eintrag entfernen' }, '×')));
  });
  body.append(h('div', { class: 'table-scroll' }, h('table', { class: 'data' },
    h('thead', {}, h('tr', {},
      h('th', {}, 'Strategie'), h('th', {}, 'Einstellungen'), h('th', { class: 'num' }, 'Läufe'), h('th', { class: 'num' }, 'Ø Ende'),
      h('th', { class: 'num' }, 'Median'), h('th', { class: 'num' }, 'Pleite'), h('th', { class: 'num' }, 'Im Plus'),
      h('th', { class: 'num' }, 'Ø Drawdown'), h('th', { class: 'num', title: 'Läufe, die nicht pleite sind' }, 'Liquide'), h('th', {}, ''))),
    h('tbody', {}, rows))));
}

// ---------- init ----------

/**
 * Current settings of the simulation form, used as basis by the optimizer.
 * @returns {{config: object, errors: string[], strategyId: string|null}}
 */
export function getSimulationSetup() {
  const { config, errors } = readConfig();
  return { config, errors, strategyId: selectedStrategy()?.id ?? null };
}

const FORM_FIELDS = { baseBet: 'sim-basebet', 'limits.min': 'sim-min', 'limits.max': 'sim-max', startBankroll: 'sim-bankroll', variant: 'sim-variant', rule: 'sim-rule' };

/**
 * Writes the varied values of an optimizer candidate into the simulation form.
 * Keys "param.x" become parameter overrides of the strategy, the others form fields.
 */
export function applyVariedSettings(strategyId, candidate) {
  const s = store.get(strategyId);
  if (!s) throw new Error('Die Strategie gibt es nicht mehr.');
  renderStrategyOptions(strategyId);
  const overrides = { ...(s.params ?? {}) };
  for (const [key, value] of Object.entries(candidate)) {
    if (key.startsWith('param.')) {
      const name = key.slice(6);
      if (JSON.stringify(value) === JSON.stringify(s.defaults?.[name])) delete overrides[name];
      else overrides[name] = value;
    } else if (FORM_FIELDS[key]) {
      $(`#${FORM_FIELDS[key]}`).value = String(value);
    }
  }
  store.setParams(strategyId, overrides);
  renderParams();
  updateEndRows();
  saveSettings();
  updateSummaries();
}

/** Starts the simulation with the current form (like the start button). */
export function startSimulationFromForm() {
  $('#sim-form').requestSubmit();
}

export function selectStrategy(id) {
  if (!store.get(id)) return;
  renderStrategyOptions(id);
  saveSettings();
}

export function initSimulation({ openEditor }) {
  onOpenEditor = openEditor;
  restoreSettings(storage.load(SETTINGS_KEY, null));
  // Limits je Feldtyp und je Spin, unter Tischminimum/-maximum.
  limitsEditor = createLimitsEditor({
    idPrefix: 'sim', minInput: $('#sim-min'), maxInput: $('#sim-max'), variantSelect: $('#sim-variant'),
    onChange: () => {
      saveSettings();
      updateSummaries();
    },
  });
  limitsEditor.setExtras(storage.load(LIMITS_KEY, null) ?? {});
  $('#sim-limits').append(limitsEditor.el);
  if ($('#sim-seed').value.trim() === '') $('#sim-seed').value = String(randomSeed());
  updateEndRows();
  updateDebugBadge();
  renderStrategyOptions();
  renderComparisons();
  initSections();
  updateSummaries();
  store.subscribe(() => {
    renderStrategyOptions();
    updateSummaries();
  });

  // Presets für Spiel und Tisch
  $('#sim-presets').append(createPresetControl({
    idPrefix: 'sim',
    read: () => {
      const num = (id) => numberValue($(`#${id}`));
      const values = {
        variant: $('#sim-variant').value, rule: $('#sim-rule').value, startBankroll: num('sim-bankroll'),
        baseBet: num('sim-basebet'), min: num('sim-min'), max: num('sim-max'), ...limitsEditor.extras(),
      };
      const bad = ['startBankroll', 'baseBet', 'min', 'max'].some((k) => values[k] === null || Number.isNaN(values[k]));
      if (bad) return { values, error: 'Startkapital, Basiseinsatz und Tischlimit müssen Zahlen sein.' };
      const { error } = limitsEditor.read();
      if (error) return { values, error: `Tischlimit prüfen: ${error}` };
      return { values, error: null };
    },
    apply: (p) => {
      $('#sim-variant').value = p.variant;
      $('#sim-rule').value = p.rule;
      $('#sim-bankroll').value = String(p.startBankroll);
      if (p.baseBet !== undefined && p.baseBet !== null) $('#sim-basebet').value = String(p.baseBet);
      $('#sim-min').value = String(p.min);
      $('#sim-max').value = String(p.max);
      // Ältere Presets ohne Limits je Feldtyp lassen diese unverändert.
      if (p.types || p.total) limitsEditor.setExtras(p);
      else limitsEditor.refresh();
      updateEndRows();
      saveSettings();
      updateSummaries();
    },
  }));

  $('#sim-form').addEventListener('submit', start);
  $('#sim-abort').addEventListener('click', abort);
  $('#sim-form').addEventListener('change', (e) => {
    if (e.target.closest('#sim-params')) storeParams();
    if (e.target.id === 'sim-strategy') renderParams();
    updateEndRows();
    saveSettings();
    updateSummaries();
  });
  $('#sim-form').addEventListener('input', updateSummaries);
  $('#sim-forced').addEventListener('input', updateDebugBadge);
  appSettings.subscribe((_, patch) => {
    if ('debugEnabled' in patch) updateDebugBadge();
  });
  const newSeed = () => {
    $('#sim-seed').value = String(randomSeed());
    saveSettings();
    updateSummaries();
  };
  $('#sim-seed-random').addEventListener('click', newSeed);
  // Dice next to the start button: new seed without opening the section.
  $('#sim-new-seed').addEventListener('click', (e) => {
    newSeed();
    const button = e.currentTarget;
    button.classList.remove('rolled');
    void button.offsetWidth; // restart the animation
    button.classList.add('rolled');
    button.title = `Neuer Zufalls-Seed (aktuell ${$('#sim-seed').value})`;
  });
  $('#sim-edit-strategy').addEventListener('click', () => {
    const s = selectedStrategy();
    if (s) onOpenEditor(s.id);
  });
  $('#sim-reset-params').addEventListener('click', () => {
    const s = selectedStrategy();
    if (!s) return;
    store.setParams(s.id, {});
    renderParams();
    toast('Parameter zurückgesetzt');
  });
  $('#sim-compare-clear').addEventListener('click', () => {
    storage.save(COMPARE_KEY, []);
    sessions.clearSessions().catch(() => {});
    renderComparisons();
  });
}
