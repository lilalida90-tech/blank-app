import { useEffect, useMemo, useState } from "react";
import { backend } from "../core/backend.js";
import { useApp } from "../App.jsx";
import { Paper } from "./Voucher.jsx";
import Attachments, { copyDataFile, AttachPages } from "./Attachments.jsx";
import { draftFrom } from "./Ledger.jsx";
import { vouchers, apStatus, STATUS, num, money, thaiDate, partyOf, REQ_KINDS, nextDocNo, recvCat, todayISO, uid, guessCat, isDebtKind } from "../core/logic.js";
import { approveFirst, approveFinal, rejectDoc, paperSigned, resetToWait, approveLink, canSign } from "../core/approval.js";

export default function Approve({ docNo, setDocNo }) {
  const { entries, cfg, me, role, users, write, toast, go } = useApp();
  const all = useMemo(() => vouchers(entries), [entries]);
  const ap = useMemo(() => apStatus(entries), [entries]);
  const [busy, setBusy] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [reqs, setReqs] = useState([]);
  const [bigBill, setBigBill] = useState("");
  useEffect(() => backend().watchCol("acct_requests", setReqs, () => setReqs([])), []);
  const openReqs = reqs.filter((r) => r.status === "submitted").sort((a, b) => a.ts - b.ts);

  // อานารับคำขอ: ออกใบ PC (หมวดลูกหนี้พนักงาน) พร้อมลายเซ็นผู้จัดทำ แล้วส่งต่อให้ผู้อนุมัติ
  const acceptReq = async (r) => {
    if (!canSign(me)) return toast("แนบรูปลายเซ็นของคุณที่หน้า 🪪 Licence ก่อน");
    if (!confirm(`อนุมัติคำขอ${REQ_KINDS[r.kind]}ของ ${r.name} ${money(r.amount)} บาท แล้วส่งต่อให้ผู้อนุมัติ?`)) return;
    setBusy(true);
    try {
      const date = todayISO();
      const no = nextDocNo("PC", date, entries, cfg);
      const at = new Date().toISOString();
      await write([{
        id: "e" + uid(), date, type: "PC", docNo: no, line: 1, company: "", payee: r.name,
        desc: `${{ loan: "ยืมเงิน", advance: "เบิกเงินทดรอง", reimburse: "เบิกคืน" }[r.kind] || "เบิก"}: ${r.reason}`, qty: "",
        cat: isDebtKind(r.kind) ? recvCat(cfg) : guessCat({ type: "PC", desc: r.reason, company: "", payee: "" }, cfg), ref: "", payBy: "เงินสด",
        rec: 0, paid: num(r.amount), remark: r.note || "", ts: Date.now(),
        status: "checked", appr1: { id: me.id || "", uid: me.uid || "", name: me.fullName || me.nick || "", at },
        ownerUid: r.uid, reqId: r.id, kind: r.kind
      }], []);
      if (/^data:image\//.test(r.bill || "")) await copyDataFile(no, r.bill, "cash_bill", `บิลจาก ${r.name}.jpg`, r.name);
      const { bill, ...rest } = r;
      await backend().put("acct_requests", r.id, { ...rest, status: "accepted", docNo: no, acceptedAt: at, acceptedBy: me.fullName || me.nick || "" });
      toast(`ออกใบ ${no} แล้ว ส่งต่อให้ผู้อนุมัติ`);
      setDocNo(no);
    } catch (e) { toast("ทำรายการไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };
  const rejectReq = async (r) => {
    const note = prompt(`เหตุผลที่ไม่อนุมัติคำขอของ ${r.name}`);
    if (note == null) return;
    await backend().put("acct_requests", r.id, { ...r, status: "rejected", rejectNote: note, rejectedBy: me.fullName || me.nick || "" });
    toast("แจ้งไม่อนุมัติแล้ว");
  };

  const groups = useMemo(() => {
    const g = { wait: [], checked: [], rejected: [], approved: [] };
    for (const [no, ls] of all) { const s = ls[0].status; if (g[s]) g[s].push(no); }
    Object.values(g).forEach((l) => l.reverse());
    return g;
  }, [all]);
  const order = role === "approver" ? ["checked", "rejected", "approved"] : ["wait", "rejected", "checked", "approved"];
  const first = order.flatMap((k) => (k === "approved" ? [] : groups[k]))[0] || "";
  const cur = docNo && all.has(docNo) ? docNo : first;
  const lines = all.get(cur) || [];
  const f = lines[0];
  const st = f ? f.status : "";
  const approver = users.find((u) => u.role === "approver");

  const run = async (puts, msg) => {
    setBusy(true);
    try { await write(puts, []); toast(msg); }
    catch (e) { toast("ทำรายการไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };
  const sendLink = async () => {
    const url = approveLink(cur);
    const total = lines.reduce((s, e) => s + num(e.rec) + num(e.paid), 0);
    const text = `รบกวนอนุมัติ ${cur} · ${partyOf(f) || f.desc} · ${money(total)} บาท\n${url}`;
    try { await navigator.clipboard.writeText(text); toast("คัดลอกข้อความและลิงก์แล้ว วางในแชตได้เลย"); } catch { prompt("คัดลอกข้อความนี้ส่งให้ผู้อนุมัติ", text); }
  };
  const lineShare = () => {
    const total = lines.reduce((s, e) => s + num(e.rec) + num(e.paid), 0);
    const text = `รบกวนอนุมัติ ${cur} · ${partyOf(f) || f.desc} · ${money(total)} บาท\n${approveLink(cur)}`;
    window.open("https://line.me/R/msg/text/?" + encodeURIComponent(text), "_blank", "noopener");
  };

  const List = ({ k, items }) => items.length === 0 ? null : (
    <div className="ap-group">
      <h3><span className={`status ${STATUS[k].cls}`}>{STATUS[k].label}</span> <span className="muted small">{items.length} ใบ</span></h3>
      <ul>
        {items.map((no) => {
          const e = all.get(no)[0];
          const total = all.get(no).reduce((s, x) => s + num(x.rec) + num(x.paid), 0);
          return (
            <li key={no}>
              <button className={no === cur ? "on" : ""} onClick={() => setDocNo(no)}>
                <span className={`badge t-${e.type}`}>{e.type}</span>
                <span className="grow"><b>{no}</b><br /><span className="muted small">{thaiDate(e.date)} · {partyOf(e) || e.desc}</span></span>
                <b>{money(total)}</b>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="approve">
      {bigBill && <div className="lightbox" onClick={() => setBigBill("")} role="dialog" aria-label="รูปบิล"><img src={bigBill} alt="รูปบิล" /></div>}
      <aside className="card ap-side noprint">
        {role === "admin" && openReqs.length > 0 && (
          <div className="req-box">
            <h3>📨 คำขอจากพนักงาน <span className="count">{openReqs.length}</span></h3>
            {openReqs.map((r) => (
              <div key={r.id} className="req-item">
                <div><b>{r.name}</b> · {REQ_KINDS[r.kind]}</div>
                <div className="kpi-v sm">{money(r.amount)} บาท</div>
                <div className="small">{r.reason}</div>
                {/^data:image\//.test(r.bill || "") && <button className="bill-thumb" onClick={() => setBigBill(r.bill)}><img src={r.bill} alt="รูปบิล" /></button>}
                <div className="muted small">ส่งเมื่อ {thaiDate(new Date(r.ts).toISOString().slice(0, 10))} · ต้องการใช้ {thaiDate(r.needed)}{r.note && ` · ${r.note}`}</div>
                <div className="inline">
                  <button className="btn primary sm" disabled={busy} onClick={() => acceptReq(r)}>✅ อนุมัติ ส่งต่อเจ้านาย</button>
                  <button className="btn sm" disabled={busy} onClick={() => rejectReq(r)}>✖ ไม่อนุมัติ</button>
                </div>
              </div>
            ))}
          </div>
        )}
        <h2>{role === "approver" ? "เอกสารรออนุมัติ" : "ขั้นตอนเอกสาร"}</h2>
        {order.filter((k) => k !== "approved").every((k) => groups[k].length === 0) && <p className="muted">🎉 ไม่มีเอกสารค้างอนุมัติ</p>}
        {order.filter((k) => k !== "approved").map((k) => <List key={k} k={k} items={groups[k]} />)}
        <button className="btn ghost sm" onClick={() => setShowDone((v) => !v)}>{showDone ? "ซ่อน" : "ดู"}ใบที่อนุมัติแล้ว ({groups.approved.length})</button>
        {showDone && <List k="approved" items={groups.approved.slice(0, 60)} />}
      </aside>

      <section className="ap-main">
        {!f ? <div className="card muted">ไม่มีเอกสาร</div> : <>
          <div className="card ap-actions noprint">
            <div className="row-between">
              <div>
                <b>{cur}</b> <span className={`status ${st ? STATUS[st].cls : ""}`}>{st ? STATUS[st].long : "ข้อมูลเดิม (เซ็นบนกระดาษแล้ว)"}</span>
                {f.appr1 && <div className="muted small">✔ ผู้จัดทำ: {f.appr1.name} · {thaiDate(f.appr1.at.slice(0, 10))}</div>}
                {f.appr2 && !f.appr2.rejected && <div className="muted small">✔ ผู้อนุมัติ: {f.appr2.name}{f.appr2.paper ? " (เซ็นบนกระดาษ)" : ""} · {thaiDate(f.appr2.at.slice(0, 10))}</div>}
                {f.appr2 && f.appr2.rejected && <div className="err small">↩ ส่งกลับโดย {f.appr2.name}: {f.appr2.note || "-"}</div>}
              </div>
              <button className="btn ghost" onClick={() => window.print()}>🖨️ พิมพ์</button>
            </div>

            {role === "admin" && (
              <div className="actions">
                {(st === "wait" || st === "rejected") && <>
                  <button className="btn primary big" disabled={busy || !canSign(me)} onClick={() => run(approveFirst(entries, cur, me), `อนุมัติ ${cur} แล้ว รอผู้อนุมัติ`)}>✅ อนุมัติ (ผู้จัดทำ)</button>
                  <button className="btn big" onClick={() => go("entry", { draft: draftFrom(entries, cur, "edit") })}>✏️ แก้ไข</button>
                </>}
                {st === "checked" && <>
                  <button className="btn primary" onClick={lineShare}>💬 ส่งลิงก์ทาง LINE</button>
                  <button className="btn" onClick={sendLink}>🔗 คัดลอกลิงก์</button>
                  <button className="btn" disabled={busy} onClick={() => confirm(`ยืนยันว่า${approver ? " " + approver.fullName : "ผู้อนุมัติ"} เซ็นบนใบ ${cur} ตัวจริงแล้ว?`) && run(paperSigned(entries, cur, me, approver && approver.fullName), `ปิดใบ ${cur} แล้ว (เซ็นบนกระดาษ)`)}>✍️ เจ้านายเซ็นกระดาษแล้ว</button>
                  <button className="btn ghost" disabled={busy} onClick={() => run(resetToWait(entries, cur), "ยกเลิกการอนุมัติแล้ว")}>ยกเลิกอนุมัติ</button>
                </>}
                {st === "approved" && <button className="btn ghost" disabled={busy} onClick={() => confirm("ยกเลิกการอนุมัติ ใบนี้จะกลับไปเป็น Wait ใช่ไหม?") && run(resetToWait(entries, cur), "ยกเลิกการอนุมัติแล้ว")}>ยกเลิกการอนุมัติ</button>}
                {!st && <button className="btn" disabled={busy} onClick={() => run(resetToWait(entries, cur), `${cur} เข้าขั้นตอนอนุมัติแล้ว`)}>เริ่มขั้นตอนอนุมัติให้ใบนี้</button>}
                {(st === "wait" || st === "rejected") && !canSign(me) && <p className="hint">แนบรูปลายเซ็นของคุณที่หน้า 🪪 Licence ก่อน จึงจะกดอนุมัติได้</p>}
              </div>
            )}

            {role === "approver" && st === "checked" && (
              <div className="actions">
                <button className="btn primary big" disabled={busy || !canSign(me)} onClick={() => run(approveFinal(entries, cur, me), `อนุมัติ ${cur} เรียบร้อย`)}>✅ อนุมัติ</button>
                <button className="btn big" disabled={busy} onClick={() => { const n = prompt("เหตุผลที่ส่งกลับแก้ไข"); if (n != null) run(rejectDoc(entries, cur, me, n), `ส่ง ${cur} กลับแก้ไขแล้ว`); }}>↩️ ส่งกลับแก้ไข</button>
                {!canSign(me) && <p className="hint">ยังไม่มีรูปลายเซ็นของคุณ ให้ผู้ดูแลระบบแนบที่หน้า Licence ก่อน</p>}
              </div>
            )}
            {role === "approver" && st !== "checked" && st && <p className="muted small">{st === "wait" ? "ใบนี้ผู้จัดทำยังไม่อนุมัติ" : ""}</p>}
          </div>
          <div className="card noprint"><Attachments docNo={cur} editable={role === "admin"} type={f.type} payBy={f.payBy} by={me.fullName || me.nick} /></div>
          <Paper lines={lines} cfg={cfg} ap={ap} entries={entries} />
          <AttachPages docNo={cur} />
        </>}
      </section>
    </div>
  );
}
