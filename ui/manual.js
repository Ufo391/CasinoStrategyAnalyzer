// Manual mode: place bets on the table, spin, debug queue, history and CSV export.
// The session is stored as a list of inputs (bets + forced value per spin) and rebuilt
// by replaying them with the same seed. So a reload restores the exact state.
import { $, h, money, signedMoney, int, download, numberValue, sessionId, toast, colorClass } from './dom.js';
import * as storage from './storage.js';
import { createTable, betKey } from './table.js';
import { createRoulette, numberIndex } from '../engine/games/roulette.js';
import { createRng, parseSeed, randomSeed } from '../engine/rng.js';
import { createForcedQueue, parseForcedInput } from '../engine/forced.js';
import { createTableSession, round2 } from '../engine/session.js';
import { historyCsv, summaryCsv, csvFileName } from '../export/csv.js';
import { VARIANT_LABELS, RULE_LABELS } from './simulation.js';
import { createBankrollChart } from './linechart.js';
import * as sound from './sound.js';
import * as appSettings from './settings-store.js';
import { createPresetControl } from './table-presets.js';
import { createSpinPager } from './spin-table.js';
import { createLimitsEditor } from './limits-editor.js';
import { describeLimits, hasExtraLimits } from '../engine/limits.js';
import { chipForAmount, isLightColor } from './chips.js';
import * as chipStore from './chip-store.js';
import { createChipPicker } from './chip-picker.js';

const STATE_KEY = 'manualSession';
const CHIP_KEY = 'manualChip';

let state = null; // persisted inputs
let game = null;
let session = null;
let records = [];
let table = null;
let undoStack = [];
let chip = 10;
let picker = null;
let removeMode = false;
let chart = null;
let spinPager = null;
let shownSpins = -1; // Anzahl Spins, die die Tabelle zuletzt gezeigt hat
let limitsEditor = null;

/** Tischlimits einer Session aus ihren Einstellungen (ältere Sessions haben nur min und max). */
function limitsOf(s) {
  return { min: s.min, max: s.max, types: s.types ?? {}, total: s.total ?? { min: null, max: null } };
}

function defaultSettings() {
  return { variant: 'european', rule: 'none', startBankroll: 1000, min: 1, max: 1000, seed: randomSeed() };
}

function newState(settings) {
  return {
    version: 1,
    settings,
    sessionId: sessionId('man'),
    startedAt: new Date().toISOString(),
    played: [],
    pending: [],
    lastBets: [],
    queue: [],
    ended: false,
    endReason: null,
  };
}

function persist() {
  storage.save(STATE_KEY, state);
}

/** Builds game and session from the stored inputs. */
function rebuild() {
  const s = state.settings;
  game = createRoulette({ variant: s.variant, rule: s.rule });
  session = createTableSession({
    game, rng: createRng(s.seed), startBankroll: s.startBankroll, limits: limitsOf(s), forced: createForcedQueue(),
  });
  records = [];
  shownSpins = -1;
  for (const entry of state.played) {
    if (entry.forcedValue !== null && entry.forcedValue !== undefined) session.forced.push(entry.forcedValue);
    records.push(session.play(entry.bets));
  }
  session.forced.push(...state.queue);
  undoStack = [];
  table = createTable(game, { onBet: tapBet, onHover: showHoverInfo, chipStyle });
  $('#m-table').textContent = '';
  $('#m-table').append(table.el);
  fillTypeSelect();
}

// ---------- bets ----------

function totalStake(bets) {
  return round2(bets.reduce((sum, b) => sum + b.amount, 0));
}

function showError(text) {
  $('#m-error').textContent = text || '';
  if (text) toast(text, 'error');
}

/**
 * Checks bets that are being placed. The minimum total of a spin is checked only when spinning:
 * while placing, the total may still be below it.
 */
function checkPending(bets) {
  const check = session.checkBets(bets);
  const waiting = check.rejected.filter((r) => r.code === 'total_min');
  return {
    kept: [...check.accepted.map((a) => a.bet), ...waiting.map((r) => r.bet)],
    rejected: check.rejected.filter((r) => r.code !== 'total_min'),
  };
}

