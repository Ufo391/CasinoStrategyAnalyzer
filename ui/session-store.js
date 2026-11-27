// Saved simulation sessions (IndexedDB): configuration, strategy code, continued sections per run and,
// if not too large, the complete result. Used by "Laden" in the comparison list (see docs/SIMULATION.md).
// localStorage is too small for typed arrays of many runs; IndexedDB stores them as they are.

const DB_NAME = 'casino-sim';
const STORE = 'sessions';
const VERSION = 1;
/** Results with more runs are not stored; loading such a session simulates it again (same seed, same result). */
export const MAX_STORED_RUNS = 200_000;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Der Browser hat keinen IndexedDB-Speicher.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Speicher konnte nicht geöffnet werden.'));
    req.onblocked = () => reject(new Error('Speicher ist blockiert (Seite in einem anderen Tab offen?).'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

function request(mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error ?? new Error('Speicherfehler'));
    tx.onabort = () => reject(tx.error ?? new Error('Speichern abgebrochen (Speicher voll?)'));
  }));
}

/**
 * Record of a session. `result` holds runs (typed arrays), logs, stats, totals, or null for very large sessions.
 * @param {object} session result object of the simulation tab
 */
export function toRecord(session) {
  const storeResult = session.runs.finals.length <= MAX_STORED_RUNS;
  return {
    id: session.sessionId,
    savedAt: new Date().toISOString(),
    startedAt: session.startedAt instanceof Date ? session.startedAt.toISOString() : session.startedAt,
    config: session.config,
    code: session.code,
    strategyId: session.strategyId,
    strategyName: session.strategyName,
    strategy: session.strategy ?? null,
    continuations: session.continuations ?? 0,
    segments: session.runs.segments ?? null,
    result: storeResult ? {
      runs: session.runs,
      logs: session.logs,
      logTruncated: session.logTruncated,
      totalSpins: session.totalSpins,
      durationMs: session.durationMs,
      stats: session.stats,
    } : null,
  };
}

export function saveSession(session) {
  return request('readwrite', (s) => s.put(toRecord(session)));
}

export function loadSession(id) {
  return request('readonly', (s) => s.get(id)).then((r) => r ?? null);
}

export function deleteSession(id) {
  return request('readwrite', (s) => s.delete(id));
}

/** Removes all sessions whose id is not in `keep`. */
export function pruneSessions(keep) {
  const ids = new Set(keep);
  return request('readonly', (s) => s.getAllKeys()).then((keys) => Promise.all(
    keys.filter((k) => !ids.has(k)).map((k) => deleteSession(k)),
  ));
}

export function clearSessions() {
  return request('readwrite', (s) => s.clear());
}
