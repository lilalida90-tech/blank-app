// ฟอนต์และสติกเกอร์ที่ผู้ใช้เพิ่มเอง เก็บในเครื่องนี้ (IndexedDB) รายชื่ออยู่ใน localStorage
import { saveVideo, loadVideo, delVideo } from "./clips.js";
import { uid } from "./util.js";
const rd = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* เต็ม */ } };

export const fontList = () => rd("todo-fonts");
export const famOf = (id) => `MyFont_${id}`;
const loaded = new Set();
export async function loadMyFonts() {
  for (const f of fontList()) {
    if (loaded.has(f.id)) continue;
    try { const b = await loadVideo("font:" + f.id); if (!b) continue; const ff = new FontFace(famOf(f.id), await b.arrayBuffer()); await ff.load(); document.fonts.add(ff); loaded.add(f.id); } catch (e) { /* ข้ามไฟล์เสีย */ }
  }
  return fontList();
}
export async function addFont(file) {
  const id = uid();
  const ff = new FontFace(famOf(id), await file.arrayBuffer()); await ff.load(); document.fonts.add(ff); loaded.add(id);
  await saveVideo("font:" + id, file);
  wr("todo-fonts", [...fontList(), { id, name: file.name.replace(/\.[^.]+$/, "").slice(0, 30) }]);
  return id;
}
export async function delFont(id) { await delVideo("font:" + id); wr("todo-fonts", fontList().filter((f) => f.id !== id)); }

export const stkList = () => rd("todo-stk");
const cache = new Map();
export async function stkImage(id) {
  if (cache.has(id)) return cache.get(id);
  const b = await loadVideo("stk:" + id); if (!b) return null;
  const url = URL.createObjectURL(b);
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
  if (img) { img.__url = url; cache.set(id, img); }
  return img;
}
export async function addStk(blob, name) {
  const id = uid(); await saveVideo("stk:" + id, blob);
  wr("todo-stk", [...stkList(), { id, name: (name || "สติกเกอร์").slice(0, 30) }]);
  return id;
}
export async function delStk(id) { await delVideo("stk:" + id); cache.delete(id); wr("todo-stk", stkList().filter((s) => s.id !== id)); }

export const tplList = () => rd("todo-collage-tpl");
export const saveTpls = (l) => wr("todo-collage-tpl", l);
