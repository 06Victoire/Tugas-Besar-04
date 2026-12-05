import { state, set } from "../state.js";
import { D, select, customerBase, groupMetric } from "../data.js";
import { METRICS } from "../metrics.js";
import { fInt, fCompact, fD2, fD1, fPct } from "../format.js";
import { mount, tip, tipHtml, yGrid, interactive } from "../viz.js";

export function renderHist() {
  const card = document.getElementById("c-hist"), el = card.querySelector(".chart");
  const rows = select([]), vals = rows.map(o => o.s);
  if (!vals.length) { el.innerHTML = '<p class="note">Tidak ada transaksi pada filter ini.</p>'; card.querySelector("h2").textContent = "Tidak ada data"; return; }
  const med = d3.median(vals), mean = d3.mean(vals);
  card.querySelector("h2").textContent = mean > med * 1.08
    ? `Separuh transaksi bernilai di bawah ${fCompact(med)}; sedikit transaksi besar menaikkan rata-rata menjadi ${fCompact(mean)}`
    : `Nilai transaksi terpusat di sekitar ${fCompact(med)} (median), mendekati rata-rata ${fCompact(mean)}`;
  const { g, iw, ih } = mount(el, { t: 24, r: 12, b: 44, l: 44 });
  const x = d3.scaleLinear(d3.extent(vals), [0, iw]).nice();
  const bins = d3.bin().domain(x.domain()).thresholds(x.ticks(12))(vals);
  const y = d3.scaleLinear([0, d3.max(bins, b => b.length)], [ih, 0]).nice();
  yGrid(g, y, iw, 5, v => Number.isInteger(v) ? fInt(v) : "");
  g.append("g").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(iw / 80))).tickFormat(fCompact).tickSizeOuter(0));
  g.append("text").attr("x", iw).attr("y", ih + 40).attr("text-anchor", "end").text("Nilai transaksi (TotalSales)");
  g.append("text").attr("x", -34).attr("y", -12).text("Jumlah transaksi");
  const bars = g.selectAll("path.b").data(bins).join("path").attr("fill", "var(--c1)").attr("class", "b")
    .attr("d", d => { const x0 = x(d.x0) + 1, w = Math.max(1, x(d.x1) - x(d.x0) - 2), h = ih - y(d.length), r = Math.min(4, w / 2, h);
      return h <= 0 ? "" : `M${x0},${ih}V${y(d.length) + r}a${r},${r} 0 0 1 ${r},${-r}H${x0 + w - r}a${r},${r} 0 0 1 ${r},${r}V${ih}Z`; });
  bars.on("mousemove", (e, d) => tip.show(tipHtml(`${fCompact(d.x0)} – ${fCompact(d.x1)}`, `${fInt(d.length)} transaksi (${fPct(d.length / vals.length * 100)})`), e)).on("mouseleave", tip.hide);
  g.append("line").attr("x1", x(med)).attr("x2", x(med)).attr("y1", 0).attr("y2", ih).attr("stroke", "var(--target)").attr("stroke-dasharray", "5 4").attr("stroke-width", 1.5);
  g.append("text").attr("class", "val").attr("x", x(med) + 5).attr("y", 10).text(`Median ${fCompact(med)}`);
}

export function renderScatter() {
  const card = document.getElementById("c-scatter"), el = card.querySelector(".chart");
  el.replaceChildren();
  const base = customerBase().length;
  const rows = select(["product"]);
  const byP = d3.group(rows, o => o.p);
  const pts = D.products.map(p => { const r = byP.get(p.p) || []; return { ...p, units: d3.sum(r, o => o.q), rev: d3.sum(r, o => o.s) }; })
    .filter(p => p.units > 0);
  if (pts.length < 3) { el.innerHTML = '<p class="note">Terlalu sedikit produk pada filter ini.</p>'; card.querySelector("h2").textContent = "Data tidak cukup"; return; }
  const n = pts.length, mx = d3.mean(pts, d => d.units), my = d3.mean(pts, d => d.rev);
  const r = d3.sum(pts, d => (d.units - mx) * (d.rev - my)) / Math.sqrt(d3.sum(pts, d => (d.units - mx) ** 2) * d3.sum(pts, d => (d.rev - my) ** 2));
  const top = d3.greatest(pts, d => d.rev);
  card.querySelector("h2").textContent = `Produk dengan unit lebih banyak cenderung berpendapatan lebih besar (r = ${fD2(r).replace(",", ",")}); ${top.pn} menonjol (${fCompact(top.rev)})`;
  const holder = d3.select(el).append("div").style("height", "calc(100% - 28px)").node();
  const { g, iw, ih } = mount(holder, { t: 22, r: 18, b: 40, l: 56 });
  const x = d3.scaleLinear([0, d3.max(pts, d => d.units) * 1.08], [0, iw]), y = d3.scaleLinear([0, d3.max(pts, d => d.rev) * 1.1], [ih, 0]);
  yGrid(g, y, iw, 5, fCompact);
  g.append("g").attr("transform", `translate(0,${ih})`).call(d3.axisBottom(x).ticks(6).tickFormat(fInt).tickSizeOuter(0));
  g.append("text").attr("x", iw).attr("y", ih + 32).attr("text-anchor", "end").text("Unit terjual");
  g.append("text").attr("x", -50).attr("y", -12).text("Pendapatan");
  const sel = state.product;
  const dots = g.selectAll("circle.d").data(pts).join("circle").attr("class", "d").attr("cx", d => x(d.units)).attr("cy", d => y(d.rev)).attr("r", d => d.p === sel ? 8 : 5.5)
    .attr("fill", d => D.catColor[d.cat]).attr("stroke", d => d.p === sel ? "var(--text)" : "var(--surface)").attr("stroke-width", d => d.p === sel ? 3 : 2)
    .attr("opacity", d => sel && d.p !== sel ? .35 : 1).attr("data-key", d => "s-" + d.p);
  interactive(dots, { html: d => tipHtml(d.pn, d.cat, `Unit: ${fInt(d.units)}`, `Pendapatan: ${fInt(d.rev)}`),
    onClick: d => state.product === d.p ? set({ product: null }) : set({ product: d.p, cats: new Set([d.cat]) }),
    label: d => `${d.pn}, ${d.cat}, ${fInt(d.units)} unit, pendapatan ${fInt(d.rev)}`, pressed: d => d.p === sel });
  g.selectAll("text.t").data(d3.sort(pts, (a, b) => b.rev - a.rev).slice(0, 3)).join("text").attr("class", "val").attr("pointer-events", "none")
    .attr("x", d => x(d.units) > iw * .8 ? x(d.units) - 9 : x(d.units) + 9).attr("text-anchor", d => x(d.units) > iw * .8 ? "end" : "start").attr("y", d => y(d.rev) + 4).text(d => d.pn);
  // legenda kategori (identitas tidak hanya warna: nama + tooltip)
  const lg = d3.select(el).insert("div", ":first-child").attr("class", "legend");
  lg.selectAll("span").data(D.cats).join("span").style("display", "inline-flex").style("gap", "6px").style("align-items", "center")
    .html(c => `<i style="width:12px;height:12px;border-radius:50%;background:${D.catColor[c]};display:inline-block"></i>${c}`);
}
