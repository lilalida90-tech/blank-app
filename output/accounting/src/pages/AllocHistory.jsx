import { useMemo } from "react";
import { useApp } from "../App.jsx";
import { allocation, addMonth, monthLabel, monthOf, todayISO, money, num } from "../core/logic.js";

// ประวัติยอดสะสมรายเดือน: บันทึกยอดสิ้นเดือน (จากสมุด) เป็นจุดตั้งต้น แล้วดูยอดทุกเดือนต่อเนื่อง
export default function AllocHistory({ c, setC }) {
  const { entries } = useApp();
  const parts = c.alloc.parts;
  const cps = c.alloc.checkpoints || [];
  const setCps = (list) => setC((x) => ({ ...x, alloc: { ...x.alloc, checkpoints: list } }));
  const setCp = (i, patch) => setCps(cps.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const r2 = (v) => Math.round(num(v) * 100) / 100;
  // แก้ยอดสะสมของเดือนนั้นด้วยมือ → สร้าง/ปรับ “ยอดสิ้นเดือน” ของเดือนนั้น (เดือนถัดไปนับต่อจากยอดนี้)
  const setCell = (m, name, v, al) => {
    const ex = cps.find((k) => k.ym === m);
    const vals = ex ? { ...ex.vals } : Object.fromEntries(al.rows.map((x) => [x.name, x.cum == null ? "" : r2(x.cum)]));
    vals[name] = v;
    setCps((ex ? cps.map((k) => (k.ym === m ? { ...k, vals } : k)) : [...cps, { ym: m, vals }]).sort((a, b) => String(a.ym).localeCompare(String(b.ym))));
  };
  const rows = useMemo(() => {
    const first = [...cps.map((k) => k.ym), c.alloc.start, ...entries.map((e) => monthOf(e.date))].filter(Boolean).sort()[0];
    const cur = monthOf(todayISO());
    const out = [];
    for (let m = first || cur; m <= cur && out.length < 36; m = addMonth(m, 1)) out.push({ m, al: allocation(entries, c, m) });
    return out.slice(-12).reverse();
  }, [entries, c, cps]);
  return (
    <div className="alloc-hist">
      <h3>📜 ประวัติยอดสะสมรายเดือน</h3>
      <p className="muted small">บันทึก <b>ยอดสะสมสิ้นเดือน</b> ตามสมุดเป็นจุดอ้างอิง (เช่น พ.ย. 2026) ระบบจะนับต่อจากยอดนั้นไปทีละเดือน (ธ.ค., ม.ค. …) และเก็บไว้ดูย้อนหลังได้ทุกเดือน ไม่ต้องตั้ง “เริ่มสะสม” ใหม่ ถ้ามีหลายเดือน ยอดล่าสุดที่ไม่เกินเดือนที่ดูจะถูกใช้เป็นฐาน</p>
      <div className="table-wrap"><table className="tbl edit">
        <thead><tr><th>ยอดสิ้นเดือน</th>{parts.map((p) => <th key={p.name}>{p.name}</th>)}<th /></tr></thead>
        <tbody>
          {cps.map((k, i) => (
            <tr key={i}>
              <td><input type="month" value={k.ym || ""} onChange={(e) => setCp(i, { ym: e.target.value })} /></td>
              {parts.map((p) => <td key={p.name}><input inputMode="decimal" value={(k.vals || {})[p.name] ?? ""} onChange={(e) => setCp(i, { vals: { ...(k.vals || {}), [p.name]: e.target.value } })} /></td>)}
              <td><button type="button" className="btn ghost sm" onClick={() => setCps(cps.filter((_, j) => j !== i))}>🗑️</button></td>
            </tr>
          ))}
        </tbody></table></div>
      <button type="button" className="btn sm" onClick={() => setCps([...cps, { ym: addMonth(monthOf(todayISO()), -1), vals: {} }])}>＋ เพิ่มยอดสิ้นเดือน</button>
      <p className="muted small">กด “บันทึก” ท้ายหน้าเมื่อแก้ไขแล้ว ตารางด้านล่างอัปเดตตามที่กรอก</p>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>เดือน</th><th className="num">กำไรเดือนนั้น</th>{parts.map((p) => <th key={p.name} className="num">{p.name} สะสม</th>)}<th /></tr></thead>
        <tbody>{rows.map(({ m, al }) => (
          <tr key={m} className={cps.some((k) => k.ym === m) ? "hist-manual" : ""}><td>{monthLabel(m)}{cps.some((k) => k.ym === m) && <div className="small muted">✏️ ตั้งเอง</div>}</td><td className="num">{money(al.net)}</td>
            {al.rows.map((r) => <td key={r.name} className="num"><input className="num hist-in" inputMode="decimal" key={`${m}-${r.name}-${r.cum == null ? "x" : r2(r.cum)}`} defaultValue={r.cum == null ? "" : r2(r.cum).toFixed(2)} placeholder="-" onBlur={(e) => { const raw = e.target.value.trim(); if (raw === "") return; const v = r2(raw); if (r.cum == null || Math.abs(v - r.cum) > 0.004) setCell(m, r.name, v, al); }} /></td>)}
            <td>{cps.some((k) => k.ym === m) && <button type="button" className="btn ghost sm" title="เลิกตั้งเอง กลับไปคำนวณอัตโนมัติ" onClick={() => setCps(cps.filter((k) => k.ym !== m))}>↺</button>}</td></tr>
        ))}</tbody></table></div>
      <p className="muted small">แสดง 12 เดือนล่าสุด · <b>พิมพ์แก้ยอดสะสมในช่องของเดือนไหนก็ได้</b> (แล้วกดออกจากช่อง) เดือนถัดไปจะนับต่อจากยอดที่แก้ · ↺ = เลิกตั้งเอง กลับไปคำนวณอัตโนมัติ · ช่องว่าง “-” = เดือนก่อนที่จะมียอดอ้างอิง กรอกได้เหมือนกัน</p>
    </div>
  );
}
