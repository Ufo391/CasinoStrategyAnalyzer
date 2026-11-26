// Distribution of final bankrolls: how many runs ended with which bankroll.
// Two forms:
// - few distinct results (e.g. only 0 or the target): one labelled bar per result
// - many results: histogram with round class edges (0–200, 200–400, …)
// Colour shows the side of the start bankroll (orange = loss, blue = profit); the start line repeats it by position.
import { h, svg, money, int, pct } from './dom.js';

const HEIGHT = 250;
const PAD = { top: 22, right: 14, bottom: 46, left: 48 };

function niceStep(max) {
  if (max <= 0) return 1;
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow);
}

/** Path of a bar with 4px rounded top corners and a square base. */
function barPath(x, y, w, hgt) {
  const r = Math.min(4, w / 2, hgt);
  return `M${x},${y + hgt}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hgt}Z`;
}

function side(from, to, start) {
  if (to <= start && from < start) return 'loss';
  if (from >= start && to > start) return 'profit';
  if (from === start && to === start) return 'even';
  return 'even';
}

function rangeText(b) {
  return b.from === b.to ? money(b.from) : `${money(b.from)} bis unter ${money(b.to)}`;
}

/** Adds the hover tooltip to a bar's hit area. */
function attachTip(hit, tip, root, width, text, anchor) {
  const show = () => {
    tip.hidden = false;
    tip.textContent = text;
    const rect = root.getBoundingClientRect();
    const scale = rect.width / width;
    tip.style.left = `${anchor.x * scale}px`;
    tip.style.top = `${anchor.y * scale}px`;
  };
  hit.addEventListener('pointerenter', show);
  hit.addEventListener('focus', show);
  hit.addEventListener('pointerleave', () => { tip.hidden = true; });
  hit.addEventListener('blur', () => { tip.hidden = true; });
}

function yAxis(root, yScale, yMax, width) {
  const step = niceStep(yMax);
  for (let v = 0; v <= yMax; v += step) {
    const y = yScale(v);
    root.append(svg('line', { class: 'axis', x1: PAD.left, x2: width - PAD.right, y1: y, y2: y }));
    root.append(svg('text', { x: PAD.left - 6, y: y + 4, 'text-anchor': 'end', text: int(v) }));
  }
  root.append(svg('text', { class: 'axis-title', x: PAD.left - 6, y: 10, 'text-anchor': 'end', text: 'Läufe' }));
}

