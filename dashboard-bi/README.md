# Dashboard Penjualan — Node.js + D3.js

Dashboard BI interaktif untuk data penjualan. Express menyediakan API, D3.js
menampilkan grafik, dan ETL Node.js mengubah CSV sumber menjadi satu file data
siap pakai. Nama dan email pelanggan tidak dimasukkan ke data hasil ETL.

## Menjalankan

Jalankan perintah dari folder `dashboard-bi`:

```powershell
npm install
npm run etl
npm start
```

Buka `http://localhost:3000`. Jika CSV sumber tidak berubah, `npm run etl`
tidak perlu dijalankan setiap kali membuka dashboard.

## Navigasi dashboard

Dashboard memiliki tiga halaman yang dapat dibuka langsung melalui `#ringkasan`,
`#analisis`, dan `#detail`. Navigasi mengikuti riwayat browser; filter berlaku
di semua halaman. Pada layar kecil, menu berpindah ke navigasi bawah. Tabel
pelanggan hanya menampilkan ID dan atribut demografis, tanpa nama atau email.

## Pengujian

```powershell
npm test
```

Tes memeriksa parser tanggal, pengelompokan umur, P75, relasi data, jumlah
transaksi, dan nilai target KPI.

## Struktur folder

```text
data/
  raw/                 CSV asli yang menjadi input
  processed.json       hasil ETL yang dibaca server
public/
  index.html           struktur halaman
  styles.css           tampilan dashboard
  app.js               interaksi dan visualisasi D3
  vendor/              D3.js lokal
scripts/
  etl.js               proses CSV menjadi data siap pakai
test/
  etl.test.js          tes otomatis untuk proses ETL
server.js              server Express dan endpoint API
```

`data/raw/` adalah data sumber sebelum dibersihkan/diolah. Jangan mengeditnya
untuk memperbaiki angka dashboard secara manual; perbaiki sumber lalu jalankan
ETL kembali.

`scripts/etl.js` dan `test/etl.test.js` punya fungsi berbeda, jadi keduanya
bukan duplikat: ETL menghasilkan data, sementara tes mengecek proses dan
hasilnya agar perubahan tidak merusak KPI.
