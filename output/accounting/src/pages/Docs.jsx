import { Fragment, useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import Attachments, { FILE_KINDS } from "./Attachments.jsx";
import { vouchers, monthOf, monthLabel, addMonth, todayISO, thaiDate, partyOf, money, num, TYPE_KEYS } from "../core/logic.js";

// เอกสารที่ควรมีของแต่ละใบ
function needs(f) {
  const out = [];
  if (f.type === "RV") { if (f.payBy === "โอน") out.push(["slip_in"]); return out; }
  out.push(["cash_bill", "tax_invoice"]); // บิลเงินสด หรือ ใบกำกับภาษี อย่างใดอย่างหนึ่ง
  if (f.payBy === "โอน") out.push(["slip_out"]);
  return out;
}
const needLabel = (alts) => alts.map((k) => FILE_KINDS[k]).join(" หรือ ");

export default function Docs() {
  const { entries, role, me } = useApp();
  const [meta, setMeta] = useState(null);
  const latest = useMemo(() => [...new Set(entries.map((e) => monthOf(e.date)))].sort().pop() || monthOf(todayISO()), [entries]);
  const [ym, setYm] = useState(latest);
  const [type, setType] = useState("ALL");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [open, setOpen] = useState("");
  useEffect(() => backend().watchCol("acct_files", setMeta, () => setMeta([])), []);

  const byDoc = useMemo(() => {
    const m = new Map();
    for (const f of meta || []) { if (!m.has(f.docNo)) m.set(f.docNo, []); m.get(f.docNo).push(f); }
    return m;
  }, [meta]);
  const rows = useMemo(() => {
    const out = [];
    for (const [no, ls] of vouchers(entries)) {
      const f = ls[0];
      if (ym !== "ALL" && monthOf(f.date) !== ym) continue;
      if (type !== "ALL" && f.type !== type) continue;
      const files = byDoc.get(no) || [];
      const kinds = new Set(files.map((x) => x.kind));
      const missing = needs(f).filter((alts) => !alts.some((k) => kinds.has(k)));
      out.push({ no, f, files, missing, total: ls.reduce((s, e) => s + num(e.rec) + num(e.paid), 0) });
    }
    return out.reverse();
  }, [entries, byDoc, ym, type]);
  const shown = onlyMissing ? rows.filter((r) => r.missing.length) : rows;
  const missingN = rows.filter((r) => r.missing.length).length;

  return (
    <div>
      <div className="card filters">
        <div className="inline">
          <button className="btn ghost sm" onClick={() => setYm((m) => (m === "ALL" ? m : addMonth(m, -1)))}>◀</button>
          <select value={ym} onChange={(e) => setYm(e.target.value)}>
            <option value="ALL">ทุกเดือน</option>
            {[...new Set([latest, ym, ...entries.map((e) => monthOf(e.date))].filter((m) => m && m !== "ALL"))].sort().reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn ghost sm" onClick={() => setYm((m) => (m === "ALL" ? m : addMonth(m, 1)))}>▶</button>
        </div>
        <div className="seg">{["ALL", ...TYPE_KEYS].map((t) => <button key={t} className={type === t ? "on" : ""} onClick={() => setType(t)}>{t === "ALL" ? "ทั้งหมด" : t}</button>)}</div>
        <label className="radio"><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} /> เฉพาะใบที่เอกสารยังไม่ครบ</label>
      </div>

      <div className="kpis">
        <div className="card kpi"><div className="muted small">ใบทั้งหมด</div><div className="kpi-v">{rows.length}</div></div>
        <div className="card kpi"><div className="muted small">เอกสารครบ</div><div className="kpi-v">{rows.length - missingN}</div></div>
        <div className="card kpi"><div className="muted small">ยังขาดเอกสาร</div><div className="kpi-v warn-t">{missingN}</div></div>
      </div>

      <div className="card">
        <h2>📎 เอกสารประกอบ{ym !== "ALL" && ` · ${monthLabel(ym)}`}</h2>
        <p className="muted small">ใบจ่าย (PV PC AP CL) ควรมีบิลเงินสดหรือใบกำกับภาษี · จ่ายด้วยการโอน ควรมีสลิปโอนจ่าย · รับเงินด้วยการโอน (RV) ควรมีสลิปโอนรับ</p>
        {!meta ? <p className="muted">กำลังโหลด…</p> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>วันที่</th><th>เลขที่</th><th>ผู้รับ/ผู้จ่าย · รายการ</th><th>ชำระโดย</th><th className="num">จำนวนเงิน</th><th>เอกสารที่มี</th><th>ยังขาด</th><th /></tr></thead>
              <tbody>
                {shown.length === 0 && <tr><td colSpan={8} className="muted center-t">{onlyMissing ? "🎉 เอกสารครบทุกใบ" : "ไม่มีรายการ"}</td></tr>}
                {shown.map(({ no, f, files, missing, total }) => (
                  <Fragment key={no}>
                    <tr className={open === no ? "sel" : ""}>
                      <td className="nowrap">{thaiDate(f.date)}</td>
                      <td className="nowrap"><span className={`badge t-${f.type}`}>{f.type}</span> {no}</td>
                      <td>{partyOf(f) || "-"}<div className="muted small">{f.desc}</div></td>
                      <td>{f.payBy || "-"}</td>
                      <td className="num">{money(total)}</td>
                      <td>{files.length ? [...new Set(files.map((x) => x.kind))].map((k) => <span key={k} className="att-kind">{FILE_KINDS[k]}</span>) : <span className="muted small">-</span>}</td>
                      <td>{missing.length ? missing.map((m, i) => <div key={i} className="warn-t small">⚠ {needLabel(m)}</div>) : <span className="ok-t small">✅ ครบ</span>}</td>
                      <td><button className="btn ghost sm" onClick={() => setOpen(open === no ? "" : no)}>{open === no ? "ปิด" : role === "admin" ? "📎 แนบ/ดู" : "ดู"}</button></td>
                    </tr>
                    {open === no && (
                      <tr className="att-row"><td colSpan={8}><Attachments docNo={no} editable={role === "admin"} type={f.type} payBy={f.payBy} by={me.fullName || me.nick} /></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
