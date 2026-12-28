// แม่แบบคลิปของฉัน: ซิงค์ได้เฉพาะการตั้งค่า (ไม่มีรูป วิดีโอ หรือไฟล์เพลง) · เพลงจำเป็นชื่อ แล้วหาในคลังเพลงของเครื่องนี้
import { S, save } from "./store.js";
import { uid } from "./util.js";
import { allSongs, songFile } from "./songs.js";
import { best, scan } from "./cutsmart.js";
import { FILTERS, RATIOS } from "./cutrender.js";
export const tpls = () => (Array.isArray(S.content.cutTpls) ? S.content.cutTpls : []);
export const tplOf = (id) => tpls().find((t) => t.id === id) || null;
export const defTpl = () => tpls().find((t) => t.def) || null;
const KEEP = ["look", "ratio", "fit", "cap", "move", "fade", "tr", "bg", "sound", "music", "small", "duck", "voice"];
export function makeTpl({ name, o, clip, song, mst, style, ask, end, rh }) {
  const t = { id: uid(), name: name.slice(0, 40), def: !tpls().length, o: {}, style: style || "cut", ask: (ask || "").slice(0, 300), end: (end || "").slice(0, 120) };
  KEEP.forEach((k) => { if (o && o[k] !== undefined) t.o[k] = o[k]; });
  if (clip && (clip.fl || clip.fx || clip.adj)) t.look = { fl: clip.fl || "", fx: clip.fx === "punch" ? "" : clip.fx || "", ...(clip.adj ? { adj: { ...clip.adj } } : {}) };
  if (song) t.song = { name: song.name, size: song.size, mst: mst || 0 }; if (rh && rh.length) t.rh = rh;
  S.content.cutTpls = [...tpls(), JSON.parse(JSON.stringify(t))]; save("content"); return t;
}
export function setDef(id) { S.content.cutTpls = tpls().map((t) => ({ ...t, def: t.id === id && !t.def })); save("content"); }
export function delTpl(id) { S.content.cutTpls = tpls().filter((t) => t.id !== id); save("content"); }
export const dress = (t, c) => (t && t.look && c.lay !== "wall" ? { ...c, fl: t.look.fl, fx: c.fx || t.look.fx, ...(t.look.adj ? { adj: { ...t.look.adj } } : {}) } : c);
export async function tplSong(t) { if (!t || !t.song) return null; const s = (await allSongs()).find((x) => x.name + (x.ext || "") === t.song.name && x.blob.size === t.song.size); return s ? songFile(s) : null; }

