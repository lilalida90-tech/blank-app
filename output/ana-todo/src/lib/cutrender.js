// วาดเฟรมและส่งออกคลิป (ใช้ตัววาดเดียวกันทั้งตัวอย่างและไฟล์จริง)
import { drawSticker } from "./collage.js";
export const RATIOS = { "9:16": [1080, 1920], "3:4": [1080, 1440], "4:5": [1080, 1350], "1:1": [1080, 1080], "4:3": [1440, 1080], "16:9": [1920, 1080] };
// ปรับเอง: "x0.80" = กว้าง/สูง
export const sizeOf = (r) => { if (RATIOS[r]) return RATIOS[r]; const v = Math.min(1.78, Math.max(0.56, +String(r).slice(1))) || 0.5625, e = (n) => Math.round(n / 2) * 2; return v <= 1 ? [1080, e(1080 / v)] : [e(1080 * v), 1080]; };
export const FPS = 30, FADE = 0.35;
export const total = (cs) => cs.reduce((s, c) => s + c.dur, 0);
export function at(cs, t) { let a = 0; for (let i = 0; i < cs.length; i++) { if (t < a + cs[i].dur || i === cs.length - 1) return { i, a, l: Math.min(cs[i].dur, t - a) }; a += cs[i].dur; } return null; }

