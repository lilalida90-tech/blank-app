// ตัดต่อรูปแนวคอลลาจ/โพลารอยด์/สตอรี่ ลงบน canvas ทั้งหมดวาดเองด้วยโค้ด ไม่ใช้รูปสำเร็จจากที่อื่น
export const SIZES = { story: [1080, 1920], p34: [1080, 1440] };
export const LAYOUTS = [
  { k: "stack2", t: "ซ้อน 2 ช่อง + กรอบสีหลังภาพ", n: 2 },
  { k: "stack3", t: "ซ้อน 3 ช่อง", n: 3 },
  { k: "polaroid", t: "โพลารอยด์", n: 3 },
  { k: "full", t: "ภาพเต็ม + ลายเส้นวาดมือ", n: 1 },
  { k: "circle", t: "วงกลม + ข้อความสตอรี่", n: 1 },
  { k: "tiles", t: "สลับช่องหมากรุก (ฟ้า/พื้นน้ำ)", n: 2 },
  { k: "strip3", t: "3 ช่องตั้งต่อกัน (ไม่มีขอบ)", n: 3 },
  { k: "swap", t: "สลับช่องกลาง 2 รูป", n: 2 },
  { k: "bars", t: "3 แถบลอยบนภาพ", n: 4 },
  { k: "clear", t: "เฉพาะข้อความ (พื้นโปร่งใส)", n: 0 }
];
export const PALETTES = [
  { k: "sky", t: "ฟ้า", bg: "#cfe3f1", ac: "#2f6fd6" },
  { k: "sage", t: "เขียวเสจ", bg: "#dfe8d6", ac: "#4f7a45" },
  { k: "sand", t: "ทราย", bg: "#f2e6d0", ac: "#e07a3f" },
  { k: "rose", t: "ชมพู", bg: "#f6dde0", ac: "#d6577a" },
  { k: "sea", t: "ทะเล", bg: "#8fd4d8", ac: "#f5f0e0" },
  { k: "ink", t: "เข้ม", bg: "#1c2a22", ac: "#e6d9a8" }
];
// สติกเกอร์: kind → วาดที่จุด (0,0) ขนาดประมาณ 1 หน่วย = รัศมี
const P = (g, f) => { g.beginPath(); f(g); };
export const STICKERS = [
  { k: "sun", t: "ดวงอาทิตย์", line: true },
  { k: "star", t: "ดาว", line: true },
  { k: "heart", t: "หัวใจ", line: true },
  { k: "leaf", t: "ใบไม้", line: true },
  { k: "spark", t: "ประกาย", line: true },
  { k: "cloud", t: "เมฆ", line: true },
  { k: "shell", t: "เปลือกหอย", line: false },
  { k: "starfish", t: "ดาวทะเล", line: false },
  { k: "flower", t: "ดอกไม้", line: false },
  { k: "coconut", t: "มะพร้าว", line: false },
  { k: "wave", t: "คลื่น", line: true },
  { k: "tape", t: "เทปกาว", line: false },
  { k: "alarm", t: "ป้ายนาฬิกาปลุก", line: false },
  { k: "pin", t: "หมุดแผนที่", line: true },
  { k: "mountain", t: "ภูเขา", line: true },
  { k: "tent", t: "เต็นท์", line: true },
  { k: "camera", t: "กล้อง", line: true },
  { k: "coffee", t: "กาแฟ", line: true },
  { k: "plane", t: "เครื่องบิน", line: true },
  { k: "music", t: "โน้ตเพลง", line: true },
  { k: "moon", t: "พระจันทร์", line: true },
  { k: "gem", t: "เพชรสีเขียว", line: false },
  { k: "dice", t: "ลูกเต๋า", line: false },
  { k: "sequin", t: "เลื่อมสีน้ำเงิน", line: false },
  { k: "chrome", t: "ดาวโครเมียม", line: false },
  { k: "toast", t: "ขนมปังปิ้ง", line: false },
  { k: "iced", t: "เครื่องดื่มเย็น", line: false },
  { k: "bow", t: "โบว์", line: false },
  { k: "clip", t: "คลิปหนีบกระดาษ", line: false },
  { k: "ticket", t: "ตั๋ว", line: false },
  { k: "bubble", t: "บับเบิลคำพูด", line: false }
];
const starPath = (g, n, r1, r2) => { for (let i = 0; i < n * 2; i++) { const a = (Math.PI * i) / n - Math.PI / 2, r = i % 2 ? r2 : r1; g[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
export function drawSticker(g, kind, s, color) {
  g.save(); g.scale(s, s); g.lineCap = "round"; g.lineJoin = "round";
  const line = (w = 0.07) => { g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  const fill = (c, edge = "#fff") => { g.fillStyle = c; g.fill(); g.strokeStyle = edge; g.lineWidth = 0.07; g.stroke(); };
  switch (kind) {
    case "sun": P(g, (g) => g.arc(0, 0, 0.42, 0, 7)); line(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; P(g, (g) => { g.moveTo(Math.cos(a) * 0.6, Math.sin(a) * 0.6); g.lineTo(Math.cos(a) * (i % 2 ? 0.78 : 0.92), Math.sin(a) * (i % 2 ? 0.78 : 0.92)); }); line(); } break;
    case "star": P(g, (g) => starPath(g, 5, 0.9, 0.38)); line(0.08); break;
    case "heart": P(g, (g) => { g.moveTo(0, 0.75); g.bezierCurveTo(-1.1, 0.05, -0.65, -0.8, 0, -0.3); g.bezierCurveTo(0.65, -0.8, 1.1, 0.05, 0, 0.75); }); line(0.08); break;
    case "leaf": P(g, (g) => { g.moveTo(-0.8, 0.6); g.bezierCurveTo(-0.9, -0.5, 0.1, -0.9, 0.85, -0.7); g.bezierCurveTo(0.9, 0.1, 0.2, 0.8, -0.8, 0.6); }); line(0.07); P(g, (g) => { g.moveTo(-0.8, 0.6); g.lineTo(0.3, -0.3); }); line(0.05); break;
    case "spark": P(g, (g) => { g.moveTo(0, -0.9); g.quadraticCurveTo(0.08, -0.08, 0.9, 0); g.quadraticCurveTo(0.08, 0.08, 0, 0.9); g.quadraticCurveTo(-0.08, 0.08, -0.9, 0); g.quadraticCurveTo(-0.08, -0.08, 0, -0.9); }); line(0.06); break;
    case "cloud": P(g, (g) => { g.moveTo(-0.7, 0.3); g.arc(-0.45, 0.02, 0.3, 2.3, 4.6); g.arc(-0.05, -0.2, 0.38, 3.5, 6); g.arc(0.5, 0.02, 0.3, 4.6, 1.2); g.lineTo(-0.7, 0.3); }); line(0.07); break;
    case "wave": P(g, (g) => { g.moveTo(-0.9, 0); for (let i = 0; i < 3; i++) { g.quadraticCurveTo(-0.9 + i * 0.6 + 0.15, -0.35, -0.9 + i * 0.6 + 0.3, 0); g.quadraticCurveTo(-0.9 + i * 0.6 + 0.45, 0.35, -0.9 + i * 0.6 + 0.6, 0); } }); line(0.08); break;
    case "shell": P(g, (g) => { g.moveTo(0, 0.8); g.bezierCurveTo(-1, 0.3, -0.9, -0.7, 0, -0.75); g.bezierCurveTo(0.9, -0.7, 1, 0.3, 0, 0.8); }); fill("#f6d9c4"); for (let i = -2; i <= 2; i++) { P(g, (g) => { g.moveTo(0, 0.78); g.lineTo(i * 0.3, -0.62 + Math.abs(i) * 0.1); }); g.strokeStyle = "#d9a98a"; g.lineWidth = 0.04; g.stroke(); } break;
    case "starfish": P(g, (g) => starPath(g, 5, 0.9, 0.42)); fill("#f08a5d"); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 - 1.57; P(g, (g) => g.arc(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.04, 0, 7)); g.fillStyle = "#fbd2b8"; g.fill(); } break;
    case "flower": for (let i = 0; i < 5; i++) { g.save(); g.rotate((i / 5) * 6.283); P(g, (g) => g.ellipse(0, -0.5, 0.3, 0.45, 0, 0, 7)); fill("#fff6f0", "#f0b8c8"); g.restore(); } P(g, (g) => g.arc(0, 0, 0.22, 0, 7)); fill("#f7c948", "#fff"); break;
    case "coconut": P(g, (g) => g.arc(0, 0, 0.7, 0, 7)); fill("#8a5a3b"); P(g, (g) => g.arc(-0.2, -0.2, 0.08, 0, 7)); g.fillStyle = "#3a2417"; g.fill(); P(g, (g) => g.arc(0.15, -0.28, 0.08, 0, 7)); g.fill(); P(g, (g) => g.arc(-0.02, -0.02, 0.08, 0, 7)); g.fill(); break;
    case "alarm": { g.fillStyle = "#0b0b0b"; g.beginPath(); g.roundRect ? g.roundRect(-1.3, -0.55, 2.6, 1.1, 0.35) : g.rect(-1.3, -0.55, 2.6, 1.1); g.fill(); g.fillStyle = "#fff"; g.font = "500 0.62px Prompt, sans-serif"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("05:45", -1.1, 0.02); g.fillStyle = "#32d74b"; g.beginPath(); g.roundRect ? g.roundRect(0.45, -0.24, 0.7, 0.48, 0.24) : g.rect(0.45, -0.24, 0.7, 0.48); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(0.91, 0, 0.2, 0, 7); g.fill(); break; }
    case "pin": P(g, (g) => { g.moveTo(0, 0.95); g.bezierCurveTo(-0.9, 0.1, -0.75, -0.9, 0, -0.9); g.bezierCurveTo(0.75, -0.9, 0.9, 0.1, 0, 0.95); }); line(0.08); P(g, (g) => g.arc(0, -0.3, 0.25, 0, 7)); line(0.07); break;
    case "mountain": P(g, (g) => { g.moveTo(-0.95, 0.6); g.lineTo(-0.3, -0.5); g.lineTo(0.05, 0.05); g.lineTo(0.35, -0.3); g.lineTo(0.95, 0.6); g.closePath(); }); line(0.08); break;
    case "tent": P(g, (g) => { g.moveTo(-0.95, 0.65); g.lineTo(0, -0.7); g.lineTo(0.95, 0.65); g.closePath(); }); line(0.08); P(g, (g) => { g.moveTo(0, -0.7); g.lineTo(0, 0.65); }); line(0.06); break;
    case "camera": P(g, (g) => { g.moveTo(-0.9, -0.35); g.lineTo(-0.4, -0.35); g.lineTo(-0.25, -0.6); g.lineTo(0.25, -0.6); g.lineTo(0.4, -0.35); g.lineTo(0.9, -0.35); g.lineTo(0.9, 0.55); g.lineTo(-0.9, 0.55); g.closePath(); }); line(0.07); P(g, (g) => g.arc(0, 0.1, 0.3, 0, 7)); line(0.07); break;
    case "coffee": P(g, (g) => { g.moveTo(-0.7, -0.2); g.lineTo(0.5, -0.2); g.lineTo(0.4, 0.6); g.lineTo(-0.6, 0.6); g.closePath(); }); line(0.07); P(g, (g) => g.arc(0.55, 0.15, 0.25, -1.4, 1.4)); line(0.06); P(g, (g) => { g.moveTo(-0.3, -0.45); g.quadraticCurveTo(-0.45, -0.65, -0.3, -0.85); g.moveTo(0.1, -0.45); g.quadraticCurveTo(-0.05, -0.65, 0.1, -0.85); }); line(0.05); break;
    case "plane": P(g, (g) => { g.moveTo(-0.9, 0.1); g.lineTo(0.9, -0.5); g.lineTo(0.3, 0.7); g.lineTo(0.05, 0.15); g.closePath(); }); line(0.07); P(g, (g) => { g.moveTo(0.9, -0.5); g.lineTo(0.05, 0.15); }); line(0.05); break;
    case "music": P(g, (g) => { g.moveTo(-0.3, 0.55); g.lineTo(-0.3, -0.7); g.lineTo(0.6, -0.9); g.lineTo(0.6, 0.35); }); line(0.07); P(g, (g) => g.ellipse(-0.5, 0.58, 0.22, 0.17, 0, 0, 7)); line(0.07); P(g, (g) => g.ellipse(0.4, 0.38, 0.22, 0.17, 0, 0, 7)); line(0.07); break;
    case "moon": P(g, (g) => { g.arc(0, 0, 0.8, 0.9, 5.4); g.arc(0.35, -0.1, 0.62, 5.0, 1.15, true); }); line(0.08); break;
    case "gem": P(g, (g) => { g.moveTo(0, -0.95); g.lineTo(0.5, 0); g.lineTo(0, 0.95); g.lineTo(-0.5, 0); g.closePath(); }); fill("#43d63a", "#d9ffd0"); P(g, (g) => { g.moveTo(0, -0.95); g.lineTo(0.18, 0); g.lineTo(0, 0.95); }); g.fillStyle = "rgba(255,255,255,.3)"; g.fill(); break;
    case "dice": g.save(); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = 0.12; g.shadowOffsetY = 0.05; P(g, (g) => { g.moveTo(-0.55, -0.7); g.arcTo(0.7, -0.7, 0.7, 0.7, 0.25); g.arcTo(0.7, 0.7, -0.7, 0.7, 0.25); g.arcTo(-0.7, 0.7, -0.7, -0.7, 0.25); g.arcTo(-0.7, -0.7, 0.7, -0.7, 0.25); g.closePath(); }); g.fillStyle = "#fbfbfb"; g.fill(); g.restore(); g.strokeStyle = "#d8d8d8"; g.lineWidth = 0.04; g.stroke(); g.fillStyle = "#222"; [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.12, 0, 7); g.fill(); }); break;
    case "sequin": P(g, (g) => g.arc(0, 0, 0.75, 0, 7)); { const q = g.createRadialGradient(-0.2, -0.2, 0.05, 0, 0, 0.8); q.addColorStop(0, "#6fa3ff"); q.addColorStop(1, "#1e4fb8"); g.fillStyle = q; g.fill(); } g.strokeStyle = "#173f94"; g.lineWidth = 0.06; g.stroke(); P(g, (g) => g.arc(0, 0, 0.45, 0, 7)); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 0.04; g.stroke(); P(g, (g) => g.arc(0, 0, 0.14, 0, 7)); g.fillStyle = "#e9f0ff"; g.fill(); break;
    case "chrome": P(g, (g) => starPath(g, 5, 0.95, 0.5)); { const q = g.createLinearGradient(-0.8, -0.8, 0.8, 0.9); q.addColorStop(0, "#f4f4f6"); q.addColorStop(0.45, "#8e919a"); q.addColorStop(0.6, "#d9dbe0"); q.addColorStop(1, "#5f626b"); g.fillStyle = q; g.fill(); } g.strokeStyle = "#4b4e57"; g.lineWidth = 0.05; g.lineJoin = "round"; g.stroke(); break;
    case "toast": P(g, (g) => { g.moveTo(-0.7, 0.75); g.lineTo(-0.7, -0.05); g.bezierCurveTo(-1, -0.3, -0.9, -0.85, -0.4, -0.85); g.lineTo(0.4, -0.85); g.bezierCurveTo(0.9, -0.85, 1, -0.3, 0.7, -0.05); g.lineTo(0.7, 0.75); g.closePath(); }); fill("#e0a050", "#b5712f"); P(g, (g) => { g.moveTo(-0.52, 0.6); g.lineTo(-0.52, 0); g.bezierCurveTo(-0.8, -0.25, -0.72, -0.68, -0.34, -0.68); g.lineTo(0.34, -0.68); g.bezierCurveTo(0.72, -0.68, 0.8, -0.25, 0.52, 0); g.lineTo(0.52, 0.6); g.closePath(); }); g.fillStyle = "#f6d28f"; g.fill(); g.fillStyle = "#ffe477"; g.fillRect(-0.2, -0.3, 0.4, 0.34); g.strokeStyle = "#e8bf3b"; g.lineWidth = 0.03; g.strokeRect(-0.2, -0.3, 0.4, 0.34); break;
    case "iced": P(g, (g) => g.arc(0, 0, 0.85, 0, 7)); fill("#b9e24e", "#f3ffd6"); P(g, (g) => g.arc(0, 0, 0.68, 0, 7)); g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 0.04; g.stroke(); [[-0.3, -0.25, 20], [0.25, -0.3, -15], [0.05, 0.25, 35], [-0.32, 0.3, -30]].forEach(([x, y, r]) => { g.save(); g.translate(x, y); g.rotate((r * Math.PI) / 180); g.fillStyle = "rgba(255,255,255,.55)"; g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 0.025; g.beginPath(); if (g.roundRect) g.roundRect(-0.2, -0.2, 0.4, 0.4, 0.07); else g.rect(-0.2, -0.2, 0.4, 0.4); g.fill(); g.stroke(); g.restore(); }); break;
    case "bow": P(g, (g) => { g.moveTo(0, 0); g.bezierCurveTo(-0.5, -0.8, -1, -0.6, -0.95, -0.05); g.bezierCurveTo(-1, 0.55, -0.5, 0.7, 0, 0); g.moveTo(0, 0); g.bezierCurveTo(0.5, -0.8, 1, -0.6, 0.95, -0.05); g.bezierCurveTo(1, 0.55, 0.5, 0.7, 0, 0); }); fill("#f3eef6", "#c9bfd2"); P(g, (g) => { g.moveTo(-0.1, 0.1); g.lineTo(-0.45, 0.85); g.lineTo(-0.2, 0.75); g.lineTo(-0.05, 0.95); g.lineTo(0.05, 0.1); g.moveTo(0.1, 0.1); g.lineTo(0.45, 0.85); g.lineTo(0.2, 0.75); g.lineTo(0.05, 0.95); }); fill("#ebe4f0", "#c9bfd2"); P(g, (g) => g.ellipse(0, 0, 0.17, 0.2, 0, 0, 7)); fill("#f8f4fa", "#c9bfd2"); break;
    case "clip": P(g, (g) => { g.moveTo(0.3, -0.7); g.lineTo(0.3, 0.45); g.arc(0, 0.45, 0.3, 0, Math.PI); g.lineTo(-0.3, -0.45); g.arc(-0.15, -0.45, 0.15, Math.PI, 0); g.lineTo(0.0, 0.35); }); g.strokeStyle = "#9aa0aa"; g.lineWidth = 0.09; g.stroke(); g.strokeStyle = "#e3e6ea"; g.lineWidth = 0.03; g.stroke(); break;
    case "ticket": P(g, (g) => { g.moveTo(-0.95, -0.5); g.lineTo(0.95, -0.5); g.lineTo(0.95, -0.15); g.arc(0.95, 0, 0.15, -1.5708, 1.5708, true); g.lineTo(0.95, 0.5); g.lineTo(-0.95, 0.5); g.lineTo(-0.95, 0.15); g.arc(-0.95, 0, 0.15, 1.5708, -1.5708, true); g.closePath(); }); fill("#fff1bf", "#e0c36a"); g.setLineDash([0.08, 0.07]); g.strokeStyle = "#caa63e"; g.lineWidth = 0.035; g.beginPath(); g.moveTo(0.45, -0.4); g.lineTo(0.45, 0.4); g.stroke(); g.setLineDash([]); break;
    case "bubble": g.save(); g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = 0.1; g.shadowOffsetY = 0.04; P(g, (g) => { g.moveTo(-0.55, -0.55); g.arcTo(0.95, -0.55, 0.95, 0.35, 0.4); g.arcTo(0.95, 0.35, -0.95, 0.35, 0.4); g.lineTo(-0.55, 0.35); g.lineTo(-0.75, 0.8); g.lineTo(-0.3, 0.35); g.arcTo(-0.95, 0.35, -0.95, -0.55, 0.4); g.arcTo(-0.95, -0.55, 0.95, -0.55, 0.4); g.closePath(); }); g.fillStyle = "#fff"; g.fill(); g.restore(); break;
    case "tape": g.rotate(-0.12); g.fillStyle = "rgba(240,225,170,.85)"; g.fillRect(-0.9, -0.3, 1.8, 0.6); g.strokeStyle = "rgba(0,0,0,.08)"; g.lineWidth = 0.03; g.strokeRect(-0.9, -0.3, 1.8, 0.6); break;
    default: break;
  }
  g.restore();
}

const cover = (g, img, x, y, w, h, fx = 50, fy = 50, fz = 1) => {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(w / iw, h / ih) * fz, dw = iw * k, dh = ih * k;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.drawImage(img, x - (dw - w) * (fx / 100), y - (dh - h) * (fy / 100), dw, dh); g.restore();
};
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

// รูปในกรอบหมุนได้ + เงา
function frame(g, img, cx, cy, w, h, rot, o) {
  g.save(); g.translate(cx, cy); g.rotate((rot * Math.PI) / 180);
  if (o.back) { g.save(); g.rotate((o.back.rot * Math.PI) / 180); g.fillStyle = o.back.c; g.fillRect(-w / 2 + o.back.dx, -h / 2 + o.back.dy, w, h); g.restore(); }
  g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 36; g.shadowOffsetY = 14;
  if (o.polaroid) {
    const pad = w * 0.05, bot = h * 0.2; g.fillStyle = "#fffdf8"; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = "transparent";
    if (img) cover(g, img, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad - bot, o.fx, o.fy, o.fz);
    else { g.fillStyle = "rgba(0,0,0,.08)"; g.fillRect(-w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad - bot); }
  } else {
    g.fillStyle = "#fff"; g.fillRect(-w / 2 - (o.border || 0), -h / 2 - (o.border || 0), w + (o.border || 0) * 2, h + (o.border || 0) * 2); g.shadowColor = "transparent";
    if (img) cover(g, img, -w / 2, -h / 2, w, h, o.fx, o.fy, o.fz); else { g.fillStyle = "rgba(0,0,0,.1)"; g.fillRect(-w / 2, -h / 2, w, h); }
  }
  g.restore();
}

let noiseTile;
const noise = () => {
  if (noiseTile) return noiseTile;
  const c = document.createElement("canvas"); c.width = c.height = 220; const g = c.getContext("2d"), d = g.createImageData(220, 220);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return (noiseTile = c);
};

export const fontOf = (f) => (typeof f === "string" && f.startsWith("my:") ? `"MyFont_${f.slice(3)}", "Prompt", sans-serif` : FONTS[f] || FONTS.prompt);
export const FONTS = { prompt: '"Prompt", sans-serif', web: '"Mashmellow", "Itim", sans-serif', mine: '"MySlideFont", "Prompt", sans-serif' };

const barBoxes = (W, H) => { const w = W * (H / W > 1.5 ? 0.78 : 0.68), h = w / 2.96, gap = h * 0.084, y0 = H * 0.493 - (h * 3 + gap * 2) / 2; return [0, 1, 2].map((i) => [(W - w) / 2, y0 + i * (h + gap), w, h]); };
// ช่องกลางของแบบ "สลับช่อง": q = ขนาด · y = จุดกลางช่องบน/ล่าง · ins = เลื่อนรูปในช่อง (สัดส่วนของครึ่งภาพ)
export const SWAPS = { same: { q: 0.42, y: [0.48, 0.48], ins: [[0, 0], [0, 0]] }, demo: { q: 0.385, y: [0.576, 0.42], ins: [[0, -0.14], [0, 0.21]] } };
const swapBox = (o, W, H) => { const v = o.sw || SWAPS.same, hh = H / 2, q = Math.min(W, hh) * v.q; return { v, hh, q, qx: (W - q) / 2, qy: v.y.map((c) => Math.min(hh - q, Math.max(0, hh * c - q / 2))) }; };
// รูปในช่องกลาง n: ขนาดเท่ารูปใหญ่ เลื่อนได้ แต่ไม่ให้เห็นขอบรูป
export function insetRect(o, img, f, n, W, H) {
  const { v, hh, q, qx, qy } = swapBox(o, W, H), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k = Math.max(W / iw, (hh + 1) / ih) * (f.z || 1), w = iw * k, h = ih * k, x = -(w - W) * ((f.x ?? 50) / 100), y = -(h - hh - 1) * ((f.y ?? 50) / 100);
  const lim = (d, a, len, b) => Math.min(b - a, Math.max(b + q - a - len, d));
  return { x, y, w, h, dx: lim(v.ins[n][0] * W, x, w, qx), dy: lim(v.ins[n][1] * hh, y, h, qy[n]) };
}
// รูปที่อยู่ตรงจุด x,y ของแต่ละเลย์เอาต์ → { i, w, h } (ไว้ลากขยับรูปบนภาพ) · เลย์เอาต์ที่หมุนกรอบใช้กรอบประมาณ
export function photoAt(o, n, x, y) {
  const [W, H] = SIZES[o.size] || SIZES.story, L = o.layout, r = (i, w, h) => (n ? { i: i % n, w, h } : null);
  if (L === "swap") { const { hh, q, qx, qy } = swapBox(o, W, H), b = y >= hh ? 1 : 0, yy = y - b * hh, inQ = x > qx && x < qx + q && yy > qy[b] && yy < qy[b] + q; return n ? { ...r(inQ ? 1 - b : b, W, hh), ...(inQ ? { win: b } : {}) } : null; }
  if (L === "bars") { const k = barBoxes(W, H).findIndex(([a, b, w, h]) => x >= a && x <= a + w && y >= b && y <= b + h); if (k < 0) return r(0, W, H); const b = barBoxes(W, H)[k]; return r(k + 1, b[2], b[3]); }
  if (L === "full") return r(0, W, H);
  if (L === "strip3") return r(Math.min(2, Math.floor((y / H) * 3)), W, H / 3);
  if (L === "tiles") return r(y >= H / 2 ? 1 : 0, W, H / 2);
  if (L === "stack2") return r(y >= H / 2 ? 1 : 0, W * 0.78, H * 0.395);
  if (L === "stack3") return r(Math.min(2, Math.floor((y / H) * 3)), W * 0.76, H * 0.3);
  if (L === "polaroid") { const w = Math.min(W * 0.54, (H * 0.34) / 1.18); return r(Math.min(2, Math.floor((y / H) * 3)), w * 0.9, w * 0.89); }
  if (L === "circle") return r(0, W * 0.8, W * 0.8);
  return null;
}

// o: { size, layout, bg, ac, imgs:[Image], focus:[{x,y}], grain, bright, items:[{id,type:'st'|'tx',kind,text,x,y,s,rot,color,font}] }
export function drawCollage(canvas, o) {
  const [W, H] = SIZES[o.size] || SIZES.story;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  const im = (i) => (o.imgs.length ? o.imgs[i % o.imgs.length] : null);
  const fo = (i) => (o.focus && o.focus[i % Math.max(1, o.imgs.length)]) || { x: 50, y: 50 };
  // พื้นหลัง
  if (o.layout === "clear") { /* โปร่งใส: ไม่ลงสีพื้น */ } else if (o.layout === "polaroid" && o.bg === "#8fd4d8") { const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, "#bfe8ea"); s.addColorStop(1, "#5fb8c4"); g.fillStyle = s; } else g.fillStyle = o.bg;
  if (o.layout !== "clear") g.fillRect(0, 0, W, H);
  const s = H / 1920, u = W / 1080;
  const L = o.layout;
  if (L === "full") {
    if (im(0)) cover(g, im(0), 0, 0, W, H, fo(0).x, fo(0).y, fo(0).z);
  } else if (L === "stack2") {
    const m = H * 0.07, h = (H - m * 3) / 2, w = W * 0.78;
    frame(g, im(0), W * 0.46, m + h / 2, w, h, -2, { fx: fo(0).x, fy: fo(0).y, fz: fo(0).z, back: { c: o.ac, dx: 34 * u, dy: 34 * s, rot: 0 } });
    frame(g, im(1), W * 0.54, m * 2 + h * 1.5, w, h, 2, { fx: fo(1).x, fy: fo(1).y, fz: fo(1).z, back: { c: o.ac, dx: -34 * u, dy: 34 * s, rot: 0 } });
  } else if (L === "stack3") {
    const h = H * 0.3, w = W * 0.76;
    [[0.4, -2, 0.17], [0.6, 2, 0.5], [0.42, -1.5, 0.83]].forEach(([x, r, y], i) => frame(g, im(i), W * x, H * y, w, h, r, { fx: fo(i).x, fy: fo(i).y, fz: fo(i).z, border: 10, back: i === 1 ? { c: o.ac, dx: 28 * u, dy: 28 * s, rot: 0 } : null }));
  } else if (L === "polaroid") {
    const w = Math.min(W * 0.54, (H * 0.34) / 1.18), h = w * 1.18;
    [[0.37, 0.21, -6], [0.63, 0.5, 5], [0.39, 0.79, -3]].forEach(([x, y, r], i) => frame(g, im(i), W * x, H * y, w, h, r, { polaroid: true, fx: fo(i).x, fy: fo(i).y, fz: fo(i).z }));
  } else if (L === "circle") {
    const r = W * 0.4, cx = W / 2, cy = H * 0.4;
    g.strokeStyle = o.ac; g.lineWidth = 6 * u; g.beginPath(); g.arc(cx, cy, r + 40 * u, 0, 7); g.stroke();
    g.fillStyle = o.ac; g.beginPath(); g.arc(cx + 26 * u, cy + 26 * u, r + 8 * u, 0, 7); g.fill();
    g.save(); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 36; g.shadowOffsetY = 12; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = "#fff"; g.fill(); g.restore();
    g.save(); g.beginPath(); g.arc(cx, cy, r - 12 * u, 0, 7); g.clip(); if (im(0)) cover(g, im(0), cx - r, cy - r, r * 2, r * 2, fo(0).x, fo(0).y, fo(0).z); g.restore();
    if (o.imgs.length > 1) { const r2 = W * 0.17, x2 = cx + W * 0.27, y2 = cy + r * 0.92; g.save(); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 24; g.beginPath(); g.arc(x2, y2, r2 + 9 * u, 0, 7); g.fillStyle = "#fff"; g.fill(); g.restore(); g.save(); g.beginPath(); g.arc(x2, y2, r2, 0, 7); g.clip(); cover(g, im(1), x2 - r2, y2 - r2, r2 * 2, r2 * 2, fo(1).x, fo(1).y, fo(1).z); g.restore(); }
  } else if (L === "strip3") {
    const ph = H / 3;
    for (let i = 0; i < 3; i++) { const fy = o.imgs.length < 3 ? [15, 50, 85][i] : fo(i).y; if (im(i)) cover(g, im(i), 0, i * ph, W, ph + 1, fo(i).x, fy, fo(i).z); else { g.fillStyle = i % 2 ? o.ac : "rgba(0,0,0,.1)"; g.fillRect(0, i * ph, W, ph + 1); } }
  } else if (L === "swap") {
    // บน = รูป 1 · ล่าง = รูป 2 · ช่องกลางสลับกันตรงตำแหน่งเดิม เส้นในภาพจึงต่อกันได้
    const { hh, q, qx, qy } = swapBox(o, W, H), one = o.imgs.length < 2;
    const put = (i, y, n) => {
      const p = im(i); if (!p) { g.fillStyle = i ? "rgba(0,0,0,.24)" : "rgba(0,0,0,.1)"; g.fillRect(0, y, W, hh + 1); return; }
      const f = one ? { ...fo(i), y: [15, 85][i] } : fo(i); if (n === undefined) { cover(g, p, 0, y, W, hh + 1, f.x, f.y, f.z); return; }
      const r = insetRect(o, p, f, n, W, H); g.drawImage(p, r.x + r.dx, y + r.y + r.dy, r.w, r.h);
    };
    put(0, 0); put(1, hh);
    [[1, 0], [0, hh]].forEach(([i, y], n) => { g.save(); g.beginPath(); g.rect(qx, y + qy[n], q, q); g.clip(); if (!im(i)) { g.fillStyle = o.bg; g.fillRect(qx, y + qy[n], q, q); } put(i, y, n); g.restore(); });
  } else if (L === "bars") {
    if (im(0)) cover(g, im(0), 0, 0, W, H, fo(0).x, fo(0).y, fo(0).z);
    barBoxes(W, H).forEach(([x, y, w, h], n) => { const i = n + 1, few = o.imgs.length < 4; if (im(i)) cover(g, im(i), x, y, w, h, fo(i).x, few ? [20, 50, 80][n] : fo(i).y, fo(i).z); else { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x, y, w, h); } });
  } else if (L === "tiles") {
    const hh = H / 2, sd = W * 0.62, t = sd / 2, x0 = (W - sd) / 2, y0 = (H - sd) / 2, two = o.imgs.length < 2;
    const A = (x, y, w2, h2) => { if (im(0)) cover(g, im(0), x, y, w2, h2, fo(0).x, two ? 20 : fo(0).y, fo(0).z); else { g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, y, w2, h2); } };
    const B = (x, y, w2, h2) => { const k = two ? 0 : 1; if (im(k)) cover(g, im(k), x, y, w2, h2, fo(k).x, two ? 80 : fo(k).y, fo(k).z); else { g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, y, w2, h2); } };
    A(0, 0, W, hh); B(0, hh, W, hh + 1);
    for (let r2 = 0; r2 < 2; r2++) for (let c2 = 0; c2 < 2; c2++) {
      if ((r2 + c2) % 2) continue;
      const x = x0 + c2 * t, y = y0 + r2 * t, top = y + t / 2 < hh;
      (top ? B : A)(x, y, t, t);
    }
  }
  // เกรน + ความสว่าง
  if (o.layout !== "clear" && o.bright) { g.fillStyle = o.bright > 0 ? `rgba(255,255,255,${o.bright / 250})` : `rgba(0,0,0,${-o.bright / 250})`; g.fillRect(0, 0, W, H); }
  if (o.layout !== "clear" && o.grain > 0) { g.save(); g.globalAlpha = o.grain / 100 * 0.35; g.globalCompositeOperation = "overlay"; g.fillStyle = g.createPattern(noise(), "repeat"); g.fillRect(0, 0, W, H); g.restore(); }
  // สติกเกอร์ + ข้อความ
  (o.items || []).forEach((it) => {
    g.save(); g.translate(it.x * W, it.y * H); g.rotate((it.rot * Math.PI) / 180);
    if (it.type === "st") { if (it.kind === "img") { const im2 = it.img || (o.stk && o.stk[it.sid]); if (im2) { const k = (it.s * u * 2) / Math.max(im2.naturalWidth, im2.naturalHeight); const w = im2.naturalWidth * k, h = im2.naturalHeight * k; g.drawImage(im2, -w / 2, -h / 2, w, h); it.r = Math.max(w, h) / 2; } else it.r = 40; } else { drawSticker(g, it.kind, it.s * u, it.color); it.r = it.s * u * 0.9; } }
    else if (it.type === "sb") {
      const w = it.s * u * 4.2, h = w * 0.15; it.r = w / 2; it.rh = h / 2;
      g.save(); g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = h * 0.3; g.shadowOffsetY = h * 0.08; g.fillStyle = "#fff"; rr(g, -w / 2, -h / 2, w, h, h / 2); g.fill(); g.restore();
      g.strokeStyle = "#444"; g.lineWidth = h * 0.07; g.lineCap = "round"; g.beginPath(); g.arc(-w / 2 + h * 0.6, -h * 0.04, h * 0.17, 0, 7); g.moveTo(-w / 2 + h * 0.72, h * 0.08); g.lineTo(-w / 2 + h * 0.86, h * 0.22); g.stroke();
      g.fillStyle = "#222"; g.font = `500 ${h * 0.36}px ${fontOf(it.font)}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(it.text || "", -w / 2 + h * 1.15, 0);
      g.beginPath(); g.moveTo(w / 2 - h * 0.85, -h * 0.15); g.lineTo(w / 2 - h * 0.55, h * 0.15); g.moveTo(w / 2 - h * 0.55, -h * 0.15); g.lineTo(w / 2 - h * 0.85, h * 0.15); g.stroke();
    } else if (it.type === "grid") {
      const cols = it.cols || 3, rows = it.rows || 3, asp = it.asp || 1, w = it.s * u * 4.1, gap = (w * (it.gap ?? 2)) / 100, pad = it.frame ? w * 0.025 : 0;
      const tw = (w - pad * 2 - gap * (cols - 1)) / cols, th = tw / asp, tot = rows * th + gap * (rows - 1) + pad * 2;
      it.r = w / 2; it.rh = tot / 2;
      const n = o.imgs.length, rad = Math.min(tw, th) / 2 * ((it.rad || 0) / 100), z = it.zoom || (n >= cols * rows ? 1 : n >= 3 ? 1.4 : 2.2);
      g.save();
      if (it.frame) { g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = tw * 0.2; g.fillStyle = "#fff"; rr(g, -w / 2, -tot / 2, w, tot, Math.min(rad + pad, 60)); g.fill(); g.shadowColor = "transparent"; }
      else { g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = tw * 0.15; }
      for (let r2 = 0; r2 < rows; r2++) for (let c2 = 0; c2 < cols; c2++) {
        const x = -w / 2 + pad + c2 * (tw + gap), y = -tot / 2 + pad + r2 * (th + gap), k = r2 * cols + c2, ph = n ? o.imgs[(k + (it.seed || 0)) % n] : null;
        g.save(); rr(g, x, y, tw, th, rad); g.fillStyle = "#ccd5cc"; g.fill(); g.clip(); g.shadowColor = "transparent";
        if (ph) { const iw = ph.naturalWidth || ph.width, ih = ph.naturalHeight || ph.height, sw = Math.min(iw, ih * asp) / z, sh = sw / asp, many = n >= cols * rows || n >= 3, fx = many ? 0.5 : (((k + (it.seed || 0)) * 37) % 100) / 100, fy = many ? 0.5 : (((k + (it.seed || 0)) * 53 + 20) % 100) / 100; g.drawImage(ph, (iw - sw) * fx, (ih - sh) * fy, sw, sh, x, y, tw, th); }
        g.restore();
      }
      g.restore();
    } else if (it.type === "card") {
      const w = it.s * u * 4.1, h = w * 0.5; it.r = w / 2; it.rh = h / 2;
      g.save(); g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = h * 0.1; g.fillStyle = "#fff"; rr(g, -w / 2, -h / 2, w, h, h * 0.12); g.fill(); g.restore();
      g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = "#1c1c1c"; g.font = `700 ${h * 0.13}px ${fontOf(it.font)}`; g.fillText(it.title || "", -w / 2 + w * 0.05, -h / 2 + h * 0.2);
      g.fillStyle = "#555"; g.font = `400 ${h * 0.085}px ${fontOf(it.font)}`; g.fillText(it.sub || "", -w / 2 + w * 0.05, -h / 2 + h * 0.4);
      const chips = (it.chips || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4); let fz = h * 0.085; const wOf = (z) => { g.font = `500 ${z}px ${fontOf(it.font)}`; return chips.reduce((a, t) => a + g.measureText(t).width + z * 2.8 + z * 0.7, 0); }; while (fz > h * 0.04 && wOf(fz) > w * 0.9) fz -= 1; g.font = `500 ${fz}px ${fontOf(it.font)}`;
      let cx = -w / 2 + w * 0.05; const cy = h / 2 - h * 0.25, ch = h * 0.2;
      chips.forEach((t, i) => { const cw = g.measureText(t).width + fz * 2.8; g.fillStyle = i === 0 ? "#dbe8fb" : "#fff"; rr(g, cx, cy - ch / 2, cw, ch, ch / 2); g.fill(); g.strokeStyle = "#8fa6c8"; g.lineWidth = 2; g.stroke(); g.fillStyle = "#1c1c1c"; g.fillText(t, cx + fz * 1.4, cy); cx += cw + fz * 0.7; });
    }
    else {
      const fs = it.s * u * 0.5; g.font = `700 ${fs}px ${fontOf(it.font)}`; g.textAlign = "center"; g.textBaseline = "middle";
      const lines = (it.text || "").split("\n"); const lh = fs * 1.15; let mw = 0;
      if (it.pill) { let pw = 0; lines.forEach((t) => { pw = Math.max(pw, g.measureText(t).width); }); const ph = lines.length * lh + fs * 0.5, w2 = pw + fs * 1.1; g.save(); g.shadowColor = "rgba(0,0,0,.18)"; g.shadowBlur = fs * 0.3; g.fillStyle = "#fff"; g.beginPath(); if (g.roundRect) g.roundRect(-w2 / 2, -ph / 2, w2, ph, ph / 2 > fs ? fs : ph / 2); else g.rect(-w2 / 2, -ph / 2, w2, ph); g.fill(); g.restore(); }
      lines.forEach((t, i) => { const y = (i - (lines.length - 1) / 2) * lh; mw = Math.max(mw, g.measureText(t).width);
        if (it.stroke && !it.pill) { g.lineWidth = fs * 0.14; g.strokeStyle = it.stroke; g.lineJoin = "round"; g.strokeText(t, 0, y); }
        g.fillStyle = it.color; g.fillText(t, 0, y); });
      it.r = Math.max(mw / 2, fs * 0.6); it.rh = (lines.length * lh) / 2;
    }
    if (o.sel === it.id && !o.export) { g.strokeStyle = "#1f8a6a"; g.setLineDash([12, 10]); g.lineWidth = 4; const rw = (it.type === "st" ? it.r : it.r), rh = it.type === "st" ? it.r : it.rh + 8; g.strokeRect(-rw, -rh, rw * 2, rh * 2); g.setLineDash([]); g.fillStyle = "#d63b3b"; g.beginPath(); g.arc(rw, -rh, 30 * u, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 6 * u; g.beginPath(); g.moveTo(rw - 12 * u, -rh - 12 * u); g.lineTo(rw + 12 * u, -rh + 12 * u); g.moveTo(rw + 12 * u, -rh - 12 * u); g.lineTo(rw - 12 * u, -rh + 12 * u); g.stroke(); g.fillStyle = "#1f8a6a"; g.beginPath(); g.arc(rw, rh, 30 * u, 0, 7); g.fill(); g.beginPath(); g.moveTo(rw - 12 * u, rh + 12 * u); g.lineTo(rw + 12 * u, rh - 12 * u); g.moveTo(rw + 12 * u, rh - 12 * u); g.lineTo(rw + 12 * u, rh - 2 * u); g.moveTo(rw + 12 * u, rh - 12 * u); g.lineTo(rw + 2 * u, rh - 12 * u); g.moveTo(rw - 12 * u, rh + 12 * u); g.lineTo(rw - 12 * u, rh + 2 * u); g.moveTo(rw - 12 * u, rh + 12 * u); g.lineTo(rw - 2 * u, rh + 12 * u); g.stroke(); }
    g.restore();
  });
  return [W, H];
}
