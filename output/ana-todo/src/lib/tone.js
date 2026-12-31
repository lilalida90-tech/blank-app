// แต่งโทนรูปทั้งชุด: ดูแสงและสีของแต่ละรูป แล้วปรับให้พอดี + ใส่โทนเดียวกันทั้งชุด · ทำในเครื่อง ไม่ส่งรูปออก ไม่วาดอะไรเพิ่มในรูป
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export function fitTo(src, w, h, max) { const k = Math.min(1, max / Math.max(w, h)), c = mk(w * k, h * k), g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height); return c; }

// t = ความสว่างกลางที่อยากได้ (กลางวัน, กลางคืน) · c คอนทราสต์ · v ความสด · w อุ่น(+)/เย็น(-) · f ยกดำ · sh/hi สีในเงา/ในแสง · bl แสงฟุ้ง · vg ขอบมืด · gr เกรน · cool กดสีเย็น
export const TONES = [
  ["gold", "คืนไฟทอง", "🌃", { t: [118, 80], c: 0.26, v: 0.16, w: 0.07, f: 5, sh: [-16, 3, 20], hi: [20, 6, -22], bl: 0.42, vg: 0.26 }],
  ["magic", "เข้มมีมนต์", "🕯️", { t: [84, 56], c: 0.3, v: -0.08, w: 0.1, f: 9, sh: [-12, 8, 2], hi: [18, 5, -30], cool: 0.5, bl: 0.34, vg: 0.5 }],
  ["film", "ฟิล์มเก่า", "🎞️", { t: [128, 92], c: 0, v: -0.24, w: 0.09, f: 34, sh: [2, 8, 12], hi: [12, 6, -26], cool: 0.35, bl: 0.18, vg: 0.2, gr: 11 }],
  ["clean", "สว่างใส", "☀️", { t: [152, 104], c: 0.06, v: 0.16, w: -0.02, f: 0, sh: [-2, 2, 8], hi: [2, 3, 2], bl: 0.1, vg: 0 }],
  ["yum", "น่ากิน", "🍛", { t: [142, 104], c: 0.16, v: 0.3, w: 0.06, f: 0, sh: [6, 1, -6], hi: [10, 3, -8], bl: 0.08, vg: 0.1 }],
  ["green", "ธรรมชาติฮีลใจ", "🌿", { t: [124, 84], c: 0.1, v: 0.08, w: 0.02, f: 16, sh: [-12, 9, 8], hi: [12, 8, -14], bl: 0.2, vg: 0.14 }],
  ["soft", "ละมุน", "🌸", { t: [148, 104], c: -0.12, v: -0.12, w: 0.03, f: 28, sh: [12, 2, 14], hi: [12, 3, 2], bl: 0.4, vg: 0 }],
  ["mono", "ขาวดำ", "🖤", { t: [122, 82], c: 0.3, v: -1, w: 0, f: 6, sh: [0, 0, 0], hi: [0, 0, 0], bl: 0.16, vg: 0.3, gr: 7 }]
];
export const toneOf = (k) => (TONES.find((x) => x[0] === k) || TONES[0])[3];

export function read(c) {
  const s = fitTo(c, c.width, c.height, 160), d = s.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, s.width, s.height).data, H = new Uint32Array(256), n = d.length / 4; let sat = 0, r = 0, g = 0, b = 0, m = 1e-6;
  for (let i = 0; i < d.length; i += 4) { const R = d[i], G = d[i + 1], B = d[i + 2], L = 0.3 * R + 0.59 * G + 0.11 * B, mx = Math.max(R, G, B), mn = Math.min(R, G, B); H[L | 0]++; sat += mx - mn; if (L > 40 && L < 215 && mx - mn < 70) { r += R; g += G; b += B; m++; } }
  const p = (q) => { let a = 0; for (let i = 0; i < 256; i++) { a += H[i]; if (a >= n * q) return i; } return 255; };
  const mid = p(0.5), hi = p(0.97), lo = p(0.005);
  // สีเพี้ยนจากไฟ: ดูจากส่วนที่ควรเป็นสีกลาง ๆ
  const a = (r + g + b) / 3 / m, cast = m > n * 0.06 ? [r / m / a, g / m / a, b / m / a] : [1, 1, 1];
  return { mid, hi, lo, top: p(0.995), sat: sat / n, cast, night: mid < 68 && hi > mid + 45, dark: mid < 82 };
}
// เลือกโทนให้ทั้งชุดจากหมวดที่ AI จัดไว้ + แสงในรูป (เรียงจากเหมาะสุด)
export function pickTone(list) {
  const n = list.length || 1, sh = (f) => list.filter(f).length / n, c = (...k) => sh((x) => k.includes(x.cat)), night = sh((x) => x.st.night || x.st.dark);
  const s = { gold: night * 1.2 + 0.05, magic: night * 0.75, yum: c("food", "drink") * 1.25, green: c("nature") * 1.2 * (1 - night * 0.5), clean: (1 - night) * 0.55 + c("water") * 0.6, film: 0.3 + night * 0.3, soft: 0.25 + (1 - night) * 0.15, mono: 0 };
  return Object.entries(s).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

function blurSmall(src, w, h, px) { let c = mk(w / px, h / px), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, c.width, c.height); for (const k of [2, 2]) { const e = mk(c.width / k, c.height / k), q = e.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(c, 0, 0, e.width, e.height); c = e; } return c; }

