const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { buildDataset, parseDate, ageBand, percentile75 } = require("../scripts/etl");

test("parseDate menerima format DD-MM-YYYY", () => {
  assert.deepEqual(parseDate("21-11-2022"), { date: "2022-11-21", month: "2022-11" });
  assert.equal(parseDate("tanggal-salah"), null);
});

test("ageBand mengelompokkan usia", () => {
  assert.equal(ageBand(18), "18–24");
  assert.equal(ageBand(35), "35–44");
  assert.equal(ageBand(65), "65+");
});

test("P75 dihitung dari nilai bulanan", () => {
  assert.equal(percentile75([1, 2, 3, 4]), 3.25);
});

test("dataset memiliki relasi, periode, dan target yang konsisten", () => {
  const dataset = buildDataset(path.join(__dirname, "..", "data", "raw"));
  assert.equal(dataset.customers.length, 1000);
  assert.equal(dataset.products.length, 100);
  assert.equal(dataset.orders.length, 2000);
  assert.equal(dataset.orders.filter((order) => order.productId === 1001).length, 35);
  assert.equal(dataset.orders.filter((order) => order.productId === 1088).length, 33);
  assert.equal(dataset.meta.partialMonths.join(","), "2022-11,2024-11");
  assert.equal(dataset.meta.baselineMonths, 23);
  assert.equal(dataset.targets.revenue.target, 113590.71);
  assert.equal(dataset.targets.orders.target, 88);
  assert.equal(dataset.targets.aov.target, 1362.74);
  assert.equal(dataset.targets.units.target, 448.5);
  assert.equal(dataset.targets.active.target, 8.3);
});
