// นำเข้าข้อมูลจากไฟล์ Excel เดิม (ระบบบันทึกรับ-จ่าย PV/PC/RV/AP) และส่งออกเป็น Excel
import * as XLSX from "xlsx";
import { DEFAULT_CONFIG, num, uid, TYPE_KEYS, sortEntries, withBalance, apStatus, partyOf } from "./logic.js";

const s = (v) => (v == null ? "" : String(v).trim());
const pad = (n) => String(n).padStart(2, "0");
function isoOf(v) {
  if (v == null || v === "") return "";
  let d;
  if (v instanceof Date) d = v;
  else if (typeof v === "number") d = new Date(Math.round((v - 25569) * 86400000));
  else {
    const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return "";
    let y = +m[3]; if (y > 2400) y -= 543;
    return `${y}-${pad(m[2])}-${pad(m[1])}`;
  }
  // SheetJS ให้วันที่เป็นเวลาท้องถิ่น อ่านค่าแบบเวลาท้องถิ่นกันวันเลื่อน
  let y = d.getFullYear(), mo = d.getMonth() + 1, da = d.getDate();
  if (d.getHours() >= 12) { const n = new Date(d.getTime() + 12 * 3600000); y = n.getFullYear(); mo = n.getMonth() + 1; da = n.getDate(); }
  if (y > 2400) y -= 543;
  return `${y}-${pad(mo)}-${pad(da)}`;
}

export async function readWorkbook(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { cellDates: true });
  const cellV = (name, addr) => { const w = wb.Sheets[name]; const c = w && w[addr]; return c ? c.v : null; };
  const sheet = (name) => wb.Sheets[name] ? XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }) : null;

  const log = sheet("บันทึกรายการ");
  if (!log) throw new Error("ไม่พบชีต 'บันทึกรายการ' ในไฟล์นี้");

  const entries = [];
  const lineOf = new Map();
  let ts = Date.now() - 1e7;
  for (let i = 4; i < log.length; i++) {
    const r = log[i] || [];
    const type = s(r[1]).toUpperCase();
    const date = isoOf(r[0]);
    if (!TYPE_KEYS.includes(type) || !date) continue;
    const docNo = s(r[16]) || s(r[3]);
    if (!docNo || docNo.startsWith("⚠")) continue;
    const line = (lineOf.get(docNo) || 0) + 1;
    lineOf.set(docNo, line);
    const cat = s(r[9]) || s(r[8]);
    entries.push({
      id: "x" + uid(), date, type, docNo, line,
      company: s(r[4]), payee: s(r[5]), desc: s(r[6]), qty: num(r[7]) || "",
      cat: cat.startsWith("❓") ? "" : cat, ref: s(r[10]), payBy: s(r[11]),
      rec: num(r[12]), paid: num(r[13]), remark: s(r[15]), ts: ts++
    });
  }

  const config = { ...DEFAULT_CONFIG };
  const cats = sheet("หมวดบัญชี");
  if (cats) {
    const list = [], keys = [];
    for (let i = 4; i < cats.length; i++) {
      const r = cats[i] || [];
      if (s(r[0]).startsWith("หมวด")) list.push(s(r[0]));
      if (s(r[4]) && s(r[6]) && !s(r[4]).startsWith("คำค้น")) keys.push({ k: s(r[4]), t: s(r[5]).toUpperCase(), c: s(r[6]) });
    }
    if (list.length) config.categories = list;
    if (keys.length) config.keywords = keys;
  }
  const ct = sheet("ผู้ติดต่อ");
  if (ct) {
    config.contacts = [];
    for (let i = 3; i < ct.length; i++) {
      const r = ct[i] || [];
      if (!s(r[0])) continue;
      config.contacts.push({ name: s(r[0]), nick: s(r[1]), address: s(r[2]), phone: s(r[3]), fax: s(r[4]), taxId: s(r[5]) });
    }
  }
  const st = sheet("ตั้งค่า");
  if (st) {
    const v = (row) => s(cellV("ตั้งค่า", "B" + row));
    config.biz = { name: v(3), taxId: v(4), address: v(5), phone: v(6), preparedBy: v(7), approvedBy: v(8) };
    if (v(9)) config.yearFmt = v(9).includes("พ") ? "พ.ศ." : "ค.ศ.";
  }
  // ยอดยกมาของ Office / Bonus / Emergency (ชีตสรุปยอด) ใช้เดือนที่เลือกในชีตสรุปตามหมวดเป็นเดือนเริ่ม
  if (wb.Sheets["สรุปยอด"]) {
    const parts = [8, 9, 10].map((r, k) => ({
      name: ["Office", "Bonus", "Emergency"][k],
      pct: Math.round(num(cellV("สรุปยอด", "D" + r)) * 10000) / 100 || DEFAULT_CONFIG.alloc.parts[k].pct,
      open: num(cellV("สรุปยอด", "I" + (5 + k)))
    }));
    let start = "";
    {
      const m = num(cellV("สรุปตามหมวด", "B2")), y = num(cellV("สรุปตามหมวด", "B3"));
      if (m >= 1 && m <= 12 && y) start = `${y > 2400 ? y - 543 : y}-${pad(m)}`;
    }
    config.alloc = { start, parts };
  }
  return { entries, config };
}

export function exportWorkbook(entries, cfg) {
  const ap = apStatus(entries);
  const rows = withBalance(entries, cfg).map((e) => {
    const a = e.type === "AP" && e.line === 1 ? ap.get(e.docNo) : null;
    return {
      "วันที่": e.date, "ประเภท": e.type, "เลขที่เอกสาร": e.docNo, "บรรทัด": e.line,
      "บริษัท/หจก.": e.company, "ลูกค้า/ผู้รับเงิน": e.payee, "รายการ": e.desc, "จำนวน": e.qty || "",
      "หมวดบัญชี": e.cat, "อ้างอิง": e.ref, "ชำระโดย": e.payBy,
      "รับ": num(e.rec), "จ่าย": num(e.paid), "คงเหลือ": e.bal ?? "", "หมายเหตุ": e.remark,
      "สถานะ AP": a ? (a.left <= 0 ? "จ่ายครบ" : "ค้างจ่าย " + a.left) : ""
    };
  });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [12, 6, 14, 6, 30, 26, 40, 7, 40, 14, 8, 12, 12, 12, 30, 16].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, "บันทึกรายการ");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cfg.contacts.map((c) => ({
    "ชื่อ": c.name, "ชื่อเล่น": c.nick, "ที่อยู่": c.address, "เบอร์โทร": c.phone, "แฟกซ์": c.fax, "เลขผู้เสียภาษี": c.taxId
  }))), "ผู้ติดต่อ");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cfg.keywords.map((k) => ({ "คำค้น": k.k, "ใช้กับประเภท": k.t, "หมวดบัญชี": k.c }))), "หมวดบัญชี");
  XLSX.writeFile(wb, `บัญชีรับจ่าย-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export { sortEntries, partyOf };
