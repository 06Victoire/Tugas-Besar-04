import { state } from "./state.js";
export const D = {};

export async function load() {
  const [orders, customers, targets, meta] = await Promise.all(
    ["orders", "customers", "targets", "meta"].map(n => d3.json(`data/${n}.json`)));
  Object.assign(D, { orders, customers, targets, meta });
  D.months = [...new Set(orders.map(o => o.m))].sort();
  D.partial = new Set(targets.partial_months);
  D.regions = [...new Set(customers.map(c => c.r))].sort();
  D.cats = [...new Set(orders.map(o => o.cat))].sort();
  D.genders = [...new Set(customers.map(c => c.g))].sort();
  D.years = [...new Set(D.months.map(m => m.slice(0, 4)))];
  const pm = new Map();
  orders.forEach(o => pm.set(o.p, { p: o.p, pn: o.pn, cat: o.cat }));
  D.products = [...pm.values()];
  D.catColor = Object.fromEntries(D.cats.map((c, i) => [c, `var(--c${(i % 8) + 1})`]));
}

// Mengembalikan transaksi yang lolos semua filter, kecuali dimensi di `exclude`.
// Dimensi: year, month, region, cat, gender, product  (dasar cross-filtering)
export function select(exclude = []) {
  const ex = new Set(exclude), s = state;
  const [r0, r1] = s.range || [];
  return D.orders.filter(o =>
    (ex.has("year") || s.year === "all" || o.m.startsWith(s.year)) &&
    (ex.has("month") || !s.range || (o.m >= r0 && o.m <= r1)) &&
    (ex.has("region") || !s.regions.size || s.regions.has(o.r)) &&
    (ex.has("cat") || !s.cats.size || s.cats.has(o.cat)) &&
    (ex.has("gender") || s.gender === "all" || o.g === s.gender) &&
    (ex.has("product") || !s.product || o.p === s.product));
}
export const customerBase = (exclude = []) => {
  const s = state, ex = new Set(exclude);
  return D.customers.filter(c =>
    (ex.has("region") || !s.regions.size || s.regions.has(c.r)) &&
    (ex.has("gender") || s.gender === "all" || c.g === s.gender));
};
export const visibleMonths = () => D.months.filter(m => state.year === "all" || m.startsWith(state.year));
export const selectedMonths = () => {
  const v = visibleMonths();
  return state.range ? v.filter(m => m >= state.range[0] && m <= state.range[1]) : v;
};

export function calc(rows, metric, base) {
  const n = rows.length;
  switch (metric) {
    case "revenue": return d3.sum(rows, o => o.s);
    case "orders": return n;
    case "units": return d3.sum(rows, o => o.q);
    case "aov": return n ? d3.sum(rows, o => o.s) / n : 0;
    case "active": return base ? new Set(rows.map(o => o.c)).size / base * 100 : 0;
  }
}
// Deret bulanan semua KPI untuk himpunan transaksi `rows`
export function monthly(rows, base, months) {
  const g = d3.group(rows, o => o.m);
  return months.map(m => {
    const r = g.get(m) || [];
    return { m, partial: D.partial.has(m), revenue: calc(r, "revenue"), orders: calc(r, "orders"),
      units: calc(r, "units"), aov: calc(r, "aov"), active: calc(r, "active", base) };
  });
}
// Nilai KPI untuk kartu: rata-rata bulanan pada bulan terpilih (bulan parsial diabaikan bila ada bulan penuh)
export function periodValue(series, metric) {
  const full = series.filter(d => !d.partial);
  const use = full.length ? full : series;
  if (!use.length) return 0;
  // Semua KPI memakai rata-rata nilai bulanannya, agar kartu konsisten dengan
  // baseline (rata-rata) di targets.json dan Kamus KPI. Untuk AOV ini adalah
  // rata-rata AOV bulanan, bukan rasio agregat periode.
  return d3.mean(use, d => d[metric]);
}
export function groupMetric(rows, keyFn, keys, metric, baseFn) {
  const g = d3.group(rows, keyFn);
  return keys.map(k => { const r = g.get(k) || []; return { key: k, rows: r, value: calc(r, metric, baseFn ? baseFn(k) : 0) }; });
}
export const regionBase = r => customerBase(["region"]).filter(c => c.r === r).length;
