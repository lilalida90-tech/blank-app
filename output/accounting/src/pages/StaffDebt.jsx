import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { staffDebt, isDebtCat, money, num, thaiDate, todayISO, STATUS, partyOf, nextDocNo, recvCat, uid } from "../core/logic.js";

// หนี้พนักงานคงเหลือ: อานาและเจ้านายเห็นทุกคน · พนักงานเห็นเฉพาะของตัวเอง (ในหน้าขอเบิก/ยืม)
export default function StaffDebt() {
  const { entries, users, role, saveUsers, extraAdmins, write, toast, cfg, go } = useApp();
  const [ded, setDed] = useState(null);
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

  const rows = useMemo(() => staff.map((u) => ({ u, d: staffDebt(entries, u.uid, u.openingDebt) })), [staff, entries]);
  const total = rows.reduce((s, r) => s + r.d.balance, 0);
  // รายการลูกหนี้พนักงานในบัญชีที่ยังไม่ได้ระบุว่าเป็นของใคร (เช่น ข้อมูลเก่าจาก Excel)
  const loose = useMemo(() => entries.filter((e) => !e.ownerUid && (isDebtCat(e.cat) && (e.type === "PC" || e.type === "PV" || e.type === "RV"))).sort((a, b) => b.date.localeCompare(a.date)), [entries]);

  const saveOpening = async () => {
    const list = users.map((u) => (u.id === edit.id ? { ...u, openingDebt: (edit.sign === "-" ? -1 : 1) * Math.abs(num(edit.amount)), openingDate: edit.date, openingNote: edit.note.trim() } : u));
    await saveUsers(list, extraAdmins);
    const u = list.find((x) => x.id === edit.id);
    if (u.uid) await backend().put("acct_staff", u.uid, { userId: u.id, fullName: u.fullName, nick: u.nick, position: u.position, username: u.username, phone: u.phone, openingDebt: u.openingDebt, openingDate: u.openingDate, openingNote: u.openingNote });
    setEdit(null); toast("บันทึกยอดยกมาแล้ว");
  };
  // หักหนี้ในระบบ: สร้างใบ RV ตัดลูกหนี้ของพนักงาน (หักจากเงินเดือน/OT ไม่มีเงินสดเข้าออก · โอนคืน/เงินสด มีเงินเข้าจริง)
  const saveDeduct = async () => {
    const amt = num(ded.amount);
    if (!amt || amt <= 0) return toast("ใส่จำนวนเงินที่หัก");
    if (amt > ded.balance + 0.5 && !confirm(`หัก ${money(amt)} มากกว่าหนี้คงเหลือ ${money(ded.balance)} บันทึกต่อไหม?`)) return;
    const noCash = ded.method === "salary";
    const docNo = nextDocNo("RV", ded.date, entries, cfg);
    const e = { id: "e" + uid(), date: ded.date, type: "RV", docNo, line: 1, company: "", payee: ded.name, desc: `${noCash ? "หักหนี้จากเงินเดือน/OT" : ded.method === "cash" ? "รับเงินสดคืนหนี้" : "โอนคืนหนี้"} ${ded.name}${ded.note ? " · " + ded.note : ""}`, qty: "", cat: recvCat(cfg), ref: ded.loanNo || "", payBy: noCash ? "" : ded.method === "cash" ? "เงินสด" : "โอน", rec: amt, paid: 0, remark: noCash ? "หักในระบบ ไม่มีเงินสดรับจริง" : "", ts: Date.now(), status: "wait", ownerUid: ded.uid, noCash };
    try { await write([e], []); setDed(null); toast(`สร้าง ${docNo} แล้ว · รอเซ็นอนุมัติ ถึงจะหักหนี้`); } catch (er) { toast("บันทึกไม่สำเร็จ: " + ((er && er.code) || er.message || er)); }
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
      <section className="card">
        <div className="row-between"><h2>👷 หนี้พนักงานคงเหลือ</h2><b className="kpi-v sm">รวม {money(total)} บาท</b></div>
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
                  <td className="nowrap"><button className="btn ghost sm" onClick={() => setOpen(open === u.id ? "" : u.id)}>{open === u.id ? "ซ่อน" : "ดูรายการ"}</button>
                    {admin && <button className="btn ghost sm" onClick={() => setDed({ uid: u.uid, name: u.nick || u.fullName, balance: d.balance, amount: "", date: todayISO(), method: "salary", note: "", loanNo: (d.items.find((i) => i.kind === "borrow") || {}).e ? d.items.find((i) => i.kind === "borrow").e.docNo : "" })}>➖ หักหนี้</button>}
                    {admin && <button className="btn ghost sm" onClick={() => setEdit({ id: u.id, name: u.nick || u.fullName, amount: u.openingDebt ? Math.abs(u.openingDebt) : "", sign: u.openingDebt < 0 ? "-" : "+", date: u.openingDate || todayISO(), note: u.openingNote || "" })}>ยอดยกมา</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {ded && (
        <section className="card">
          <h3>➖ หักหนี้ของ {ded.name} <span className="muted small">(หนี้คงเหลือ {money(ded.balance)} บาท)</span></h3>
          <div className="grid3">
            <label>วิธีหัก
              <select value={ded.method} onChange={(e) => setDed({ ...ded, method: e.target.value })}>
                <option value="salary">หักจากเงินเดือน/OT (ไม่มีเงินสดรับจริง)</option>
                <option value="transfer">โอนคืนเข้าบัญชี (รับเงินจริง)</option>
                <option value="cash">รับเงินสดคืน</option>
              </select></label>
            <label>จำนวนเงินที่หัก (บาท)<input inputMode="decimal" className="num" value={ded.amount} onChange={(e) => setDed({ ...ded, amount: e.target.value })} /></label>
            <label>วันที่<input type="date" value={ded.date} onChange={(e) => setDed({ ...ded, date: e.target.value })} /></label>
            <label className="span3">หมายเหตุ<input value={ded.note} onChange={(e) => setDed({ ...ded, note: e.target.value })} placeholder="เช่น งวดที่ 5 ผ่อนซื้อคอม" /></label>
          </div>
          <p className="muted small">ระบบสร้างใบ RV ผูกกับ {ded.name}{ded.loanNo ? ` (อ้างอิง ${ded.loanNo})` : ""} สถานะ Wait ต้องเซ็นอนุมัติที่หน้า “อนุมัติ” หนี้ถึงจะลด</p>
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
                  {d.items.map(({ e, kind, amt, pending }) => (
                    <tr key={e.id} className={pending ? "dim" : ""}>
                      <td className="nowrap">{thaiDate(e.date)}</td><td className="nowrap">{e.docNo}</td>
                      <td>{e.desc}{pending && e.status && <span className={`status ${STATUS[e.status].cls}`}> {STATUS[e.status].label}</span>}</td>
                      <td className="num">{kind === "borrow" ? money(amt) : ""}</td><td className="num">{kind !== "borrow" ? money(amt) : ""}</td>
                      {admin && <td>{kind === "borrow" && (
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
  );
}
