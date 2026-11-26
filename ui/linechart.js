// Line chart of the bankroll over the spins of one run, as inline SVG.
// Single series, 2px line, start bankroll as reference line, hover crosshair with tooltip.
import { h, svg, money, int } from './dom.js';

const HEIGHT = 260;
const PAD = { top: 16, right: 64, bottom: 30, left: 60 };

function niceStep(range, ticks = 4) {
  if (range <= 0) return 1;
  const raw = range / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** Keeps first, last, min and max of each pixel bucket so that spikes stay visible. */
function downsample(values, maxPoints) {
  const n = values.length;
  if (n <= maxPoints) return Array.from({ length: n }, (_, i) => i);
  const buckets = Math.floor(maxPoints / 4);
  const size = n / buckets;
  const indices = [];
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * size);
    const end = Math.min(n, Math.floor((b + 1) * size));
    if (start >= end) continue;
    let min = start;
    let max = start;
    for (let i = start; i < end; i++) {
      if (values[i] < values[min]) min = i;
      if (values[i] > values[max]) max = i;
    }
    for (const i of [...new Set([start, min, max, end - 1])].sort((a, b2) => a - b2)) indices.push(i);
  }
  return indices;
}

function numberLabel(index) {
  if (index === undefined) return '';
  return index === 37 ? '00' : String(index);
}

/**
 * Creates a chart that can be updated with new data, e.g. after every manual spin.
 * @param {{startBankroll: number, numbers?: ArrayLike<number>, forced?: ArrayLike<number>, label?: string}} options
 *   numbers: result per spin (0–36, 37 = 00), forced: 1 for a forced spin
 * @returns {{el: HTMLElement, update: (bankroll: ArrayLike<number>, options?: object) => void}}
 *   bankroll[0] is the start, bankroll[i] the balance after spin i
 */
export function createBankrollChart(options = {}) {
  const wrap = h('div', { class: 'line-wrap' });
  let data = null;
  let opts = options;
  let width = 0;

  function redraw() {
    wrap.textContent = '';
    if (!data || data.length < 2) {
      wrap.append(h('p', { class: 'empty' }, 'Noch keine Spins.'));
      return;
    }
    wrap.append(...drawChart(data, opts, Math.max(300, width)));
  }

  // Drawn at the real width of the container, so text keeps its size on phones.
  const observer = new ResizeObserver((entries) => {
    const w = Math.round(entries[0].contentRect.width);
    if (w > 0 && Math.abs(w - width) > 4) {
      width = w;
      redraw();
    }
  });
  observer.observe(wrap);

  return {
    el: wrap,
    update(bankroll, newOptions) {
      data = bankroll;
      if (newOptions) opts = { ...opts, ...newOptions };
      if (width > 0) redraw();
    },
  };
}

export function renderBankrollChart(bankroll, options = {}) {
  const chart = createBankrollChart(options);
  chart.update(bankroll);
  return chart.el;
}

