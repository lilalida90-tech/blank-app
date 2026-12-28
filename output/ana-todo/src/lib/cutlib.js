// คลังรูป/วิดีโอสำหรับตัดคลิป เก็บใน IndexedDB ของเครื่องนี้เท่านั้น ไม่ส่งขึ้นออนไลน์
import { uid } from "./util.js";
import { dropPackDB } from "./packs.js";
const DB = "todo-cut-db", ST = "m";
export const OK_KEY = "todo-cut-ok", PROJ_KEY = "todo-cut-proj";
export const MAX_MB = 300;

const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, f) {
  const d = await open();
  try {
    return await new Promise((res, rej) => { const t = d.transaction(ST, mode), q = f(t.objectStore(ST)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("abort")); });
  } finally { d.close(); }
}
export const allMedia = () => run("readonly", (s) => s.getAll());
export const putMedia = (m) => run("readwrite", (s) => { s.put(m); });
export const delMedia = (id) => run("readwrite", (s) => { s.delete(id); });

export const allowed = () => { try { return localStorage.getItem(OK_KEY) === "1"; } catch (e) { return false; } };
export function allow() { try { localStorage.setItem(OK_KEY, "1"); } catch (e) { /* ไม่เป็นไร */ } if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
export const getMedia = (ids) => run("readonly", (s) => { const out = []; ids.forEach((id) => { s.get(id).onsuccess = (e) => { if (e.target.result) out.push(e.target.result); }; }); return { result: out }; }).then((a) => ids.map((id) => a.find((m) => m.id === id)).filter(Boolean));
export async function revoke() {
  await dropPackDB();
  try { localStorage.removeItem(OK_KEY); localStorage.removeItem(PROJ_KEY); } catch (e) { /* ไม่เป็นไร */ }
  await new Promise((res) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });
}

const toBlob = (c, type = "image/jpeg", q = 0.85) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), type, q));
function fit(src, w, h, max) { const k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c; }

export function loadImage(blob) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; i.src = u; });
}
function videoInfo(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), v = document.createElement("video");
    const end = (e, r) => { clearTimeout(t); v.removeAttribute("src"); v.load(); URL.revokeObjectURL(u); if (e) rej(e); else res(r); };
    const t = setTimeout(() => end(new Error("video")), 15000);
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = async () => { if (!v.videoWidth) { end(new Error("video")); return; } try { const b = await toBlob(fit(v, v.videoWidth, v.videoHeight, 360)); end(null, { thumb: b, w: v.videoWidth, h: v.videoHeight, dur: v.duration }); } catch (e) { end(e); } };
    v.onerror = () => end(new Error("video"));
    v.src = u;
  });
}

// มีส่วนโปร่งใสไหม (รูปที่ตัดพื้นหลังแล้ว ห้ามแปลงเป็น JPG)
function clear(img) { const g = fit(img, img.naturalWidth, img.naturalHeight, 96).getContext("2d"), c = g.canvas, d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; }

export async function makeMedia(file) {
  const fp = [file.name, file.size, file.lastModified].join("|");
  const base = { id: uid(), fp, name: file.name, added: Date.now(), taken: file.lastModified || 0, cat: "", lock: false, emb: null };
  if (/^video\//.test(file.type) || /\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
    if (file.size > MAX_MB * 1048576) throw new Error("big");
    return { ...base, kind: "video", blob: file, ...(await videoInfo(file)) };
  }
  const img = await loadImage(file), w = img.naturalWidth, h = img.naturalHeight;
  if (!w) throw new Error("img");
  const thumb = await toBlob(fit(img, w, h, 360), "image/webp");
  // PNG/WebP เล็ก ๆ เก็บต้นฉบับ (มีมพื้นโปร่งใส) นอกนั้นย่อให้พอดีคลิป จะได้ไม่กินที่
  const keep = file.size < 3e6 && /png|webp|gif/.test(file.type);
  return { ...base, kind: "image", blob: keep ? file : await toBlob(fit(img, w, h, 1920), !/jpe?g/.test(file.type) && clear(img) ? "image/png" : "image/jpeg", 0.88), thumb, w, h, dur: 0 };
}
