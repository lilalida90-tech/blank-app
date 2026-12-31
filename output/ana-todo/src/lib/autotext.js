// วางตัวหนังสือบนรูปอัตโนมัติ 1080×1440 (3:4): ปก + หน้าใน · เลือกที่โล่งในรูปให้เอง ไม่ทับจุดเด่น
import { mk } from "./tone.js";
export const TW = 1080, TH = 1440;
const EN = '"Cormorant Garamond"', SF = '"Noto Serif Thai"', PR = '"Prompt"', HW = '"Charmonman"';
export const STYLES = [["mag", "นิตยสาร"], ["news", "หนังสือพิมพ์"], ["film", "ฉากหนัง"], ["post", "โปสการ์ด"], ["bold", "ตัวใหญ่ชัด"]];
export const styleFor = (tone) => ({ gold: "mag", magic: "mag", film: "news", clean: "bold", yum: "bold", green: "post", soft: "post", mono: "film" }[tone] || "mag");
export const textFonts = () => Promise.all([`600 80px ${EN}`, `italic 600 40px ${EN}`, `700 60px ${SF}`, `400 40px ${SF}`, `700 80px ${PR}`, `600 40px ${PR}`, `700 60px ${HW}`].map((f) => document.fonts.load(f, "กขabcABC").catch(() => {})));

// หาครอปที่เห็นจุดเด่น และดูว่าครึ่งบนหรือล่างโล่งกว่า
const N = 40;
export function scan(c) {
  const s = mk(N, N), g = s.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, L = new Float32Array(N * N), E = new Float32Array(N * N); let S = 1e-6, x = 0, y = 0;
  for (let i = 0; i < N * N; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i, e = Math.abs(L[k] - L[k + 1]) + Math.abs(L[k] - L[k + N]); E[k] = e; const w = e * e; S += w; x += w * i; y += w * j; }
  return { cx: x / S / N, cy: y / S / N, E, L };
}
const busy = (q, a, b) => { let s = 0, n = 0; for (let j = Math.max(0, Math.floor(a * N)); j < Math.min(N, b * N); j++) for (let i = 4; i < N - 4; i++) { s += q.E[j * N + i] + q.L[j * N + i] * 0.12; n++; } return s / Math.max(1, n); };
function photo(g, p, q, x, y, w, h) {
  const k = Math.max(w / p.width, h / p.height), dw = p.width * k, dh = p.height * k, f = (c, D, v) => Math.min(0, Math.max(v - D, v / 2 - c * D)), ox = f(q.cx * 0.6 + 0.2, dw, w), oy = f(q.cy * 0.6 + 0.2, dh, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.imageSmoothingQuality = "high"; g.drawImage(p, x + ox, y + oy, dw, dh); g.restore();
  return (t) => (t * h - oy) / dh; // สัดส่วนในกรอบ → สัดส่วนในรูปเดิม
}
// ชื่อไทย: ลองให้อยู่บรรทัดเดียวก่อน ชื่อจะได้ไม่ขาดครึ่ง
const one = (g, t, font, max, w) => { const a = fit(g, t, font, max, w, 1, max * 0.56); return a.ls.length === 1 && g.measureText(a.ls[0]).width <= w ? a : fit(g, t, font, max, w, 2, 44); };
const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
const words = (t) => (seg ? [...seg.segment(t)].map((x) => x.segment) : t.split(/(?<= )/));
// ตัดบรรทัดตามคำไทย แล้วย่อให้พอดี
function fit(g, text, font, max, w, lines = 2, min = 30) {
  for (let s = max; ; s -= 3) {
    g.font = font(s); const out = [""]; for (const x of words(text)) { const t = out[out.length - 1] + x; if (g.measureText(t.trim()).width > w && out[out.length - 1]) out.push(x); else out[out.length - 1] = t; }
    const ls = out.map((x) => x.trim()).filter(Boolean); if ((ls.length <= lines && ls.every((l) => g.measureText(l).width <= w)) || s <= min) return { s, ls: ls.slice(0, lines + 1) };
  }
}
const put = (g, f, x, y, lh) => { f.ls.forEach((l, i) => g.fillText(l, x, y + i * f.s * lh)); return y + (f.ls.length - 1) * f.s * lh; };
const spread = (g, t, cx, y, gap) => { const a = [...t], w = a.map((c) => g.measureText(c).width), W = w.reduce((p, q) => p + q, 0) + gap * (a.length - 1); let x = cx - W / 2; const al = g.textAlign; g.textAlign = "left"; a.forEach((c, i) => { g.fillText(c, x, y); x += w[i] + gap; }); g.textAlign = al; };
const shade = (g, y0, y1, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, `rgba(8,10,14,${a})`); q.addColorStop(0.55, `rgba(8,10,14,${a * 0.55})`); q.addColorStop(1, "rgba(8,10,14,0)"); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), TW, Math.abs(y1 - y0)); };
let grain = null;
function paper(g, col) { g.fillStyle = col; g.fillRect(0, 0, TW, TH); if (!grain) { grain = mk(200, 200); const q = grain.getContext("2d"), d = q.createImageData(200, 200); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 90; d.data[i + 1] = 70; d.data[i + 2] = 40; d.data[i + 3] = Math.random() * 20; } q.putImageData(d, 0, 0); } g.fillStyle = g.createPattern(grain, "repeat"); g.fillRect(0, 0, TW, TH); }

