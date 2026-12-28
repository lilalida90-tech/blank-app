// ชุดคอนเทนต์ = รายการใน "คลังของฉัน" ที่มี pack ติดอยู่
// ซิงค์ออนไลน์เฉพาะข้อมูล (ชื่อ สถานะ แคปชั่น การตัดต่อ) · รูป วิดีโอ เพลง และคลิปที่สร้างแล้ว อยู่ใน IndexedDB ของเครื่องนี้เท่านั้น
import { S } from "./store.js";
import { posted } from "./clips.js";
const DB = "todo-pack-db", ST = "f";
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, f) {
  const d = await open();
  try { return await new Promise((res, rej) => { const t = d.transaction(ST, mode), q = f(t.objectStore(ST)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("abort")); }); }
  finally { d.close(); }
}
export const putFile = (k, b) => run("readwrite", (s) => { s.put(b, k); });
export const getFile = (k) => run("readonly", (s) => s.get(k)).catch(() => null);
export const delFile = (k) => run("readwrite", (s) => { s.delete(k); }).catch(() => {});
export const delPackFiles = (id) => run("readwrite", (s) => { ["out", "music", "cov"].forEach((k) => s.delete(id + ":" + k)); }).catch(() => {});
export const dropPackDB = () => new Promise((res) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });

// [คีย์, ชื่อที่แสดง, สถานะที่เก็บ] · ห้ามใช้คำว่า "เสร็จ" ในสถานะ เพราะระบบเดิมนับว่าโพสต์แล้ว
export const PACK_ST = [["edit", "ยังแต่งอยู่", "ตัดต่อ"], ["ready", "พร้อมลง", "พร้อมลง"], ["posted", "ลงแล้ว", "โพสต์แล้ว"]];
export const packSt = (x) => (posted(x) ? "posted" : x.status === "พร้อมลง" ? "ready" : "edit");
export const packLabel = (x) => PACK_ST.find((s) => s[0] === packSt(x))[1];
export const packs = () => S.content.items.filter((x) => x.pack);
export const packOf = (id) => (id ? packs().find((x) => x.id === id) : null) || null;
export const clipIds = (cs) => [...new Set((cs || []).flatMap((c) => [c.m, ...(c.ex || []), c.over, ...(c.items || []).filter((i) => i.t === "im").map((i) => i.m)]).filter(Boolean))];
export const packIds = (x) => [...new Set([...(x.pack.m || []), ...clipIds(x.pack.proj && x.pack.proj.clips)])];
// ชุดที่ยังไม่ลง และใช้รูปเหล่านี้อยู่
export const packsUsing = (ids) => packs().filter((x) => packSt(x) !== "posted" && packIds(x).some((i) => ids.includes(i)));
// ลายเซ็นของงานตัด ไว้ดูว่ามีอะไรยังไม่บันทึก
export function sigOf(p) { const s = JSON.stringify([p.clips, p.o, p.script || "", p.mu || ""].concat(p.voices && p.voices.length ? [p.voices] : [])); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; }
