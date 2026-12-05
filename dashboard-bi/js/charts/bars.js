import { state, toggle, set } from "../state.js";
import { D, select, customerBase, groupMetric, regionBase } from "../data.js";
import { METRICS } from "../metrics.js";
import { fPct } from "../format.js";
import { mount, tipHtml, interactive, legend } from "../viz.js";

function hbar(el, items, { fmt, onClick, selected, label }) {
  const rowH = 34, m = { t: 4, r: 70, b: 4, l: 150 };
  el.style.setProperty("--h", Math.max(120, items.length * rowH + 8) + "px");
  const { g, iw } = mount(el, m);
  const y = d3.scaleBand(items.map(d => d.key), [0, items.length * rowH]).padding(.3);
  const x = d3.scaleLinear([0, d3.max(items, d => d.value) || 1], [0, iw]);
  const any = selected.size > 0;
  g.selectAll("text.lab").data(items).join("text").attr("class", "lab").attr("x", -8).attr("y", d => y(d.key) + y.bandwidth() / 2)
    .attr("dy", "0.35em").attr("text-anchor", "end").style("fill", "var(--text)").style("font-weight", d => selected.has(d.key) ? 700 : 400)
    .text(d => d.label.length > 23 ? d.label.slice(0, 22) + "…" : d.label);
  const bars = g.selectAll("path.bar").data(items).join("path").attr("class", "bar").attr("data-key", d => "b-" + d.key)
    .attr("d", d => { const w = Math.max(1, x(d.value)), h = y.bandwidth(), r = Math.min(4, w, h / 2), yy = y(d.key);
      return `M0,${yy}H${w - r}a${r},${r} 0 0 1 ${r},${r}V${yy + h - r}a${r},${r} 0 0 1 ${-r},${r}H0Z`; })
    .attr("fill", d => d.color || "var(--c1)").attr("opacity", d => any && !selected.has(d.key) ? .3 : 1);
  interactive(bars, { html: d => tipHtml(d.label, `${label}: ${fmt(d.value)}`, `Klik untuk ${selected.has(d.key) ? "membatalkan" : "memfilter"}`),
    onClick: d => onClick(d.key), label: d => `${d.label}: ${fmt(d.value)}`, pressed: d => selected.has(d.key) });
  g.selectAll("text.v").data(items).join("text").attr("class", "val").attr("x", d => x(d.value) + 6).attr("y", d => y(d.key) + y.bandwidth() / 2)
    .attr("dy", "0.35em").text(d => fmt(d.value));
}

export function renderRegion() {
  const card = document.getElementById("c-region"), k = state.metric, M = METRICS[k];
  const rows = select(["region"]);
  const items = groupMetric(rows, o => o.r, D.regions, k, regionBase).map(d => ({ ...d, label: d.key }))
    .sort((a, b) => b.value - a.value);
  const top = items[0], low = items.at(-1);
  let t = `Wilayah ${top.key} tertinggi dalam ${M.short.toLowerCase()} (${M.fmtC(top.value)}), ${low.key} terendah (${M.fmtC(low.value)})`;
  if (M.agg === "sum" && d3.sum(items, d => d.value) > 0) t = `Wilayah ${top.key} menyumbang ${fPct(top.value / d3.sum(items, d => d.value) * 100)} ${M.short.toLowerCase()}, ${low.key} terendah (${fPct(low.value / d3.sum(items, d => d.value) * 100)})`;
  card.querySelector("h2").textContent = t;
  hbar(card.querySelector(".chart"), items, { fmt: M.fmtC, selected: state.regions, label: M.short, onClick: r => toggle("regions", r) });
}

export function renderDrill() {
  const card = document.getElementById("c-drill"), el = card.querySelector(".chart"), k = state.metric, M = METRICS[k];
  const drilled = state.cats.size === 1, cat = drilled ? [...state.cats][0] : null;
  const back = document.getElementById("drill-back"); back.hidden = !state.cats.size;
  const base = customerBase().length;
  let items, t;
  if (!drilled) {
    items = groupMetric(select(["cat"]), o => o.cat, D.cats, k, () => base).map(d => ({ ...d, label: d.key, color: D.catColor[d.key] }))
      .sort((a, b) => b.value - a.value);
    t = `Kategori ${items[0].key} memimpin ${M.short.toLowerCase()} (${M.fmtC(items[0].value)}); ${items.at(-1).key} terendah (${M.fmtC(items.at(-1).value)})`;
    hbar(el, items, { fmt: M.fmtC, selected: state.cats, label: M.short, onClick: c => { set({ cats: new Set([c]), product: null }); } });
  } else {
    const prods = D.products.filter(p => p.cat === cat);
    items = groupMetric(select(["product"]), o => o.p, prods.map(p => p.p), k, () => base)
      .map(d => ({ ...d, label: `${prods.find(p => p.p === d.key).pn} (#${d.key})`, color: D.catColor[cat] })).sort((a, b) => b.value - a.value).slice(0, 10);
    t = `Di kategori ${cat}, ${items[0].label} teratas (${M.fmtC(items[0].value)}); 10 produk teratas dari ${prods.length}`;
    hbar(el, items, { fmt: M.fmtC, selected: new Set(state.product ? [state.product] : []), label: M.short,
      onClick: p => set({ product: state.product === p ? null : p }) });
  }
  card.querySelector("h2").textContent = t;
  document.getElementById("drill-note").textContent = drilled
    ? "Tampilan produk. Klik produk untuk memfilternya; gunakan tombol Kembali untuk ke semua kategori."
    : "Klik kategori untuk drill-down ke produk.";
  back.onclick = () => set({ cats: new Set(), product: null });
}

