import { useEffect, useMemo, useState } from "react";
import { backend } from "../core/backend.js";
import { REQ_KINDS, STATUS, num, money, uid, todayISO, thaiDate, staffDebt } from "../core/logic.js";
import { shrinkPhoto } from "../core/site.js";
import { HOL, POST, dayCount, dateRange, dayRange } from "../core/announce.js";

// หน้าของพนักงาน: ขอเบิกเงินทดรอง (เงินสด) / ขอยืมเงิน และดูยอดค้างของตัวเองเท่านั้น
export default function StaffApp({ user, profile, ChangePassword }) {
  const [reqs, setReqs] = useState(null);
  const [mine, setMine] = useState(null);
  const [toast, setToast] = useState("");
  const [hols, setHols] = useState([]);
  const [posts, setPosts] = useState([]);
  const [pwOpen, setPwOpen] = useState(false);
  const [f, setF] = useState({ kind: "reimburse", amount: "", reason: "", needed: todayISO(), note: "" });
  const [bill, setBill] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const be = backend();
    const a = be.watchCol("acct_requests", setReqs, () => setReqs([]), "uid", user.uid);
    const b = be.watchCol("acct_entries", setMine, () => setMine([]), "ownerUid", user.uid);
    const c = profile.ann === false ? () => {} : be.watchCol(HOL, setHols, () => setHols([]));
    const d = profile.ann === false ? () => {} : be.watchCol(POST, setPosts, () => setPosts([]));
    return () => { a(); b(); c(); d(); };
  }, [user.uid]);
  const thisYear = new Date().getFullYear() + 543;
  const showYears = hols.filter((y) => y.year >= thisYear).sort((a, b) => a.year - b.year);
  const showPosts = posts.filter((p) => p.pinned).sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || "")).slice(0, 5);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 3500); return () => clearTimeout(t); }, [toast]);

  const name = profile.fullName || profile.nick || user.email;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  // หนี้คงเหลือ: ยอดยกมา + เบิกทดรอง/ยืม − เคลียร์บิล − คืนเงิน (ไม่นับเบิกคืนที่สำรองจ่ายไปก่อน)
  const debt = useMemo(() => staffDebt(mine || [], user.uid, profile.openingDebt, profile.repays), [mine, user.uid, profile.openingDebt, profile.repays]);

  const submit = async (e) => {
    e.preventDefault(); setErr("");
    if (!num(f.amount) || num(f.amount) <= 0) return setErr("ใส่จำนวนเงิน");
    if (!f.reason.trim()) return setErr("ใส่เหตุผล / ใช้ทำอะไร");
    setBusy(true);
    try {
      const id = "r" + uid();
      await backend().put("acct_requests", id, {
        uid: user.uid, userId: profile.userId || "", name, kind: f.kind, amount: num(f.amount),
        reason: f.reason.trim(), needed: f.needed, note: f.note.trim(), status: "submitted", ts: Date.now(), bill
      });
      setBill("");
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
        <div className="brand staff-brand"><img className="logo-img" src="./logo.png" alt="Data Design Team" /><b>Data Design Team</b></div>
        <div className="who">
          <b>{profile.nick || name}</b><span>{profile.position || "พนักงาน"}</span>
          <button className="btn ghost sm light" onClick={() => setPwOpen(true)} title="เปลี่ยนรหัสผ่าน">🔑</button>
          <button className="btn ghost sm light" onClick={() => backend().logout()} title="ออกจากระบบ">⎋</button>
        </div>
      </header>
      <main className="page staff">
        {profile.ann !== false && (showPosts.length > 0 || showYears.length > 0) && (
          <section className="card staff-ann">
            <h2>📢 ประกาศ</h2>
            {showPosts.map((p) => (
              <div key={p.id} className="ann-item">
                {p.image && <img src={p.image} alt="" />}
                <div>
                  <b>{p.title}</b>{p.subtitle && <span className="muted"> · {p.subtitle}</span>}
                  {String(p.body || "").split("\n").filter((l) => l.trim()).map((l, i) => <div key={i} className="small">• {l}</div>)}
                  <div className="muted small">{[p.place && `📍 ${p.place}`, p.time && `🕔 ${p.time}`, p.date && `📅 ${thaiDate(p.date)}`].filter(Boolean).join("  ")}</div>
                </div>
              </div>
            ))}
            {showYears.map((y) => (
              <details key={y.id} open={y.year === thisYear || showYears.length === 1}>
                <summary><b>วันหยุดประจำปี {y.year}</b> · รวม {(y.items || []).reduce((s, h) => s + dayCount(h), 0)} วัน</summary>
                <table className="tbl"><tbody>{(y.items || []).map((h, i) => <tr key={i}><td>{h.name}</td><td className="nowrap">{dateRange(h)}</td><td className="muted small">{dayRange(h)}</td><td className="num">{dayCount(h)} วัน</td></tr>)}</tbody></table>
                {(y.notes || []).map((n, i) => <div key={i} className="small err-t">• {n}</div>)}
              </details>
            ))}
          </section>
        )}
        <form className="card" onSubmit={submit}>
          <h2>ส่งคำขอ</h2>
          <div className="seg kind">
            {Object.entries(REQ_KINDS).map(([k, l]) => <button type="button" key={k} className={f.kind === k ? "on" : ""} onClick={() => set("kind", k)}>{l}</button>)}
          </div>
          <div className="grid2">
            <label>จำนวนเงิน (บาท)<input inputMode="decimal" className="num" value={f.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.00" /></label>
            <label>ต้องการใช้วันที่<input type="date" value={f.needed} onChange={(e) => set("needed", e.target.value)} /></label>
            <label className="span2">{f.kind === "loan" ? "เหตุผลที่ขอยืม" : f.kind === "reimburse" ? "จ่ายค่าอะไรไปก่อน" : "จะเอาไปซื้อ/จ่ายอะไร"}<input value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder={f.kind === "loan" ? "เช่น ยืมค่าเทอมลูก จะคืนสิ้นเดือน" : f.kind === "reimburse" ? "เช่น ค่ากระดาษ A1 ร้านออฟฟิศเมท" : "เช่น ซื้อหมึกพิมพ์ / ค่าน้ำมันไปหน้างาน"} /></label>
            <label className="span2">หมายเหตุ <span className="muted small">(ถ้ามี เช่น จะคืนเมื่อไหร่ ผ่อนกี่งวด)</span><input value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
          </div>
          {f.kind === "reimburse" && (
            <div className="inline wrap">
              <label className="btn sm">📷 แนบรูปบิล{bill && " ✓"}<input type="file" accept="image/*" hidden onChange={async (e) => { const fl = e.target.files[0]; e.target.value = ""; if (fl) setBill(await shrinkPhoto(fl, 1000, 0.6)); }} /></label>
              {bill && <><img src={bill} alt="รูปบิล" className="bill-prev" /><button type="button" className="btn ghost sm" onClick={() => setBill("")}>ลบรูป</button></>}
            </div>
          )}
          <p className="hint">{f.kind === "reimburse" ? "เบิกคืน: จ่ายค่าของไปก่อนแล้ว ส่งบิลตัวจริงให้ผู้จัดทำด้วย (ไม่เป็นหนี้)" : f.kind === "advance" ? "เบิกเงินทดรองล่วงหน้า: ได้บิลแล้วส่งบิลตัวจริงกับผู้จัดทำ ถ้าเงินเหลือให้คืน (นับเป็นยอดค้างจนกว่าจะเคลียร์)" : "ยืมเงิน: นับเป็นยอดค้างจนกว่าจะคืนครบ"}</p>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary big" disabled={busy}>📨 ส่งคำขอ</button>
          <p className="muted small">ขั้นตอน: ส่งคำขอ → ผู้จัดทำตรวจ → ผู้อนุมัติอนุมัติ → รับเงินสด</p>
        </form>

        <section className="card">
          <div className="row-between"><h2>หนี้คงเหลือของฉัน</h2><b className="kpi-v sm">{money(debt.balance)} บาท</b></div>
          <p className="muted small">ยกมา {money(debt.opening)} + เบิกทดรอง/ยืม {money(debt.borrowed)} − เคลียร์บิล {money(debt.cleared)} − คืนเงิน {money(debt.returned)}{debt.pending > 0 && ` · รออนุมัติ ${money(debt.pending)}`}</p>
          {!mine ? <p className="muted">กำลังโหลด…</p> : debt.items.length === 0 ? <p className="muted">ยังไม่มีรายการเบิกทดรองหรือยืม</p> : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>วันที่</th><th>เลขที่</th><th>รายการ</th><th className="num">เพิ่มหนี้</th><th className="num">ลดหนี้</th></tr></thead>
                <tbody>
                  {debt.items.map(({ e, kind, amt, pending }) => (
                    <tr key={e.id} className={pending ? "dim" : ""}>
                      <td className="nowrap">{thaiDate(e.date)}</td><td className="nowrap">{e.docNo}</td>
                      <td>{e.desc}{pending && <span className={`status ${STATUS[e.status].cls}`}> {STATUS[e.status].label}</span>}</td>
                      <td className="num">{kind === "borrow" ? money(amt) : ""}</td>
                      <td className="num">{kind !== "borrow" ? money(amt) : ""}</td>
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