// ---------- อ่านวิดีโอตัวอย่าง: จังหวะตัด ขนาด โทนสี (ดูในเครื่อง ไม่เก็บวิดีโอไว้) ----------
export async function readRef(file, onP) {
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
  try {
    const tr = await input.getPrimaryVideoTrack(); if (!tr || !(await tr.canDecode())) throw new Error("nodec");
    const st = await tr.getFirstTimestamp(), len = Math.min(90, (await input.computeDuration()) - st), N = 32, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true });
    let prev = null, last = -1, n = 0; const df = [], sum = [0, 0, 0]; let sat = 0, L1 = 0, L2 = 0;
    for await (const f of new M.CanvasSink(tr, { width: 96, poolSize: 2 }).canvases(st, st + len)) {
      const t = f.timestamp - st; if (t - last < 0.045) continue; last = t; g.drawImage(f.canvas, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data; let e = 0, m = 0;
      for (let i = 0; i < d.length; i += 4) { const [r, q, b] = [d[i], d[i + 1], d[i + 2]]; if (prev) e += Math.abs(r - prev[i]) + Math.abs(q - prev[i + 1]) + Math.abs(b - prev[i + 2]); m += 0.3 * r + 0.59 * q + 0.11 * b; if (n % 4 === 0) { sum[0] += r; sum[1] += q; sum[2] += b; sat += Math.max(r, q, b) - Math.min(r, q, b); const y = 0.3 * r + 0.59 * q + 0.11 * b; L1 += y; L2 += y * y; } }
      if (prev) df.push([t, e / (N * N * 3)]); prev = d; if (++n % 30 === 0 && onP) onP(Math.min(1, t / len));
    }
    // จุดตัด = ภาพเปลี่ยนแรงกว่ารอบ ๆ ชัดเจน
    const cuts = []; let calm = [];
    df.forEach(([t, e]) => { const base = calm.length ? calm.slice().sort((a, b) => a - b)[calm.length >> 1] : 2, at = cuts.length ? cuts[cuts.length - 1] : 0; if (e > Math.max(20, Math.min(36, base * 2.6)) && t - at > 0.09) cuts.push(t); else { calm.push(e); if (calm.length > 12) calm.shift(); } });
    const pts = [0, ...cuts, len], rh = pts.slice(1).map((x, i) => Math.round((x - pts[i]) * 100) / 100).filter((x) => x > 0.06).slice(0, 80);
    const k = Math.ceil(n / 4) * N * N || 1, avg = sum.map((x) => x / k), mean = L1 / k, sd = Math.sqrt(Math.max(0, L2 / k - mean * mean)), warm = avg[0] - avg[2]; sat /= k;
    const fl = sat < 9 ? "mono" : mean < 62 ? "forest" : warm > 42 ? "sun" : warm < -22 ? "sea" : sd < 38 && mean > 120 ? "mist" : sat > 62 ? "nature" : "", W = tr.displayWidth, H = tr.displayHeight, ar = W / H;
    const ratio = Object.keys(RATIOS).reduce((a, b) => (Math.abs(Math.log(RATIOS[b][0] / RATIOS[b][1] / ar)) < Math.abs(Math.log(RATIOS[a][0] / RATIOS[a][1] / ar)) ? b : a));
    const quick = rh.slice(1).filter((x) => x <= 0.35).length, wall = rh[0] >= 3 && quick >= 8 && quick >= (rh.length - 1) * 0.6; // เปิดยาว แล้วสลับรัว = แบบรูปลอย
    const so = rh.slice().sort((a, b) => a - b);
    return { len: Math.round(len), rh, ratio, fl, flName: fl ? FILTERS.find((x) => x[0] === fl)[1] : "ปกติ", wall, mid: Math.round(so[so.length >> 1] * 10) / 10 };
  } finally { input.dispose(); }
}
// ตัดของเราตามจังหวะช็อตของตัวอย่าง → [{ m, from, dur }]
export async function byRhythm(ms, rh, onP) {
  const vs = ms.filter((m) => m.kind === "video"), order = [], tot = ms.reduce((s, m) => s + (m.kind === "video" ? Math.max(1, m.dur / 3) : 1), 0), cap = ms.map((m) => Math.max(1, Math.round((rh.length * (m.kind === "video" ? Math.max(1, m.dur / 3) : 1)) / tot)));
  while (order.length < rh.length) { let any = false; ms.forEach((m, i) => { if (cap[i] > 0 && order.length < rh.length) { cap[i]--; order.push(m); any = true; } }); if (!any) ms.forEach((_, i) => { cap[i] = 1; }); }
  const sc = new Map(); for (const [i, m] of vs.entries()) { if (onP) onP(i + 1, vs.length); try { sc.set(m, await scan(m)); } catch (e) { sc.set(m, null); } }
  const used = new Map();
  return rh.map((d, i) => {
    let m = order[i]; if (m.kind === "image") return { m, from: 0, dur: d }; d = Math.min(d, m.dur); const u = used.get(m) || [], s = sc.get(m); let from = 0;
    if (s) { const l = best(s, d, 24), hit = l.find((q) => u.every(([a, b]) => q.from + d <= a + 0.02 || q.from >= b - 0.02)) || l[i % Math.max(1, l.length)]; from = hit ? hit.from : 0; } u.push([from, from + d]); used.set(m, u); return { m, from, dur: d };
  });
}
