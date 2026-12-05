// Utilitas gambar bersama: pemasangan SVG, tooltip, legenda
export function mount(el, margin = { t: 8, r: 12, b: 24, l: 40 }) {
  el.replaceChildren();
  const w = Math.max(240, el.clientWidth), h = Math.max(160, el.clientHeight);
  const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("preserveAspectRatio", "xMinYMin meet")
    .attr("width", w).attr("height", h);
  const g = svg.append("g").attr("transform", `translate(${margin.l},${margin.t})`);
  return { svg, g, w, h, iw: w - margin.l - margin.r, ih: h - margin.t - margin.b, margin };
}
const tipEl = () => document.getElementById("tip");
export const tip = {
  show(html, ev) {
    const t = tipEl(); t.innerHTML = html; t.hidden = false;
    const pad = 14, r = t.getBoundingClientRect();
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
    t.style.left = Math.max(8, x) + "px"; t.style.top = Math.max(8, y) + "px";
  },
  showAt(html, node) { const b = node.getBoundingClientRect(); this.show(html, { clientX: b.right, clientY: b.top }); },
  hide() { tipEl().hidden = true; },
};
export const tipHtml = (title, ...lines) => `<b>${title}</b>${lines.map(l => `<div class="m">${l}</div>`).join("")}`;
// Interaksi bersama untuk elemen yang dapat diklik: mouse, fokus keyboard, Enter/Spasi
export function interactive(sel, { html, onClick, label, pressed }) {
  sel.classed("mark", true).attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", label).attr("aria-pressed", pressed)
    .on("mousemove", (e, d) => tip.show(html(d), e))
    .on("mouseleave blur", tip.hide)
    .on("focus", (e, d) => tip.showAt(html(d), e.currentTarget))
    .on("click", (e, d) => { tip.hide(); onClick(d, e); })
    .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tip.hide(); onClick(d, e); } });
}
export function legend(el, items, { selected, onClick }) {
  const any = selected.size > 0;
  const root = d3.select(el).insert("div", ":first-child").attr("class", "legend");
  root.selectAll("button").data(items).join("button").attr("type", "button")
    .attr("aria-pressed", d => selected.has(d.key)).attr("data-key", d => "lg-" + d.key)
    .classed("anysel", any).on("click", (e, d) => onClick(d.key))
    .html(d => `<i style="background:${d.color};${any && !selected.has(d.key) ? "opacity:.35" : ""}"></i>${d.label}`);
}
export const yGrid = (g, y, iw, ticks = 5, fmt) => {
  g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(ticks).tickSize(-iw).tickFormat("")).call(s => s.select(".domain").remove());
  g.append("g").call(d3.axisLeft(y).ticks(ticks).tickSize(0).tickPadding(8).tickFormat(fmt)).call(s => s.select(".domain").remove());
};
