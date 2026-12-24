// เงินเดือนพนักงาน (Payroll): ทะเบียนเงินเดือนรายเดือน → ใบสำคัญจ่ายเงินเดือน → สร้างเป็น PV ส่งอนุมัติ
import * as XLSX from "xlsx";
import { MONTHS, num } from "./logic.js";

export const TH_MONTHS = MONTHS;
export const PAY_METHODS = ["โอน", "เช็ค", "เงินสด"];
export const runKey = (ym) => "pay-" + ym; // ym = "2026-10" (ค.ศ.)
export const payRef = (ym) => "PAY-" + ym;
export const ymLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return { month: TH_MONTHS[m - 1], year: y + 543 }; };
export const slashDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}/${+y + 543}`; };

export const blankRow = (e) => ({ eid: e ? e.id : "", start: e ? e.startDate || "" : "", uid: "", name: e ? e.name : "", nick: e ? e.nick || "" : "", instal: e ? e.instal || 0 : 0, salary: e ? e.salary || 0 : 0, ot: 0, bonus: 0, adv: 0, advOt: 0, ss: e ? e.ss || 0 : 0, payBy: e ? e.payBy || "โอน" : "โอน", note: "" });
export const gross = (r) => num(r.salary) + num(r.ot) + num(r.bonus);
export const deduct = (r) => num(r.adv) + num(r.advOt) + num(r.ss);
export const netOf = (r) => gross(r) - deduct(r);
export function totals(rows) {
  const t = { salary: 0, ot: 0, bonus: 0, gross: 0, adv: 0, advOt: 0, ss: 0, ded: 0, net: 0, n: rows.length, by: { "โอน": 0, "เช็ค": 0, "เงินสด": 0 } };
  for (const r of rows) {
    t.salary += num(r.salary); t.ot += num(r.ot); t.bonus += num(r.bonus); t.adv += num(r.adv); t.advOt += num(r.advOt); t.ss += num(r.ss);
    t.gross += gross(r); t.ded += deduct(r); t.net += netOf(r); t.by[r.payBy] = (t.by[r.payBy] || 0) + netOf(r);
  }
  return t;
}

// แปลงยอดรวมเป็นบรรทัด PV (ยอดสุทธิที่จ่ายจริง: หักรายการหักออกจากเงินเดือน → โบนัส → OT ตามลำดับ)
export function pvLines(rows, ym, cats, cashDed) {
  const t = totals(rows), { month, year } = ymLabel(ym);
  const dedAmt = cashDed == null ? t.ded : cashDed;
  const L = [
    { desc: `เงินเดือนพนักงาน ประจำเดือน ${month} ${year}`, cat: cats.salary, amt: t.salary },
    { desc: `โบนัสพนักงาน เดือน ${month} ${year}`, cat: cats.bonus || cats.salary, amt: t.bonus },
    { desc: `ค่าล่วงเวลา (OT) เดือน ${month} ${year}`, cat: cats.ot, amt: t.ot }
  ];
  let rem = dedAmt;
  for (const l of L) { const k = Math.min(l.amt, rem); l.amt -= k; rem -= k; }
  const parts = cashDed == null
    ? [t.adv && `เบิกล่วงหน้า ${t.adv.toLocaleString("th-TH")}`, t.advOt && `เบิกล่วงหน้า OT ${t.advOt.toLocaleString("th-TH")}`, t.ss && `ประกันสังคม ${t.ss.toLocaleString("th-TH")}`].filter(Boolean)
    : [t.ss && `ประกันสังคม ${t.ss.toLocaleString("th-TH")}`, dedAmt - t.ss > 0 && `หักอื่น ๆ ${(dedAmt - t.ss).toLocaleString("th-TH")}`].filter(Boolean);
  const out = L.filter((l) => l.amt > 0);
  if (out[0] && (parts.length || cashDed != null)) out[0].remark = `ยอดจ่ายหลังหัก: ${parts.join(", ")} · พนักงาน ${t.n} คน`;
  return out;
}

// ---------- อ่านไฟล์ Excel ----------
const norm = (s) => String(s || "").replace(/^(นาย|นางสาว|นาง|น\.ส\.|นส\.)\s*/, "").replace(/\s+/g, "");
const lastName = (s) => String(s || "").trim().split(/\s+/).pop();
export const sameName = (a, b) => norm(a) === norm(b) || (lastName(a) && lastName(a) === lastName(b));
const sheets = async (file) => { const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true }); return wb.SheetNames.map((n) => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) })); };

// วันที่จาก Excel (รองรับปีที่พิมพ์เป็น พ.ศ.) → "YYYY-MM-DD" ค.ศ.
const toISODate = (v) => {
  if (!v) return "";
  let y, m, d;
  if (v instanceof Date) { const x = new Date(v.getTime() + 12 * 3600e3); y = x.getUTCFullYear(); m = x.getUTCMonth() + 1; d = x.getUTCDate(); }
  else { const q = String(v).match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/); if (!q) return ""; d = +q[1]; m = +q[2]; y = +q[3]; }
  if (y > 2400) y -= 543;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};
// อายุงานเต็มเดือน นับถึงวันที่ ref (สูงสุด 12 เดือน)
export const serviceMonths = (start, ref) => {
  if (!start || !ref) return 12;
  const [sy, sm, sd] = start.split("-").map(Number), [ry, rm, rd] = ref.split("-").map(Number);
  return Math.max(0, Math.min(12, (ry - sy) * 12 + (rm - sm) - (rd < sd ? 1 : 0)));
};
// คำนวณโบนัส: method "months" = เงินเดือน × k เดือน × (อายุงาน/12) · "pool" = แบ่งยอดตามเงินเดือน × อายุงาน
export function calcBonus(rows, { method, k, pool, round, ref }) {
  const w = rows.map((r) => ({ r, mo: r.mo != null ? r.mo : serviceMonths(r.start, ref), sal: num(r.salary) }));
  const wt = w.reduce((a, x) => a + x.sal * (x.mo / 12), 0);
  const rd = (v) => (round > 0 ? Math.round(v / round) * round : Math.round(v * 100) / 100);
  return w.map((x) => ({ ...x, factor: x.mo / 12, bonus: rd(method === "pool" ? (wt ? num(pool) * (x.sal * x.mo / 12) / wt : 0) : x.sal * num(k) * (x.mo / 12)) }));
}

// ประวัติพนักงาน: หัวตารางมี "ชื่อ-นามสกุล" และ "เงินเดือนปัจจุบัน"
export async function readEmployees(file) {
  for (const sh of await sheets(file)) {
    const hi = sh.rows.findIndex((r) => r.some((c) => String(c || "").replace(/\s/g, "") === "ชื่อ-นามสกุล") && r.some((c) => /เงินเดือนปัจจุบัน/.test(String(c || ""))));
    if (hi < 0) continue;
    const h = sh.rows[hi].map((c) => String(c || "").replace(/\s/g, ""));
    const col = (re) => h.findIndex((x) => re.test(x));
    const [cn, cnick, cpos, csal, css, cst] = [col(/^ชื่อ-นามสกุล/), col(/ชื่อเล่น/), col(/ตำแหน่ง/), col(/เงินเดือนปัจจุบัน/), col(/ประกันสังคม/), col(/วันเริ่มงาน/)];
    const out = [];
    for (const r of sh.rows.slice(hi + 1)) {
      if (!r[cn] || typeof r[cn] !== "string" || /^รวม/.test(r[cn])) continue;
      out.push({ name: String(r[cn]).trim(), nick: String(r[cnick] || "").trim(), position: String(r[cpos] || "").trim(), salary: num(r[csal]), ss: typeof r[css] === "number" ? r[css] : 0, payBy: "โอน", active: true, startDate: toISODate(cst >= 0 ? r[cst] : null) });
    }
    return out;
  }
  throw new Error("ไม่พบตารางประวัติพนักงาน (ต้องมีหัวคอลัมน์ ชื่อ-นามสกุล และ เงินเดือนปัจจุบัน)");
}

// ทะเบียนเงินเดือน: หัว "ชื่อ - นามสกุล" + เงินเดือน/OT/โบนัส/หัก…
export async function readRegister(file) {
  for (const sh of await sheets(file)) {
    const hi = sh.rows.findIndex((r) => r.some((c) => String(c || "").replace(/\s/g, "") === "ชื่อ-นามสกุล"));
    if (hi < 0) continue;
    const head = [0, 1].map((k) => (sh.rows[hi + k] || []).map((c) => String(c || "").replace(/\s/g, "")));
    const find = (re) => { for (const hh of [head[1], head[0]]) { const i = hh.findIndex((x) => re.test(x)); if (i >= 0) return i; } return -1; };
    const c = { name: head[0].findIndex((x) => x === "ชื่อ-นามสกุล"), salary: find(/^เงินเดือน$/), ot: find(/^OT$/i), bonus: find(/^โบนัส$/), adv: find(/^หักเบิกล่วงหน้า$/), advOt: find(/^หักเบิกล่วงหน้าOT$/i), ss: find(/^ประกันสังคม$/) };
    let ym = "";
    for (const r of sh.rows.slice(0, hi)) {
      const s = r.map((x) => String(x || "")).join(" ");
      const m = s.match(/ประจำเดือน\s*(\S+)\s*(\d{4})/);
      if (m && TH_MONTHS.indexOf(m[1]) >= 0) ym = `${+m[2] - 543}-${String(TH_MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}`;
    }
    const rows = [];
    for (const r of sh.rows.slice(hi + 2)) {
      const nm = r[c.name];
      if (!nm || typeof nm !== "string") continue;
      if (/^รวม/.test(nm.trim())) break;
      const g = (i) => (i >= 0 ? num(r[i]) : 0);
      rows.push({ name: nm.trim(), salary: g(c.salary), ot: g(c.ot), bonus: g(c.bonus), adv: g(c.adv), advOt: g(c.advOt), ss: g(c.ss) });
    }
    return { ym, rows };
  }
  throw new Error("ไม่พบตารางทะเบียนเงินเดือน (ต้องมีหัวคอลัมน์ ชื่อ - นามสกุล)");
}
