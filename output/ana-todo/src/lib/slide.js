// วาดสไลด์ท่องเที่ยว 3:4 (1080×1440) ลงบน canvas: ภาพพื้นหลัง · หัวข้อ · แคปซูลแก้วใส · เครดิตท้ายภาพ
export const W = 1080, H = 1440;
export const FONTS = { prompt: '"Prompt", sans-serif', web: '"Mashmellow", "Itim", sans-serif', mine: '"MySlideFont", "Prompt", sans-serif' };
const PIN = "M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z";

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const spaced = (g, text, cx, y, gap) => {
  const ch = [...text]; const ws = ch.map((c) => g.measureText(c).width);
  const total = ws.reduce((a, b) => a + b, 0) + gap * (ch.length - 1);
  let x = cx - total / 2; g.textAlign = "left";
  ch.forEach((c, i) => { g.fillText(c, x, y); x += ws[i] + gap; });
};

export async function loadFonts(o) {
  const want = [`700 100px ${FONTS[o.fontT] || FONTS.prompt}`, `600 40px ${FONTS[o.fontC] || FONTS.prompt}`, `600 40px ${FONTS.prompt}`];
  const txt = (o.title || "") + (o.pill || "") + (o.credit || "") + "กขค";
  await Promise.all(want.map((f) => document.fonts.load(f, txt).catch(() => {})));
}

