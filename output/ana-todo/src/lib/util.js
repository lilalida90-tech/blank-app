import { getLang, onLang } from "./i18n.js";
export const $ = (s) => document.querySelector(s);
const TH_DATE = {
  MON: ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."],
  MONL: ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"],
  DAYS: ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"],
  DS: ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"]
};
export const MONEN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DAYEN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_DATE = {
  MON: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  MONL: MONEN,
  DAYS: DAYEN,
  DS: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]
};
// ชื่อเดือน/วันตามภาษาที่เลือก (เปลี่ยนค่าในอาร์เรย์เดิม ทุกที่ที่ใช้อยู่จึงตามไปด้วย)
export const MON = [], MONL = [], DAYS = [], DS = [];
function dateLang() {
  const src = getLang() === "en" ? EN_DATE : TH_DATE;
  for (const [a, b] of [[MON, src.MON], [MONL, src.MONL], [DAYS, src.DAYS], [DS, src.DS]]) a.splice(0, a.length, ...b);
}
dateLang();
onLang(dateLang);
// ปี: ภาษาไทยใช้ พ.ศ. ภาษาอังกฤษใช้ ค.ศ.
export const yr = (y) => (getLang() === "en" ? y : y + 543);
export const z = (n) => String(n).padStart(2, "0");
export const ymd = (d = new Date()) => d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
export const pd = (s) => new Date(s + "T00:00");
export const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const today = () => ymd();
export const daysTo = (s) => (s ? Math.round((pd(s) - pd(today())) / 864e5) : null);
export const thD = (s) => { if (!s) return ""; const d = pd(s); return d.getDate() + " " + MON[d.getMonth()]; };
export const thL = (s) => {
  const d = pd(s);
  if (getLang() === "en") return DAYS[d.getDay()] + ", " + d.getDate() + " " + MONL[d.getMonth()] + " " + d.getFullYear();
  return "วัน" + DAYS[d.getDay()] + "ที่ " + d.getDate() + " " + MONL[d.getMonth()] + " " + (d.getFullYear() + 543);
};
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const num = (n) => (+n || 0).toLocaleString("th-TH", { maximumFractionDigits: 2 });
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const pill = (t, c = "") => `<span class="pill ${c}">${esc(t)}</span>`;
export const line = (l, v) => `<p class="ln"><b>${esc(l)}:</b> ${esc(v).replace(/\n/g, "<br>")}</p>`;
export const empty = (t) => `<p class="empty">${esc(t)}</p>`;
export const okUrl = (u) => typeof u === "string" && /^https:\/\//.test(u);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const IMG = (p) => import.meta.env.BASE_URL + "img/" + p;

export const navigate = (p) => {
  const h = "#" + p;
  if (location.hash !== h) location.hash = h;
};

// [key, ชื่ออังกฤษ, ชื่อไทย, ป้ายเมนูไทย, ป้ายเมนูอังกฤษ, คำโปรยภาษาอังกฤษ]
export const SECTIONS = [
  ["home", "Home", "หน้าแรก", "หน้าแรก", "Home", "Your day at a glance"],
  ["cal", "Calendar", "ปฏิทิน", "ปฏิทิน", "Calendar", "Plans and appointments"],
  ["todo", "To-do", "สมุดงานประจำวัน", "To-do", "To-do", "A fresh page for every day"],
  ["daily", "Daily Rituals", "เช็กลิสต์ประจำวัน", "เช็กลิสต์", "Rituals", "Small habits, ticked each day"],
  ["secretary", "Secretary", "งานเลขา", "งานเลขา", "Secretary", "Tasks handed to you"],
  ["sites", "Field Sites", "บันทึกออกหน้างาน", "หน้างาน", "Sites", "Site visit logs and photos"],
  ["projects", "Projects", "โปรเจกต์", "โปรเจกต์", "Projects", "Bigger goals, step by step"],
  ["content", "Content", "คอนเทนต์", "คอนเทนต์", "Content", "Ideas, scripts and posts"],
  ["trips", "Trips", "ทริปที่วางแผน", "ทริป", "Trips", "Places you plan to go"],
  ["journal", "Travel Journal", "สมุดเที่ยว", "สมุดเที่ยว", "Journal", "Stories from the road"],
  ["baht", "Meal Budget", "จดค่ากิน", "ค่ากิน", "Meals", "What you spend on food"],
  ["food", "Calories", "แคลอรีและน้ำตาล", "แคลอรี", "Calories", "Calories and sugar"],
  ["novel", "Novel & Drawing", "นิยาย & วาดรูป", "นิยาย", "Novel", "Chapters and sketches"],
  ["exercise", "Exercise", "ออกกำลัง", "ออกกำลัง", "Exercise", "Moves and body weight"],
  ["money", "Money Goals", "เป้าเงิน", "เป้าเงิน", "Money", "Savings goals"],
  ["stock", "Pantry", "ของสำรอง", "ของสำรอง", "Pantry", "Supplies and expiry dates"],
  ["news", "Morning News", "ข่าวเช้า", "ข่าว", "News", "Morning headlines"],
  ["prompts", "Prompt Library", "คลัง Prompt", "Prompt", "Prompts", "Prompts worth keeping"],
  ["backup", "Backup", "สำรองข้อมูล", "สำรอง", "Backup", "Keep a copy of everything"]
];
export const SECTION_KEYS = SECTIONS.map((s) => s[0]);
export const sectionOf = (k) => SECTIONS.find((s) => s[0] === k) || SECTIONS[0];
