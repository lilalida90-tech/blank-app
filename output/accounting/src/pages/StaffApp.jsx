import { useEffect, useMemo, useState } from "react";
import { backend } from "../core/backend.js";
import { REQ_KINDS, STATUS, num, money, uid, todayISO, thaiDate } from "../core/logic.js";

// หน้าของพนักงาน: ขอเบิกเงินทดรอง (เงินสด) / ขอยืมเงิน และดูยอดค้างของตัวเองเท่านั้น
export default function StaffApp({ user, profile, ChangePassword }) {
  const [reqs, setReqs] = useState(null);
  const [mine, setMine] = useState(null);
  const [toast, setToast] = useState("");
  const [pwOpen, setPwOpen] = useState(false);
  const [f, setF] = useState({ kind: "advance", amount: "", reason: "", needed: todayISO(), note: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const be = backend();
    const a = be.watchCol("acct_requests", setReqs, () => setReqs([]), "uid", user.uid);
    const b = be.watchCol("acct_entries", setMine, () => setMine([]), "ownerUid", user.uid);
    return () => { a(); b(); };
  }, [user.uid]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  const name = profile.fullName || profile.nick || user.email;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // ยอดค้าง: ใบเบิก/ยืม (PC) - เคลียร์ด้วยบิล (CL) - คืนเงิน (RV)
  const balances = useMemo(() => {
    if (!mine) return [];
    const m = new Map();
    for (const e of mine) if (e.type === "PC") {
      const r = m.get(e.docNo) || { docNo: e.docNo, date: e.date, desc: e.desc, kind: e.kind, status: e.status, total: 0, cleared: 0, returned: 0 };
      r.total += num(e.paid); m.set(e.docNo, r);
    }
    for (const e of mine) {
      if (!e.ref || !m.has(e.ref)) continue;
      if (e.type === "CL") m.get(e.ref).cleared += num(e.paid);
      if (e.type === "RV") m.get(e.ref).returned += num(e.rec);
    }
    return [...m.values()].map((r) => ({ ...r, left: Math.round((r.total - r.cleared - r.returned) * 100) / 100 })).sort((a, b) => b.date.localeCompare(a.date));
  }, [mine]);
  const owed = balances.filter((b) => b.status === "approved" || !b.status).reduce((s, b) => s + Math.max(0, b.left), 0);

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!num(f.amount) || num(f.amount) <= 0) return setErr("ใส่จำนวนเงิน");
    if (!f.reason.trim()) return setErr("ใส่เหตุผล / ใช้ทำอะไร");
    setBusy(true);
    try {
      const id = "r" + uid();
      await backend().put("acct_requests", id, {
        uid: user.uid, userId: profile.userId || "", name, kind: f.kind, amount: num(f.amount),
        reason: f.reason.trim(), needed: f.needed, note: f.note.trim(), status: "submitted", ts: Date.now()
      });
      setToast("ส่งคำขอแล้ว รอผู้จัดทำตรวจ แล้วส่งต่อให้ผู้อนุมัติ");
      setF({ kind: f.kind, amount: "", reason: "", needed: todayISO(), note: "" });
    } catch (x) { setErr("ส่งไม่สำเร็จ: " + ((x && x.code) || x)); }
    setBusy(false);
  };
  const cancel = async (r) => { if (confirm("ยกเลิกคำขอนี้?")) { await backend().del("acct_requests", r.id); setToast("ยกเลิกแล้ว"); } };

  const reqStatus = (r) => {
    if (r.status === "submitted") return { t: "รอผู้จัดทำตรวจ", c: "st-wait" };
    if (r.status === "rejected") return { t: "ไม่อนุมัติ", c: "st-rej" };
    const e = (mine || []).find((x) => x.docNo === r.docNo);
    const s = e && e.status;
    if (s === "approved") return { t: "อนุมัติแล้ว · รับเงินได้", c: "st-ok" };
    if (s === "rejected") return { t: "ผู้อนุมัติไม่อนุมัติ", c: "st-rej" };
    if (s === "wait") return { t: "รอผู้จัดทำตรวจ", c: "st-wait" };
    return { t: "รอผู้อนุมัติ", c: "st-checked" };
  };

  return (
    <>
      <header className="top">
        <div className="brand">📐 <b>ขอเบิก / ยืมเงิน</b></div>
        <div className="who">
          <b>{profile.nick || name}</b><span>{profile.position || "พนักงาน"}</span>
          <button className="btn ghost sm light" onClick={() => setPwOpen(true)} title="เปลี่ยนรหัสผ่าน">🔑</button>
          <button className="btn ghost sm light" onClick={() => backend().logout()} title="ออกจากระบบ">⎋</button>
        </div>
      </header>
      <main className="page staff">
        <form className="card" onSubmit={submit}>
          <h2>ส่งคำขอ</h2>
          <div className="seg kind">
            {Object.entries(REQ_KINDS).map(([k, l]) => <button type="button" key={k} className={f.kind === k ? "on" : ""} onClick={() => set("kind", k)}>{l}</button>)}
          </div>
          <div className="grid2">
            <label>จำนวนเงิน (บาท)<input inputMode="decimal" className="num" value={f.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" /></label>
            <label>ต้องการใช้วันที่<input type="date" value={f.needed} onChange={(e) => set("needed", e.target.value)} /></label>
            <label className="span2">{f.kind === "loan" ? "เหตุผลที่ขอยืม" : "ใช้ทำอะไร (เบิกไปซื้อ/จ่ายอะไร)"}<input value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder={f.kind === "loan" ? "เช่น ยืมค่าเทอมลูก จะคืนสิ้นเดือน" : "เช่น ซื้อกระดาษ A1 / ค่าน้ำมันไปหน้างาน"} /></label>
            <label className="span2">หมายเหตุ <span className="muted small">(ถ้ามี เช่น จะคืนเมื่อไหร่ ผ่อนกี่งวด)</span><input value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
          </div>
          {f.kind === "advance" && <p className="hint">เบิกเงินทดรอง: ได้บิลกลับมาให้ส่งบิลตัวจริงกับผู้จัดทำ ถ้าเงินเหลือให้คืน</p>}
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary big" disabled={busy}>📨 ส่งคำขอ</button>
          <p className="muted small">ขั้นตอน: ส่งคำขอ → ผู้จัดทำตรวจ → ผู้อนุมัติอนุมัติ → รับเงินสด</p>
        </form>

        <section className="card">
          <div className="row-between"><h2>ยอดค้างของฉัน</h2><b className="kpi-v sm">{money(owed)} บาท</b></div>
          {!mine ? <p className="muted">กำลังโหลด…</p> : balances.length === 0 ? <p className="muted">ยังไม่มีรายการเบิกหรือยืม</p> : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>เลขที่</th><th>วันที่</th><th>รายการ</th><th className="num">เบิก/ยืม</th><th className="num">เคลียร์บิล</th><th className="num">คืนแล้ว</th><th className="num">คงค้าง</th></tr></thead>
                <tbody>
                  {balances.map((b) => (
                    <tr key={b.docNo}>
                      <td className="nowrap">{b.docNo}</td><td className="nowrap">{thaiDate(b.date)}</td>
                      <td>{b.desc}{b.status && b.status !== "approved" && <span className={`status ${STATUS[b.status].cls}`}> {STATUS[b.status].label}</span>}</td>
                      <td className="num">{money(b.total)}</td><td className="num">{money(b.cleared)}</td><td className="num">{money(b.returned)}</td>
                      <td className="num"><b>{b.left > 0 ? money(b.left) : "✅ ครบ"}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <h2>คำขอของฉัน</h2>
          {!reqs ? <p className="muted">กำลังโหลด…</p> : reqs.length === 0 ? <p className="muted">ยังไม่มีคำขอ</p> : (
            <ul className="req-list">
              {reqs.slice().sort((a, b) => b.ts - a.ts).map((r) => {
                const s = reqStatus(r);
                return (
                  <li key={r.id}>
                    <div className="grow">
                      <b>{REQ_KINDS[r.kind]}</b> · {money(r.amount)} บาท {r.docNo && <span className="muted small">({r.docNo})</span>}
                      <div className="muted small">{thaiDate(new Date(r.ts).toISOString().slice(0, 10))} · {r.reason}</div>
                      {r.status === "rejected" && r.rejectNote && <div className="err small">เหตุผล: {r.rejectNote}</div>}
                    </div>
                    <span className={`status ${s.c}`}>{s.t}</span>
                    {r.status === "submitted" && <button className="btn ghost sm" onClick={() => cancel(r)}>ยกเลิก</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} toast={setToast} />}
    </>
  );
}
