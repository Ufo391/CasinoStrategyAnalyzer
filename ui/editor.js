// Strategy editor: list, code editor, check, save, upload, download.
// The code editor is CodeMirror (ui/code-editor.js), loaded when the tab is opened for the first time.
// Until then, or if it cannot be loaded, a textarea with line numbers is used.
import { $, h, download, toast } from './dom.js';
import { createCodeEditor } from './code-editor.js';
import * as store from './strategies.js';
import { parseStrategyFile, strategyToJson } from '../engine/strategy-loader.js';
import { BET_TYPES } from '../engine/games/roulette.js';

let selectedId = null;
let errorLine = null;
let errorMessage = '';
let tabMovesFocus = false;
let onUseInSimulation = () => {};

function codeArea() {
  return $('#st-code');
}

/** Plain textarea with a line-number gutter: used until CodeMirror is loaded, or if it fails to load. */
const textareaEditor = {
  kind: 'textarea',
  getValue: () => codeArea().value,
  setValue(text) {
    codeArea().value = text;
    codeArea().scrollTop = 0;
    renderGutter();
  },
  focus: () => codeArea().focus(),
  goToLine: (line) => goToLineInTextarea(line),
  setError: () => renderGutter(),
};

let ed = textareaEditor;
let upgrade = null;

function isDirty() {
  const item = store.get(selectedId);
  return item ? ed.getValue() !== item.code : false;
}

function slug(name) {
  return (name || 'strategie')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'strategie';
}

// ---------- gutter ----------

function renderGutter() {
  const lines = codeArea().value.split('\n').length;
  const gutter = $('#st-gutter');
  gutter.textContent = '';
  for (let i = 1; i <= lines; i++) {
    gutter.append(i === errorLine ? h('span', { class: 'err' }, String(i)) : String(i), '\n');
  }
  gutter.scrollTop = codeArea().scrollTop;
}

function goToLine(line) {
  ed.goToLine(line);
}

function goToLineInTextarea(line) {
  const area = codeArea();
  const lines = area.value.split('\n');
  if (!line || line < 1 || line > lines.length) return;
  const start = lines.slice(0, line - 1).reduce((acc, l) => acc + l.length + 1, 0);
  area.focus();
  area.setSelectionRange(start, start + lines[line - 1].length);
  const lineHeight = parseFloat(getComputedStyle(area).lineHeight) || 20;
  area.scrollTop = Math.max(0, (line - 4) * lineHeight);
  renderGutter();
}

// ---------- status ----------

function setStatus(result) {
  const status = $('#st-status');
  status.textContent = '';
  status.className = 'status';
  errorLine = null;
  errorMessage = '';
  if (!result) {
    ed.setError(null);
    return;
  }
  if (result.ok) {
    status.classList.add('ok');
    const params = Object.entries(result.meta.params).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join(', ');
    status.append(`Code lädt fehlerfrei: „${result.meta.name}“`, params ? ` · Parameter: ${params}` : ' · keine Parameter');
  } else {
    status.classList.add('err');
    errorLine = result.error.line ?? null;
    errorMessage = result.error.message;
    status.append(errorLine ? `Zeile ${errorLine}: ` : '', result.error.message);
    if (errorLine) {
      status.append(' ', h('button', { type: 'button', class: 'btn-link', onclick: () => goToLine(errorLine) }, 'Zur Zeile'));
    }
  }
  ed.setError(errorLine, errorMessage);
}

// ---------- list ----------

/**
 * Liste der Strategien. Der Schalter je Zeile setzt eine Strategie aktiv oder inaktiv (wie bei den
 * Jetons): Nur aktive stehen im Simulator und im Optimizer zur Auswahl.
 */
