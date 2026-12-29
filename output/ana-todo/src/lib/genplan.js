// อ่านคำสั่งที่พิมพ์ (ทำในเครื่อง ไม่ส่งออก) และแผนตัดต่อที่ได้จาก Claude
import { FILTERS, EFFECTS, TRANS, RATIOS } from "./cutrender.js";
import { frameAt } from "./cutsmart.js";
import { loadImage } from "./cutlib.js";
const num = (s) => s.replace(/[๐-๙]/g, (c) => "๐๑๒๓๔๕๖๗๘๙".indexOf(c));
const no = (t, w) => new RegExp("(?:ไม่ต้อง|ไม่เอา|ไม่ใส่|อย่า)[^\\s,.]{0,14}(?:" + w + ")").test(t);
const STYLE = [
  ["calm", "ฮีลใจ|ฮีล|ละมุน|อบอุ่น|ผ่อนคลาย|สงบ|เหงา|นุ่ม|ข้อคิด", "โทนละมุนฮีลใจ", { fl: "soft", tr: "fade", pace: 3.4, look: "quote" }],
  ["fun", "สนุก|สดใส|มันส์|ร่าเริง|ตลก|กวน", "โทนสนุก", { fl: "nature", tr: "zoom", pace: 1.5, look: "bold" }],
  ["film", "ฟิล์ม|วินเทจ|ย้อนยุค|เรโทร", "โทนฟิล์มเก่า", { fl: "film", fx: "grain", tr: "fade", look: "quote" }],
  ["dark", "ดราม่า|ลึกลับ|ดาร์ก|เท่(?![่-๋าๆกั])|เข้ม(?!แข็ง)", "โทนเข้มดราม่า", { fl: "forest", fx: "dark", tr: "flash", look: "bold" }],
  ["mono", "ขาวดำ", "ขาวดำ", { fl: "mono" }], ["sun", "แดด|โทนอุ่น|ซันเซ็ต|พระอาทิตย์", "แดดอุ่น", { fl: "sun" }], ["sea", "ทะเล|โทนเย็น", "โทนทะเล", { fl: "sea" }], ["nature", "ธรรมชาติ|ป่า|ภูเขา|สีเขียว", "โทนธรรมชาติ", { fl: "nature" }],
  ["fx1", "หิ่งห้อย", "หิ่งห้อย", { fx: "firefly" }], ["fx2", "หิมะ", "หิมะ", { fx: "snow" }], ["fx3", "ฝน", "ฝน", { fx: "rain" }], ["fx4", "แสงรั่ว", "แสงรั่ว", { fx: "leak" }], ["fx5", "โบเก้", "แสงโบเก้", { fx: "bokeh" }],
  ["fast", "เร็ว(?! ?ๆ ?นี้)|สปีด|ไว(?!้)|กระชับ", "ตัดเร็ว", { pace: 1.3 }], ["slow", "(?<!เ)ช้า|เนิบ|ค่อย ๆ|ค่อยๆ", "ตัดช้า", { pace: 3.6 }]
];
// → { len (0 = ไม่จำกัด, null = ไม่ได้บอก), talk, beat, ratio, o, seen: [คำที่เข้าใจ] }
export function understand(raw) {
  const t = num(String(raw || "").toLowerCase()), r = { len: null, talk: false, beat: true, ratio: "", set: {}, seen: [], wall: false };
  let m;
  if (/ไม่(?:ต้อง)?จำกัดเวลา|ไม่จำกัดความยาว/.test(t)) { r.len = 0; r.seen.push(["ไม่จำกัดเวลา"]); }
  else if (/ครึ่งนาที/.test(t)) r.len = 30;
  else if ((m = t.match(/(\d+(?:\.\d+)?)\s*นาที/))) r.len = m[1] * 60;
  else if ((m = t.match(/(\d+)\s*(?:วิ(?!ด)|sec|s\b)/))) r.len = +m[1];
  if (r.len) { r.len = Math.min(180, Math.max(5, Math.round(r.len))); r.seen.push(["ยาวราว {a} วินาที", { a: r.len }]); }
  for (const [, w, l, v] of STYLE) if (new RegExp(w).test(t) && !no(t, w)) { r.set = { ...r.set, ...v }; r.seen.push([l]); }
  if (/รูปลอย|ภาพลอย|recap|รีแคป/.test(t) && !no(t, "ลอย")) { r.wall = true; r.seen.push(["แบบรูปลอย"]); }
  if (/ช่วงเงียบ|เดดแอร์|dead ?air|ตอนเงียบ/.test(t) && !no(t, "เงียบ")) { r.talk = true; r.seen.push(["ตัดช่วงเงียบ"]); }
  if (no(t, "จังหวะ")) { r.beat = false; r.seen.push(["ไม่ต้องตรงจังหวะเพลง"]); }
  if (/แนวนอน|16:9|ยูทูบ|youtube/.test(t)) { r.ratio = "16:9"; r.seen.push(["แนวนอน"]); } else if (/จัตุรัส|1:1/.test(t)) { r.ratio = "1:1"; r.seen.push(["จัตุรัส"]); } else if (/แนวตั้ง|9:16|tiktok|ติ๊กต็อก|reels?/.test(t)) { r.ratio = "9:16"; r.seen.push(["แนวตั้ง"]); }
  return r;
}
// "ใช้ตอนไหน" ของแต่ละรูป → ตำแหน่ง 0..1 | { t: วินาที } | null
export function placeOf(s) { const t = num(String(s || "")), m = t.match(/(\d+(?:\.\d+)?)\s*วิ(?!ด)/) || t.match(/วินาทีที่\s*(\d+)/); if (m) return { t: +m[1] }; return /ท้าย|จบ|ปิด|สุดท้าย/.test(t) ? 1 : /กลาง/.test(t) ? 0.5 : /ต้น|แรก|เปิด|ปก|เริ่ม/.test(t) ? 0 : null; }
// วางรูปแทรกในช็อตวิดีโอ
export function weave(vid, imgs) {
  const out = vid.slice(), free = imgs.filter((x) => x.at === null), len = (a) => a.reduce((s, x) => s + x.dur, 0);
  if (!vid.length) return [...imgs].sort((a, b) => (typeof a.at === "number" ? a.at : 0.5) - (typeof b.at === "number" ? b.at : 0.5)).map((x) => x.q);
  free.forEach((x, i) => { x.k = Math.round(((i + 1) * vid.length) / (free.length + 1)); }); for (let i = free.length - 1; i >= 0; i--) out.splice(Math.max(1, free[i].k), 0, free[i].q);
  imgs.filter((x) => x.at && x.at.t !== undefined).forEach((x) => { let s = 0, k = 0; while (k < out.length && s + out[k].dur / 2 < x.at.t) s += out[k++].dur; out.splice(k, 0, x.q); });
  imgs.filter((x) => x.at === 0.5).forEach((x) => { const half = len(out) / 2; let s = 0, k = 0; while (k < out.length && s < half) s += out[k++].dur; out.splice(k, 0, x.q); });
  return [...imgs.filter((x) => x.at === 0).map((x) => x.q), ...out, ...imgs.filter((x) => x.at === 1).map((x) => x.q)];
}
// กระจายข้อความลงช็อต เว้นระยะเท่า ๆ กัน
export function spread(clips, ls) { const n = Math.min(ls.length, clips.length), out = clips.map((c) => ({ ...c, text: "", sub: "" })); for (let i = 0; i < n; i++) { const [a, ...b] = ls[i].split("|"); Object.assign(out[Math.floor((i * clips.length) / n)], { text: a.trim(), sub: b.join("|").trim() }); } return { out, left: ls.length - n }; }

