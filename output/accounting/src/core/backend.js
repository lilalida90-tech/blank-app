// หลังบ้าน: ล็อกอินด้วยชื่อผู้ใช้ + รหัสผ่าน (Firebase Authentication) และเก็บข้อมูลใน Firestore
// ใช้โปรเจกต์ Firebase เดียวกับเว็บ To Do List แต่แยกที่เก็บ: acct_entries (รายการ) และ acct/config (ตั้งค่า)
import { initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, setDoc, deleteDoc, onSnapshot, collection, writeBatch, query, where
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
// ออฟไลน์ (ไม่มีสัญญาณ): Firestore เก็บไว้ในเครื่องทันที แล้วส่งขึ้นระบบเองเมื่อกลับมาออนไลน์
// แต่คำสั่งเขียนจะรอจนส่งสำเร็จ จึงรอไม่เกิน 2.5 วินาทีแล้วถือว่าบันทึกในเครื่องแล้ว ถ้าภายหลังส่งไม่ผ่านจะแจ้งเตือน
export let pendingWrites = 0;
function soft(p) {
  pendingWrites++;
  window.dispatchEvent(new Event("sync-change"));
  const done = p.then(() => true, (e) => { window.dispatchEvent(new CustomEvent("sync-error", { detail: e })); throw e; })
    .finally(() => { pendingWrites--; window.dispatchEvent(new Event("sync-change")); });
  return Promise.race([done, new Promise((r) => setTimeout(() => r(false), 2500))]);
}

function firebaseBackend() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const fdb = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  return {
    onUser: (cb) => onAuthStateChanged(auth, cb),
    login: (name, pw) => signInWithEmailAndPassword(auth, toEmail(name), pw),
    logout: () => signOut(auth),
    // เปลี่ยนรหัสผ่านของบัญชีที่ล็อกอินอยู่ (ต้องยืนยันรหัสเดิมก่อน)
    async changePassword(oldPw, newPw) {
      const u = auth.currentUser;
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, oldPw));
      await updatePassword(u, newPw);
    },
    watchEntries: (ok, bad) => onSnapshot(collection(fdb, ENTRIES), (s) => ok(s.docs.map((d) => ({ ...d.data(), id: d.id }))), bad),
    watchConfig: (ok, bad) => onSnapshot(doc(fdb, ...CONFIG), (s) => ok(s.exists() ? s.data() : null), bad),
    saveConfig: (c) => soft(setDoc(doc(fdb, ...CONFIG), clean(c))),
    // extraAdmins = UID ที่ให้สิทธิ์ผู้ดูแลเพิ่ม (เช่น บัญชีเดิมของเว็บ To Do List)
    watchUsers: (ok, bad) => onSnapshot(doc(fdb, ...USERS), (s) => { const d = s.exists() ? s.data() : {}; ok(d.list || [], d.extraAdmins || []); }, bad),
    saveUsers: (list, extraAdmins = []) => soft(setDoc(doc(fdb, ...USERS), { list: clean(list), extraAdmins })),
    // บันทึก/ลบหลายรายการพร้อมกัน (สูงสุด 450 ต่อรอบตามข้อจำกัดของ Firestore)
    async write(puts = [], dels = []) {
      const ops = [...puts.map((e) => ["p", e]), ...dels.map((id) => ["d", id])];
      for (let i = 0; i < ops.length; i += 450) {
        const b = writeBatch(fdb);
        for (const [k, v] of ops.slice(i, i + 450)) {
          if (k === "p") { const { id, ...rest } = v; b.set(doc(fdb, ENTRIES, id), clean(rest)); }
          else b.delete(doc(fdb, ENTRIES, v));
        }
        await soft(b.commit());
      }
    },
    remove: (id) => deleteDoc(doc(fdb, ENTRIES, id)),
    // งานรับเหมา: site_projects (หน้างาน), site_logs (บันทึกเข้าหน้างาน), site_photos (รูป)
    watchDoc: (name, id, ok, bad) => onSnapshot(doc(fdb, name, id), (s) => ok(s.exists() ? { ...s.data(), id: s.id } : null), bad),
    watchCol: (name, ok, bad, field, value) => onSnapshot(field ? query(collection(fdb, name), where(field, "==", value)) : collection(fdb, name),
      (s) => ok(s.docs.map((d) => ({ ...d.data(), id: d.id }))), bad),
    put: (name, id, data) => { const { id: _x, ...rest } = data; return soft(setDoc(doc(fdb, name, id), clean(rest))); },
    del: (name, id) => soft(deleteDoc(doc(fdb, name, id))),
    async putMany(name, list) {
      for (let i = 0; i < list.length; i += 450) {
        const b = writeBatch(fdb);
        list.slice(i, i + 450).forEach(({ id, ...rest }) => b.set(doc(fdb, name, id), clean(rest)));
        await soft(b.commit());
      }
    }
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
    changePassword: async () => {},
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
    remove: async (id) => { const s = read(); delete s.entries[id]; save(s); },
    watchDoc: (name, id, ok) => sub((s) => { const d = ((s.cols || {})[name] || {})[id]; ok(d ? { ...d, id } : null); }),
    watchCol: (name, ok, bad, field, value) => sub((s) => ok(Object.entries(name === ENTRIES ? s.entries : (s.cols || {})[name] || {}).map(([id, d]) => ({ ...d, id })).filter((d) => !field || d[field] === value))),
    put: async (name, id, data) => { const s = read(); s.cols = s.cols || {}; s.cols[name] = s.cols[name] || {}; const { id: _x, ...rest } = data; s.cols[name][id] = clean(rest); save(s); },
    del: async (name, id) => { const s = read(); if (s.cols && s.cols[name]) delete s.cols[name][id]; save(s); },
    putMany: async (name, list) => { const s = read(); s.cols = s.cols || {}; s.cols[name] = s.cols[name] || {}; list.forEach(({ id, ...r }) => { s.cols[name][id] = clean(r); }); save(s); }
  };
}

export const configured = LOCAL || !!(firebaseConfig.apiKey && firebaseConfig.projectId);
let be;
export function backend() {
  if (!be) be = LOCAL ? localBackend() : firebaseBackend();
  return be;
}
export const isLocal = LOCAL;