export function renderStack() {
  const card = document.getElementById("c-stack"), el = card.querySelector(".chart");
  const k = ["orders", "units"].includes(state.metric) ? state.metric : "revenue", M = METRICS[k];
  el.replaceChildren();
  const rows = select(["region", "cat"]);
  const rowH = 36, m = { t: 4, r: 8, b: 4, l: 70 };
  el.style.setProperty("--h", D.regions.length * rowH + 58 + "px");
  const data = D.regions.map(r => {
    const rr = rows.filter(o => o.r === r), tot = d3.sum(rr, o => k === "units" ? o.q : k === "orders" ? 1 : o.s);
    let acc = 0;
    return { r, tot, segs: D.cats.map(c => { const v = d3.sum(rr.filter(o => o.cat === c), o => k === "units" ? o.q : k === "orders" ? 1 : o.s);
      const s = { c, v, p: tot ? v / tot : 0, a: acc }; acc += s.p; return s; }) };
  });
  const leaders = D.cats.map(c => ({ c, avg: d3.mean(data, d => d.segs.find(s => s.c === c).p) })).sort((a, b) => b.avg - a.avg);
  card.querySelector("h2").textContent = `${leaders[0].c} mendominasi komposisi ${M.short.toLowerCase()} di semua wilayah (rata-rata ${fPct(leaders[0].avg * 100)}); ${leaders.at(-1).c} paling kecil`;
  legend(el, D.cats.map(c => ({ key: c, label: c, color: D.catColor[c] })), { selected: state.cats, onClick: c => toggle("cats", c) });
  const holder = d3.select(el).append("div").style("height", D.regions.length * rowH + 8 + "px").node();
  const { g, iw } = mount(holder, m);
  const x = d3.scaleLinear([0, 1], [0, iw]), y = d3.scaleBand(D.regions, [0, D.regions.length * rowH]).padding(.22);
  const any = state.cats.size > 0;
  g.selectAll("text.rl").data(data).join("text").attr("x", -8).attr("y", d => y(d.r) + y.bandwidth() / 2).attr("dy", "0.35em")
    .attr("text-anchor", "end").style("fill", "var(--text)").style("font-weight", d => state.regions.has(d.r) ? 700 : 400).text(d => d.r);
  const rowsG = g.selectAll("g.row").data(data).join("g").attr("transform", d => `translate(0,${y(d.r)})`);
  const segs = rowsG.selectAll("rect").data(d => d.segs.map(s => ({ ...s, r: d.r }))).join("rect")
    .attr("x", d => x(d.a)).attr("width", d => Math.max(0, x(d.p) - 2)).attr("height", y.bandwidth()).attr("rx", 3)
    .attr("fill", d => D.catColor[d.c]).attr("opacity", d => any && !state.cats.has(d.c) ? .3 : 1);
  interactive(segs, { html: d => tipHtml(`${d.r} · ${d.c}`, `${fPct(d.p * 100)} dari ${M.short.toLowerCase()} wilayah`, `${M.fmtC(d.v)}`),
    onClick: d => toggle("cats", d.c), label: d => `${d.r}, ${d.c}: ${fPct(d.p * 100)}`, pressed: d => state.cats.has(d.c) });
  rowsG.selectAll("text.p").data(d => d.segs).join("text").attr("class", "val").attr("pointer-events", "none")
    .attr("x", d => x(d.a) + (x(d.p) - 2) / 2).attr("y", y.bandwidth() / 2).attr("dy", "0.35em").attr("text-anchor", "middle")
    .style("fill", "#fff").style("font-size", "11px").style("paint-order", "stroke").style("stroke", "rgba(0,0,0,.55)").style("stroke-width", "2.5px")
    .text(d => x(d.p) > 38 ? fPct(d.p * 100) : "");
}
