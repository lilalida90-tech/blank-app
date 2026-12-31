import { CATS, toQuery } from "./cutwords.js";
let w = null, n = 0, onMb = null, catVec = null;
const wait = new Map();
function call(fn, arg) {
  if (!w) {
    w = new Worker(new URL("./cutai.worker.js", import.meta.url), { type: "module" });
    w.onmessage = ({ data: d }) => { if (d.ev === "load") { if (onMb) onMb(d.mb); return; } const p = wait.get(d.id); wait.delete(d.id); if (p) (d.err ? p[1](new Error(d.err)) : p[0](d.ok)); };
    w.onerror = () => { wait.forEach((p) => p[1](new Error("worker"))); wait.clear(); w = null; };
  }
  return new Promise((res, rej) => { const id = ++n; wait.set(id, [res, rej]); w.postMessage({ id, fn, arg }); });
}
export async function loadAI(cb) { onMb = cb; try { await call("load"); await cats(); } finally { onMb = null; } }
export function stopAI() { if (w) w.terminate(); w = null; wait.clear(); catVec = null; }

export const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
async function cats() {
  if (catVec) return catVec;
  const v = await call("text", CATS.flatMap((c) => c[3]));
  let i = 0;
  return (catVec = CATS.map((c) => [c[0], c[3].map(() => v[i++])]));
}
// อ่านรูป 1 รูป: ได้ลายเซ็นภาพ (ใช้ค้นหา) + หมวดที่ใกล้ที่สุด
export async function readImage(thumb) {
  const cv = await cats(), emb = await call("image", thumb);
  let cat = "", best = -9;
  for (const [k, vs] of cv) for (const v of vs) { const s = dot(emb, v); if (s > best) { best = s; cat = k; } }
  return { emb, cat };
}
const cache = new Map();
export async function textVec(text) { const { q } = toQuery(text); if (!q) return null; if (!cache.has(q)) cache.set(q, (await call("text", [q]))[0]); return cache.get(q); }
// เรียงรูปตามความใกล้กับคำค้น · คืน null เมื่อคำนั้นยังแปลไม่ได้
export async function rank(text, media) {
  const { q } = toQuery(text);
  if (!q) return null;
  if (!cache.has(q)) cache.set(q, (await call("text", [q]))[0]);
  const v = cache.get(q);
  return media.filter((m) => m.emb).map((m) => ({ m, s: dot(m.emb, v) })).sort((a, b) => b.s - a.s);
}
export const aiLive = () => !!w;
export const textsVec = (list) => call("text", list);
