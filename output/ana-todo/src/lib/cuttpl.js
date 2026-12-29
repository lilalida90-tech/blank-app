// แม่แบบคลิปของฉัน: ซิงค์ได้เฉพาะการตั้งค่า (ไม่มีรูป วิดีโอ หรือไฟล์เพลง) · เพลงจำเป็นชื่อ แล้วหาในคลังเพลงของเครื่องนี้
import { S, save } from "./store.js";
import { uid } from "./util.js";
import { allSongs, songFile } from "./songs.js";
import { best, scan } from "./cutsmart.js";
import { FILTERS, RATIOS, trOf } from "./cutrender.js";
import { delFile } from "./packs.js";
export const tpls = () => (Array.isArray(S.content.cutTpls) ? S.content.cutTpls : []);
export const tplOf = (id) => tpls().find((t) => t.id === id) || null;
export const defTpl = () => tpls().find((t) => t.def) || null;
const KEEP = ["look", "ratio", "fit", "cap", "move", "fade", "tr", "bg", "sound", "music", "small", "duck", "voice"];
// ลำดับช็อตของแม่แบบ: ความยาว เปลี่ยนช่วง เอฟเฟกต์ โทนสี การจัดวาง ตำแหน่งข้อความ (แม่แบบรุ่นแรกมีแค่ความยาว)
export const shots = (t) => (!t ? [] : t.sh || (t.rh || []).map((d) => ({ d, ...(d < 0.6 ? { tr: "" } : {}) })));
export const shotsOf = (clips, o) => {
  if (clips.length < 3) return null; // น้อยกว่า 3 ช็อต ยังไม่เป็นจังหวะ
  const many = new Set(clips.map((c) => c.fl).filter(Boolean)).size > 1; // โทนเดียวทั้งคลิป = ใช้โทนนั้นทุกช็อต
  return clips.slice(0, 80).map((c) => ({ d: Math.round(c.dur * 1000) / 1000, tr: trOf(c, o), fx: c.fx || "", ...(many ? { fl: c.fl || "", ...(c.adj ? { adj: { ...c.adj } } : {}) } : {}), ...(c.lay && c.lay !== "wall" ? { lay: c.lay } : {}), ...(c.tp ? { tp: { ...c.tp } } : {}), ...(c.text ? { tx: true } : {}) }));
};
export const lookOf = (clips) => { const l = clips.filter((x) => x.lay !== "wall" && x.fx !== "punch"); return l.find((x) => x.fl) || l[0] || clips[clips.length - 1]; };
const put = (l) => { S.content.cutTpls = JSON.parse(JSON.stringify(l)); save("content"); };
// ใส่จังหวะจากตัวอย่างให้แม่แบบที่มีอยู่แล้ว (หน้าตาอื่น ๆ ของเดิมอยู่ครบ)
export function refTpl(id, ref) { put(tpls().map((t) => { if (t.id !== id) return t; const { rh, sh, ...x } = t; return { ...x, style: ref.wall ? "wall" : "rhythm", o: { ...x.o, ratio: ref.ratio }, ...(ref.wall ? {} : { sh: ref.sh }) }; })); return tplOf(id); }
export function makeTpl({ name, o, clip, song, mst, style, ask, end, sh }) {
  const t = { id: uid(), name: name.slice(0, 40), def: !tpls().length, o: {}, style: style || "cut", ask: (ask || "").slice(0, 300), end: (end || "").slice(0, 120) };
  KEEP.forEach((k) => { if (o && o[k] !== undefined) t.o[k] = o[k]; });
  if (clip && (clip.fl || clip.fx || clip.adj)) t.look = { fl: clip.fl || "", fx: clip.fx === "punch" ? "" : clip.fx || "", ...(clip.adj ? { adj: { ...clip.adj } } : {}) };
  if (song) t.song = { name: song.name, size: song.size, mst: mst || 0 }; if (sh && sh.length) t.sh = sh;
  put([...tpls(), t]); return t;
}
export function setDef(id) { S.content.cutTpls = tpls().map((t) => ({ ...t, def: t.id === id && !t.def })); save("content"); }
export function delTpl(id) { S.content.cutTpls = tpls().filter((t) => t.id !== id); save("content"); delFile("t:" + id); }
export const dress = (t, c) => (t && t.look && c.lay !== "wall" ? { ...c, fl: t.look.fl, fx: c.fx || t.look.fx, ...(t.look.adj ? { adj: { ...t.look.adj } } : {}) } : c);
export async function tplSong(t) { if (!t || !t.song) return null; const s = (await allSongs()).find((x) => x.name + (x.ext || "") === t.song.name && x.blob.size === t.song.size); return s ? songFile(s) : null; }

