import Calc from './calc';

/**
 * Indian digit grouping (12,34,56,789.5) without relying on Intl, whose locale
 * data varies between Android devices.
 */
export function groupIN(v, maxDecimals = 0) {
  const n = Number.isFinite(v) ? v : 0;
  const neg = n < 0;
  let [int, frac = ''] = Math.abs(n).toFixed(maxDecimals).split('.');
  frac = frac.replace(/0+$/, '');
  if (int.length > 3) {
    const last3 = int.slice(-3);
    const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    int = rest + ',' + last3;
  }
  return (neg ? '-' : '') + int + (frac ? '.' + frac : '');
}

const inr = { format: (v) => (v < 0 ? '-₹' : '₹') + groupIN(Math.abs(v), 0) };
const inr2 = { format: (v) => (v < 0 ? '-₹' : '₹') + groupIN(Math.abs(v), 2) };
const plain = { format: (v) => groupIN(v, 4) };

export function money(v, precise) {
  return (precise ? inr2 : inr).format(v || 0);
}

/** Compact Indian notation: ₹12.40 L, ₹1.25 Cr. */
export function moneyShort(v) {
  const a = Math.abs(v || 0);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e7) return sign + '₹' + (a / 1e7).toFixed(2) + ' Cr';
  if (a >= 1e5) return sign + '₹' + (a / 1e5).toFixed(2) + ' L';
  return sign + inr.format(a);
}

export function number(v) {
  return plain.format(v || 0);
}

export function pct(v, digits = 2) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return (v > 0 ? '+' : '') + (v * 100).toFixed(digits) + '%';
}

export function signed(v, short) {
  const s = v > 0.5 ? '+' : v < -0.5 ? '−' : '';
  return s + (short ? moneyShort(Math.abs(v || 0)) : inr.format(Math.abs(v || 0)));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(v) {
  const d = Calc.toDate(v);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Local date as YYYY-MM-DD. */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const today = () => isoDate(new Date());
