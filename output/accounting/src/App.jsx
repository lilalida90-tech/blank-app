import { useEffect, useMemo, useState, createContext, useContext, useCallback } from "react";
import { backend, configured, isLocal, toEmail, pendingWrites } from "./core/backend.js";
import { withDefaults, vouchers, ROLES } from "./core/logic.js";
import Entry from "./pages/Entry.jsx";
import Ledger from "./pages/Ledger.jsx";
import Voucher from "./pages/Voucher.jsx";
import Report from "./pages/Report.jsx";
import Settings from "./pages/Settings.jsx";
import Approve from "./pages/Approve.jsx";
import Licence from "./pages/Licence.jsx";
import Site from "./pages/Site.jsx";
import Payroll from "./pages/Payroll.jsx";
import MapPage from "./pages/MapPage.jsx";
import Store from "./pages/Store.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import StaffApp from "./pages/StaffApp.jsx";
import StaffDebt from "./pages/StaffDebt.jsx";
import Docs from "./pages/Docs.jsx";
import Wht from "./pages/Wht.jsx";
import Secretary from "./pages/Secretary.jsx";
import Announce from "./pages/Announce.jsx";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const TABS = [
  ["home", "ภาพรวม", "all"],
  ["entry", "บันทึก", "admin"],
  ["secretary", "งานเลขา", "all"],
  ["announce", "ประกาศ", "all"],
  ["approve", "อนุมัติ", "all"],
  ["ledger", "รายการ", "all"],
  ["voucher", "ใบสำคัญ", "all"],
  ["report", "รายงาน", "all"],
  ["docs", "เอกสาร", "all"],
  ["wht", "50 ทวิ", "all"],
  ["debt", "หนี้พนักงาน", "all"],
  ["payroll", "เงินเดือน", "all"],
  ["site", "งานลูกค้า", "all"],
  ["map", "แผนที่งาน", "all"],
  ["store", "คลังสำนักงาน", "all"],
  ["licence", "Licence", "admin"],
  ["settings", "ตั้งค่า", "admin"]
];
// ลิงก์ที่ส่งให้เจ้านาย: .../accounting/#approve/PV-2612-004
function readHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("approve/")) return { tab: "approve", doc: h.slice(8) };
  return { tab: h || "", doc: "" };
}

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => (configured ? backend().onUser((u) => setUser(u || null)) : setUser(null)), []);
  if (user === undefined) return <div className="center muted">กำลังโหลด…</div>;
  if (!user) return <Login />;
  return <Gate key={user.uid} user={user} />;
}

// พนักงาน (acct_staff/{uid} มีอยู่) เห็นเฉพาะหน้าขอเบิก/ยืมของตัวเอง · คนอื่นเข้าหน้าบัญชีตามปกติ
function Gate({ user }) {
  const [staff, setStaff] = useState(undefined);
  useEffect(() => backend().watchDoc("acct_staff", user.uid, (d) => setStaff(d), () => setStaff(null)), [user.uid]);
  if (staff === undefined) return <div className="center muted">กำลังโหลด…</div>;
  if (staff) return <StaffApp user={user} profile={staff} ChangePassword={ChangePassword} />;
  return <Main user={user} />;
}