function drawChart(bankroll, { startBankroll, numbers = null, forced = null, label = 'Kontostand je Spin' }, WIDTH) {
  const n = bankroll.length;
  const narrow = WIDTH < 480;

  let min = startBankroll;
  let max = startBankroll;
  let peakIndex = 0;
  let lowIndex = 0;
  for (let i = 0; i < n; i++) {
    const v = bankroll[i];
    if (v < min) min = v;
    if (v > max) max = v;
    if (v > bankroll[peakIndex]) peakIndex = i;
    if (v < bankroll[lowIndex]) lowIndex = i;
  }
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const step = niceStep(max - min);
  const yMin = Math.floor(min / step) * step;
  const yMax = Math.ceil(max / step) * step;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const lastSpin = n - 1;
  const x = (i) => PAD.left + (i / lastSpin) * plotW;
  const y = (v) => PAD.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  const root = svg('svg', {
    class: 'linechart', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img',
    'aria-label': `${label}: Start ${money(bankroll[0])}, Ende ${money(bankroll[n - 1])} nach ${int(lastSpin)} Spins`,
  });

  for (let v = yMin; v <= yMax + step / 2; v += step) {
    root.append(svg('line', { class: 'axis', x1: PAD.left, x2: PAD.left + plotW, y1: y(v), y2: y(v) }));
    root.append(svg('text', { x: PAD.left - 8, y: y(v) + 4, 'text-anchor': 'end', text: money(v) }));
  }
  const xStep = Math.max(1, niceStep(lastSpin, narrow ? 3 : 5));
  for (let s = 0; s <= lastSpin; s += xStep) {
    root.append(svg('text', { x: x(s), y: HEIGHT - 10, 'text-anchor': s === 0 ? 'start' : 'middle', text: int(s) }));
  }

  // Start bankroll reference
  root.append(svg('line', { class: 'start-line', x1: PAD.left, x2: PAD.left + plotW, y1: y(startBankroll), y2: y(startBankroll) }));
  // Move the label away from the end label if both would overlap.
  const startY = y(startBankroll);
  const endValueY = y(bankroll[n - 1]);
  const refY = Math.abs(startY - endValueY) < 14 ? endValueY + (endValueY <= startY ? 16 : -14) : startY + 4;
  root.append(svg('text', { class: 'ref-label', x: PAD.left + plotW + 6, y: refY, text: 'Start' }));

  // Line
  const idx = downsample(bankroll, plotW * 2);
  let d = '';
  idx.forEach((i, k) => {
    d += `${k === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(bankroll[i]).toFixed(1)}`;
  });
  root.append(svg('path', { class: 'line', d }));

  // Selective label: end value only
  const endX = x(lastSpin);
  const endY = y(bankroll[n - 1]);
  root.append(svg('circle', { class: 'end-dot', cx: endX, cy: endY, r: 4 }));
  root.append(svg('text', { class: 'end-label', x: endX + 8, y: endY + 4, text: money(bankroll[n - 1]) }));

  // Hover layer
  const cursor = svg('line', { class: 'cursor', x1: 0, x2: 0, y1: PAD.top, y2: PAD.top + plotH, visibility: 'hidden' });
  const dot = svg('circle', { class: 'cursor-dot', r: 5, visibility: 'hidden' });
  root.append(cursor, dot);
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const overlay = svg('rect', {
    x: PAD.left, y: PAD.top, width: plotW, height: plotH, fill: 'transparent', tabindex: 0,
    'aria-label': 'Verlauf erkunden: Pfeiltasten links und rechts',
  });
  root.append(overlay);

  let current = lastSpin;
  const show = (i) => {
    current = Math.max(0, Math.min(lastSpin, i));
    const cx = x(current);
    const cy = y(bankroll[current]);
    cursor.setAttribute('x1', cx);
    cursor.setAttribute('x2', cx);
    cursor.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', cy);
    dot.setAttribute('visibility', 'visible');
    const parts = [current === 0 ? 'Start' : `Spin ${int(current)}`, `Kontostand ${money(bankroll[current])}`];
    if (current > 0) {
      const delta = bankroll[current] - bankroll[current - 1];
      parts.push(`${delta > 0 ? '+' : ''}${money(delta)}`);
      if (numbers && current - 1 < numbers.length) parts.push(`Zahl ${numberLabel(numbers[current - 1])}${forced && forced[current - 1] ? ' (Debug)' : ''}`);
    }
    tip.textContent = parts.join(' · ');
    tip.hidden = false;
    const rect = root.getBoundingClientRect();
    const scale = rect.width / WIDTH;
    tip.style.left = `${cx * scale}px`;
    tip.style.top = `${Math.max(cy, PAD.top + 24) * scale}px`;
  };
  const hide = () => {
    cursor.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  overlay.addEventListener('pointermove', (e) => {
    const rect = root.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * WIDTH;
    show(Math.round(((px - PAD.left) / plotW) * lastSpin));
  });
  overlay.addEventListener('pointerleave', hide);
  overlay.addEventListener('blur', hide);
  overlay.addEventListener('focus', () => show(current));
  overlay.addEventListener('keydown', (e) => {
    const stepKeys = { ArrowLeft: -1, ArrowRight: 1, PageDown: -Math.ceil(lastSpin / 20), PageUp: Math.ceil(lastSpin / 20) };
    if (e.key in stepKeys) {
      e.preventDefault();
      show(current + stepKeys[e.key]);
    } else if (e.key === 'Home') show(0);
    else if (e.key === 'End') show(lastSpin);
  });

  const caption = h('p', { class: 'meta-line' },
    `Höchststand ${money(bankroll[peakIndex])} (${peakIndex === 0 ? 'Start' : `Spin ${int(peakIndex)}`}) · `,
    `Tiefststand ${money(bankroll[lowIndex])} (${lowIndex === 0 ? 'Start' : `Spin ${int(lowIndex)}`}) · `,
    `Ende ${money(bankroll[n - 1])} nach ${int(lastSpin)} Spins`);
  return [caption, root, tip];
}
