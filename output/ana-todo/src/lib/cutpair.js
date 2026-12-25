// จับคู่รูปจากโทนสี: "สลับช่อง" เลือกสีตัดกัน · "ซ้อนแถบ" เลือกโทนใกล้กัน
import { loadImage } from "./cutlib.js";
import { LAYS } from "./cutrender.js";
const tone = new Map();
async function toneOf(m) {
  if (tone.has(m.id)) return tone.get(m.id);
  let r = [128, 128, 128];
  try { const c = document.createElement("canvas"); c.width = c.height = 8; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(await loadImage(m.thumb), 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; r = [0, 1, 2].map((k) => { let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]; return s / 64; }); } catch (e) { /* ใช้ค่ากลาง */ }
  tone.set(m.id, r); return r;
}
// เลือกรูปเพิ่มให้ครบตามแบบ (เลี่ยงรูปที่ใช้แล้ว ถ้ารูปไม่พอค่อยใช้ซ้ำ)
export async function partners(main, lay, pool, used = new Set()) {
  const need = LAYS[lay || ""] - 1; if (need < 1) return [];
  const a = await toneOf(main), out = [];
  for (const rest of [pool.filter((m) => m.id !== main.id && !used.has(m.id)), pool.filter((m) => m.id !== main.id && used.has(m.id))]) {
    const sc = [];
    for (const m of rest) { const b = await toneOf(m); sc.push([m.id, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])]); }
    sc.sort((x, y) => (lay === "swap" ? y[1] - x[1] : x[1] - y[1]));
    for (const [id] of sc) if (out.length < need) out.push(id);
  }
  while (out.length < need) out.push(main.id);
  return out;
}
