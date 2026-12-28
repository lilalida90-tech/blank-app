// AI จัดรูป: หาตัวเด่นในรูป (โมเดลเดียวกับตัดพื้นหลัง ทำงานในเครื่อง) แล้วดูว่าตรงไหนโล่งพอวางข้อความ
import { autoMask } from "./bgcut.js";
import { PALETTES } from "./collage.js";
const N = 48, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const seen = new WeakMap();
export async function look(img, onEv, mask = true) {
  if (mask && seen.has(img)) return seen.get(img);
  const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, L = new Float32Array(N * N), rgb = [0, 0, 0]; let sat = 0;
  for (let i = 0; i < N * N; i++) { const [r, q, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; L[i] = 0.3 * r + 0.59 * q + 0.11 * b; rgb[0] += r; rgb[1] += q; rgb[2] += b; sat += Math.max(r, q, b) - Math.min(r, q, b); }
  const n = N * N, mean = L.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
  const E = new Float32Array(n); for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const i = y * N + x; E[i] = Math.abs(L[i] - L[i + 1]) + Math.abs(L[i] - L[i + N]); }
  let M = null; // ตัวเด่น 0..1
  if (mask) try {
    const m = await autoMask(img, 160, onEv), k = document.createElement("canvas"); k.width = k.height = N; const q = k.getContext("2d", { willReadFrequently: true }); q.drawImage(m, 0, 0, N, N);
    const a = q.getImageData(0, 0, N, N).data; M = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) { M[i] = a[i * 4 + 3] / 255; s += M[i]; } if (s < n * 0.01 || s > n * 0.92) M = null;
  } catch (e) { M = null; }
  const w = M || E; let s = 1e-6, cx = 0, cy = 0; for (let i = 0; i < n; i++) { s += w[i]; cx += w[i] * ((i % N) + 0.5); cy += w[i] * (Math.floor(i / N) + 0.5); }
  // หน้า/หัวมักอยู่ส่วนบนของตัวเด่น: ถ่วงให้ครอปเห็นหน้า ไม่ใช่แค่กลางตัว
  let head = -1; cx /= s; if (M) { let y0 = -1, y1 = 0; for (let y = 0; y < N; y++) { let q = 0; for (let x = 0; x < N; x++) q += M[y * N + x]; if (q > 1.5) { if (y0 < 0) y0 = y; y1 = y; } } if (y0 >= 0) { head = y0 + (y1 - y0) * 0.35; let a = 0, b = 0; for (let y = y0; y <= y0 + (y1 - y0) * 0.3; y++) for (let x = 0; x < N; x++) { a += M[y * N + x]; b += M[y * N + x] * (x + 0.5); } if (a) cx = cx * 0.35 + (b / a) * 0.65; } }
  const r = { cx: cx / N, cy: cy / s / N, area: M ? s / n : 0, mean, sd, sat: sat / n, rgb: rgb.map((v) => v / n), E, M, head };
  if (mask) seen.set(img, r); return r;
}
// ความรกของแถบ y0..y1 (สัดส่วนของรูป) ยิ่งน้อยยิ่งเหมาะวางข้อความ
function mess(r, y0, y1, x0 = 0.1, x1 = 0.9) { let s = 0, n = 0; for (let y = Math.max(0, Math.floor(y0 * N)); y < Math.min(N, Math.ceil(y1 * N)); y++) for (let x = Math.floor(x0 * N); x < x1 * N; x++) { const i = y * N + x; s += r.E[i] / 40 + (r.M ? r.M[i] * (y <= r.head ? 9 : 3) : 0); n++; } return n ? s / n : 9; }
// สไลด์ 3:4: จัดครอปให้เห็นตัวเด่น และวางข้อความในที่โล่ง (v = แบบที่เท่าไร)
export function slidePlan(img, r, v = 0) {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.max(1080 / iw, 1440 / ih), dw = iw * k, dh = ih * k, out = [], fx = dw > 1081 ? clamp((r.cx * dw - 540) / (dw - 1080), 0, 1) : 0.5, x0 = ((dw - 1080) * fx) / dw, x1 = x0 + 1080 / dw;
  for (const [y, want] of [[0.17, 0.6], [0.78, 0.38], [0.5, 0.5]]) {
    const focus = dh > 1441 ? clamp(((r.cy * dh - want * 1440) / (dh - 1440)) * 100, 0, 100) : 50, off = ((dh - 1440) * focus) / 100, p = (t) => (off + t * 1440) / dh;
    out.push({ y, focus: Math.round(focus), s: mess(r, p(y - 0.1), p(y + 0.13), x0 + (x1 - x0) * 0.08, x1 - (x1 - x0) * 0.08) + (y === 0.5 ? 0.45 : 0) });
  }
  out.sort((a, b) => a.s - b.s); const b = out[v % out.length];
  return { focus: b.focus, fx: Math.round(fx * 100), at: { title: { x: 0.5, y: b.y - 0.03, k: 1 }, pill: { x: 0.5, y: b.y + 0.07, k: 1 } } };
}
export const coverScore = (r) => (r.M ? 1 - Math.abs(r.area - 0.3) : 0.3) + Math.min(1, r.sd / 60) + Math.min(0.6, r.sat / 120) - Math.abs(r.mean - 125) / 160;
// ตกแต่งรูป: เลือกเลย์เอาต์ สี ลำดับรูป และสติกเกอร์ตามรูปที่ใส่
const FIT = { 1: ["full", "circle"], 2: ["stack2", "swap", "tiles"], 3: ["stack3", "polaroid", "strip3"], 4: ["bars", "stack3", "polaroid"] };
const DECO = { sky: ["cloud", "plane"], sage: ["leaf", "flower"], sand: ["sun", "coffee"], rose: ["heart", "bow"], sea: ["shell", "starfish"], ink: ["moon", "star"] };
export function collagePlan(rs, v, hide) {
  const n = Math.min(4, rs.length), ls = FIT[n].filter((k) => !hide.includes(k)), layout = (ls.length ? ls : FIT[n])[v % (ls.length || FIT[n].length)];
  const avg = [0, 1, 2].map((k) => rs.reduce((s, r) => s + r.rgb[k], 0) / rs.length), mean = rs.reduce((s, r) => s + r.mean, 0) / rs.length;
  const hue = ([r, g, b]) => { const m = (r + g + b) / 3 || 1; return [(r - m) / m, (g - m) / m, (b - m) / m]; }, hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = hue(avg);
  const ps = PALETTES.map((p) => { const b = hue(hx(p.bg)); return [p, p.k === "ink" ? (mean < 70 ? -1 : 1) : Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])]; }).sort((x, y) => x[1] - y[1]);
  const pal = ps[Math.floor(v / Math.max(1, ls.length)) % 3][0], order = rs.map((r, i) => [i, coverScore(r)]).sort((x, y) => y[1] - x[1]).map((x) => x[0]), f = (c) => Math.round(clamp((c - 0.5) * 1.6 + 0.5, 0, 1) * 100);
  const spots = [[0.88, 0.07], [0.12, 0.07], [0.12, 0.93], [0.88, 0.93]], main = rs[order[0]], far = spots.map((q) => [q, Math.hypot(q[0] - main.cx, q[1] - main.cy / Math.min(3, n))]).sort((x, y) => y[1] - x[1]);
  return { layout, pal: pal.k, order, focus: order.map((i) => ({ x: f(rs[i].cx), y: f(rs[i].cy), z: 1 })), bright: Math.round(clamp((118 - mean) / 4, -12, 18)), items: DECO[pal.k].map((kind, i) => ({ type: "st", kind, x: far[i][0][0], y: far[i][0][1], s: i ? 90 : 120, rot: i ? -10 : 12, color: pal.ac, ai: true })) };
}
// ปรับแสงสีอัตโนมัติของคลิป
export function autoAdj(r) { return { b: Math.round(clamp((122 - r.mean) / 2.6, -25, 28)), c: Math.round(clamp((56 - r.sd) * 0.6, -8, 24)), s: Math.round(clamp((58 - r.sat) * 0.5, -10, 24)), w: Math.round(clamp((r.rgb[2] - r.rgb[0]) * 0.3, -12, 14)) }; }
// ครอปของช่วงในคลิป: ให้ตัวเด่นอยู่กลางจอ (0..1) · ar = กว้าง/สูงของจอ
export function clipPos(img, r, ar) { const ia = img.naturalWidth / img.naturalHeight, vx = Math.min(1, ar / ia), vy = Math.min(1, ia / ar), f = (c, v) => (v > 0.995 ? 0.5 : Math.round(clamp((c - v / 2) / (1 - v), 0, 1) * 100) / 100); return { x: f(r.cx, vx), y: f(r.cy, vy), z: 1 }; }
