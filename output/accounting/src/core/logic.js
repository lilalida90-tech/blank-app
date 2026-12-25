// กติกาเดียวกับไฟล์ Excel: เลขที่เอกสาร หมวดบัญชีอัตโนมัติ ยอดคงเหลือ สถานะ AP รายงาน และการแบ่งยอด

export const TYPES = {
  PV: { label: "PV", name: "ใบสำคัญจ่าย", title: "ใบสำคัญจ่าย / Payment Voucher", party: "จ่ายให้ (Paid To):", side: "paid", short: "จ่าย" },
  PC: { label: "PC", name: "เงินสดย่อย", title: "ใบสำคัญเงินสดย่อย / Petty Cash Voucher", party: "ผู้เบิก (Employee):", side: "paid", short: "เงินสดย่อย / เบิก" },
  RV: { label: "RV", name: "ใบสำคัญรับ", title: "ใบสำคัญรับเงิน / Receipt Voucher", party: "ได้รับเงินจาก (Received From):", side: "rec", short: "รับเงิน" },
  AP: { label: "AP", name: "ตั้งหนี้", title: "ใบสำคัญตั้งหนี้ / AP Voucher", party: "เจ้าหนี้ (Vendor):", side: "paid", short: "ตั้งหนี้ (ยังไม่จ่าย)" },
  CL: { label: "CL", name: "เคลียร์เงินทดรอง", title: "ใบเคลียร์เงินทดรอง / Advance Clearing", party: "ผู้เบิก (Employee):", side: "paid", short: "เคลียร์เงินทดรอง" }
};
export const TYPE_KEYS = ["PV", "PC", "RV", "AP", "CL"];
// ใบที่ไม่ทำให้เงินสดเปลี่ยน: AP = ตั้งหนี้ยังไม่จ่าย, CL = เคลียร์เงินที่เบิกไปแล้ว (เงินออกไปตอน PC)
export const NOCASH = new Set(["AP", "CL"]);
export const isCash = (e) => !NOCASH.has(e.type) && !e.noCash; // noCash = รายการหักหนี้/หักเงินเดือน ไม่มีเงินสดเข้าออกจริง

// ---------- สถานะเอกสาร ----------
// wait = รอผู้จัดทำอนุมัติ · checked = ผู้จัดทำอนุมัติแล้ว รอเจ้าของ · approved = อนุมัติจบ · rejected = ส่งกลับแก้ไข
// ไม่มี status = ข้อมูลเดิมจาก Excel (เซ็นบนกระดาษไปแล้ว)
export const STATUS = {
  wait: { label: "Wait", long: "รอผู้จัดทำอนุมัติ", cls: "st-wait" },
  checked: { label: "รอเจ้าของอนุมัติ", long: "ผู้จัดทำอนุมัติแล้ว รอผู้อนุมัติ", cls: "st-checked" },
  approved: { label: "อนุมัติแล้ว", long: "อนุมัติเรียบร้อย", cls: "st-ok" },
  rejected: { label: "ส่งกลับแก้ไข", long: "ผู้อนุมัติส่งกลับให้แก้ไข", cls: "st-rej" }
};
export const ROLES = { admin: "ผู้ดูแลระบบ / ผู้จัดทำ", approver: "ผู้อนุมัติ", staff: "พนักงาน (ขอเบิก/ยืมเงินเท่านั้น)" };
// PC มี 3 แบบ: เบิกคืนเงินที่สำรองจ่ายไปก่อน (ค่าใช้จ่ายจริง) · เบิกเงินทดรองล่วงหน้า และยืมเงิน (เป็นหนี้พนักงาน)
export const REQ_KINDS = { reimburse: "เบิกคืน (จ่ายไปก่อนแล้ว)", advance: "เบิกเงินทดรองล่วงหน้า", loan: "ยืมเงิน" };
export const PC_KINDS = REQ_KINDS;
export const isDebtKind = (k) => k === "advance" || k === "loan";
// เจ้าของรายการ (พนักงาน): ชื่อผู้รับเงินตรงกับพนักงานใน Licence หรืออ้างอิงใบ PC ของพนักงาน
export function ownerFor({ payee, ref }, entries, users) {
  const s = (users || []).find((u) => u.role === "staff" && u.uid && u.fullName && u.fullName.trim() === String(payee || "").trim());
  if (s) return s.uid;
  if (ref) { const r = (entries || []).find((e) => e.docNo === ref && e.ownerUid); if (r) return r.ownerUid; }
  return "";
}
export const PAY_BY = ["เงินสด", "โอน", "เช็ค"];
export const BANKS = ["กสิกรไทย (KBank)", "ไทยพาณิชย์ (SCB)", "กรุงเทพ (BBL)", "กรุงไทย (KTB)", "กรุงศรีอยุธยา (BAY)", "ทหารไทยธนชาต (ttb)", "ออมสิน (GSB)", "ธ.ก.ส. (BAAC)", "ยูโอบี (UOB)", "ซีไอเอ็มบี ไทย (CIMB)", "เกียรตินาคินภัทร (KKP)", "ธนาคารอาคารสงเคราะห์ (GHB)", "พร้อมเพย์ (PromptPay)"];
export const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
export const MONTHS_S = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const UNCAT = "❓ ยังไม่จัดหมวด";
export const OTHER_INCOME = "หมวด 4: รายได้อื่น";