function renderList() {
  const list = $('#st-list');
  list.textContent = '';
  const items = store.list();
  const activeCount = items.filter(store.isActive).length;
  for (const item of items) {
    const on = store.isActive(item);
    const button = h('button', {
      type: 'button', 'aria-current': String(item.id === selectedId), onclick: () => select(item.id),
    }, h('span', {}, item.name), h('small', {}, item.error ? 'Fehler' : item.builtin ? 'mitgeliefert' : 'eigene'));
    const toggle = h('input', {
      type: 'checkbox', role: 'switch', class: 'switch', 'aria-label': `${item.name} aktiv`,
      title: on && activeCount === 1 ? 'Mindestens eine Strategie muss aktiv bleiben'
        : (on ? 'Aktiv – steht im Simulator und Optimizer zur Auswahl' : 'Inaktiv – erscheint nicht in der Auswahl'),
    });
    toggle.checked = on;
    toggle.addEventListener('change', () => {
      const error = store.setActive(item.id, toggle.checked);
      if (error) {
        toggle.checked = !toggle.checked;
        toast(error, 'error');
      }
    });
    list.append(h('li', { class: on ? '' : 'inactive' }, button, toggle));
  }
  $('#st-active-count').textContent = `${activeCount} von ${items.length} aktiv`;
}

function renderHeader() {
  const item = store.get(selectedId);
  $('#st-title').textContent = item ? item.name : '–';
  const badge = $('#st-badge');
  badge.className = 'badge';
  if (!item) badge.textContent = '';
  else if (item.builtin) badge.textContent = 'mitgeliefert · Speichern legt eine Kopie an';
  else badge.textContent = isDirty() ? 'eigene · ungespeichert' : 'eigene';
  $('#st-delete').disabled = !item || item.builtin;
}

export function select(id, { line = null, force = false } = {}) {
  if (!force && selectedId && selectedId !== id && isDirty()) {
    if (!window.confirm('Ungespeicherte Änderungen verwerfen?')) return;
  }
  const item = store.get(id);
  if (!item) return;
  selectedId = id;
  ed.setValue(item.code);
  setStatus(item.error ? { ok: false, error: item.error } : null);
  renderList();
  renderHeader();
  if (line) goToLine(line);
}

// ---------- actions ----------

async function check() {
  const result = await store.checkCode(ed.getValue());
  setStatus(result);
  if (!result.ok && result.error.line) goToLine(result.error.line);
  return result;
}

async function save() {
  const item = store.get(selectedId);
  const { item: saved, check: result } = await store.saveCode({
    id: item && !item.builtin ? item.id : null,
    code: ed.getValue(),
    params: item && !item.builtin ? item.params : {},
  });
  selectedId = saved.id;
  renderList();
  renderHeader();
  setStatus(result);
  toast(result.ok ? `„${saved.name}“ gespeichert` : 'Gespeichert, aber der Code hat Fehler', result.ok ? 'info' : 'error');
  return saved;
}

async function useInSimulation() {
  let item = store.get(selectedId);
  if (!item) return;
  if (isDirty()) item = await save();
  if (item.error) {
    toast('Die Strategie hat Fehler und kann nicht verwendet werden.', 'error');
    return;
  }
  onUseInSimulation(item.id);
}

async function createNew() {
  if (isDirty() && !window.confirm('Ungespeicherte Änderungen verwerfen?')) return;
  const template = store.get('builtin:custom-example');
  const code = (template ? template.code : 'export default {\n  name: "Neue Strategie",\n  nextBets(ctx) {\n    return [];\n  },\n};\n')
    .replace("name: 'Eigene Strategie (Vorlage)'", "name: 'Neue Strategie'");
  const { item } = await store.saveCode({ code });
  select(item.id, { force: true });
  toast('Neue Strategie angelegt');
}

function remove() {
  const item = store.get(selectedId);
  if (!item || item.builtin) return;
  if (!window.confirm(`„${item.name}“ löschen?`)) return;
  store.remove(item.id);
  const first = store.list()[0];
  if (first) select(first.id, { force: true });
  toast('Strategie gelöscht');
}

function downloadJs() {
  const item = store.get(selectedId);
  download(`${slug(item?.name)}.js`, ed.getValue(), 'text/javascript');
}

function downloadJson() {
  const item = store.get(selectedId);
  if (!item) return;
  const params = store.effectiveParams(item);
  download(`${slug(item.name)}.json`, strategyToJson({ name: item.name, params, code: ed.getValue() }), 'application/json');
}