function Login() {
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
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
      <div className="login-shell">
        <div className="login-top"><img className="logo-img" src="./logo.png" alt="Data Design Team" /> <b>บัญชีรับ-จ่าย</b><span className="muted"> · Data Design Team</span></div>
        <div className="login-hero">
          <h1 className="hl"><span className="accent">ระบบบัญชีงานเขียนแบบ</span><br />บันทึก อนุมัติ<br />และเก็บเอกสาร</h1>
          <div className="hero-art"><img className="hero-img" src="./img/login.jpg" alt="บ้านกำลังก่อสร้าง" /><span className="hero-chip">บันทึกได้ทุกที่ อนุมัติออนไลน์</span></div>
          <div className="hero-note"><span className="dot light" /> ใบสำคัญ PV · PC · RV · AP · CL · 50 ทวิ · งานรับเหมา</div>
        </div>
      <form className="card login-card glass" onSubmit={submit}>
        <h2>เข้าสู่ระบบ</h2>
        <p className="muted small">เฉพาะผู้ที่ได้รับสิทธิ์</p>
        {!configured ? <p className="err">ยังไม่ได้ตั้งค่า Firebase (ดู SETUP.md)</p> : <>
          <label>ชื่อผู้ใช้<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck="false" required autoFocus /></label>
          <label>รหัสผ่าน
            <div className="pw">
              <input type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
              <button type="button" className="btn ghost sm" onClick={() => setShow((v) => !v)} aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}>{show ? "🙈" : "👁️"}</button>
            </div>
          </label>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary big" disabled={busy}>{busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}</button>
          <p className="muted small">ชื่อผู้ใช้พิมพ์ตัวเล็กหรือใหญ่ก็ได้ · ไม่มีหน้าสมัครสมาชิก</p>
        </>}
      </form>
      </div>
    </main>
  );
}

