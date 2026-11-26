// Shared chip set: edited on the settings page, used in manual play. Stored in localStorage.
import * as storage from './storage.js';
import {
  normalizeChips, addChip, removeChip, setChipActive, validateChipValue, activeChips, chipLabel,
} from './chips.js';

const KEY = 'manualChips';
let chips = normalizeChips(storage.load(KEY, null));
const listeners = new Set();

function commit(next) {
  chips = next;
  storage.save(KEY, chips);
  for (const fn of listeners) fn(chips);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** All chips, sorted by value. */
export function all() {
  return chips;
}

/** Chips offered in manual play. */
export function active() {
  return activeChips(chips);
}

/** Adds an own chip with a random casino colour. Returns an error message or null. */
export function add(value) {
  const error = validateChipValue(value, chips);
  if (error) return error;
  commit(addChip(chips, value));
  return null;
}

/** Deletes an own chip. */
export function remove(value) {
  commit(removeChip(chips, value));
}

/** Switches a chip on or off. Returns an error message or null. */
export function setActive(value, on) {
  const { chips: next, error } = setChipActive(chips, value, on);
  if (error) return error;
  commit(next);
  return null;
}

export { chipLabel };