async function upload(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let parsed;
  try {
    parsed = parseStrategyFile(file.name, await file.text());
  } catch (err) {
    setStatus({ ok: false, error: { message: err.message, line: null } });
    return;
  }
  const ok = window.confirm(
    `„${file.name}“ enthält JavaScript-Code, der in dieser Seite ausgeführt wird. `
    + 'Einen harten Schutz gibt es im Browser nicht. Nur Dateien aus vertrauenswürdigen Quellen laden. Fortfahren?',
  );
  if (!ok) return;
  if (isDirty() && !window.confirm('Ungespeicherte Änderungen im Editor verwerfen?')) return;
  const { item, check: result } = await store.saveCode({ code: parsed.code });
  if (parsed.params && result.ok) {
    const overrides = {};
    for (const [k, v] of Object.entries(parsed.params)) {
      if (JSON.stringify(v) !== JSON.stringify(result.meta.params[k])) overrides[k] = v;
    }
    store.setParams(item.id, overrides);
  }
  select(item.id, { force: true });
  setStatus(result);
  toast(result.ok ? `„${item.name}“ hochgeladen` : 'Hochgeladen, aber der Code hat Fehler', result.ok ? 'info' : 'error');
}

// ---------- reference ----------

function renderReference() {
  const ctxRows = [
    ['bankroll', 'aktueller Kontostand (inkl. gefangener En-Prison-Einsätze)'],
    ['available', 'frei verfügbarer Betrag für neue Wetten'],
    ['startBankroll', 'Kontostand zu Lauf-Beginn'],
    ['spin', 'Nummer des kommenden Spins (ab 1)'],
    ['run', 'Nummer des Laufs'],
    ['history', 'letzte 100 Ergebnisse, älteste zuerst: { number, color, forced }'],
    ['limits', 'Tischlimit pro Wette: { min, max }'],
    ['variant / rule', "'european' | 'american' / 'none' | 'la_partage' | 'en_prison'"],
    ['baseBet', 'Basiseinsatz aus dem Formular (auch in params.baseBet)'],
    ['params', 'Parameter der Strategie, im Formular änderbar'],
    ['lastBets', 'Wetten des letzten Spins'],
    ['lastResult', 'letztes Ergebnis { number, color, forced }'],
    ['rejected', 'abgelehnte Wetten des letzten Spins: [{ bet, reason }]'],
    ['imprisoned', 'gefangene Einsätze (En Prison)'],
    ['state', 'freier Speicher, bleibt über Spins eines Laufs erhalten'],
  ];
  const fieldText = { numbers: 'Zahlen, z. B. [17, 18]', index: '[1], [2] oder [3]', none: 'keine' };
  const box = $('#st-reference');
  box.textContent = '';
  box.append(
    h('p', {}, 'Aufbau: ', h('code', {}, 'export default { name, params, init(ctx), nextBets(ctx), onResult(ctx, result) }'),
      '. Pflicht sind name und nextBets. nextBets gibt ein Array von Wetten zurück, z. B. ',
      h('code', {}, "[{ type: 'rot', amount: 10 }]"), '. Ein leeres Array heißt aussetzen.'),
    h('h3', {}, 'Kontext ctx'),
    h('div', { class: 'table-scroll' }, h('table', { class: 'data' },
      h('tbody', {}, ctxRows.map(([k, v]) => h('tr', {}, h('td', {}, h('code', {}, k)), h('td', {}, v)))))),
    h('h3', {}, 'Wettarten'),
    h('div', { class: 'table-scroll' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, h('th', {}, 'type'), h('th', {}, 'Wette'), h('th', {}, 'fields'), h('th', { class: 'num' }, 'Auszahlung'), h('th', {}, 'Variante'))),
      h('tbody', {}, BET_TYPES.map((t) => h('tr', {},
        h('td', {}, h('code', {}, t.type)), h('td', {}, t.label), h('td', {}, fieldText[t.fields]),
        h('td', { class: 'num' }, `${t.payout}:1`), h('td', {}, t.variants ? (t.variants[0] === 'european' ? 'nur europäisch' : 'nur amerikanisch') : 'beide')))))),
    h('h3', {}, 'Ergebnis in onResult'),
    h('p', {}, h('code', {}, '{ number, color, forced, bets: [{ bet, won, payout, status }], payout, rejected, bankroll }'),
      '. color ist rot, schwarz oder grün. status ist won, lost, half (La Partage), imprisoned oder released (En Prison). Zahlen sind 0–36, die Doppel-Null ist der Text "00".'),
    h('h3', {}, 'Regeln'),
    h('ul', {},
      h('li', {}, 'Kein Math.random: Zufall kommt nur aus dem Seed.'),
      h('li', {}, 'Kein Zugriff auf Netzwerk, Seite oder Speicher außerhalb von ctx.state.'),
      h('li', {}, 'Wetten unter dem Tischminimum, über dem Maximum oder über dem verfügbaren Guthaben lehnt die Engine ab (Hinweis in ctx.rejected).')),
  );
}

