// App settings (sounds, music), stored in localStorage.
import * as storage from './storage.js';

const KEY = 'settings';
const DEFAULTS = Object.freeze({
  soundEnabled: true,
  soundVolume: 0.5,
  musicUrl: '',
  musicVolume: 40,
  musicShowVideo: false,
  musicResume: true,
  musicWasPlaying: false,
});

let current = { ...DEFAULTS, ...(storage.load(KEY, {}) || {}) };
const listeners = new Set();

export function get() {
  return current;
}

export function set(patch) {
  current = { ...current, ...patch };
  storage.save(KEY, current);
  for (const fn of listeners) fn(current, patch);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
