const state = { year: "all", region: "all", category: "all", gender: "all", age: "all", product: "all", search: "", limit: 50 };
const routes = {
  ringkasan: { title: "Ringkasan", eyebrow: "OVERVIEW", description: "Pantau kinerja penjualan dan capaian terhadap target." },
  analisis: { title: "Analisis", eyebrow: "ANALYTICS", description: "Pahami distribusi pelanggan dan kontribusi produk." },
  detail: { title: "Detail", eyebrow: "DATA EXPLORER", description: "Telusuri capaian KPI, pelanggan, produk, dan transaksi." }
};
let dashboard;
let filterCatalog;
let requestSequence = 0;
const previousKpis = {};

const locale = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["", ""] });
const formatInt = locale.format(",.0f");
const formatOne = locale.format(",.1f");
const formatTwo = locale.format(",.2f");
function calculateAOV(revenue, orders) {
  return Number.isFinite(revenue) && Number.isFinite(orders) && orders > 0
    ? revenue / orders
    : null;
}
const compact = (value) => {
  const abs = Math.abs(value);
  if (abs >= 1e6) return formatOne(value / 1e6) + " jt";
  if (abs >= 1e3) return formatOne(value / 1e3) + " rb";
  return formatInt(value);
};
const monthName = (month) => {
  const names = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${names[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
};

const $ = (selector) => document.querySelector(selector);
const tooltip = $("#tooltip");
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function showTooltip(event, title, lines) {
  tooltip.innerHTML = `<b>${title}</b>${lines.map((line) => `<div>${line}</div>`).join("")}`;
  tooltip.hidden = false;
  const rect = tooltip.getBoundingClientRect();
  let left = event.clientX + 12;
  let top = event.clientY + 12;
  if (left + rect.width > innerWidth - 8) left = event.clientX - rect.width - 12;
  if (top + rect.height > innerHeight - 8) top = event.clientY - rect.height - 12;
  tooltip.style.left = `${Math.max(8, left)}px`;
  tooltip.style.top = `${Math.max(8, top)}px`;
}
function hideTooltip() { tooltip.hidden = true; }

function mount(selector, margin = { top: 20, right: 18, bottom: 42, left: 58 }) {
  const element = $(selector);
  element.replaceChildren();
  const width = Math.max(280, element.clientWidth);
  const height = Math.max(220, element.clientHeight);
  const svg = d3.select(element).append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return { svg, group, width: width - margin.left - margin.right, height: height - margin.top - margin.bottom };
}

function addGrid(group, y, width, ticks = 5) {
  group.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).ticks(ticks).tickSize(-width).tickFormat(""))
    .call((selection) => selection.select(".domain").remove());
}

async function loadDashboard() {
  const sequence = ++requestSequence;
  $("#loading").hidden = false;
  $("#error").hidden = true;
  const params = new URLSearchParams();
  ["year", "region", "category", "gender", "age", "product"].forEach((key) => {
    if (state[key] !== "all") params.set(key, state[key]);
  });
  if (state.search) params.set("search", state.search);
  params.set("limit", state.limit);
  try {
    const response = await fetch(`/api/dashboard?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    if (sequence !== requestSequence) return;
    dashboard = result;
    $("#loading").hidden = true;
    $("#period-label").textContent = `${dashboard.meta.dateMin} — ${dashboard.meta.dateMax}`;
    renderActivePage();
  } catch (error) {
    if (sequence !== requestSequence) return;
    $("#loading").hidden = true;
    $("#error").hidden = false;
    $("#error").textContent = `Dashboard gagal dimuat: ${error.message}`;
  }
}

async function loadFilters() {
  const response = await fetch("/api/filters");
  if (!response.ok) throw new Error("Filter gagal dimuat");
  const filters = await response.json();
  filterCatalog = filters;
  const fill = (id, values) => {
    $(id).insertAdjacentHTML("beforeend", values.map((value) =>
      `<option value="${String(value).replaceAll('"', "&quot;")}">${value}</option>`
    ).join(""));
  };
  fill("#year-filter", filters.years);
  fill("#region-filter", filters.regions);
  fill("#category-filter", filters.categories);
  fill("#gender-filter", filters.genders);
  fill("#age-filter", filters.ages);
  updateProductOptions();
}

