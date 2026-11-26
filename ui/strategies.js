// Strategy store: bundled strategies (read-only) and own strategies (localStorage).
// Code is only checked and run inside a worker, never in the UI thread.
import { BUILTIN_STRATEGIES } from '../strategies/index.js';
import * as storage from './storage.js';

const CUSTOM_KEY = 'strategies';
const BUILTIN_PARAMS_KEY = 'builtinParams';
const CHECK_TIMEOUT_MS = 4000;

let items = [];
const listeners = new Set();

let checker = null;
let requestId = 0;
const pending = new Map();

function getChecker() {
  if (checker) return checker;
  checker = new Worker(new URL('../simulation.worker.js', import.meta.url), { type: 'module' });
  checker.onmessage = (event) => {
    const msg = event.data;
    const entry = pending.get(msg.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(msg.id);
    entry.resolve(msg.ok ? { ok: true, meta: msg.meta } : { ok: false, error: msg.error });
  };
  checker.onerror = (event) => {
    event.preventDefault();
    resetChecker({ message: `Worker-Fehler: ${event.message || 'unbekannt'}` });
  };
  return checker;
}

function resetChecker(error) {
  if (checker) checker.terminate();
  checker = null;
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.resolve({ ok: false, error });
  }
  pending.clear();
}

/** Loads the code in the worker and returns { ok, meta } or { ok: false, error: { message, line } }. */
export function checkCode(code) {
  return new Promise((resolve) => {
    const id = ++requestId;
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: { message: 'Zeitüberschreitung beim Laden. Enthält der Code eine Endlosschleife?', line: null } });
      resetChecker({ message: 'Prüfung abgebrochen.', line: null });
    }, CHECK_TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    getChecker().postMessage({ type: 'check', id, code });
  });
}

function notify() {
  for (const fn of listeners) fn(items);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function list() {
  return items;
}

export function get(id) {
  return items.find((s) => s.id === id) ?? null;
}

function persist() {
  const custom = items.filter((s) => !s.builtin).map((s) => ({
    id: s.id, name: s.name, code: s.code, params: s.params, updatedAt: s.updatedAt,
  }));
  storage.save(CUSTOM_KEY, custom);
  const builtinParams = {};
  for (const s of items.filter((x) => x.builtin)) {
    if (Object.keys(s.params).length > 0) builtinParams[s.id] = s.params;
  }
  storage.save(BUILTIN_PARAMS_KEY, builtinParams);
}

function applyCheck(item, result) {
  if (result.ok) {
    item.name = result.meta.name;
    item.description = result.meta.description;
    item.defaults = result.meta.params;
    item.paramLabels = result.meta.paramLabels ?? {};
    item.paramOptions = result.meta.paramOptions ?? {};
    item.error = null;
  } else {
    item.error = result.error;
    item.defaults = item.defaults ?? {};
  }
  return item;
}

/** Loads bundled strategies (fetch) and own strategies (localStorage). */
export async function init() {
  const builtinParams = storage.load(BUILTIN_PARAMS_KEY, {}) || {};
  const builtins = await Promise.all(BUILTIN_STRATEGIES.map(async (b) => {
    const id = `builtin:${b.id}`;
    const item = { id, builtin: true, file: b.file, name: b.id, description: '', code: '', params: builtinParams[id] ?? {}, defaults: {}, error: null };
    try {
      const response = await fetch(new URL(`../strategies/${b.file}`, import.meta.url));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      item.code = await response.text();
      applyCheck(item, await checkCode(item.code));
    } catch (err) {
      item.error = { message: `Datei ${b.file} konnte nicht geladen werden: ${err.message}`, line: null };
    }
    return item;
  }));

  const stored = storage.load(CUSTOM_KEY, []) || [];
  const custom = await Promise.all(stored.filter((s) => s && typeof s.code === 'string').map(async (s) => {
    const item = {
      id: s.id, builtin: false, name: s.name || 'Unbenannt', description: '', code: s.code,
      params: s.params ?? {}, defaults: {}, error: null, updatedAt: s.updatedAt,
    };
    return applyCheck(item, await checkCode(item.code));
  }));

  items = [...builtins, ...custom];
  notify();
  return items;
}

function newId() {
  return `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Saves own code. Without id (or with a bundled id) a new strategy is created.
 * @returns {Promise<{item, check}>}
 */
export async function saveCode({ id, code, params }) {
  const check = await checkCode(code);
  let item = id ? get(id) : null;
  if (!item || item.builtin) {
    item = { id: newId(), builtin: false, name: 'Unbenannt', description: '', code, params: params ?? {}, defaults: {}, error: null };
    items.push(item);
  }
  item.code = code;
  if (params) item.params = params;
  item.updatedAt = new Date().toISOString();
  applyCheck(item, check);
  persist();
  notify();
  return { item, check };
}

export function remove(id) {
  const item = get(id);
  if (!item || item.builtin) return false;
  items = items.filter((s) => s.id !== id);
  persist();
  notify();
  return true;
}

/** Stores parameter overrides for the simulation form. */
export function setParams(id, params) {
  const item = get(id);
  if (!item) return;
  item.params = params;
  persist();
}

/** Effective parameters: defaults from the code plus overrides. */
export function effectiveParams(item) {
  return { ...(item.defaults ?? {}), ...(item.params ?? {}) };
}
