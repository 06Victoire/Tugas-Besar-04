# Dashboard Penjualan (D3.js v7) — Data Asli

Dashboard BI interaktif untuk dataset Kaggle *Sales Analysis Dataset* (kanakbaghel),
skenario fiktif PT Berkah Oktavia Jaya Slebew. Dibangun sesuai Spesifikasi
Dashboard bagian 7 dan Kamus KPI (C1–C3) Tugas 1.

## Data yang dipakai (sudah dicek)

| File | Baris | Kolom | Kunci |
|---|---|---|---|
| `etl/raw/Customers.csv` | 1.000 | 7 | CustomerID (angka 1–1000) |
| `etl/raw/Orders.csv` | 2.000 | 6 | OrderID, CustomerID, ProductID |
| `etl/raw/Products.csv` | 100 | 5 | ProductID (angka 1001–1100) |

Periode 5 Nov 2022 – 3 Nov 2024 (25 bulan; 23 bulan penuh Des 2022 – Okt 2024).
Cek kualitas (ETL, `data/meta.json` `quality_log`): 0 tanggal tidak valid,
0 duplikat OrderID, 0 missing, 0 order tanpa pelanggan/produk.
TotalSales = Quantity × UnitPrice tepat 100%.
Nama dan email pelanggan **tidak diekspor** ke `data/*.json` (hanya ID, wilayah, gender).

## KPI (C1–C3, metode M3 = P75 distribusi bulanan, 23 bulan penuh)

| KPI | Jenis | Rumus | Baseline C3 (median) | Rata-rata/bulan | Target P75 |
|---|---|---|---|---|---|
| Kinerja Pendapatan | Hasil | SUM(TotalSales) | 107.217,91 | 105.463,80 | **113.590,71** |
| Volume Transaksi | Hasil | COUNT(DISTINCT OrderID) | 82 | 83,43 | **88** |
| Average Order Value (AOV) | Hasil | SUM(TotalSales) / COUNT(DISTINCT OrderID) | 1.247,35 | 1.267,28 | **1.362,74** |
| Tingkat Penjualan Produk | Pendorong | SUM(Quantity) | 418 | 422,43 | **448,5** |
| Tingkat Aktivitas Pelanggan | Pendorong | pelanggan unik bertransaksi / 1.000 pelanggan × 100% | 7,9% | 7,98% | **8,3%** |

Catatan: kolom "Nilai baseline" di C3 dokumen berisi **median** bulanan, bukan
rata-rata — sudah dicek ulang dari file, kelima median dan kelima target P75
cocok persis. Kartu KPI di dashboard menampilkan rata-rata bulanan vs target;
tabel Kamus KPI di halaman Detail menampilkan baseline C3 (median) beserta
rata-rata bulanannya.

## Struktur

```
etl/etl.py              ETL (Python/pandas): bersihkan, join, hitung target P75, tulis JSON
etl/raw/                CSV asli (Customers, Orders, Products)
data/                   keluaran ETL: orders.json, customers.json, targets.json, meta.json
index.html, css/, js/   dashboard (D3 hanya membaca data/*.json, tidak melakukan ETL)
vendor/d3.v7.9.0.min.js D3 v7 lokal (tanpa CDN, tanpa React/Observable Plot)
```

## Cara menjalankan

```bash
pip install pandas numpy
python etl/etl.py          # tanpa flag --synthetic; hasilkan ulang data/*.json
python -m http.server 8000 # lalu buka http://localhost:8000
```

`file://` tidak bisa karena browser memblokir fetch JSON.
Hosting: unggah seluruh folder ke GitHub Pages / Netlify / Vercel (statis, tanpa build).

## Pemenuhan Spesifikasi bagian 7

- **3 halaman/tab:** 1. Ringkasan Eksekutif (5 kartu KPI + tren), 2. Analisis
  (perbandingan, segmentasi, drill-down), 3. Detail dan Diagnostik
  (heatmap, tabel bulanan vs target, tabel transaksi, Kamus KPI).
- **5 KPI** terdefinisi di Kamus KPI (halaman 3), sesuai C1.
- **6 jenis visual:** garis (tren bulanan + garis target P75), bar (wilayah,
  kategori → produk), stacked 100% (komposisi kategori per wilayah),
  histogram (distribusi TotalSales), scatter (unit vs pendapatan per produk),
  heatmap (wilayah × bulan). Ditambah tabel.
- **Interaktivitas:** tooltip, 4 filter (Tahun / Wilayah / Kategori / Gender),
  cross-filtering (klik bar, segmen, legenda, titik, sel heatmap),
  brushing periode pada grafik tren, drill-down Kategori → Produk
  (label produk memakai ID karena ada 7 nama produk duplikat),
  tombol Reset, dan kartu KPI yang bisa diklik untuk mengganti metrik tren.
- **Desain:** judul grafik berupa kalimat insight dinamis, satu palet,
  status memakai ikon (▲/▼) dan teks bukan hanya warna, kontras dan fokus
  keyboard, mode terang/gelap (tombol Tema).
- **Arsitektur:** ETL terpisah dari visualisasi; D3 membaca data siap pakai
  (`data/*.json`); satu state tunggal di `js/state.js` yang disinkronkan
  ke semua grafik. D3.js v7 murni — tanpa Observable Plot dan tanpa React.
