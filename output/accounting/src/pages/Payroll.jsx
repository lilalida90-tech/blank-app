import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { uid, num, money, nextDocNo, DEFAULT_CATEGORIES, STATUS, staffDebt, recvCat, allocation, thaiDate } from "../core/logic.js";
import { TH_MONTHS, PAY_METHODS, runKey, payRef, ymLabel, slashDate, blankRow, gross, deduct, netOf, totals, pvLines, readEmployees, readRegister, sameName, calcBonus, serviceMonths } from "../core/payroll.js";
import Attachments, { AttachPages } from "./Attachments.jsx";
import { updateRepays } from "../core/staffrepay.js";

const E = "pay_emps", R = "pay_runs";
const now = new Date();
const thisYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const numIn = (v) => (v === 0 || v === "0" ? "" : v);

export default function Payroll() {
  const { role, cfg, entries, users, write, toast, go, saveUsers, extraAdmins, saveConfig } = useApp();
  const admin = role === "admin";
  const [emps, setEmps] = useState(null);
  const [runs, setRuns] = useState(null);
  const [err, setErr] = useState("");
  const [ym, setYm] = useState(thisYm);
  const [rows, setRows] = useState([]);
  const [payDate, setPayDate] = useState("");
  const [dirty, setDirty] = useState(false);
  const [panel, setPanel] = useState("");
  const [busy, setBusy] = useState(false);
  const pend = useRef(null);
  const [bc, setBc] = useState({ method: "months", k: 1, pool: "", round: 100 });

  useEffect(() => {
    const be = backend(), fail = (e) => setErr((e && e.code) || String(e));
    const a = be.watchCol(E, setEmps, fail), b = be.watchCol(R, setRuns, fail);
    return () => { a(); b(); };
  }, []);
  const run = (runs || []).find((r) => r.id === runKey(ym));
  useEffect(() => {
    if (pend.current && pend.current.ym === ym) { setRows(pend.current.rows); setPayDate(pend.current.payDate); setDirty(true); pend.current = null; return; }
    setRows(run ? run.rows || [] : []); setPayDate(run ? run.payDate || "" : `${ym}-25`); setDirty(false); }, [ym, run && run.ts, runs === null]); // eslint-disable-line

  const t = useMemo(() => totals(rows), [rows]);
  const lab = ymLabel(ym);
  const admName = (users.find((u) => u.role === "admin") || {}).fullName || "";
  const apprName = (users.find((u) => u.role === "approver") || {}).fullName || "";
  const pvEntries = entries.filter((e) => e.type === "PV" && e.ref === payRef(ym));
  const matchUser = (name, nick) => users.find((u) => u.uid && u.role === "staff" && (sameName(u.fullName, name) || (nick && u.nick && u.nick === nick)));
  const uidOf = (r) => r.uid || (matchUser(r.name, r.nick) || {}).uid || "";
  const debtOf = (r) => { const u = users.find((x) => x.uid && x.uid === uidOf(r)); return u ? staffDebt(entries, u.uid, u.openingDebt, (u.repays || []).filter((p) => p.payrollRef !== payRef(ym))) : null; };
  const rvEntries = entries.filter((e) => e.type === "RV" && e.payrollRef === payRef(ym));
  const rvNo = (run && run.rvNo) || (rvEntries[0] && rvEntries[0].docNo) || "";
  const pvNo = (run && run.pvNo) || (pvEntries[0] && pvEntries[0].docNo) || "";
  const pvStatus = pvEntries[0] && pvEntries[0].status;

  if (err) return <div className="card err">โหลดเงินเดือนไม่ได้ ({err}){/permission/.test(err) && " · ต้องเพิ่มกฎ pay_emps / pay_runs ใน Firestore Rules จากหน้า 🪪 Licence แล้วกด Publish"}</div>;
  if (!emps || !runs) return <div className="card muted">กำลังโหลด…</div>;

  const setRow = (i, k, v) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setDirty(true); };
  const create = () => {
    const act = emps.filter((e) => e.active !== false).sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, "th"));
    if (!act.length) return toast("ยังไม่มีรายชื่อพนักงาน กด “👥 รายชื่อพนักงาน” เพื่อเพิ่ม/นำเข้าก่อน");
    setRows(act.map((e) => { const r = blankRow(e); const u = matchUser(e.name, e.nick); if (u) { r.uid = u.uid; const d = staffDebt(entries, u.uid, u.openingDebt, (u.repays || []).filter((p) => p.payrollRef !== payRef(ym))); if (d.balance > 0 && num(e.instal) > 0) r.adv = Math.min(d.balance, num(e.instal)); } return r; })); setDirty(true);
  };
  const save = async (extra = {}) => {
    const body = { ym, payDate, rows: rows.map((r) => ({ ...r, salary: num(r.salary), ot: num(r.ot), bonus: num(r.bonus), adv: num(r.adv), advOt: num(r.advOt), ss: num(r.ss) })), pvNo: (run && run.pvNo) || "", rvNo: (run && run.rvNo) || "", ts: Date.now(), ...extra };
    await backend().put(R, runKey(ym), body);
    setDirty(false); return body;
  };
  const saveClick = async () => { try { await save(); toast("บันทึกแล้ว"); } catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e.message || e)); } };
  const delRun = async () => { if (confirm(`ลบงวดเงินเดือน ${lab.month} ${lab.year}? (ใบสำคัญ PV ที่สร้างไปแล้วไม่ถูกลบ)`)) { await backend().del(R, runKey(ym)); toast("ลบแล้ว"); } };

  const importReg = async (file) => {
    try {
      const { ym: fy, rows: rr } = await readRegister(file);
      const target = fy || ym; if (fy) setYm(fy);
      const out = rr.map((r) => { const e = emps.find((x) => sameName(x.name, r.name)); const u = matchUser(e ? e.name : r.name, e && e.nick); return { ...blankRow(e), uid: u ? u.uid : "", name: e ? e.name : r.name, salary: r.salary, ot: r.ot, bonus: r.bonus, adv: r.adv, advOt: r.advOt, ss: r.ss }; });
      const pd = fy ? `${target}-25` : payDate;
      if (target === ym) { setRows(out); setPayDate(pd); setDirty(true); } else { pend.current = { ym: target, rows: out, payDate: pd }; setYm(target); }
      toast(`นำเข้า ${out.length} คนจากทะเบียนเงินเดือน — ตรวจแล้วกดบันทึก`);
    } catch (e) { toast(e.message || String(e)); }
  };

  const send = async () => {
    if (!rows.length || !payDate) return toast("ใส่รายชื่อและวันที่จ่ายก่อน");
    if (t.net <= 0) return toast("ยอดสุทธิต้องมากกว่า 0");
    const cats = { salary: cfg.categories.find((c) => /เงินเดือนพนักงาน/.test(c)) || DEFAULT_CATEGORIES[7], ot: cfg.categories.find((c) => /ค่าล่วงเวลา/.test(c)) || DEFAULT_CATEGORIES[8] };
    // หมวดโบนัสแยกจากเงินเดือน: ถ้ายังไม่มี เพิ่มให้อัตโนมัติ
    if (t.bonus > 0) {
      cats.bonus = cfg.categories.find((c) => /โบนัส/.test(c));
      if (!cats.bonus) { cats.bonus = "หมวด 5: ต้นทุน (โบนัสพนักงาน)"; await saveConfig({ ...cfg, categories: [...cfg.categories, cats.bonus] }); }
    }
    const key = payRef(ym);
    // หักเบิกล่วงหน้า: คนที่ผูกบัญชีพนักงานไว้ → สร้าง RV ตัดหนี้; คนที่ยังไม่ผูก → หักในยอด PV
    const rep = rows.map((r) => ({ r, uid: uidOf(r), amt: num(r.adv) + num(r.advOt) })).filter((x) => x.amt > 0);
    const linked = rep.filter((x) => x.uid), unlinked = rep.filter((x) => !x.uid).reduce((a, x) => a + x.amt, 0);
    for (const x of linked) { const d = debtOf(x.r); if (d && x.amt > d.balance + 0.5 && !confirm(`${x.r.nick || x.r.name}: หักเบิกล่วงหน้า ${money(x.amt)} มากกว่าหนี้คงเหลือ ${money(d.balance)}\nบันทึกต่อไหม?`)) return; }
    const lines = pvLines(rows, ym, cats, t.ss + t.adv + t.advOt);
    const old = entries.filter((e) => e.type === "PV" && (e.payrollRef === key || e.ref === key)).sort((a, b) => (a.line || 0) - (b.line || 0));
    const oldRv = rvEntries.slice().sort((a, b) => (a.line || 0) - (b.line || 0));
    if ([...old, ...oldRv].some((e) => e.status === "approved" || e.status === "checked") && !confirm("ใบ PV/RV นี้ผ่านขั้นตอนอนุมัติไปแล้ว ถ้าปรับยอด ใบจะกลับไปเริ่มอนุมัติใหม่ ต้องการปรับไหม?")) return;
    setBusy(true);
    try {
      await save();
      const docNo = old[0] ? old[0].docNo : nextDocNo("PV", payDate, entries, cfg);
      const payBy = Object.entries(t.by).sort((a, b) => b[1] - a[1])[0][0];
      const puts = lines.map((l, i) => ({ id: old[i] ? old[i].id : "e" + uid(), date: payDate, type: "PV", docNo, line: i + 1, company: "", payee: `พนักงาน ${t.n} คน`, desc: l.desc, qty: "", cat: l.cat, ref: key, payrollRef: key, payBy, rec: 0, paid: l.amt, remark: l.remark || "", ts: old[0] ? old[0].ts || Date.now() : Date.now() + i, status: "wait" }));
      const dels = old.slice(lines.length).map((e) => e.id);
      // หักหนี้: บันทึกลงสมุดลูกหนี้ของพนักงาน (ไม่สร้าง RV) งวดเดียวกันส่งซ้ำ = แทนที่ของเดิม
      const changes = {};
      for (const u of new Set([...linked.map((x) => x.uid), ...users.filter((x) => (x.repays || []).some((p) => p.payrollRef === key)).map((x) => x.uid)])) {
        const mine = linked.filter((x) => x.uid === u);
        changes[u] = (oldR) => [...oldR.filter((p) => p.payrollRef !== key), ...mine.map((x) => ({ id: "pr-" + ym + "-" + u, date: payDate, amount: x.amt, note: `หักจากเงินเดือน ${lab.month} ${lab.year}`, method: "salary", payrollRef: key }))];
      }
      if (Object.keys(changes).length) await updateRepays(users, saveUsers, extraAdmins, changes);
      dels.push(...oldRv.map((e) => e.id));
      await write(puts, dels);
      await save({ pvNo: docNo });
      toast(`ส่งเป็น ${docNo} แล้ว · ไปเซ็นที่หน้าอนุมัติ${linked.length ? " · หักหนี้พนักงานในสมุดลูกหนี้แล้ว" : ""}`);
    } catch (e) { toast("ส่งไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
    setBusy(false);
  };

  const monthSel = (
    <div className="inline wrap">
      <label>เดือน <select value={+ym.slice(5)} onChange={(e) => setYm(`${ym.slice(0, 4)}-${String(e.target.value).padStart(2, "0")}`)}>{TH_MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></label>
      <label>ปี พ.ศ. <input type="number" style={{ width: "5.5em" }} value={+ym.slice(0, 4) + 543} onChange={(e) => { const y = +e.target.value - 543; if (y > 1990 && y < 2200) setYm(`${y}-${ym.slice(5)}`); }} /></label>
      <label>วันที่จ่าย <input type="date" value={payDate} disabled={!admin} onChange={(e) => { setPayDate(e.target.value); setDirty(true); }} /></label>
    </div>
  );

  return (
    <>
      <div className="card noprint">
        <div className="row-between wrap">
          <h2 style={{ margin: 0 }}>💰 เงินเดือนพนักงาน</h2>
          <div className="seg"><button className={panel === "" ? "on" : ""} onClick={() => setPanel("")}>ทะเบียนเงินเดือน</button>{admin && <button className={panel === "emps" ? "on" : ""} onClick={() => setPanel("emps")}>👥 รายชื่อพนักงาน</button>}</div>
        </div>
        {panel === "" && <div style={{ marginTop: ".6em" }}>{monthSel}</div>}
      </div>

      {panel === "emps" && admin ? <Emps emps={emps} toast={toast} /> : <>
        {rows.length === 0 ? (
          <div className="card noprint">
            <p className="muted">ยังไม่มีทะเบียนเงินเดือนของ {lab.month} {lab.year}</p>
            {admin && <div className="inline wrap"><button className="btn primary" onClick={create}>＋ สร้างจากรายชื่อพนักงาน</button>
              <label className="btn">📥 นำเข้าทะเบียนเงินเดือนจาก Excel<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && importReg(e.target.files[0]); e.target.value = ""; }} /></label></div>}
          </div>
        ) : (
          <div className="card noprint">
            {admin && <BonusCalc rows={rows} emps={emps} bc={bc} setBc={setBc} payDate={payDate} fund={(allocation(entries, cfg, ym).rows.find((r) => /bonus|โบนัส/i.test(r.name)) || {}).cum} onApply={(res) => { setRows((rs) => rs.map((r, i) => (res[i].off ? r : { ...r, bonus: res[i].bonus }))); setDirty(true); toast("ใส่ช่องโบนัสแล้ว ตรวจและกดบันทึก"); }} />}
            <div className="table-wrap"><table className="tbl pay-edit">
              <thead><tr><th rowSpan={2}>ชื่อ - นามสกุล</th><th colSpan={4}>รายได้</th><th colSpan={4}>รายการหัก</th><th rowSpan={2}>เงินคงเหลือ</th><th rowSpan={2}>จ่ายโดย</th>{admin && <th rowSpan={2} />}</tr>
                <tr><th>เงินเดือน</th><th>OT</th><th>โบนัส</th><th>รวมรายได้</th><th>หักเบิกล่วงหน้า</th><th>หักเบิก OT</th><th>ประกันสังคม</th><th>รวมหัก</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="pay-name">{admin ? <input value={r.name} onChange={(e) => setRow(i, "name", e.target.value)} /> : r.name}
                      {(() => { const d = debtOf(r); if (!d) return uidOf(r) ? null : <div className="muted small">ยังไม่ผูกบัญชีพนักงาน (หนี้ไม่ตัดอัตโนมัติ)</div>; if (d.balance <= 0 && !num(r.adv) && !num(r.advOt)) return null; const ded = num(r.adv) + num(r.advOt); return <div className={`small ${ded > d.balance + 0.5 ? "err-t" : "warn-t"}`}>หนี้คงเหลือ {money(d.balance)}{ded ? ` → หลังหัก ${money(d.balance - ded)}` : ""}{admin && num(r.instal) > 0 && d.balance > 0 && <button className="btn ghost sm" onClick={() => setRow(i, "adv", Math.min(d.balance, num(r.instal)))}>หัก {money(Math.min(d.balance, num(r.instal)))}</button>}</div>; })()}</td>
                    {["salary", "ot", "bonus"].map((k) => <td key={k}>{admin ? <input className="num" inputMode="decimal" value={numIn(r[k])} onChange={(e) => setRow(i, k, e.target.value)} /> : money(r[k])}</td>)}
                    <td className="num"><b>{money(gross(r))}</b></td>
                    {["adv", "advOt", "ss"].map((k) => <td key={k}>{admin ? <input className="num" inputMode="decimal" value={numIn(r[k])} onChange={(e) => setRow(i, k, e.target.value)} /> : money(r[k])}</td>)}
                    <td className="num">{money(deduct(r))}</td>
                    <td className="num"><b>{money(netOf(r))}</b></td>
                    <td>{admin ? <select value={r.payBy} onChange={(e) => setRow(i, "payBy", e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select> : r.payBy}</td>
                    {admin && <td><button className="btn ghost sm" title="เอาออกจากงวดนี้" onClick={() => { setRows((rs) => rs.filter((_, j) => j !== i)); setDirty(true); }}>✕</button></td>}
                  </tr>
                ))}
                <tr className="pay-total"><td>รวมทั้งสิ้น ({t.n} คน)</td><td className="num">{money(t.salary)}</td><td className="num">{money(t.ot)}</td><td className="num">{money(t.bonus)}</td><td className="num">{money(t.gross)}</td><td className="num">{money(t.adv)}</td><td className="num">{money(t.advOt)}</td><td className="num">{money(t.ss)}</td><td className="num">{money(t.ded)}</td><td className="num"><b>{money(t.net)}</b></td><td colSpan={admin ? 2 : 1} /></tr>
              </tbody></table></div>
            {admin && <div className="actions">
              <button className="btn" onClick={() => { setRows((rs) => [...rs, blankRow()]); setDirty(true); }}>＋ เพิ่มแถว</button>
              <button className="btn primary" disabled={!dirty} onClick={saveClick}>💾 บันทึก{dirty ? " *" : ""}</button>
              <button className="btn primary" disabled={busy} onClick={send}>{pvNo ? "🔄 ปรับ PV ตามยอดล่าสุด" : "➡️ ส่งไปอนุมัติจ่าย (สร้าง PV)"}</button>
              <button className="btn ghost" onClick={delRun}>🗑️ ลบงวดนี้</button>
              <label className="btn ghost">📥 นำเข้า Excel ทับ<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && importReg(e.target.files[0]); e.target.value = ""; }} /></label>
            </div>}
            <div className="pay-status">
              {pvNo ? <>ใบสำคัญจ่าย <b>{pvNo}</b> · สถานะ {pvStatus ? STATUS[pvStatus].long : "-"} <button className="btn sm" onClick={() => go("approve", { doc: pvNo })}>เปิดหน้าอนุมัติ</button> <button className="btn sm" onClick={() => go("voucher", { doc: pvNo })}>เปิดใบสำคัญ</button></> : <span className="muted small">ยังไม่ได้ส่งเป็น PV · PV = ยอดจ่ายจริง {money(t.net)} บาท · หักเบิกล่วงหน้าของพนักงานที่ผูกบัญชีไว้ จะบันทึกหักหนี้ในหน้าหนี้พนักงานให้เอง (ไม่ต้องมีใบสำคัญเพิ่ม)</span>}
              <button className="btn primary sm" onClick={() => window.print()}>🖨️ พิมพ์ใบสำคัญ + ทะเบียน</button>
            </div>
            {pvNo && <div style={{ marginTop: ".8em" }}><b>📎 รูปประกอบใบสำคัญจ่าย (สลิปโอน ฯลฯ)</b><Attachments docNo={pvNo} editable={admin} type="PV" payBy="โอน" by={admName} /></div>}
          </div>
        )}

        {rows.length > 0 && <>
          <PayVoucher t={t} lab={lab} payDate={payDate} cfg={cfg} admName={admName} apprName={apprName} />
          <Register rows={rows} t={t} lab={lab} cfg={cfg} />
          {pvNo && <AttachPages docNo={pvNo} caption={`รูปประกอบใบสำคัญจ่าย เดือน ${lab.month} ปี ${lab.year} วันที่จ่าย ${slashDate(payDate)}`} />}
        </>}
      </>}
    </>
  );
}

