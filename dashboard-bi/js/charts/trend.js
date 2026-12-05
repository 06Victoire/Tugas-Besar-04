import { state, set, isSegmented } from "../state.js";
import { D, select, customerBase, monthly, visibleMonths, selectedMonths, periodValue } from "../data.js";
import { METRICS, METRIC_KEYS } from "../metrics.js";
import { fMonth, fMonthShort, fPct } from "../format.js";
import { mount, tip, tipHtml, yGrid } from "../viz.js";

export function buildKpiCards() {
  const root = document.getElementById("kpis");
  root.innerHTML = METRIC_KEYS.map(k => `
    <button class="kpi" type="button" data-metric="${k}" aria-pressed="false">
      <span class="lab"><span>${METRICS[k].label}</span><span class="tag">${METRICS[k].type}</span></span>
      <span class="val"></span><span class="per">rata-rata per bulan</span>
      <span class="st"></span><svg aria-hidden="true"></svg></button>`).join("");
  root.querySelectorAll(".kpi").forEach(b => b.addEventListener("click", () => set({ metric: b.dataset.metric })));
  const seg = document.getElementById("metric-seg");
  seg.innerHTML = METRIC_KEYS.map(k => `<button type="button" data-metric="${k}" aria-pressed="false">${METRICS[k].short}</button>`).join("");
  seg.querySelectorAll("button").forEach(b => b.addEventListener("click", () => set({ metric: b.dataset.metric })));
}

