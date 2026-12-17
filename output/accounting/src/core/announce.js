// ประกาศวันหยุดประจำปี และประกาศทั่วไป
import { MONTHS } from "./logic.js";
import { DAYS } from "./site.js";

export const HOL = "ann_holidays", POST = "ann_posts";

// วันหยุดปี 2570 ตามตารางของบริษัท (แก้ได้ในหน้าประกาศ)
export const PRESET_2570 = {
  year: 2570,
  items: [
    { name: "ปีใหม่", from: "2027-01-01", to: "2027-01-03", note: "" },
    { name: "วันมาฆบูชา", from: "2027-02-20", to: "2027-02-20", note: "" },
    { name: "สงกรานต์", from: "2027-04-12", to: "2027-04-15", note: "รวมเสาร์–อาทิตย์ หยุดยาว 10–15 เม.ย." },
    { name: "วันแรงงานแห่งชาติ", from: "2027-05-01", to: "2027-05-01", note: "" },
    { name: "วันเข้าพรรษา", from: "2027-07-19", to: "2027-07-19", note: "" },
    { name: "วันแม่แห่งชาติ", from: "2027-08-12", to: "2027-08-12", note: "" },
    { name: "วันปิยมหาราช", from: "2027-10-23", to: "2027-10-23", note: "" },
    { name: "วันพ่อแห่งชาติ", from: "2027-12-05", to: "2027-12-05", note: "" },
    { name: "วันสิ้นปี", from: "2027-12-27", to: "2027-12-31", note: "หยุดยาว 25 ธ.ค. – 2 ม.ค. 71" }
  ],
  notes: [
    "ขาด ลา มาสาย เกินความจำเป็น มีผลต่อการประเมินและโบนัสประจำปี",
    "วันหยุดอาจมีการเปลี่ยนแปลงหรือสลับวันหยุดตามความเหมาะสมของการทำงาน"
  ]
};

const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const dayCount = (h) => (h.from && h.to ? Math.round((parse(h.to) - parse(h.from)) / 86400000) + 1 : h.from ? 1 : 0);
const MS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
export const monthName = (h) => (h.from ? MONTHS[+h.from.slice(5, 7) - 1] : "");
export function dateRange(h) {
  if (!h.from) return "";
  const a = parse(h.from), b = parse(h.to || h.from);
  if (+a === +b) return `${a.getDate()} ${MS[a.getMonth()]}`;
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MS[a.getMonth()]}`;
  return `${a.getDate()} ${MS[a.getMonth()]} – ${b.getDate()} ${MS[b.getMonth()]}`;
}
export function dayRange(h) {
  if (!h.from) return "";
  const a = parse(h.from), b = parse(h.to || h.from);
  return +a === +b ? DAYS[a.getDay()] : `${DAYS[a.getDay()]}–${DAYS[b.getDay()]}`;
}
// วันหยุดทุกวันในช่วง (ใช้แสดงในปฏิทิน)
export function holidayDates(years) {
  const out = [];
  for (const y of years || []) for (const h of y.items || []) {
    if (!h.from) continue;
    for (let d = parse(h.from), end = parse(h.to || h.from); d <= end; d.setDate(d.getDate() + 1)) {
      out.push({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, name: h.name });
    }
  }
  return out;
}