function updateProductOptions() {
  if (!filterCatalog) return;
  const productFilter = $("#product-filter");
  const selectedProduct = productFilter.value || state.product;
  const visibleProducts = state.category === "all"
    ? filterCatalog.products
    : filterCatalog.products.filter((product) => product.category === state.category);

  productFilter.innerHTML = '<option value="all">Semua produk</option>' +
    visibleProducts.map((product) => `<option value="${product.id}">${product.name} (#${product.id})</option>`).join("");

  const selectionExists = visibleProducts.some((product) => String(product.id) === String(selectedProduct));
  if (selectionExists) {
    productFilter.value = selectedProduct;
  } else {
    state.product = "all";
    productFilter.value = "all";
  }
}

const metrics = {
  revenue: { label: "Kinerja Pendapatan", format: formatInt },
  orders: { label: "Volume Transaksi", format: formatInt },
  aov: { label: "Average Order Value", format: formatTwo },
  units: { label: "Tingkat Penjualan Produk", format: formatOne },
  active: { label: "Tingkat Aktivitas Pelanggan", format: (value) => formatOne(value) + "%" }
};

function animateCounter(element, key, value, format) {
  const start = previousKpis[key] ?? 0;
  previousKpis[key] = value;
  if (prefersReducedMotion() || start === value) {
    element.textContent = format(value);
    return;
  }
  const startTime = performance.now();
  const duration = 650;
  const step = (now) => {
    const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
    const eased = 1 - (1 - progress) ** 3;
    element.textContent = format(start + (value - start) * eased);
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderKpis() {
  const grid = $("#kpi-grid");
  grid.innerHTML = Object.entries(metrics).map(([key, metric]) => {
    const value = dashboard.kpis[key];
    const target = dashboard.targets[key].target;
    const hasValue = Number.isFinite(value);
    const diff = hasValue && target ? (value / target - 1) * 100 : null;
    const status = !hasValue
      ? "Tidak ada transaksi terfilter"
      : target
        ? `${diff >= 0 ? "▲" : "▼"} ${formatOne(Math.abs(diff))}% terhadap target ${metric.format(target)}`
        : "Target tidak tersedia";
    const cardClass = diff === null ? "" : diff >= 0 ? "good-card" : "bad-card";
    return `<article class="kpi glass ${cardClass}">
      <span class="kpi-name">${metric.label}</span>
      <strong class="kpi-value" data-kpi="${key}">${hasValue ? metric.format(value) : "—"}</strong>
      <span class="kpi-status">${status}</span>
    </article>`;
  }).join("");
  grid.querySelectorAll("[data-kpi]").forEach((element) => {
    const key = element.dataset.kpi;
    const value = dashboard.kpis[key];
    if (Number.isFinite(value)) {
      animateCounter(element, key, value, metrics[key].format);
    }
  });
}

function renderTrend() {
  const data = dashboard.currentMonthly;
  const { group, width, height } = mount("#trend-chart");
  const x = d3.scalePoint(data.map((d) => d.month), [0, width]).padding(.45);
  const target = dashboard.targets.revenue.target;
  const yMax = Math.max(d3.max(data, (d) => d.revenue) || 0, target) * 1.12 || 1;
  const y = d3.scaleLinear([0, yMax], [height, 0]).nice();
  addGrid(group, y, width);
  group.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x).tickFormat((d, i) => i % (width < 500 ? 4 : 2) === 0 ? monthName(d) : "").tickSizeOuter(0));
  group.append("g").call(d3.axisLeft(y).ticks(6).tickFormat(compact));
  const line = group.append("path").datum(data)
    .attr("class", "trend-line")
    .attr("fill", "none").attr("stroke", "var(--primary)").attr("stroke-width", 2.5)
    .attr("d", d3.line().x((d) => x(d.month)).y((d) => y(d.revenue)));
  if (!prefersReducedMotion() && line.node()) {
    const length = line.node().getTotalLength();
    line.attr("stroke-dasharray", `${length} ${length}`).attr("stroke-dashoffset", length)
      .transition().duration(900).ease(d3.easeCubicOut).attr("stroke-dashoffset", 0);
  }
  group.selectAll("circle").data(data).join("circle")
    .attr("cx", (d) => x(d.month)).attr("cy", (d) => y(d.revenue)).attr("r", 4)
    .attr("fill", (d) => d.partial ? "var(--surface)" : "var(--primary)")
    .attr("stroke", "var(--primary)").attr("stroke-width", 2)
    .on("mousemove", (event, d) => showTooltip(event, monthName(d.month), [`Pendapatan: ${formatInt(d.revenue)}`, d.partial ? "Bulan parsial" : "Bulan penuh"]))
    .on("mouseleave", hideTooltip);
  group.append("line").attr("x1", 0).attr("x2", width).attr("y1", y(target)).attr("y2", y(target))
    .attr("stroke", "var(--bad)").attr("stroke-dasharray", "6 4");
  const best = d3.greatest(data.filter((d) => !d.partial), (d) => d.revenue);
  $("#trend-title").textContent = best ? `Puncak ${monthName(best.month)}: ${compact(best.revenue)}; target P75 ${formatInt(target)}` : "Tidak ada data";
}

