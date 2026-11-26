// CSV export of history and run summary. The format is fixed in docs/EXPORT.md.
// Standard CSV: comma, decimal point, UTF-8 without BOM, line end "\n", RFC 4180 quoting.

export const CSV_VERSION = '1.0';

export const HISTORY_COLUMNS = Object.freeze([
  'session_id', 'mode', 'run', 'seed', 'spin', 'bet_type', 'bet_fields', 'bet_amount',
  'result_number', 'result_color', 'payout', 'bankroll', 'forced',
]);

export const SUMMARY_COLUMNS = Object.freeze([
  'session_id', 'run', 'seed', 'spins_played', 'final_bankroll', 'max_drawdown', 'end_reason', 'forced_spins',
]);

/** Number without exponent and with at most two decimals. */
export function formatNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return '0';
  if (Number.isInteger(rounded)) return rounded.toFixed(0);
  return String(Number(rounded.toFixed(2)));
}

function toText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return formatNumber(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

/** Quotes a value according to RFC 4180 if it contains comma, quote or line break. */
export function escapeField(value) {
  const text = toText(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Builds CSV text. `rows` are arrays in column order. Every line ends with "\n". */
export function toCsv(columns, rows) {
  let out = `${columns.map(escapeField).join(',')}\n`;
  for (const row of rows) out += `${row.map(escapeField).join(',')}\n`;
  return out;
}

function fieldsText(fields) {
  return Array.isArray(fields) ? fields.join(';') : toText(fields);
}

/**
 * History rows: one row per bet. A spin without bets gets one row with empty bet columns.
 * @param {string} sessionId
 * @param {Array<{run, seed, mode, spins: Array<{spin, number, color, forced, bankroll, bets}>}>} logs
 */
export function historyRows(sessionId, logs) {
  const rows = [];
  for (const log of logs) {
    for (const s of log.spins) {
      const base = (bet) => [
        sessionId,
        log.mode,
        log.run,
        log.seed,
        s.spin,
        bet ? bet.type : '',
        bet ? fieldsText(bet.fields) : '',
        bet ? bet.amount : '',
        s.number,
        s.color,
        bet ? bet.payout : '',
        s.bankroll,
        s.forced === true,
      ];
      if (s.bets.length === 0) rows.push(base(null));
      else for (const bet of s.bets) rows.push(base(bet));
    }
  }
  return rows;
}

export function historyCsv(sessionId, logs) {
  return toCsv(HISTORY_COLUMNS, historyRows(sessionId, logs));
}

/**
 * Summary rows: one row per run.
 * @param {Array<{run, seed, spinsPlayed, finalBankroll, maxDrawdown, endReason, forcedSpins}>} runs
 */
export function summaryRows(sessionId, runs) {
  return runs.map((r) => [
    sessionId, r.run, r.seed, r.spinsPlayed, r.finalBankroll, r.maxDrawdown, r.endReason, r.forcedSpins,
  ]);
}

export function summaryCsv(sessionId, runs) {
  return toCsv(SUMMARY_COLUMNS, summaryRows(sessionId, runs));
}

/** File name, e.g. session-2026-11-26-12345-verlauf.csv */
export function csvFileName(kind, date, seed) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `session-${day}-${seed}-${kind}.csv`;
}
