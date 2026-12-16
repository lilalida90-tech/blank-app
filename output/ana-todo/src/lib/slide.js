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

// o: { img, title, pill, credit, gap, pos: "top"|"bottom", focus: 0-100, big, pin, fontT, fontC }
export function drawSlide(canvas, o) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  g.fillStyle = "#101a14"; g.fillRect(0, 0, W, H);
  if (o.img) {
    const iw = o.img.naturalWidth || o.img.width, ih = o.img.naturalHeight || o.img.height;
    const k = Math.max(W / iw, H / ih), dw = iw * k, dh = ih * k;
    g.drawImage(o.img, (W - dw) / 2, -(dh - H) * ((o.focus ?? 50) / 100), dw, dh);
  }
  const top = o.pos !== "bottom";
  // ชั้นมืดบาง ๆ ใต้ตัวอักษร
  let s = g.createLinearGradient(0, top ? 0 : H, 0, top ? 560 : H - 600);
  s.addColorStop(0, "rgba(0,0,0,.5)"); s.addColorStop(0.62, "rgba(0,0,0,.18)"); s.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = s; g.fillRect(0, top ? 0 : H - 600, W, 600);
  if (top) { s = g.createLinearGradient(0, H, 0, H - 260); s.addColorStop(0, "rgba(0,0,0,.5)"); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(0, H - 260, W, 260); }

  const fT = FONTS[o.fontT] || FONTS.prompt, fC = FONTS[o.fontC] || FONTS.prompt;
  // หัวข้อ: ย่อให้พอดีความกว้าง
  let fs = o.big ? 150 : 126;
  g.textBaseline = "alphabetic";
  const title = o.title || "";
  if (title) { while (fs > 56) { g.font = `700 ${fs}px ${fT}`; if (g.measureText(title).width <= 1000) break; fs -= 4; } }
  // แคปซูล
  let ps = 40; const pill = o.pill || "";
  const pinW = o.pin !== false ? 40 + 14 : 0;
  let pw = 0;
  if (pill) { while (ps > 24) { g.font = `600 ${ps}px ${fT}`; pw = pinW + g.measureText(pill).width + 66; if (pw <= 1000) break; ps -= 2; } }
  const ph = 100;
  const pillY = top ? (o.big ? 340 : 330) : H - 150 - ph - 20;
  const titleY = top ? (o.big ? 268 : 262) : pillY - 44;
  const credY = H - 48;

  if (pill) {
    const px = (W - pw) / 2;
    // เบลอพื้นหลังหลังแคปซูลแบบพกพา (ย่อแล้วขยาย)
    const sm = document.createElement("canvas"); sm.width = Math.max(2, Math.round(pw / 14)); sm.height = Math.max(2, Math.round(ph / 14));
    sm.getContext("2d").drawImage(canvas, px, pillY, pw, ph, 0, 0, sm.width, sm.height);
    g.save(); rr(g, px, pillY, pw, ph, ph / 2); g.clip(); g.imageSmoothingQuality = "high"; g.drawImage(sm, px, pillY, pw, ph);
    g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(px, pillY, pw, ph); g.restore();
    rr(g, px + 1, pillY + 1, pw - 2, ph - 2, ph / 2 - 1); g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; g.stroke();
    g.save(); g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = 5; g.shadowOffsetY = 1; g.fillStyle = "#fff"; g.font = `600 ${ps}px ${fT}`; g.textAlign = "left";
    let tx = px + 33;
    if (o.pin !== false) { g.save(); g.translate(tx, pillY + (ph - 40) / 2); g.scale(40 / 24, 40 / 24); g.fill(new Path2D(PIN), "evenodd"); g.restore(); tx += 54; }
    g.fillText(pill, tx, pillY + ph / 2 + ps * 0.34); g.restore();
  }
  if (title) {
    g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 22; g.shadowOffsetY = 4; g.fillStyle = "#fff"; g.font = `700 ${fs}px ${fT}`; g.textAlign = "center";
    g.fillText(title, W / 2, titleY); g.restore();
  }
  if (o.credit) {
    g.save(); g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillStyle = "#fff"; g.font = `600 34px ${fC}`;
    spaced(g, o.credit.trim(), W / 2, credY, o.gap ?? 18); g.restore();
  }
}