function BonusCalc({ rows, emps, bc, setBc, payDate, fund, onApply }) {
  const [sel, setSel] = useState({}); // ติ๊กเลือกคนที่ได้โบนัสรอบนี้ (เริ่มต้น: ไม่เลือกใคร)
  const [ov, setOv] = useState({}); // แก้เอง รายแถว: from = นับตั้งแต่วันที่ · months = อายุงาน (เดือน) กรอกเอง
  const info = rows.map((r) => { const e = emps.find((x) => x.id === r.eid || sameName(x.name, r.name)) || {}; return { start: r.start || e.startDate || "", last: e.lastBonus || "" }; });
  const withStart = rows.map((r, i) => {
    const o = ov[i] || {};
    const from = o.from || [info[i].start, info[i].last].filter(Boolean).sort().pop() || "";
    const manual = o.months !== undefined && o.months !== "";
    return { ...r, start: from, mo: manual ? Math.max(0, Math.min(12, num(o.months))) : undefined, manual };
  });
  const pool = bc.pool === "" ? (fund > 0 ? fund : 0) : num(bc.pool);
  const picked = withStart.map((r, i) => ({ ...r, _i: i })).filter((r) => sel[r._i]);
  const calc = calcBonus(picked, { ...bc, pool, ref: payDate });
  const res = withStart.map((r, i) => calc.find((x) => x.r._i === i) || { r, mo: 0, factor: 0, bonus: 0, sal: num(r.salary), off: true });
  const sum = res.reduce((a, x) => a + x.bonus, 0);
  const over = fund != null && sum > fund + 0.5;
  return (
    <details className="card bonus-calc">
      <summary><b>🎁 คำนวณโบนัส (ปรับตามอายุงาน ไม่ครบปีได้สัดส่วน)</b></summary>
      <div className="grid3" style={{ margin: ".6em 0" }}>
        <label>วิธีคิด<select value={bc.method} onChange={(e) => setBc({ ...bc, method: e.target.value })}>
          <option value="months">กี่เดือนของเงินเดือน × อายุงาน/12</option>
          <option value="pool">แบ่งยอดตั้งต้น ตามเงินเดือน × อายุงาน</option></select></label>
        {bc.method === "months" ? <label>กี่เดือนของเงินเดือน<input inputMode="decimal" className="num" value={bc.k} onChange={(e) => setBc({ ...bc, k: e.target.value })} /></label>
          : <label>ยอดตั้งต้น (บาท) <span className="muted small">เว้นว่าง = ยอดกอง Bonus {fund != null ? money(fund) : "-"}</span><input inputMode="decimal" className="num" value={bc.pool} onChange={(e) => setBc({ ...bc, pool: e.target.value })} placeholder={fund > 0 ? String(fund) : ""} /></label>}
        <label>ปัดเศษ<select value={bc.round} onChange={(e) => setBc({ ...bc, round: +e.target.value })}><option value={0}>ไม่ปัด</option><option value={10}>ปัด 10 บาท</option><option value={100}>ปัด 100 บาท</option><option value={500}>ปัด 500 บาท</option></select></label>
      </div>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>ได้โบนัส</th><th>พนักงาน</th><th>นับตั้งแต่วันที่</th><th className="num">อายุงาน (เดือน) กรอกเองได้</th><th className="num">สัดส่วน</th><th className="num">เงินเดือน</th><th className="num">โบนัส</th></tr></thead>
        <tbody>{res.map((x, i) => <tr key={i} className={x.off ? "dim" : ""}><td><input type="checkbox" checked={!!sel[i]} onChange={(e) => setSel({ ...sel, [i]: e.target.checked })} aria-label="ได้โบนัสรอบนี้" /></td><td>{x.r.name}</td><td><input type="date" value={(ov[i] || {}).from || x.r.start || ""} onChange={(e) => setOv({ ...ov, [i]: { ...ov[i], from: e.target.value, months: "" } })} />{!x.r.start && !x.r.manual && <div className="warn-t small">ไม่มีวันที่ (นับเต็มปี)</div>}</td><td className="num"><input className="num" style={{ width: "5em" }} inputMode="decimal" value={(ov[i] || {}).months ?? ""} placeholder={String(x.mo)} onChange={(e) => setOv({ ...ov, [i]: { ...ov[i], months: e.target.value } })} />{!x.r.manual && x.mo >= 12 ? "+" : ""}</td><td className="num">{Math.round(x.factor * 100)}%</td><td className="num">{money(x.sal)}</td><td className="num"><b>{x.off ? "-" : money(x.bonus)}</b></td></tr>)}
          <tr className="pay-total"><td colSpan={6}>รวมโบนัส (อายุงานนับถึง {payDate ? thaiDate(payDate) : "-"})</td><td className="num">{money(sum)}</td></tr></tbody></table></div>
      {fund != null && <p className={`small ${over ? "err-t" : "muted"}`}>ยอดกอง Bonus คงเหลือ {money(fund)} บาท{over ? ` · โบนัสรวมเกินกองอยู่ ${money(sum - fund)} บาท` : ` · หลังจ่ายเหลือ ${money(fund - sum)} บาท`}</p>}
      {picked.length === 0 && <p className="warn-t small">ติ๊ก ☑ ชื่อคนที่จะได้โบนัสรอบนี้ก่อน (ตอนนี้ยังไม่ได้เลือกใคร · คนที่ไม่ติ๊กจะไม่ได้โบนัสและไม่ถูกนับในการแบ่ง)</p>}
      <button className="btn primary sm" disabled={picked.length === 0} onClick={() => onApply(res)}>ใส่ในช่อง “โบนัส” ของ {picked.length} คนที่เลือก</button>
    </details>
  );
}

