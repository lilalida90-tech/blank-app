// AI ช่วยตัด (ทำในเครื่อง): หาช่วงเด็ดในวิดีโอจากความคม ความนิ่ง แสง สี และหาจังหวะเพลง
const N = 72;
const cache = new Map();
// ภาพย่อ 8×8 ไว้เทียบว่าช็อตไหนซ้ำกัน
const tiny = (d) => { const o = new Uint8Array(192), k = N / 8; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < k; j += 2) for (let i = 0; i < k; i += 2) { const p = ((y * k + j) * N + x * k + i) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; } const n = Math.ceil(k / 2) ** 2, q = (y * 8 + x) * 3; o[q] = r / n; o[q + 1] = g / n; o[q + 2] = b / n; } return o; };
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
      prev = y; out.push({ t, sh: sh / y.length, mean, col, mo, px: tiny(d) }); if (onP && i % 5 === 0) onP(i / ts.length);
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
export function toBeat(clips, b, maxOf, shift = 0) {
  const all = []; for (let k = 0; k < 40 && k * b.len < 600; k++) b.at.forEach((t) => { const x = t + k * b.len - shift; if (x >= 0) all.push(x); });
  let t = 0, want = 0;
  return clips.map((c) => {
    want += c.dur; const max = t + maxOf(c), opt = all.filter((x) => x > t + 0.55 && x <= max + 0.001);
    if (!opt.length) { const d = Math.min(c.dur, maxOf(c)); t += d; return { ...c, dur: d }; }
    const to = opt.reduce((p, x) => (Math.abs(x - want) < Math.abs(p - want) ? x : p)), dur = Math.round((to - t) * 1000) / 1000; t = to; return { ...c, dur };
  });
}

// ช่วงที่มีเสียงพูดในไฟล์ → [[เริ่ม, จบ]…] วินาที
export async function speech(blob) {
  const M = await import("mediabunny"), input = new M.Input({ source: new M.BlobSource(blob), formats: M.ALL_FORMATS }), e = []; let dur = 0;
  try {
    const tr = await input.getPrimaryAudioTrack(); if (!tr || !(await tr.canDecode())) throw new Error("noaud"); const vt = await input.getPrimaryVideoTrack(), st = vt ? await vt.getFirstTimestamp() : await tr.getFirstTimestamp(), sum = [], cnt = [];
    for await (const { buffer: q, timestamp: ts } of new M.AudioBufferSink(tr).buffers()) { const x = q.getChannelData(0), t0 = ts - st, step = q.sampleRate > 24000 ? 2 : 1; for (let i = 0; i < x.length; i += step) { const k = Math.floor((t0 + i / q.sampleRate) / 0.03); if (k < 0) continue; sum[k] = (sum[k] || 0) + x[i] * x[i]; cnt[k] = (cnt[k] || 0) + 1; } dur = t0 + q.duration; }
    for (let k = 0; k < sum.length; k++) e.push(cnt[k] ? Math.sqrt(sum[k] / cnt[k]) : 0);
  } finally { input.dispose(); }
  const so = e.slice().sort((p, q) => p - q), lo = so[Math.floor(so.length * 0.15)] || 0, hi = so[Math.floor(so.length * 0.92)] || 0, th = Math.max(0.006, lo + (hi - lo) * 0.18), out = []; let s = -1, q = 0;
  e.forEach((v, i) => { if (v > th) { if (s < 0) s = i; q = 0; } else if (s >= 0 && ++q > 9) { out.push([s * 0.03, (i - q) * 0.03]); s = -1; q = 0; } }); if (s >= 0) out.push([s * 0.03, dur]);
  return { dur, at: out.filter(([p, r]) => r - p > 0.15) };
}
// แบ่งบรรทัดคำบรรยายลงเวลา: ตามเสียงพูดถ้ามี ไม่งั้นแบ่งตามความยาวข้อความ
export function timeSubs(ls, len, segs) {
  const w = ls.map((l) => Math.max(4, l.replace(/\s/g, "").length)), W = w.reduce((a, b) => a + b, 0), r = (x) => Math.round(x * 100) / 100;
  if (!segs || !segs.length) { let t = 0; return ls.map((t0, i) => { const a = t; t += (len * w[i]) / W; return { a: r(a), b: r(t), t: t0 }; }); }
  const talk = segs.reduce((s, [a, b]) => s + b - a, 0), at = (p) => { let q = p * talk; for (const [a, b] of segs) { if (q <= b - a + 1e-6) return a + q; q -= b - a; } return segs[segs.length - 1][1]; };
  let c = 0; const st = ls.map((_, i) => { const a = at(c / W + (i ? 1e-4 : 0)); c += w[i]; const b = at(c / W); return [a, b]; });
  // จุดเริ่มบรรทัดดูดเข้าหาจุดเริ่มพูดที่ใกล้ที่สุด
  const s2 = st.map(([a]) => { const n = segs.map((q) => q[0]).reduce((p, q) => (Math.abs(q - a) < Math.abs(p - a) ? q : p)); return Math.abs(n - a) < 0.9 ? n : a; });
  for (let i = 1; i < s2.length; i++) if (s2[i] <= s2[i - 1] + 0.3) s2[i] = Math.max(st[i][0], s2[i - 1] + 0.3);
  return ls.map((t, i) => ({ a: r(s2[i]), b: r(Math.min(len, i < ls.length - 1 ? s2[i + 1] : Math.max(st[i][1] + 0.4, s2[i] + 1))), t }));
}