/** Replaces the pending bets after checking them against the table. */
function setPending(next, { remember = true } = {}) {
  const check = checkPending(next);
  if (check.rejected.length > 0) {
    showError(check.rejected[0].reason);
    return false;
  }
  if (remember) undoStack.push(state.pending.map((b) => ({ ...b, fields: [...b.fields] })));
  if (undoStack.length > 100) undoStack.shift();
  state.pending = check.kept;
  showError('');
  persist();
  render();
  return true;
}

function addBet(bet, amount) {
  if (state.ended) return;
  const checked = game.validateBet({ ...bet, amount });
  if (!checked.ok) {
    showError(checked.error);
    return;
  }
  const key = betKey(checked.bet);
  const next = state.pending.map((b) => ({ ...b }));
  const existing = next.find((b) => betKey(b) === key);
  if (existing) existing.amount = round2(existing.amount + amount);
  else next.push(checked.bet);
  if (setPending(next)) {
    sound.playChip('place');
    toast(`${game.describeBet(checked.bet)}: ${money(existing ? existing.amount : amount)}`);
  }
}

function reduceBet(bet, amount) {
  const key = betKey(bet);
  if (!state.pending.some((b) => betKey(b) === key)) return;
  const next = [];
  for (const b of state.pending) {
    if (betKey(b) !== key) next.push({ ...b });
    else if (b.amount - amount > 0) next.push({ ...b, amount: round2(b.amount - amount) });
  }
  if (setPending(next)) sound.playChip('remove');
}

/** Takes all bets off the table. */
function clearBets() {
  if (state.ended || state.pending.length === 0) return;
  if (setPending([])) {
    sound.playChip('remove');
    toast('Alle Einsätze vom Tisch genommen');
  }
}

function removeBet(bet) {
  if (setPending(state.pending.filter((b) => betKey(b) !== betKey(bet)))) sound.playChip('remove');
}

function tapBet(bet) {
  if (state.ended) return;
  if (removeMode) reduceBet(bet, chip);
  else addBet(bet, chip);
}

function showHoverInfo(text) {
  const prefix = removeMode ? 'Entfernen: ' : '';
  $('#m-hover-info').textContent = text ? `${prefix}${text}` : (removeMode ? 'Entfernen aktiv: Antippen nimmt einen Jeton weg.' : '');
}

/** Colour of a bet on the table: the matching chip, or the largest chip below the amount. */
function chipStyle(amount) {
  const c = chipForAmount(chipStore.all(), amount);
  return { fill: c.color, text: isLightColor(c.color) ? '#1b1f1c' : '#ffffff', light: isLightColor(c.color) };
}

function setRemoveMode(on) {
  removeMode = on;
  const button = $('#m-remove-mode');
  button.setAttribute('aria-pressed', String(on));
  $('#m-table').classList.toggle('removing', on);
  showHoverInfo('');
  if (on) toast('Entfernen aktiv: Antippen nimmt Jetons weg');
}

// ---------- spin ----------

let rolling = false;

function spin() {
  if (state.ended || rolling) return;
  sound.unlock(); // inside the click, so the sound may play after the animation
  const bets = state.pending.map((b) => ({ ...b, fields: [...b.fields] }));
  const check = session.checkBets(bets);
  if (check.rejected.length > 0) {
    showError(check.rejected[0].reason);
    return;
  }
  const rec = session.play(bets);
  records.push(rec);
  state.played.push({ bets, forcedValue: rec.forced ? rec.number : null });
  state.queue = session.forced.list();
  if (bets.length > 0) state.lastBets = bets;
  if (!$('#m-keep').checked) state.pending = [];
  else {
    // Keep what still fits: drop bets that exceed the new available amount.
    state.pending = checkPending(state.pending).kept;
  }
  undoStack = [];
  const locked = session.available() < session.bankroll;
  // Pleite: nicht einmal der kleinste Einsatz des Tisches (Limits je Feldtyp, Mindest-Gesamteinsatz) geht noch.
  if (session.available() < session.minStake && !locked) {
    state.ended = true;
    state.endReason = 'bust';
  }
  persist();
  animateResult(rec);
}

