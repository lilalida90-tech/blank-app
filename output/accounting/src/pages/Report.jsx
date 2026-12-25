import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import PaperPick, { usePaper } from "./PaperPick.jsx";
import { TYPE_KEYS, monthReport, catSummary, allocation, apStatus, advStatus, monthOf, monthLabel, todayISO, addMonth, thaiDate, isCash, money, moneyOrBlank, num, partyOf } from "../core/logic.js";

export default function Report() {
  const { entries, cfg } = useApp();
  const months = useMemo(() => [...new Set([monthOf(todayISO()), ...entries.map((e) => monthOf(e.date))])].sort().reverse(), [entries]);
  const [ym, setYm] = useState(() => {
    // ค่าเริ่มต้น = เดือนล่าสุดที่มีรายการ
    const m = [...new Set(entries.map((e) => monthOf(e.date)))].sort();
    return m.length ? m[m.length - 1] : monthOf(todayISO());
  });
  const paper = usePaper();
  const [cum, setCum] = useState(() => localStorage.getItem("rep-cum") === "1"); // แสดงยอดยกมา/ยอดสะสม (ค่าเริ่มต้น: ไม่แสดง)
  const [type, setType] = useState("ALL");
  const [part, setPart] = useState("all");

  const r = useMemo(() => monthReport(entries, cfg, ym, type), [entries, cfg, ym, type]);
  const cats = useMemo(() => catSummary(entries, cfg, ym), [entries, cfg, ym]);
  const al = useMemo(() => allocation(entries, cfg, ym), [entries, cfg, ym]);
  const ap = useMemo(() => [...apStatus(entries).values()].filter((a) => a.left > 0), [entries]);
  const adv = useMemo(() => [...advStatus(entries, cfg).values()].filter((a) => a.left !== 0), [entries, cfg]);
  const tot = cats.reduce((a, c) => ({ mRec: a.mRec + c.mRec, mPaid: a.mPaid + c.mPaid, yRec: a.yRec + c.yRec, yPaid: a.yPaid + c.yPaid }), { mRec: 0, mPaid: 0, yRec: 0, yPaid: 0 });
  const show = (k) => part === "all" || part === k;
  // ผลต่าง (รับ − จ่าย) รายเดือนตลอดปีที่เลือก · ไม่รวมยอดยกมา
  const byMonth = useMemo(() => {
    const y = ym.slice(0, 4);
    return Array.from({ length: 12 }, (_, i) => {
      const m = `${y}-${String(i + 1).padStart(2, "0")}`;
      let rec = 0, paid = 0;
      for (const e of entries) if (isCash(e) && monthOf(e.date) === m) { rec += num(e.rec); paid += num(e.paid); }
      return { m, rec, paid, diff: rec - paid, any: rec || paid };
    });
  }, [entries, ym]);
  const year = String(+ym.slice(0, 4) + 543);

  return (
    <div className={`report print-${part}`}>
      <div className="card filters noprint">
        <div className="inline">
          <button className="btn ghost sm" onClick={() => setYm((m) => addMonth(m, -1))}>◀</button>
          <select value={ym} onChange={(e) => setYm(e.target.value)}>
            {[...new Set([...months, ym])].sort().reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn ghost sm" onClick={() => setYm((m) => addMonth(m, 1))}>▶</button>
        </div>
        <div className="seg">
          {["ALL", ...TYPE_KEYS].map((t) => <button key={t} className={type === t ? "on" : ""} onClick={() => setType(t)}>{t === "ALL" ? "ทั้งหมด" : t}</button>)}
        </div>
        <select value={part} onChange={(e) => setPart(e.target.value)} aria-label="ส่วนที่แสดง/พิมพ์">
          <option value="all">แสดงทุกส่วน</option>
          <option value="month">เฉพาะรายงานประจำเดือน</option>
          <option value="cat">เฉพาะสรุปตามหมวด</option>
          <option value="diff">เฉพาะผลต่างรายเดือน</option>
          <option value="alloc">เฉพาะสรุปยอด / แบ่งเงิน</option>
        </select>
        <label className="radio noprint"><input type="checkbox" checked={cum} onChange={(e) => { setCum(e.target.checked); localStorage.setItem("rep-cum", e.target.checked ? "1" : "0"); }} /> แสดงยอดยกมา/ยอดสะสม</label>
        <PaperPick s={paper} /><button className="btn primary" onClick={() => window.print()}>🖨️ พิมพ์</button>
      </div>

      <div className="kpis">
        {cum && type === "ALL" && <Kpi label="ยอดยกมา" v={r.bf} />}
        <Kpi label="รวมรับ" v={r.rec} cls="pos" />
        <Kpi label="รวมจ่าย" v={r.paid} cls="neg" />
        {cum && type === "ALL" && <Kpi label="คงเหลือยกไป" v={r.end} strong />}
        {!cum && type === "ALL" && <Kpi label="สุทธิเดือนนี้ (รับ − จ่าย)" v={r.rec - r.paid} strong />}
        {type === "ALL" && <Kpi label="ตั้งหนี้ AP เดือนนี้" v={r.apNew} sub="ยังไม่ตัดยอดเงิน" />}
      </div>

      {show("month") && (
        <section className="card sheet">
          <h2>รายงานรับ-จ่ายประจำเดือน {monthLabel(ym)}{type !== "ALL" && ` (เฉพาะ ${type})`}</h2>
          <p className="muted">{cfg.biz.name} · จำนวน {r.rows.length} รายการ</p>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>ลำดับ</th><th>วันที่</th><th>เลขที่เอกสาร</th><th>บริษัท / ลูกค้า</th><th>รายการ</th><th>หมวดบัญชี</th><th className="num">รับ</th><th className="num">จ่าย</th>{cum && <th className="num">คงเหลือ</th>}</tr></thead>
              <tbody>
                {cum && type === "ALL" && <tr className="muted"><td /><td /><td /><td /><td>ยอดยกมา</td><td /><td /><td /><td className="num">{money(r.bf)}</td></tr>}
                {r.rows.map((e, i) => (
                  <tr key={e.id} className={e.type === "AP" ? "is-ap" : ""}>
                    <td>{i + 1}</td><td className="nowrap">{thaiDate(e.date)}</td><td className="nowrap">{e.docNo}</td><td>{partyOf(e) || "-"}</td><td>{e.desc}</td><td className="small">{e.cat}</td>
                    <td className="num">{moneyOrBlank(e.rec)}</td><td className="num">{moneyOrBlank(e.paid)}</td>{cum && <td className="num">{e.bal == null ? "AP" : money(e.bal)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={6}>รวม</td><td className="num">{money(r.rec)}</td><td className="num">{money(r.paid)}</td>{cum && <td className="num">{type === "ALL" ? money(r.end) : ""}</td>}</tr></tfoot>
            </table>
          </div>
        </section>
      )}

      {show("cat") && (
        <section className="card sheet">
          <h2>สรุปรับ-จ่าย แยกตามหมวดบัญชี · {monthLabel(ym)} / ทั้งปี {year}</h2>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>หมวดบัญชี</th><th className="num">รับ (เดือนนี้)</th><th className="num">จ่าย (เดือนนี้)</th><th className="num">สุทธิ (เดือนนี้)</th><th className="num">รับ (ทั้งปี)</th><th className="num">จ่าย (ทั้งปี)</th><th className="num">สุทธิ (ทั้งปี)</th></tr></thead>
              <tbody>
                {cats.filter((c) => c.yRec || c.yPaid || c.mRec || c.mPaid || !c.cat.startsWith("❓")).map((c) => (
                  <tr key={c.cat} className={!c.yRec && !c.yPaid ? "dim" : ""}>
                    <td>{c.cat}</td><td className="num">{money(c.mRec)}</td><td className="num">{money(c.mPaid)}</td><td className="num"><b>{money(c.mRec - c.mPaid)}</b></td>
                    <td className="num">{money(c.yRec)}</td><td className="num">{money(c.yPaid)}</td><td className="num">{money(c.yRec - c.yPaid)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>รวมทั้งหมด</td><td className="num">{money(tot.mRec)}</td><td className="num">{money(tot.mPaid)}</td><td className="num">{money(tot.mRec - tot.mPaid)}</td><td className="num">{money(tot.yRec)}</td><td className="num">{money(tot.yPaid)}</td><td className="num">{money(tot.yRec - tot.yPaid)}</td></tr></tfoot>
            </table>
          </div>
          <p className="strong" style={{ margin: ".6em 0" }}>ผลต่างของเดือน {monthLabel(ym)} (รับ − จ่าย) = <span className={tot.mRec - tot.mPaid >= 0 ? "pos" : "neg"}>{money(tot.mRec - tot.mPaid)}</span> บาท</p>
          <p className="muted small">ทั้งปี = ม.ค.–ธ.ค. ของปีที่เลือก · ไม่นับ AP เพราะยังไม่ได้จ่ายจริง · CL ย้ายยอดจากหมวดลูกหนี้ไปหมวดค่าใช้จ่ายจริง</p>
        </section>
      )}

      {(show("diff") || part === "all") && (
        <section className="card sheet">
          <h2>ผลต่างรายเดือน (รับ − จ่าย) · ปี {year}</h2>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>เดือน</th><th className="num">รับ</th><th className="num">จ่าย</th><th className="num">ผลต่าง (สุทธิ)</th></tr></thead>
              <tbody>
                {byMonth.map((x) => (
                  <tr key={x.m} className={x.m === ym ? "strong" : !x.any ? "dim" : ""}>
                    <td>{monthLabel(x.m)}</td><td className="num">{x.any ? money(x.rec) : "-"}</td><td className="num">{x.any ? money(x.paid) : "-"}</td>
                    <td className={`num ${x.diff >= 0 ? "pos" : "neg"}`}><b>{x.any ? money(x.diff) : "-"}</b></td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>รวมทั้งปี</td><td className="num">{money(byMonth.reduce((a, x) => a + x.rec, 0))}</td><td className="num">{money(byMonth.reduce((a, x) => a + x.paid, 0))}</td><td className="num">{money(byMonth.reduce((a, x) => a + x.diff, 0))}</td></tr></tfoot>
            </table>
          </div>
          <p className="muted small">เป็นยอดของแต่ละเดือนเท่านั้น ไม่รวมยอดยกมา · ไม่นับ AP และ CL</p>
        </section>
      )}

      {show("alloc") && (
        <section className="card sheet">
          <h2>สรุปยอดประจำเดือน {monthLabel(ym)}</h2>
          <div className="alloc">
            <table className="tbl">
              <tbody>
                <tr><td>รวมรายรับ</td><td className="num pos">{money(tot.mRec)}</td></tr>
                <tr><td>รวมรายจ่ายทั้งหมด</td><td className="num neg">{money(tot.mPaid)}</td></tr>
                <tr className="strong"><td>ยอดคงเหลือ</td><td className="num">{money(al.net)}</td></tr>
                {al.rows.map((p) => <tr key={p.name}><td>{p.name} {num(p.pct)}%{p.spent > 0 && <span className="muted small"> (หักจ่ายจากกองนี้ {money(p.spent)})</span>}</td><td className="num">{money(p.month)}</td></tr>)}
                <tr><td colSpan={2} className={al.pctSum === 100 ? "ok-t" : "warn-t"}>{al.pctSum === 100 ? "✅ ครบ 100%" : `⚠ รวม ${al.pctSum}% ไม่ถึง 100%`}</td></tr>
              </tbody>
            </table>
            {cum && (
            <table className="tbl">
              <thead><tr><th>ยอดสะสม</th><th className="num">ยกมา (สิ้นเดือนก่อน)</th><th className="num">สะสมสุทธิ (ยกมา + เดือนนี้)</th></tr></thead>
              <tbody>
                {al.rows.map((p) => <tr key={p.name}><td>{p.name}</td><td className="num">{p.bf == null ? "-" : money(p.bf)}</td><td className="num"><b>{p.cum == null ? "-" : money(p.cum)}</b></td></tr>)}
              </tbody>
            </table>
            )}
          </div>
          {cum && !al.started && <p className="muted small">ตั้งยอดยกมาและเดือนเริ่มสะสมได้ที่ ⚙️ ตั้งค่า &gt; แบ่งยอด</p>}
          <h3>AP ค้างจ่ายทั้งหมด (ทุกเดือน): {money(ap.reduce((s, a) => s + a.left, 0))} บาท</h3>
          {ap.length > 0 && (
            <ul className="ap-list">{ap.map((a) => <li key={a.docNo}>{a.docNo} · {thaiDate(a.date)} · {a.party} · {a.desc} · ค้าง <b>{money(a.left)}</b></li>)}</ul>
          )}
          <h3>เงินทดรองค้างเคลียร์ (PC): {money(adv.reduce((s, a) => s + a.left, 0))} บาท</h3>
          {adv.length > 0 && (
            <ul className="ap-list">{adv.map((a) => <li key={a.docNo}>{a.docNo} · {thaiDate(a.date)} · {a.party} · เบิก {money(a.total)} · ค้างเคลียร์ <b>{money(a.left)}</b></li>)}</ul>
          )}
        </section>
      )}
    </div>
  );
}

function Kpi({ label, v, cls = "", strong, sub }) {
  return (
    <div className={`card kpi ${strong ? "strong" : ""}`}>
      <div className="muted small">{label}</div>
      <div className={`kpi-v ${cls}`}>{money(v)}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}
