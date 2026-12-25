import { useEffect, useState } from "react";
import Background from "./Background.jsx";
import { T, useLang, setLang } from "../lib/i18n.js";
import { setSync } from "../lib/store.js";

// หน้าล็อกอินของเว็บเวอร์ชันแยก: ไม่มีปุ่มสมัคร บัญชีสร้างได้เฉพาะเจ้าของใน Firebase Console
export default function AuthGate({ onReady, children }) {
  const [st, setSt] = useState("loading"); // loading | out | in | setup
  const [b, setB] = useState(null);
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const lang = useLang();

  useEffect(() => {
    let off = () => {}, dead = false;
    import("../lib/backend-firebase.js").then((m) => {
      if (dead) return;
      setB(m);
      if (!m.configured) { setSt("setup"); return; }
      off = m.onUser((u) => { if (u) { setSt("in"); } else setSt("out"); });
    });
    return () => { dead = true; off(); };
  }, []);

  useEffect(() => { if (st === "in") onReady(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr("");
    try { await b.login(name, pw); setPw(""); }
    catch (x) {
      const c = (x && x.code) || "";
      setErr(/too-many/.test(c) ? "ลองผิดหลายครั้งเกินไป รอสักครู่แล้วลองใหม่" : /network/.test(c) ? "เชื่อมต่ออินเทอร์เน็ตไม่ได้" : "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง");
    }
    setBusy(false);
  };

  if (st === "in") return children;
  return (
    <>
      <Background />
      <main className="gate">
        <div className="lang gate-lang" role="group" aria-label="Language" translate="no">
          {["th", "en"].map((l) => (
            <button key={l} type="button" className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => setLang(l)}><span className="lang-t">{l.toUpperCase()}</span></button>
          ))}
        </div>
        <section className="gate-card glass frost">
          <h1 className="display gate-h">To Do List</h1>
          <p className="thai-sub">{T("สมุดบันทึกประจำวัน")}</p>
          {st === "loading" && <p className="gate-note" role="status">{T("กำลังโหลด…")}</p>}
          {st === "setup" && (
            <p className="gate-note" role="alert">{T("ยังไม่ได้ตั้งค่า Firebase ทำตามไฟล์ WEB-SETUP.md แล้วใส่ค่าใน src/firebase-config.js")}</p>
          )}
          {st === "out" && (
            <form onSubmit={submit} className="gate-form">
              <label>{T("ชื่อผู้ใช้")}<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck="false" required /></label>
              <label>{T("รหัสผ่าน")}<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required /></label>
              {err && <p className="gate-err" role="alert">{T(err)}</p>}
              <button type="submit" className="btn-ink" disabled={busy}>{busy ? T("กำลังเข้าสู่ระบบ…") : T("เข้าสู่ระบบ")}</button>
              <p className="gate-note">{T("เว็บนี้ไม่เปิดสมัครสมาชิก เข้าได้เฉพาะเจ้าของ")}</p>
            </form>
          )}
        </section>
      </main>
    </>
  );
}
