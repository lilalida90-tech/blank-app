// ตัวเลือกพื้นหลังของเว็บ: ธีมเดิม (ท้องฟ้าตามเวลา) · ธีมสำเร็จรูป (วิดีโอ/ภาพ) · ไฟล์ของเราเอง
// ไฟล์ที่นำเข้าเก็บในเครื่องนี้เท่านั้น (IndexedDB) ไม่ขึ้นเซิร์ฟเวอร์ จึงไม่ซิงค์ข้ามเครื่อง
import { useSyncExternalStore } from "react";
import { IMG } from "./util.js";

export const PRESETS = [
  { id: "water", th: "ผิวน้ำดอกไม้", en: "Flower ripples", video: "bg/water.mp4", poster: "bg/water.webp" }
];
export const MAX_VIDEO_MB = 40;

const KEY = "todo-bg";
let state = { mode: "default", id: "", kind: "", url: "", poster: "", tone: "dark" };
try {
  const j = JSON.parse(localStorage.getItem(KEY) || "null");
  if (j && (j.mode === "preset" || j.mode === "custom")) state = { ...state, mode: j.mode, id: j.id || "", kind: j.kind || "", tone: j.tone || "dark" };
} catch (e) { /* ใช้ธีมเดิม */ }
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ mode: state.mode, id: state.id, kind: state.kind, tone: state.tone })); } catch (e) { /* ไม่เป็นไร */ } };
export const getBg = () => state;
export const useBg = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, getBg, getBg);

// ---------- IndexedDB ----------
const DB = "todo-bg-db", ST = "files";
const idb = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function idbGet(k) { const d = await idb(); return new Promise((res, rej) => { const q = d.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function idbSet(k, v) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function idbDel(k) { const d = await idb(); return new Promise((res) => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).delete(k); t.oncomplete = () => res(); t.onerror = () => res(); }); }

// ความสว่างเฉลี่ยของภาพ/เฟรมวิดีโอ ใช้ตัดสินว่าตัวหนังสือควรเป็นสีอ่อนหรือเข้ม
function luminance(el, w, h) {
  try {
    const c = document.createElement("canvas"); c.width = 24; c.height = 24;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(el, 0, 0, w, h, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4) / 255;
  } catch (e) { return 0.3; }
}
const toneOf = (l) => (l > 0.58 ? "light" : "dark");
function probeImage(src) {
  return new Promise((res) => {
    const i = new Image();
    i.onload = () => res(toneOf(luminance(i, i.naturalWidth, i.naturalHeight)));
    i.onerror = () => res("dark");
    i.src = src;
  });
}
function probeVideo(src) {
  return new Promise((res) => {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto";
    const done = (t) => { v.removeAttribute("src"); v.load(); res(t); };
    v.onloadeddata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { done("dark"); } };
    v.onseeked = () => done(toneOf(luminance(v, v.videoWidth, v.videoHeight)));
    v.onerror = () => done("dark");
    setTimeout(() => done("dark"), 4000);
    v.src = src;
  });
}
function shrinkImage(file, max = 2000, q = 0.85) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", q);
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); };
    img.src = u;
  });
}

let objUrl = "";
const setUrl = (u) => { if (objUrl) URL.revokeObjectURL(objUrl); objUrl = u; };

export const presetUrls = (p) => ({ url: IMG(p.video), poster: IMG(p.poster) });

export function useDefault() {
  setUrl("");
  state = { mode: "default", id: "", kind: "", url: "", poster: "", tone: "dark" };
  persist(); emit();
}
export async function usePreset(id) {
  const p = PRESETS.find((x) => x.id === id); if (!p) return;
  setUrl("");
  const u = presetUrls(p);
  const tone = await probeImage(u.poster);
  state = { mode: "preset", id, kind: "video", url: u.url, poster: u.poster, tone };
  persist(); emit();
}
// คืนค่า "ok" หรือรหัสข้อผิดพลาด: type | size | fail
export async function importFile(file) {
  const isVid = /^video\//.test(file.type), isImg = /^image\//.test(file.type);
  if (!isVid && !isImg) return "type";
  if (isVid && file.size > MAX_VIDEO_MB * 1024 * 1024) return "size";
  try {
    const blob = isImg ? await shrinkImage(file) : file;
    await idbSet("custom", { blob, kind: isVid ? "video" : "image", type: blob.type });
    return await loadCustom(true);
  } catch (e) { return "fail"; }
}
export async function loadCustom(apply) {
  try {
    const r = await idbGet("custom");
    if (!r) return "fail";
    const u = URL.createObjectURL(r.blob);
    setUrl(u);
    const tone = r.kind === "video" ? await probeVideo(u) : await probeImage(u);
    state = { mode: "custom", id: "custom", kind: r.kind, url: u, poster: r.kind === "image" ? u : "", tone };
    if (apply) persist();
    emit();
    return "ok";
  } catch (e) { return "fail"; }
}
export async function removeCustom() {
  await idbDel("custom");
  useDefault();
}
export async function hasCustom() { try { return !!(await idbGet("custom")); } catch (e) { return false; } }

// เริ่มต้นเว็บ: คืนค่าที่เลือกไว้ครั้งก่อน
export async function initBg() {
  if (state.mode === "preset") { const id = state.id; state.mode = "default"; await usePreset(id); }
  else if (state.mode === "custom") { if ((await loadCustom(false)) !== "ok") useDefault(); }
}