function Main({ user }) {
  const [entries, setEntries] = useState(null);
  const [rawCfg, setRawCfg] = useState(undefined);
  const [users, setUsers] = useState(null);
  const [extraAdmins, setExtraAdmins] = useState([]);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState(() => readHash().tab);
  const [draft, setDraft] = useState(null); // ส่งข้อมูลไปหน้าบันทึก (แก้ไข / ทำซ้ำ / จ่าย AP)
  const [printDoc, setPrintDoc] = useState("");
  const [apDoc, setApDoc] = useState(() => readHash().doc);
  const [toast, setToast] = useState("");
  const [pwOpen, setPwOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncN, setSyncN] = useState(0);
  const [reqN, setReqN] = useState(0);
  useEffect(() => backend().watchCol("acct_requests", (l) => setReqN(l.filter((r) => r.status === "submitted").length), () => setReqN(0)), []);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    const sc = () => setSyncN(pendingWrites);
    const se = (e) => setToast("ส่งข้อมูลขึ้นระบบไม่สำเร็จ: " + ((e.detail && e.detail.code) || e.detail));
    window.addEventListener("online", on); window.addEventListener("offline", on);
    window.addEventListener("sync-change", sc); window.addEventListener("sync-error", se);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); window.removeEventListener("sync-change", sc); window.removeEventListener("sync-error", se); };
  }, []);

  useEffect(() => {
    const be = backend();
    const fail = (e) => setErr("โหลดข้อมูลไม่ได้: " + ((e && e.code) || e));
    const a = be.watchEntries(setEntries, fail);
    const b = be.watchConfig(setRawCfg, fail);
    const c = be.watchUsers((l, x) => { setUsers(l); setExtraAdmins(x); }, () => setUsers([]));
    const onHash = () => { const h = readHash(); if (h.tab === "approve") { setApDoc(h.doc); setTab("approve"); } };
    window.addEventListener("hashchange", onHash);
    return () => { a(); b(); c(); window.removeEventListener("hashchange", onHash); };
  }, []);
  useEffect(() => {
    const want = "#" + (tab === "approve" && apDoc ? "approve/" + encodeURIComponent(apDoc) : tab);
    if (tab && location.hash !== want) history.replaceState(null, "", want);
  }, [tab, apDoc]);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3200); return () => clearTimeout(t); }, [toast]);

  const cfg = useMemo(() => withDefaults(rawCfg), [rawCfg]);
  // ผู้ใช้ปัจจุบัน: จับคู่อีเมลล็อกอินกับรายชื่อใน Licence · ยังไม่มีรายชื่อเลย = ผู้ตั้งระบบ (ผู้ดูแล)
  const me = useMemo(() => {
    if (!users) return null;
    const email = (user.email || "").toLowerCase();
    // จับคู่ด้วยชื่อผู้ใช้ หรือ User UID อย่างใดอย่างหนึ่ง
    const p = users.find((u) => u.username && toEmail(u.username) === email) || users.find((u) => u.uid && u.uid === user.uid);
    if (p) return { ...p, uid: user.uid, email };
    if (!users.length) return { id: "", fullName: "", nick: "", role: "admin", uid: user.uid, email, setup: true };
    return { role: "none", uid: user.uid, email };
  }, [users, user]);
  const role = me ? me.role : "none";
  const go = useCallback((t, opts = {}) => {
    if (opts.draft !== undefined) setDraft(opts.draft);
    if (opts.doc !== undefined) { setPrintDoc(opts.doc); setApDoc(opts.doc); }
    setTab(t);
  }, []);

  const api = useMemo(() => ({
    entries: entries || [], cfg, go, toast: setToast, users: users || [], me, role,
    saveUsers: (l, x) => backend().saveUsers(l, x), extraAdmins,
    saveConfig: (c) => backend().saveConfig(c),
    write: (puts, dels) => backend().write(puts, dels)
  }), [entries, cfg, go, users, me, role, extraAdmins]);

  if (err) return (
    <div className="center"><div className="card login-card">
      <h2>เข้าข้อมูลบัญชีไม่ได้</h2>
      {/permission/.test(err) ? <>
        <p>บัญชี <b>{(user.email || "").split("@")[0]}</b> ล็อกอินผ่านแล้ว แต่ยังไม่มีสิทธิ์อ่านข้อมูล</p>
        <p className="muted small">ต้องเอา User UID ของบัญชีนี้ใส่ใน Firestore Rules แล้วกด Publish ก่อน (ทำจากหน้า 🪪 Licence ด้วยบัญชีผู้ดูแลเดิม)</p>
        <p className="muted small">UID ของบัญชีนี้: <code>{user.uid}</code></p>
      </> : <p className="err">{err}</p>}
      <button className="btn primary" onClick={() => backend().logout().then(() => location.reload())}>ออกจากระบบ แล้วล็อกอินด้วยบัญชีอื่น</button>
    </div></div>
  );
  if (!entries || rawCfg === undefined || !users) return <div className="center muted">กำลังโหลดข้อมูล…</div>;
  if (role === "none" || role === "staff") return (
    <div className="center"><div className="card login-card">
      <h2>บัญชีนี้ยังไม่ได้รับสิทธิ์</h2>
      <p className="muted">ล็อกอินด้วย {user.email} แล้ว แต่ยังไม่มีชื่อในหน้า Licence ให้ผู้ดูแลระบบเพิ่มชื่อผู้ใช้นี้ก่อน</p>
      <button className="btn" onClick={() => backend().logout()}>ออกจากระบบ</button>
    </div></div>
  );
  const tabs = TABS.filter(([, , who]) => who === "all" || who === role);
  const cur = tabs.some(([k]) => k === tab) ? tab : "home";
  const pending = (() => {
    let n = role === "admin" ? reqN : 0;
    for (const v of vouchers(entries).values()) { const s = v[0].status; if (role === "approver" ? s === "checked" : s === "wait" || s === "rejected" || s === "checked") n++; }
    return n;
  })();

  return (
    <Ctx.Provider value={api}>
      <header className="top noprint">
        <div className="brand"><img className="logo-img" src="./logo.png" alt="Data Design Team" /><b>บัญชีรับ-จ่าย</b><span className="muted"> {cfg.biz.name}</span>{isLocal && <span className="tag">ทดสอบในเครื่อง</span>}</div>
        <nav>
          {tabs.map(([k, l]) => (
            <button key={k} className={cur === k ? "on" : ""} onClick={() => { if (k === "entry") setDraft(null); if (k === "approve") setApDoc(""); setTab(k); }}>
              <img className="nav-ic" src={`./icons/${k}.png`} alt="" aria-hidden="true" />{l}{k === "approve" && pending > 0 && <span className="count">{pending}</span>}
            </button>
          ))}
        </nav>
        <div className="who" title={me.email}>
          <b>{me.nick || me.fullName || me.email}</b><span>{ROLES[role]}</span>
          <button className="btn ghost sm light" onClick={() => setPwOpen(true)} title="เปลี่ยนรหัสผ่าน">🔑</button>
          <button className="btn ghost sm light" onClick={() => backend().logout()} title="ออกจากระบบ">⎋</button>
        </div>
      {(!online || syncN > 0) && (
        <div className={`netbar noprint ${online ? "syncing" : ""}`} role="status">
          {online ? `⏳ กำลังส่งข้อมูลขึ้นระบบ (${syncN})…` : `📴 ไม่มีสัญญาณ: บันทึกได้ตามปกติ ข้อมูลเก็บไว้ในเครื่อง${syncN ? ` (${syncN} รายการรอส่ง)` : ""} แล้วจะส่งขึ้นระบบเองเมื่อมีสัญญาณ`}
        </div>
      )}
      </header>
      <main className="page">
        {me.setup && cur !== "licence" && <div className="card hint noprint">ยังไม่ได้ตั้งค่าผู้ใช้ ไปที่ <button className="btn sm" onClick={() => setTab("licence")}>🪪 Licence</button> เพื่อเพิ่มชื่อ ตำแหน่ง และลายเซ็นของคุณกับผู้อนุมัติ</div>}
        {cur === "home" && <Dashboard />}
        {cur === "entry" && <Entry key={draft ? draft.key : "new"} draft={draft} />}
        {cur === "approve" && <Approve docNo={apDoc} setDocNo={setApDoc} />}
        {cur === "ledger" && <Ledger />}
        {cur === "voucher" && <Voucher docNo={printDoc} setDocNo={setPrintDoc} />}
        {cur === "report" && <Report />}
        {cur === "site" && <Site />}
        {cur === "map" && <MapPage />}
        {cur === "store" && <Store />}
        {cur === "debt" && <StaffDebt />}
        {cur === "payroll" && <Payroll />}
        {cur === "docs" && <Docs />}
        {cur === "wht" && <Wht />}
        {cur === "secretary" && <Secretary />}
        {cur === "announce" && <Announce />}
        {cur === "licence" && <Licence />}
        {cur === "settings" && <Settings />}
      </main>
      {toast && <div className="toast noprint" role="status">{toast}</div>}
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} toast={setToast} />}
    </Ctx.Provider>
  );
}