/** One bar per distinct result, evenly spaced, each labelled with value and count. */
function drawOutcomes(items, { startBankroll, total }, width) {
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const maxCount = Math.max(...items.map((o) => o.count));
  const yMax = Math.ceil(maxCount / niceStep(maxCount)) * niceStep(maxCount);
  const yScale = (v) => PAD.top + plotH - (v / yMax) * plotH;
  const root = svg('svg', { class: 'histogram', viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img', 'aria-label': 'Endkontostände je Ergebnis' });
  yAxis(root, yScale, yMax, width);

  const slot = plotW / items.length;
  const barW = Math.min(56, slot * 0.6);
  const tip = h('div', { class: 'hist-tip', hidden: true });
  items.forEach((o, i) => {
    const cx = PAD.left + slot * (i + 0.5);
    const y = yScale(o.count);
    const kind = o.value < startBankroll ? 'loss' : o.value > startBankroll ? 'profit' : 'even';
    root.append(svg('path', { class: `bar-rect ${kind}`, d: barPath(cx - barW / 2, y, barW, PAD.top + plotH - y) }));
    root.append(svg('text', { class: 'bar-value', x: cx, y: y - 6, 'text-anchor': 'middle', text: `${int(o.count)} (${pct(o.count / total)})` }));
    root.append(svg('text', { class: 'cat-label', x: cx, y: PAD.top + plotH + 16, 'text-anchor': 'middle', text: money(o.value) }));
    if (o.value === startBankroll) {
      root.append(svg('text', { x: cx, y: PAD.top + plotH + 30, 'text-anchor': 'middle', text: '= Start' }));
    }
    const text = `Endkontostand ${money(o.value)}: ${int(o.count)} Läufe (${pct(o.count / total)})`;
    const hit = svg('rect', { x: cx - slot / 2, y: PAD.top, width: slot, height: plotH, fill: 'transparent', tabindex: 0, 'aria-label': text });
    attachTip(hit, tip, root, width, text, { x: cx, y: Math.max(y, PAD.top + 16) });
    root.append(hit);
  });
  root.append(svg('line', { class: 'baseline', x1: PAD.left, x2: width - PAD.right, y1: PAD.top + plotH, y2: PAD.top + plotH }));

  // Start bankroll between the bars if no result equals it
  if (!items.some((o) => o.value === startBankroll)) {
    const after = items.findIndex((o) => o.value > startBankroll);
    const index = after === -1 ? items.length : after;
    const x = PAD.left + slot * index;
    root.append(svg('line', { class: 'start-line', x1: x, x2: x, y1: PAD.top, y2: PAD.top + plotH }));
    root.append(svg('text', { class: 'start-label', x, y: PAD.top + plotH + 30, 'text-anchor': index === 0 ? 'start' : index === items.length ? 'end' : 'middle', text: `Start ${money(startBankroll)}` }));
  }
  root.append(svg('text', { class: 'axis-title', x: width - PAD.right, y: HEIGHT - 4, 'text-anchor': 'end', text: 'Endkontostand' }));
  return [root, tip];
}

/** Histogram on a continuous axis with round class edges. */
function drawBins(hist, { startBankroll, total }, width) {
  const bins = hist.bins;
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const maxCount = Math.max(...bins.map((b) => b.count));
  const yMax = Math.ceil(maxCount / niceStep(maxCount)) * niceStep(maxCount);
  const xMin = bins[0].from;
  const xMax = bins[bins.length - 1].to;
  const xScale = (v) => PAD.left + ((v - xMin) / (xMax - xMin)) * plotW;
  const yScale = (v) => PAD.top + plotH - (v / yMax) * plotH;
  const root = svg('svg', {
    class: 'histogram', viewBox: `0 0 ${width} ${HEIGHT}`, role: 'img',
    'aria-label': `Histogramm der Endkontostände von ${money(hist.min)} bis ${money(hist.max)}`,
  });
  yAxis(root, yScale, yMax, width);

  const tip = h('div', { class: 'hist-tip', hidden: true });
  const slot = plotW / bins.length;
  bins.forEach((b, i) => {
    const x = PAD.left + i * slot + 1;
    const barW = Math.max(1, slot - 2); // 2px surface gap
    const y = yScale(b.count);
    if (b.count > 0) {
      root.append(svg('path', { class: `bar-rect ${side(b.from, b.to, startBankroll)}`, d: barPath(x, y, barW, PAD.top + plotH - y) }));
    }
    const text = `${rangeText(b)}: ${int(b.count)} Läufe (${pct(b.count / total)})`;
    const hit = svg('rect', { x: PAD.left + i * slot, y: PAD.top, width: slot, height: plotH, fill: 'transparent', tabindex: 0, 'aria-label': text });
    attachTip(hit, tip, root, width, text, { x: x + barW / 2, y: Math.max(y, PAD.top + 16) });
    root.append(hit);
  });
  root.append(svg('line', { class: 'baseline', x1: PAD.left, x2: width - PAD.right, y1: PAD.top + plotH, y2: PAD.top + plotH }));

  // x ticks on class edges, thinned out to fit
  const edges = [...bins.map((b) => b.from), xMax];
  const maxTicks = Math.max(2, Math.floor(plotW / 70));
  const every = Math.ceil(edges.length / maxTicks);
  edges.forEach((v, i) => {
    if (i % every !== 0 && i !== edges.length - 1) return;
    if (i !== edges.length - 1 && edges.length - 1 - i < every) return; // keep the last label free
    const x = xScale(v);
    root.append(svg('line', { class: 'tick', x1: x, x2: x, y1: PAD.top + plotH, y2: PAD.top + plotH + 4 }));
    root.append(svg('text', { x, y: PAD.top + plotH + 16, 'text-anchor': i === 0 ? 'start' : i === edges.length - 1 ? 'end' : 'middle', text: money(v) }));
  });

  if (startBankroll >= xMin && startBankroll <= xMax) {
    const x = xScale(startBankroll);
    root.append(svg('line', { class: 'start-line', x1: x, x2: x, y1: PAD.top, y2: PAD.top + plotH }));
    root.append(svg('text', { class: 'start-label', x, y: PAD.top + plotH + 30, 'text-anchor': 'middle', text: `Start ${money(startBankroll)}` }));
  }
  root.append(svg('text', { class: 'axis-title', x: width - PAD.right, y: HEIGHT - 4, 'text-anchor': 'end', text: 'Endkontostand' }));
  return [root, tip];
}

function legend(kinds) {
  const labels = { loss: 'unter Startkapital (Verlust)', even: 'gleich Startkapital', profit: 'über Startkapital (Gewinn)' };
  return h('div', { class: 'chart-legend' },
    ['loss', 'even', 'profit'].filter((k) => kinds.has(k)).map((k) => h('span', {}, h('i', { class: `swatch ${k}` }), labels[k])));
}

function tableView(rows, total) {
  return h('details', { class: 'hist-table' },
    h('summary', {}, 'Als Tabelle'),
    h('div', { class: 'table-scroll' },
      h('table', { class: 'data' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Endkontostand'), h('th', { class: 'num' }, 'Läufe'), h('th', { class: 'num' }, 'Anteil'))),
        h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.label), h('td', { class: 'num' }, int(r.count)), h('td', { class: 'num' }, pct(r.count / total))))))));
}