export const DEFAULT_CATEGORIES = [
  "หมวด 4: รายได้ (ค่าบริการเขียนแบบ)", "หมวด 4: รายได้ (ค่าปริ้นแบบ)", "หมวด 4: รายได้ (ค่าเซอร์เวย์/สำรวจพื้นที่)",
  "หมวด 4: รายได้ (เงินมัดจำรับล่วงหน้า)", "หมวด 4: รายได้อื่น",
  "หมวด 5: ต้นทุนบริการ (ค่าจ้างเขียนแบบ/ผู้รับเหมาช่วง)", "หมวด 5: ต้นทุนบริการ (ค่าธรรมเนียมขอไฟ/ใบอนุญาตแทนลูกค้า)",
  "หมวด 5: ต้นทุน (เงินเดือนพนักงาน)", "หมวด 5: ต้นทุน (ค่าล่วงเวลาพนักงาน)",
  "หมวด 5: ค่าใช้จ่ายบริหาร (สวัสดิการพนักงาน)", "หมวด 5: ค่าใช้จ่ายบริหาร (ค่าเดินทาง)",
  "หมวด 5: ค่าใช้จ่ายบริหาร (ค่าซ่อมแซมบำรุงรักษา-ยานพาหนะ)", "หมวด 5: ค่าใช้จ่ายบริหาร (ค่าซ่อมแซมบำรุงรักษา-สำนักงาน)",
  "หมวด 5: ค่าใช้จ่ายบริหาร (ค่างวดรถ)", "หมวด 5: ค่าใช้จ่ายบริหาร (ค่าสาธารณูปโภค)",
  "หมวด 5: ค่าใช้จ่ายบริหาร (วัสดุสำนักงาน)", "หมวด 5: ค่าใช้จ่ายบริหาร (ค่าธรรมเนียม/เบ็ดเตล็ด)",
  "หมวด 1: สินทรัพย์ (ลูกหนี้พนักงาน/เงินยืม)"
];
const C = DEFAULT_CATEGORIES;
const kw = (list, cat, type = "") => list.split(",").map((k) => ({ k, t: type, c: cat }));
export const DEFAULT_KEYWORDS = [
  ...kw("เบ็ดเตล็ด,ค่าธรรมเนียม,ขยะ", C[16]),
  ...kw("ค่าเดินทาง,น้ำมัน,ทางด่วน,ค่าจอดรถ,ปิโตรเลียม,ปั๊ม", C[10]),
  ...kw("วัสดุ,กระดาษ,เครื่องเขียน,หมึก,แฟ้ม,ออฟฟิศเมท", C[15]),
  ...kw("ค่าไฟ,ประปา,อินเทอร์เน็ต,ค่าโทรศัพท์,ค่าเน็ต", C[14]),
  ...kw("ซ่อม,บำรุงรักษา", C[12]),
  ...kw("ยานพาหนะ,เปลี่ยนยาง,เช็คระยะ,ล้างรถ", C[11]),
  ...kw("งวดรถ,ค่างวด", C[13]),
  ...kw("สวัสดิการ,รักษาพยาบาล,อบรม", C[9]),
  ...kw("เงินเดือน", C[7]), ...kw("ล่วงเวลา,OT", C[8]),
  ...kw("เขียนแบบ,ค่าจ้าง", C[5], "PV"), ...kw("เขียนแบบ", C[5], "PC"), ...kw("เขียนแบบ,ค่าจ้าง", C[5], "AP"),
  ...kw("ขอไฟ,ไฟถาวร,มิเตอร์,ใบอนุญาต", C[6]),
  ...kw("ลูกหนี้พนักงาน,เงินยืม", C[17]),
  ...kw("เขียนแบบ,ออกแบบ", C[0], "RV"), ...kw("ปริ้น,พิมพ์แบบ", C[1], "RV"),
  ...kw("เซอร์เวย์,สำรวจ,วัดพื้นที่", C[2], "RV"), ...kw("มัดจำ", C[3], "RV"),
  ...kw("อินเตอร์เน็ต,ไวไฟ,WiFi", C[14]), ...kw("ค่าน้ำ,เน็ต,การไฟฟ้า,การประปา", C[14], "AP")
];