function PayVoucher({ t, lab, payDate, cfg, admName, apprName }) {
  const Row = ({ l, v, b }) => v ? <div className="pv-r"><span>{l}</span><span className="pv-n">{money(v)}</span><span>บาท</span></div> : null;
  return (
    <article className="paper pay-voucher">
      <h1>{cfg.biz.name || "ใบสำคัญจ่ายเงินเดือน"}</h1>
      <h2>ใบสำคัญจ่าย เดือน {lab.month} {lab.year} วันที่จ่าย ({slashDate(payDate)})</h2>
      <hr />
      <b>รายละเอียด</b>
      <div className="pv-sec">
        <h3>รายการ จ่าย</h3>
        <Row l="เงินเดือน" v={t.salary} /><Row l="โอที" v={t.ot} /><Row l="โบนัส" v={t.bonus} />
        <div className="pv-r pv-sub"><span /><span className="pv-n">{money(t.gross)}</span><span>บาท</span></div>
        <h3>รายการ หัก</h3>
        <Row l="ประกันสังคม" v={t.ss} /><Row l="หักเบิกล่วงหน้า" v={t.adv} /><Row l="หักเบิกล่วงหน้า OT" v={t.advOt} />
        <div className="pv-r pv-sub"><span /><span className="pv-n">{money(t.ded)}</span><span>บาท</span></div>
      </div>
      <div className="pv-r pv-total"><b>รับทั้งสิ้น</b><span className="pv-n"><b>{money(t.net)}</b></span><span>บาท</span></div>
      <hr />
      <div className="pv-cnt">จำนวนพนักงาน <b>{t.n}</b> คน</div>
      <div className="pv-sec"><h3 className="pv-u">สรุปรายละเอียดการจ่ายเงิน</h3>
        <div className="pv-r"><span>เข้าบัญชี (โอน)</span><span className="pv-n">{money(t.by["โอน"] || 0)}</span><span>บาท</span></div>
        <div className="pv-r"><span>เช็ค</span><span className="pv-n">{money(t.by["เช็ค"] || 0)}</span><span>บาท</span></div>
        <div className="pv-r"><span>เงินสด</span><span className="pv-n">{money(t.by["เงินสด"] || 0)}</span><span>บาท</span></div>
        <div className="pv-r pv-sub pv-dbl"><span>รวมทั้งหมด</span><span className="pv-n">{money(t.net)}</span><span>บาท</span></div>
      </div>
      <div className="pv-sign">
        {[["Prepared by", admName], ["Verified by", ""], ["Approved by", apprName]].map(([l, n]) => <div key={l}><div className="sig-line" /><div>{l}</div>{n && <div className="small">({n})</div>}<div className="small">____ / ______ / ____</div></div>)}
      </div>
    </article>
  );
}