/**
 * @param {{histogram: object, outcomes: Array<{value, count}>|null}} stats  from engine/stats.js
 * @param {{startBankroll: number, total: number}} options
 */
export function renderDistribution(stats, options) {
  const outer = h('div', { class: 'distribution' });
  const hist = stats.histogram;
  if (!hist || hist.bins.length === 0) {
    outer.append(h('p', { class: 'empty' }, 'Keine Daten für das Diagramm.'));
    return outer;
  }
  const { startBankroll, total } = options;
  const items = stats.outcomes;
  const discrete = Array.isArray(items) && items.length > 0;

  let explanation;
  let kinds;
  let rows;
  if (discrete) {
    kinds = new Set(items.map((o) => (o.value < startBankroll ? 'loss' : o.value > startBankroll ? 'profit' : 'even')));
    rows = items.map((o) => ({ label: money(o.value), count: o.count }));
    explanation = items.length === 1
      ? `Alle ${int(total)} Läufe endeten mit demselben Kontostand: ${money(items[0].value)}.${items[0].value === 0 ? ' Mit den gewählten Ende-Bedingungen geht jeder Lauf früher oder später pleite.' : ''}`
      : `Die Läufe enden nur mit ${items.length} verschiedenen Kontoständen, deshalb ein Balken je Wert. Die Zahl über dem Balken ist die Anzahl der Läufe.`;
    if (items.length === 2 && items[0].value === 0) {
      explanation += ` Typisch für „Pleite“ plus ein Ziel: Jeder Lauf endet entweder bei 0 oder bei ${money(items[1].value)}.`;
    }
  } else {
    kinds = new Set(hist.bins.filter((b) => b.count > 0).map((b) => side(b.from, b.to, startBankroll)));
    rows = hist.bins.map((b) => ({ label: rangeText(b), count: b.count }));
    explanation = `Jeder Balken zählt die Läufe, deren Endkontostand im jeweiligen Bereich liegt (Breite ${money(hist.width)}). Hohe Balken = häufiges Ergebnis.`;
  }

  const wrap = h('div', { class: 'hist-wrap' });
  let drawnWidth = 0;
  const observer = new ResizeObserver((entries) => {
    const width = Math.round(entries[0].contentRect.width);
    if (width > 0 && Math.abs(width - drawnWidth) > 4) {
      drawnWidth = width;
      wrap.textContent = '';
      const w = Math.max(300, width);
      wrap.append(...(discrete ? drawOutcomes(items, options, w) : drawBins(hist, options, w)));
    }
  });
  observer.observe(wrap);

  outer.append(h('p', { class: 'hint' }, explanation), legend(kinds), wrap, tableView(rows, total));
  return outer;
}
