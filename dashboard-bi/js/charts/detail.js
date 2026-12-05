import { state, set, toggle, isSegmented } from "../state.js";
import { D, select, customerBase, monthly, visibleMonths, calc, groupMetric, regionBase } from "../data.js";
import { METRICS, METRIC_KEYS } from "../metrics.js";
import { fInt, fMonth, fMonthShort, fCompact, fD1, fPct } from "../format.js";
import { mount, tip, tipHtml } from "../viz.js";

export function renderHeat() {
  const card = document.getElementById("c-heat"), el = card.querySelector(".chart"), k = state.metric, M = METRICS[k];
  el.replaceChildren();
  const months = visibleMonths(), rows = select(["region", "month"]);
  const cells = [];
  D.regions.forEach(r => {
    const rr = rows.filter(o => o.r === r), base = regionBase(r), g = d3.group(rr, o => o.m);
    months.forEach(m => cells.push({ r, m, v: calc(g.get(m) || [], k, base), n: (g.get(m) || []).length }));
  });
  const nz = cells.filter(c => c.n > 0);
  if (!nz.length) { card.querySelector("h2").textContent = "Tidak ada data pada filter ini"; return; }
  const hi = d3.greatest(nz, d => d.v), lo = d3.least(nz, d => d.v);
  card.querySelector("h2").textContent = `${M.short} tertinggi di ${hi.r} pada ${fMonth(hi.m)} (${M.fmtC(hi.v)}); terendah di ${lo.r} pada ${fMonth(lo.m)} (${M.fmtC(lo.v)})`;
  const colorFor = d3.scaleQuantize([d3.min(nz, d => d.v), d3.max(nz, d => d.v)], [1, 2, 3, 4, 5]);
  const lg = d3.select(el).append("div").attr("class", "legend").style("align-items", "center");
  lg.html(`<span>${M.fmtC(d3.min(nz, d => d.v))}</span>` + [1, 2, 3, 4, 5].map(i => `<i style="background:var(--h${i})"></i>`).join("") + `<span>${M.fmtC(d3.max(nz, d => d.v))}</span><span>&nbsp;Sel kosong = tidak ada transaksi</span>`);
  const holder = d3.select(el).append("div").style("height", "calc(100% - 30px)").node();
  const { svg, g, iw, ih } = mount(holder, { t: 4, r: 6, b: 26, l: 70 });
  const x = d3.scaleBand(months, [0, iw]).padding(.08), y = d3.scaleBand(D.regions, [0, ih]).padding(.12);
  const every = iw < 520 ? 6 : iw < 800 ? 3 : 2;
  g.append("g").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).tickValues(months.filter((_, i) => i % every === 0)).tickFormat(fMonthShort).tickSize(0).tickPadding(6)).call(s => s.select(".domain").remove());
  g.append("g").call(d3.axisLeft(y).tickSize(0).tickPadding(8)).call(s => s.select(".domain").remove()).selectAll("text").style("fill", "var(--text)");
  g.selectAll("rect").data(cells).join("rect").attr("x", d => x(d.m)).attr("y", d => y(d.r)).attr("width", x.bandwidth()).attr("height", y.bandwidth()).attr("rx", 3)
    .attr("fill", d => d.n ? `var(--h${colorFor(d.v)})` : "var(--h0)").attr("class", "mark")
    .attr("stroke", d => state.regions.has(d.r) && state.range && d.m >= state.range[0] && d.m <= state.range[1] ? "var(--text)" : "none").attr("stroke-width", 2)
    .on("mousemove", (e, d) => tip.show(tipHtml(`${d.r} · ${fMonth(d.m)}`, d.n ? `${M.short}: ${M.fmt(d.v)}` : "Tidak ada transaksi", `${d.n} transaksi`, D.partial.has(d.m) ? "Bulan parsial" : ""), e))
    .on("mouseleave", tip.hide).on("click", (e, d) => { tip.hide(); set({ regions: new Set([d.r]), range: [d.m, d.m], view: "detail" }); });
}