function animateResult(rec) {
  const box = $('#m-result');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) {
    render();
    sound.playForPayout(rec.payout);
    return;
  }
  rolling = true;
  $('#m-spin').disabled = true;
  $('#m-spin-mobile').disabled = true;
  box.classList.add('rolling');
  const numbers = game.numbers;
  let i = 0;
  const timer = setInterval(() => {
    const n = numbers[(i * 7 + 3) % numbers.length];
    box.textContent = String(n);
    box.className = `result-number rolling ${colorClass(game.colorOf(n))}`;
    i += 1;
  }, 45);
  setTimeout(() => {
    clearInterval(timer);
    rolling = false;
    render();
    sound.playForPayout(rec.payout);
    if (state.ended && state.endReason === 'bust') toast('Pleite – Session beendet', 'error');
  }, 420);
}

// ---------- rendering ----------

function fillTypeSelect() {
  const select = $('#m-form-type');
  const current = select.value;
  select.textContent = '';
  for (const t of game.bets) select.append(h('option', { value: t.type }, `${t.label} (${t.payout}:1)`));
  if ([...select.options].some((o) => o.value === current)) select.value = current;
  updateFormHint();
}

function updateFormHint() {
  const type = game.bets.find((t) => t.type === $('#m-form-type').value);
  if (!type) return;
  const fieldsInput = $('#m-form-fields');
  fieldsInput.disabled = type.fields === 'none';
  const hints = {
    plein: 'Eine Zahl, z. B. 17',
    split: 'Zwei benachbarte Zahlen, z. B. 17, 18',
    street: 'Eine Reihe, z. B. 13, 14, 15',
    corner: 'Vier Zahlen im Quadrat, z. B. 17, 18, 20, 21',
    sixline: 'Zwei Reihen, z. B. 31, 32, 33, 34, 35, 36',
    trio: game.variant === 'american' ? '0, 1, 2 oder 0, 00, 2 oder 00, 2, 3' : '0, 1, 2 oder 0, 2, 3',
    first_four: '0, 1, 2, 3',
    basket: '0, 00, 1, 2, 3',
    dutzend: '1, 2 oder 3',
    kolonne: '1, 2 oder 3',
  };
  fieldsInput.placeholder = type.fields === 'none' ? 'keine Felder nötig' : hints[type.type] ?? '';
  $('#m-form-hint').textContent = type.fields === 'none' ? `${type.label}: keine Felder nötig.` : `Felder: ${hints[type.type] ?? ''}`;
}

function describeResult(number, color) {
  if (color === 'grün') return 'Null';
  const parts = [color === 'rot' ? 'Rot' : 'Schwarz', number % 2 === 0 ? 'Gerade' : 'Ungerade', number <= 18 ? 'Manque' : 'Passe'];
  parts.push(`${Math.ceil(number / 12)}. Dutzend`, `Kolonne ${((number - 1) % 3) + 1}`);
  return parts.join(' · ');
}

function statusText(status) {
  return { won: 'gewonnen', lost: 'verloren', half: 'La Partage', imprisoned: 'gefangen (En Prison)', released: 'befreit' }[status] ?? status;
}