function Register({ rows, t, lab, cfg }) {
  return (
    <article className="paper pay-reg">
      <h2 style={{ margin: 0 }}>{cfg.biz.name}</h2>
      <div>เงินเดือน ประจำเดือน {lab.month} {lab.year}</div>
      <table className="tbl reg-tbl">
        <thead><tr><th rowSpan={2}>ชื่อ - นามสกุล</th><th colSpan={4}>รายได้</th><th colSpan={4}>รายการหัก</th><th rowSpan={2}>เงินคงเหลือ</th><th rowSpan={2}>จ่ายโดย</th></tr>
          <tr><th>เงินเดือน</th><th>OT</th><th>โบนัส</th><th>รวมรายได้</th><th>หักเบิกล่วงหน้า</th><th>หักเบิกล่วงหน้า OT</th><th>ประกันสังคม</th><th>รวมรายการหัก</th></tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}><td>{r.name}</td><td className="num">{money(r.salary)}</td><td className="num">{money(r.ot)}</td><td className="num">{money(r.bonus)}</td><td className="num">{money(gross(r))}</td><td className="num">{money(r.adv)}</td><td className="num">{money(r.advOt)}</td><td className="num">{money(r.ss)}</td><td className="num">{money(deduct(r))}</td><td className="num"><b>{money(netOf(r))}</b></td><td>{r.payBy}</td></tr>)}
          <tr className="pay-total"><td>รวมทั้งสิ้น</td><td className="num">{money(t.salary)}</td><td className="num">{money(t.ot)}</td><td className="num">{money(t.bonus)}</td><td className="num">{money(t.gross)}</td><td className="num">{money(t.adv)}</td><td className="num">{money(t.advOt)}</td><td className="num">{money(t.ss)}</td><td className="num">{money(t.ded)}</td><td className="num"><b>{money(t.net)}</b></td><td /></tr>
        </tbody></table>
    </article>
  );
}