// ยืดช่วงนี้ไปได้ถึงวินาทีไหน ก่อนภาพแย่ลงหรือเปลี่ยนฉาก
function goodTo(r, from, d) { const w = r.a.filter((x) => x.t >= from - 0.01 && x.t < from + d), m = w.reduce((s, x) => s + x.s, 0) / (w.length || 1), b = r.a.find((x) => x.t >= from + d - 0.01 && (x.cut || x.s < m - 0.5)); return b ? Math.max(from + d, b.t - r.step * 0.5) : r.len; }
// ตัดอัตโนมัติ: src = [{ m, c }] ตามลำดับ (c = ช่วงเดิม) → [{ m, from, dur, c, first }] ยาวรวมใกล้ len วินาที
const SEG = [2.6, 1.8, 2.2, 1.6], r1 = (x) => Math.round(x * 10) / 10;
export async function autoPlan(src, len, onP, pace = 2.4) {
  const vs = src.filter((x) => x.m.kind === "video"), im = src.length - vs.length, imD = im ? Math.max(1.2, Math.min(2.2, (len * 0.6) / im)) : 0;
  const room = Math.max(vs.length * 1.2, len - im * imD), all = vs.reduce((s, x) => s + x.m.dur, 0), avg = Math.max(Math.min(1.2, pace), Math.min(pace, room / vs.length)), K = Math.max(vs.length, Math.round(room / avg)), got = new Map(); let bad = 0;
  for (const [i, x] of vs.entries()) {
    if (onP) onP(i + 1, vs.length);
    const n = Math.max(1, Math.min(Math.floor(x.m.dur / avg) || 1, Math.round((K * x.m.dur) / all))), d = r1(Math.min(x.m.dur, avg));
    try { const sc = await scan(x.m); got.set(x, best(sc, d, n).map((q) => ({ m: x.m, c: x.c, from: q.from, dur: d, s: q.s, ok: goodTo(sc, q.from, d) }))); } catch (e) { bad++; got.set(x, [{ m: x.m, c: x.c, from: (x.c && x.c.from) || 0, dur: d, s: 0 }]); }
  }
  // ยาวเกิน: เอาช่วงคะแนนต่ำสุดออก แต่ทุกวิดีโอเหลืออย่างน้อยหนึ่งช่วง
  const sum = () => [...got.values()].flat().reduce((s, q) => s + q.dur, 0);
  while (sum() > room + avg * 0.6) { let w = null; got.forEach((a) => { if (a.length > 1) a.forEach((q) => { if (!w || q.s < w[1].s) w = [a, q]; }); }); if (!w) break; w[0].splice(w[0].indexOf(w[1]), 1); }
  got.forEach((a) => a.sort((p, q) => p.from - q.from));
  const out = src.flatMap((x) => (got.has(x) ? got.get(x).map((q, i) => ({ ...q, first: !i })) : [{ m: x.m, c: x.c, from: 0, dur: r1(imD), first: true }]));
  // ช่วงที่ต่อกันพอดีในวิดีโอเดียวกัน = ช็อตเดียว ไม่ต้องตัด
  for (let i = out.length - 1; i > 0; i--) { const p = out[i - 1], q = out[i]; if (p.m === q.m && q.m.kind === "video" && q.from - p.from - p.dur < 0.15 && p.dur + q.dur <= (pace < 2 ? 2.4 : 5)) { p.dur = r1(q.from + q.dur - p.from); p.ok = q.ok; p.long = p.dur; out.splice(i, 1); } }
  // สลับจังหวะสั้นยาวให้ไม่น่าเบื่อ แล้วยืดถ้ายังสั้นกว่าที่ขอ (ไม่ทับช่วงถัดไปของวิดีโอเดียวกัน)
  const k0 = SEG.reduce((a, b) => a + b, 0) / 4, cap = (q, i) => { const nx = out.slice(i + 1).find((y) => y.m === q.m); return Math.min(nx ? nx.from : q.m.dur, q.ok || q.from + q.dur) - q.from; };
  out.forEach((q, i) => { if (q.m.kind === "video") q.dur = r1(Math.max(0.8, Math.min(cap(q, i), q.long || (avg * SEG[i % 4]) / k0))); });
  for (let n = 0; n < 6; n++) { const t = out.reduce((s, q) => s + q.dur, 0), can = out.filter((q, i) => q.m.kind === "video" && q.dur < Math.min(5, cap(q, i)) - 0.05); if (t >= len - 0.3 || !can.length) break; const add = (len - t) / can.length; can.forEach((q) => { q.dur = r1(Math.min(5, cap(q, out.indexOf(q)), q.dur + add)); }); }
  return { out, bad };
}
// คลิปพูด: เก็บเฉพาะช่วงที่มีเสียงพูด ตัดช่วงเงียบออก · null = ไม่มีช่วงเงียบให้ตัด
export async function talkPlan(m, from = 0, to = m.dur) {
  const r = await speech(m.blob), out = [];
  for (const [a, b] of r.at) { const p = Math.max(from, a - 0.12), q = Math.min(to, b + 0.22); if (q - p < 0.35) continue; const l = out[out.length - 1]; if (l && p - l[1] < 0.35) l[1] = q; else out.push([p, q]); }
  const keep = out.reduce((s, [a, b]) => s + b - a, 0); if (!out.length || keep > (to - from) * 0.94) return null;
  return out.map(([a, b]) => ({ from: r1(a), dur: Math.max(0.5, r1(Math.min(b, m.dur) - r1(a))) }));
}

