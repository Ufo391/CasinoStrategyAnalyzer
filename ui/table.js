// Roulette table as SVG, upright layout (works on phone and desktop).
// Hit zones follow the real table: cell = plein, line = split, crossing = corner,
// right rail = street (row) and sixline (between two rows), zero line = zero bets.
import { svg } from './dom.js';
import { colorOf } from '../engine/games/roulette.js';
import { DEFAULT_CHIPS, chipForAmount, chipLabel, isLightColor } from './chips.js';

const CW = 60; // cell width
const CH = 44; // cell height
const ZH = 52; // zero row height
const SIDE = 44; // width of the two outside columns
const RAIL = 18; // street/sixline rail right of the grid
const T = 12; // thickness of line zones
const CS = 18; // size of crossing zones
const COLH = 40; // column bet row height

const XE = 0;
const XD = SIDE;
const XG = SIDE * 2;
const XR = XG + 3 * CW;
const YG = ZH;
const YB = YG + 12 * CH;
const WIDTH = XR + RAIL + 4;
const HEIGHT = YB + COLH + 2;

function defaultChipStyle(amount) {
  const c = chipForAmount(DEFAULT_CHIPS, amount);
  const light = isLightColor(c.color);
  return { fill: c.color, text: light ? '#1b1f1c' : '#ffffff', light };
}

export function betKey(bet) {
  return `${bet.type}|${(bet.fields ?? []).join(';')}`;
}

/**
 * @param {object} game  roulette game
 * @param {{onBet: (bet: {type, fields}) => void, onHover?: (text: string) => void, chipStyle?: (amount: number) => {fill, text, light}}} handlers
 */
