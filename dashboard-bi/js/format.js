const loc = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["", ""] });
export const fInt = loc.format(",.0f"), fD1 = loc.format(",.1f"), fD2 = loc.format(",.2f");
export const fPct = v => fD1(v) + "%";
export function fCompact(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return fD1(v / 1e6) + " jt";
  if (a >= 1e3) return fD1(v / 1e3) + " rb";
  return fInt(v);
}
const BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const fMonth = m => `${BLN[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
export const fMonthShort = m => `${BLN[+m.slice(5) - 1]} '${m.slice(2, 4)}`;
