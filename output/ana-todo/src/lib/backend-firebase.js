// หลังบ้านของเว็บเวอร์ชันแยก (GitHub Pages) ใช้ Firebase: ล็อกอินด้วยชื่อผู้ใช้ + รหัสผ่าน และเก็บข้อมูลใน Firestore
// ทำหน้าตาให้เหมือน window.claude.use("db" | "assets" | "downloads") ที่เว็บใช้อยู่แล้ว จึงไม่ต้องแก้ส่วนอื่น
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import { initializeFirestore, doc, setDoc, deleteDoc, onSnapshot, collection, getDocFromServer } from "firebase/firestore";
import { firebaseConfig } from "../firebase-config.js";
import { uid } from "./util.js";

export const configured = !!(firebaseConfig.apiKey && firebaseConfig.projectId);
const DOMAIN = "todolist.app"; // ชื่อผู้ใช้ "ana" = อีเมลภายใน "ana@todolist.app" (ไม่ได้ส่งอีเมลจริง)
let app, auth, fdb;
function init() {
  if (!configured) throw new Error("not-configured");
  if (!app) { app = initializeApp(firebaseConfig); auth = getAuth(app); fdb = initializeFirestore(app, { experimentalAutoDetectLongPolling: true }); }
}

export const toEmail = (name) => { const n = String(name || "").trim().toLowerCase(); return n.includes("@") ? n : n + "@" + DOMAIN; };
export function onUser(cb) { init(); return onAuthStateChanged(auth, cb); }
export async function login(name, pw) { init(); await signInWithEmailAndPassword(auth, toEmail(name), pw); }
export async function logout() { init(); await signOut(auth); }

// ---------- db ----------
const dbCap = {
  doc: (path) => {
    const ref = doc(fdb, path);
    return {
      set: (d) => setDoc(ref, JSON.parse(JSON.stringify(d))),
      get: async () => { const sn = await getDocFromServer(ref); return { exists: sn.exists(), data: () => sn.data() }; },
      onSnapshot: (ok, bad) => onSnapshot(ref, (s) => ok({ exists: s.exists(), data: () => s.data() }), bad)
    };
  }
};

// ---------- รูป: เก็บเป็นข้อมูลรูปขนาดเล็กใน Firestore (ไม่ต้องเปิด Storage ที่ต้องผูกบัตร) ----------
function toDataUrl(blob, max, q) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); };
    img.src = u;
  });
}
const photos = new Map();
export const photoUrl = (id) => photos.get(id) || "";
export function watchPhotos(onChange) {
  return onSnapshot(collection(fdb, "photos"), (snap) => {
    snap.docChanges().forEach((c) => { if (c.type === "removed") photos.delete(c.doc.id); else photos.set(c.doc.id, c.doc.data().d); });
    onChange();
  }, () => {});
}
// ดึงรูปทีละรูปจากเซิร์ฟเวอร์ตรง ๆ (ไม่รอช่องทางซิงค์สด ซึ่งบางเครือข่ายบล็อก)
export async function fetchPhoto(id) {
  if (photos.has(id)) return true;
  const sn = await getDocFromServer(doc(fdb, "photos", id));
  if (sn.exists()) { photos.set(id, sn.data().d); return true; }
  return false;
}
const assetsCap = {
  upload: async (blob) => {
    let d = await toDataUrl(blob, 1200, 0.72);
    if (d.length > 900000) d = await toDataUrl(blob, 800, 0.6); // เอกสาร Firestore จุได้ไม่เกิน ~1MB
    const id = "p" + uid();
    await setDoc(doc(fdb, "photos", id), { d, t: Date.now() });
    photos.set(id, d);
    return { id };
  },
  delete: async (id) => { photos.delete(id); await deleteDoc(doc(fdb, "photos", id)); }
};

// ---------- ดาวน์โหลดไฟล์ ----------
const downloadsCap = {
  save: async ({ filename, data }) => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: /\.csv$/.test(filename) ? "text/csv;charset=utf-8" : "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
};

export function cap(n) {
  init();
  if (n === "db") return dbCap;
  if (n === "assets") return assetsCap;
  if (n === "downloads") return downloadsCap;
  throw new Error("no cap " + n);
}
