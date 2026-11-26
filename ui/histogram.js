// Histogram of final bankrolls as inline SVG, with hover tooltip and a table view.
import { h, svg, money, int, pct } from './dom.js';

const HEIGHT = 240;
const PAD = { top: 14, right: 12, bottom: 34, left: 44 };

function niceStep(max) {
  if (max <= 0) return 1;
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** Path of a bar with 4px rounded top corners and a square base. */
function barPath(x, y, w, hgt) {
  const r = Math.min(4, w / 2, hgt);
  return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
}

/**
 * @param {{bins: Array<{from, to, count}>, min, max}} hist
 * @param {{startBankroll: number, total: number}} options
 */
export function renderHistogram(hist, options) {
  const outer = h('div');
  if (!hist || hist.bins.length === 0) {
    outer.append(h('p', { class: 'empty' }, 'Keine Daten für das Histogramm.'));
    return outer;
  }
  // Drawn at the real width of the container, so text keeps its size on phones.
  const wrap = h('div', { class: 'hist-wrap' });
  let drawnWidth = 0;
  const observer = new ResizeObserver((entries) => {
    const width = Math.round(entries[0].contentRect.width);
    if (width > 0 && Math.abs(width - drawnWidth) > 4) {
      drawnWidth = width;
      wrap.textContent = '';
      wrap.append(...drawHistogram(hist, options, Math.max(300, width)));
    }
  });
  observer.observe(wrap);
  outer.append(wrap, histogramTable(hist, options.total));
  return outer;
}

function drawHistogram(hist, { startBankroll, total }, WIDTH) {
  const bins = hist.bins;
  const maxCount = Math.max(...bins.map((b) => b.count));
  const step = niceStep(maxCount);
  const yMax = Math.ceil(maxCount / step) * step;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const single = bins.length === 1;
  const xMin = single ? hist.min - 1 : hist.min;
  const xMax = single ? hist.max + 1 : hist.max;
  const xScale = (v) => PAD.left + ((v - xMin) / (xMax - xMin)) * plotW;
  const yScale = (v) => PAD.top + plotH - (v / yMax) * plotH;

  const root = svg('svg', {
    class: 'histogram', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img',
    'aria-label': `Histogramm der Endkontostände von ${money(hist.min)} bis ${money(hist.max)}`,
  });

  // Gridlines and y ticks
  for (let v = 0; v <= yMax; v += step) {
    const y = yScale(v);
    root.append(svg('line', { class: 'axis', x1: PAD.left, x2: WIDTH - PAD.right, y1: y, y2: y }));
    root.append(svg('text', { x: PAD.left - 6, y: y + 4, 'text-anchor': 'end', text: int(v) }));
  }

  const tip = h('div', { class: 'hist-tip', hidden: true });
  const slot = plotW / bins.length;
  const barW = single ? Math.min(24, plotW / 3) : Math.max(1, slot - 2); // 2px surface gap
  bins.forEach((b, i) => {
    const x = single ? PAD.left + plotW / 2 - barW / 2 : PAD.left + i * slot + 1;
    const y = yScale(b.count);
    const height = PAD.top + plotH - y;
    const label = b.from === b.to ? money(b.from) : `${money(b.from)} bis ${money(b.to)}`;
    const text = `${label}: ${int(b.count)} Läufe (${pct(b.count / total)})`;
    if (b.count > 0) root.append(svg('path', { class: 'bar-rect', d: barPath(x, y, barW, height) }));
    // Hit target covers the whole column, larger than the bar itself.
    const hit = svg('rect', {
      x: single ? x - 8 : PAD.left + i * slot, y: PAD.top, width: single ? barW + 16 : slot, height: plotH,
      fill: 'transparent', tabindex: 0, 'aria-label': text,
    });
    const show = () => {
      tip.hidden = false;
      tip.textContent = text;
      const rect = root.getBoundingClientRect();
      const scale = rect.width / WIDTH;
      tip.style.left = `${(x + barW / 2) * scale}px`;
      tip.style.top = `${Math.max(y, PAD.top + 10) * scale}px`;
    };
    hit.addEventListener('pointerenter', show);
    hit.addEventListener('focus', show);
    hit.addEventListener('pointerleave', () => { tip.hidden = true; });
    hit.addEventListener('blur', () => { tip.hidden = true; });
    root.append(hit);
  });

  // Baseline and x labels
  root.append(svg('line', { class: 'axis', x1: PAD.left, x2: WIDTH - PAD.right, y1: PAD.top + plotH, y2: PAD.top + plotH }));
  const bottom = HEIGHT - 12;
  root.append(svg('text', { x: PAD.left, y: bottom, 'text-anchor': 'start', text: money(hist.min) }));
  root.append(svg('text', { x: WIDTH - PAD.right, y: bottom, 'text-anchor': 'end', text: money(hist.max) }));

  if (startBankroll >= xMin && startBankroll <= xMax) {
    const x = xScale(startBankroll);
    root.append(svg('line', { class: 'start-line', x1: x, x2: x, y1: PAD.top, y2: PAD.top + plotH }));
    const nearEdge = x - PAD.left < 60 || WIDTH - PAD.right - x < 60;
    if (!nearEdge) root.append(svg('text', { x, y: bottom, 'text-anchor': 'middle', text: `Start ${money(startBankroll)}` }));
  }

  return [root, tip];
}

function histogramTable(hist, total) {
  const bins = hist.bins;
  const rows = bins.map((b) => h('tr', {},
    h('td', { class: 'num' }, money(b.from)),
    h('td', { class: 'num' }, money(b.to)),
    h('td', { class: 'num' }, int(b.count)),
    h('td', { class: 'num' }, pct(b.count / total))));
  const table = h('details', { class: 'hist-table' },
    h('summary', {}, 'Als Tabelle'),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data' },
        h('thead', {}, h('tr', {}, h('th', { class: 'num' }, 'von'), h('th', { class: 'num' }, 'bis'), h('th', { class: 'num' }, 'Läufe'), h('th', { class: 'num' }, 'Anteil'))),
        h('tbody', {}, rows))));
  return table;
}