export function updateKpiCards() {
  const all = visibleMonths(), sel = new Set(selectedMonths());
  const baseSeg = customerBase().length, baseAll = D.customers.length;
  const seriesSeg = monthly(select(["month"]), baseSeg, all);
  const rowsCo = D.orders.filter(o => all.includes(o.m));
  const seriesCo = monthly(rowsCo, baseAll, all);
  const seg = isSegmented();
  METRIC_KEYS.forEach(k => {
    const M = METRICS[k], el = document.querySelector(`.kpi[data-metric="${k}"]`);
    el.setAttribute("aria-pressed", state.metric === k);
    const mine = seriesSeg.filter(d => sel.has(d.m)), co = seriesCo.filter(d => sel.has(d.m));
    const v = periodValue(mine, k);
    el.querySelector(".val").textContent = M.fmt(v);
    const st = el.querySelector(".st"); st.className = "st";
    const tgt = D.targets.kpis[k].target;
    if (!seg) {
      const diff = (v / tgt - 1) * 100, up = diff >= 0;
      st.classList.add(up ? "good" : "bad");
      st.textContent = `${up ? "▲" : "▼"} ${fPct(Math.abs(diff))} ${up ? "di atas" : "di bawah"} target (${M.fmt(tgt)})`;
    } else {
      st.classList.add("neutral");
      const c = periodValue(co, k);
      st.textContent = M.agg === "sum" ? `${fPct(c ? v / c * 100 : 0)} dari total perusahaan` : `Seluruh perusahaan: ${M.fmt(c)}`;
    }
    // sparkline
    const w = 200, h = 34, svg = d3.select(el.querySelector("svg")).attr("viewBox", `0 0 ${w} ${h}`).attr("preserveAspectRatio", "none");
    svg.selectAll("*").remove();
    const x = d3.scalePoint(all, [3, w - 3]), vals = seriesSeg.map(d => d[k]);
    const y = d3.scaleLinear([0, d3.max(vals) || 1], [h - 3, 3]);
    svg.append("path").attr("d", d3.line().x(d => x(d.m)).y(d => y(d[k]))(seriesSeg))
      .attr("fill", "none").attr("stroke", "var(--accent)").attr("stroke-width", 1.75).attr("vector-effect", "non-scaling-stroke");
    if (state.range) svg.append("rect").attr("x", x(mine[0]?.m ?? all[0]) ).attr("y", 0)
      .attr("width", Math.max(2, x(mine.at(-1)?.m ?? all[0]) - x(mine[0]?.m ?? all[0]))).attr("height", h).attr("fill", "var(--accent)").attr("opacity", .12);
  });
  document.querySelectorAll("#metric-seg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.metric === state.metric));
}

export function renderTrend() {
  const card = document.getElementById("c-trend"), el = card.querySelector(".chart");
  const k = state.metric, M = METRICS[k];
  const months = visibleMonths(), seg = isSegmented();
  const series = monthly(select(["month"]), customerBase().length, months);
  const tgt = seg ? null : D.targets.kpis[k].target;
  const full = series.filter(d => !d.partial);
  const hi = d3.greatest(full, d => d[k]), lo = d3.least(full, d => d[k]);
  let t = `${M.short}: puncak ${fMonth(hi.m)} (${M.fmtC(hi[k])}), terendah ${fMonth(lo.m)} (${M.fmtC(lo[k])})`;
  if (tgt != null) { const ok = full.filter(d => d[k] >= tgt).length; t += `; ${ok} dari ${full.length} bulan penuh mencapai target`; }
  card.querySelector("h2").textContent = t;

  const { svg, g, iw, ih } = mount(el, { t: 14, r: 16, b: 30, l: 56 });
  const x = d3.scalePoint(months, [0, iw]).padding(.5);
  const ymax = Math.max(d3.max(series, d => d[k]) || 0, tgt || 0) * 1.12 || 1;
  const y = d3.scaleLinear([0, ymax], [ih, 0]);
  yGrid(g, y, iw, 5, M.fmtC);
  const every = iw < 520 ? 6 : iw < 800 ? 3 : 2;
  g.append("g").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).tickValues(months.filter((_, i) => i % every === 0))
    .tickFormat(fMonthShort).tickSizeOuter(0));
  const defined = d => !d.partial || true;
  g.append("path").datum(series).attr("fill", "none").attr("stroke", "var(--accent)").attr("stroke-width", 2)
    .attr("d", d3.line().x(d => x(d.m)).y(d => y(d[k])).defined(defined));
  if (tgt != null) {
    g.append("line").attr("x1", 0).attr("x2", iw).attr("y1", y(tgt)).attr("y2", y(tgt)).attr("stroke", "var(--target)")
      .attr("stroke-dasharray", "6 4").attr("stroke-width", 1.5);
    g.append("text").attr("x", 4).attr("y", y(tgt) - 6).attr("class", "val").text(`Target P75: ${M.fmt(tgt)}`);
  }
  g.append("g").selectAll("circle").data(series).join("circle").attr("cx", d => x(d.m)).attr("cy", d => y(d[k])).attr("r", 4)
    .attr("fill", d => d.partial ? "var(--surface)" : "var(--accent)").attr("stroke", d => d.partial ? "var(--accent)" : "var(--surface)")
    .attr("stroke-width", d => d.partial ? 2 : 1.5).attr("pointer-events", "none");

  // brush (pemilihan periode) + crosshair tooltip
  const step = x.step();
  const brush = d3.brushX().extent([[0, 0], [iw, ih]]).on("end", e => {
    if (!e.sourceEvent) return;
    if (!e.selection) return set({ range: null });
    const [a, b] = e.selection, pick = months.filter(m => x(m) + step / 2 > a && x(m) - step / 2 < b);
    if (!pick.length) return set({ range: null });
    const rg = [pick[0], pick.at(-1)];
    set({ range: rg[0] === months[0] && rg[1] === months.at(-1) ? null : rg });
  });
  const bg = g.append("g").attr("class", "brush").call(brush);
  if (state.range && state.range[0] >= months[0]) {
    const m0 = months.find(m => m >= state.range[0]), m1 = [...months].reverse().find(m => m <= state.range[1]);
    if (m0 && m1) bg.call(brush.move, [Math.max(0, x(m0) - step / 2), Math.min(iw, x(m1) + step / 2)]);
  }
  bg.select(".selection").attr("fill", "var(--accent)").attr("fill-opacity", .14).attr("stroke", "var(--accent)");
  const cross = g.append("line").attr("y1", 0).attr("y2", ih).attr("stroke", "var(--axis)").attr("stroke-dasharray", "2 3").attr("opacity", 0).attr("pointer-events", "none");
  svg.on("mousemove", e => {
    const [px] = d3.pointer(e, g.node());
    if (px < 0 || px > iw) return;
    const d = series[Math.max(0, Math.min(series.length - 1, Math.round((px - x.range()[0] - step / 2) / step)))];
    cross.attr("x1", x(d.m)).attr("x2", x(d.m)).attr("opacity", 1);
    const lines = [`${M.short}: <b style="display:inline">${M.fmt(d[k])}</b>`];
    if (tgt != null) { const df = (d[k] / tgt - 1) * 100; lines.push(`${df >= 0 ? "▲" : "▼"} ${fPct(Math.abs(df))} ${df >= 0 ? "di atas" : "di bawah"} target`); }
    if (d.partial) lines.push("Bulan parsial (data tidak penuh)");
    tip.show(tipHtml(fMonth(d.m), ...lines), e);
  }).on("mouseleave", () => { cross.attr("opacity", 0); tip.hide(); });
}