// แบบรูปลอย: กำแพงรูปในความมืด → รูปเอกพุ่งเต็มจอ → สลับเร็ว → ภาพจบ · T = ความยาวหนึ่งจังหวะ ph = จังหวะแรก
export function recap(ms, { notes, len, T, ph = 0, lines }) {
  const im = (a) => a.find((m) => m.kind === "image") || a[0], pick = (re) => ms.find((m) => re.test(notes[m.id] || "")), r3 = (x) => Math.round(x * 1000) / 1000;
  const base = pick(/ฉากหลัง|พื้นหลัง|ต้น|แรก|เปิด/) || im(ms), left = ms.filter((m) => m !== base), end = pick(/ท้าย|จบ|ปิด|สุดท้าย/) || im(left.slice().reverse()) || base, mid = left.filter((m) => m !== end), hero = im(mid) || end;
  let fly = mid.filter((m) => m !== hero); if (!fly.length) fly = left.length ? left : ms;
  const n = fly.length, want = n < 8 ? 0.28 : n < 18 ? 0.2 : 0.14, q = T ? T / Math.max(1, Math.round(T / want)) : want, hold = T ? Math.max(1, Math.round(1.6 / T)) * T : 1.6;
  let k = Math.max(6, Math.min(36, Math.max(n, Math.min(n * 2, Math.round(3.4 / q))))); if (len) k = Math.max(4, Math.min(k, Math.round((len * 0.4) / q)));
  let wall = len ? Math.min(12, Math.max(3.2, len - k * q - hold)) : 6.5; if (T) wall = Math.max(1, Math.round((wall - ph) / T)) * T + ph;
  // เวลาสะสมปัดทีละจุดตัด จะได้ไม่เลื่อนจากจังหวะ
  const out = [{ m: base, dur: r3(wall), ex: [...fly.slice(0, 39).map((m) => m.id), hero.id], text: lines.length > 1 ? lines[0] : "" }]; let t = r3(wall);
  for (let i = 0; i < k; i++) { const to = r3(wall + (i + 1) * q); out.push({ m: fly[i % n], from: fly[i % n].kind === "video" ? Math.max(0, Math.round(fly[i % n].dur * 4) / 10 - 0.2) : 0, dur: r3(to - t), fx: "punch" }); t = to; }
  out.push({ m: end, from: 0, dur: r3(end.kind === "video" ? Math.min(hold, end.dur) : hold), text: lines.length ? lines[lines.length > 1 ? 1 : 0] : "" }); return out;
}

