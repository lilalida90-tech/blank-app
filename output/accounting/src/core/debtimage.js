// ใบสรุปหนี้พนักงาน: สร้างแถวสมุดลูกหนี้ + วาดเป็นรูป PNG
import { num } from "./logic.js";

// แถวเหมือนสมุดลูกหนี้: ลำดับ · วันที่ · รายการ · ยอด · ยอดชำระ · ยอดคงเหลือ
export function statementRows(d, u) {
  const rows = [];
  let bal = 0;
  if (d.opening) {
    bal = d.opening;
    rows.push({ date: u.openingDate || "", desc: d.opening > 0 ? `ยอดยกมา${u.openingNote ? " · " + u.openingNote : ""}` : `ชำระคืนแล้วก่อนใช้ระบบ${u.openingNote ? " · " + u.openingNote : ""}`, add: d.opening > 0 ? d.opening : 0, pay: d.opening < 0 ? -d.opening : 0, bal });
  }
  for (const it of d.items) {
    if (it.pending) { rows.push({ date: it.e.date, desc: `${it.e.desc} (รออนุมัติ ยังไม่นับ)`, add: 0, pay: 0, bal, dim: true }); continue; }
    if (it.kind === "borrow") bal += it.amt; else bal -= it.amt;
    rows.push({ date: it.e.date, desc: it.e.desc, add: it.kind === "borrow" ? it.amt : 0, pay: it.kind === "borrow" ? 0 : it.amt, bal });
  }
  return rows.map((r) => ({ ...r, bal: Math.round(r.bal * 100) / 100 }));
}

const fmt = (n) => (n ? Number(n).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
function wrap(ctx, text, maxW) {
  const out = []; let line = "";
  for (const ch of String(text || "")) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; }
  out.push(line); return out;
}
const COLS = [["ที่", 60, "c"], ["วันที่", 170, "c"], ["รายการ", 560, "l"], ["ยอด (เพิ่มหนี้)", 190, "r"], ["ยอดชำระ", 190, "r"], ["ยอดคงเหลือ", 200, "r"]];
const W = COLS.reduce((a, c) => a + c[1], 0) + 60;

export async function drawDebtImage({ title, sub, rows, balance, fmtDate }) {
  try { await Promise.all([document.fonts.load("600 24px Sarabun"), document.fonts.load("700 40px Prompt")]); } catch { /* ฟอนต์สำรอง */ }
  const meas = document.createElement("canvas").getContext("2d"); meas.font = "24px Sarabun, sans-serif";
  const rs = rows.map((r, i) => { const lines = wrap(meas, r.desc, COLS[2][1] - 24); return { ...r, i: i + 1, lines, h: lines.length * 32 + 22 }; });
  const headH = 170, thH = 52, footH = 130;
  const H = headH + thH + rs.reduce((a, r) => a + r.h, 0) + (rs.length ? 0 : 80) + footH;
  const S = 2, cv = document.createElement("canvas"); cv.width = W * S; cv.height = H * S;
  const ctx = cv.getContext("2d"); ctx.scale(S, S);
  ctx.fillStyle = "#eef4f9"; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, "#1d4f73"); g.addColorStop(1, "#2f7fb5");
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(20, 20, W - 40, headH - 30, 22); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.font = "700 44px Prompt, Sarabun, sans-serif"; ctx.fillText(title, 50, 85);
  ctx.font = "26px Sarabun, sans-serif"; ctx.fillText(sub, 50, 125);
  let y = headH; const x0 = 30;
  ctx.fillStyle = "#1d4f73"; ctx.beginPath(); ctx.roundRect(x0, y, W - 60, thH, 12); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "700 24px Sarabun, sans-serif";
  const put = (txt, x, w, al, yy) => { ctx.textAlign = al === "c" ? "center" : al === "r" ? "right" : "left"; ctx.fillText(txt, al === "c" ? x + w / 2 : al === "r" ? x + w - 14 : x + 12, yy); };
  let x = x0; for (const [n, w, al] of COLS) { put(n, x, w, al, y + 35); x += w; }
  y += thH;
  if (!rs.length) { ctx.textAlign = "center"; ctx.fillStyle = "#6b7a88"; ctx.font = "700 28px Sarabun, sans-serif"; ctx.fillText("ยังไม่มีรายการ", W / 2, y + 50); y += 80; }
  rs.forEach((r, i) => {
    ctx.fillStyle = i % 2 ? "#f6fafd" : "#ffffff"; ctx.fillRect(x0, y, W - 60, r.h);
    ctx.strokeStyle = "#dbe6ee"; ctx.beginPath(); ctx.moveTo(x0, y + r.h); ctx.lineTo(W - 30, y + r.h); ctx.stroke();
    ctx.fillStyle = r.dim ? "#8a97a3" : "#1f2d3a"; ctx.font = "24px Sarabun, sans-serif";
    let xx = x0;
    put(String(r.i), xx, COLS[0][1], "c", y + 36); xx += COLS[0][1];
    put(r.date ? fmtDate(r.date) : "-", xx, COLS[1][1], "c", y + 36); xx += COLS[1][1];
    r.lines.forEach((ln, j) => put(ln, xx, COLS[2][1], "l", y + 36 + j * 32)); xx += COLS[2][1];
    put(fmt(r.add), xx, COLS[3][1], "r", y + 36); xx += COLS[3][1];
    ctx.fillStyle = r.pay ? "#2e9e6b" : ctx.fillStyle; put(fmt(r.pay), xx, COLS[4][1], "r", y + 36); xx += COLS[4][1];
    ctx.fillStyle = r.dim ? "#8a97a3" : "#1d4f73"; ctx.font = "700 24px Sarabun, sans-serif"; put(r.dim ? "" : fmt(r.bal) || "0.00", xx, COLS[5][1], "r", y + 36);
    y += r.h;
  });
  ctx.fillStyle = "#1d4f73"; ctx.beginPath(); ctx.roundRect(x0, y + 12, W - 60, 56, 12); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "700 28px Sarabun, sans-serif"; ctx.textAlign = "left"; ctx.fillText("หนี้คงเหลือ", x0 + 20, y + 49);
  ctx.textAlign = "right"; ctx.fillText(`${(Math.round(num(balance) * 100) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท`, W - 50, y + 49);
  ctx.textAlign = "center"; ctx.fillStyle = "#6b7a88"; ctx.font = "22px Sarabun, sans-serif";
  ctx.fillText("สร้างจากเว็บบัญชีรับ-จ่าย · Data Design Team", W / 2, H - 24);
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