function horizontalBar(selector, titleSelector, data, key, labelKey, format = compact) {
  const sorted = [...data].sort((a, b) => b[key] - a[key]);
  const element = $(selector);
  const labelLimit = element.clientWidth < 520 ? 14 : element.clientWidth < 760 ? 18 : 26;
  const maxLabelLength = Math.min(
    labelLimit,
    d3.max(sorted, (d) => String(d[labelKey]).length) || 0
  );
  const leftMargin = Math.max(76, Math.min(178, maxLabelLength * 6.2 + 18));
  const { group, width, height } = mount(selector, { top: 20, right: 68, bottom: 42, left: leftMargin });
  const y = d3.scaleBand(sorted.map((d) => d[labelKey]), [0, height]).padding(.28);
  const x = d3.scaleLinear([0, d3.max(sorted, (d) => d[key]) || 1], [0, width]);
  const bars = group.selectAll("rect").data(sorted).join("rect")
    .attr("x", 0).attr("y", (d) => y(d[labelKey])).attr("height", y.bandwidth())
    .attr("width", (d) => prefersReducedMotion() ? x(d[key]) : 0).attr("rx", 4).attr("fill", "var(--primary)")
    .on("mousemove", (event, d) => showTooltip(event, d[labelKey], [`${format(d[key])}`]))
    .on("mouseleave", hideTooltip);
  if (!prefersReducedMotion()) bars.transition().duration(550).attr("width", (d) => x(d[key]));
  group.selectAll(".value").data(sorted).join("text").attr("class", "value")
    .attr("x", (d) => x(d[key]) + 6).attr("y", (d) => y(d[labelKey]) + y.bandwidth() / 2)
    .attr("dy", ".35em").text((d) => format(d[key]));
  const axis = group.append("g")
    .call(d3.axisLeft(y).tickSize(0).tickFormat((label) => {
      const text = String(label);
      return text.length > labelLimit ? `${text.slice(0, labelLimit - 1)}…` : text;
    }))
    .call((selection) => selection.select(".domain").remove());
  axis.selectAll(".tick text").append("title").text((label) => label);
  $(titleSelector).textContent = sorted.length ? `${sorted[0][labelKey]} tertinggi (${format(sorted[0][key])})` : "Tidak ada data";
}

function barChart(selector, titleSelector, data, labelKey, valueKey, format = formatInt) {
  const { group, width, height } = mount(selector);
  const x = d3.scaleBand(data.map((d) => d[labelKey]), [0, width]).padding(.35);
  const y = d3.scaleLinear([0, d3.max(data, (d) => d[valueKey]) || 1], [height, 0]).nice();
  addGrid(group, y, width);
  group.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x).tickSizeOuter(0));
  group.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(format));
  const bars = group.selectAll("rect").data(data).join("rect")
    .attr("x", (d) => x(d[labelKey])).attr("y", (d) => prefersReducedMotion() ? y(d[valueKey]) : height)
    .attr("width", x.bandwidth()).attr("height", (d) => prefersReducedMotion() ? height - y(d[valueKey]) : 0).attr("rx", 4)
    .attr("fill", "var(--primary)")
    .on("mousemove", (event, d) => showTooltip(event, d[labelKey], [`${format(d[valueKey])}`]))
    .on("mouseleave", hideTooltip);
  if (!prefersReducedMotion()) bars.transition().duration(550)
    .attr("y", (d) => y(d[valueKey])).attr("height", (d) => height - y(d[valueKey]));
  $(titleSelector).textContent = data.length ? `${d3.greatest(data, (d) => d[valueKey])[labelKey]} terbanyak` : "Tidak ada data";
}

