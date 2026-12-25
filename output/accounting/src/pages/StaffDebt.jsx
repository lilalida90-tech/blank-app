import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { staffDebt, isDebtCat, money, num, thaiDate, todayISO, STATUS, partyOf, uid } from "../core/logic.js";
import { mirrorStaff, updateRepays } from "../core/staffrepay.js";
import { statementRows, drawDebtImage } from "../core/debtimage.js";

// หนี้พนักงานคงเหลือ: อานาและเจ้านายเห็นทุกคน · พนักงานเห็นเฉพาะของตัวเอง (ในหน้าขอเบิก/ยืม)
export default function StaffDebt() {
  const { entries, users, role, saveUsers, extraAdmins, write, toast, cfg, go } = useApp();
  const [ded, setDed] = useState(null);
  const [stmt, setStmt] = useState(null); // uid ของคนที่ดูใบสรุป หรือ "all"
  const expenseCats = cfg.categories.filter((c) => /^หมวด 5/.test(c));
  // แก้รายการที่ไม่ใช่หนี้: เปลี่ยนหมวดเป็นค่าใช้จ่ายจริง (เช่น ค่าล่วงเวลา) หรือยกเลิกการผูกกับพนักงานคนนี้
  const fixItem = async (e, v) => {
    if (!v) return;
    const lines = entries.filter((x) => x.docNo === e.docNo);
    if (v === "__unlink") {
      if (!confirm(`${e.docNo} ไม่ใช่รายการของพนักงานคนนี้? (ยกเลิกการผูก)`)) return;
      await write(lines.map((x) => ({ ...x, ownerUid: "" })), []);
      return toast(`ยกเลิกการผูก ${e.docNo} แล้ว`);
    }
    if (!confirm(`${e.docNo} ไม่ใช่หนี้ เปลี่ยนหมวดเป็น\n“${v}”?\n(ยอดเงินและการอนุมัติไม่เปลี่ยน)`)) return;
    await write(lines.map((x) => ({ ...x, cat: v, kind: x.type === "PC" ? "reimburse" : x.kind || "" })), []);
    toast(`เปลี่ยนหมวด ${e.docNo} แล้ว ไม่นับเป็นหนี้`);
  };
  const admin = role === "admin";
  const staff = users.filter((u) => u.role === "staff");
  const [open, setOpen] = useState("");
  const [edit, setEdit] = useState(null);

  const rows = useMemo(() => staff.map((u) => ({ u, d: staffDebt(entries, u.uid, u.openingDebt, u.repays) })), [staff, entries]);
  const total = rows.reduce((s, r) => s + r.d.balance, 0);
  const stmtData = useMemo(() => {
    if (!stmt) return null;
    if (stmt === "all") return { title: "สรุปหนี้พนักงานคงเหลือ", who: "ทุกคน", balance: total, all: rows.map(({ u, d }) => ({ name: u.nick || u.fullName, d })) };
    const r = rows.find((x) => x.u.uid === stmt); if (!r) return null;
    return { title: `บัญชีลูกหนี้ (${r.u.nick || r.u.fullName})`, who: r.u.fullName, balance: r.d.balance, rows: statementRows(r.d, r.u) };
  }, [stmt, rows, total]);
  const stmtImage = async (share) => {
    try {
      const rws = stmtData.all ? stmtData.all.map((x, i) => ({ date: "", desc: `${x.name} · ยกมา ${money(x.d.opening)} / เบิก-ยืม ${money(x.d.borrowed)} / หักและคืน ${money(x.d.cleared + x.d.returned + x.d.repaid)}`, add: x.d.borrowed + Math.max(0, x.d.opening), pay: x.d.cleared + x.d.returned + x.d.repaid + Math.max(0, -x.d.opening), bal: x.d.balance })) : stmtData.rows;
      const blob = await drawDebtImage({ title: stmtData.title, sub: `Data Design Team · ณ วันที่ ${thaiDate(todayISO())}`, rows: rws, balance: stmtData.balance, fmtDate: thaiDate });
      const file = new File([blob], `${stmtData.title}-${todayISO()}.png`, { type: "image/png" });
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: stmtData.title });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("บันทึกรูปแล้ว"); }
    } catch (e) { if (!e || e.name !== "AbortError") toast("สร้างรูปไม่สำเร็จ: " + (e.message || e)); }
  };
  // รายการลูกหนี้พนักงานในบัญชีที่ยังไม่ได้ระบุว่าเป็นของใคร (เช่น ข้อมูลเก่าจาก Excel)
  const loose = useMemo(() => entries.filter((e) => !e.ownerUid && (isDebtCat(e.cat) && (e.type === "PC" || e.type === "PV" || e.type === "RV"))).sort((a, b) => b.date.localeCompare(a.date)), [entries]);

  const saveOpening = async () => {
    const list = users.map((u) => (u.id === edit.id ? { ...u, openingDebt: (edit.sign === "-" ? -1 : 1) * Math.abs(num(edit.amount)), openingDate: edit.date, openingNote: edit.note.trim() } : u));
    await saveUsers(list, extraAdmins);
    const u = list.find((x) => x.id === edit.id);
    if (u.uid) await mirrorStaff(u);
    setEdit(null); toast("บันทึกยอดยกมาแล้ว");
  };
  // หักหนี้ในระบบ: แค่บันทึกลงสมุดลูกหนี้ของพนักงาน (เหมือนเขียนในสมุด) ไม่สร้างใบสำคัญ ไม่ต้องอนุมัติ ไม่กระทบเงินสด
  const saveDeduct = async () => {
    const amt = num(ded.amount);
    if (!amt || amt <= 0) return toast("ใส่จำนวนเงินที่หัก");
    if (ded.type !== "borrow" && amt > ded.balance + 0.5 && !confirm(`หัก ${money(amt)} มากกว่าหนี้คงเหลือ ${money(ded.balance)} บันทึกต่อไหม?`)) return;
    try {
      await updateRepays(users, saveUsers, extraAdmins, { [ded.uid]: (old) => [...old, { id: "r" + uid(), type: ded.type === "borrow" ? "borrow" : "repay", date: ded.date, amount: amt, note: ded.note.trim(), method: "salary" }] });
      setDed(null); toast(`${ded.type === "borrow" ? "บันทึกยืม" : "หักหนี้"} ${ded.name} ${money(amt)} บาท แล้ว`);
    } catch (er) { toast("บันทึกไม่สำเร็จ: " + ((er && er.code) || er.message || er)); }
  };
  const delRepay = async (u, id) => {
    if (!confirm("ลบรายการนี้ออกจากสมุดลูกหนี้?")) return;
    await updateRepays(users, saveUsers, extraAdmins, { [u.uid]: (old) => old.filter((r) => r.id !== id) });
    toast("ลบแล้ว");
  };
  const link = async (e, uid) => {
    if (!uid) return;
    const u = staff.find((x) => x.uid === uid);
    await write(entries.filter((x) => x.docNo === e.docNo).map((x) => ({ ...x, ownerUid: uid })), []);
    toast(`ผูก ${e.docNo} กับ ${u.nick || u.fullName} แล้ว`);
  };

  if (staff.length === 0) return <div className="card muted">ยังไม่มีพนักงานในหน้า 🪪 Licence</div>;

  return (
    <div className="staffdebt">
      {stmtData && (
        <section className="card noprint stmt-bar">
          <div className="row-between wrap"><b>📄 {stmtData.title}</b>
            <div className="inline wrap"><button className="btn primary sm" onClick={() => window.print()}>🖨️ พิมพ์ / บันทึกเป็น PDF</button><button className="btn sm" onClick={() => stmtImage(false)}>🖼️ บันทึกเป็นรูป</button><button className="btn sm" onClick={() => stmtImage(true)}>📤 แชร์รูป</button><button className="btn ghost sm" onClick={() => setStmt(null)}>ปิด</button></div></div>
        </section>
      )}
      {stmtData && (
        <article className="paper debt-paper">
          <h1>{stmtData.title}</h1>
          <div className="small muted">{stmtData.who === "ทุกคน" ? "พนักงานทุกคน" : stmtData.who} · ณ วันที่ {thaiDate(todayISO())}</div>
          <table className="tbl debt-tbl">
            {stmtData.all ? <>
              <thead><tr><th>พนักงาน</th><th className="num">ยกมา</th><th className="num">เบิก/ยืม</th><th className="num">เคลียร์บิล</th><th className="num">คืนเงิน</th><th className="num">หักหนี้</th><th className="num">คงเหลือ</th></tr></thead>
              <tbody>{stmtData.all.map((x, i) => <tr key={i}><td>{x.name}</td><td className="num">{money(x.d.opening)}</td><td className="num">{money(x.d.borrowed)}</td><td className="num">{money(x.d.cleared)}</td><td className="num">{money(x.d.returned)}</td><td className="num">{money(x.d.repaid)}</td><td className="num"><b>{money(x.d.balance)}</b></td></tr>)}
                <tr className="pay-total"><td colSpan={6}>รวมทั้งสิ้น</td><td className="num">{money(stmtData.balance)}</td></tr></tbody>
            </> : <>
              <thead><tr><th>ที่</th><th>วันที่</th><th>รายการ</th><th className="num">ยอด (เพิ่มหนี้)</th><th className="num">ยอดชำระ</th><th className="num">ยอดคงเหลือ</th></tr></thead>
              <tbody>{stmtData.rows.map((r, i) => <tr key={i} className={r.dim ? "dim" : ""}><td>{i + 1}</td><td className="nowrap">{r.date ? thaiDate(r.date) : "-"}</td><td>{r.desc}</td><td className="num">{r.add ? money(r.add) : ""}</td><td className="num">{r.pay ? money(r.pay) : ""}</td><td className="num"><b>{r.dim ? "" : money(r.bal)}</b></td></tr>)}
                <tr className="pay-total"><td colSpan={5}>หนี้คงเหลือ</td><td className="num">{money(stmtData.balance)}</td></tr></tbody>
            </>}
          </table>
        </article>
      )}
      <div className={stmtData ? "noprint" : ""}>
      <section className="card">
        <div className="row-between wrap"><h2>👷 หนี้พนักงานคงเหลือ</h2><div className="inline wrap"><b className="kpi-v sm">รวม {money(total)} บาท</b><button className="btn sm" onClick={() => { setStmt("all"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>📄 PDF / รูปสรุปทุกคน</button></div></div>
        <p className="muted small">หนี้ = ยอดยกมา + เบิกเงินทดรอง/ยืมเงิน − เคลียร์บิล (CL) − คืนเงิน (RV) · นับเฉพาะใบที่อนุมัติแล้ว · ไม่นับ “เบิกคืน” ที่พนักงานสำรองจ่ายไปก่อน · พนักงานแต่ละคนเห็นเฉพาะของตัวเอง</p>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>พนักงาน</th><th className="num">ยกมา</th><th className="num">เบิก/ยืม</th><th className="num">เคลียร์บิล</th><th className="num">คืนเงิน</th><th className="num">คงเหลือ</th><th className="num">รออนุมัติ</th><th /></tr></thead>
            <tbody>
              {rows.map(({ u, d }) => (
                <tr key={u.id} className={open === u.id ? "sel" : ""}>
                  <td><b>{u.nick || u.fullName}</b><div className="muted small">{u.fullName} · {u.position || "พนักงาน"}</div></td>
                  <td className="num">{money(d.opening)}</td><td className="num">{money(d.borrowed)}</td><td className="num">{money(d.cleared)}</td><td className="num">{money(d.returned)}</td>
                  <td className="num"><b className={d.balance > 0 ? "warn-t" : ""}>{money(d.balance)}</b></td>
                  <td className="num muted">{d.pending ? money(d.pending) : "-"}</td>
                  <td className="nowrap"><button className="btn ghost sm" onClick={() => { setStmt(u.uid); window.scrollTo({ top: 0, behavior: "smooth" }); }}>📄 ใบสรุป</button><button className="btn ghost sm" onClick={() => setOpen(open === u.id ? "" : u.id)}>{open === u.id ? "ซ่อน" : "ดูรายการ"}</button>
                    {admin && <button className="btn ghost sm" onClick={() => setDed({ type: "repay", uid: u.uid, name: u.nick || u.fullName, balance: d.balance, amount: "", date: todayISO(), method: "salary", note: "", loanNo: (d.items.find((i) => i.kind === "borrow") || {}).e ? d.items.find((i) => i.kind === "borrow").e.docNo : "" })}>➖ หักคืน</button>}
                    {admin && <button className="btn ghost sm" onClick={() => setDed({ type: "borrow", uid: u.uid, name: u.nick || u.fullName, balance: d.balance, amount: "", date: todayISO(), note: "" })}>➕ ยืม</button>}
                    {admin && <button className="btn ghost sm" onClick={() => setEdit({ id: u.id, name: u.nick || u.fullName, amount: u.openingDebt ? Math.abs(u.openingDebt) : "", sign: u.openingDebt < 0 ? "-" : "+", date: u.openingDate || todayISO(), note: u.openingNote || "" })}>ยอดยกมา</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {ded && (
        <section className="card">
          <h3>{ded.type === "borrow" ? "➕ บันทึกยืมเงิน" : "➖ บันทึกหักคืน"} · {ded.name} <span className="muted small">(หนี้คงเหลือ {money(ded.balance)} บาท)</span></h3>
          <div className="grid3">
            <label>{ded.type === "borrow" ? "จำนวนเงินที่ยืม (บาท)" : "จำนวนเงินที่หัก (บาท)"}<input inputMode="decimal" className="num" value={ded.amount} onChange={(e) => setDed({ ...ded, amount: e.target.value })} autoFocus /></label>
            <label>วันที่<input type="date" value={ded.date} onChange={(e) => setDed({ ...ded, date: e.target.value })} /></label>
            <label>หมายเหตุ<input value={ded.note} onChange={(e) => setDed({ ...ded, note: e.target.value })} placeholder={ded.type === "borrow" ? "เช่น ยืมซื้อคอม ใบเสร็จ 30/07/69" : "เช่น หักจาก OT คืนมา (ส.ค.) / โอนคืน (ก.ย.)"} /></label>
          </div>
          <p className="muted small">แค่บันทึกลงสมุดลูกหนี้ของ {ded.name} เหมือนเขียนในสมุด ไม่ต้องสร้างใบสำคัญและไม่ต้องอนุมัติ{ded.type === "borrow" ? " หนี้เพิ่มทันที (ถ้าเป็นเงินที่จ่ายออกจริง ให้ลงใบสำคัญจ่ายในสมุดบัญชีด้วย)" : " หนี้ลดทันที"}</p>
          <div className="actions"><button className="btn primary" onClick={saveDeduct}>💾 บันทึกการหักหนี้</button><button className="btn" onClick={() => setDed(null)}>ยกเลิก</button></div>
        </section>
      )}

      {edit && (
        <section className="card">
          <h3>ยอดหนี้ยกมาของ {edit.name}</h3>
          <p className="muted small">ใช้กับหนี้เก่าก่อนเริ่มใช้ระบบ (ไม่ตัดยอดเงินสด) · ถ้ามีใบเก่าอยู่ในบัญชีแล้ว ให้ใช้ “ผูกรายการเก่า” ด้านล่างแทน จะได้ไม่นับซ้ำ</p>
          <div className="grid3">
            <label>ยอดนี้คือ
              <select value={edit.sign || "+"} onChange={(e) => setEdit({ ...edit, sign: e.target.value })}>
                <option value="+">➕ หนี้ค้างยกมา (เพิ่มหนี้)</option>
                <option value="-">➖ ชำระคืนแล้ว / หักแล้ว (ลดหนี้)</option>
              </select></label>
            <label>จำนวนเงิน (บาท)<input inputMode="decimal" className="num" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} /></label>
            <label>ณ วันที่<input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
            <label>หมายเหตุ<input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="เช่น ยืมเงินสด ต.ค. 69 ยังไม่คืน" /></label>
          </div>
          <div className="actions"><button className="btn primary" onClick={saveOpening}>💾 บันทึก</button><button className="btn" onClick={() => setEdit(null)}>ยกเลิก</button></div>
        </section>
      )}

      {rows.filter(({ u }) => u.id === open).map(({ u, d }) => (
        <section className="card" key={u.id}>
          <h3>รายการของ {u.nick || u.fullName}</h3>
          {d.opening !== 0 && <p>{d.opening < 0 ? "ชำระคืนแล้วก่อนใช้ระบบ" : "ยอดยกมา"} {money(Math.abs(d.opening))} บาท{u.openingDate && ` ณ ${thaiDate(u.openingDate)}`}{u.openingNote && ` · ${u.openingNote}`}</p>}
          {d.items.length === 0 ? <p className="muted">ไม่มีรายการ</p> : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>วันที่</th><th>เลขที่</th><th>รายการ</th><th className="num">เพิ่มหนี้</th><th className="num">ลดหนี้</th>{admin && <th>ไม่ใช่หนี้?</th>}</tr></thead>
                <tbody>
                  {d.items.map(({ e, kind, amt, pending, repayId }) => (
                    <tr key={e.id} className={pending ? "dim" : ""}>
                      <td className="nowrap">{thaiDate(e.date)}</td><td className="nowrap">{e.docNo}</td>
                      <td>{e.desc}{pending && e.status && <span className={`status ${STATUS[e.status].cls}`}> {STATUS[e.status].label}</span>}</td>
                      <td className="num">{kind === "borrow" ? money(amt) : ""}</td><td className="num">{kind !== "borrow" ? money(amt) : ""}</td>
                      {admin && <td>{repayId && <button className="btn ghost sm" onClick={() => delRepay(u, repayId)}>🗑️ ลบ</button>}{kind === "borrow" && !repayId && (
                        <select defaultValue="" onChange={(ev) => { fixItem(e, ev.target.value); ev.target.value = ""; }} aria-label="แก้รายการ">
                          <option value="">— แก้ —</option>
                          <optgroup label="ไม่ใช่หนี้ เปลี่ยนหมวดเป็น">{expenseCats.map((c) => <option key={c} value={c}>{c.replace(/^หมวด 5: /, "")}</option>)}</optgroup>
                          <option value="__unlink">ไม่ใช่ของคนนี้ (ยกเลิกการผูก)</option>
                        </select>
                      )}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}

      {admin && loose.length > 0 && (
        <section className="card">
          <h3>ผูกรายการเก่า (หมวดลูกหนี้พนักงาน ที่ยังไม่ได้ระบุว่าเป็นของใคร)</h3>
          <p className="muted small">เลือกชื่อพนักงาน รายการนั้น (ทั้งใบ) จะไปขึ้นในยอดหนี้และหน้าของพนักงานคนนั้น</p>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>วันที่</th><th>เลขที่</th><th>ผู้รับ/ผู้จ่าย</th><th>รายการ</th><th className="num">จำนวน</th><th>เป็นของ</th></tr></thead>
              <tbody>
                {loose.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{thaiDate(e.date)}</td><td className="nowrap">{e.docNo}</td><td>{partyOf(e) || "-"}</td><td>{e.desc}</td>
                    <td className="num">{money(num(e.paid) || num(e.rec))}</td>
                    <td><select defaultValue="" onChange={(ev) => link(e, ev.target.value)}><option value="">— เลือก —</option>{staff.filter((u) => u.uid).map((u) => <option key={u.uid} value={u.uid}>{u.nick || u.fullName}</option>)}</select></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