// c = แคนวาสของรูป (แก้ทับ) · st จาก read() · k = แรงแค่ไหน (0..1.4) · ev = สว่างเพิ่ม/ลดเอง (-3..3)
export function grade(c, st, tone, k = 1, ev = 0) {
  const o = toneOf(tone), w = c.width, h = c.height, g = c.getContext("2d", { willReadFrequently: true }), im = g.getImageData(0, 0, w, h), d = im.data;
  // 1) แสง: ดันค่ากลางเข้าหาเป้า แต่ไม่เปลี่ยนกลางคืนให้เป็นกลางวัน
  const want = o.t[st.night || st.dark ? 1 : 0], mid = cl(st.mid, 14, 225) / 255, gm = cl(Math.log(want / 255) / Math.log(mid), 0.66, 1.34), gam = (1 + (gm - 1) * 0.62 * k) * Math.pow(0.88, ev);
  const lo = Math.min(st.lo, 14) * 0.7 * k, gain = 1 + (Math.min(1.16, 250 / Math.max(st.top, 120)) - 1) * (st.top < 250 ? 1 : 0) * k, con = o.c * k, fd = o.f * k, C = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let x = cl(((i - lo) / (255 - lo)) * gain, 0, 1.12); x = Math.pow(x, gam); if (x > 0.8) x = 0.8 + (x - 0.8) * 0.86; // เก็บรายละเอียดในแสงจ้า
    x = cl(x, 0, 1); x += con * (x * x * (3 - 2 * x) - x); C[i] = fd + x * (255 - fd);
  }
  // 2) สี: แก้สีเพี้ยนบางส่วน (ไฟกลางคืนต้องยังอุ่น) + โทนของชุด
  const wb = (st.night ? 0.12 : 0.35) * k, wm = o.w * k, G = [1 + (1 / st.cast[0] - 1) * wb + wm, 1 + (1 / st.cast[1] - 1) * wb, 1 + (1 / st.cast[2] - 1) * wb - wm], vib = o.v < 0 ? o.v * Math.min(1, k) : o.v * k, mono = o.v === -1, S = o.sh, I = o.hi, gr = (o.gr || 0) * k, cool = (o.cool || 0) * Math.min(1, k);
  for (let i = 0; i < d.length; i += 4) {
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2], L = 0.3 * r0 + 0.59 * g0 + 0.11 * b0, q = Math.min(2.1, C[L | 0] / Math.max(L, 6));
    // ครึ่งหนึ่งปรับตามความสว่าง (สีไม่เพี้ยน) ครึ่งหนึ่งปรับทีละสี (ดูเป็นธรรมชาติ ไม่แสบตา)
    let r = (r0 * q * 0.55 + C[r0] * 0.45) * G[0], a = (g0 * q * 0.55 + C[g0] * 0.45) * G[1], b = (b0 * q * 0.55 + C[b0] * 0.45) * G[2];
    const y = 0.3 * r + 0.59 * a + 0.11 * b, mx = Math.max(r, a, b), mn = Math.min(r, a, b), sat = mx > 0 ? (mx - mn) / mx : 0;
    let v = mono ? 1 - Math.min(1, k) : 1 + vib * (1 - sat); if (!mono && vib > 0 && r > a && a > b && sat > 0.15 && sat < 0.62) v = 1 + (v - 1) * 0.45; // ผิวคนไม่ส้มเกิน
    if (!mono && sat > 0.86 && y > 60) v *= 0.95; // ไฟนีออนไม่แตกสี
    if (cool && b > r && sat > 0.1) v *= 1 - cool * Math.min(1, (b - r) / Math.max(40, mx * 0.6)); // กดสีเย็นให้ทั้งชุดเข้ากัน
    r = y + (r - y) * v; a = y + (a - y) * v; b = y + (b - y) * v;
    const t = cl(y / 255, 0, 1), s = (1 - t) * (1 - t) * k * Math.min(1, y / 22), e = t * t * k, n = gr ? (Math.random() - 0.5) * 2 * gr * (1 - Math.abs(t - 0.45)) : 0;
    d[i] = r + S[0] * s + I[0] * e + n; d[i + 1] = a + S[1] * s + I[1] * e + n; d[i + 2] = b + S[2] * s + I[2] * e + n;
  }
  // 3) แสงฟุ้งเฉพาะจุดสว่าง + ขอบมืดนิด ๆ
  const m = Math.min(w, h);
  if (o.bl) {
    g.putImageData(im, 0, 0); const t = fitTo(c, w, h, 420), q = t.getContext("2d", { willReadFrequently: true }), z = q.getImageData(0, 0, t.width, t.height), e = z.data;
    for (let i = 0; i < e.length; i += 4) { const L = 0.3 * e[i] + 0.59 * e[i + 1] + 0.11 * e[i + 2], u = cl((L - 150) / 90, 0, 1); e[i] *= u; e[i + 1] *= u; e[i + 2] *= u; }
    q.putImageData(z, 0, 0); const B = blurSmall(t, t.width, t.height, 3); g.save(); g.globalCompositeOperation = "screen"; g.globalAlpha = Math.min(0.6, o.bl * k * (st.night || st.dark ? 1.3 : 0.6)); g.imageSmoothingQuality = "high"; g.drawImage(B, 0, 0, w, h); g.restore();
  } else g.putImageData(im, 0, 0);
  if (o.vg) { const q = g.createRadialGradient(w / 2, h / 2, m * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.54); q.addColorStop(0, "rgba(0,0,0,0)"); q.addColorStop(1, `rgba(6,6,14,${o.vg * k})`); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  return c;
}
