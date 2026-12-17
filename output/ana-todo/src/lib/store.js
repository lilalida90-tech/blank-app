/* global __STANDALONE__ */
import { useSyncExternalStore } from "react";
import { clone, z } from "./util.js";

// คีย์และค่าเริ่มต้นเหมือนเว็บเดิมทุกตัว เพื่อให้อ่าน/เขียน db.doc("app/<key>") และ localStorage เดิมได้
export const KEYS = ["todo", "secretary", "projects", "content", "trips", "stock", "food", "exercise", "news", "manuals", "sites", "calendar", "daily", "money", "novel", "drawing", "baht", "settings", "prompts", "journal"];
export const DEF = {
  exercise: { plan: ["", "", "", "", "", "", ""], logs: [], weights: [], goal: 50 },
  news: { items: [], updatedAt: "" },
  daily: { defs: [], log: {} },
  money: { items: [], plan: [] },
  novel: { title: "นิยายภาค 1", total: 0, chapters: [], deadline: "2026-12-31", link: "" },
  settings: { budget: 50, work: "" }
};
export const S = {};
KEYS.forEach((k) => (S[k] = clone(DEF[k] || { items: [] })));

export function norm(k) {
  const df = DEF[k] || { items: [] };
  if (!S[k] || typeof S[k] !== "object") S[k] = clone(df);
  for (const f in df) if (S[k][f] === undefined || S[k][f] === null) S[k][f] = clone(df[f]);
  if (k === "exercise" && (!Array.isArray(S[k].plan) || S[k].plan.length !== 7)) S[k].plan = clone(df.plan);
  if (!Array.isArray(S[k].items) && !(k in DEF)) S[k].items = [];
  // โน้ตรายวันของสมุด To-do (เพิ่มใหม่ เก็บอยู่ใน app/todo)
  if (k === "todo" && (!S.todo.notes || typeof S.todo.notes !== "object" || Array.isArray(S.todo.notes))) S.todo.notes = {};
}
KEYS.forEach(norm);

export const vDate = {};

// ---------- แจ้ง React ว่าข้อมูลเปลี่ยน ----------
let ver = 0;
const subs = new Set();
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
export const emit = () => { ver++; subs.forEach((f) => f()); };
export const useStore = () => useSyncExternalStore(subscribe, () => ver);

const handlers = {};
export const bus = {
  on(n, f) { (handlers[n] = handlers[n] || new Set()).add(f); return () => handlers[n].delete(f); },
  emit(n, d) { (handlers[n] || []).forEach((f) => f(d)); }
};
export const toast = (t) => bus.emit("toast", t);

export const status = { sync: "กำลังโหลด…" };
export function setSync(t) { status.sync = t; emit(); }

// ---------- เก็บในเครื่อง ----------
const LS = "ana-site-v1";
export function cacheLocal() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { /* เต็มหรือถูกปิด */ } }
export function loadLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LS) || "null");
    if (j) KEYS.forEach((k) => { if (j[k]) S[k] = j[k]; norm(k); });
  } catch (e) { /* ข้อมูลเสีย ใช้ค่าเริ่มต้น */ }
}

// ---------- เก็บออนไลน์ ----------
let db = null;
const timers = {}, dirty = {};
const hm = () => { const d = new Date(); return z(d.getHours()) + ":" + z(d.getMinutes()); };

export async function fetchPhoto(id) { if (!__STANDALONE__) return true; try { return await (await import("./backend-firebase.js")).fetchPhoto(id); } catch (e) { return false; } }
export const cloudDoc = (k) => (db ? db.doc("app/" + k) : null);
export function adoptRemote(k, d) { S[k] = clone(d); norm(k); cacheLocal(); emit(); }

export function save(k) {
  if (k === "news") { emit(); return; }
  S[k].updatedAt = new Date().toISOString();
  cacheLocal();
  emit();
  if (!db) { setSync("บันทึกไว้ในเครื่องนี้ (ยังไม่ได้เชื่อมที่เก็บออนไลน์)"); return; }
  dirty[k] = true;
  clearTimeout(timers[k]);
  setSync("กำลังบันทึก…");
  timers[k] = setTimeout(async () => {
    try { await db.doc("app/" + k).set(clone(S[k])); setSync("บันทึกออนไลน์แล้ว " + hm()); }
    catch (e) { setSync("บันทึกออนไลน์ไม่ได้ (" + ((e && e.code) || "error") + ") เก็บในเครื่องไว้ก่อน"); }
    dirty[k] = false;
  }, 450);
}

export async function getCap(n) {
  try {
    if (__STANDALONE__) return (await import("./backend-firebase.js")).cap(n);
    return window.claude && window.claude.use ? await window.claude.use(n) : null;
  } catch (e) { return null; }
}

// ที่อยู่รูปที่แนบ: ในอาร์ติแฟกต์ใช้ /_blob/<id> ส่วนเว็บเวอร์ชันแยกอ่านจากรูปที่โหลดไว้
let photoUrlFn = null;
export const blobUrl = (id) => (__STANDALONE__ ? (photoUrlFn ? photoUrlFn(id) : "") : "/_blob/" + id);

export async function connect() {
  db = await getCap("db");
  if (!db) { setSync("เปิดแบบออฟไลน์ ข้อมูลอยู่ในเครื่องนี้เท่านั้น"); return; }
  setSync("เชื่อมต่อที่เก็บออนไลน์แล้ว");
  if (__STANDALONE__) {
    const b = await import("./backend-firebase.js");
    photoUrlFn = b.photoUrl;
    b.watchPhotos(() => { bus.emit("remote", "photos"); emit(); });
  }
  KEYS.forEach((k) => {
    db.doc("app/" + k).onSnapshot(
      (snap) => {
        if (!snap.exists || dirty[k]) return;
        const d = snap.data();
        if (JSON.stringify(d) === JSON.stringify(S[k])) return;
        S[k] = clone(d);
        norm(k);
        cacheLocal();
        bus.emit("remote", k);
        emit();
      },
      (e) => setSync("เชื่อมต่อหลุด (" + ((e && e.code) || "error") + ") ลองโหลดหน้าใหม่")
    );
  });
}