// แบ่งบรรทัดให้ยาวใกล้กัน ไม่ทิ้งคำเดียวไว้บรรทัดสุดท้าย
function lines(g, text, max) {
  let out = wrap(g, text, max);
  if (out.length > text.split("\n").length) for (let m = max * 0.95; m > max * 0.4; m -= max * 0.05) { const t = wrap(g, text, m); if (t.length !== out.length || t.some((l) => g.measureText(l).width > max)) break; out = t; }
  return out;
}
function wrap(g, text, max) {
  const seg = typeof Intl !== "undefined" && Intl.Segmenter ? (s) => [...new Intl.Segmenter("th", { granularity: "word" }).segment(s)].map((x) => x.segment) : (s) => s.split(/(\s+)/);
  const out = [];
  for (const para of text.split("\n")) {
    let cur = "";
    for (const w of seg(para)) { if (cur && g.measureText(cur + w).width > max) { out.push(cur.trim()); cur = w.trimStart(); } else cur += w; }
    out.push(cur.trim());
  }
  return out;
}
// tp = ตำแหน่งที่ลากเอง { x, y: 0..1, k } · คืนกรอบข้อความไว้จับลาก
function caption(g, W, H, text, pos, tp) {
  const u = Math.min(W, H), fs = Math.round(u * 0.066 * ((tp && tp.k) || 1)), lh = fs * 1.45;
  g.save();
  g.font = `700 ${fs}px Prompt, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  const ls = lines(g, text, W * 0.84), h = ls.length * lh, x = tp ? tp.x * W : W / 2, y = tp ? tp.y * H - h / 2 : pos === "top" ? H * 0.14 : pos === "mid" ? (H - h) / 2 : H * 0.8 - h, y0 = y + lh / 2;
  g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = fs * 0.2; g.fillStyle = "#fff";
  ls.forEach((l, i) => { g.strokeText(l, x, y0 + i * lh); g.fillText(l, x, y0 + i * lh); });
  const w = Math.max(...ls.map((l) => g.measureText(l).width)) + fs * 0.5; g.restore(); return { x, y: y + h / 2, w, h };
}
// แบบ "ข้อคิด": ไทยตัวบางมีหัวสีขาว + อังกฤษสีครีมทองตัวเล็กใต้กัน บนเงาไล่สี
const QTH = '"Noto Serif Thai", "Cormorant Garamond", serif', QEN = '"Cormorant Garamond", "Noto Serif Thai", serif';
function quote(g, W, H, text, sub, pos, tp) {
  const u = Math.min(W, H) * ((tp && tp.k) || 1), a = Math.round(u * 0.05), b = Math.round(u * 0.042), la = a * 1.6, lb = b * 1.3, al = g.globalAlpha, x = tp ? tp.x * W : W / 2;
  g.save(); g.textAlign = "center"; g.textBaseline = "middle"; let w = 0;
  g.font = `400 ${a}px ${QTH}`; const th = text ? lines(g, text, W * 0.84) : []; th.forEach((l) => { w = Math.max(w, g.measureText(l).width); });
  g.font = `600 ${b}px ${QEN}`; const en = sub ? lines(g, sub, W * 0.8) : []; en.forEach((l) => { w = Math.max(w, g.measureText(l).width); });
  const h = th.length * la + en.length * lb, y = tp ? tp.y * H - h / 2 : pos === "top" ? H * 0.14 : pos === "mid" ? (H - h) / 2 : H * 0.82 - h, low = pos === "low" && !tp;
  const top = Math.max(0, y - u * 0.25), bot = low ? H : Math.min(H, y + h + u * 0.25), gr = g.createLinearGradient(0, top, 0, bot);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.45, "rgba(0,0,0,.42)"); gr.addColorStop(1, low ? "rgba(0,0,0,.6)" : "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, top, W, bot - top);
  g.shadowColor = "rgba(0,0,0,.75)"; g.shadowBlur = a * 0.3; g.shadowOffsetY = a * 0.04; g.globalAlpha = al;
  g.font = `400 ${a}px ${QTH}`; g.fillStyle = "#fff"; th.forEach((l, i) => g.fillText(l, x, y + la * (i + 0.5)));
  g.font = `600 ${b}px ${QEN}`; g.fillStyle = "#ecdcae"; en.forEach((l, i) => g.fillText(l, x, y + th.length * la + lb * (i + 0.5)));
  g.restore(); return { x, y: y + h / 2, w: w + a, h };
}
// คำบรรยายตามเสียงพูด
function subtitle(g, W, H, text) {
  const u = Math.min(W, H), fs = Math.round(u * 0.046), lh = fs * 1.45; g.save(); g.font = `600 ${fs}px Prompt, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  const ls = lines(g, text, W * 0.8), w = Math.max(...ls.map((l) => g.measureText(l).width)) + fs * 1.1, h = ls.length * lh + fs * 0.4, y = H * 0.93 - h;
  g.fillStyle = "rgba(0,0,0,.6)"; g.beginPath(); if (g.roundRect) g.roundRect((W - w) / 2, y, w, h, fs * 0.4); else g.rect((W - w) / 2, y, w, h); g.fill();
  g.fillStyle = "#fff"; ls.forEach((l, i) => g.fillText(l, W / 2, y + fs * 0.2 + lh * (i + 0.5))); g.restore();
}
// ฟิลเตอร์: [คีย์, ชื่อ, css filter, ความอุ่น -1..1]
export const FILTERS = [["", "ไม่ใส่", "", 0], ["nature", "ธรรมชาติ", "saturate(1.2) contrast(1.06)", 0], ["sun", "แดดอุ่น", "saturate(1.12) brightness(1.04)", 0.5], ["forest", "ป่าลึก", "saturate(.92) contrast(1.14) brightness(.94)", -0.2], ["mist", "เช้าหมอก", "contrast(.86) brightness(1.1) saturate(.82)", -0.15], ["sea", "ทะเลเย็น", "saturate(1.1) contrast(1.03)", -0.5], ["soft", "ละมุน", "brightness(1.07) saturate(.9) contrast(.93)", 0.2], ["film", "ฟิล์มเก่า", "sepia(.3) contrast(.94) saturate(.9)", 0.25], ["mono", "ขาวดำ", "grayscale(1) contrast(1.12)", 0]];
export const EFFECTS = [["", "ไม่ใส่"], ["grain", "เกรนฟิล์ม"], ["leak", "แสงรั่ว"], ["firefly", "หิ่งห้อย"], ["snow", "หิมะ"], ["rain", "ฝน"], ["bokeh", "แสงโบเก้"], ["dark", "ขอบมืด"], ["shake", "กล้องสั่น"], ["pulse", "ซูมเต้น"], ["punch", "ซูมกระแทก"]];
export const TRANS = [["", "ตัดเลย"], ["fade", "ค่อย ๆ จาง"], ["slide", "เลื่อน"], ["flash", "แฟลชขาว"], ["zoom", "ซูมเข้า"]];
export const trOf = (c, o) => (c.cut ? "" : c.tr ?? o.tr ?? (o.fade ? "fade" : ""));
const ADJ0 = { b: 0, c: 0, s: 0, w: 0 };
const cssOf = (c) => { const f = FILTERS.find((x) => x[0] === (c.fl || "")) || FILTERS[0], a = { ...ADJ0, ...c.adj }; return [f[2], a.b ? `brightness(${1 + a.b / 100})` : "", a.c ? `contrast(${1 + a.c / 100})` : "", a.s ? `saturate(${1 + a.s / 100})` : ""].filter(Boolean).join(" "); };
const warmOf = (c) => ((FILTERS.find((x) => x[0] === (c.fl || "")) || FILTERS[0])[3] || 0) + ((c.adj && c.adj.w) || 0) / 60;
const rnd = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
let tile = null;
function effect(g, W, H, k, t) {
  const u = Math.min(W, H), A = g.globalAlpha; g.save();
  if (k === "grain") {
    if (!tile) { tile = document.createElement("canvas"); tile.width = tile.height = 256; const q = tile.getContext("2d"), d = q.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; } q.putImageData(d, 0, 0); }
    const f = Math.floor(t * 14); g.globalAlpha = A * 0.2; g.globalCompositeOperation = "overlay"; const ox = rnd(f) * 256, oy = rnd(f + 9) * 256; for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) g.drawImage(tile, x, y);
  } else if (k === "leak") {
    g.globalCompositeOperation = "screen"; for (const [n, col] of [[0, "255,140,60"], [1, "255,70,110"]]) { const x = W * (n ? 0.95 + 0.12 * Math.sin(t * 0.9) : 0.05 + 0.15 * Math.sin(t * 0.7 + 1)), y = H * (0.25 + 0.45 * n + 0.1 * Math.cos(t * 0.5)), r = u * 0.95, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${0.5 + 0.14 * Math.sin(t * 2.1 + n)})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  } else if (k === "firefly" || k === "bokeh") {
    g.globalCompositeOperation = "screen"; const b = k === "bokeh"; for (let i = 0; i < (b ? 16 : 26); i++) { const x = W * (rnd(i) + 0.05 * Math.sin(t * 0.6 + i)), y = H * (((rnd(i + 50) - t * (b ? 0.012 : 0.02) * (0.5 + rnd(i + 7)) + 0.03 * Math.sin(t + i * 2)) % 1 + 1) % 1), r = u * (b ? 0.05 + 0.07 * rnd(i + 3) : 0.018), a = b ? 0.16 + 0.12 * Math.sin(t * 0.8 + i) : 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7); if (a <= 0) continue; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,${b ? 225 : 240},${b ? 170 : 130},${a})`); q.addColorStop(b ? 0.8 : 0.25, `rgba(255,220,120,${a * (b ? 0.8 : 0.4)})`); q.addColorStop(1, "rgba(255,210,100,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  } else if (k === "snow") {
    g.fillStyle = "#fff"; for (let i = 0; i < 90; i++) { const z = 0.4 + rnd(i + 5), y = ((rnd(i) + t * 0.09 * z) % 1) * H, x = (((rnd(i + 30) + 0.03 * Math.sin(t + i)) % 1) + 1) % 1 * W; g.globalAlpha = A * (0.35 + 0.4 * z / 1.4); g.beginPath(); g.arc(x, y, u * 0.0042 * z * 1.6, 0, 7); g.fill(); }
  } else if (k === "rain") {
    g.strokeStyle = "rgba(220,235,255,.42)"; g.lineWidth = Math.max(1, u * 0.0022); g.beginPath(); for (let i = 0; i < 110; i++) { const z = 0.6 + rnd(i + 5) * 0.7, y = ((rnd(i) + t * 1.5 * z) % 1.1) * H, x = rnd(i + 30) * W * 1.1, l = u * 0.06 * z; g.moveTo(x, y); g.lineTo(x - l * 0.16, y + l); } g.stroke();
  } else if (k === "dark") { const q = g.createRadialGradient(W / 2, H / 2, u * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.56); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(1, "rgba(0,0,0,.72)"); g.fillStyle = q; g.fillRect(0, 0, W, H); }
  g.restore();
}
const size = (s) => [s.naturalWidth || s.videoWidth || s.width, s.naturalHeight || s.videoHeight || s.height];
// จัดวางรูป: จำนวนรูปต่อช่วง (รวมรูปหลัก)
export const LAYS = { "": 1, swap: 2, strips: 4, wall: 41 };
export const cells = (c) => [c.m, ...(c.ex || []).slice(0, LAYS[c.lay || ""] - 1)];
// แบบรูปลอย: ฉากหลัง = รูปแรก · รูปที่พุ่งเต็มจอ = รูปสุดท้าย · ที่เหลือใช้รูปย่อ ("รหัส~") จะได้ไม่หนักเครื่อง
export const wallIds = (c) => { const a = cells(c); return a.map((id, i) => (i && i < a.length - 1 ? id + "~" : id)); };
export const playCells = (c) => (c.lay === "wall" ? [] : cells(c));
const cardRect = (cx, cy, w, h) => [cx - w / 2, cy - h / 2, w, h];
function wallLay(g, W, H, srcs, c, l, still) {
  const D = c.dur, S = Math.sqrt(W * H) * 0.27, base = srcs[0], hero = srcs.length > 1 ? srcs[srcs.length - 1] : null, ph = srcs.slice(1, -1).filter(Boolean), pool = ph.length ? ph : srcs.filter(Boolean), A = g.globalAlpha;
  if (still) l = Math.max(l, D * 0.45); // หยุดดู: ให้เห็นตอนรูปลอยเต็มแล้ว
  const go = Math.max(0, (l - (D - 1.15)) / 1.15), rush = go * go * go, cam = (l * 1.5) / 6.5 + rush * 1.3;
  if (base) cover(g, base, 0, 0, W, H, (c.pos || {})[0], 1 + 0.1 * (l / D) + rush * 0.35);
  g.fillStyle = "rgba(3,6,5,.7)"; g.fillRect(0, 0, W, H);
  const land = W > H, C = land ? 7 : 4, R = land ? 4 : 7, N = Math.max(26, Math.min(44, pool.length)), cards = [];
  for (let i = 0; i < N && pool.length; i++) {
    const born = 0.2 + (D * 0.62 * i) / N, age = l - born; if (age < 0) continue;
    const cell = (i * 11 + 5) % (C * R), sx = ((cell % C) + 0.5 + (rnd(i) - 0.5) * 0.85) / C - 0.5, sy = (Math.floor(cell / C) + 0.5 + (rnd(i + 40) - 0.5) * 0.85) / R - 0.5, z0 = 0.95 + 1.9 * rnd(i + 80), z = z0 - (cam - (born * 1.5) / 6.5);
    if (z < 0.3) continue; cards.push([z, sx * z0, sy * z0, age, pool[i % pool.length], i]);
  }
  cards.sort((a, b) => b[0] - a[0]);
  for (const [z, x, y, age, im, i] of cards) {
    const [iw, ih] = size(im), ar = Math.sqrt(Math.min(2, Math.max(0.5, iw / ih || 1))), pop = 0.85 + 0.15 * ease(age / 0.18), w = (S * ar * pop) / z, h = (S * pop) / ar / z, cx = W / 2 + (x / z) * W * 1.04, cy = H / 2 + (y / z) * H * 1.04 + Math.sin(l * 0.9 + i) * H * 0.003;
    if (cx + w < 0 || cx - w > W || cy + h < 0 || cy - h > H) continue;
    const fade = Math.min(1, (z - 0.3) / 0.22), tilt = Math.max(-0.12, Math.min(0.12, -(cx - W / 2) / W * 0.16));
    g.save(); g.translate(cx, cy); g.transform(1, tilt, 0, 1, 0, 0); g.globalAlpha = A * fade; const q = cardRect(0, 0, w, h);
    cover(g, im, ...q, null, 1); g.globalAlpha = A * fade * Math.min(0.42, Math.max(0, (z - 1) * 0.3)); g.fillStyle = "#05080a"; g.fillRect(...q); // ยิ่งไกลยิ่งมืด
    const fl = age < 0.1 ? 1 : Math.max(0, 1 - (age - 0.1) / 0.28); if (fl > 0) { g.globalAlpha = A * fade * fl; g.fillStyle = "#fff"; g.fillRect(...q); }
    g.restore();
  }
  if (hero && l > D * 0.3) {
    // รูปเอก: ลอยอยู่กลางจอ แล้วพุ่งเข้ามาจนเต็ม
    const [iw, ih] = size(hero), ar = Math.sqrt(Math.min(2, Math.max(0.5, iw / ih || 1))), age = l - D * 0.3, k0 = 0.5 + 0.35 * (age / (D * 0.7)), e = rush, w0 = S * ar * k0, h0 = (S / ar) * k0, w = w0 + (W - w0) * e, h = h0 + (H - h0) * e, cx = W / 2 + W * 0.04 * (1 - e), cy = H / 2 - H * 0.03 * (1 - e);
    cover(g, hero, ...cardRect(cx, cy, w, h), null, 1); const fl = age < 0.1 ? 1 : Math.max(0, 1 - (age - 0.1) / 0.28); if (fl > 0) { g.globalAlpha = A * fl; g.fillStyle = "#fff"; g.fillRect(...cardRect(cx, cy, w, h)); }
  }
  g.globalAlpha = A;
}
// วางรูปเต็มกรอบ x,y,w,h โดยเลื่อน/ซูมตาม p = { x, y: 0..1, z: 1..3 }
function cover(g, src, x, y, w, h, p, zoom = 1) {
  if (!src) return; const [sw, sh] = size(src); if (!sw || !sh) return;
  const { x: px = 0.5, y: py = 0.5, z = 1 } = p || {}, k = Math.max(w / sw, h / sh) * z * zoom, dw = sw * k, dh = sh * k;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(src, x + (w - dw) * px, y + (h - dh) * py, dw, dh); g.restore();
}
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return 1 - (1 - t) ** 3; };
function swapLay(g, W, H, s, c, l, zoom, still) {
  // บน = รูป 1 ล่าง = รูป 2 แล้วสลับช่องกลางที่ตำแหน่งเดียวกัน ให้เส้นในภาพต่อกันได้
  const P = c.pos || {}, h = H / 2, one = (n, y) => cover(g, s[n], 0, y, W, h, P[n], zoom);
  one(0, 0); one(1, h);
  const q = Math.min(W, h) * 0.42 * (still ? 1 : ease((l - 0.25) / 0.45)), x = (W - q) / 2, y = h * 0.48 - q / 2;
  if (q < 1) return;
  for (const [n, top] of [[1, 0], [0, h]]) { g.save(); g.beginPath(); g.rect(x, top + y, q, q); g.clip(); one(n, top); g.restore(); }
}
function stripLay(g, W, H, s, c, l, zoom, still) {
  const P = c.pos || {}, al = g.globalAlpha; cover(g, s[0], 0, 0, W, H, P[0], zoom);
  const w = W * (H / W > 1.5 ? 0.76 : H > W ? 0.64 : 0.5), h = Math.min(w / 2.7, H * 0.2), gap = h * 0.17, y0 = H * 0.45 - (h * 3 + gap * 2) / 2;
  for (let i = 0; i < 3; i++) { const e = still ? 1 : ease((l - 0.2 - i * 0.28) / 0.5); g.globalAlpha = al * e; cover(g, s[i + 1], (W - w) / 2, y0 + i * (h + gap) + (1 - e) * h * 0.25, w, h, P[i + 1]); }
  g.globalAlpha = al;
}
// srcs = รูป/วิดีโอของแต่ละช่อง · over = มีมที่แปะทับ (แบบเดิม) · pic(it) = รูปของภาพซ้อน/สติกเกอร์ · gt = เวลาของทั้งคลิป
// prev = ภาพสุดท้ายของช่วงก่อน · still = ตอนหยุดดู ไม่ต้องรอเอฟเฟกต์เข้า · sel = ชิ้นที่จับอยู่ · คืนกรอบของแต่ละชิ้น
export function drawFrame(g, W, H, { srcs, over, c, l, o, prev, still, pic, gt = 0, sel }) {
  g.globalAlpha = 1; g.filter = "none"; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const tr = trOf(c, o), FD = Math.min(FADE, c.dur * 0.6), f = tr && prev && l < FD ? l / FD : 1, src = srcs[0], box = {};
  if (f < 1 && tr !== "flash") { if (tr === "slide") g.drawImage(prev, -W * ease(f), 0, W, H); else g.drawImage(prev, 0, 0, W, H); }
  const zoom = o.move ? 1 + 0.08 * (l / c.dur) : 1;
  g.save();
  if (f < 1) { if (tr === "slide") g.translate(W * (1 - ease(f)), 0); else if (tr !== "flash") g.globalAlpha = f; if (tr === "zoom") { const z = 1.25 - 0.25 * ease(f); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); } }
  if (c.fx === "shake") { const u = Math.min(W, H) * 0.012; g.translate(W / 2 + u * Math.sin(gt * 31), H / 2 + u * Math.cos(gt * 27)); g.scale(1.04, 1.04); g.translate(-W / 2, -H / 2); }
  if (c.fx === "pulse") { const z = 1 + 0.06 * Math.max(0, 1 - ((gt % 0.6) / 0.6) * 2.2); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); }
  const css = cssOf(c), warm = warmOf(c), A = g.globalAlpha; if (css) g.filter = css;
  if (c.fx === "punch") { const z = 1 + 0.14 * (1 - ease(l / 0.16)); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2); }
  if (c.lay === "wall") { g.filter = "none"; wallLay(g, W, H, srcs, c, l, still); }
  else if (c.lay === "swap") swapLay(g, W, H, srcs, c, l, zoom, still);
  else if (c.lay === "strips") stripLay(g, W, H, srcs, c, l, zoom, still);
  else if (src) {
    const [w, h] = size(src);
    if (w && h && o.fit === "all") {
      if (o.bg) { g.filter = "none"; g.fillStyle = o.bg; g.fillRect(0, 0, W, H); if (css) g.filter = css; }
      else {
        // เห็นทั้งรูป: พื้นหลังเป็นรูปเดียวกันย่อแล้วขยาย ให้ดูเบลอ (ใช้ได้ทุกเบราว์เซอร์)
        const b = drawFrame.b || (drawFrame.b = document.createElement("canvas")); b.width = 24; b.height = Math.max(2, Math.round((24 * H) / W));
        const k = Math.max(b.width / w, b.height / h); b.getContext("2d").drawImage(src, (b.width - w * k) / 2, (b.height - h * k) / 2, w * k, h * k);
        g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, W, H); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, W, H);
      }
      const m = Math.min(W / w, H / h); g.drawImage(src, (W - w * m) / 2, (H - h * m) / 2, w * m, h * m);
    } else cover(g, src, 0, 0, W, H, (c.pos || {})[0], c.kind === "image" ? zoom : 1);
  }
  g.filter = "none";
  if (Math.abs(warm) > 0.02) { g.globalCompositeOperation = "soft-light"; g.globalAlpha = A * Math.min(0.85, Math.abs(warm) * 0.7); g.fillStyle = warm > 0 ? "#ff9a3c" : "#3c8cff"; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; g.globalAlpha = A; }
  if (c.fl === "film") effect(g, W, H, "grain", gt);
  if (c.fx && !["shake", "pulse", "punch"].includes(c.fx)) effect(g, W, H, c.fx, gt);
  if (over) {
    const [w, h] = size(over), s = Math.min((W * 0.42) / w, (H * 0.3) / h), ow = w * s, oh = h * s, p = Math.min(W, H) * 0.06, pos = c.opos || "tr";
    g.drawImage(over, pos[1] === "l" ? p : W - ow - p, pos[0] === "t" ? H * 0.12 : H * 0.6 - oh / 2, ow, oh);
  }
  for (const it of c.items || []) {
    const x = it.x * W, y = it.y * H, r = it.s * Math.min(W, H) / 2; let w = r * 2, h = r * 2;
    if (it.t === "st") { g.save(); g.translate(x, y); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = r * 0.12; drawSticker(g, it.k, r, it.c || "#ffffff"); g.restore(); }
    else { const im = pic && pic(it); if (!im) continue; const [iw, ih] = size(im), k = (r * 2) / Math.max(iw, ih); w = iw * k; h = ih * k; g.drawImage(im, x - w / 2, y - h / 2, w, h); }
    box[it.id] = { x, y, w, h };
  }
  const cap = c.lay === "swap" && o.cap === "low" ? "mid" : o.cap; // แบบสลับช่อง: ไว้ตรงรอยต่อ ไม่ทับช่องล่าง
  if (o.look === "quote") { if (c.text || c.sub) box.text = quote(g, W, H, c.text, c.sub, cap, c.tp); }
  else if (c.text) box.text = caption(g, W, H, c.text, cap, c.tp);
  g.restore();
  const sb = (o.subs || []).find((q) => gt >= q.a && gt < q.b); if (sb && sb.t) subtitle(g, W, H, sb.t);
  if (f < 1 && tr === "flash") { g.fillStyle = `rgba(255,255,255,${1 - f})`; g.fillRect(0, 0, W, H); }
  if (sel && still && box[sel]) handles(g, box[sel], W, H);
  g.globalAlpha = 1; return box;
}
// จุดจับ ✕ (ลบ) และย่อ/ขยาย ไม่ให้หลุดขอบ
export function grips(b, W, H) {
  const R = Math.min(W, H) * 0.036, c = (v, m) => Math.min(m - R * 1.2, Math.max(R * 1.2, v)), x = c(b.x + b.w / 2, W), h = Math.max(b.h / 2, R * 1.25); let a = c(b.y - h, H), z = c(b.y + h, H);
  if (z - a < R * 2.4) { if (a <= R * 1.3) z = a + R * 2.4; else a = z - R * 2.4; } return { R, x: [x, a], z: [x, z] };
}
function handles(g, b, W, H) {
  const { R, x, z } = grips(b, W, H); g.save(); g.setLineDash([R * 0.3, R * 0.25]); g.strokeStyle = "#fff"; g.lineWidth = R * 0.1; g.strokeRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h); g.setLineDash([]); g.lineCap = "round"; g.lineWidth = R * 0.18;
  for (const [p, c] of [[x, "#d63b3b"], [z, "#1f8a6a"]]) { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.stroke(); }
  const k = R * 0.36; g.beginPath(); g.moveTo(x[0] - k, x[1] - k); g.lineTo(x[0] + k, x[1] + k); g.moveTo(x[0] + k, x[1] - k); g.lineTo(x[0] - k, x[1] + k); g.moveTo(z[0] - k, z[1] - k); g.lineTo(z[0] + k, z[1] + k); g.moveTo(z[0] - k, z[1]); g.lineTo(z[0] - k, z[1] - k); g.lineTo(z[0], z[1] - k); g.moveTo(z[0] + k, z[1]); g.lineTo(z[0] + k, z[1] + k); g.lineTo(z[0], z[1] + k); g.stroke(); g.restore();
}
export async function capFont(text) { try { const s = (text || "") + "กA"; await Promise.all([document.fonts.load("700 60px Prompt", s), document.fonts.load("600 60px Prompt", s), document.fonts.load('400 60px "Noto Serif Thai"', s), document.fonts.load('600 60px "Cormorant Garamond"', s)]); } catch (e) { /* ใช้ฟอนต์เครื่อง */ } }

// อ่านเสียงเฉพาะช่วงที่ใช้ (ไม่โหลดวิดีโอทั้งไฟล์เข้าเมม) → AudioBuffer | null = ไม่มีเสียง
async function segAudio(blob, from, dur, ctx) {
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(blob), formats: M.ALL_FORMATS });
  try {
    const tr = await input.getPrimaryAudioTrack(); if (!tr) return null; if (!(await tr.canDecode())) throw new Error("noaud");
    const vt = await input.getPrimaryVideoTrack(), st = vt ? await vt.getFirstTimestamp() : await tr.getFirstTimestamp(), sr = tr.sampleRate, ch = Math.min(2, tr.numberOfChannels), n = Math.max(1, Math.ceil(dur * sr)), out = ctx.createBuffer(ch, n, sr); let any = false;
    for await (const { buffer: b, timestamp: ts } of new M.AudioBufferSink(tr).buffers(st + from, st + from + dur)) {
      const at = Math.round((ts - st - from) * sr), s = Math.max(0, -at), d = Math.max(0, at), len = Math.min(b.length - s, n - d); if (len <= 0) continue; any = true;
      for (let k = 0; k < ch; k++) out.getChannelData(k).set(b.getChannelData(Math.min(k, b.numberOfChannels - 1)).subarray(s, s + len), d);
    }
    return any ? out : null;
  } finally { input.dispose(); }
}
async function mixAudio(clips, media, o, music, voices = [], signal) {
  const len = total(clips), sr = 48000, off = new OfflineAudioContext(2, Math.ceil(len * sr), sr);
  let used = false, t = 0, miss = false;
  const vo = []; for (const v of o.voice === 0 ? [] : voices) { try { const b = await off.decodeAudioData(await v.blob.arrayBuffer()); vo.push([v.t, b]); } catch (e) { miss = true; } }
  const play = (buf, when, from, dur, vol, loop) => {
    const s = off.createBufferSource(), g = off.createGain(); s.buffer = buf; s.loop = !!loop; g.gain.value = vol;
    if (loop) {
      // เพลง: เบาลงตอนมีเสียงพูด และค่อย ๆ จบ
      if (o.duck !== false) for (const [a, b] of vo) { const e = Math.min(len, a + b.duration); g.gain.setValueAtTime(vol, Math.max(0, a - 0.25)); g.gain.linearRampToValueAtTime(vol * 0.28, a + 0.01); g.gain.setValueAtTime(vol * 0.28, e); g.gain.linearRampToValueAtTime(vol, Math.min(len, e + 0.4)); }
      const m = s.context.createGain(); m.gain.setValueAtTime(1, Math.max(0, len - 1)); m.gain.linearRampToValueAtTime(0, len); s.connect(g).connect(m).connect(off.destination); s.start(when, (from || 0) % buf.duration); s.stop(when + dur); used = true; return;
    }
    s.connect(g).connect(off.destination); s.start(when, from, dur); used = true;
  };
  for (const c of clips) {
    if (c.kind === "video" && o.sound > 0) {
      const m = media.get(c.m);
      if (signal && signal.aborted) throw new Error("stop");
      try { const b = await segAudio(m.blob, c.from || 0, c.dur, off); if (b) play(b, t, 0, Math.min(c.dur, b.duration), o.sound); }
      catch (e) { if (m.blob.size < 25e6) try { play(await off.decodeAudioData(await m.blob.arrayBuffer()), t, c.from || 0, c.dur, o.sound); } catch (x) { /* วิดีโอไม่มีเสียง */ } else miss = true; }
    }
    t += c.dur;
  }
  if (music && o.music > 0) { try { play(await off.decodeAudioData(await music.arrayBuffer()), 0, o.mst || 0, len, o.music, true); } catch (e) { miss = true; } }
  for (const [a, b] of vo) if (a < len) play(b, a, 0, Math.min(b.duration, len - a), o.voice ?? 1);
  return { buf: used ? await off.startRendering() : null, miss };
}

// สร้างไฟล์ ถ้าเครื่องไม่ไหวจะลองใหม่แบบเบาเครื่องเอง (720p)
export async function exportClip(q) {
  try { return await render(q); }
  catch (e) {
    const m = String((e && e.message) || e); if (m === "stop" || m === "noenc" || q.signal.aborted) throw e;
    if (q.onRetry) q.onRetry(); await new Promise((r) => setTimeout(r, 700)); if (q.signal.aborted) throw new Error("stop");
    try { return { ...(await render({ ...q, o: { ...q.o, small: true }, lite: true })), lite: true }; } catch (x) { if (String((x && x.message) || x) === "stop") throw x; const y = new Error("fail:" + [m, String((x && x.message) || x)].join(" / ").slice(0, 140)); throw y; }
  }
}
async function render({ clips, media, o, music, voices, getImage, getItem, onP, signal, lite }) {
  const M = await import("mediabunny");
  let [W, H] = sizeOf(o.ratio); if (o.small) { W = Math.round((W * 2) / 3 / 2) * 2; H = Math.round((H * 2) / 3 / 2) * 2; }
  const bitrate = lite ? 3e6 : o.small ? 4e6 : 8e6, hw = lite ? { hardwareAcceleration: "prefer-software" } : {}, froze = new Set();
  const vc = typeof VideoEncoder === "undefined" ? null : await M.getFirstEncodableVideoCodec(["avc", "vp9", "vp8"], { width: W, height: H, bitrate });
  if (!vc) throw new Error("noenc");
  await capFont(clips.map((c) => c.text + (c.sub || "")).join("") + (o.subs || []).map((x) => x.t).join(""));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
  const prev = document.createElement("canvas"); prev.width = W; prev.height = H; const pg = prev.getContext("2d");
  const { buf, miss } = await mixAudio(clips, media, o, music, voices, signal);
  const mp4 = vc === "avc";
  // เบราว์เซอร์ที่ไม่มีตัวเข้ารหัส AAC: โหลดตัวเสริม เพราะแอปตัดต่อส่วนใหญ่ต้องการเสียง AAC ใน MP4
  if (buf && mp4 && !(await M.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }))) { try { (await import("@mediabunny/aac-encoder")).registerAacEncoder(); } catch (e) { /* ใช้ opus แทน */ } }
  const ac = buf ? await M.getFirstEncodableAudioCodec(mp4 ? ["aac", "opus"] : ["opus"], { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }) : null;
  const target = new M.BufferTarget();
  const out = new M.Output({ format: mp4 ? new M.Mp4OutputFormat({ fastStart: "in-memory" }) : new M.WebMOutputFormat(), target });
  const vs = new M.CanvasSource(cv, { codec: vc, bitrate, keyFrameInterval: 2, ...hw }); out.addVideoTrack(vs, { frameRate: FPS });
  const as = ac ? new M.AudioBufferSource({ codec: ac, bitrate: 128e3 }) : null; if (as) out.addAudioTrack(as);
  await out.start();
  try {
    if (as) { await as.add(buf); as.close(); }
    const N = Math.round(total(clips) * FPS); let k = 0, a = 0, first = true;
    for (const c of clips) {
      const over = c.over && media.get(c.over) ? await getImage(c.over) : null;
      const end = Math.min(N, Math.round((a + c.dur) * FPS)), ts = [];
      for (let i = k; i < end; i++) ts.push(i / FPS - a);
      const pics = new Map(); for (const it of c.items || []) if (it.t !== "st") pics.set(it.id, await getItem(it).catch(() => null));
      // แต่ละช่องเป็นรูปหรือวิดีโอก็ได้
      const cs = [];
      try {
        if (c.lay === "wall") for (const id of wallIds(c)) cs.push({ cur: await getImage(id).catch(() => null) });
        for (const [n, id0] of playCells(c).entries()) {
          const m = media.get(id0) || media.get(c.m), s = { cur: null, it: null, input: null }; cs.push(s);
          if (m.kind !== "video") { s.cur = await getImage(m.id); continue; }
          s.m = m; s.input = new M.Input({ source: new M.BlobSource(m.blob), formats: M.ALL_FORMATS });
          const tr = await s.input.getPrimaryVideoTrack().catch(() => null);
          if (!tr || !(await tr.canDecode())) { froze.add(m.name); s.cur = await getImage(m.id); continue; } // เปิดไม่ได้: ใช้ภาพนิ่งแทน ไม่ให้ล้มทั้งคลิป
          // วิดีโอ 4K ย่อให้พอดีคลิปตั้งแต่ตอนอ่าน จะได้ไม่กินเมม
          const dw = tr.displayWidth, dh = tr.displayHeight, need = Math.ceil((dw * Math.max(W / dw, H / dh) * Math.min(1.6, ((c.pos || {})[n] || {}).z || 1)) / 2) * 2;
          const st = await tr.getFirstTimestamp(), from = n ? 0 : c.from || 0;
          s.it = new M.CanvasSink(tr, { poolSize: 2, ...(need < dw * 0.9 ? { width: need } : {}) }).canvasesAtTimestamps(ts.map((x) => st + from + Math.max(0, x)));
        }
        for (const l of ts) {
          if (signal.aborted) throw new Error("stop");
          for (const s of cs) if (s.it) try { const r = await s.it.next(); if (r.value) s.cur = r.value.canvas; } catch (e) { s.it = null; froze.add(s.m.name); if (!s.cur) s.cur = await getImage(s.m.id); }
          drawFrame(g, W, H, { srcs: cs.map((s) => s.cur), over, c, l: Math.max(0, l), o, prev: first ? null : prev, gt: k / FPS, pic: (it) => pics.get(it.id) });
          await vs.add(k / FPS, 1 / FPS); k++;
          if (k % 8 === 0) { onP(k / N); await new Promise((r) => setTimeout(r)); }
        }
      } finally { for (const s of cs) { if (s.it) await s.it.return().catch(() => {}); if (s.input) s.input.dispose(); } }
      pg.drawImage(cv, 0, 0); first = false; a += c.dur;
    }
    vs.close(); await out.finalize();
  } catch (e) { try { await out.cancel(); } catch (x) { /* ปิดแล้ว */ } throw e; }
  const type = mp4 ? "video/mp4" : "video/webm";
  return { blob: new Blob([target.buffer], { type }), ext: mp4 ? "mp4" : "webm", noAudio: (!!buf && !ac) || miss, froze: [...froze], W, H };
}
