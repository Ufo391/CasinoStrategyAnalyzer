// Chip picker: button with the current chip, opens a list of all chips (opens upwards, the bar sits at the bottom).
// Own chips can be added (random casino colour) and deleted.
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
 * @param {() => Array<{value, color, builtin}>} options.getChips
 * @param {() => number} options.getSelected
 * @param {(value: number) => void} options.onSelect
 * @param {(value: number) => string|null} options.onAdd     returns an error message or null
 * @param {(value: number) => void} options.onRemove
 */
export function createChipPicker({ container, getChips, getSelected, onSelect, onAdd, onRemove }) {
  const listId = `chip-list-${Math.random().toString(36).slice(2, 7)}`;
  const button = h('button', {
    type: 'button', class: 'chip-current', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': listId,
  });
  const list = h('ul', { class: 'chip-options', role: 'listbox', id: listId, 'aria-label': 'Jetons' });
  const input = h('input', {
    type: 'number', min: '0.01', step: 'any', inputmode: 'decimal', placeholder: 'Wert', 'aria-label': 'Wert des neuen Jetons',
  });
  const error = h('p', { class: 'field-error' });
  const form = h('form', { class: 'chip-add' },
    input, h('button', { type: 'submit', class: 'btn small' }, 'Jeton hinzufügen'));
  const menu = h('div', { class: 'chip-menu', hidden: true },
    list, form, error, h('p', { class: 'hint' }, 'Neue Jetons bekommen eine zufällige Casino-Farbe.'));
  container.classList.add('chip-picker');
  container.append(button, menu);

  const isOpen = () => !menu.hidden;

  function close({ focus = false } = {}) {
    if (!isOpen()) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    error.textContent = '';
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
      const selected = chip.value === current.value;
      const item = h('li', {
        role: 'option', tabindex: '-1', 'aria-selected': String(selected), 'data-value': String(chip.value),
      }, chipDot(chip, 'small'), h('span', { class: 'chip-option-label' }, chipLabel(chip.value)),
      chip.builtin ? null : h('button', {
        type: 'button', class: 'chip-del', 'aria-label': `Jeton ${chipLabel(chip.value)} löschen`, title: 'Jeton löschen',
        onclick: (e) => {
          e.stopPropagation();
          onRemove(chip.value);
          render();
          (options()[0])?.focus();
        },
      }, '×'));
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
      const next = items[Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      next?.focus();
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
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = Number(String(input.value).replace(',', '.'));
    const message = onAdd(value);
    if (message) {
      error.textContent = message;
      return;
    }
    input.value = '';
    onSelect(value);
    render();
    close({ focus: true });
  });
  document.addEventListener('pointerdown', (e) => {
    if (isOpen() && !container.contains(e.target)) close();
  });

  render();
  return { render, close };
}
