"""ETL Dashboard Penjualan (dipisah dari visualisasi).
Input : etl/raw/Customers.csv, Orders.csv, Products.csv   (CSV asli Kaggle)
Output: data/orders.json, customers.json, targets.json, meta.json  (siap pakai untuk D3)

Jalankan:  python etl/etl.py            (membaca etl/raw)
           python etl/etl.py --raw PATH (folder CSV lain)
"""
import argparse, json, pathlib, sys
import numpy as np, pandas as pd

ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument("--raw", default=str(ROOT / "etl" / "raw"))
ap.add_argument("--synthetic", action="store_true", help="tandai data sebagai contoh")
args = ap.parse_args()
raw = pathlib.Path(args.raw)

def load(name):
    df = pd.read_csv(raw / name)
    df.columns = [c.strip() for c in df.columns]
    return df

def pick(df, *cands, required=True):
    low = {c.lower().replace("_", "").replace(" ", ""): c for c in df.columns}
    for c in cands:
        if c.lower() in low: return low[c.lower()]
    if required: sys.exit(f"Kolom {cands} tidak ditemukan. Kolom tersedia: {list(df.columns)}")
    return None

cu, od, pr = load("Customers.csv"), load("Orders.csv"), load("Products.csv")
log = {}  # catatan kualitas data

# --- Orders ---
c_oid, c_cid, c_pid = pick(od, "OrderID"), pick(od, "CustomerID"), pick(od, "ProductID")
c_date, c_qty = pick(od, "OrderDate", "Order Date", "Date"), pick(od, "Quantity", "Qty")
c_sales = pick(od, "TotalSales", "Total Sales", "Sales")
log["orders_raw"] = len(od)
od["_d"] = pd.to_datetime(od[c_date], format="%d-%m-%Y", errors="coerce")
bad = od["_d"].isna(); 
if bad.any(): od.loc[bad, "_d"] = pd.to_datetime(od.loc[bad, c_date], dayfirst=True, errors="coerce")
log["tanggal_tidak_valid_dibuang"] = int(od["_d"].isna().sum())
log["duplikat_orderid_dibuang"] = int(od.duplicated(c_oid).sum())
od = od.dropna(subset=["_d", c_cid, c_pid, c_qty, c_sales]).drop_duplicates(c_oid)
log["missing_value_dibuang"] = log["orders_raw"] - log["tanggal_tidak_valid_dibuang"] - log["duplikat_orderid_dibuang"] - len(od)
od = od[(od[c_qty] > 0) & (od[c_sales] >= 0)]

# --- Customers (hanya kolom agregat; nama/email/CustomerSince sengaja TIDAK diekspor) ---
k_cid, k_reg = pick(cu, "CustomerID"), pick(cu, "Region")
k_gen = pick(cu, "Gender", "Sex", required=False)
cu = cu.drop_duplicates(k_cid)
cust = pd.DataFrame({"id": cu[k_cid], "r": cu[k_reg].astype(str).str.strip().str.title()})
cust["g"] = cu[k_gen].astype(str).str.strip().str.title() if k_gen else "Tidak ada"

# --- Products ---
p_pid, p_name, p_cat = pick(pr, "ProductID"), pick(pr, "ProductName", "Product Name"), pick(pr, "Category")
p_sup = pick(pr, "Supplier", "Pemasok", required=False)
pr = pr.drop_duplicates(p_pid)
prod = pd.DataFrame({"p": pr[p_pid], "pn": pr[p_name].astype(str).str.strip(), "cat": pr[p_cat].astype(str).str.strip()})
prod["sup"] = pr[p_sup].astype(str).str.strip() if p_sup else "Tidak ada"

# --- Join ---
f = (od.rename(columns={c_oid: "id", c_cid: "c", c_pid: "p", c_qty: "q", c_sales: "s"})
       [["id", "c", "p", "q", "s", "_d"]]
       .merge(cust.rename(columns={"id": "c"}), on="c", how="left")
       .merge(prod, on="p", how="left"))
log["order_tanpa_pelanggan_atau_produk"] = int(f[["r", "cat"]].isna().any(axis=1).sum())
f = f.dropna(subset=["r", "cat"])
f["d"] = f["_d"].dt.strftime("%Y-%m-%d"); f["m"] = f["_d"].dt.strftime("%Y-%m")
f["s"] = f["s"].round(2); f["q"] = f["q"].astype(int)
f = f.sort_values("d")[["id", "d", "m", "c", "r", "g", "p", "pn", "cat", "sup", "q", "s"]]

# --- Bulan penuh & target P75 (metode M3) ---
dmin, dmax = od["_d"].min(), od["_d"].max()
months = sorted(f["m"].unique())
partial = set()
if dmin.day > 1: partial.add(dmin.strftime("%Y-%m"))
if (dmax + pd.Timedelta(days=1)).month == dmax.month: partial.add(dmax.strftime("%Y-%m"))
base_months = [m for m in months if m not in partial]

n_cust = len(cust)
g = f.groupby("m")
mon = pd.DataFrame({
    "revenue": g["s"].sum(), "orders": g["id"].nunique(), "units": g["q"].sum(),
    "active": g["c"].nunique() / n_cust * 100})
mon["aov"] = mon["revenue"] / mon["orders"]
b = mon.loc[base_months]
kpis = {}
for k in ["revenue", "orders", "aov", "units", "active"]:
    # baseline = rata-rata bulanan (dipakai kartu KPI & B3); median dicatat juga
    # karena kolom "Nilai baseline" di C3 dokumen Tugas 1 berisi median bulanan.
    kpis[k] = {"baseline": round(float(b[k].mean()), 2),
               "median": round(float(b[k].median()), 2),
               "target": round(float(np.percentile(b[k], 75)), 2)}

targets = {"method": "M3 - Persentil ke-75 distribusi bulanan",
           "baseline_period": [base_months[0], base_months[-1]], "baseline_months": len(base_months),
           "partial_months": sorted(partial), "kpis": kpis}
meta = {"source": "kaggle.com/datasets/kanakbaghel/sales-analysis-dataset",
        "synthetic": bool(args.synthetic), "date_min": dmin.strftime("%Y-%m-%d"), "date_max": dmax.strftime("%Y-%m-%d"),
        "rows": len(f), "customers": n_cust, "products": len(prod), "quality_log": log,
        "has_gender": bool(k_gen), "has_supplier": bool(p_sup)}

(ROOT / "data").mkdir(exist_ok=True)
def dump(name, obj): (ROOT / "data" / name).write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
dump("orders.json", f.to_dict("records")); dump("customers.json", cust.to_dict("records"))
dump("targets.json", targets); dump("meta.json", meta)
print(json.dumps({"meta": meta, "targets": targets}, indent=1, ensure_ascii=False))
