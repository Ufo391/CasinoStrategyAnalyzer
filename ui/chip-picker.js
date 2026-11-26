// Chip picker for manual play: button with the current chip, opens a list of the active chips
// (opens upwards, the bar sits at the bottom). Chips are edited on the settings page.
import { h, svg } from './dom.js';
import { chipLabel, isLightColor } from './chips.js';

export function chipDot(chip, size = '') {
  return h('span', {
    class: `chip-dot${isLightColor(chip.color) ? ' light' : ''}${size ? ` ${size}` : ''}`,
    style: `--chip:${chip.color}`,
    'aria-hidden': 'true',
  }, chipLabel(chip.value));
}

/**
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {() => Array<{value, color}>} options.getChips   chips to offer (the active ones)
 * @param {() => number} options.getSelected
 * @param {(value: number) => void} options.onSelect
 */
export function createChipPicker({ container, getChips, getSelected, onSelect }) {
  const listId = `chip-list-${Math.random().toString(36).slice(2, 7)}`;
  const button = h('button', {
    type: 'button', class: 'chip-current', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': listId,
  });
  const list = h('ul', { class: 'chip-options', role: 'listbox', id: listId, 'aria-label': 'Jetons' });
  const menu = h('div', { class: 'chip-menu', hidden: true },
    list,
    h('a', { class: 'chip-edit-link', href: '#einstellungen', onclick: () => close() }, 'Jetons bearbeiten (Einstellungen)'));
  container.classList.add('chip-picker');
  container.append(button, menu);

  const isOpen = () => !menu.hidden;

  function close({ focus = false } = {}) {
    if (!isOpen()) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  }

  function options() {
    return [...list.querySelectorAll('[role="option"]')];
  }

  function open() {
    render();
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const selected = options().find((o) => o.getAttribute('aria-selected') === 'true') ?? options()[0];
    if (selected) {
      selected.focus();
      selected.scrollIntoView({ block: 'nearest' });
    }
  }

  function render() {
    const chips = getChips();
    const selectedValue = getSelected();
    const current = chips.find((c) => c.value === selectedValue) ?? chips[0];
    button.replaceChildren(
      chipDot(current),
      h('span', { class: 'chip-current-label' }, 'Jeton'),
      svg('svg', { viewBox: '0 0 24 24', class: 'caret', 'aria-hidden': 'true' },
        svg('path', { d: 'M7 14l5-5 5 5', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })),
    );
    button.setAttribute('aria-label', `Jeton wählen, aktuell ${chipLabel(current.value)}`);
    button.title = `Jeton ${chipLabel(current.value)} – zum Wechseln tippen`;

    list.replaceChildren(...chips.map((chip) => {
      const item = h('li', {
        role: 'option', tabindex: '-1', 'aria-selected': String(chip.value === current.value), 'data-value': String(chip.value),
      }, chipDot(chip, 'small'), h('span', { class: 'chip-option-label' }, chipLabel(chip.value)));
      item.addEventListener('click', () => {
        onSelect(chip.value);
        render();
        close({ focus: true });
      });
      return item;
    }));
  }

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  button.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      open();
    }
  });
  list.addEventListener('keydown', (e) => {
    const items = options();
    const index = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && index >= 0) {
      e.preventDefault();
      items[index].click();
    }
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close({ focus: true });
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !container.contains(e.target)) close();
  });

  render();
  return { render, close };
}