function render() {
  const s = state.settings;
  const last = records[records.length - 1];
  const bankroll = session.bankroll;
  const stake = totalStake(state.pending);

  const badge = $('#m-variant-badge');
  badge.textContent = `${VARIANT_LABELS[s.variant]} · ${RULE_LABELS[s.rule]} · Tisch ${money(s.min)}–${money(s.max)}${hasExtraLimits(limitsOf(s)) ? ' · Limits je Feldtyp' : ''}`;
  badge.title = `Tischlimits: ${describeLimits(limitsOf(s), { variant: s.variant })}`;
  $('#m-bankroll').textContent = money(bankroll);
  $('#m-stake').textContent = money(stake);
  $('#m-spins').textContent = int(session.spin);
  const profit = round2(bankroll - s.startBankroll);
  $('#m-profit').textContent = signedMoney(profit);
  $('#m-profit').className = profit > 0 ? 'pos' : profit < 0 ? 'neg' : '';

  // Result
  const box = $('#m-result');
  box.classList.remove('rolling');
  if (last) {
    box.textContent = String(last.number);
    box.className = `result-number ${colorClass(last.color)}${last.forced ? ' forced' : ''}`;
    $('#m-result-text').textContent = `${describeResult(last.number, last.color)}${last.forced ? ' · vorgegeben (Debug)' : ''} · ${last.bets.length ? signedMoney(last.payout) : 'ausgesetzt'}`;
    const list = $('#m-result-bets');
    list.textContent = '';
    for (const o of last.bets) {
      list.append(h('li', {}, h('span', {}, `${game.describeBet(o.bet)} (${money(o.bet.amount)}) – ${statusText(o.status)}`),
        h('strong', { class: o.payout > 0 ? 'pos' : o.payout < 0 ? 'neg' : '' }, signedMoney(o.payout))));
    }
    table.markWinner(last.number);
  } else {
    box.textContent = '–';
    box.className = 'result-number green';
    $('#m-result-text').textContent = 'Jetonwert wählen, auf den Tisch tippen und drehen.';
    $('#m-result-bets').textContent = '';
    table.markWinner(null);
  }

  // Debug
  const queue = session.forced.list();
  const debugActive = queue.length > 0;
  $('#m-debug-badge').hidden = !debugActive;
  $('#m-debug-banner').hidden = !debugActive;
  $('#m-debug-banner').textContent = debugActive
    ? `DEBUG: Das nächste Ergebnis ist vorgegeben (${queue[0]})${queue.length > 1 ? `, danach ${queue.slice(1).join(', ')}` : ''}.`
    : '';
  const spinButton = $('#m-spin');
  spinButton.classList.toggle('debug', debugActive);
  spinButton.classList.toggle('primary', !debugActive);
  spinButton.textContent = debugActive ? `Drehen (Debug: ${queue[0]})` : 'Drehen';
  spinButton.disabled = state.ended || rolling;
  const mobileSpin = $('#m-spin-mobile');
  mobileSpin.classList.toggle('debug', debugActive);
  const spinLabel = debugActive ? `Drehen (Debug: nächstes Ergebnis ${queue[0]})` : 'Drehen';
  mobileSpin.setAttribute('aria-label', spinLabel);
  mobileSpin.title = spinLabel;
  mobileSpin.disabled = state.ended || rolling;
  $('#m-bar-bankroll').textContent = money(bankroll);
  $('#m-bar-stake').textContent = money(stake);
  const barResult = $('#m-bar-result');
  barResult.textContent = last ? String(last.number) : '–';
  barResult.className = `num-chip mobile-only ${last ? colorClass(last.color) : 'green'}${last && last.forced ? ' forced' : ''}`;
  const queueEl = $('#m-queue');
  queueEl.textContent = '';
  queue.forEach((v, i) => {
    queueEl.append(h('span', { class: `num-chip ${colorClass(game.colorOf(v))}` }, String(v)),
      h('button', { type: 'button', 'aria-label': `${v} entfernen`, onclick: () => removeQueued(i) }, '×'));
  });
  if (queue.length > 0) queueEl.append(h('button', { type: 'button', class: 'btn small', onclick: clearQueue }, 'Alle entfernen'));

  // Bets
  const imprisoned = session.imprisoned();
  table.setChips(state.pending, imprisoned);
  const betList = $('#m-bets');
  betList.textContent = '';
  for (const bet of state.pending) {
    betList.append(h('li', {}, h('span', {}, game.describeBet(bet)),
      h('span', {}, h('strong', {}, money(bet.amount)),
        h('button', { type: 'button', class: 'remove', 'aria-label': `${game.describeBet(bet)} entfernen`, onclick: () => removeBet(bet) }, '×'))));
  }
  for (const bet of imprisoned) {
    betList.append(h('li', { class: 'prison' }, h('span', {}, `${game.describeBet(bet)} – gefangen (En Prison)`), h('strong', {}, money(bet.amount))));
  }
  if (state.pending.length === 0 && imprisoned.length === 0) betList.append(h('li', { class: 'empty-item' }, 'Keine Wetten – Drehen heißt aussetzen.'));
  $('#m-undo').disabled = undoStack.length === 0 || state.ended;
  $('#m-clear').disabled = state.pending.length === 0 || state.ended;
  $('#m-bar-clear').disabled = state.pending.length === 0 || state.ended;
  $('#m-repeat').disabled = state.lastBets.length === 0 || state.ended;

  // History strip and log
  const strip = $('#m-history');
  strip.textContent = '';
  for (const r of records.slice(-30).reverse()) {
    strip.append(h('span', { class: `num-chip ${colorClass(r.color)}${r.forced ? ' forced' : ''}`, title: `Spin ${r.spin}` }, String(r.number)));
  }
  const trace = new Float64Array(records.length + 1);
  trace[0] = s.startBankroll;
  records.forEach((r, i) => { trace[i + 1] = r.bankroll; });
  chart.update(trace, {
    startBankroll: s.startBankroll,
    numbers: records.map((r) => numberIndex(r.number)),
    forced: records.map((r) => (r.forced ? 1 : 0)),
  });

  // Spin-Tabelle (gemeinsam mit dem Simulator): nur nach einem neuen Spin bzw. neuer Session neu laden.
  if (spinPager && shownSpins !== records.length) {
    shownSpins = records.length;
    spinPager.setTotal(records.length, { toLast: true });
  }
  $('#m-export-history').disabled = records.length === 0;
  $('#m-export-summary').disabled = records.length === 0;

  // End of session
  $('#m-end').hidden = state.ended;
  for (const el of document.querySelectorAll('#m-table .rt-zone')) el.classList.toggle('disabled', state.ended);
  renderSummary();
}

