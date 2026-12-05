// State tunggal: semua grafik, filter, dan tabel membaca dan menulis objek ini.
const listeners = new Set();
const fresh = () => ({
  view: "overview", metric: "revenue",
  year: "all", gender: "all", regions: new Set(), cats: new Set(), product: null,
  range: null,            // [bulanAwal, bulanAkhir] hasil brushing, mis. ["2023-01","2023-06"]
  search: "", sort: { key: "d", dir: -1 }, limit: 25, msort: { key: "m", dir: 1 },
});
export const state = fresh();
let queued = false;
function emit() {
  if (queued) return; queued = true;
  requestAnimationFrame(() => { queued = false; listeners.forEach(fn => fn(state)); });
}
export const subscribe = fn => listeners.add(fn);
export function set(patch) { Object.assign(state, patch); emit(); }
export function toggle(name, v) {
  const s = new Set(state[name]); s.has(v) ? s.delete(v) : s.add(v);
  state[name] = s;
  if (name === "cats" && state.product) state.product = null;
  emit();
}
export function reset() {
  const keep = { view: state.view, metric: state.metric };
  Object.assign(state, fresh(), keep); emit();
}
export const isSegmented = () =>
  state.regions.size > 0 || state.cats.size > 0 || state.gender !== "all" || !!state.product;
