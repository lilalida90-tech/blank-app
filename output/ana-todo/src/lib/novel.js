// เชื่อมแท็บนิยายกับสตูดิโอ Dream Again: อ่านไฟล์สำรองของสตูดิโอ เอาเฉพาะชื่อเล่ม ชื่อบท และจำนวนตัวอักษร (ไม่เก็บเนื้อเรื่อง)
import { uid } from "./util.js";
export const STUDIO = "https://claude.ai/code/artifact/e87e6827-c14f-449b-b0c9-6f79773ff592";
const chars = (pages) => { const d = new DOMParser().parseFromString((Array.isArray(pages) ? pages : []).join(" "), "text/html"); return (d.body.textContent || "").replace(/\s/g, "").length; };
const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
const thai = (s) => s.replace(/[๐-๙]/g, (c) => "๐๑๒๓๔๕๖๗๘๙".indexOf(c));
const numOf = (s) => { const m = thai(clean(s)).match(/^(?:บทที่|ตอนที่|chapter)\s*(\d+)/i); return m ? +m[1] : 0; };
const isIntro = (s) => /^(บทนำ|คำนำ|prologue)/i.test(clean(s));
// คืน { title, chapters: [{ sid, name, chars, no, intro }] } หรือ null ถ้าไม่ใช่ไฟล์ของสตูดิโอ
export function readStudio(raw, bookId) {
  let j; try { j = JSON.parse(raw); } catch (e) { return null; }
  if (!j || j.app !== "dream-again-studio" || !Array.isArray(j.books)) return null;
  const bs = j.books.filter((b) => b && Array.isArray(b.chapters) && b.chapters.length); if (!bs.length) return null;
  const b = bs.find((x) => x.id === bookId) || bs.slice().sort((x, y) => (+y.updated || 0) - (+x.updated || 0))[0];
  return { id: String(b.id || ""), title: clean([b.title, b.subtitle].filter(Boolean).join(" ")).slice(0, 120), chapters: b.chapters.map((c, i) => { const name = clean([c.label, c.title].filter(Boolean).join(" ")).slice(0, 120) || "บทที่ " + (i + 1); return { sid: String(c.id || ""), name, chars: chars(c.pages), no: numOf(name), intro: isIntro(name) }; }) };
}
// รวมเข้ากับบทที่มีอยู่: จับคู่จากรหัสเดิม → เลขบท → ชื่อ · ติ๊กที่ทำไว้และบทที่เพิ่มเองไม่หาย
export function mergeStudio(N, b) {
  const used = new Set(); let added = 0, matched = 0;
  const hit = (f) => N.chapters.find((c) => !used.has(c) && f(c)), sids = new Set(N.studio && N.studio.id === b.id ? N.chapters.map((c) => c.sid).filter(Boolean) : []);
  const out = b.chapters.map((s) => {
    const free = (c) => !c.sid || !sids.has(c.sid);
    let c = (s.sid && sids.has(s.sid) && hit((x) => x.sid === s.sid)) || (s.no && hit((x) => free(x) && !x.intro && numOf(x.name) === s.no)) || (s.intro && hit((x) => free(x) && (x.intro || isIntro(x.name)))) || hit((x) => free(x) && clean(x.name) === s.name);
    if (c) matched++; else { c = { id: "ch" + uid(), done: false, ...(s.intro ? { intro: true } : {}) }; added++; }
    used.add(c); return Object.assign(c, { sid: s.sid, name: s.name, chars: s.chars });
  });
  N.chapters = [...out, ...N.chapters.filter((c) => !used.has(c))];
  N.studio = { id: b.id, title: b.title, at: new Date().toISOString() };
  return { added, matched };
}