function renderSummary() {
  const box = $('#m-summary');
  box.textContent = '';
  if (!state.ended) return;
  const staked = records.reduce((sum, r) => sum + r.stake, 0);
  const forced = records.filter((r) => r.forced).length;
  box.append(
    h('div', { class: `notice ${state.endReason === 'bust' ? 'danger' : 'info'}` },
      state.endReason === 'bust' ? 'Pleite: Der Kontostand liegt unter dem Tischminimum. Die Session ist beendet.' : 'Session beendet.'),
    h('div', { class: 'kpis' },
      h('div', { class: 'kpi' }, h('small', {}, 'Endkontostand'), h('strong', {}, money(session.bankroll)), h('span', {}, signedMoney(round2(session.bankroll - state.settings.startBankroll)))),
      h('div', { class: 'kpi' }, h('small', {}, 'Spins'), h('strong', {}, int(session.spin)), h('span', {}, forced ? `${int(forced)} vorgegeben` : 'ohne Debug')),
      h('div', { class: 'kpi' }, h('small', {}, 'Höchststand'), h('strong', {}, money(session.peak))),
      h('div', { class: 'kpi' }, h('small', {}, 'Max. Drawdown'), h('strong', {}, money(session.maxDrawdown))),
      h('div', { class: 'kpi' }, h('small', {}, 'Gesamteinsatz'), h('strong', {}, money(round2(staked))))),
    h('p', { class: 'hint' }, `Session ${state.sessionId} · Seed ${state.settings.seed}`),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', onclick: () => startNew(state.settings, { askFirst: false, newSeed: true }) }, 'Neue Session mit gleichen Einstellungen')),
  );
}

// ---------- export ----------

function sessionLogs() {
  const forced = records.some((r) => r.forced);
  return [{
    run: 1,
    seed: state.settings.seed,
    mode: forced ? 'debug' : 'manual',
    spins: records.map((r) => ({
      spin: r.spin, number: r.number, color: r.color, forced: r.forced, bankroll: r.bankroll,
      bets: r.bets.map((o) => ({ type: o.bet.type, fields: o.bet.fields, amount: o.bet.amount, payout: o.payout })),
    })),
  }];
}

function exportHistory() {
  download(csvFileName('verlauf', new Date(state.startedAt), state.settings.seed), historyCsv(state.sessionId, sessionLogs()), 'text/csv');
}

function exportSummary() {
  const row = {
    run: 1,
    seed: state.settings.seed,
    spinsPlayed: session.spin,
    finalBankroll: session.bankroll,
    maxDrawdown: session.maxDrawdown,
    endReason: state.endReason ?? 'manual',
    forcedSpins: session.forcedSpins,
  };
  download(csvFileName('zusammenfassung', new Date(state.startedAt), state.settings.seed), summaryCsv(state.sessionId, [row]), 'text/csv');
}

// ---------- debug queue ----------