function Emps({ emps, toast }) {
  const [list, setList] = useState(() => emps.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, "th")));
  const set = (i, k, v) => setList((l) => l.map((e, j) => (j === i ? { ...e, [k]: v } : e)));
  const saveAll = async () => {
    try { for (const [i, e] of list.entries()) { if (!e.name.trim()) continue; await backend().put(E, e.id, { ...e, name: e.name.trim(), salary: num(e.salary), ss: num(e.ss), instal: num(e.instal), order: i }); } toast("บันทึกรายชื่อแล้ว"); }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
  };
  const del = async (e, i) => { if (!confirm(`ลบ ${e.name || "แถวนี้"}?`)) return; if (emps.some((x) => x.id === e.id)) await backend().del(E, e.id); setList((l) => l.filter((_, j) => j !== i)); };
  const imp = async (file) => {
    try {
      const rs = await readEmployees(file);
      const add = rs.filter((r) => !list.some((e) => sameName(e.name, r.name))).map((r) => ({ id: "m" + uid(), ...r }));
      setList((l) => [...l, ...add]); toast(`พบ ${rs.length} คน · เพิ่มใหม่ ${add.length} คน — ตรวจแล้วกดบันทึก`);
    } catch (e) { toast(e.message || String(e)); }
  };
  return (
    <div className="card noprint">
      <h3>👥 รายชื่อพนักงาน (ใช้สร้างทะเบียนเงินเดือนแต่ละเดือน)</h3>
      <div className="table-wrap"><table className="tbl">
        <thead><tr><th>ชื่อ - นามสกุล</th><th>ชื่อเล่น</th><th>ตำแหน่ง</th><th>เงินเดือน</th><th>ประกันสังคม/เดือน</th><th>วันเริ่มงาน</th><th>จ่ายโบนัสล่าสุด</th><th>ผ่อนหักหนี้/เดือน</th><th>จ่ายโดย</th><th>ใช้งาน</th><th /></tr></thead>
        <tbody>{list.map((e, i) => (
          <tr key={e.id}>
            <td><input value={e.name} onChange={(x) => set(i, "name", x.target.value)} /></td>
            <td><input style={{ width: "6em" }} value={e.nick || ""} onChange={(x) => set(i, "nick", x.target.value)} /></td>
            <td><input value={e.position || ""} onChange={(x) => set(i, "position", x.target.value)} /></td>
            <td><input className="num" inputMode="decimal" value={numIn(e.salary)} onChange={(x) => set(i, "salary", x.target.value)} /></td>
            <td><input className="num" inputMode="decimal" value={numIn(e.ss)} onChange={(x) => set(i, "ss", x.target.value)} /></td>
            <td><input type="date" value={e.startDate || ""} onChange={(x) => set(i, "startDate", x.target.value)} /></td>
            <td><input type="date" value={e.lastBonus || ""} onChange={(x) => set(i, "lastBonus", x.target.value)} title="ถ้าเคยได้โบนัสแล้ว ใส่วันที่จ่ายครั้งล่าสุด อายุงานจะนับต่อจากวันนั้น" /></td>
            <td><input className="num" inputMode="decimal" value={numIn(e.instal)} onChange={(x) => set(i, "instal", x.target.value)} placeholder="0" /></td>
            <td><select value={e.payBy || "โอน"} onChange={(x) => set(i, "payBy", x.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select></td>
            <td><input type="checkbox" checked={e.active !== false} onChange={(x) => set(i, "active", x.target.checked)} /></td>
            <td><button className="btn ghost sm" onClick={() => del(e, i)}>🗑️</button></td>
          </tr>))}</tbody></table></div>
      <div className="actions">
        <button className="btn" onClick={() => setList((l) => [...l, { id: "m" + uid(), name: "", nick: "", position: "", salary: 0, ss: 0, payBy: "โอน", active: true }])}>＋ เพิ่มพนักงาน</button>
        <label className="btn">📥 นำเข้าจากไฟล์ประวัติพนักงาน (Excel)<input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { e.target.files[0] && imp(e.target.files[0]); e.target.value = ""; }} /></label>
        <button className="btn primary" onClick={saveAll}>💾 บันทึกรายชื่อ</button>
      </div>
      <p className="muted small">ข้อมูลเงินเดือนเก็บในฐานข้อมูลส่วนตัว (Firebase) เห็นเฉพาะผู้ดูแลระบบและผู้อนุมัติ ไม่ถูกเก็บในโค้ดบนเว็บสาธารณะ</p>
    </div>
  );
}
