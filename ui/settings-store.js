// App settings (sounds, music, debug), stored in localStorage.
import * as storage from './storage.js';

const KEY = 'settings';
const DEFAULTS = Object.freeze({
  soundEnabled: true,
  soundVolume: 0.5,
  musicUrl: '', // Link des aktiven Titels (für das Weiterspielen nach dem Neuladen)
  musicTracks: [], // gespeicherte Links: [{ id, url, name }]
  musicActive: null, // id des aktiven Titels
  musicVolume: 40,
  musicShowVideo: false,
  musicResume: true,
  musicWasPlaying: false,
  debugEnabled: false, // Debug-Funktionen (Ergebnisse vorgeben) sichtbar und wirksam
});

let current = { ...DEFAULTS, ...(storage.load(KEY, {}) || {}) };
// Vor Version 0.5 gab es nur einen Link: als ersten Titel der Liste übernehmen.
if (current.musicUrl && (!Array.isArray(current.musicTracks) || current.musicTracks.length === 0)) {
  current.musicTracks = [{ id: 't1', url: current.musicUrl, name: '' }];
  current.musicActive = 't1';
}
if (!Array.isArray(current.musicTracks)) current.musicTracks = [];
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
