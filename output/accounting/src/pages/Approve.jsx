import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { Paper } from "./Voucher.jsx";
import { draftFrom } from "./Ledger.jsx";
import { vouchers, apStatus, STATUS, num, money, thaiDate, partyOf } from "../core/logic.js";
import { approveFirst, approveFinal, rejectDoc, paperSigned, resetToWait, approveLink, canSign } from "../core/approval.js";

export default function Approve({ docNo, setDocNo }) {
  const { entries, cfg, me, role, users, write, toast, go } = useApp();
  const all = useMemo(() => vouchers(entries), [entries]);
  const ap = useMemo(() => apStatus(entries), [entries]);
  const [busy, setBusy] = useState(false);
  const [showDone, setShowDone] = useState(false);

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
      <aside className="card ap-side noprint">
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
          <Paper lines={lines} cfg={cfg} ap={ap} entries={entries} />
        </>}
      </section>
    </div>
  );
}
