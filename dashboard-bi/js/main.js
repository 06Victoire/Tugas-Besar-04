import { state, set, toggle, reset, subscribe } from "./state.js";
import { D, load } from "./data.js";
import { fMonth } from "./format.js";
import { buildKpiCards, updateKpiCards, renderTrend } from "./charts/trend.js";
import { renderRegion, renderDrill, renderStack } from "./charts/bars.js";
import { renderHist, renderScatter } from "./charts/dist.js";
import { renderHeat, renderMonthTable, renderTxTable, renderDict } from "./charts/detail.js";

const $ = s => document.querySelector(s);
const VIEWS = { overview: [renderTrend], analytic: [renderRegion, renderDrill, renderStack, renderHist, renderScatter],
  detail: [renderHeat, renderMonthTable, renderTxTable, renderDict] };

function buildFilters() {
  $("#f-year").innerHTML = `<option value="all">Semua tahun</option>` + D.years.map(y => `<option>${y}</option>`).join("");
  $("#f-year").onchange = e => set({ year: e.target.value, range: null });
  const chips = (id, list, name) => {
    const root = $(id);
    list.forEach(v => { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = v; b.dataset.v = v;
      b.onclick = () => toggle(name, v); root.appendChild(b); });
  };
  chips("#f-region", D.regions, "regions"); chips("#f-cat", D.cats, "cats");
  if (D.meta.has_gender) { $("#f-gender").innerHTML = `<option value="all">Semua</option>` + D.genders.map(g => `<option>${g}</option>`).join(""); $("#f-gender").onchange = e => set({ gender: e.target.value }); }
  else $("#f-gender-wrap").hidden = true;
  $("#reset").onclick = reset;
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => set({ view: b.dataset.view }));
  $("#q").oninput = e => set({ search: e.target.value, limit: 25 });
  $("#more").onclick = () => set({ limit: state.limit + 50 });
  $("#theme").onclick = () => { const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; r.dataset.theme = dark ? "light" : "dark"; };
}

function syncFilterUi() {
  $("#f-year").value = state.year; if (D.meta.has_gender) $("#f-gender").value = state.gender;
  document.querySelectorAll("#f-region .chip").forEach(b => b.setAttribute("aria-pressed", state.regions.has(b.dataset.v)));
  document.querySelectorAll("#f-cat .chip").forEach(b => b.setAttribute("aria-pressed", state.cats.has(b.dataset.v)));
  document.querySelectorAll(".tabs button").forEach(b => { const on = b.dataset.view === state.view; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  Object.keys(VIEWS).forEach(v => $("#view-" + v).hidden = v !== state.view);
  const pills = [];
  if (state.range) pills.push(`Periode: ${fMonth(state.range[0])}${state.range[0] === state.range[1] ? "" : " – " + fMonth(state.range[1])}`);
  if (state.product) pills.push(`Produk: ${D.products.find(p => p.p === state.product)?.pn}`);
  $("#active-row").innerHTML = pills.length ? pills.map(p => `<span class="pill">${p}</span>`).join("") : "Tidak ada filter tambahan dari grafik.";
}

function renderAll() {
  const focusKey = document.activeElement?.dataset?.key;
  syncFilterUi();
  if (state.view === "overview") updateKpiCards();
  VIEWS[state.view].forEach(fn => fn());
  if (focusKey) document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

(async function init() {
  await load();
  $("#period-label").textContent = `Data ${fMonth(D.meta.date_min.slice(0, 7))} – ${fMonth(D.meta.date_max.slice(0, 7))}`;
  $("#sample-banner").hidden = !D.meta.synthetic;
  buildFilters(); buildKpiCards();
  subscribe(renderAll); renderAll();
  let t; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(renderAll, 120); }).observe($("main"));
})();
