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
