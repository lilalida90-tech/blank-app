// งานเลขา (งานที่เจ้านายสั่ง) · นัดหมายงาน · คู่มือเอกสาร — ย้ายมาจากเว็บ To Do List
export const TASK_STATUS = ["ยังไม่เริ่ม", "กำลังทำ", "เลื่อน", "เสร็จแล้ว", "ยกเลิก"];
export const VIA = ["บอกปากเปล่า", "LINE", "โทรศัพท์", "ในระบบ", "อื่น ๆ"];
export const EVENT_KINDS = ["นัด/งานทั่วไป", "ด่วน/จ่ายเงิน", "งานค้าง", "หลายวัน"];
export const isClosed = (t) => t.status === "เสร็จแล้ว" || t.status === "ยกเลิก" || (t.done && !t.status);

// แยกนัดหมายในปฏิทินเดิม: อันไหนเป็นงานเจ้านาย อันไหนเรื่องส่วนตัว (ผู้ใช้แก้ติ๊กได้ตอนนำเข้า)
const PERSONAL = /ลา|ลาบวช|วันหยุด|หยุดยาว|ล้างแอร์|ใบขับขี่|ซักรีด|ทำงานออฟฟิศ|ส่วนตัว|หมอ|ทำฟัน/;
export const isWorkEvent = (e) => e.kind !== "ลา" && !PERSONAL.test(String(e.text || ""));

// แปลงไฟล์สำรองของเว็บ To Do List
export function readTodoBackup(json) {
  const j = typeof json === "string" ? JSON.parse(json) : json;
  if (!j || !j.data || j.app !== "To Do List") throw new Error("ไม่ใช่ไฟล์สำรองของเว็บ To Do List");
  const d = j.data;
  const items = (k) => (d[k] && Array.isArray(d[k].items) ? d[k].items : []);
  return { raw: j, tasks: items("secretary"), events: items("calendar"), manuals: items("manuals"), sites: items("sites") };
}

// ไฟล์สำรอง To Do List ฉบับตัดงานเจ้านายออก (กู้คืนในเว็บ To Do List เพื่อลบของที่ย้ายแล้ว)
export function cleanedBackup(raw, movedEventIds) {
  const j = JSON.parse(JSON.stringify(raw));
  const now = new Date().toISOString();
  j.exportedAt = now;
  for (const k of ["secretary", "manuals", "sites"]) if (j.data[k]) j.data[k] = { ...j.data[k], items: [], updatedAt: now };
  if (j.data.calendar) j.data.calendar = { ...j.data.calendar, items: (j.data.calendar.items || []).filter((e) => !movedEventIds.has(e.id)), updatedAt: now };
  return j;
}

// ---- สรุปสถานะงาน: ค้างอยู่ / เสร็จสิ้น / ยกเลิก (แยกกัน ไม่รวม) ----
export const statusOf = (t) => t.status || (t.done ? "เสร็จแล้ว" : "ยังไม่เริ่ม");
export const groupOf = (t) => { const s = statusOf(t); return s === "เสร็จแล้ว" ? "done" : s === "ยกเลิก" ? "cancel" : "open"; };
export function taskCounts(tasks) {
  const c = { open: 0, done: 0, cancel: 0, byStatus: {} };
  for (const t of tasks) { c[groupOf(t)]++; const s = statusOf(t); c.byStatus[s] = (c.byStatus[s] || 0) + 1; }
  return c;
}
// จำนวนงานที่สั่ง / เสร็จ รายเดือน (6 เดือนล่าสุด)
export function taskMonths(tasks, thisMonth, n = 6) {
  const out = [];
  let [y, m] = thisMonth.split("-").map(Number);
  for (let i = 0; i < n; i++) { out.unshift(`${y}-${String(m).padStart(2, "0")}`); m--; if (m === 0) { m = 12; y--; } }
  return out.map((k) => ({ k, added: tasks.filter((t) => String(t.date || "").startsWith(k)).length, done: tasks.filter((t) => statusOf(t) === "เสร็จแล้ว" && String(t.doneAt || t.date || "").startsWith(k)).length }));
}
// ข้อความรายงานงานค้าง สำหรับคัดลอกไปส่งไลน์
export function buildTaskReport(tasks, today, fmtDate, daysTo) {
  const open = tasks.filter((t) => groupOf(t) === "open").sort((a, b) => {
    const la = a.due && daysTo(a.due) < 0, lb = b.due && daysTo(b.due) < 0;
    return (lb - la) || ((b.priority === "ด่วน") - (a.priority === "ด่วน")) || (a.due || "9999").localeCompare(b.due || "9999");
  });
  const c = taskCounts(tasks);
  const L = [`📋 รายงานงานค้าง (งานที่สั่ง) ณ ${fmtDate(today)}`, `ค้างอยู่ ${c.open} · เสร็จสิ้น ${c.done} · ยกเลิก ${c.cancel}`, ""];
  if (!open.length) L.push("🎉 ไม่มีงานค้าง");
  open.forEach((t, i) => {
    const late = t.due && daysTo(t.due) < 0;
    let s = `${i + 1}. ${t.priority === "ด่วน" ? "[ด่วน] " : ""}${t.text} — ${statusOf(t)}`;
    if (t.due) s += ` · ส่ง ${fmtDate(t.due)}${late ? ` (เลยมา ${-daysTo(t.due)} วัน)` : ""}`;
    if (t.from) s += ` · สั่งโดย ${t.from}`;
    L.push(s);
    if (t.problem) L.push(`   ปัญหา: ${t.problem}`);
  });
  return L.join("\n");
}