// o: { style, cover, no, total, place: { th, en, area } | null, cap: [ไทย, อังกฤษ], date }
export function compose(p, q, o, width = TW) {
  const c = mk(width, (width * TH) / TW), g = c.getContext("2d"); g.scale(width / TW, width / TW); g.textAlign = "center"; g.textBaseline = "alphabetic";
  const pl = o.place, th = pl ? pl.th : "วันที่ออกไปเดินเล่น", en = pl ? pl.en : "A DAY OUT", big = en || th, name = en || th, bigTh = !en, area = (pl && pl.area) || "", [ct, ce] = o.cap || ["", ""], soft = () => { g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 16 * (width / TW); g.shadowOffsetY = 2; }, none = () => { g.shadowColor = "transparent"; g.shadowBlur = 0; g.shadowOffsetY = 0; };
  const F = { en: (s) => `600 ${s}px ${EN}, ${SF}, serif`, it: (s) => `italic 600 ${s}px ${EN}, serif`, sf: (s) => `700 ${s}px ${SF}, serif`, st: (s) => `400 ${s}px ${SF}, serif`, pr: (s) => `700 ${s}px ${PR}, sans-serif`, ps: (s) => `600 ${s}px ${PR}, sans-serif`, hw: (s) => `700 ${s}px ${HW}, cursive` };
  const title = bigTh ? F.sf : F.en;
  if (o.style === "mag") {
    const m = photo(g, p, q, 0, 0, TW, TH), top = busy(q, m(0.04), m(0.4)) <= busy(q, m(0.6), m(0.97));
    if (o.cover) {
      shade(g, top ? 0 : TH, top ? 820 : TH - 820, 0.66); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2; g.strokeRect(44, 44, TW - 88, TH - 88);
      g.fillStyle = "#fff"; soft(); const lh = bigTh ? 1.36 : 0.92, f = bigTh ? one(g, big, title, 150, 900) : fit(g, big, title, 196, 900, 2, 60), h = f.ls.length * f.s * lh, tail = (bigTh ? 0 : 96) + (area ? 60 : 0); let y = top ? 130 + f.s * 0.78 : TH - 130 - h - tail + f.s * 0.8;
      y = put(g, f, TW / 2, y, lh); if (!bigTh && th) { const t = fit(g, th, F.sf, 66, 880, 1); y += 104; g.font = F.sf(t.s); put(g, t, TW / 2, y, 1.3); } if (area) { g.font = F.st(34); y += 66; g.fillText(area, TW / 2, y); }
      if (o.date) { g.font = F.en(38); spread(g, o.date, TW / 2, top ? TH - 84 : 112, 7); }
    } else {
      const A = ct ? 0.6 : 0.3; shade(g, TH, TH - 560, A); shade(g, 0, 240, 0.5); g.fillStyle = "#fff"; soft(); g.textAlign = "left"; g.font = F.en(40); g.textAlign = "right"; g.fillText(name.slice(0, 28), TW - 72, 104); g.textAlign = "left"; g.fillText(String(o.no).padStart(2, "0"), 72, 104);
      if (ct) { const f = one(g, ct, F.sf, 68, 900), y0 = TH - (ce ? 158 : 90) - (f.ls.length - 1) * f.s * 1.42; none(); g.fillStyle = "#e8c987"; g.fillRect(74, y0 - f.s * 1.5, 84, 5); g.fillStyle = "#fff"; soft(); g.font = F.sf(f.s); const y = put(g, f, 72, y0, 1.42); if (ce) { g.font = F.it(46); g.fillText(ce, 74, y + 76); } }
    }
  } else if (o.style === "news") {
    paper(g, "#eee3cb"); g.fillStyle = "#221c14"; g.strokeStyle = "#221c14";
    const mast = pl && en ? "The " + en.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()).replace(/ Road$/, "") + " Times" : "The Daily Walk", a = fit(g, mast, F.en, o.cover ? 128 : 74, 960, 1, 44);
    let y = o.cover ? 150 : 104; g.font = F.en(a.s); g.fillText(a.ls.join(" "), TW / 2, y); y += o.cover ? 40 : 28; g.lineWidth = 5; const ln = (v, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(56, v); g.lineTo(TW - 56, v); g.stroke(); }; ln(y, 5); ln(y + 9, 1.5);
    g.font = F.st(26); g.textAlign = "left"; g.fillText(area || "ฉบับเดินเล่น", 60, y + 50); g.textAlign = "right"; g.fillText(o.date || "ฉบับที่ " + o.no, TW - 60, y + 50); ln(y + 68, 1.5); y += 92; g.textAlign = "center";
    const hd = o.cover ? th || en : ct, f = hd ? one(g, hd, o.cover && !th ? F.en : F.sf, o.cover ? 118 : 72, 950) : null, sub = o.cover ? "เดินช้า ๆ แล้วเก็บเรื่องเล่ากลับบ้าน" : ce, tail = (f ? f.ls.length * f.s * 1.36 + 34 : 0) + (sub ? 64 : 0) + 56, ph = TH - y - tail;
    photo(g, p, q, 56, y, TW - 112, ph); g.lineWidth = 2; g.strokeRect(56, y, TW - 112, ph);
    if (f) { g.fillStyle = "#221c14"; g.font = (o.cover && !th ? F.en : F.sf)(f.s); const e = put(g, f, TW / 2, y + ph + f.s * 1.12 + 14, 1.36); if (sub) { g.font = o.cover ? F.st(36) : F.it(44); g.fillText(sub, TW / 2, e + 70); } }
  } else if (o.style === "film") {
    g.fillStyle = "#07080a"; g.fillRect(0, 0, TW, TH); photo(g, p, q, 0, 132, TW, TH - 264);
    if (o.cover) { g.fillStyle = "rgba(6,8,12,.42)"; g.fillRect(0, 132, TW, TH - 264); g.fillStyle = "#fff"; soft(); const lh = bigTh ? 1.36 : 0.95, f = bigTh ? one(g, big, title, 140, 900) : fit(g, big, title, 168, 900, 2, 60); let y = TH / 2 - (f.ls.length - 1) * f.s * 0.46; g.font = title(f.s); y = put(g, f, TW / 2, y, lh); if (!bigTh && th) { g.font = F.st(fit(g, th, F.st, 56, 880, 1).s); y += 96; g.fillText(th, TW / 2, y); } none(); g.font = F.en(36); g.fillStyle = "#cfcabd"; if (o.date) spread(g, o.date, TW / 2, TH - 54, 8); }
    else { shade(g, TH - 132, TH - 620, 0.6); if (ct) { soft(); g.fillStyle = "#ffe38a"; const f = one(g, ct, F.ps, 56, 940), y0 = TH - 132 - (ce ? 118 : 54) - (f.ls.length - 1) * f.s * 1.45; g.font = F.ps(f.s); const y = put(g, f, TW / 2, y0, 1.45); if (ce) { g.fillStyle = "#fff"; g.font = F.it(46); g.fillText(ce, TW / 2, y + 66); } none(); } g.fillStyle = "#8f8a7e"; g.font = bigTh ? F.st(28) : F.en(32); if (bigTh) g.fillText(name, TW / 2, 82); else spread(g, name, TW / 2, 82, 9); }
  } else if (o.style === "post") {
    paper(g, "#fbf6ea"); const ph = o.cover ? 1040 : ct ? 1130 : 1332; const m = photo(g, p, q, 54, 54, TW - 108, ph); void m; g.fillStyle = "#33402f"; const y0 = 54 + ph, tx = o.cover ? th || en : ct;
    if (tx) { const w = o.cover ? 700 : 940, f = fit(g, tx, F.hw, o.cover ? 100 : 74, w, o.cover ? 2 : 1), x = o.cover ? 70 : TW / 2; g.textAlign = o.cover ? "left" : "center"; g.font = F.hw(f.s); let y = put(g, f, x, y0 + (o.cover ? (f.ls.length > 1 ? 104 : 142) : 126), 1.25); g.font = o.cover ? F.st(32) : F.it(42); const s2 = o.cover ? area : ce; if (s2) { g.fillStyle = "#6d7762"; g.fillText(s2, x, y + 74); } }
    if (o.cover) { const x = 900, y = y0 + 142; g.save(); g.translate(x, y); g.rotate(-0.22); g.strokeStyle = g.fillStyle = "#a8473a"; g.globalAlpha = 0.85; g.lineWidth = 4; for (const r of [106, 92]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.textAlign = "center"; const s = fit(g, en || "TRAVEL", F.en, 38, 150, 3, 18); g.font = F.en(s.s); put(g, s, 0, -((s.ls.length - 1) * s.s) / 2 - (o.date ? 4 : -10), 1); if (o.date) { g.font = F.en(24); g.fillText(o.date, 0, 62); } g.restore(); }
  } else {
    const m = photo(g, p, q, 0, 0, TW, TH), top = o.cover && busy(q, m(0.04), m(0.36)) <= busy(q, m(0.62), m(0.95)), tx = o.cover ? th || en : ct, sub = o.cover ? [en && th ? en : "", area].filter(Boolean).join("  ·  ") : name;
    shade(g, top ? 0 : TH, top ? 700 : TH - 700, 0.58); if (tx) {
      const f = one(g, tx, F.pr, o.cover ? 168 : 82, 960), lh = 1.3, h = f.ls.length * f.s * lh, y = top ? 90 + f.s * 1.05 : TH - 190 - h + f.s * 1.05; g.lineJoin = "round"; g.font = F.pr(f.s); g.strokeStyle = "rgba(10,14,12,.55)"; g.lineWidth = f.s * 0.09; f.ls.forEach((l, i) => g.strokeText(l, TW / 2, y + i * f.s * lh)); g.fillStyle = "#fff"; put(g, f, TW / 2, y, lh);
      if (sub) { const s = fit(g, sub, F.ps, 38, 860, 1, 24), w = g.measureText(s.ls[0]).width + 70, by = top ? y + (f.ls.length - 1) * f.s * lh + 60 : TH - 150; g.fillStyle = "rgba(255,255,255,.94)"; g.beginPath(); g.roundRect(TW / 2 - w / 2, by, w, 76, 38); g.fill(); g.fillStyle = "#1f4f3d"; g.fillText(s.ls[0], TW / 2, by + 51); }
    }
  }
  return c;
}
// แคปชั่นโพสต์พร้อมแฮชแท็ก
export function postText(place, tone) {
  const t = place ? place.th || place.en : "", tag = (s) => "#" + s.replace(/ฯ|[^\p{L}\p{M}\p{N}]/gu, ""), en = place && place.en ? place.en.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()) : "", city = place && place.area ? place.area.split(" · ").pop() : "";
  const line = { gold: "เดินดูไฟไปเรื่อย ๆ จนลืมดูเวลา 🌃", magic: "เหมือนหลุดเข้าไปในเรื่องเล่า 🕯️", film: "วันธรรมดาที่อยากเก็บไว้ในฟิล์ม 🎞️", clean: "วันที่ฟ้าใส ใจก็ใสตาม ☀️", yum: "มาเดินเล่น แต่กลับไปอิ่มมาก 🍛", green: "มาหายใจให้ลึกกว่าทุกวัน 🌿", soft: "ใจฟูทั้งวันเลย 🌸", mono: "บางวันก็สวยแบบไม่ต้องมีสี 🖤" }[tone] || "";
  return (t ? "แวะมาเดินเล่นที่" + t + " 📍\n" : "ออกไปเดินเล่นมา\n") + line + "\n\n" + [...new Set([...(place ? [place.th, en, city].filter(Boolean).map(tag) : []), "#เที่ยวไทย", "#เดินเล่น"])].join(" ");
}
