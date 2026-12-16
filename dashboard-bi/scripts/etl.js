const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

function readCsv(file) {
  return parse(fs.readFileSync(file, "utf8"), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true
  }).filter((row) => Object.values(row).some((value) => String(value).trim() !== ""));
}

function parseDate(value) {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(value).trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return { date: date.toISOString().slice(0, 10), month: `${year}-${month}` };
}

function ageBand(age) {
  if (age < 25) return "18–24";
  if (age < 35) return "25–34";
  if (age < 45) return "35–44";
  if (age < 55) return "45–54";
  if (age < 65) return "55–64";
  return "65+";
}

function percentile75(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const position = (sorted.length - 1) * 0.75;
  const base = Math.floor(position);
  const rest = position - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function buildDataset(rawDir) {
  const customerRows = readCsv(path.join(rawDir, "Customers.csv"));
  const orderRows = readCsv(path.join(rawDir, "Orders.csv"));
  const productRows = readCsv(path.join(rawDir, "Products.csv"));

  const customers = customerRows.map((row) => {
    const age = Number(row.Age);
    return {
      id: Number(row.CustomerID),
      region: String(row.Region).trim(),
      gender: String(row.Gender).trim(),
      age,
      ageBand: ageBand(age)
    };
  });

  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));
  const products = productRows.map((row) => ({
    id: Number(row.ProductID),
    name: String(row.ProductName).trim(),
    category: String(row.Category).trim(),
    unitPrice: Number(row.UnitPrice),
    supplier: String(row.Supplier).trim()
  }));
  const productMap = new Map(products.map((product) => [product.id, product]));

  const seenIds = new Set();
  const orders = [];
  let invalidDate = 0;
  let duplicateId = 0;
  let missingRelation = 0;

  orderRows.forEach((row) => {
    const id = Number(row.OrderID);
    if (seenIds.has(id)) {
      duplicateId += 1;
      return;
    }
    seenIds.add(id);
    const customer = customerMap.get(Number(row.CustomerID));
    const product = productMap.get(Number(row.ProductID));
    const parsedDate = parseDate(row.OrderDate);
    if (!parsedDate) {
      invalidDate += 1;
      return;
    }
    if (!customer || !product) {
      missingRelation += 1;
      return;
    }
    const quantity = Number(row.Quantity);
    const sales = Number(row.TotalSales);
    if (!Number.isFinite(quantity) || !Number.isFinite(sales) || quantity <= 0) return;
    orders.push({
      id,
      date: parsedDate.date,
      month: parsedDate.month,
      customerId: customer.id,
      region: customer.region,
      gender: customer.gender,
      ageBand: customer.ageBand,
      productId: product.id,
      productName: product.name,
      category: product.category,
      supplier: product.supplier,
      quantity,
      sales
    });
  });

  orders.sort((a, b) => a.date.localeCompare(b.date));
  const months = [...new Set(orders.map((order) => order.month))].sort();
  const dateMin = orders[0]?.date;
  const dateMax = orders.at(-1)?.date;
  const partialMonths = [];
  if (dateMin && Number(dateMin.slice(8)) !== 1) partialMonths.push(dateMin.slice(0, 7));
  if (dateMax) {
    const next = new Date(`${dateMax}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), 0)).getUTCDate();
    if (Number(dateMax.slice(8)) !== lastDay) partialMonths.push(dateMax.slice(0, 7));
  }
  const baselineMonths = months.filter((month) => !partialMonths.includes(month));

  const monthly = baselineMonths.map((month) => {
    const rows = orders.filter((order) => order.month === month);
    const revenue = rows.reduce((total, row) => total + row.sales, 0);
    const orderCount = new Set(rows.map((row) => row.id)).size;
    return {
      month,
      revenue,
      orders: orderCount,
      aov: orderCount ? revenue / orderCount : 0,
      units: rows.reduce((total, row) => total + row.quantity, 0),
      active: new Set(rows.map((row) => row.customerId)).size / customers.length * 100
    };
  });

  const metricValues = (key) => monthly.map((row) => row[key]);
  const mean = (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return 0;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const targets = {};
  ["revenue", "orders", "aov", "units", "active"].forEach((key) => {
    const values = metricValues(key);
    targets[key] = {
      baseline: Number(mean(values).toFixed(2)),
      median: Number(median(values).toFixed(2)),
      target: Number(percentile75(values).toFixed(2))
    };
  });

  return {
    orders,
    customers,
    products,
    months,
    years: [...new Set(months.map((month) => month.slice(0, 4)))].sort(),
    regions: [...new Set(customers.map((customer) => customer.region))].sort(),
    categories: [...new Set(products.map((product) => product.category))].sort(),
    genders: [...new Set(customers.map((customer) => customer.gender))].sort(),
    ageBands: ["18–24", "25–34", "35–44", "45–54", "55–64", "65+"],
    targets,
    meta: {
      source: "Sales Analysis Dataset",
      dateMin,
      dateMax,
      partialMonths,
      baselinePeriod: [baselineMonths[0], baselineMonths.at(-1)],
      baselineMonths: baselineMonths.length,
      quality: { invalidDate, duplicateId, missingRelation, orders: orders.length },
      customers: customers.length,
      products: products.length
    }
  };
}

function loadDataset(dataDir) {
  const processed = path.join(dataDir, "processed.json");
  if (fs.existsSync(processed)) {
    return JSON.parse(fs.readFileSync(processed, "utf8"));
  }
  return buildDataset(path.join(dataDir, "raw"));
}

function runEtl() {
  const root = path.resolve(__dirname, "..");
  const dataDir = path.join(root, "data");
  const dataset = buildDataset(path.join(dataDir, "raw"));
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, "processed.json"), JSON.stringify(dataset, null, 2), "utf8");
  console.log(JSON.stringify({ orders: dataset.orders.length, customers: dataset.customers.length, products: dataset.products.length, baseline: dataset.meta.baselineMonths }, null, 2));
  return dataset;
}

module.exports = { buildDataset, loadDataset, parseDate, ageBand, percentile75 };

if (require.main === module) runEtl();
