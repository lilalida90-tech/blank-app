// หลังบ้าน: ล็อกอินด้วยชื่อผู้ใช้ + รหัสผ่าน (Firebase Authentication) และเก็บข้อมูลใน Firestore
// ใช้โปรเจกต์ Firebase เดียวกับเว็บ To Do List แต่แยกที่เก็บ: acct_entries (รายการ) และ acct/config (ตั้งค่า)
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, setDoc, deleteDoc, onSnapshot, collection, writeBatch
} from "firebase/firestore";
import { firebaseConfig } from "../firebase-config.js";

const DOMAIN = "todolist.app"; // ชื่อผู้ใช้ "ana" = อีเมลภายใน "ana@todolist.app" (ไม่ได้ส่งอีเมลจริง)
const ENTRIES = "acct_entries";
const CONFIG = ["acct", "config"];
const USERS = ["acct", "users"]; // Licence: รายชื่อผู้ใช้ ตำแหน่ง สิทธิ์ และรูปลายเซ็น

// โหมดทดสอบในเครื่อง (npm run dev แล้วเปิด ?local) เก็บใน localStorage ไม่แตะ Firebase
const LOCAL = import.meta.env.DEV && new URLSearchParams(location.search).has("local");

export const toEmail = (name) => {
  const n = String(name || "").trim().toLowerCase();
  return n.includes("@") ? n : n + "@" + DOMAIN;
};
const clean = (o) => JSON.parse(JSON.stringify(o));

function firebaseBackend() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const fdb = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  return {
    onUser: (cb) => onAuthStateChanged(auth, cb),
    login: (name, pw) => signInWithEmailAndPassword(auth, toEmail(name), pw),
    logout: () => signOut(auth),
    watchEntries: (ok, bad) => onSnapshot(collection(fdb, ENTRIES), (s) => ok(s.docs.map((d) => ({ ...d.data(), id: d.id }))), bad),
    watchConfig: (ok, bad) => onSnapshot(doc(fdb, ...CONFIG), (s) => ok(s.exists() ? s.data() : null), bad),
    saveConfig: (c) => setDoc(doc(fdb, ...CONFIG), clean(c)),
    // extraAdmins = UID ที่ให้สิทธิ์ผู้ดูแลเพิ่ม (เช่น บัญชีเดิมของเว็บ To Do List)
    watchUsers: (ok, bad) => onSnapshot(doc(fdb, ...USERS), (s) => { const d = s.exists() ? s.data() : {}; ok(d.list || [], d.extraAdmins || []); }, bad),
    saveUsers: (list, extraAdmins = []) => setDoc(doc(fdb, ...USERS), { list: clean(list), extraAdmins }),
    // บันทึก/ลบหลายรายการพร้อมกัน (สูงสุด 450 ต่อรอบตามข้อจำกัดของ Firestore)
    async write(puts = [], dels = []) {
      const ops = [...puts.map((e) => ["p", e]), ...dels.map((id) => ["d", id])];
      for (let i = 0; i < ops.length; i += 450) {
        const b = writeBatch(fdb);
        for (const [k, v] of ops.slice(i, i + 450)) {
          if (k === "p") { const { id, ...rest } = v; b.set(doc(fdb, ENTRIES, id), clean(rest)); }
          else b.delete(doc(fdb, ENTRIES, v));
        }
        await b.commit();
      }
    },
    remove: (id) => deleteDoc(doc(fdb, ENTRIES, id))
  };
}

function localBackend() {
  const subs = new Set();
  const read = () => ({ users: [], ...JSON.parse(localStorage.getItem("acct-local") || '{"entries":{},"config":null,"user":null}') });
  const save = (s) => { localStorage.setItem("acct-local", JSON.stringify(s)); subs.forEach((f) => f(s)); };
  const sub = (f) => { subs.add(f); f(read()); return () => subs.delete(f); };
  return {
    onUser: (cb) => sub((s) => cb(s.user)),
    login: async (name) => { const s = read(); s.user = { uid: "local-" + name, email: toEmail(name) }; save(s); },
    logout: async () => { const s = read(); s.user = null; save(s); },
    watchEntries: (ok) => sub((s) => ok(Object.entries(s.entries).map(([id, e]) => ({ ...e, id })))),
    watchConfig: (ok) => sub((s) => ok(s.config)),
    saveConfig: async (c) => { const s = read(); s.config = clean(c); save(s); },
    watchUsers: (ok) => sub((s) => ok(s.users, s.extraAdmins || [])),
    saveUsers: async (list, extraAdmins = []) => { const s = read(); s.users = clean(list); s.extraAdmins = extraAdmins; save(s); },
    write: async (puts = [], dels = []) => {
      const s = read();
      puts.forEach(({ id, ...r }) => { s.entries[id] = clean(r); });
      dels.forEach((id) => delete s.entries[id]);
      save(s);
    },
    remove: async (id) => { const s = read(); delete s.entries[id]; save(s); }
  };
}

export const configured = LOCAL || !!(firebaseConfig.apiKey && firebaseConfig.projectId);
let be;
export function backend() {
  if (!be) be = LOCAL ? localBackend() : firebaseBackend();
  return be;
}
export const isLocal = LOCAL;
