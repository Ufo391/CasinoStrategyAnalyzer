// Tabelle der Spins, seitenweise. Gemeinsam für den Einzellauf im Simulator und für Play.
// Spalten: Spin, Zahl, Gewinn, Kontostand, Wette.
import { h, money, signedMoney, int, numberValue, colorClass } from './dom.js';
import * as storage from './storage.js';

export const SPIN_PAGE_SIZES = [50, 100, 300, 1000];

/**
 * Tabelle für eine Liste von Spins.
 * @param {object} game Spiel (für die Beschreibung der Wetten)
 * @param {Array<{spin, number, color, forced, bankroll, bets: Array<{type, fields, amount, payout}>}>} spins
 */
export function logTable(game, spins) {
  const rows = spins.map((s) => {
    const payout = s.bets.reduce((acc, b) => acc + b.payout, 0);
    return h('tr', { class: s.forced ? 'forced' : '' },
      h('td', { class: 'num' }, int(s.spin)),
      h('td', {}, h('span', { class: `num-chip ${colorClass(s.color)}${s.forced ? ' forced' : ''}` }, String(s.number))),
      h('td', { class: `num ${payout > 0 ? 'pos' : payout < 0 ? 'neg' : ''}` }, s.bets.length ? signedMoney(payout) : ''),
      h('td', { class: 'num' }, money(s.bankroll)),
      h('td', { class: 'bets-cell' }, s.bets.length ? s.bets.map((b) => `${game.describeBet(b)}: ${money(b.amount)}`).join(', ') : '–'));
  });
  return h('div', { class: 'table-scroll' }, h('table', { class: 'data spin-table' },
    h('thead', {}, h('tr', {},
      h('th', { class: 'num' }, 'Spin'), h('th', {}, 'Zahl'), h('th', { class: 'num' }, 'Gewinn'),
      h('th', { class: 'num' }, 'Kontostand'), h('th', {}, 'Wette'))),
    h('tbody', {}, rows)));
}

/**
 * Spins seitenweise mit Blätterleiste, Seitengröße und Sprung zu einem Spin.
 * `fetchSpins(from, count)` liefert die Spins ab Spin `from` (1-basiert), gern auch asynchron.
 * @returns {{el: HTMLElement, load: (page: number, highlight?: number) => Promise<void>, setTotal: (n: number, options?: {toLast?: boolean}) => void}}
 */
export function createSpinPager(game, total, fetchSpins, { title = 'Spins' } = {}) {
  const saved = storage.load('spinPageSize', 100);
  let size = SPIN_PAGE_SIZES.includes(saved) ? saved : 100;
  let page = 0;
  let token = 0;
  const pages = () => Math.max(1, Math.ceil(total / size));
  const pageInput = h('input', { type: 'number', min: '1', step: '1', value: '1', inputmode: 'numeric', 'aria-label': 'Seite' });
  const pageTotal = h('span', {});
  const status = h('p', { class: 'meta-line' });
  const tableBox = h('div');
  const button = (label, text, target) => h('button', {
    type: 'button', class: 'btn small pager-btn', 'aria-label': label, title: label, onclick: () => load(target()),
  }, text);
  const first = button('Erste Seite', '«', () => 0);
  const prev = button('Vorherige Seite', '‹', () => page - 1);
  const next = button('Nächste Seite', '›', () => page + 1);
  const last = button('Letzte Seite', '»', () => pages() - 1);
  const sizeSelect = h('select', { 'aria-label': 'Spins je Seite' }, SPIN_PAGE_SIZES.map((n) => h('option', { value: String(n), selected: n === size }, `${n} je Seite`)));
  const jump = h('input', { type: 'number', min: '1', max: String(Math.max(1, total)), step: '1', inputmode: 'numeric', placeholder: 'Spin', 'aria-label': 'Zu Spin springen' });

  async function load(p, highlight = null) {
    if (!Number.isInteger(p)) return;
    page = Math.max(0, Math.min(pages() - 1, p));
    pageInput.value = String(page + 1);
    pageInput.max = String(pages());
    pageTotal.textContent = `von ${int(pages())}`;
    jump.max = String(Math.max(1, total));
    first.disabled = page === 0;
    prev.disabled = page === 0;
    next.disabled = page >= pages() - 1;
    last.disabled = page >= pages() - 1;
    if (total === 0) {
      status.textContent = 'Noch keine Spins.';
      tableBox.replaceChildren();
      return;
    }
    const from = page * size + 1;
    const to = Math.min(total, from + size - 1);
    const my = ++token;
    status.textContent = `Spins ${int(from)}–${int(to)} von ${int(total)} werden geladen …`;
    try {
      const spins = await fetchSpins(from, to - from + 1);
      if (my !== token) return;
      tableBox.replaceChildren(logTable(game, spins));
      status.textContent = `Spins ${int(from)}–${int(to)} von ${int(total)}`;
      if (highlight !== null) {
        const row = tableBox.querySelectorAll('tbody tr')[highlight - from];
        if (row) {
          row.classList.add('hit');
          const scroller = tableBox.querySelector('.table-scroll');
          if (scroller) scroller.scrollTop = Math.max(0, row.offsetTop - scroller.clientHeight / 2);
        }
      }
    } catch (err) {
      if (my !== token) return;
      status.textContent = `Spins konnten nicht geladen werden: ${err.message}`;
    }
  }

  /** Neue Anzahl Spins (Play: nach jedem Spin). Mit toLast auf die letzte Seite, ganz nach unten. */
  function setTotal(n, { toLast = false } = {}) {
    total = n;
    const target = toLast ? pages() - 1 : Math.min(page, pages() - 1);
    load(target, toLast && total > 0 ? total : null).then(() => {
      if (!toLast) return;
      const scroller = tableBox.querySelector('.table-scroll');
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });
  }

  sizeSelect.addEventListener('change', () => {
    const firstSpin = page * size + 1;
    size = Number(sizeSelect.value);
    storage.save('spinPageSize', size);
    load(Math.floor((firstSpin - 1) / size));
  });
  const goPage = () => load(Number(pageInput.value) - 1);
  pageInput.addEventListener('change', goPage);
  pageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      goPage();
    }
  });
  const goSpin = () => {
    const n = Math.floor(numberValue(jump));
    if (n >= 1 && n <= total) load(Math.floor((n - 1) / size), n);
  };
  jump.addEventListener('change', goSpin);
  jump.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      goSpin();
    }
  });

  const el = h('div', { class: 'spin-pager' },
    title ? h('h4', {}, title) : null,
    h('div', { class: 'spin-pager-bar' },
      h('nav', { class: 'run-pager', 'aria-label': 'Spins seitenweise' },
        first, prev, h('label', { class: 'pager-input' }, h('span', { class: 'pager-label' }, 'Seite'), pageInput, pageTotal), next, last),
      h('div', { class: 'spin-pager-tools' }, sizeSelect, h('label', { class: 'jump' }, 'Spin', jump))),
    status,
    tableBox);
  return { el, load, setTotal };
}
