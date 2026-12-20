// Small, dependency-free helpers shared by the data layer and the UI.

/** Deterministic PRNG (mulberry32) so the synthetic dataset is reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randn(rand) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rand();
  while (v === 0) v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function lognormal(rand, sigma) {
  // median 1, multiplicative noise
  return Math.exp(randn(rand) * sigma);
}

export function poisson(rand, lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rand();
  } while (p > L && k < 200);
  return k - 1;
}

export function pickWeighted(rand, pairs) {
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const round = (x, d = 0) => {
  const f = 10 ** d;
  return Math.round(x * f) / f;
};
export const sigmoid = (z) => 1 / (1 + Math.exp(-z));
export const sum = (arr, fn = (x) => x) => arr.reduce((s, x) => s + fn(x), 0);
export const mean = (arr, fn = (x) => x) => (arr.length ? sum(arr, fn) / arr.length : 0);

export function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// ---------- dates (ISO yyyy-mm-dd, timezone-safe) ----------
export function toISO(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setUTCDate(d.getUTCDate() + Math.round(n));
  return toISO(d);
}
export function diffDays(aISO, bISO) {
  return Math.round((parseISO(aISO) - parseISO(bISO)) / 86400000);
}
export function todayISO() {
  const now = new Date();
  return toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}
/** Later of two ISO dates. */
export const laterOf = (a, b) => (!a ? b : !b ? a : a > b ? a : b);
export const monthKey = (iso) => iso.slice(0, 7);

// ---------- formatting ----------
export function rp(n) {
  if (n == null || Number.isNaN(n)) return '—';
  return (n < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');
}
/** Rupiah in millions, e.g. "Rp415.8 mn" */
export function rpMn(n, digits = 1) {
  if (n == null || Number.isNaN(n)) return '—';
  const v = Math.abs(n / 1e6);
  const neg = n < 0 && v.toFixed(digits) !== (0).toFixed(digits);
  return (neg ? '−' : '') + 'Rp' + v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + ' mn';
}
export function pct(x, digits = 0) {
  if (x == null || Number.isNaN(x)) return '—';
  return (x * 100).toFixed(digits) + '%';
}
export function num(x, digits = 0) {
  if (x == null || Number.isNaN(x)) return '—';
  return Number(x).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export function fmtDate(iso) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export function fmtMonth(key) {
  const d = parseISO(key + '-01');
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}
export function uid(prefix = 'ID') {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;
}