export const DEFAULT_CONFIG = {
  biz: { name: "", taxId: "", address: "", phone: "", preparedBy: "", approvedBy: "" },
  yearFmt: "ค.ศ.",
  openingCash: 0,
  categories: DEFAULT_CATEGORIES,
  keywords: DEFAULT_KEYWORDS,
  contacts: [],
  alloc: {
    start: "",
    parts: [
      { name: "Office", pct: 75, open: 0 },
      { name: "Bonus", pct: 15, open: 0 },
      { name: "Emergency", pct: 10, open: 0 }
    ]
  }
};
export const withDefaults = (c) => ({
  ...DEFAULT_CONFIG, ...(c || {}),
  biz: { ...DEFAULT_CONFIG.biz, ...((c && c.biz) || {}) },
  alloc: { ...DEFAULT_CONFIG.alloc, ...((c && c.alloc) || {}) }
});

// ---------- ตัวเลข / วันที่ ----------
export const num = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return isFinite(n) ? n : 0; };
const nf = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (v) => nf.format(num(v));
export const moneyOrBlank = (v) => (num(v) ? money(v) : "");
const pad = (n, w = 2) => String(n).padStart(w, "0");
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const monthOf = (iso) => String(iso || "").slice(0, 7); // "2026-11"
export const thaiDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS_S[m - 1]} ${String(y + 543).slice(2)}`;
};
export const thaiDateLong = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y + 543}`;
};
export const monthLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return `${MONTHS[m - 1]} ${y + 543}`; };
export const addMonth = (ym, k) => {
  let [y, m] = ym.split("-").map(Number);
  m += k; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
  return `${y}-${pad(m)}`;
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- เรียงลำดับ ----------
export const sortEntries = (list) => [...list].sort((a, b) =>
  (a.date || "").localeCompare(b.date || "") || (a.ts || 0) - (b.ts || 0) ||
  (a.docNo || "").localeCompare(b.docNo || "") || (a.line || 0) - (b.line || 0));

// ---------- เลขที่เอกสาร: PV-2611-001 (เริ่ม 001 ใหม่ทุกเดือน แยกตามประเภท) ----------
export function docPrefix(type, iso, cfg) {
  const [y, m] = iso.split("-").map(Number);
  const yy = cfg.yearFmt === "พ.ศ." ? (y + 543) % 100 : y % 100;
  return `${type}-${pad(yy)}${pad(m)}-`;
}
export function nextDocNo(type, iso, entries, cfg) {
  if (!type || !iso) return "";
  const pre = docPrefix(type, iso, cfg);
  let max = 0;
  for (const e of entries) {
    if (e.docNo && e.docNo.startsWith(pre)) { const n = parseInt(e.docNo.slice(pre.length), 10); if (n > max) max = n; }
  }
  return pre + pad(max + 1, 3);
}

// ---------- หมวดบัญชีอัตโนมัติ: คำค้นที่ตรงและอยู่ล่างสุดชนะ (เหมือน LOOKUP ใน Excel) ----------
export function guessCat({ type, desc, company, payee }, cfg) {
  const text = `${desc || ""} ${company || ""} ${payee || ""}`.toLowerCase();
  if (!String(desc || "").trim()) return "";
  let hit = "";
  for (const r of cfg.keywords || []) {
    if (!r.k) continue;
    if (r.t && r.t !== type) continue;
    if (text.includes(String(r.k).toLowerCase())) hit = r.c;
  }
  return hit || (type === "RV" ? OTHER_INCOME : "");
}

// ---------- ยอดคงเหลือ (AP ไม่ตัดยอดเงิน) ----------
export function withBalance(entries, cfg) {
  let bal = num(cfg.openingCash);
  return sortEntries(entries).map((e) => {
    if (isCash(e)) bal += num(e.rec) - num(e.paid);
    return { ...e, bal: isCash(e) ? bal : null };
  });
}

// ---------- AP: ยอดตั้งหนี้ - ยอดที่จ่ายแล้ว (PV/PC ที่อ้างอิงเลข AP) ----------
export function apStatus(entries) {
  const m = new Map();
  for (const e of entries) if (e.type === "AP") {
    const r = m.get(e.docNo) || { docNo: e.docNo, date: e.date, party: partyOf(e), desc: e.desc, total: 0, paid: 0 };
    r.total += num(e.paid); m.set(e.docNo, r);
  }
  for (const e of entries) if (isCash(e) && e.ref && m.has(e.ref)) m.get(e.ref).paid += num(e.paid);
  for (const r of m.values()) r.left = Math.round((r.total - r.paid) * 100) / 100;
  return m;
}
export const partyOf = (e) => (e.company && e.company !== "-" ? e.company : e.payee || "");

// ---------- จัดกลุ่มเป็นใบ (เลขที่เดียวกัน = ใบเดียว) ----------
export function vouchers(entries) {
  const m = new Map();
  for (const e of sortEntries(entries)) {
    if (!e.docNo) continue;
    if (!m.has(e.docNo)) m.set(e.docNo, []);
    m.get(e.docNo).push(e);
  }
  for (const v of m.values()) v.sort((a, b) => (a.line || 0) - (b.line || 0));
  return m;
}

// ---------- รายงานประจำเดือน ----------
export function monthReport(entries, cfg, ym, type = "ALL") {
  let bf = num(cfg.openingCash);
  const rows = [];
  let rec = 0, paid = 0, apNew = 0;
  for (const e of withBalance(entries, cfg)) {
    const m = monthOf(e.date);
    if (m < ym) { if (isCash(e)) bf += num(e.rec) - num(e.paid); continue; }
    if (m !== ym) continue;
    if (e.type === "AP") apNew += num(e.paid);
    const show = type === "ALL" ? true : e.type === type;
    if (!show) continue;
    rows.push(e);
    if (type === "ALL" ? isCash(e) : true) { rec += num(e.rec); paid += num(e.paid); }
  }
  return { rows, bf, rec, paid, end: bf + rec - paid, apNew };
}

// ---------- สรุปตามหมวด (ไม่นับ AP เพราะยังไม่ได้จ่ายจริง) ----------
// CL: ลงค่าใช้จ่ายในหมวดจริง และหักออกจากหมวดลูกหนี้พนักงาน (ยอดรวมทั้งเดือนไม่เปลี่ยน เพราะเงินออกไปตอน PC แล้ว)
export function catSummary(entries, cfg, ym) {
  const year = ym.slice(0, 4);
  const recv = recvCat(cfg);
  const map = new Map(cfg.categories.map((c) => [c, { cat: c, mRec: 0, mPaid: 0, yRec: 0, yPaid: 0 }]));
  const add = (c, e, rec, paid) => {
    if (!map.has(c)) map.set(c, { cat: c, mRec: 0, mPaid: 0, yRec: 0, yPaid: 0 });
    const r = map.get(c);
    if (monthOf(e.date) === ym) { r.mRec += rec; r.mPaid += paid; }
    if ((e.date || "").slice(0, 4) === year) { r.yRec += rec; r.yPaid += paid; }
  };
  for (const e of entries) {
    if (e.type === "AP") continue;
    add(e.cat || UNCAT, e, num(e.rec), num(e.paid));
    if (e.type === "CL") add(recv, e, 0, -num(e.paid));
  }
  return [...map.values()];
}

// ---------- เงินทดรอง: PC (เบิก) - CL (เคลียร์ด้วยบิล) - RV (คืนเงินสด) ที่อ้างอิงเลข PC ----------
export const recvCat = (cfg) => (cfg.categories || []).find((c) => c.includes("ลูกหนี้")) || "หมวด 1: สินทรัพย์ (ลูกหนี้พนักงาน/เงินยืม)";
export function advStatus(entries, cfg) {
  const recv = recvCat(cfg);
  const m = new Map();
  for (const e of entries) if (e.type === "PC" && e.cat === recv) {
    const r = m.get(e.docNo) || { docNo: e.docNo, date: e.date, party: partyOf(e), desc: e.desc, total: 0, cleared: 0, returned: 0 };
    r.total += num(e.paid); m.set(e.docNo, r);
  }
  for (const e of entries) {
    if (!e.ref || !m.has(e.ref)) continue;
    if (e.type === "CL") m.get(e.ref).cleared += num(e.paid);
    if (e.type === "RV") m.get(e.ref).returned += num(e.rec);
  }
  for (const r of m.values()) r.left = Math.round((r.total - r.cleared - r.returned) * 100) / 100;
  return m;
}

// ---------- สถานะของทั้งใบ (ใช้บรรทัดแรก) ----------
export const docStatus = (e) => (e && e.status) || "";

// ---------- แบ่งยอด Office / Bonus / Emergency ----------
// รายจ่ายหมวดไหนหักจากกองไหน: ตั้งได้ที่ ตั้งค่า > แบ่งยอด (ถ้าไม่ตั้ง กองที่ชื่อ Bonus จะหักหมวดที่มีคำว่า "โบนัส" ให้เอง)
export function fundCats(cfg, part) {
  if (Array.isArray(part.cats)) return part.cats;
  return /bonus|โบนัส/i.test(part.name) ? (cfg.categories || []).filter((c) => /โบนัส/.test(c)) : [];
}
function monthSplit(entries, cfg, ym) {
  const parts = cfg.alloc.parts;
  const owner = new Map();
  parts.forEach((p, i) => fundCats(cfg, p).forEach((c) => owner.set(c, i)));
  const spent = parts.map(() => 0);
  let net = 0, pool = 0;
  for (const e of entries) {
    if (!isCash(e) || monthOf(e.date) !== ym) continue;
    const v = num(e.rec) - num(e.paid);
    net += v;
    const k = owner.get(e.cat);
    if (k !== undefined) spent[k] -= v; else pool += v; // v ติดลบ = จ่ายออก → spent เพิ่ม
  }
  return { net, pool, spent };
}
export function netOfMonth(entries, ym) {
  let n = 0;
  for (const e of entries) if (isCash(e) && monthOf(e.date) === ym) n += num(e.rec) - num(e.paid);
  return n;
}
// กองสะสม = ยอดยกมา + (กำไรหลังหักรายจ่ายทั่วไป × สัดส่วน) − รายจ่ายที่ตั้งให้หักจากกองนั้น (เช่น โบนัสที่จ่ายหักจากกอง Bonus)
export function allocation(entries, cfg, ym) {
  const { start, parts } = cfg.alloc;
  const cur = monthSplit(entries, cfg, ym);
  const rows = parts.map((p, i) => ({ ...p, month: cur.pool * num(p.pct) / 100 - cur.spent[i], spent: cur.spent[i], bf: null, cum: null }));
  // ประวัติยอดสะสมสิ้นเดือน (checkpoints): ใช้ยอดล่าสุดที่บันทึกไว้ก่อนหรือเท่ากับเดือนนี้ แล้วบวกต่อรายเดือน
  const cp = (cfg.alloc.checkpoints || []).filter((c) => c.ym && c.ym <= ym).sort((a, b) => b.ym.localeCompare(a.ym))[0];
  let started = !!start && ym >= start;
  if (cp) {
    started = true;
    if (cp.ym === ym) rows.forEach((r) => { r.cum = num((cp.vals || {})[r.name]); r.bf = r.cum - r.month; });
    else {
      const before = parts.map(() => 0);
      for (let m = addMonth(cp.ym, 1); m < ym; m = addMonth(m, 1)) { const s = monthSplit(entries, cfg, m); parts.forEach((p, i) => { before[i] += s.pool * num(p.pct) / 100 - s.spent[i]; }); }
      rows.forEach((r, i) => { r.bf = num((cp.vals || {})[r.name]) + before[i]; r.cum = r.bf + r.month; });
    }
  } else if (start && ym >= start) {
    const before = parts.map(() => 0);
    for (let m = start; m < ym; m = addMonth(m, 1)) { const s = monthSplit(entries, cfg, m); parts.forEach((p, i) => { before[i] += s.pool * num(p.pct) / 100 - s.spent[i]; }); }
    rows.forEach((r, i) => { r.bf = num(r.open) + before[i]; r.cum = r.bf + r.month; });
  }
  const pctSum = parts.reduce((s, p) => s + num(p.pct), 0);
  return { net: cur.net, pool: cur.pool, rows, pctSum, started };
}

// ---------- จำนวนเงินเป็นตัวอักษรไทย (BAHTTEXT) ----------
const D = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const P = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
function readInt(s) {
  s = s.replace(/^0+/, "");
  if (!s) return "";
  if (s.length > 6) {
    const hi = s.slice(0, -6), lo = s.slice(-6);
    return readInt(hi) + "ล้าน" + readInt(lo);
  }
  let out = "";
  const L = s.length;
  for (let i = 0; i < L; i++) {
    const d = +s[i], pos = L - i - 1;
    if (!d) continue;
    if (pos === 1 && d === 1) out += "สิบ";
    else if (pos === 1 && d === 2) out += "ยี่สิบ";
    else if (pos === 0 && d === 1 && L > 1) out += "เอ็ด";
    else out += D[d] + P[pos];
  }
  return out;
}
export function bahtText(v) {
  let n = Math.round(Math.abs(num(v)) * 100);
  if (!n) return "ศูนย์บาทถ้วน";
  const baht = Math.floor(n / 100), sat = n % 100;
  let t = (num(v) < 0 ? "ลบ" : "") + (baht ? readInt(String(baht)) + "บาท" : "");
  t += sat ? readInt(String(sat)) + "สตางค์" : "ถ้วน";
  return t;
}

// ---------- หนี้พนักงาน (เงินทดรอง + เงินยืม) ----------
// นับเฉพาะใบที่อนุมัติแล้ว หรือข้อมูลเดิมที่ไม่มีสถานะ · ใบที่ยังรออนุมัติแยกไว้เป็น "รออนุมัติ"
export const isDebtCat = (c) => /ลูกหนี้|เงินยืม/.test(String(c || ""));
const done = (e) => !e.status || e.status === "approved";
export function staffDebt(entries, uid, opening = 0, repays = []) {
  const mine = entries.filter((e) => e.ownerUid === uid);
  const r = { opening: num(opening), borrowed: 0, cleared: 0, returned: 0, repaid: 0, pending: 0, items: [] };
  for (const e of sortEntries(mine)) {
    let kind = "";
    if ((e.type === "PC" || e.type === "PV") && isDebtCat(e.cat)) kind = "borrow";
    else if (e.type === "CL") kind = "clear";
    else if (e.type === "RV" && (isDebtCat(e.cat) || e.ref)) kind = "return";
    if (!kind) continue;
    const amt = kind === "return" ? num(e.rec) : num(e.paid);
    if (e.status === "rejected") continue;
    if (!done(e)) { if (kind === "borrow") r.pending += amt; r.items.push({ e, kind, amt, pending: true }); continue; }
    if (kind === "borrow") r.borrowed += amt; else if (kind === "clear") r.cleared += amt; else r.returned += amt;
    r.items.push({ e, kind, amt });
  }
  // บันทึกการหักหนี้ (ไม่ต้องมีใบสำคัญ): หักจากเงินเดือน/OT ตามสมุดลูกหนี้
  for (const p of repays || []) {
    const amt = num(p.amount); if (!amt) continue;
    if (p.type === "borrow") { r.borrowed += amt; r.items.push({ e: { id: "repay-" + p.id, date: p.date, docNo: "บันทึกยืม", desc: p.note || "ยืมเงิน" }, kind: "borrow", amt, repayId: p.id }); continue; }
    r.repaid += amt; r.items.push({ e: { id: "repay-" + p.id, date: p.date, docNo: "บันทึกหัก", desc: p.note || "หักหนี้จากเงินเดือน/OT" }, kind: "repay", amt, repayId: p.id });
  }
  r.items.sort((a, b) => String(a.e.date).localeCompare(String(b.e.date)));
  r.balance = Math.round((r.opening + r.borrowed - r.cleared - r.returned - r.repaid) * 100) / 100;
  return r;
}

// ---------- ตรวจหมวดบัญชีก่อนบันทึก ----------
// error = บันทึกไม่ได้ · warn = ถามยืนยันก่อน
export function catProblem({ type, kind, cat }, cfg) {
  const c = String(cat || "");
  const recv = recvCat(cfg);
  if (!c) return { level: "error", msg: "ยังไม่ได้เลือกหมวดบัญชี" };
  const income = /^หมวด 4/.test(c), expense = /^หมวด 5/.test(c), debt = c === recv || isDebtCat(c);
  if (type === "RV") {
    if (income || debt) return null;
    return { level: "warn", msg: "ใบรับเงิน แต่เลือกหมวดค่าใช้จ่าย (ใช่ไหม เช่น ได้เงินคืนจากร้าน)" };
  }
  if (income) return { level: "error", msg: "ใบจ่ายเงิน แต่เลือกหมวดรายได้ (หมวด 4)" };
  if (type === "CL" && debt) return { level: "error", msg: "CL ต้องเลือกหมวดค่าใช้จ่ายจริงของบิล ไม่ใช่หมวดลูกหนี้" };
  if (type === "PC" && kind === "reimburse" && debt) return { level: "error", msg: "เบิกคืนต้องเลือกหมวดค่าใช้จ่ายจริง ไม่ใช่หมวดลูกหนี้" };
  if (!expense && !debt && /^หมวด/.test(c)) return { level: "warn", msg: "หมวดนี้ไม่ใช่หมวดค่าใช้จ่าย (หมวด 5) ตรวจอีกครั้ง" };
  return null;
}