// ---------- ส่งให้ Claude ช่วยคิด: รูปตารางภาพ + คำสั่ง (ผู้ใช้เป็นคนส่งเอง) ----------
const LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", keys = (list) => list.map((a) => a[0]).join(", ");
export async function makeSheet(ms, onP, max = 9) {
  const per = Math.max(2, Math.min(max, Math.floor(54 / ms.length))), cellsOf = []; for (const [i, m] of ms.entries()) { const n = m.kind === "video" ? Math.max(2, Math.min(per, Math.ceil(m.dur / 1.5))) : 1; for (let k = 0; k < n; k++) cellsOf.push([i, m, m.kind === "video" ? Math.round(((k + 0.5) * m.dur * 10) / n) / 10 : 0]); }
  const C = 6, w = 210, h = 290, c = document.createElement("canvas"); c.width = C * w; c.height = Math.ceil(cellsOf.length / C) * h; const g = c.getContext("2d"); g.fillStyle = "#111"; g.fillRect(0, 0, c.width, c.height); g.font = "700 24px sans-serif"; g.textBaseline = "top";
  for (const [n, [i, m, t]] of cellsOf.entries()) {
    if (onP) onP(n + 1, cellsOf.length); let im = null; try { im = await loadImage(m.kind === "video" ? await frameAt(m, t) : m.thumb); } catch (e) { try { im = await loadImage(m.thumb); } catch (x) { im = null; } }
    const x = (n % C) * w, y = Math.floor(n / C) * h; if (im) { const k = Math.min((w - 8) / im.naturalWidth, (h - 40) / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; g.drawImage(im, x + (w - iw) / 2, y + 34 + (h - 40 - ih) / 2, iw, ih); }
    g.fillStyle = "#ffe27a"; g.fillText(LET[i] + (m.kind === "video" ? " " + t + "s" : ""), x + 8, y + 5);
  }
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("sheet"))), "image/jpeg", 0.85));
}
export function makePrompt(ms, { ask, notes, lines, music, tpl, sh = [], ref }) {
  return `ช่วยวางแผนตัดคลิปสั้นให้หน่อย รูปที่แนบคือตารางภาพจากไฟล์ของฉัน ป้ายบอกชื่อไฟล์และวินาที

ไฟล์:
${ms.map((m, i) => `${LET[i]} = ${m.kind === "video" ? "วิดีโอยาว " + Math.round(m.dur * 10) / 10 + " วินาที" : "รูปนิ่ง"}${notes[m.id] ? " (ใช้ตอน: " + notes[m.id] + ")" : ""}`).join("\n")}
${tpl ? "\nแม่แบบที่อยากได้ (ชื่อ " + tpl + ")" + (ref ? ": รูปที่ 2 คือตารางภาพจากคลิปตัวอย่าง ช่วยเลียนแบบลำดับการเล่า ชนิดภาพ และการวางข้อความ" : "") + (sh.length ? "\nจังหวะช็อตของแม่แบบเป็นวินาที ให้ใช้ความยาวใกล้เคียงตามนี้: " + sh.map((x) => x.d).join(", ") : "") + "\n" : ""}
อยากได้: ${ask || "คลิปสั้นที่ดูจบ เปิดมาน่าสนใจ"}
${lines ? "ข้อความที่อยากใส่บนคลิป:\n" + lines + "\n" : "ช่วยคิดข้อความสั้น ๆ บนคลิปเป็นภาษาไทยธรรมชาติ ใส่เฉพาะช็อตที่จำเป็น\n"}${music ? "มีเพลงประกอบแล้ว\n" : ""}
ตอบเป็น JSON อย่างเดียวตามแบบนี้:
{"ratio":"9:16","look":"bold","tr":"fade","shots":[{"f":"A","from":1.5,"dur":2.4,"text":"","sub":"","fl":"","fx":""}]}

- f = ชื่อไฟล์, from = เริ่มวินาทีไหนของไฟล์ (รูปนิ่งใส่ 0), dur = 0.5-10 วินาที และ from+dur ต้องไม่เกินความยาวไฟล์
- ratio เลือกจาก ${Object.keys(RATIOS).join(", ")}
- look: bold (ตัวหนา) หรือ quote (ข้อคิด ไทยใน text อังกฤษใน sub)
- tr เลือกจาก ${keys(TRANS.slice(1))} หรือเว้นว่าง
- fl เลือกจาก ${keys(FILTERS.slice(1))} หรือเว้นว่าง
- fx เลือกจาก ${keys(EFFECTS.slice(1))} หรือเว้นว่าง
- เลือกช่วงที่ภาพคมและเล่าเรื่องต่อกัน ไม่เกิน 40 ช็อต`;
}
// ตรวจคำตอบก่อนใช้ทุกช่อง · ใช้ไม่ได้ = null
export function readPlan(raw, ms) {
  const s = String(raw || ""), a = s.indexOf("{"), b = s.lastIndexOf("}"); if (a < 0 || b < a) return null;
  let j; try { j = JSON.parse(s.slice(a, b + 1).replace(/[“”]/g, '"')); } catch (e) { return null; } if (!j || !Array.isArray(j.shots)) return null;
  const ok = (list, v) => (typeof v === "string" && list.some((x) => x[0] === v) ? v : ""), r1 = (x) => Math.round(x * 10) / 10, str = (v, n) => (typeof v === "string" ? v.slice(0, n) : ""); let skip = 0; const shots = [];
  for (const q of j.shots.slice(0, 60)) {
    const m = q && ms[LET.indexOf(String(q.f || "").trim().toUpperCase()[0] || "?")]; if (!m) { skip++; continue; }
    let dur = Math.min(10, Math.max(0.5, +q.dur || 2.4)), from = 0; if (m.kind === "video") { from = Math.min(Math.max(0, +q.from || 0), Math.max(0, m.dur - 0.5)); dur = Math.max(0.5, Math.min(dur, m.dur - from)); }
    shots.push({ m, from: r1(from), dur: Math.floor(dur * 10 + 1e-6) / 10, text: str(q.text, 200), sub: str(q.sub, 200), fl: ok(FILTERS, q.fl), fx: ok(EFFECTS, q.fx) });
  }
  return shots.length ? { shots, skip, o: { ...(RATIOS[j.ratio] ? { ratio: j.ratio } : {}), look: j.look === "quote" ? "quote" : "bold", tr: ok(TRANS, j.tr) } } : null;
}
