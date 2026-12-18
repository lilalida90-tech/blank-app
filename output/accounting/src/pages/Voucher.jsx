import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import Attachments, { AttachPages } from "./Attachments.jsx";
import { TYPES, TYPE_KEYS, vouchers, apStatus, advStatus, num, money, bahtText, thaiDateLong, thaiDate, partyOf, STATUS } from "../core/logic.js";

export default function Voucher({ docNo, setDocNo }) {
  const { entries, cfg, role, me } = useApp();
  const [withAtt, setWithAtt] = useState(true);
  const all = useMemo(() => vouchers(entries), [entries]);
  const ap = useMemo(() => apStatus(entries), [entries]);
  const list = useMemo(() => [...all.keys()].reverse(), [all]);
  const cur = docNo && all.has(docNo) ? docNo : list[0] || "";
  const lines = all.get(cur) || [];
  const idx = list.indexOf(cur);

  return (
    <div>
      <div className="card filters noprint">
        <div className="inline">
          <button className="btn ghost sm" disabled={idx >= list.length - 1} onClick={() => setDocNo(list[idx + 1])}>◀ ใบก่อน</button>
          <select value={cur} onChange={(e) => setDocNo(e.target.value)}>
            {TYPE_KEYS.map((t) => (
              <optgroup key={t} label={TYPES[t].title}>
                {list.filter((d) => all.get(d)[0].type === t).map((d) => { const f = all.get(d)[0]; return <option key={d} value={d}>{d} · {thaiDate(f.date)} · {partyOf(f) || f.desc}</option>; })}
              </optgroup>
            ))}
          </select>
          <button className="btn ghost sm" disabled={idx <= 0} onClick={() => setDocNo(list[idx - 1])}>ใบถัดไป ▶</button>
        </div>
        <label className="radio"><input type="checkbox" checked={withAtt} onChange={(e) => setWithAtt(e.target.checked)} /> พิมพ์เอกสารประกอบต่อท้าย</label>
        <button className="btn primary" disabled={!cur} onClick={() => window.print()}>🖨️ พิมพ์ / บันทึกเป็น PDF</button>
      </div>
      {cur && lines[0].status && <p className="noprint center-text"><span className={`status ${STATUS[lines[0].status].cls}`}>{STATUS[lines[0].status].long}</span></p>}
      {cur && <div className="card att-card noprint"><Attachments docNo={cur} editable={role === "admin"} type={lines[0].type} payBy={lines[0].payBy} by={me.fullName || me.nick} /></div>}
      {cur ? <Paper lines={lines} cfg={cfg} ap={ap} entries={entries} /> : <div className="card muted">ยังไม่มีใบสำคัญ</div>}
      {cur && <AttachPages docNo={cur} hidePrint={!withAtt} />}
    </div>
  );
}

