// งานรับเหมา: หน้างาน + บันทึกการเข้าหน้างาน
import { MONTHS, MONTHS_S } from "./logic.js";

export const DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];
export const SITE_STATUS = ["เสร็จ", "กำลังดำเนินการ", "รอดำเนินการ", "ยกเลิก"];

const pad = (n) => String(n).padStart(2, "0");
const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayName = (s) => (s ? DAYS[parse(s).getDay()] : "");
export const shortDate = (s) => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return `${d} ${MONTHS_S[m - 1]} ${String(y + 543).slice(2)}`; };
export const longToday = () => { const d = new Date(); return `วัน${DAYS[d.getDay()]}ที่ ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`; };
// สัปดาห์เริ่มวันจันทร์
export const weekOf = (s) => { const d = parse(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return iso(d); };

export const sortLogs = (l) => [...l].sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.ts || 0) - (b.ts || 0));

// เกินกำหนด: เข้าหน้างานเกิน N วันในสัปดาห์เดียวกัน (จันทร์–อาทิตย์) วันที่ N+1 เป็นต้นไปถือว่าเกิน · หรือติ๊กเองในรายการ
// รอบตัดยอด: วันตัดรอบ = วันสุดท้ายของรอบเดิม รอบใหม่เริ่มวันถัดไป
export const cutoffsOf = (p) => [...new Set((p && p.cutoffs) || [])].filter(Boolean).sort();
export const cycleOf = (date, cuts) => { let i = 0; for (const c of cuts) if (date > c) i++; return i; };
const nextDay = (s) => { const d = parse(s); d.setDate(d.getDate() + 1); return iso(d); };
export function cyclesOf(p) {
  const cuts = cutoffsOf(p);
  const out = [];
  for (let i = 0; i <= cuts.length; i++) {
    const from = i === 0 ? "" : nextDay(cuts[i - 1]);
    const to = i < cuts.length ? cuts[i] : "";
    out.push({ key: "c" + i, i, from, to, current: i === cuts.length,
      label: i === cuts.length ? (from ? `รอบปัจจุบัน: ${shortDate(from)} – ปัจจุบัน` : "รอบปัจจุบัน") : `รอบที่ ${i + 1}: ${from ? shortDate(from) : "เริ่มงาน"} – ${shortDate(to)}` });
  }
  return out;
}

export function withOverdue(logs, project) {
  const max = Number(project && project.maxPerWeek) || 0;
  const cuts = cutoffsOf(project);
  const days = new Map(); // รอบ|สัปดาห์ -> ลำดับวันที่ไม่ซ้ำ (ตัดรอบแล้วนับใหม่)
  return sortLogs(logs).map((l) => {
    let auto = false;
    if (max > 0 && l.status !== "ยกเลิก" && l.date) {
      const w = cycleOf(l.date, cuts) + "|" + weekOf(l.date);
      const list = days.get(w) || [];
      if (!list.includes(l.date)) list.push(l.date);
      days.set(w, list);
      auto = list.indexOf(l.date) + 1 > max;
    }
    return { ...l, isOver: !!l.overdue || auto, autoOver: auto };
  });
}

// อ่าน CSV ที่ส่งออกจากเว็บ To Do List (ลำดับ,วันที่,วัน,รายละเอียดงาน,ผู้รับผิดชอบ,สถานะ,หมายเหตุ,เกินกำหนด,จำนวนรูป)
export function parseCSV(text) {
  const rows = []; let row = [], cur = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x !== "")) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}
export function logsFromCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const h = rows[0].map((x) => x.trim());
  const col = (name) => h.indexOf(name);
  const iD = col("วันที่"), iT = col("รายละเอียดงาน"), iO = col("ผู้รับผิดชอบ"), iS = col("สถานะ"), iR = col("หมายเหตุ"), iX = col("เกินกำหนด");
  if (iD < 0 || iT < 0) throw new Error("ไฟล์นี้ไม่มีคอลัมน์ วันที่ / รายละเอียดงาน");
  return rows.slice(1).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test((r[iD] || "").trim())).map((r) => {
    const remark = (r[iR] || "").trim();
    return {
      date: r[iD].trim(), detail: (r[iT] || "").trim(), owner: (r[iO] || "").trim(),
      status: (r[iS] || "").trim() || "เสร็จ",
      remark: remark === "เกินกำหนด" ? "" : remark,
      overdue: (r[iX] || "").trim() === "ใช่" || remark === "เกินกำหนด"
    };
  });
}
// ชื่อหน้างานจากชื่อไฟล์ "หน้างาน-คุณตั้ม-2026-12-15.csv"
export const nameFromFile = (f) => f.replace(/\.csv$/i, "").replace(/^หน้างาน-/, "").replace(/-\d{4}-\d{2}-\d{2}$/, "").replace(/_/g, " ").trim();

export function toCSV(project, logs) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["ลำดับ", "วันที่", "วัน", "รายละเอียดงาน", "ผู้รับผิดชอบ", "สถานะ", "หมายเหตุ", "เกินกำหนด", "จำนวนรูป"];
  const lines = withOverdue(logs, project).map((l, i) => [i + 1, l.date, dayName(l.date), l.detail, l.owner, l.status, [l.remark, l.isOver ? "เกินกำหนด" : ""].filter(Boolean).join(" · "), l.isOver ? "ใช่" : "", l.photoCount || 0]);
  return "﻿" + [head, ...lines].map((r) => r.map(esc).join(",")).join("\n");
}

// รูปหน้างาน: ย่อเป็น JPEG เก็บใน Firestore (เอกสารละไม่เกิน ~1MB)
export function shrinkPhoto(file, max = 1280, q = 0.72) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      let d = c.toDataURL("image/jpeg", q);
      if (d.length > 900000) d = c.toDataURL("image/jpeg", 0.5);
      res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("เปิดรูปไม่ได้")); };
    img.src = u;
  });
}