function pieChart(selector, titleSelector, data, labelKey, valueKey, filterKey) {
  const element = $(selector);
  element.replaceChildren();
  const width = Math.max(280, element.clientWidth);
  const height = Math.max(220, element.clientHeight);
  const svg = d3.select(element).append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const validData = data.filter((d) => d[valueKey] > 0);
  const total = d3.sum(validData, (d) => d[valueKey]);
  const radius = Math.min(width * .34, height * .42);
  const colors = ["#2457d6", "#8b5cf6", "#2a9d8f", "#e9c46a", "#e76f51", "#57a6d9"];
  if (!validData.length) {
    $(titleSelector).textContent = "Tidak ada data";
    svg.append("text").attr("x", width / 2).attr("y", height / 2).attr("text-anchor", "middle").text("Tidak ada pelanggan");
    return;
  }
  const centerX = width < 520 ? width * .38 : width * .34;
  const centerY = height / 2;
  const pie = d3.pie().sort(null).value((d) => d[valueKey]);
  const arc = d3.arc().innerRadius(radius * .48).outerRadius(radius);
  const labelArc = d3.arc().innerRadius(radius * .72).outerRadius(radius * .72);
  const group = svg.append("g").attr("transform", `translate(${centerX},${centerY})`);
  const slices = group.selectAll("path").data(pie(validData)).join("path")
    .attr("d", arc)
    .attr("fill", (d, i) => colors[i % colors.length])
    .attr("stroke", "var(--surface)").attr("stroke-width", 2)
    .style("cursor", "pointer")
    .on("mousemove", (event, d) => showTooltip(event, d.data[labelKey], [
      `${formatInt(d.data[valueKey])} pelanggan`,
      `${formatOne(d.data[valueKey] / total * 100)}% dari total`
    ]))
    .on("mouseleave", hideTooltip)
    .on("click", (_event, d) => {
      state[filterKey] = d.data[labelKey];
      $(`#${filterKey}-filter`).value = d.data[labelKey];
      state.limit = 50;
      loadDashboard();
    });
  if (!prefersReducedMotion()) slices.attr("opacity", 0).transition().duration(500).attr("opacity", 1);
  group.selectAll("text.slice-label").data(pie(validData)).join("text")
    .attr("class", "slice-label")
    .attr("transform", (d) => `translate(${labelArc.centroid(d)})`)
    .attr("text-anchor", "middle").attr("dy", ".35em")
    .style("fill", "#ffffff").style("font-weight", "700").style("pointer-events", "none")
    .text((d) => d.data[valueKey] / total >= .08 ? formatOne(d.data[valueKey] / total * 100) + "%" : "");
  const legendX = width < 520 ? width * .72 : width * .68;
  const legend = svg.append("g").attr("transform", `translate(${legendX},${Math.max(30, centerY - radius * .85)})`);
  validData.forEach((d, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 28})`);
    row.append("rect").attr("width", 12).attr("height", 12).attr("rx", 3).attr("fill", colors[i % colors.length]);
    row.append("text").attr("x", 18).attr("y", 10).attr("fill", "var(--text)").text(`${d[labelKey]}: ${formatInt(d[valueKey])}`);
  });
  const largest = d3.greatest(validData, (d) => d[valueKey]);
  $(titleSelector).textContent = `${largest[labelKey]} terbanyak (${formatOne(largest[valueKey] / total * 100)}%)`;
}

const chartColors = ["#2457d6", "#8b5cf6", "#2a9d8f", "#e9c46a", "#e76f51", "#57a6d9"];

function treemapChart(selector, titleSelector, data, labelKey, valueKey) {
  const validData = data.filter((d) => d[valueKey] > 0);
  const { group, width, height } = mount(selector, { top: 4, right: 4, bottom: 4, left: 4 });
  if (!validData.length) {
    $(titleSelector).textContent = "Tidak ada data";
    return;
  }
  const total = d3.sum(validData, (d) => d[valueKey]);
  const color = d3.scaleOrdinal(data.map((d) => d[labelKey]), chartColors);
  const root = d3.hierarchy({ children: validData }).sum((d) => d[valueKey]).sort((a, b) => b.value - a.value);
  d3.treemap().size([width, height]).paddingInner(3).round(true).tile(d3.treemapSquarify)(root);

  const nodes = group.selectAll("g.tile").data(root.leaves()).join("g")
    .attr("class", "tile").attr("transform", (d) => `translate(${d.x0},${d.y0})`);
  const rects = nodes.append("rect")
    .attr("width", (d) => d.x1 - d.x0).attr("height", (d) => d.y1 - d.y0).attr("rx", 6)
    .attr("fill", (d) => color(d.data[labelKey]))
    .attr("opacity", prefersReducedMotion() ? 1 : 0)
    .on("mousemove", (event, d) => showTooltip(event, d.data[labelKey], [
      `Penjualan: ${formatInt(d.data[valueKey])}`,
      `Kontribusi: ${formatOne(d.data[valueKey] / total * 100)}%`
    ]))
    .on("mouseleave", hideTooltip);
  if (!prefersReducedMotion()) rects.transition().duration(500).attr("opacity", 1);

  nodes.each(function (d) {
    const w = d.x1 - d.x0;
    const h = d.y1 - d.y0;
    if (w < 64 || h < 36) return;
    const g = d3.select(this).append("g").style("pointer-events", "none");
    g.append("text").attr("x", 10).attr("y", 20)
      .style("fill", "#fff").style("font-size", "13px").style("font-weight", "700")
      .text(d.data[labelKey]);
    g.append("text").attr("x", 10).attr("y", 38)
      .style("fill", "#fff").style("font-size", "12px").style("opacity", .92)
      .text(w < 130
        ? `${formatOne(d.data[valueKey] / total * 100)}%`
        : `${formatOne(d.data[valueKey] / total * 100)}% · ${compact(d.data[valueKey])}`);
  });
  const largest = d3.greatest(validData, (d) => d[valueKey]);
  $(titleSelector).textContent = `${largest[labelKey]} berkontribusi terbesar (${formatOne(largest[valueKey] / total * 100)}%)`;
}

function stackedAreaChart(selector, titleSelector, data, keys) {
  const legendRows = $(selector).clientWidth < 520 ? 2 : 1;
  const margin = { top: 20 + legendRows * 18, right: 14, bottom: 42, left: 52 };
  const { svg, group, width, height } = mount(selector, margin);
  if (!data.length) {
    $(titleSelector).textContent = "Tidak ada data";
    return;
  }
  const color = d3.scaleOrdinal(keys, chartColors);
  const series = d3.stack().keys(keys)(data);
  const x = d3.scalePoint(data.map((d) => d.month), [0, width]);
  const yMax = d3.max(series, (s) => d3.max(s, (d) => d[1])) || 1;
  const y = d3.scaleLinear([0, yMax], [height, 0]).nice();
  addGrid(group, y, width);
  group.append("g").attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat((d, i) => i % (width < 380 ? 3 : 2) === 0 ? monthName(d).replace(/ 20(\d\d)$/, " '$1") : "").tickSizeOuter(0));
  group.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(compact));

  const area = d3.area().x((d) => x(d.data.month)).y0((d) => y(d[0])).y1((d) => y(d[1]));
  const layers = group.selectAll("path.layer").data(series).join("path")
    .attr("class", "layer").attr("d", area)
    .attr("fill", (s) => color(s.key)).attr("fill-opacity", .88)
    .attr("stroke", "var(--surface)").attr("stroke-width", 1);
  if (!prefersReducedMotion()) layers.attr("opacity", 0).transition().duration(600).attr("opacity", 1);

  // Legend
  const legend = svg.append("g").attr("transform", `translate(${margin.left},10)`);
  let lx = 0, ly = 0;
  keys.forEach((key) => {
    const itemWidth = key.length * 6.4 + 30;
    if (lx + itemWidth > width && lx > 0) { lx = 0; ly += 18; }
    const item = legend.append("g").attr("transform", `translate(${lx},${ly})`);
    item.append("rect").attr("width", 10).attr("height", 10).attr("rx", 3).attr("fill", color(key));
    item.append("text").attr("x", 15).attr("y", 9).text(key);
    lx += itemWidth;
  });

  // Hover: per-bulan semua kategori
  const guide = group.append("line").attr("y1", 0).attr("y2", height)
    .attr("stroke", "var(--axis)").attr("stroke-dasharray", "4 3").attr("visibility", "hidden");
  const months = data.map((d) => d.month);
  group.append("rect").attr("width", width).attr("height", height).attr("fill", "transparent")
    .on("mousemove", (event) => {
      const [px] = d3.pointer(event);
      const step = months.length > 1 ? width / (months.length - 1) : width;
      const d = data[Math.max(0, Math.min(months.length - 1, Math.round(px / step)))];
      guide.attr("x1", x(d.month)).attr("x2", x(d.month)).attr("visibility", "visible");
      const sum = d3.sum(keys, (k) => d[k]);
      showTooltip(event, monthName(d.month), [
        ...keys.map((k) => `<span style="color:${color(k)}">●</span> ${k}: ${formatInt(d[k])}`),
        `<b>Total: ${formatInt(sum)}</b>`
      ]);
    })
    .on("mouseleave", () => { guide.attr("visibility", "hidden"); hideTooltip(); });

  const totals = keys.map((k) => ({ key: k, value: d3.sum(data, (d) => d[k]) }));
  const grand = d3.sum(totals, (d) => d.value);
  const top = d3.greatest(totals, (d) => d.value);
  $(titleSelector).textContent = grand > 0
    ? `${top.key} terbesar (${formatOne(top.value / grand * 100)}%) dari total ${compact(grand)}`
    : "Tidak ada data";
}

function renderAnalysis() {
   treemapChart("#region-chart", "#region-title", dashboard.regions, "region", "revenue");
  pieChart("#gender-chart", "#gender-title", dashboard.genders, "gender", "customers", "gender");
  barChart("#age-chart", "#age-title", dashboard.ages, "age", "customers");
  barChart("#frequency-chart", "#frequency-title", dashboard.frequencies, "band", "customers");
  horizontalBar("#product-chart", "#product-title", dashboard.topProducts.map((d) => ({ ...d, productLabel: `${d.productName} (#${d.productId})`, value: d.revenue })), "value", "productLabel");
}

function renderCategoryChart() {
  stackedAreaChart("#category-chart", "#category-title", dashboard.categoryMonthly, dashboard.categories.map((d) => d.category));
}

function renderMonthlyTable() {
  const rows = dashboard.monthly;
  $("#monthly-table").innerHTML = `<table><thead><tr><th>Bulan</th><th>Pendapatan</th><th>Transaksi</th><th>AOV</th><th>Unit</th><th>Pelanggan aktif</th></tr></thead><tbody>${rows.map((row) => {
    const aov = calculateAOV(row.revenue, row.orders);
    return `<tr><td>${monthName(row.month)}${row.partial ? " (parsial)" : ""}</td><td>${formatInt(row.revenue)}</td><td>${formatInt(row.orders)}</td><td>${aov !== null ? formatTwo(aov) : "N/A"}</td><td>${formatInt(row.units)}</td><td>${formatOne(row.active)}%</td></tr>`;
  }).join("")}</tbody></table>`;
  $("#kpi-dictionary").innerHTML = [
    ["Kinerja Pendapatan", "SUM(TotalSales)", "revenue"],
    ["Volume Transaksi", "COUNT(DISTINCT OrderID)", "orders"],
    ["Average Order Value", "SUM(TotalSales) / COUNT(DISTINCT OrderID)", "aov"],
    ["Tingkat Penjualan Produk", "SUM(Quantity)", "units"],
    ["Tingkat Aktivitas Pelanggan", "Distinct CustomerID / 1.000 × 100%", "active"]
  ].map(([label, formula, key]) => {
    const target = dashboard.targets[key];
    const format = key === "active" ? (value) => formatOne(value) + "%" : key === "aov" ? formatTwo : key === "orders" || key === "units" ? formatOne : formatInt;
    return `<tr><td><b>${label}</b></td><td>${formula}</td><td>${format(target.baseline)}</td><td>${format(target.median)}</td><td>${format(target.target)}</td></tr>`;
  }).join("");
}

function renderCustomerTable() {
  const rows = dashboard.customerDetails;
  $("#customer-table").innerHTML = `<table><thead><tr><th>ID Pelanggan</th><th>Wilayah</th><th>Gender</th><th>Kelompok usia</th><th>Transaksi</th><th>Unit</th><th>Pendapatan</th></tr></thead><tbody>${rows.map((row) =>
    `<tr><td>${row.customerId}</td><td>${row.region}</td><td>${row.gender}</td><td>${row.ageBand}</td><td>${formatInt(row.transactions)}</td><td>${formatInt(row.units)}</td><td>${formatInt(row.revenue)}</td></tr>`
  ).join("")}</tbody></table>`;
}

function renderProductTable() {
  $("#product-table").innerHTML = `<table><thead><tr><th>ID Produk</th><th>Produk</th><th>Kategori</th><th>Pemasok</th><th>Harga satuan</th><th>Unit terjual</th><th>Transaksi</th><th>Pendapatan</th></tr></thead><tbody>${dashboard.productDetails.map((row) =>
    `<tr><td>${row.productId}</td><td>${row.productName}</td><td>${row.category}</td><td>${row.supplier}</td><td>${formatTwo(row.unitPrice)}</td><td>${formatInt(row.units)}</td><td>${formatInt(row.transactions)}</td><td>${formatInt(row.revenue)}</td></tr>`
  ).join("")}</tbody></table>`;
}

function renderTransactions() {
  $("#transaction-table").innerHTML = `<table><thead><tr><th>ID</th><th>Tanggal</th><th>Wilayah</th><th>Kategori</th><th>Produk</th><th>Pemasok</th><th>Qty</th><th>Total</th></tr></thead><tbody>${dashboard.transactions.map((row) =>
    `<tr><td>${row.id}</td><td>${row.date}</td><td>${row.region}</td><td>${row.category}</td><td>${row.productName} (#${row.productId})</td><td>${row.supplier}</td><td>${row.quantity}</td><td>${formatInt(row.sales)}</td></tr>`
  ).join("")}</tbody></table>`;
  $("#transaction-count").textContent = `Menampilkan ${dashboard.transactions.length} dari data transaksi terfilter`;
  $("#load-more").hidden = dashboard.transactions.length < state.limit;
}

function currentRoute() {
  const route = window.location.hash.slice(1);
  return Object.hasOwn(routes, route) ? route : "ringkasan";
}

function renderActivePage() {
  if (!dashboard) return;
  const route = currentRoute();
  Object.keys(routes).forEach((key) => {
    const view = $(`#view-${key}`);
    view.hidden = key !== route;
    view.classList.remove("is-entering");
    if (key === route) requestAnimationFrame(() => view.classList.add("is-entering"));
    const link = $(`.nav-link[data-route="${key}"]`);
    if (key === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("#page-title").textContent = routes[route].title;
  $("#page-eyebrow").textContent = routes[route].eyebrow;
  $("#page-description").textContent = routes[route].description;
  if (route === "ringkasan") {
    renderKpis();
    renderTrend();
    renderCategoryChart();
  } else if (route === "analisis") {
    renderAnalysis();
  } else {
    renderMonthlyTable();
    renderCustomerTable();
    renderProductTable();
    renderTransactions();
  }
}

function navigateToHash() {
  if (!Object.hasOwn(routes, window.location.hash.slice(1))) {
    history.replaceState(null, "", `${location.pathname}${location.search}#ringkasan`);
  }
  renderActivePage();
}

document.querySelectorAll(".nav-link, .brand").forEach((link) => link.addEventListener("click", () => {
  if (link.hash === window.location.hash) renderActivePage();
}));
window.addEventListener("hashchange", navigateToHash);

["year", "region", "category", "gender", "age", "product"].forEach((key) => {
  $(`#${key}-filter`).addEventListener("change", (event) => {
    state[key] = event.target.value;
    if (key === "category") updateProductOptions();
    state.limit = 50;
    loadDashboard();
  });
});
$("#reset-filter").addEventListener("click", () => {
  ["year", "region", "category", "gender", "age", "product"].forEach((key) => {
    state[key] = "all";
    $(`#${key}-filter`).value = "all";
  });
  state.search = "";
  state.limit = 50;
  $("#search").value = "";
  updateProductOptions();
  loadDashboard();
});
$("#search").addEventListener("input", (event) => {
  state.search = event.target.value;
  state.limit = 50;
  clearTimeout(window.searchTimer);
  window.searchTimer = setTimeout(loadDashboard, 250);
});
$("#load-more").addEventListener("click", () => { state.limit += 50; loadDashboard(); });

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  $("#theme-state").textContent = theme === "dark" ? "Gelap" : "Terang";
  localStorage.setItem("dashboard-theme", theme);
}
$("#theme-toggle").addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
setTheme(localStorage.getItem("dashboard-theme") || "light");

navigateToHash();
window.addEventListener("resize", () => {
  clearTimeout(window.resizeTimer);
  window.resizeTimer = setTimeout(renderActivePage, 150);
});

(async () => {
  try {
    await loadFilters();
    await loadDashboard();
  } catch (error) {
    $("#loading").hidden = true;
    $("#error").hidden = false;
    $("#error").textContent = `Inisialisasi gagal: ${error.message}`;
  }
})();
