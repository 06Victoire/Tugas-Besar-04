import { fInt, fD1, fD2, fCompact } from "./format.js";
// Kamus KPI (selaras dengan Tugas 1, bagian C1)
export const METRICS = {
  revenue: { label: "Kinerja Pendapatan", short: "Pendapatan", type: "Hasil", unit: "mata uang",
    fmt: fInt, fmtC: fCompact, formula: "SUM(TotalSales)", agg: "sum",
    def: "Total pendapatan dari seluruh transaksi penjualan.", src: "Orders.TotalSales, Orders.OrderDate", dims: "Bulan, wilayah, kategori produk" },
  orders: { label: "Volume Transaksi", short: "Transaksi", type: "Hasil", unit: "transaksi",
    fmt: fInt, fmtC: fInt, formula: "COUNT(DISTINCT OrderID)", agg: "sum",
    def: "Jumlah transaksi penjualan dalam suatu periode.", src: "Orders.OrderID, Orders.OrderDate", dims: "Bulan, wilayah, kategori produk" },
  aov: { label: "Average Order Value (AOV)", short: "AOV", type: "Hasil", unit: "per transaksi",
    fmt: fD2, fmtC: fCompact, formula: "SUM(TotalSales) / COUNT(DISTINCT OrderID)", agg: "ratio",
    def: "Rata-rata nilai penjualan setiap transaksi.", src: "Orders.TotalSales, Orders.OrderID, Orders.OrderDate", dims: "Bulan, wilayah, kategori produk" },
  units: { label: "Tingkat Penjualan Produk", short: "Unit terjual", type: "Pendorong", unit: "unit",
    fmt: fInt, fmtC: fInt, formula: "SUM(Quantity)", agg: "sum",
    def: "Jumlah keseluruhan unit produk yang terjual.", src: "Orders.Quantity, Orders.ProductID, Orders.OrderDate", dims: "Bulan, kategori, nama produk, pemasok" },
  active: { label: "Tingkat Aktivitas Pelanggan", short: "Pelanggan aktif", type: "Pendorong", unit: "% pelanggan",
    fmt: v => fD1(v) + "%", fmtC: v => fD1(v) + "%", formula: "Pelanggan unik bertransaksi / pelanggan terdaftar x 100%", agg: "mean",
    def: "Persentase pelanggan terdaftar yang bertransaksi dalam suatu bulan.", src: "Orders.CustomerID, Orders.OrderDate, Customers.CustomerID", dims: "Bulan, wilayah, gender" },
};
export const METRIC_KEYS = Object.keys(METRICS);