function addForced() {
  const { values, errors } = parseForcedInput($('#m-forced').value, game.parseNumber);
  $('#m-forced-error').textContent = errors.length
    ? `Ungültig an diesem Tisch: ${errors.join(', ')}${game.variant === 'european' ? ' (00 gibt es nur amerikanisch)' : ''}`
    : '';
  if (values.length === 0) return;
  session.forced.push(...values);
  state.queue = session.forced.list();
  $('#m-forced').value = '';
  persist();
  render();
}

function removeQueued(index) {
  const list = session.forced.list();
  list.splice(index, 1);
  session.forced.clear();
  session.forced.push(...list);
  state.queue = list;
  persist();
  render();
}

function clearQueue() {
  session.forced.clear();
  state.queue = [];
  persist();
  render();
}

// ---------- settings ----------

function readSettings() {
  const errors = [];
  const n = (id, label) => {
    const v = numberValue($(`#${id}`));
    if (v === null || Number.isNaN(v)) errors.push(`${label} fehlt oder ist keine Zahl.`);
    return v;
  };
  const settings = {
    variant: $('#m-variant').value,
    rule: $('#m-rule').value,
    startBankroll: n('m-start', 'Startkapital'),
    min: n('m-min', 'Tischminimum'),
    max: n('m-max', 'Tischmaximum'),
    seed: parseSeed($('#m-seed').value) ?? randomSeed(),
  };
  if (!errors.length) {
    if (settings.startBankroll < 0) errors.push('Startkapital muss 0 oder größer sein.');
    if (!(settings.min > 0)) errors.push('Tischminimum muss größer 0 sein.');
    if (!(settings.max >= settings.min)) errors.push('Tischmaximum muss mindestens so groß wie das Minimum sein.');
  }
  if (!errors.length && limitsEditor) {
    // Limits je Feldtyp und je Spin
    const { limits, error } = limitsEditor.read();
    if (error) errors.push(error);
    else {
      settings.types = limits.types;
      settings.total = limits.total;
    }
  }
  return { settings, errors };
}

function writeSettings(s) {
  $('#m-variant').value = s.variant;
  $('#m-rule').value = s.rule;
  $('#m-start').value = String(s.startBankroll);
  $('#m-min').value = String(s.min);
  $('#m-max').value = String(s.max);
  $('#m-seed').value = String(s.seed);
  if (limitsEditor) limitsEditor.setExtras(limitsOf(s));
}

function startNew(settings, { askFirst = true, newSeed = false } = {}) {
  if (askFirst && state && state.played.length > 0 && !state.ended) {
    if (!window.confirm('Die laufende Session wird verworfen. Vorher exportieren? Abbrechen = zurück zur Session.')) return;
  }
  const s = { ...settings, seed: newSeed ? randomSeed() : settings.seed };
  state = newState(s);
  writeSettings(s);
  rebuild();
  persist();
  render();
  toast('Neue Session gestartet');
}

// ---------- chips ----------

function setChip(value) {
  chip = value;
  storage.save(CHIP_KEY, chip);
  $('#m-form-amount').value = String(chip);
  if (picker) picker.render();
}

/** Keeps the selected chip valid when chips are switched off or deleted in the settings. */
function ensureActiveChip() {
  const active = chipStore.active();
  if (active.some((c) => c.value === chip)) return;
  setChip((active.find((c) => c.value === 10) ?? active[0]).value);
}

function initChips() {
  chip = Number(storage.load(CHIP_KEY, 10));
  picker = createChipPicker({
    container: $('#m-chip-picker'),
    getChips: () => chipStore.active(),
    getSelected: () => chip,
    onSelect: setChip,
  });
  ensureActiveChip();
  chipStore.subscribe(() => {
    ensureActiveChip();
    picker.render();
    if (table) render(); // chip colours on the table
  });
}

// ---------- init ----------

/** Spins der Session im Format der Spin-Tabelle. */
function spinsFor(from, count) {
  return records.slice(from - 1, from - 1 + count).map((r) => ({
    spin: r.spin, number: r.number, color: r.color, forced: r.forced, bankroll: r.bankroll,
    bets: r.bets.map((o) => ({ type: o.bet.type, fields: o.bet.fields, amount: o.bet.amount, payout: o.payout })),
  }));
}

