// Tabs inside a card. Panels are rendered on first open, so heavy content (charts, replays)
// only runs when the user looks at it. Arrow keys move between tabs.
import { h } from './dom.js';
import * as storage from './storage.js';

let counter = 0;

/**
 * @param {Array<{id: string, label: string, render: (panel: HTMLElement) => void}>} tabs
 * @param {{storageKey?: string, initial?: string}} [options]
 * @returns {{el: HTMLElement, select: (id: string) => void}}
 */
export function createTabs(tabs, { storageKey, initial } = {}) {
  const prefix = `tabs-${++counter}`;
  const list = h('div', { class: 'tab-list', role: 'tablist' });
  const wrap = h('div', { class: 'tabs-wrap' }, list);
  const items = tabs.map((t) => {
    const button = h('button', {
      type: 'button', role: 'tab', id: `${prefix}-${t.id}-tab`, 'aria-controls': `${prefix}-${t.id}`, 'aria-selected': 'false', tabindex: '-1',
    }, t.label);
    const panel = h('div', { role: 'tabpanel', id: `${prefix}-${t.id}`, 'aria-labelledby': `${prefix}-${t.id}-tab`, class: 'tab-content', hidden: true });
    list.append(button);
    wrap.append(panel);
    return { ...t, button, panel, rendered: false };
  });

  function select(id, { focus = false } = {}) {
    const target = items.find((t) => t.id === id) ?? items[0];
    for (const t of items) {
      const on = t === target;
      t.button.setAttribute('aria-selected', String(on));
      t.button.tabIndex = on ? 0 : -1;
      t.panel.hidden = !on;
    }
    if (!target.rendered) {
      target.rendered = true;
      target.render(target.panel);
    }
    if (focus) target.button.focus();
    if (storageKey) storage.save(storageKey, target.id);
  }

  items.forEach((t, i) => {
    t.button.addEventListener('click', () => select(t.id));
    t.button.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) {
        e.preventDefault();
        select(items[(i + step + items.length) % items.length].id, { focus: true });
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        select(items[e.key === 'Home' ? 0 : items.length - 1].id, { focus: true });
      }
    });
  });

  const saved = storageKey ? storage.load(storageKey, null) : null;
  select(initial ?? saved ?? items[0].id);
  return { el: wrap, select };
}
