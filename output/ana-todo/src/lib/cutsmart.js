// AI ช่วยตัด (ทำในเครื่อง): หาช่วงเด็ดในวิดีโอจากความคม ความนิ่ง แสง สี และหาจังหวะเพลง
const N = 72;
const cache = new Map();
// อ่านวิดีโอเป็นภาพเล็ก ๆ ให้คะแนนทุก ~0.4 วินาที
export async function scan(m, onP) {
  if (cache.has(m.id)) return cache.get(m.id);
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(m.blob), formats: M.ALL_FORMATS });
  try {
    const tr = await input.getPrimaryVideoTrack(); if (!tr || !(await tr.canDecode())) throw new Error("nodec");
    const st = await tr.getFirstTimestamp(), len = m.dur, step = Math.max(0.4, len / 150), ts = []; for (let t = 0; t < len - 0.05; t += step) ts.push(t);
    const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true });
    const it = new M.CanvasSink(tr, { width: 160, poolSize: 2 }).canvasesAtTimestamps(ts.map((t) => st + t)), out = [];
    let prev = null, i = 0;
    for await (const f of it) {
      const t = ts[i++]; if (!f) continue;
      g.drawImage(f.canvas, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, y = new Float32Array(N * N); let mean = 0, col = 0;
      for (let k = 0; k < y.length; k++) { const r = d[k * 4], a = d[k * 4 + 1], b = d[k * 4 + 2]; y[k] = 0.3 * r + 0.59 * a + 0.11 * b; mean += y[k]; col += Math.max(r, a, b) - Math.min(r, a, b); }
      mean /= y.length; col /= y.length; let sh = 0, mo = 0;
      for (let q = 1; q < N - 1; q++) for (let p = 1; p < N - 1; p++) { const k = q * N + p; sh += Math.abs(4 * y[k] - y[k - 1] - y[k + 1] - y[k - N] - y[k + N]); }
      if (prev) { for (let k = 0; k < y.length; k++) mo += Math.abs(y[k] - prev[k]); mo /= y.length; }
      prev = y; out.push({ t, sh: sh / y.length, mean, col, mo }); if (onP && i % 5 === 0) onP(i / ts.length);
    }
    const med = (k) => { const a = out.map((x) => x[k]).sort((x, y) => x - y); return a[a.length >> 1] || 1; }, ms = med("sh") || 1;
    out.forEach((x, k) => {
      const light = x.mean < 28 || x.mean > 236 ? -1.2 : x.mean < 55 || x.mean > 215 ? -0.35 : 0;
      const move = k === 0 ? 0 : x.mo < 0.6 ? -0.25 : x.mo < 14 ? 0.35 : x.mo < 26 ? 0 : -0.7; // นิ่งสนิท = น่าเบื่อ · เคลื่อนพอดี = ดี · สั่นแรง/ตัดฉาก = เลี่ยง
      x.s = Math.min(1.6, x.sh / ms) + Math.min(0.5, x.col / 140) + light + move; const q = out[k - 1]; x.cut = x.mo > 45 || (!!q && Math.max(x.sh, q.sh) / Math.max(0.5, Math.min(x.sh, q.sh)) > 2.2); // เปลี่ยนฉากกลางช่วง
    });
    const r = { step, len, a: out }; cache.set(m.id, r); return r;
  } finally { input.dispose(); }
}
// ช่วงที่คะแนนดีที่สุด n ช่วง ไม่ทับกัน เรียงตามเวลา
export function best(r, dur, n = 1) {
  dur = Math.min(dur, r.len); const c = [];
  for (let t = 0; t <= r.len - dur + 0.01; t += r.step) {
    const w = r.a.filter((x) => x.t >= t - 0.01 && x.t < t + dur); if (!w.length) continue;
    const inner = w.filter((x) => x.cut && x.t > t + 0.2).length;
    c.push({ from: Math.round(Math.min(t, r.len - dur) * 10) / 10, s: w.reduce((s, x) => s + x.s, 0) / w.length + Math.min(...w.map((x) => x.s)) * 0.4 - inner * 0.8 - (t < 0.3 && r.len > dur * 2 ? 0.15 : 0) });
  }
  c.sort((x, y) => y.s - x.s); const out = [];
  for (const x of c) if (out.length < n && out.every((y) => Math.abs(y.from - x.from) >= dur)) out.push(x);
  return out.filter((x) => x.s >= out[0].s - 0.75); // ช่วงที่แย่กว่าช่วงดีสุดมาก ๆ ไม่เอา
}
export async function frameAt(m, t) {
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(m.blob), formats: M.ALL_FORMATS });
  try { const tr = await input.getPrimaryVideoTrack(), f = await new M.CanvasSink(tr, { width: 336 }).getCanvas((await tr.getFirstTimestamp()) + t); const c = f.canvas; return c.convertToBlob ? await c.convertToBlob({ type: "image/jpeg" }) : await new Promise((r) => c.toBlob(r, "image/jpeg")); }
  finally { input.dispose(); }
}