// ---------- init ----------

/** Replaces the textarea by CodeMirror (once). Keeps the current text and error mark. */
function upgradeEditor() {
  if (upgrade) return upgrade;
  const host = $('#st-editor');
  const mount = h('div', { class: 'cm-host' });
  host.append(mount);
  upgrade = createCodeEditor(mount, { value: codeArea().value, onChange: renderHeader, label: 'Strategie-Code' })
    .then((cmEditor) => {
      // The textarea was in use while CodeMirror loaded: take over its current text.
      if (cmEditor.getValue() !== codeArea().value) cmEditor.setValue(codeArea().value);
      ed = cmEditor;
      host.classList.add('with-codemirror');
      $('#st-editor-tools').hidden = false;
      ed.setError(errorLine, errorMessage);
      return ed;
    })
    .catch((err) => {
      console.warn('CodeMirror nicht geladen, einfacher Editor bleibt', err);
      mount.remove();
      return ed;
    });
  return upgrade;
}

export function openStrategy(id, line) {
  select(id, { line });
  if (line) upgradeEditor().then(() => goToLine(line));
}

export function initEditor({ useInSimulation: useCallback }) {
  onUseInSimulation = useCallback;
  renderReference();
  const area = codeArea();
  area.addEventListener('input', () => {
    renderGutter();
    renderHeader();
  });
  area.addEventListener('scroll', () => {
    $('#st-gutter').scrollTop = area.scrollTop;
  });
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      tabMovesFocus = true;
      return;
    }
    if (e.key === 'Tab' && !tabMovesFocus && !e.shiftKey) {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: end, value } = area;
      area.value = `${value.slice(0, s)}  ${value.slice(end)}`;
      area.setSelectionRange(s + 2, s + 2);
      renderGutter();
      renderHeader();
    }
  });
  area.addEventListener('focus', () => { tabMovesFocus = false; });
  $('#st-check').addEventListener('click', check);
  $('#st-save').addEventListener('click', save);
  $('#st-use').addEventListener('click', useInSimulation);
  $('#st-new').addEventListener('click', createNew);
  $('#st-delete').addEventListener('click', remove);
  $('#st-download-js').addEventListener('click', downloadJs);
  $('#st-download-json').addEventListener('click', downloadJson);
  $('#st-upload').addEventListener('change', upload);
  $('#st-fold-all').addEventListener('click', () => ed.foldAll?.());
  $('#st-unfold-all').addEventListener('click', () => ed.unfoldAll?.());
  // CodeMirror is loaded when the strategy tab is opened for the first time.
  const maybeUpgrade = () => {
    if (location.hash === '#strategien') upgradeEditor();
  };
  window.addEventListener('hashchange', maybeUpgrade);
  maybeUpgrade();
  store.subscribe(() => {
    renderList();
    renderHeader();
  });
  const first = store.list()[0];
  if (first) select(first.id, { force: true });
  window.addEventListener('beforeunload', (e) => {
    if (isDirty()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}