// ---------- คัดช็อตที่ไม่จำเป็นออก ----------
async function still(m) { if (cache.has("i" + m.id)) return cache.get("i" + m.id); const { loadImage } = await import("./cutlib.js"), im = await loadImage(m.thumb), c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, y = new Float32Array(N * N); let mean = 0, col = 0, sh = 0; for (let k = 0; k < y.length; k++) { const [r, a, b] = [d[k * 4], d[k * 4 + 1], d[k * 4 + 2]]; y[k] = 0.3 * r + 0.59 * a + 0.11 * b; mean += y[k]; col += Math.max(r, a, b) - Math.min(r, a, b); } for (let q = 1; q < N - 1; q++) for (let p = 1; p < N - 1; p++) { const k = q * N + p; sh += Math.abs(4 * y[k] - y[k - 1] - y[k + 1] - y[k - N] - y[k + N]); } const r = { sh: sh / y.length, mean: mean / y.length, col: col / y.length, mo: 5, px: tiny(d) }; cache.set("i" + m.id, r); return r; }
const gap = (a, b) => { let s = 0; for (let i = 0; i < 192; i++) s += Math.abs(a[i] - b[i]); return s / 192; };
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
// → { keep: [ช่วง], out: [{ c, i, why: dup | weak | time }] } · ช็อตที่มีข้อความ รูปลอย และช็อตสลับเร็ว ไม่แตะ
export async function tidy(clips, map, len, onP, fill) {
  const X = [];
  for (const [i, c] of clips.entries()) {
    if (onP) onP(i + 1, clips.length); const m = map.get(c.m), x = { c, i, m, safe: !!(c.text || c.sub || (c.items || []).length || c.lay || c.dur < 0.6) };
    try { if (m.kind === "video") { const r = await scan(m), w = r.a.filter((q) => q.t >= c.from - 0.05 && q.t < c.from + c.dur), a = w.length ? w : [r.a.reduce((p, q) => (Math.abs(q.t - c.from) < Math.abs(p.t - c.from) ? q : p))], av = (k) => a.reduce((s, q) => s + q[k], 0) / a.length; x.f = { sh: av("sh"), mean: av("mean"), col: av("col"), mo: av("mo"), px: a[a.length >> 1].px }; } else x.f = await still(m); } catch (e) { x.f = null; }
    X.push(x);
  }
  const ok = X.filter((x) => x.f), sh = ok.map((x) => x.f.sh).sort((a, b) => a - b), med = sh[sh.length >> 1] || 1;
  ok.forEach((x) => { const f = x.f, dark = f.mean < 30 || f.mean > 236; x.s = Math.max(-1.6, Math.min(0.7, Math.log2(Math.max(0.05, f.sh / med)) * 0.7)) + Math.min(0.4, f.col / 200) + (dark ? -1.5 : f.mean < 52 || f.mean > 215 ? -0.3 : 0) + (f.mo < 0.5 ? -0.15 : f.mo > 28 ? -0.8 : f.mo > 18 ? -0.25 : 0.15); x.bad = dark || x.s < -0.75; });
  const out = []; let live = X.slice(); const drop = (x, why) => { live = live.filter((y) => y !== x); out.push({ c: x.c, i: x.i, why }); }, sum = () => live.reduce((s, x) => s + x.c.dur, 0), MIN = 3;
  for (const x of ok.filter((q) => q.bad && !q.safe).sort((a, b) => a.s - b.s)) if (live.length > MIN) drop(x, "weak");
  const same = (a, b) => { const g = gap(a.f.px, b.f.px); return a.m === b.m ? g < 17 : g < 11 || (g < 26 && a.m.emb && b.m.emb && cos(a.m.emb, b.m.emb) > 0.93); };
  for (const x of live.filter((q) => q.f).sort((a, b) => (b.safe - a.safe) || b.s - a.s)) { if (!live.includes(x)) continue; for (const y of live.filter((q) => q !== x && q.f && !q.safe && (q.s < x.s || x.safe))) if (live.length > MIN && same(x, y)) drop(y, "dup"); }
  if (len) while (sum() > len * 1.06 && live.length > MIN) {
    // เกินเวลา: เอาช็อตที่อ่อนและคล้ายเพื่อนที่สุดออกก่อน
    let w = null; for (const x of live) { if (x.safe) continue; const nb = live.filter((y) => y !== x && y.f).map((y) => (x.f ? gap(x.f.px, y.f.px) : 0)), v = (x.f ? x.s : -1) + 0.6 * Math.min(1, (nb.length ? Math.min(...nb) : 40) / 45) + (x === live[0] ? 0.4 : 0); if (!w || v < w[1]) w = [x, v]; } if (!w) break; drop(w[0], "time");
  }
  // ขอความยาวไว้แต่สั้นไป: เอาช็อตซ้ำที่ดีสุดกลับมาเติม
  if (len && fill) for (const x of ok.filter((q) => !live.includes(q) && !q.bad).sort((a, b) => b.s - a.s)) { if (sum() >= len * 0.93) break; if (sum() + x.c.dur > len * 1.08) continue; live = X.filter((y) => y === x || live.includes(y)); out.splice(out.findIndex((q) => q.c === x.c), 1); }
  return { keep: live.map((x) => x.c), out: out.sort((a, b) => a.i - b.i) };
}
