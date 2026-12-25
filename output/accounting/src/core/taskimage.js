// สร้างรูปตารางงานค้าง (PNG) ด้วย canvas — ไว้ส่งแจ้งเตือนทางไลน์
import { statusOf, groupOf, taskCounts } from "./secretary.js";

const COLS = [["ที่", 54, "c"], ["งานที่สั่ง", 520, "l"], ["สถานะ", 150, "c"], ["กำหนดส่ง", 210, "c"], ["สั่งโดย / ปัญหา", 330, "l"]];
const W = COLS.reduce((a, c) => a + c[1], 0) + 60;

function wrap(ctx, text, maxW) {
  const out = []; let line = "";
  for (const ch of String(text || "")) {
    if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
  }
  out.push(line); return out;
}
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

export async function drawTaskImage(tasks, { today, fmtDate, daysTo, title = "รายงานงานค้าง" }) {
  try { await Promise.all([document.fonts.load("600 24px Sarabun"), document.fonts.load("700 40px Prompt")]); } catch { /* ใช้ฟอนต์สำรอง */ }
  const open = tasks.filter((t) => groupOf(t) === "open").sort((a, b) => {
    const la = a.due && daysTo(a.due) < 0, lb = b.due && daysTo(b.due) < 0;
    return (lb - la) || ((b.priority === "ด่วน") - (a.priority === "ด่วน")) || (a.due || "9999").localeCompare(b.due || "9999");
  });
  const c = taskCounts(tasks);
  const meas = document.createElement("canvas").getContext("2d");
  meas.font = "24px Sarabun, sans-serif";
  const rows = open.map((t) => {
    const late = t.due && daysTo(t.due) < 0;
    const due = t.due ? [fmtDate(t.due), late ? `เลยมา ${-daysTo(t.due)} วัน` : daysTo(t.due) === 0 ? "วันนี้" : `อีก ${daysTo(t.due)} วัน`] : ["-"];
    const who = [t.from ? `โดย ${t.from}` : "", t.problem ? `ปัญหา: ${t.problem}` : ""].filter(Boolean).join(" · ");
    const cells = [wrap(meas, (t.priority === "ด่วน" ? "[ด่วน] " : "") + t.text + (t.note ? ` (${t.note})` : ""), COLS[1][1] - 24), wrap(meas, statusOf(t), COLS[2][1] - 16), due, wrap(meas, who || "-", COLS[4][1] - 24)];
    const n = Math.max(1, ...cells.map((x) => x.length));
    return { t, late, cells, h: n * 32 + 22 };
  });
  const headH = 170, thH = 52, footH = 60;
  const H = headH + thH + rows.reduce((a, r) => a + r.h, 0) + (rows.length ? 0 : 90) + footH;
  const S = 2, cv = document.createElement("canvas");
  cv.width = W * S; cv.height = H * S;
  const ctx = cv.getContext("2d"); ctx.scale(S, S);
  ctx.fillStyle = "#eef4f9"; ctx.fillRect(0, 0, W, H);
  // หัว
  const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#1d4f73"); g.addColorStop(1, "#2f7fb5");
  ctx.fillStyle = g; rr(ctx, 20, 20, W - 40, headH - 30, 22); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic";
  ctx.font = "700 44px Prompt, Sarabun, sans-serif"; ctx.fillText(`📋 ${title}`, 50, 85);
  ctx.font = "26px Sarabun, sans-serif"; ctx.fillText(`Data Design Team · ณ วันที่ ${fmtDate(today)}`, 50, 125);
  const chips = [[`ค้างอยู่ ${c.open}`, "#ffffff", "#1d4f73"], [`เสร็จสิ้น ${c.done}`, "#2e9e6b", "#fff"], [`ยกเลิก ${c.cancel}`, "#9aa7b4", "#fff"]];
  let cx = W - 50;
  ctx.font = "700 24px Sarabun, sans-serif";
  for (const [txt, bg, fg] of chips.reverse()) { const w = ctx.measureText(txt).width + 36; cx -= w; ctx.fillStyle = bg; rr(ctx, cx, 62, w, 44, 22); ctx.fill(); ctx.fillStyle = fg; ctx.fillText(txt, cx + 18, 93); cx -= 12; }
  // ตาราง
  let y = headH; const x0 = 30;
  ctx.fillStyle = "#1d4f73"; rr(ctx, x0, y, W - 60, thH, 12); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "700 24px Sarabun, sans-serif";
  let x = x0;
  for (const [name, w, al] of COLS) { ctx.textAlign = al === "c" ? "center" : "left"; ctx.fillText(name, al === "c" ? x + w / 2 : x + 12, y + 35); x += w; }
  y += thH;
  if (!rows.length) { ctx.textAlign = "center"; ctx.fillStyle = "#2e9e6b"; ctx.font = "700 32px Sarabun, sans-serif"; ctx.fillText("🎉 ไม่มีงานค้าง", W / 2, y + 58); y += 90; }
  rows.forEach((r, i) => {
    ctx.fillStyle = r.late ? "#fdeceb" : i % 2 ? "#f6fafd" : "#ffffff"; ctx.fillRect(x0, y, W - 60, r.h);
    ctx.strokeStyle = "#dbe6ee"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y + r.h); ctx.lineTo(W - 30, y + r.h); ctx.stroke();
    let xx = x0;
    COLS.forEach(([, w, al], k) => {
      ctx.textAlign = al === "c" ? "center" : "left";
      const lines = k === 0 ? [String(i + 1)] : r.cells[k - 1];
      lines.forEach((ln, j) => {
        ctx.font = k === 1 ? "600 24px Sarabun, sans-serif" : "24px Sarabun, sans-serif";
        ctx.fillStyle = k === 3 && r.late && j === 1 ? "#c0392b" : k === 1 && r.t.priority === "ด่วน" ? "#b5470a" : "#1f2d3a";
        ctx.fillText(ln, al === "c" ? xx + w / 2 : xx + 12, y + 36 + j * 32);
      });
      xx += w;
    });
    y += r.h;
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#6b7a88"; ctx.font = "22px Sarabun, sans-serif";
  ctx.fillText("สร้างจากเว็บบัญชีรับ-จ่าย · Data Design Team", W / 2, H - 22);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}

// รูปตารางนัดหมายของเดือน (รวมวันหยุดและกำหนดส่งงาน)
const ECOLS = [["วันที่", 190, "c"], ["วัน", 110, "c"], ["เวลา", 110, "c"], ["เรื่อง / รายละเอียด", 620, "l"], ["ประเภท", 230, "c"]];
const EW = ECOLS.reduce((a, c) => a + c[1], 0) + 60;
export async function drawEventImage(rows, { title, sub }) {
  try { await Promise.all([document.fonts.load("600 24px Sarabun"), document.fonts.load("700 40px Prompt")]); } catch { /* ฟอนต์สำรอง */ }
  const meas = document.createElement("canvas").getContext("2d");
  meas.font = "24px Sarabun, sans-serif";
  const rs = rows.map((r) => {
    const lines = wrap(meas, r.text + (r.note ? ` (${r.note})` : ""), ECOLS[3][1] - 24);
    return { ...r, lines, h: Math.max(1, lines.length) * 32 + 22 };
  });
  const headH = 170, thH = 52, footH = 60;
  const H = headH + thH + rs.reduce((a, r) => a + r.h, 0) + (rs.length ? 0 : 90) + footH;
  const S = 2, cv = document.createElement("canvas");
  cv.width = EW * S; cv.height = H * S;
  const ctx = cv.getContext("2d"); ctx.scale(S, S);
  ctx.fillStyle = "#eef4f9"; ctx.fillRect(0, 0, EW, H);
  const g = ctx.createLinearGradient(0, 0, EW, 0); g.addColorStop(0, "#1d4f73"); g.addColorStop(1, "#2f7fb5");
  ctx.fillStyle = g; rr(ctx, 20, 20, EW - 40, headH - 30, 22); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.font = "700 44px Prompt, Sarabun, sans-serif"; ctx.fillText(`📅 ${title}`, 50, 85);
  ctx.font = "26px Sarabun, sans-serif"; ctx.fillText(sub, 50, 125);
  let y = headH; const x0 = 30;
  ctx.fillStyle = "#1d4f73"; rr(ctx, x0, y, EW - 60, thH, 12); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "700 24px Sarabun, sans-serif";
  let x = x0;
  for (const [name, w, al] of ECOLS) { ctx.textAlign = al === "c" ? "center" : "left"; ctx.fillText(name, al === "c" ? x + w / 2 : x + 12, y + 35); x += w; }
  y += thH;
  if (!rs.length) { ctx.textAlign = "center"; ctx.fillStyle = "#6b7a88"; ctx.font = "700 30px Sarabun, sans-serif"; ctx.fillText("ไม่มีนัดหมายในช่วงนี้", EW / 2, y + 58); y += 90; }
  rs.forEach((r, i) => {
    ctx.fillStyle = r.holiday ? "#fff4dc" : r.task ? "#eaf7f1" : i % 2 ? "#f6fafd" : "#ffffff"; ctx.fillRect(x0, y, EW - 60, r.h);
    ctx.strokeStyle = "#dbe6ee"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y + r.h); ctx.lineTo(EW - 30, y + r.h); ctx.stroke();
    let xx = x0;
    ECOLS.forEach(([, w, al], k) => {
      ctx.textAlign = al === "c" ? "center" : "left";
      const lines = k === 0 ? [r.dateText] : k === 1 ? [r.day] : k === 2 ? [r.time || "-"] : k === 3 ? r.lines : [r.kind];
      lines.forEach((ln, j) => { ctx.font = k === 3 ? "600 24px Sarabun, sans-serif" : "24px Sarabun, sans-serif"; ctx.fillStyle = "#1f2d3a"; ctx.fillText(ln, al === "c" ? xx + w / 2 : xx + 12, y + 36 + j * 32); });
      xx += w;
    });
    y += r.h;
  });
  ctx.textAlign = "center"; ctx.fillStyle = "#6b7a88"; ctx.font = "22px Sarabun, sans-serif";
  ctx.fillText("สร้างจากเว็บบัญชีรับ-จ่าย · Data Design Team", EW / 2, H - 22);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