export function createTable(game, { onBet, onHover = () => {}, chipStyle = defaultChipStyle }) {
  const american = game.variant === 'american';
  const zones = new Map();
  const cells = new Map();

  const root = svg('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'group', 'aria-label': 'Roulette-Tisch' });
  root.append(svg('rect', { class: 'rt-felt', x: 0, y: 0, width: WIDTH, height: HEIGHT, rx: 10 }));
  const cellLayer = svg('g');
  const zoneLayer = svg('g');
  const markLayer = svg('g', { 'pointer-events': 'none' });
  const chipLayer = svg('g');
  root.append(cellLayer, markLayer, zoneLayer, chipLayer);

  function label(text, x, y, { rotate = false, small = false, tight = false } = {}) {
    return svg('text', {
      class: `rt-label${small ? ' small' : ''}${tight ? ' tight' : ''}`, x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      transform: rotate ? `rotate(-90 ${x} ${y})` : null, text,
    });
  }

  function cell(key, x, y, w, hgt, cls, text, opts) {
    const rect = svg('rect', { class: `rt-cell ${cls}`, x, y, width: w, height: hgt });
    cellLayer.append(rect);
    if (text !== null) cellLayer.append(label(text, x + w / 2, y + hgt / 2, opts));
    if (key !== null) cells.set(key, rect);
    return rect;
  }

  function zone(bet, x, y, w, hgt, kind, center) {
    const checked = game.validateBet({ ...bet, amount: 1 });
    if (!checked.ok) return;
    const key = betKey(checked.bet);
    const text = game.describeBet(checked.bet);
    const el = svg('rect', {
      class: `rt-zone ${kind}`, x, y, width: w, height: hgt, tabindex: kind === 'cell' ? 0 : -1, role: 'button', 'aria-label': text,
    });
    const covered = checked.def.covered;
    el.addEventListener('pointerenter', () => highlight(covered, text));
    el.addEventListener('pointerleave', () => highlight([], ''));
    el.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; });
    el.addEventListener('click', () => {
      onBet({ type: checked.bet.type, fields: checked.bet.fields });
      // Touch has no "pointer leaves": show the covered numbers briefly, then clear them.
      if (lastPointer === 'touch' || lastPointer === 'pen') {
        highlight(covered, text);
        clearTimeout(clearTimer);
        clearTimer = setTimeout(() => highlight([], ''), 700);
      }
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onBet({ type: checked.bet.type, fields: checked.bet.fields });
      }
    });
    zoneLayer.append(el);
    zones.set(key, { center: center ?? { x: x + w / 2, y: y + hgt / 2 }, el });
  }

  let highlighted = [];
  let lastPointer = 'mouse';
  let clearTimer = null;
  function highlight(numbers, text) {
    for (const rect of highlighted) rect.classList.remove('hl');
    highlighted = numbers.map((n) => cells.get(`n:${n}`)).filter(Boolean);
    for (const rect of highlighted) rect.classList.add('hl');
    onHover(text);
  }

  // Zero row
  if (american) {
    cell('n:0', XG, 0, CW * 1.5, ZH, 'green', '0');
    cell('n:00', XG + CW * 1.5, 0, CW * 1.5, ZH, 'green', '00');
  } else {
    cell('n:0', XG, 0, CW * 3, ZH, 'green', '0');
  }

  // Number grid
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 3; c++) {
      const n = 3 * r + c + 1;
      cell(`n:${n}`, XG + c * CW, YG + r * CH, CW, CH, colorOf(n) === 'rot' ? 'red' : 'black', String(n));
    }
  }

  // Even chances (left), dozens, columns
  const evens = [['manque', '1–18'], ['gerade', 'GERADE'], ['rot', null], ['schwarz', null], ['ungerade', 'UNGERADE'], ['passe', '19–36']];
  // Labels of the even chances sit a little above the middle, chips go below them.
  evens.forEach(([type, text], i) => {
    const y = YG + i * 2 * CH;
    cell(`o:${type}`, XE, y, SIDE, 2 * CH, 'outside', null);
    if (text !== null) cellLayer.append(label(text, XE + SIDE / 2, y + CH - 12, { rotate: true, tight: true }));
    if (text === null) {
      const cx = XE + SIDE / 2;
      const cy = y + CH - 12;
      cellLayer.append(svg('polygon', {
        points: `${cx},${cy - 22} ${cx + 12},${cy} ${cx},${cy + 22} ${cx - 12},${cy}`,
        fill: type === 'rot' ? 'var(--num-red)' : 'var(--num-black)', stroke: 'var(--felt-line)', 'stroke-width': 1.5,
      }));
    }
  });
  for (let d = 0; d < 3; d++) {
    cell(`o:dutzend${d + 1}`, XD, YG + d * 4 * CH, SIDE, 4 * CH, 'outside', `${12 * d + 1}–${12 * d + 12}`, { rotate: true, small: true });
  }
  for (let c = 0; c < 3; c++) {
    cell(`o:kolonne${c + 1}`, XG + c * CW, YB, CW, COLH, 'outside', null);
    cellLayer.append(label('2:1', XG + c * CW + 20, YB + COLH / 2, { small: true }));
  }

  // Zones: cells first, then lines, then crossings (later elements win the tap).
  zone({ type: 'plein', fields: [0] }, XG, 0, american ? CW * 1.5 : CW * 3, ZH, 'cell');
  if (american) zone({ type: 'plein', fields: ['00'] }, XG + CW * 1.5, 0, CW * 1.5, ZH, 'cell');
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 3; c++) zone({ type: 'plein', fields: [3 * r + c + 1] }, XG + c * CW, YG + r * CH, CW, CH, 'cell');
  }
  // Chips on outside fields sit beside the label, not on it.
  evens.forEach(([type], i) => zone({ type }, XE, YG + i * 2 * CH, SIDE, 2 * CH, 'cell', { x: XE + SIDE / 2, y: YG + (i + 1) * 2 * CH - 13 }));
  for (let d = 0; d < 3; d++) {
    zone({ type: 'dutzend', fields: [d + 1] }, XD, YG + d * 4 * CH, SIDE, 4 * CH, 'cell', { x: XD + SIDE / 2, y: YG + (d + 1) * 4 * CH - 16 });
  }
  for (let c = 0; c < 3; c++) {
    zone({ type: 'kolonne', fields: [c + 1] }, XG + c * CW, YB, CW, COLH, 'cell', { x: XG + c * CW + CW - 15, y: YB + COLH / 2 });
  }

  // Splits inside the grid
  for (let r = 0; r < 12; r++) {
    for (let k = 1; k <= 2; k++) {
      const n = 3 * r + k;
      zone({ type: 'split', fields: [n, n + 1] }, XG + k * CW - T / 2, YG + r * CH + T / 2, T, CH - T, 'edge');
    }
  }
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 3; c++) {
      const n = 3 * r + c + 1;
      zone({ type: 'split', fields: [n, n + 3] }, XG + c * CW + T / 2, YG + (r + 1) * CH - T / 2, CW - T, T, 'edge');
    }
  }
  // Streets on the rail
  for (let r = 0; r < 12; r++) {
    const n = 3 * r + 1;
    zone({ type: 'street', fields: [n, n + 1, n + 2] }, XR - 6, YG + r * CH + T / 2, 6 + RAIL, CH - T, 'edge', { x: XR + 3, y: YG + r * CH + CH / 2 });
  }
  // Zero line
  if (american) {
    zone({ type: 'split', fields: [0, 1] }, XG + T / 2, YG - T / 2, CW - T, T, 'edge');
    zone({ type: 'split', fields: [0, 2] }, XG + CW + T / 2, YG - T / 2, CW / 2 - T, T, 'edge');
    zone({ type: 'split', fields: ['00', 2] }, XG + CW * 1.5 + T / 2, YG - T / 2, CW / 2 - T, T, 'edge');
    zone({ type: 'split', fields: ['00', 3] }, XG + 2 * CW + T / 2, YG - T / 2, CW - T, T, 'edge');
    zone({ type: 'split', fields: [0, '00'] }, XG + CW * 1.5 - T / 2, T / 2, T, ZH - T, 'edge');
  } else {
    for (let c = 0; c < 3; c++) zone({ type: 'split', fields: [0, c + 1] }, XG + c * CW + T / 2, YG - T / 2, CW - T, T, 'edge');
  }

  // Crossings: corners, sixlines, trios, first four / basket
  for (let r = 0; r < 11; r++) {
    for (let k = 1; k <= 2; k++) {
      const n = 3 * r + k;
      zone({ type: 'corner', fields: [n, n + 1, n + 3, n + 4] }, XG + k * CW - CS / 2, YG + (r + 1) * CH - CS / 2, CS, CS, 'corner');
    }
    const s = 3 * r + 1;
    zone({ type: 'sixline', fields: [s, s + 1, s + 2, s + 3, s + 4, s + 5] }, XR - 6, YG + (r + 1) * CH - CS / 2, 6 + RAIL, CS, 'corner', { x: XR + 3, y: YG + (r + 1) * CH });
  }
  if (american) {
    zone({ type: 'trio', fields: [0, 1, 2] }, XG + CW - CS / 2, YG - CS / 2, CS, CS, 'corner');
    zone({ type: 'trio', fields: [0, '00', 2] }, XG + CW * 1.5 - CS / 2, YG - CS / 2, CS, CS, 'corner');
    zone({ type: 'trio', fields: ['00', 2, 3] }, XG + 2 * CW - CS / 2, YG - CS / 2, CS, CS, 'corner');
    zone({ type: 'basket', fields: [0, '00', 1, 2, 3] }, XR - 6, YG - CS / 2, 6 + RAIL, CS, 'corner', { x: XR + 3, y: YG });
  } else {
    zone({ type: 'trio', fields: [0, 1, 2] }, XG + CW - CS / 2, YG - CS / 2, CS, CS, 'corner');
    zone({ type: 'trio', fields: [0, 2, 3] }, XG + 2 * CW - CS / 2, YG - CS / 2, CS, CS, 'corner');
    zone({ type: 'first_four', fields: [0, 1, 2, 3] }, XR - 6, YG - CS / 2, 6 + RAIL, CS, 'corner', { x: XR + 3, y: YG });
  }

  /** Draws chips for the current bets and for bets locked by En Prison. */
  function setChips(bets, imprisoned = []) {
    chipLayer.textContent = '';
    const draw = (bet, extraClass, offsetY = 0) => {
      const z = zones.get(betKey(bet));
      if (!z) return;
      const style = chipStyle(bet.amount);
      const g = svg('g', { class: `rt-chip ${extraClass}${style.light ? ' light' : ''}` },
        svg('circle', { class: 'rt-chip-ring', cx: z.center.x, cy: z.center.y + offsetY, r: 13 }),
        svg('circle', { cx: z.center.x, cy: z.center.y + offsetY, r: 11, style: `fill:${style.fill}` }),
        svg('text', {
          x: z.center.x, y: z.center.y + offsetY, 'text-anchor': 'middle', 'dominant-baseline': 'central', style: `fill:${style.text}`, text: chipLabel(bet.amount),
        }));
      chipLayer.append(g);
    };
    for (const bet of bets) draw(bet, '');
    for (const bet of imprisoned) draw(bet, 'prison', 26);
  }

  function markWinner(number) {
    markLayer.textContent = '';
    if (number === null || number === undefined) return;
    const rect = cells.get(`n:${number}`);
    if (!rect) return;
    const x = Number(rect.getAttribute('x'));
    const y = Number(rect.getAttribute('y'));
    const w = Number(rect.getAttribute('width'));
    const hgt = Number(rect.getAttribute('height'));
    markLayer.append(svg('rect', { class: 'rt-win', x: x + 2, y: y + 2, width: w - 4, height: hgt - 4, rx: 4 }));
  }

  return { el: root, setChips, markWinner, highlight };
}