// ---------- อ่านวิดีโอตัวอย่าง: จังหวะตัด ขนาด โทนสี (ดูในเครื่อง ไม่เก็บวิดีโอไว้) ----------
export async function readRef(file, onP) {
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
  try {
    const tr = await input.getPrimaryVideoTrack(); if (!tr || !(await tr.canDecode())) throw new Error("nodec");
    const st = await tr.getFirstTimestamp(), len = Math.min(90, (await input.computeDuration()) - st), N = 32, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true });
    const F = []; let prev = null, last = -1, n = 0; const df = [], sum = [0, 0, 0]; let sat = 0, L1 = 0, L2 = 0;
    for await (const f of new M.CanvasSink(tr, { width: 96, poolSize: 2 }).canvases(st, st + len)) {
      const t = f.timestamp - st; if (t - last < 0.045) continue; last = t; g.drawImage(f.canvas, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data; let e = 0, m = 0;
      for (let i = 0; i < d.length; i += 4) { const [r, q, b] = [d[i], d[i + 1], d[i + 2]]; if (prev) e += Math.abs(r - prev[i]) + Math.abs(q - prev[i + 1]) + Math.abs(b - prev[i + 2]); m += 0.3 * r + 0.59 * q + 0.11 * b; if (n % 4 === 0) { sum[0] += r; sum[1] += q; sum[2] += b; sat += Math.max(r, q, b) - Math.min(r, q, b); const y = 0.3 * r + 0.59 * q + 0.11 * b; L1 += y; L2 += y * y; } }
      if (prev) df.push([t, e / (N * N * 3)]); F.push({ t, d, m: m / (N * N) }); prev = d; if (++n % 30 === 0 && onP) onP(Math.min(1, t / len));
    }
    // จุดตัด = ภาพเปลี่ยนแรงกว่ารอบ ๆ ชัดเจน
    const cuts = []; let calm = [];
    df.forEach(([t, e]) => { const base = calm.length ? calm.slice().sort((a, b) => a - b)[calm.length >> 1] : 2, at = cuts.length ? cuts[cuts.length - 1] : 0; if (e > Math.max(20, Math.min(36, base * 2.6)) && t - at > 0.09) cuts.push(t); else { calm.push(e); if (calm.length > 12) calm.shift(); } });
    // แฟลชขาวตรงจุดตัด / ค่อย ๆ จางระหว่างช็อต / ซูมกระแทกตอนเริ่มช็อต
    const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (N * N * 3); };
    const near = (t) => { let k = 0; for (let i = 1; i < F.length; i++) if (Math.abs(F[i].t - t) < Math.abs(F[k].t - t)) k = i; return F[k]; };
    const kind = new Map(), clean = [];
    for (const t of cuts) { const w = F.filter((x) => x.t > t - 0.2 && x.t < t + 0.25), a = near(t - 0.3).m, b = near(t + 0.4).m, fl = w.some((x) => x.m > 165 && x.m > a + 40 && x.m > b + 40), at = clean[clean.length - 1]; if (at !== undefined && kind.get(at) === "flash" && t - at < 0.35) continue; clean.push(t); kind.set(t, fl ? "flash" : ""); }
    for (let i = 0, skip = -1; i < F.length; i++) {
      const a = F[i], b = near(a.t + 0.4); if (a.t < skip || b.t - a.t < 0.3 || clean.some((c) => c > a.t - 0.25 && c < b.t + 0.25)) continue; const D = dist(a.d, b.d); if (D < 24) continue;
      const q = near(a.t + 0.2); let s = 0; for (let k = 0; k < q.d.length; k += 4) for (let j = 0; j < 3; j++) s += Math.abs(q.d[k + j] - (a.d[k + j] + b.d[k + j]) / 2); const mid = s / (N * N * 3), dip = q.m < 20 && a.m > 40 && b.m > 40;
      if (dip || mid < D * 0.2) { clean.push(q.t); kind.set(q.t, "fade"); skip = a.t + 0.8; }
    }
    clean.sort((x, y) => x - y);
    const pts = [0, ...clean, len], sh = [];
    pts.slice(1).forEach((x, i) => { const d = Math.round((x - pts[i]) * 100) / 100; if (d <= 0.06) return; const e1 = df.filter((q) => q[0] > pts[i] + 0.06 && q[0] < pts[i] + 0.26).map((q) => q[1]), e2 = df.filter((q) => q[0] > pts[i] + 0.35 && q[0] < x - 0.05).map((q) => q[1]), av = (l) => l.reduce((s, q) => s + q, 0) / (l.length || 1); sh.push({ d, tr: i ? kind.get(pts[i]) : "", ...((e2.length > 2 && av(e1) > 3 && av(e1) > av(e2) * 2.4 && !kind.get(pts[i])) || d <= 0.35 ? { fx: "punch" } : {}) }); });
    sh.length = Math.min(80, sh.length); const rh = sh.map((x) => x.d), cnt = (f) => sh.filter(f).length;
    const k = Math.ceil(n / 4) * N * N || 1, avg = sum.map((x) => x / k), mean = L1 / k, sd = Math.sqrt(Math.max(0, L2 / k - mean * mean)), warm = avg[0] - avg[2]; sat /= k;
    const fl = sat < 9 ? "mono" : mean < 62 ? "forest" : warm > 42 ? "sun" : warm < -22 ? "sea" : sd < 38 && mean > 120 ? "mist" : sat > 62 ? "nature" : "", W = tr.displayWidth, H = tr.displayHeight, ar = W / H;
    const ratio = Object.keys(RATIOS).reduce((a, b) => (Math.abs(Math.log(RATIOS[b][0] / RATIOS[b][1] / ar)) < Math.abs(Math.log(RATIOS[a][0] / RATIOS[a][1] / ar)) ? b : a));
    const quick = rh.slice(1).filter((x) => x <= 0.35).length, wall = rh[0] >= 3 && quick >= 8 && quick >= (rh.length - 1) * 0.6; // เปิดยาว แล้วสลับรัว = แบบรูปลอย
    const so = rh.slice().sort((a, b) => a - b);
        return { len: Math.round(len), rh, sh, flash: cnt((x) => x.tr === "flash"), fade: cnt((x) => x.tr === "fade"), punch: cnt((x) => x.fx === "punch"), ratio, fl, flName: fl ? FILTERS.find((x) => x[0] === fl)[1] : "ปกติ", wall, mid: Math.round(so[so.length >> 1] * 10) / 10 };
  } finally { input.dispose(); }
}
// ตัดของเราตามจังหวะช็อตของตัวอย่าง → [{ m, from, dur }]
export async function byRhythm(ms, rh, onP) {
  const vs = ms.filter((m) => m.kind === "video"), order = [], tot = ms.reduce((s, m) => s + (m.kind === "video" ? Math.max(1, m.dur / 3) : 1), 0), cap = ms.map((m) => Math.max(1, Math.round((rh.length * (m.kind === "video" ? Math.max(1, m.dur / 3) : 1)) / tot)));
  while (order.length < rh.length) { let any = false; ms.forEach((m, i) => { if (cap[i] > 0 && order.length < rh.length) { cap[i]--; order.push(m); any = true; } }); if (!any) ms.forEach((_, i) => { cap[i] = 1; }); }
  const sc = new Map(); for (const [i, m] of vs.entries()) { if (onP) onP(i + 1, vs.length); try { sc.set(m, await scan(m)); } catch (e) { sc.set(m, null); } }
  const used = new Map();
  return rh.map((d, i) => {
    // ช็อตยาวให้วิดีโอที่ยาวพอ
    if (order[i].kind === "video" && order[i].dur < d) { const k = order.findIndex((q, j) => j > i && (q.kind === "image" || q.dur >= d)); if (k > 0) [order[i], order[k]] = [order[k], order[i]]; }
    let m = order[i]; if (m.kind === "image") return { m, from: 0, dur: d }; d = Math.min(d, m.dur); const u = used.get(m) || [], s = sc.get(m); let from = 0;
    if (s) { const l = best(s, d, 24), hit = l.find((q) => u.every(([a, b]) => q.from + d <= a + 0.02 || q.from >= b - 0.02)) || l[i % Math.max(1, l.length)]; from = hit ? hit.from : 0; } u.push([from, from + d]); used.set(m, u); return { m, from, dur: d };
  });
}
// ตัดทั้งคลิปตามแม่แบบ → [{ m, from, dur, ...หน้าตาของช็อตนั้น }] · len = อยากให้ยาวเท่าไร (0 = เท่าแม่แบบ)
export async function follow(t, ms, { len, lines = [], onP } = {}) {
  let sh = shots(t); if (len) { const one = sh, out = []; let s = 0; for (let i = 0; s < len - 0.2 && out.length < 120; i++) { const x = one[i % one.length], d = Math.min(x.d, Math.max(0.1, len - s)); out.push({ ...x, d: Math.round(d * 100) / 100 }); s += d; } sh = out; }
  const cs = await byRhythm(ms, sh.map((x) => x.d), onP), look = t.look || {}, need = { swap: 1, strips: 3 };
  const res = cs.map((q, i) => { const x = sh[i], k = ms.indexOf(q.m), more = need[x.lay] && ms.length > 1 ? Array.from({ length: need[x.lay] }, (_, n) => ms[(k + n + 1) % ms.length].id) : null; return { ...q, tr: x.tr ?? (t.o.tr || ""), fl: x.fl ?? look.fl ?? "", fx: x.fx ?? look.fx ?? "", ...(x.adj || look.adj ? { adj: { ...(x.adj || look.adj) } } : {}), ...(x.tp ? { tp: { ...x.tp } } : {}), ...(more ? { lay: x.lay, ex: more } : {}), text: "", sub: "" }; });
  // ข้อความ: ลงช็อตที่แม่แบบมีข้อความก่อน ไม่งั้นกระจายเท่า ๆ กัน
  let slot = sh.map((x, i) => (x.tx ? i : -1)).filter((i) => i >= 0); if (slot.length < lines.length) { const n = Math.min(lines.length, res.length); slot = lines.slice(0, n).map((_, i) => Math.floor((i * res.length) / n)); }
  lines.slice(0, slot.length).forEach((l, i) => { const [a, ...b] = l.split("|"); Object.assign(res[slot[i]], { text: a.trim(), sub: b.join("|").trim() }); });
  const z = res[res.length - 1]; if (t.end && z && !z.text) z.text = t.end;
  return { out: res, left: Math.max(0, lines.length - slot.length) };
}
