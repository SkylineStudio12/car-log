// Number and date formatting: comma decimal separator, dot grouping, dd.mm.yyyy
// (Romanian conventions, kept with the English UI).
// Units are joined with a no-break space so values never wrap mid-number.
export const NBSP = '\u00a0';
const nf = new Map();
function numberFormat(min, max) {
  const k = min + ':' + max;
  if (!nf.has(k)) nf.set(k, new Intl.NumberFormat('ro-RO', { minimumFractionDigits: min, maximumFractionDigits: max }));
  return nf.get(k);
}

export function formatNumber(n, decimals = 0, minDecimals = decimals) {
  if (n == null || Number.isNaN(n)) return '–';
  return numberFormat(minDecimals, decimals).format(n);
}

export const formatKm = (n) => (n == null ? '–' : `${formatNumber(Math.round(n))}${NBSP}km`);
export const formatLiters = (n) => (n == null ? '–' : `${formatNumber(n, 2)}${NBSP}L`);
export const formatConsumption = (n) => (n == null ? '–' : `${formatNumber(n, 2, 2)}${NBSP}L/100${NBSP}km`);
export const formatUnitPrice = (n, currency = 'RON') =>
  n == null ? '–' : `${formatNumber(n, 3, 2)}${NBSP}${currencyLabel(currency)}/L`;

export function currencyLabel(c) {
  return c;
}

export function formatMoney(n, currency = 'RON', decimals = 2) {
  if (n == null || Number.isNaN(n)) return '–';
  return `${formatNumber(n, decimals, decimals)}${NBSP}${currencyLabel(currency)}`;
}

const pad = (n) => String(n).padStart(2, '0');

/** dd.mm.yyyy in the device's local time. */
export function formatDate(iso) {
  if (!iso) return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function formatTime(iso) {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const formatDateTime = (iso) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : '–');

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (m) => MONTHS[m];
export const monthShort = (m) => MONTHS_SHORT[m];

/** "November 2026" from "2026-11". */
export function formatMonthKey(key) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Local Date -> ISO 8601 with the local offset, e.g. 2026-11-28T09:30:00+02:00. */
export function toIsoLocal(date = new Date()) {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

/** ISO -> value for <input type="datetime-local"> (local time). */
export function toInputDateTime(iso) {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> value -> ISO with offset. */
export function fromInputDateTime(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : toIsoLocal(d);
}

export const toInputDate = (iso) => (iso ? toInputDateTime(iso).slice(0, 10) : '');
export const fromInputDate = (v) => (v ? fromInputDateTime(v + 'T00:00') : null);

/**
 * Parses user input with comma or dot decimals ("53,25", "1.234,5", "5.89").
 * Returns null for empty or invalid input.
 */
export function parseDecimal(input) {
  if (input == null) return null;
  let s = String(input).trim().replace(/\s/g, '');
  if (!s) return null;
  // A comma means comma-decimal input: dots are grouping. Without a comma, a dot is
  // the decimal separator ("5.89" from an English keyboard).
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Number -> editable string with a comma decimal separator, no grouping. */
export function toInputNumber(n, decimals = 3) {
  if (n == null) return '';
  return String(Math.round(n * 10 ** decimals) / 10 ** decimals).replace('.', ',');
}