export function initManual() {
  chart = createBankrollChart({ startBankroll: 0 });
  $('#m-chart').append(chart.el);
  // Das Spiel wechselt mit der Variante der Session: Beschreibung immer über das aktuelle Spiel.
  spinPager = createSpinPager({ describeBet: (b) => game.describeBet(b) }, 0, spinsFor, { title: 'Spins' });
  $('#m-spins-table').append(spinPager.el);
  initChips();
  limitsEditor = createLimitsEditor({ idPrefix: 'm', minInput: $('#m-min'), maxInput: $('#m-max'), variantSelect: $('#m-variant') });
  $('#m-limits').append(limitsEditor.el);
  const saved = storage.load(STATE_KEY, null);
  try {
    if (!saved || saved.version !== 1) throw new Error('no state');
    state = saved;
    rebuild();
  } catch {
    state = newState(defaultSettings());
    rebuild();
  }
  writeSettings(state.settings);
  $('#m-form-amount').value = String(chip);
  render();

  $('#m-spin').addEventListener('click', spin);
  $('#m-spin-mobile').addEventListener('click', spin);
  $('#m-remove-mode').addEventListener('click', () => setRemoveMode(!removeMode));
  $('#m-undo').addEventListener('click', () => {
    const prev = undoStack.pop();
    if (prev && setPending(prev, { remember: false })) sound.playChip('remove');
  });
  $('#m-clear').addEventListener('click', clearBets);
  $('#m-bar-clear').addEventListener('click', clearBets);
  $('#m-repeat').addEventListener('click', () => {
    if (setPending(state.lastBets.map((b) => ({ ...b, fields: [...b.fields] })))) sound.playChip('place');
  });
  $('#m-end').addEventListener('click', () => {
    state.ended = true;
    state.endReason = 'manual';
    persist();
    render();
  });
  // Presets für Spiel und Tisch (gemeinsam mit dem Simulator; Play nutzt keinen Basiseinsatz)
  $('#m-presets').append(createPresetControl({
    idPrefix: 'm',
    read: () => {
      const { settings, errors } = readSettings();
      const { seed, ...values } = settings;
      return { values, error: errors.length ? errors.join(' ') : null };
    },
    apply: (p) => {
      $('#m-variant').value = p.variant;
      $('#m-rule').value = p.rule;
      $('#m-start').value = String(p.startBankroll);
      $('#m-min').value = String(p.min);
      $('#m-max').value = String(p.max);
      // Ältere Presets ohne Limits je Feldtyp lassen diese unverändert.
      if (p.types || p.total) limitsEditor.setExtras(p);
      else limitsEditor.refresh();
      $('#m-settings-error').textContent = '';
    },
  }));
  $('#m-new').addEventListener('click', () => {
    const { settings, errors } = readSettings();
    $('#m-settings-error').textContent = errors.join(' ');
    if (errors.length) return;
    startNew(settings);
  });
  // Debug nur mit eingeschaltetem Debug-Schalter (Einstellungen); ausgeschaltet verfallen vorgemerkte Ergebnisse.
  const applyDebugSwitch = () => {
    const on = appSettings.get().debugEnabled;
    $('#m-debug').hidden = !on;
    if (!on && session.forced.list().length > 0) clearQueue();
  };
  applyDebugSwitch();
  appSettings.subscribe((_, patch) => {
    if ('debugEnabled' in patch) applyDebugSwitch();
  });
  $('#m-forced-add').addEventListener('click', addForced);
  $('#m-forced').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addForced();
    }
  });
  $('#m-form-type').addEventListener('change', updateFormHint);
  $('#m-form-add').addEventListener('click', () => {
    const type = $('#m-form-type').value;
    const fields = $('#m-form-fields').value.split(/[\s,;/]+/).filter(Boolean);
    const amount = numberValue($('#m-form-amount'));
    if (!amount || amount <= 0) {
      showError('Einsatz muss größer 0 sein.');
      return;
    }
    addBet({ type, fields }, amount);
  });
  $('#m-export-history').addEventListener('click', exportHistory);
  $('#m-export-summary').addEventListener('click', exportSummary);
  document.addEventListener('keydown', (e) => {
    if (document.getElementById('tab-manuell').hidden) return;
    if (e.key === ' ' && e.target === document.body) {
      e.preventDefault();
      spin();
    }
  });
}