function ChangePassword({ onClose, toast }) {
  const [oldPw, setOld] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const weak = pw && (pw.length < 10 || /^\d+$/.test(pw));
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (pw.length < 8) return setErr("รหัสผ่านใหม่ต้องยาวอย่างน้อย 8 ตัว");
    if (pw !== pw2) return setErr("รหัสผ่านใหม่สองช่องไม่ตรงกัน");
    setBusy(true);
    try { await backend().changePassword(oldPw, pw); toast("เปลี่ยนรหัสผ่านแล้ว"); onClose(); }
    catch (x) {
      const c = (x && x.code) || "";
      setErr(/wrong-password|invalid-credential/.test(c) ? "รหัสผ่านเดิมไม่ถูกต้อง" : /weak-password/.test(c) ? "รหัสผ่านใหม่ง่ายเกินไป" : /too-many/.test(c) ? "ลองหลายครั้งเกินไป รอสักครู่" : "เปลี่ยนไม่สำเร็จ: " + c);
    }
    setBusy(false);
  };
  return (
    <div className="lightbox modal-bg noprint" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="card login-card" onSubmit={submit}>
        <h2>🔑 เปลี่ยนรหัสผ่าน</h2>
        <label>รหัสผ่านเดิม<input type="password" value={oldPw} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" required autoFocus /></label>
        <label>รหัสผ่านใหม่<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required /></label>
        {weak && <p className="hint small">แนะนำให้ยาว 10 ตัวขึ้นไป และมีตัวอักษรปนตัวเลข เช่น ประโยคสั้น ๆ ที่จำได้</p>}
        <label>ยืนยันรหัสผ่านใหม่<input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" required /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions">
          <button className="btn primary" disabled={busy}>{busy ? "กำลังเปลี่ยน…" : "เปลี่ยนรหัสผ่าน"}</button>
          <button type="button" className="btn" onClick={onClose}>ยกเลิก</button>
        </div>
        <p className="muted small">UID และสิทธิ์ไม่เปลี่ยน ไม่ต้องแก้ Rules</p>
      </form>
    </div>
  );
}
