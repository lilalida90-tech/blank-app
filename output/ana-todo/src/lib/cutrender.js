// วาดเฟรมและส่งออกคลิป (ใช้ตัววาดเดียวกันทั้งตัวอย่างและไฟล์จริง)
export const RATIOS = { "9:16": [1080, 1920], "3:4": [1080, 1440], "1:1": [1080, 1080], "16:9": [1920, 1080] };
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
function caption(g, W, H, text, pos) {
  const u = Math.min(W, H), fs = Math.round(u * 0.066), lh = fs * 1.45;
  g.save();
  g.font = `700 ${fs}px Prompt, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  const ls = lines(g, text, W * 0.84), h = ls.length * lh;
  const y0 = (pos === "top" ? H * 0.14 : pos === "mid" ? (H - h) / 2 : H * 0.8 - h) + lh / 2;
  g.strokeStyle = "rgba(0,0,0,.85)"; g.lineWidth = fs * 0.2; g.fillStyle = "#fff";
  ls.forEach((l, i) => { g.strokeText(l, W / 2, y0 + i * lh); g.fillText(l, W / 2, y0 + i * lh); });
  g.restore();
}
// แบบ "ข้อคิด": ไทยตัวบางมีหัวสีขาว + อังกฤษสีครีมทองตัวเล็กใต้กัน บนเงาไล่สี
const QTH = '"Noto Serif Thai", "Cormorant Garamond", serif', QEN = '"Cormorant Garamond", "Noto Serif Thai", serif';
function quote(g, W, H, text, sub, pos) {
  const u = Math.min(W, H), a = Math.round(u * 0.05), b = Math.round(u * 0.042), la = a * 1.6, lb = b * 1.3, al = g.globalAlpha;
  g.save(); g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `400 ${a}px ${QTH}`; const th = text ? lines(g, text, W * 0.84) : [];
  g.font = `600 ${b}px ${QEN}`; const en = sub ? lines(g, sub, W * 0.8) : [];
  const h = th.length * la + en.length * lb, y = pos === "top" ? H * 0.14 : pos === "mid" ? (H - h) / 2 : H * 0.82 - h;
  const top = Math.max(0, y - u * 0.25), bot = pos === "low" ? H : Math.min(H, y + h + u * 0.25), gr = g.createLinearGradient(0, top, 0, bot);
  gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.45, "rgba(0,0,0,.42)"); gr.addColorStop(1, pos === "low" ? "rgba(0,0,0,.6)" : "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, top, W, bot - top);
  g.shadowColor = "rgba(0,0,0,.75)"; g.shadowBlur = a * 0.3; g.shadowOffsetY = a * 0.04; g.globalAlpha = al;
  g.font = `400 ${a}px ${QTH}`; g.fillStyle = "#fff"; th.forEach((l, i) => g.fillText(l, W / 2, y + la * (i + 0.5)));
  g.font = `600 ${b}px ${QEN}`; g.fillStyle = "#ecdcae"; en.forEach((l, i) => g.fillText(l, W / 2, y + th.length * la + lb * (i + 0.5)));
  g.restore();
}
const size = (s) => [s.naturalWidth || s.videoWidth || s.width, s.naturalHeight || s.videoHeight || s.height];
// src = รูป/วิดีโอ/แคนวาส · over = มีมที่แปะทับ · prev = ภาพสุดท้ายของช่วงก่อน (เฟด)
export function drawFrame(g, W, H, { src, over, c, l, o, prev }) {
  g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const f = o.fade && prev && l < FADE ? l / FADE : 1;
  if (f < 1) { g.drawImage(prev, 0, 0, W, H); g.globalAlpha = f; }
  if (src) {
    const [w, h] = size(src);
    if (w && h) {
      const cover = Math.max(W / w, H / h);
      if (o.fit === "all") {
        // เห็นทั้งรูป: พื้นหลังเป็นรูปเดียวกันย่อแล้วขยาย ให้ดูเบลอ (ใช้ได้ทุกเบราว์เซอร์)
        const b = drawFrame.b || (drawFrame.b = document.createElement("canvas")); b.width = 24; b.height = Math.max(2, Math.round((24 * H) / W));
        const k = Math.max(b.width / w, b.height / h); b.getContext("2d").drawImage(src, (b.width - w * k) / 2, (b.height - h * k) / 2, w * k, h * k);
        g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, W, H);
        const a = g.globalAlpha; g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 0, W, H); g.globalAlpha = a;
        const m = Math.min(W / w, H / h); g.drawImage(src, (W - w * m) / 2, (H - h * m) / 2, w * m, h * m);
      } else {
        const z = o.move && c.kind === "image" ? 1 + 0.08 * (l / c.dur) : 1, k = cover * z;
        g.drawImage(src, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
      }
    }
  }
  if (over) {
    const [w, h] = size(over), s = Math.min((W * 0.42) / w, (H * 0.3) / h), ow = w * s, oh = h * s, p = Math.min(W, H) * 0.06, pos = c.opos || "tr";
    g.drawImage(over, pos[1] === "l" ? p : W - ow - p, pos[0] === "t" ? H * 0.12 : H * 0.6 - oh / 2, ow, oh);
  }
  if (o.look === "quote") { if (c.text || c.sub) quote(g, W, H, c.text, c.sub, o.cap); }
  else if (c.text) caption(g, W, H, c.text, o.cap);
  g.globalAlpha = 1;
}
export async function capFont(text) { try { const s = (text || "") + "กA"; await Promise.all([document.fonts.load("700 60px Prompt", s), document.fonts.load('400 60px "Noto Serif Thai"', s), document.fonts.load('600 60px "Cormorant Garamond"', s)]); } catch (e) { /* ใช้ฟอนต์เครื่อง */ } }

async function mixAudio(clips, media, o, music) {
  const len = total(clips), sr = 48000, off = new OfflineAudioContext(2, Math.ceil(len * sr), sr);
  let used = false, t = 0, miss = false;
  const play = (buf, when, from, dur, vol, loop) => {
    const s = off.createBufferSource(), g = off.createGain(); s.buffer = buf; s.loop = !!loop; g.gain.value = vol;
    if (loop) { g.gain.setValueAtTime(vol, Math.max(0, len - 1)); g.gain.linearRampToValueAtTime(0, len); }
    s.connect(g).connect(off.destination); if (loop) { s.start(when); s.stop(when + dur); } else s.start(when, from, dur); used = true;
  };
  const cache = {};
  for (const c of clips) {
    if (c.kind === "video" && o.sound > 0) {
      const m = media.get(c.m);
      try { if (!(c.m in cache)) cache[c.m] = await off.decodeAudioData(await m.blob.arrayBuffer()); play(cache[c.m], t, c.from || 0, c.dur, o.sound); }
      catch (e) { cache[c.m] = null; /* วิดีโอไม่มีเสียง */ }
    }
    t += c.dur;
  }
  if (music && o.music > 0) { try { play(await off.decodeAudioData(await music.arrayBuffer()), 0, 0, len, o.music, true); } catch (e) { miss = true; } }
  return { buf: used ? await off.startRendering() : null, miss };
}

export async function exportClip({ clips, media, o, music, getImage, onP, signal }) {
  const M = await import("mediabunny");
  let [W, H] = RATIOS[o.ratio]; if (o.small) { W = Math.round((W * 2) / 3 / 2) * 2; H = Math.round((H * 2) / 3 / 2) * 2; }
  const bitrate = o.small ? 4e6 : 8e6;
  const vc = typeof VideoEncoder === "undefined" ? null : await M.getFirstEncodableVideoCodec(["avc", "vp9", "vp8"], { width: W, height: H, bitrate });
  if (!vc) throw new Error("noenc");
  await capFont(clips.map((c) => c.text + (c.sub || "")).join(""));
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
  const prev = document.createElement("canvas"); prev.width = W; prev.height = H; const pg = prev.getContext("2d");
  const { buf, miss } = await mixAudio(clips, media, o, music);
  const mp4 = vc === "avc";
  // เบราว์เซอร์ที่ไม่มีตัวเข้ารหัส AAC: โหลดตัวเสริม เพราะแอปตัดต่อส่วนใหญ่ต้องการเสียง AAC ใน MP4
  if (buf && mp4 && !(await M.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }))) { try { (await import("@mediabunny/aac-encoder")).registerAacEncoder(); } catch (e) { /* ใช้ opus แทน */ } }
  const ac = buf ? await M.getFirstEncodableAudioCodec(mp4 ? ["aac", "opus"] : ["opus"], { numberOfChannels: 2, sampleRate: 48000, bitrate: 128e3 }) : null;
  const target = new M.BufferTarget();
  const out = new M.Output({ format: mp4 ? new M.Mp4OutputFormat({ fastStart: "in-memory" }) : new M.WebMOutputFormat(), target });
  const vs = new M.CanvasSource(cv, { codec: vc, bitrate, keyFrameInterval: 2 }); out.addVideoTrack(vs, { frameRate: FPS });
  const as = ac ? new M.AudioBufferSource({ codec: ac, bitrate: 128e3 }) : null; if (as) out.addAudioTrack(as);
  await out.start();
  try {
    if (as) { await as.add(buf); as.close(); }
    const N = Math.round(total(clips) * FPS); let k = 0, a = 0, first = true;
    for (const c of clips) {
      const m = media.get(c.m), over = c.over && media.get(c.over) ? await getImage(c.over) : null;
      const end = Math.min(N, Math.round((a + c.dur) * FPS)), ts = [];
      for (let i = k; i < end; i++) ts.push(i / FPS - a);
      let input = null, it = null, img = null, lastV = null;
      if (c.kind === "video") {
        input = new M.Input({ source: new M.BlobSource(m.blob), formats: M.ALL_FORMATS });
        const tr = await input.getPrimaryVideoTrack();
        if (!tr || !(await tr.canDecode())) throw new Error("nodec:" + m.name);
        const st = await tr.getFirstTimestamp();
        it = new M.CanvasSink(tr, { poolSize: 2 }).canvasesAtTimestamps(ts.map((x) => st + (c.from || 0) + Math.max(0, x)));
      } else img = await getImage(c.m);
      for (const l of ts) {
        if (signal.aborted) throw new Error("stop");
        if (it) { const r = await it.next(); if (r.value) lastV = r.value.canvas; }
        drawFrame(g, W, H, { src: it ? lastV : img, over, c, l: Math.max(0, l), o, prev: first ? null : prev });
        await vs.add(k / FPS, 1 / FPS); k++;
        if (k % 8 === 0) { onP(k / N); await new Promise((r) => setTimeout(r)); }
      }
      if (it) await it.return();
      if (input && input.dispose) input.dispose();
      pg.drawImage(cv, 0, 0); first = false; a += c.dur;
    }
    vs.close(); await out.finalize();
  } catch (e) { try { await out.cancel(); } catch (x) { /* ปิดแล้ว */ } throw e; }
  const type = mp4 ? "video/mp4" : "video/webm";
  return { blob: new Blob([target.buffer], { type }), ext: mp4 ? "mp4" : "webm", noAudio: (!!buf && !ac) || miss, W, H };
}
