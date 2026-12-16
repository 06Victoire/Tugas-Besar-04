const express = require("express");
const path = require("path");
const { loadDataset } = require("./scripts/etl");

const app = express();
const port = Number(process.env.PORT || 3000);
const dataset = loadDataset(path.join(__dirname, "data"));
const customerById = new Map(dataset.customers.map((customer) => [customer.id, customer]));

app.disable("x-powered-by");
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function applyFilters(state) {
  const year = state.year || "all";
  const regions = state.region && state.region !== "all" ? String(state.region).split(",").filter(Boolean) : [];
  const categories = state.category && state.category !== "all" ? String(state.category).split(",").filter(Boolean) : [];
  const genders = state.gender && state.gender !== "all" ? String(state.gender).split(",").filter(Boolean) : [];
  const age = state.age || "all";
  const product = state.product || "all";
  const search = (state.search || "").trim().toLowerCase();

  return dataset.orders.filter((order) => {
    if (year !== "all" && !order.date.startsWith(year)) return false;
    if (regions.length && !regions.includes(order.region)) return false;
    if (categories.length && !categories.includes(order.category)) return false;
    if (genders.length && !genders.includes(order.gender)) return false;
    if (product !== "all" && String(order.productId) !== String(product)) return false;
    if (age !== "all") {
      const customer = customerById.get(order.customerId);
      if (!customer || customer.ageBand !== age) return false;
    }
    if (search) {
      const haystack = [order.id, order.productName, order.region, order.category, order.supplier, order.customerId]
        .join(" ").toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function distinct(values) {
  return new Set(values).size;
}

function monthlyData(rows, denominator) {
  const months = dataset.months;
  return months.map((month) => {
    const monthRows = rows.filter((row) => row.month === month);
    const revenue = sum(monthRows.map((row) => row.sales));
    const orders = distinct(monthRows.map((row) => row.id));
    const units = sum(monthRows.map((row) => row.quantity));
    const customers = distinct(monthRows.map((row) => row.customerId));
    return {
      month,
      revenue,
      orders,
      units,
      aov: orders ? revenue / orders : null,
      active: denominator ? customers / denominator * 100 : 0,
      partial: dataset.meta.partialMonths.includes(month)
    };
  });
}

function formatApiDashboard(state) {
  state = {
    ...state,
    year: state.year || "all",
    region: state.region || "all",
    category: state.category || "all",
    gender: state.gender || "all",
    age: state.age || "all",
    product: state.product || "all",
    search: state.search || "",
    limit: state.limit || 50
  };
  const rows = applyFilters(state);
  const monthly = monthlyData(rows, 1000);
  const fullMonths = monthly.filter((row) => !row.partial);
  const visibleFull = fullMonths.filter((row) => state.year === "all" || row.month.startsWith(state.year));
  const currentMonthly = visibleFull.length ? visibleFull : monthly.filter((row) => state.year === "all" || row.month.startsWith(state.year));

  const completeMonthly = currentMonthly.filter((row) => !row.partial);
  const useMonthly = completeMonthly.length ? completeMonthly : currentMonthly;
  const mean = (key) => useMonthly.length
    ? sum(useMonthly.map((row) => row[key])) / useMonthly.length
    : 0;
  const filteredRevenue = sum(rows.map((row) => row.sales));
  const filteredOrders = distinct(rows.map((row) => row.id));
  const kpis = {
    revenue: mean("revenue"),
    orders: mean("orders"),
    aov: filteredOrders ? filteredRevenue / filteredOrders : null,
    units: mean("units"),
    active: mean("active")
  };

  const regionMap = new Map(dataset.regions.map((region) => [region, { region, revenue: 0, orders: 0, units: 0 }]));
  const categoryMap = new Map(dataset.categories.map((category) => [category, { category, revenue: 0, orders: 0, units: 0 }]));
  rows.forEach((row) => {
    const region = regionMap.get(row.region);
    region.revenue += row.sales;
    region.orders += 1;
    region.units += row.quantity;
    const category = categoryMap.get(row.category);
    category.revenue += row.sales;
    category.orders += 1;
    category.units += row.quantity;
  });

  const categoryMonthMap = new Map(currentMonthly.map((row) => [
    row.month,
    { month: row.month, ...Object.fromEntries(dataset.categories.map((category) => [category, 0])) }
  ]));
  rows.forEach((row) => {
    const entry = categoryMonthMap.get(row.month);
    if (entry) entry[row.category] += row.sales;
  });

  const customerIdsInRows = new Set(rows.map((row) => row.customerId));
  const customerDetailMap = new Map();
  rows.forEach((row) => {
    if (!customerDetailMap.has(row.customerId)) {
      const customer = customerById.get(row.customerId);
      customerDetailMap.set(row.customerId, {
        customerId: row.customerId,
        region: customer.region,
        gender: customer.gender,
        ageBand: customer.ageBand,
        transactions: 0,
        units: 0,
        revenue: 0
      });
    }
    const detail = customerDetailMap.get(row.customerId);
    detail.transactions += 1;
    detail.units += row.quantity;
    detail.revenue += row.sales;
  });
  const genderMap = new Map(dataset.genders.map((gender) => [gender, { gender, customers: 0 }]));
  dataset.customers.forEach((customer) => {
    if (customerIdsInRows.has(customer.id) && genderMap.has(customer.gender)) {
      genderMap.get(customer.gender).customers += 1;
    }
  });

  const ageMap = new Map();
  dataset.customers.forEach((customer) => {
    if (customerIdsInRows.has(customer.id)) {
      if (!ageMap.has(customer.ageBand)) ageMap.set(customer.ageBand, { age: customer.ageBand, customers: 0 });
      ageMap.get(customer.ageBand).customers += 1;
    }
  });

  const customerTransactions = new Map();
  rows.forEach((row) => customerTransactions.set(row.customerId, (customerTransactions.get(row.customerId) || 0) + 1));
  const frequencyMap = new Map();
  customerTransactions.forEach((count) => {
    const band = count <= 2 ? "1–2" : count <= 5 ? "3–5" : "6+";
    frequencyMap.set(band, (frequencyMap.get(band) || 0) + 1);
  });

  const productMap = new Map();
  const productDetailMap = new Map(dataset.products.map((product) => [product.id, {
    productId: product.id,
    productName: product.name,
    category: product.category,
    supplier: product.supplier,
    unitPrice: product.unitPrice,
    revenue: 0,
    units: 0,
    transactions: 0
  }]));
  rows.forEach((row) => {
    if (!productMap.has(row.productId)) {
      productMap.set(row.productId, {
        productId: row.productId,
        productName: row.productName,
        category: row.category,
        revenue: 0,
        units: 0,
        orders: 0
      });
    }
    const item = productMap.get(row.productId);
    item.revenue += row.sales;
    item.units += row.quantity;
    item.orders += 1;
    const detail = productDetailMap.get(row.productId);
    detail.revenue += row.sales;
    detail.units += row.quantity;
    detail.transactions += 1;
  });

  return {
    meta: dataset.meta,
    targets: dataset.targets,
    kpis,
    monthly,
    currentMonthly,
    regions: [...regionMap.values()],
    categories: [...categoryMap.values()],
    categoryMonthly: [...categoryMonthMap.values()],
    genders: [...genderMap.values()],
    ages: [...ageMap.values()].sort((a, b) => a.age.localeCompare(b.age)),
    frequencies: [...frequencyMap.entries()].map(([band, customers]) => ({ band, customers })).sort((a, b) => a.band.localeCompare(b.band)),
    topProducts: [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 15),
    customerDetails: [...customerDetailMap.values()].sort((a, b) => b.revenue - a.revenue),
    productDetails: [...productDetailMap.values()].sort((a, b) => a.productName.localeCompare(b.productName)),
    transactions: rows.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, Number(state.limit || 50))
  };
}

app.get("/api/dashboard", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(formatApiDashboard(req.query));
});

app.get("/api/filters", (_req, res) => {
  res.json({
    years: dataset.years,
    regions: dataset.regions,
    categories: dataset.categories,
    genders: dataset.genders,
    ages: dataset.ageBands,
    products: dataset.products
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", orders: dataset.orders.length, customers: dataset.customers.length });
});

if (require.main === module) {
  app.listen(port, "127.0.0.1", () => {
    console.log(`Dashboard BI tersedia di http://localhost:${port}`);
  });
}

module.exports = { app };