// ตำแหน่งที่ผู้ใช้ลากเอง: { x, y: 0..1 (จุดกลาง), k: ขนาด } · ไม่มี = ใช้ตำแหน่งมาตรฐาน
// o: { img, title, pill, credit, gap, pos: "top"|"bottom", focus: 0-100, big, pin, fontT, fontC, at: { title, pill, credit }, sel, guide }
// คืนกรอบของแต่ละข้อความ { title: { x, y, w, h } } ไว้ใช้จับลาก
export function drawSlide(canvas, o) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d"), A = o.at || {}, box = {};
  g.fillStyle = "#101a14"; g.fillRect(0, 0, W, H);
  if (o.img) {
    const iw = o.img.naturalWidth || o.img.width, ih = o.img.naturalHeight || o.img.height;
    const k = Math.max(W / iw, H / ih), dw = iw * k, dh = ih * k;
    g.drawImage(o.img, -(dw - W) * ((o.fx ?? 50) / 100), -(dh - H) * ((o.focus ?? 50) / 100), dw, dh);
  }
  const top = o.pos !== "bottom", title = o.title || "", pill = o.pill || "", credit = (o.credit || "").trim();
  // ชั้นมืดบาง ๆ ใต้ตัวอักษร (ลากไปไหน เงาตามไปด้วย)
  const band = (y, r, a) => { const s = g.createLinearGradient(0, y - r, 0, y + r); s.addColorStop(0, "rgba(0,0,0,0)"); s.addColorStop(0.5, `rgba(0,0,0,${a})`); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(0, y - r, W, r * 2); };
  const mv = [title && A.title, pill && A.pill].filter(Boolean);
  let s;
  if (mv.length) band((mv.reduce((t, p) => t + p.y, 0) / mv.length) * H, 340, 0.34);
  else { s = g.createLinearGradient(0, top ? 0 : H, 0, top ? 560 : H - 600); s.addColorStop(0, "rgba(0,0,0,.5)"); s.addColorStop(0.62, "rgba(0,0,0,.18)"); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(0, top ? 0 : H - 600, W, 600); }
  if (credit && A.credit) band(A.credit.y * H, 130, 0.3);
  else if (top || mv.length) { s = g.createLinearGradient(0, H, 0, H - 260); s.addColorStop(0, "rgba(0,0,0,.5)"); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(0, H - 260, W, 260); }

  const fT = FONTS[o.fontT] || FONTS.prompt, fC = FONTS[o.fontC] || FONTS.prompt;
  g.textBaseline = "alphabetic";
  const pillY = top ? (o.big ? 340 : 330) : H - 270, titleY = top ? (o.big ? 268 : 262) : pillY - 44;
  if (pill) {
    const k = (A.pill && A.pill.k) || 1, pinned = o.pin !== false;
    let ps = 40, pw = 0;
    while (ps > 24) { g.font = `600 ${ps}px ${fT}`; pw = (pinned ? 54 : 0) + g.measureText(pill).width + 66; if (pw <= 1000) break; ps -= 2; }
    const w = pw * k, h = 100 * k, px = (A.pill ? A.pill.x * W : W / 2) - w / 2, py = (A.pill ? A.pill.y * H : pillY + 50) - h / 2;
    // เบลอพื้นหลังหลังแคปซูลแบบพกพา (ย่อแล้วขยาย)
    const sm = document.createElement("canvas"); sm.width = Math.max(2, Math.round(w / 14)); sm.height = Math.max(2, Math.round(h / 14));
    sm.getContext("2d").drawImage(canvas, px, py, w, h, 0, 0, sm.width, sm.height);
    g.save(); rr(g, px, py, w, h, h / 2); g.clip(); g.imageSmoothingQuality = "high"; g.drawImage(sm, px, py, w, h);
    g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(px, py, w, h); g.restore();
    rr(g, px + 1, py + 1, w - 2, h - 2, h / 2 - 1); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; g.stroke();
    g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 5; g.shadowOffsetY = 1; g.fillStyle = "#fff"; g.font = `600 ${ps * k}px ${fT}`; g.textAlign = "left";
    let tx = px + 33 * k;
    if (pinned) { g.save(); g.translate(tx, py + h / 2 - 20 * k); g.scale((40 * k) / 24, (40 * k) / 24); g.fill(new Path2D(PIN), "evenodd"); g.restore(); tx += 54 * k; }
    g.fillText(pill, tx, py + h / 2 + ps * k * 0.34); g.restore();
    box.pill = { x: px + w / 2, y: py + h / 2, w, h };
  }
  if (title) {
    // หัวข้อ: ย่อให้พอดีความกว้างก่อน แล้วค่อยคูณขนาดที่ผู้ใช้ตั้ง
    let fs = o.big ? 150 : 126; while (fs > 56) { g.font = `700 ${fs}px ${fT}`; if (g.measureText(title).width <= 1000) break; fs -= 4; }
    const z = fs * ((A.title && A.title.k) || 1), x = A.title ? A.title.x * W : W / 2, y = A.title ? A.title.y * H : titleY - fs * 0.35;
    g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 22; g.shadowOffsetY = 4; g.fillStyle = "#fff"; g.font = `700 ${z}px ${fT}`; g.textAlign = "center";
    g.fillText(title, x, y + z * 0.35); box.title = { x, y, w: g.measureText(title).width + 30, h: z * 1.35 }; g.restore();
  }
  if (credit) {
    const k = (A.credit && A.credit.k) || 1, x = A.credit ? A.credit.x * W : W / 2, y = A.credit ? A.credit.y * H : H - 60, gap = (o.gap ?? 18) * k;
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillStyle = "#fff"; g.font = `600 ${34 * k}px ${fC}`;
    spaced(g, credit, x, y + 12 * k, gap);
    const ch = [...credit]; box.credit = { x, y, w: ch.reduce((t, c) => t + g.measureText(c).width, 0) + gap * (ch.length - 1) + 40, h: 34 * k + 40 }; g.restore();
  }
  const b = o.sel && box[o.sel];
  if (b) {
    if (o.guide) { g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 3; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); }
    g.setLineDash([12, 10]); g.strokeStyle = "#fff"; g.lineWidth = 4; g.strokeRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h); g.setLineDash([]);
    const { x, z } = knobs(b);
    g.lineCap = "round"; g.lineWidth = 7;
    for (const [p, c] of [[x, "#d63b3b"], [z, "#1f8a6a"]]) { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], 38, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.stroke(); }
    g.beginPath(); g.moveTo(x[0] - 13, x[1] - 13); g.lineTo(x[0] + 13, x[1] + 13); g.moveTo(x[0] + 13, x[1] - 13); g.lineTo(x[0] - 13, x[1] + 13);
    g.moveTo(z[0] - 14, z[1] - 14); g.lineTo(z[0] + 14, z[1] + 14); g.moveTo(z[0] - 14, z[1] - 2); g.lineTo(z[0] - 14, z[1] - 14); g.lineTo(z[0] - 2, z[1] - 14); g.moveTo(z[0] + 14, z[1] + 2); g.lineTo(z[0] + 14, z[1] + 14); g.lineTo(z[0] + 2, z[1] + 14); g.stroke();
  }
  return box;
}
// จุดจับ: x = กากบาทลบ (มุมขวาบน) · z = ย่อ/ขยาย (มุมขวาล่าง) ไม่ให้หลุดขอบภาพ และไม่ทับกัน
export function knobs(b) {
  const c = (v, m) => Math.min(m - 44, Math.max(44, v)), r = c(b.x + b.w / 2, W), h = Math.max(b.h / 2, 46);
  let y1 = c(b.y - h, H), y2 = c(b.y + h, H); if (y2 - y1 < 90) { if (y1 <= 44) y2 = y1 + 90; else y1 = y2 - 90; }
  return { x: [r, y1], z: [r, y2] };
}
