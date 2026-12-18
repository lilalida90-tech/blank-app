// สถานที่ลูกค้า: จังหวัด/อำเภอ (ระยอง · ชลบุรี) ลิงก์ Google Maps และ "ไม่ได้ไปนานแค่ไหน"
export const PROVINCES = {
  "ระยอง": ["เมืองระยอง", "บ้านฉาง", "แกลง", "วังจันทร์", "ปลวกแดง", "เขาชะเมา", "นิคมพัฒนา", "บ้านค่าย"],
  "ชลบุรี": ["เมืองชลบุรี", "บ้านบึง", "หนองใหญ่", "บางละมุง", "พานทอง", "พนัสนิคม", "ศรีราชา", "เกาะสีชัง", "สัตหีบ", "บ่อทอง", "เกาะจันทร์"]
};
export const WORK_KINDS = ["เขียนแบบ", "รับเหมา"];
export const STAGES = ["คุยงาน/นัดดูที่", "เขียนแบบ", "ยื่นขออนุญาต", "รอเริ่มก่อสร้าง", "กำลังก่อสร้าง", "ใกล้เสร็จ", "ส่งมอบ/จบงาน"];
export const LATE_DAYS = 14;

const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const daysSince = (iso) => (iso ? Math.round((new Date(todayISO() + "T00:00") - new Date(iso + "T00:00")) / 86400000) : null);

// วันที่ไปล่าสุด = ใหญ่สุดของ (บันทึกเข้าหน้างาน, วันที่กดไปเอง)
export const lastVisitOf = (p, logs) => [p.lastVisit, ...(logs || []).map((l) => l.date)].filter(Boolean).sort().pop() || "";
export const visitState = (days, limit = LATE_DAYS) => (days == null ? "none" : days > limit * 2 ? "bad" : days > limit ? "warn" : "ok");
export const visitText = (days) => (days == null ? "ยังไม่เคยไป" : days === 0 ? "ไปวันนี้" : `ไม่ได้ไป ${days} วัน`);

// ดึงพิกัดจากลิงก์ Google Maps (ถ้ามี)
export function parseMapUrl(u) {
  const s = String(u || "");
  const m = s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/[?&](?:q|ll|query|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/);
  return m ? { lat: +m[1], lng: +m[2] } : null;
}
const q = (p) => { const c = parseMapUrl(p.mapUrl); return c ? `${c.lat},${c.lng}` : [p.name, p.district, p.province].filter(Boolean).join(" "); };
export const openUrl = (p) => (/^https?:\/\//.test(p.mapUrl || "") ? p.mapUrl : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q(p))}`);
export const navUrl = (p) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q(p))}`;
export const landUrlOf = (p) => (/^https?:\/\//.test(p.landUrl || "") ? p.landUrl : "");
// เส้นทางหลายจุด (ต้นทาง = ตำแหน่งปัจจุบัน)
export const routeUrl = (ps) => `https://www.google.com/maps/dir/${["", ...ps.map((p) => encodeURIComponent(q(p)))].join("/")}`.replace("dir//", "dir/My+Location/");

export function lateReport(rows, limit) {
  const L = [`📍 งานที่ไม่ได้ไปนาน (เกิน ${limit} วัน) ณ ${todayISO()}`, ""];
  const late = rows.filter((r) => r.days == null || r.days > limit).sort((a, b) => (b.days ?? 9999) - (a.days ?? 9999));
  if (!late.length) L.push("🎉 ไม่มีงานที่ค้างเยี่ยมนาน");
  late.forEach((r, i) => L.push(`${i + 1}. ${r.p.name} (${[r.p.district, r.p.province].filter(Boolean).join(" ") || "-"}) — ${visitText(r.days)}${r.p.stage ? ` · ${r.p.stage}` : ""}${r.p.nextAppt ? ` · นัด ${r.p.nextAppt}` : ""}`));
  return L.join("\n");
}

// ฝังแผนที่ Google: หมุดเดียว (ไม่ต้องใช้คีย์) และ My Maps (แปลงลิงก์แชร์เป็นลิงก์ฝัง)
export const embedUrl = (p) => `https://www.google.com/maps?q=${encodeURIComponent(q(p))}&z=16&output=embed`;
export function myMapsEmbed(u) {
  const m = String(u || "").match(/[?&]mid=([\w-]+)/);
  return m ? `https://www.google.com/maps/d/embed?mid=${m[1]}` : "";
}
