import { useEffect, useMemo, useState, createContext, useContext, useCallback } from "react";
import { backend, configured, isLocal } from "./core/backend.js";
import { withDefaults } from "./core/logic.js";
import Entry from "./pages/Entry.jsx";
import Ledger from "./pages/Ledger.jsx";
import Voucher from "./pages/Voucher.jsx";
import Report from "./pages/Report.jsx";
import Settings from "./pages/Settings.jsx";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const TABS = [
  ["entry", "✏️ บันทึก"],
  ["ledger", "📒 รายการ"],
  ["voucher", "🧾 ใบสำคัญ"],
  ["report", "📊 รายงาน"],
  ["settings", "⚙️ ตั้งค่า"]
];

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => (configured ? backend().onUser((u) => setUser(u || null)) : setUser(null)), []);
  if (user === undefined) return <div className="center muted">กำลังโหลด…</div>;
  if (!user) return <Login />;
  return <Main />;
}

function Login() {
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await backend().login(name, pw); }
    catch (x) {
      const c = (x && x.code) || "";
      setErr(/too-many/.test(c) ? "ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่" : /network/.test(c) ? "เชื่อมต่ออินเทอร์เน็ตไม่ได้" : "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
    }
    setBusy(false);
  };
  return (
    <main className="login">
      <form className="card login-card" onSubmit={submit}>
        <div className="logo">📐</div>
        <h1>บัญชีรับ-จ่าย</h1>
        <p className="muted">งานเขียนแบบ · ใบสำคัญ PV / PC / RV / AP</p>
        {!configured ? <p className="err">ยังไม่ได้ตั้งค่า Firebase (ดู SETUP.md)</p> : <>
          <label>ชื่อผู้ใช้<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck="false" required autoFocus /></label>
          <label>รหัสผ่าน<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required /></label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary big" disabled={busy}>{busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}</button>
          <p className="muted small">เข้าได้เฉพาะเจ้าของบัญชี ไม่มีหน้าสมัครสมาชิก</p>
        </>}
      </form>
    </main>
  );
}

function Main() {
  const [entries, setEntries] = useState(null);
  const [rawCfg, setRawCfg] = useState(undefined);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState(() => (location.hash.slice(1) || "entry"));
  const [draft, setDraft] = useState(null); // ส่งข้อมูลไปหน้าบันทึก (แก้ไข / ทำซ้ำ / จ่าย AP)
  const [printDoc, setPrintDoc] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    const be = backend();
    const fail = (e) => setErr("โหลดข้อมูลไม่ได้: " + ((e && e.code) || e));
    const a = be.watchEntries(setEntries, fail);
    const b = be.watchConfig(setRawCfg, fail);
    return () => { a(); b(); };
  }, []);
  useEffect(() => { history.replaceState(null, "", "#" + tab); window.scrollTo(0, 0); }, [tab]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);

  const cfg = useMemo(() => withDefaults(rawCfg), [rawCfg]);
  const go = useCallback((t, opts = {}) => {
    if (opts.draft !== undefined) setDraft(opts.draft);
    if (opts.doc !== undefined) setPrintDoc(opts.doc);
    setTab(t);
  }, []);

  const api = useMemo(() => ({
    entries: entries || [], cfg, go, toast: setToast,
    saveConfig: (c) => backend().saveConfig(c),
    write: (puts, dels) => backend().write(puts, dels)
  }), [entries, cfg, go]);

  if (err) return <div className="center err">{err}</div>;
  if (!entries || rawCfg === undefined) return <div className="center muted">กำลังโหลดข้อมูล…</div>;

  return (
    <Ctx.Provider value={api}>
      <header className="top noprint">
        <div className="brand">📐 <b>บัญชีรับ-จ่าย</b><span className="muted"> {cfg.biz.name}</span>{isLocal && <span className="tag">ทดสอบในเครื่อง</span>}</div>
        <nav>
          {TABS.map(([k, l]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => { if (k === "entry") setDraft(null); setTab(k); }}>{l}</button>
          ))}
        </nav>
      </header>
      <main className="page">
        {tab === "entry" && <Entry key={draft ? draft.key : "new"} draft={draft} />}
        {tab === "ledger" && <Ledger />}
        {tab === "voucher" && <Voucher docNo={printDoc} setDocNo={setPrintDoc} />}
        {tab === "report" && <Report />}
        {tab === "settings" && <Settings />}
      </main>
      {toast && <div className="toast noprint" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}