// จังหวะเพลง → { bpm, at: [วินาที…] } · หาไม่เจอชัด = null
export async function beats(file) {
  const sr = 11025, buf0 = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer()), len = Math.min(buf0.duration, 180);
  const off = new OfflineAudioContext(1, Math.ceil(len * sr), sr), s = off.createBufferSource(); s.buffer = buf0; s.connect(off.destination); s.start();
  const x = (await off.startRendering()).getChannelData(0), hop = 110, fps = sr / hop, n = Math.floor(x.length / hop), e = new Float32Array(n); let lp = 0;
  for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let k = i * hop; k < (i + 1) * hop; k++) { lp += 0.09 * (x[k] - lp); a += lp * lp; b += x[k] * x[k]; } e[i] = Math.log1p(4000 * a / hop) + 0.5 * Math.log1p(1000 * b / hop); }
  const o = new Float32Array(n); for (let i = 2; i < n; i++) o[i] = Math.max(0, e[i] - e[i - 2]);
  const avg = o.reduce((p, q) => p + q, 0) / n; if (avg < 1e-4) return null; for (let i = 0; i < n; i++) o[i] -= avg;
  let bl = 0, bs = -1, z = 0; for (let i = 0; i < n; i++) z += o[i] * o[i];
  for (let bpm = 70; bpm <= 165; bpm += 0.5) { const L = (60 / bpm) * fps; let c = 0; for (const h of [1, 2, 4]) { const lag = Math.round(L * h); let v = 0; for (let i = lag; i < n; i++) v += o[i] * o[i - lag]; c += v / h ** 0.5; } c *= 1 - Math.abs(Math.log2(bpm / 115)) * 0.12; if (c > bs) { bs = c; bl = L; } }
  if (bs / z < 0.18) return null;
  let ph = 0, pv = -1e9; for (let p = 0; p < bl; p++) { let v = 0; for (let t = p; t < n; t += bl) v += o[Math.round(t)] || 0; if (v > pv) { pv = v; ph = p; } }
  const T = bl / fps, at = []; for (let t = ph / fps; t < len; t += T) at.push(t);
  return { bpm: Math.round(60 / T), T, at, len: buf0.duration };
}
// ปรับความยาวแต่ละช่วงให้จุดตัดตกบนจังหวะ (ยาวใกล้เดิม)
export function toBeat(clips, b, maxOf) {
  const all = []; for (let k = 0; k < 40 && k * b.len < 600; k++) b.at.forEach((t) => all.push(t + k * b.len));
  let t = 0, want = 0;
  return clips.map((c) => {
    want += c.dur; const max = t + maxOf(c), opt = all.filter((x) => x > t + 0.55 && x <= max + 0.001);
    if (!opt.length) { const d = Math.min(c.dur, maxOf(c)); t += d; return { ...c, dur: d }; }
    const to = opt.reduce((p, x) => (Math.abs(x - want) < Math.abs(p - want) ? x : p)), dur = Math.round((to - t) * 1000) / 1000; t = to; return { ...c, dur };
  });
}
