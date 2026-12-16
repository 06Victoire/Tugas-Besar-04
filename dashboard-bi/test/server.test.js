const test = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("../server");

test("AOV KPI uses filtered transactions including partial months", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const getDashboard = async (year) => {
    const params = new URLSearchParams({
      year,
      region: "Central",
      category: "Apparel",
      gender: "Female",
      age: "45–54",
      product: "1058"
    });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/dashboard?${params}`);
    assert.equal(response.status, 200);
    return response.json();
  };

  const year2022 = await getDashboard("2022");
  assert.equal(year2022.kpis.aov, 599.96);
  assert.equal(year2022.transactions.some((order) => order.id === 1492), true);
  assert.equal(year2022.monthly.find((month) => month.month === "2022-11").aov, 599.96);
  assert.equal(year2022.monthly.find((month) => month.month === "2022-12").aov, null);

  const year2023 = await getDashboard("2023");
  assert.equal(year2023.kpis.aov, null);
  assert.equal(year2023.monthly.every((month) => month.aov === null), true);
});
