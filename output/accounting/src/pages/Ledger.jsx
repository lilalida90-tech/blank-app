import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { TYPE_KEYS, withBalance, apStatus, monthOf, monthLabel, thaiDate, money, moneyOrBlank, num, partyOf, todayISO, uid, addMonth } from "../core/logic.js";

export function draftFrom(entries, docNo, mode) {
  const ls = entries.filter((e) => e.docNo === docNo).sort((a, b) => (a.line || 0) - (b.line || 0));
  const f = ls[0];
  const keep = (v) => (v === "-" ? "" : v || "");
  return {
    key: uid(), mode, docNo, ids: ls.map((e) => e.id), ts: f.ts,
    header: {
      type: f.type, date: mode === "edit" ? f.date : todayISO(),
      company: keep(f.company), payee: keep(f.payee), ref: mode === "edit" ? f.ref || "" : "",
      payBy: f.payBy || "", remark: mode === "edit" ? f.remark || "" : ""
    },
    lines: ls.map((e) => ({ desc: e.desc, qty: e.qty || "", amount: String(num(e.rec) || num(e.paid) || ""), cat: e.cat || "", remark: mode === "edit" ? e.remark || "" : "" }))
  };
}

export default function Ledger() {
  const { entries, cfg, go, write, toast } = useApp();
  const months = useMemo(() => [...new Set(entries.map((e) => monthOf(e.date)))].sort().reverse(), [entries]);
  const [month, setMonth] = useState(() => months[0] || monthOf(todayISO()));
  const [type, setType] = useState("ALL");
  const [q, setQ] = useState("");

  const ap = useMemo(() => apStatus(entries), [entries]);
  const all = useMemo(() => withBalance(entries, cfg), [entries, cfg]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter((e) =>
      (month === "ALL" || monthOf(e.date) === month) &&
      (type === "ALL" || e.type === type) &&
      (!s || [e.desc, e.payee, e.company, e.docNo, e.cat, e.remark, e.ref].some((v) => String(v || "").toLowerCase().includes(s))));
  }, [all, month, type, q]);
  const sum = rows.reduce((a, e) => { if (e.type !== "AP" || type === "AP") { a.rec += num(e.rec); a.paid += num(e.paid); } return a; }, { rec: 0, paid: 0 });

  const del = async (docNo) => {
    const ids = entries.filter((e) => e.docNo === docNo).map((e) => e.id);
    if (!confirm(`ลบใบ ${docNo} (${ids.length} บรรทัด) ใช่ไหม?\nลบแล้วกู้คืนไม่ได้`)) return;
    await write([], ids);
    toast(`ลบ ${docNo} แล้ว`);
  };

  return (
    <div className="card">
      <div className="filters noprint">
        <div className="inline">
          <button className="btn ghost sm" onClick={() => setMonth((m) => (m === "ALL" ? m : addMonth(m, -1)))} aria-label="เดือนก่อน">◀</button>
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="ALL">ทุกเดือน</option>
            {[...new Set([monthOf(todayISO()), ...months, month].filter((m) => m !== "ALL"))].sort().reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn ghost sm" onClick={() => setMonth((m) => (m === "ALL" ? m : addMonth(m, 1)))} aria-label="เดือนถัดไป">▶</button>
        </div>
        <div className="seg">
          {["ALL", ...TYPE_KEYS].map((t) => <button key={t} className={type === t ? "on" : ""} onClick={() => setType(t)}>{t === "ALL" ? "ทั้งหมด" : t}</button>)}
        </div>
        <input type="search" placeholder="🔍 ค้นหา ชื่อ รายการ เลขที่…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn primary" onClick={() => go("entry", { draft: null })}>＋ บันทึกใหม่</button>
      </div>

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr><th>วันที่</th><th>เลขที่</th><th>ผู้รับเงิน / บริษัท</th><th>รายการ</th><th>หมวดบัญชี</th><th className="num">รับ</th><th className="num">จ่าย</th><th className="num">คงเหลือ</th><th className="noprint" /></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="muted center-t">ไม่มีรายการ</td></tr>}
            {rows.map((e) => {
              const a = e.type === "AP" && e.line === 1 ? ap.get(e.docNo) : null;
              return (
                <tr key={e.id} className={e.type === "AP" ? "is-ap" : ""}>
                  <td className="nowrap">{thaiDate(e.date)}</td>
                  <td className="nowrap"><span className={`badge t-${e.type}`}>{e.type}</span> {e.docNo}{e.line > 1 && <span className="muted small"> #{e.line}</span>}</td>
                  <td>{partyOf(e) || "-"}</td>
                  <td>
                    {e.desc}
                    {e.ref && <span className="muted small"> · อ้างอิง {e.ref}</span>}
                    {a && <span className={`pill ${a.left > 0 ? "pill-warn" : "pill-ok"}`}>{a.left > 0 ? `ค้างจ่าย ${money(a.left)}` : "✅ จ่ายครบ"}</span>}
                  </td>
                  <td className="small">{e.cat || <span className="warn-t">❓ ยังไม่จัดหมวด</span>}</td>
                  <td className="num pos">{moneyOrBlank(e.rec)}</td>
                  <td className="num neg">{moneyOrBlank(e.paid)}</td>
                  <td className="num">{e.bal == null ? <span className="muted small">ไม่ตัดยอด</span> : money(e.bal)}</td>
                  <td className="noprint nowrap acts">
                    <button className="btn ghost sm" title="แก้ไข" onClick={() => go("entry", { draft: draftFrom(entries, e.docNo, "edit") })}>✏️</button>
                    <button className="btn ghost sm" title="ทำซ้ำ (ใช้ข้อมูลเดิม วันที่วันนี้)" onClick={() => go("entry", { draft: draftFrom(entries, e.docNo, "copy") })}>⧉</button>
                    <button className="btn ghost sm" title="พิมพ์ใบสำคัญ" onClick={() => go("voucher", { doc: e.docNo })}>🖨️</button>
                    {a && a.left > 0 && <button className="btn ghost sm" title="ทำ PV จ่ายหนี้นี้" onClick={() => go("entry", { draft: payDraft(entries, e.docNo, a.left) })}>💸</button>}
                    <button className="btn ghost sm" title="ลบทั้งใบ" onClick={() => del(e.docNo)}>🗑️</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={5}>รวม {rows.length} รายการ{type === "ALL" && " (ไม่นับ AP)"}</td><td className="num pos">{money(sum.rec)}</td><td className="num neg">{money(sum.paid)}</td><td className="num">{money(sum.rec - sum.paid)}</td><td className="noprint" /></tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small noprint">✏️ แก้ไข · ⧉ ทำซ้ำ (เช่น ค่าน้ำมันที่เติมบ่อย) · 🖨️ พิมพ์ใบสำคัญ · 💸 จ่ายหนี้ AP · 🗑️ ลบทั้งใบ</p>
    </div>
  );
}

function payDraft(entries, apNo, left) {
  const d = draftFrom(entries, apNo, "copy");
  d.header.type = "PV";
  d.header.ref = apNo;
  d.docNo = "";
  d.lines = [{ ...d.lines[0], amount: String(left) }];
  return d;
}