const arrow = (v, t) => v >= t ? "▲" : "▼";
export function renderMonthTable() {
  const wrap = document.getElementById("mtable"), months = visibleMonths(), seg = isSegmented();
  let data = monthly(select(["month"]), customerBase().length, months);
  const { key, dir } = state.msort;
  data = d3.sort(data, (a, b) => dir * d3.ascending(a[key], b[key]));
  const hdr = [["m", "Bulan"], ...METRIC_KEYS.map(k => [k, METRICS[k].short])];
  const inRange = m => !state.range || (m >= state.range[0] && m <= state.range[1]);
  wrap.innerHTML = `<table><thead><tr>${hdr.map(([k, l], i) => `<th class="${i ? "" : "l"}" aria-sort="${state.msort.key === k ? (dir > 0 ? "ascending" : "descending") : "none"}"><button data-k="${k}" type="button">${l}${state.msort.key === k ? (dir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead>
  <tbody>${data.map(d => `<tr style="${inRange(d.m) ? "" : "opacity:.45"}"><td class="l">${fMonth(d.m)}${d.partial ? " <small>(parsial)</small>" : ""}</td>${METRIC_KEYS.map(k => {
    const t = D.targets.kpis[k].target, cls = seg || d.partial ? "" : d[k] >= t ? "good" : "bad";
    return `<td class="${cls}">${cls ? arrow(d[k], t) + " " : ""}${METRICS[k].fmt(d[k])}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
  wrap.querySelectorAll("button").forEach(b => b.onclick = () => {
    const k = b.dataset.k; set({ msort: { key: k, dir: state.msort.key === k ? -state.msort.dir : (k === "m" ? 1 : -1) } });
  });
  document.getElementById("mtable-note").textContent = seg
    ? "Target P75 hanya berlaku untuk total perusahaan, jadi penanda target disembunyikan saat filter segmen aktif."
    : "▲ memenuhi atau melampaui target P75; ▼ di bawah target. Bulan parsial tidak dibandingkan. Baris pudar = di luar periode terpilih.";
}

export function renderTxTable() {
  const wrap = document.getElementById("ttable"), q = state.search.trim().toLowerCase();
  let rows = select([]);
  if (q) rows = rows.filter(o => [o.id, o.pn, o.r, o.cat, o.sup, o.c].some(v => String(v).toLowerCase().includes(q)));
  const { key, dir } = state.sort;
  rows = d3.sort(rows, (a, b) => dir * d3.ascending(a[key], b[key]));
  const cols = [["id", "ID Order", "l"], ["d", "Tanggal", "l"], ["r", "Wilayah", "l"], ["cat", "Kategori", "l"], ["pn", "Produk", "l"], ["sup", "Pemasok", "l"], ["q", "Qty", ""], ["s", "Total penjualan", ""]];
  wrap.innerHTML = `<table><thead><tr>${cols.map(([k, l, c]) => `<th class="${c}" aria-sort="${key === k ? (dir > 0 ? "ascending" : "descending") : "none"}"><button data-k="${k}" type="button">${l}${key === k ? (dir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead>
  <tbody>${rows.slice(0, state.limit).map(o => `<tr><td class="l">${o.id}</td><td class="l">${o.d}</td><td class="l">${o.r}</td><td class="l">${o.cat}</td><td class="l">${o.pn}</td><td class="l">${o.sup}</td><td>${o.q}</td><td>${fInt(o.s)}</td></tr>`).join("")}</tbody></table>`;
  wrap.querySelectorAll("button").forEach(b => b.onclick = () => { const k = b.dataset.k; set({ sort: { key: k, dir: state.sort.key === k ? -state.sort.dir : (["s", "q"].includes(k) ? -1 : 1) } }); });
  document.getElementById("ttable-count").textContent = `Menampilkan ${Math.min(state.limit, rows.length)} dari ${fInt(rows.length)} transaksi`;
  document.getElementById("more").hidden = rows.length <= state.limit;
}

export function renderDict() {
  const t = D.targets;
  document.getElementById("dict").innerHTML = `<table class="dict"><thead><tr><th class="l">KPI</th><th class="l">Jenis</th><th class="l">Definisi</th><th class="l">Rumus</th><th class="l">Sumber</th><th class="l">Dimensi</th><th class="l">Baseline</th><th class="l">Target (P75)</th></tr></thead><tbody>${
    METRIC_KEYS.map(k => { const M = METRICS[k]; return `<tr><td><b>${M.label}</b></td><td>${M.type}</td><td>${M.def}</td><td>${M.formula}</td><td>${M.src}</td><td>${M.dims}</td><td>${M.fmt(t.kpis[k].median)}</td><td>${M.fmt(t.kpis[k].target)}</td></tr>`; }).join("")}</tbody></table>
    <p class="note" style="padding:0 10px">Target ditetapkan dengan metode M3 (persentil ke-75 distribusi bulanan) pada ${fMonth(t.baseline_period[0])} – ${fMonth(t.baseline_period[1])} (${t.baseline_months} bulan penuh). Kolom Baseline di sini mengikuti C3 dokumen Tugas 1, yaitu median bulanan; rata-rata bulanannya adalah Pendapatan ${METRICS.revenue.fmt(t.kpis.revenue.baseline)}, Transaksi ${METRICS.orders.fmt(t.kpis.orders.baseline)}, AOV ${METRICS.aov.fmt(t.kpis.aov.baseline)}, Unit ${METRICS.units.fmt(t.kpis.units.baseline)}, Aktif ${METRICS.active.fmt(t.kpis.active.baseline)}. Dihitung otomatis oleh etl/etl.py.</p>`;
}