export function Paper({ lines, cfg, ap, entries }) {
  const { users } = useApp();
  const adv = useMemo(() => advStatus(entries, cfg), [entries, cfg]);
  const f = lines[0];
  const T = TYPES[f.type];
  const party = partyOf(f);
  const c = cfg.contacts.find((x) => x.name === party) || cfg.contacts.find((x) => x.name === f.payee) || {};
  const amt = (e) => (T.side === "rec" ? num(e.rec) : num(e.paid));
  const total = lines.reduce((s, e) => s + amt(e), 0);
  const rows = [...lines, ...Array(Math.max(0, 6 - lines.length)).fill(null)];
  const a = f.type === "AP" ? ap.get(f.docNo) : null;
  const payments = a ? entries.filter((e) => e.type !== "AP" && e.type !== "CL" && e.ref === f.docNo) : [];
  const ad = f.type === "PC" ? adv.get(f.docNo) : f.type === "CL" ? adv.get(f.ref) : null;
  const box = (on) => (on ? "☑" : "☐");
  const b = cfg.biz;

  return (
    <article className="paper">
      <h1 className="v-title">{T.title}</h1>
      <div className="v-biz">
        <b>{b.name}{b.taxId && ` (เลขประจำตัวผู้เสียภาษี ${b.taxId})`}</b>
        <div>{b.address}</div>
        {b.phone && <div>โทร: {b.phone}</div>}
      </div>
      <div className="v-head">
        <div>
          <p><span>{T.party}</span> {party || "-"}</p>
          <p><span>ที่อยู่ (Address):</span> {c.address || "-"}</p>
          <p><span>เบอร์โทร (Phone):</span> {c.phone || "-"}</p>
          <p><span>แฟกซ์ (Fax):</span> {c.fax || "-"}</p>
        </div>
        <div>
          <p><span>เลขที่ (No.):</span> <b>{f.docNo}</b></p>
          <p><span>วันที่เอกสาร (Date):</span> {thaiDateLong(f.date)}</p>
          <p><span>อ้างอิงถึง:</span> {f.ref || "-"}</p>
          <p><span>ประเภท:</span> {f.type}</p>
        </div>
      </div>
      <table className="v-tbl">
        <thead>
          <tr><th>ลำดับ<br /><small>No</small></th><th>ชื่อบัญชี<br /><small>Account Name</small></th><th>จำนวน<br /><small>Qty</small></th><th>ราคา/หน่วย<br /><small>Unit/Price</small></th><th>ส่วนลด<br /><small>Discount</small></th><th>มูลค่า<br /><small>Amount</small></th></tr>
        </thead>
        <tbody>
          {rows.map((e, i) => e ? (
            <tr key={e.id}>
              <td className="c">{i + 1}</td><td>{e.desc}</td><td className="c">{num(e.qty) || 1}</td>
              <td className="r">{money(amt(e) / (num(e.qty) || 1))}</td><td className="r">{money(0)}</td><td className="r">{money(amt(e))}</td>
            </tr>
          ) : <tr key={"b" + i} className="blank"><td /><td /><td /><td /><td /><td /></tr>)}
        </tbody>
      </table>
      <div className="v-sum">
        <div className="v-remark"><span>Remarks:</span> {f.remark || f.desc}</div>
        <table>
          <tbody>
            <tr><td>ส่วนลด/Discount</td><td className="r">{money(0)}</td></tr>
            <tr><td>บวกภาษีมูลค่าเพิ่ม /VAT</td><td className="r">{money(0)}</td></tr>
            <tr><td>ยอดเงินก่อนภาษี</td><td className="r">{money(total)}</td></tr>
            <tr><td>หัก เงินประกัน /Retention</td><td className="r">{money(0)}</td></tr>
            <tr className="net"><td>จำนวนสุทธิ /Net Amount</td><td className="r">{money(total)}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="v-baht"><b>THB</b> ({bahtText(total)})</div>
      {ad ? (
        <div className="v-pay">
          <b>เงินทดรอง {ad.docNo} (Advance)</b>
          <div>เบิกไป: {money(ad.total)} บาท · เคลียร์ด้วยบิลแล้ว: {money(ad.cleared)} บาท · คืนเงินสดแล้ว: {money(ad.returned)} บาท</div>
          <div>{ad.left > 0 ? `คงค้างเคลียร์: ${money(ad.left)} บาท` : ad.left < 0 ? `เคลียร์เกินเงินที่เบิก ${money(-ad.left)} บาท (ต้องจ่ายเพิ่มให้ผู้เบิก)` : "✅ เคลียร์ครบแล้ว"}</div>
        </div>
      ) : a ? (
        <div className="v-pay">
          <b>สถานะการชำระ (Payment status)</b>
          <div>ยอดตั้งหนี้ (Amount payable): {money(a.total)} บาท</div>
          <div>จ่ายแล้ว: {money(a.paid)} บาท {payments.length > 0 && `(${payments.map((p) => p.docNo).join(", ")})`}</div>
          <div>{a.left > 0 ? `คงค้าง: ${money(a.left)} บาท` : "✅ จ่ายครบแล้ว"}</div>
        </div>
      ) : (
        <div className="v-pay">
          <b>ชำระโดย (Paid by)</b>
          <div>{box(f.payBy === "เงินสด")} เงินสด (Cash)</div>
          <div>{box(f.payBy === "โอน")} โอน (Transfer) ธนาคาร (Bank) {f.payBy === "โอน" && f.payBank ? <u className="v-fill">{f.payBank}</u> : "........................................"} วันที่ (date) {f.payBy === "โอน" && f.payDate ? <u className="v-fill">{thaiDate(f.payDate)}</u> : "..................................."}</div>
          <div>{box(f.payBy === "เช็ค")} เช็ค (Cheque) ธนาคาร (Bank) {f.payBy === "เช็ค" && f.payBank ? <u className="v-fill">{f.payBank}</u> : "........................................"} เลขที่ (No.) {f.payBy === "เช็ค" && f.chqNo ? <u className="v-fill">{f.chqNo}</u> : "......................................"}</div>
        </div>
      )}
      <div className={`v-sign ${f.type === "PC" ? "three" : ""}`}>
        <SignBox title="ผู้จัดทำ / Prepared by" role="admin" docDate={f.date} ap={f.appr1} users={users} fallback={(users.find((u) => u.role === "admin") || {}).fullName || b.preparedBy} />
        <SignBox title="ผู้อนุมัติ / Approved by" role="approver" docDate={f.date} ap={f.appr2 && !f.appr2.rejected ? f.appr2 : null} users={users} fallback={(users.find((u) => u.role === "approver") || {}).fullName || b.approvedBy} />
        {f.type === "PC" && <SignBox title="ผู้รับเงิน / Received by" ap={null} users={users} fallback={f.payee} />}
      </div>
    </article>
  );
}

function SignBox({ title, ap, users, fallback, role, docDate }) {
  // หาเจ้าของลายเซ็น: id → UID → ชื่อ → คนที่มีสิทธิ์นั้น (กันกรณีลบแล้วเพิ่มการ์ดใหม่ใน Licence หรือ UID เปลี่ยน)
  const withSig = users.filter((x) => x.sig);
  const u = ap && !ap.paper ? (withSig.find((x) => ap.id && x.id === ap.id) || withSig.find((x) => ap.uid && x.uid === ap.uid)
    || withSig.find((x) => ap.name && x.fullName && x.fullName.trim() === ap.name.trim()) || (role && withSig.filter((x) => x.role === role).length === 1 ? withSig.find((x) => x.role === role) : null)) : null;
  // เอกสารเก่าที่มาอนุมัติย้อนหลัง (อนุมัติคนละเดือนกับเอกสาร) ให้วันที่ลงนามตรงกับวันที่ของเอกสาร
  const at = ap && ap.at ? ap.at.slice(0, 10) : "";
  const signDate = at && docDate && at.slice(0, 7) > docDate.slice(0, 7) ? docDate : at;
  const d = signDate ? thaiDateLong(signDate) : "";
  return (
    <div>
      <div>{title}</div>
      <div className="sig-line">{u && u.sig && <img src={u.sig} alt={"ลายเซ็น " + (u.fullName || "")} />}{ap && ap.paper && <span className="paper-note noprint">เซ็นในเอกสารตัวจริง</span>}</div>
      <div>( {(ap && ap.name) || fallback || "................................"} )</div>
      <div>{d && !(ap && ap.paper) ? `วันที่ ${d}` : "วันที่______________________"}</div>
    </div>
  );
}
