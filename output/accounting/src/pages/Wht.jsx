import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { vouchers, partyOf, money, num, uid, todayISO, thaiDate, monthOf, monthLabel, addMonth, bahtText, MONTHS } from "../core/logic.js";
import { WHT_ROWS, ROW_PICK, FORMS, FORM_SHORT, PAY_MODES, RATES, guessForm, digits13, fmtTaxId, whtTotals, nextWhtNo } from "../core/wht.js";

const COL = "acct_wht";
const beYear = (iso) => String(+String(iso || todayISO()).slice(0, 4) + 543);

export default function Wht() {
  const { entries, cfg, users, role, toast } = useApp();
  const admin = role === "admin";
  const [list, setList] = useState(null);
  const [form, setForm] = useState(null);
  const [view, setView] = useState("");
  const [ym, setYm] = useState(monthOf(todayISO()));
  useEffect(() => backend().watchCol(COL, setList, () => setList([])), []);

  const rows = useMemo(() => (list || []).filter((w) => ym === "ALL" || monthOf(w.issueDate) === ym).sort((a, b) => `${b.book}${b.no}`.localeCompare(`${a.book}${a.no}`)), [list, ym]);
  const byForm = useMemo(() => {
    const m = new Map();
    for (const w of rows) { const t = whtTotals(w); const r = m.get(w.form) || { n: 0, amount: 0, tax: 0 }; r.n++; r.amount += t.amount; r.tax += t.tax; m.set(w.form, r); }
    return m;
  }, [rows]);

  if (!list) return <div className="card muted">กำลังโหลด…{" "}</div>;
  const cur = list.find((w) => w.id === view);

  const newForm = () => {
    const d = todayISO(), book = beYear(d);
    setForm({
      id: "w" + uid(), book, no: nextWhtNo(list, book), issueDate: d, ref: "",
      payee: "", payeeTaxId: "", payeeAddress: "", form: "f4", seq: "",
      lines: [{ row: "r5", note: "", date: d, amount: "", rate: 3, tax: "" }],
      payMode: "m1", payModeNote: "", fundGov: "", fundSSO: "", fundPVD: "",
      signer: (users.find((u) => u.role === "approver") || {}).fullName || cfg.biz.approvedBy || cfg.biz.name, useSig: false
    });
    setView("");
  };
  const del = async (w) => { if (confirm(`ลบ 50 ทวิ เล่มที่ ${w.book} เลขที่ ${w.no}?`)) { await backend().del(COL, w.id); setView(""); toast("ลบแล้ว"); } };

  if (form) return <WhtForm init={form} list={list} entries={entries} cfg={cfg} onCancel={() => setForm(null)} onSaved={(id) => { setForm(null); setView(id); }} />;
  if (cur) return (
    <div>
      <div className="card filters noprint">
        <button className="btn ghost" onClick={() => setView("")}>◀ กลับรายการ</button>
        <b>50 ทวิ เล่มที่ {cur.book} เลขที่ {cur.no}</b>
        {admin && <button className="btn ghost" onClick={() => setForm(JSON.parse(JSON.stringify(cur)))}>✏️ แก้ไข</button>}
        {admin && <button className="btn ghost" onClick={() => del(cur)}>🗑️ ลบ</button>}
        <button className="btn primary" onClick={() => window.print()}>🖨️ พิมพ์ 2 ฉบับ</button>
      </div>
      <WhtPaper w={cur} cfg={cfg} users={users} copy={1} />
      <WhtPaper w={cur} cfg={cfg} users={users} copy={2} />
    </div>
  );

  return (
    <div>
      <div className="card filters">
        <div className="inline">
          <button className="btn ghost sm" onClick={() => setYm((m) => (m === "ALL" ? m : addMonth(m, -1)))}>◀</button>
          <select value={ym} onChange={(e) => setYm(e.target.value)}>
            <option value="ALL">ทุกเดือน</option>
            {[...new Set([monthOf(todayISO()), ym, ...list.map((w) => monthOf(w.issueDate))].filter((m) => m && m !== "ALL"))].sort().reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <button className="btn ghost sm" onClick={() => setYm((m) => (m === "ALL" ? m : addMonth(m, 1)))}>▶</button>
        </div>
        {admin && <button className="btn primary" onClick={newForm}>＋ ออก 50 ทวิ</button>}
      </div>
      <div className="kpis">
        {[...byForm.entries()].map(([f, r]) => (
          <div key={f} className="card kpi"><div className="muted small">{FORM_SHORT[f]} · {r.n} ฉบับ</div><div className="kpi-v sm">ภาษี {money(r.tax)}</div><div className="muted small">เงินที่จ่าย {money(r.amount)}</div></div>
        ))}
      </div>
      <div className="card">
        <h2>🧾 หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ){ym !== "ALL" && ` · ${monthLabel(ym)}`}</h2>
        <p className="muted small">ใช้สรุปยอดยื่น ภ.ง.ด.3 (บุคคลธรรมดา) / ภ.ง.ด.53 (นิติบุคคล) ประจำเดือน · ปกติยื่นภายในวันที่ 7 ของเดือนถัดไป (ยื่นออนไลน์ได้ถึงวันที่ 15) ตรวจกำหนดล่าสุดกับกรมสรรพากรหรือนักบัญชีอีกครั้ง</p>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>เล่ม/เลขที่</th><th>วันที่</th><th>ผู้ถูกหักภาษี</th><th>แบบ</th><th>อ้างอิง</th><th className="num">เงินที่จ่าย</th><th className="num">ภาษีที่หัก</th><th /></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={8} className="muted center-t">ยังไม่มี 50 ทวิ{admin && " · กด “＋ ออก 50 ทวิ”"}</td></tr>}
              {rows.map((w) => { const t = whtTotals(w); return (
                <tr key={w.id}>
                  <td className="nowrap">{w.book}/{w.no}</td><td className="nowrap">{thaiDate(w.issueDate)}</td>
                  <td>{w.payee}<div className="muted small">{fmtTaxId(w.payeeTaxId)}</div></td>
                  <td>{FORM_SHORT[w.form]}</td><td>{w.ref || "-"}</td>
                  <td className="num">{money(t.amount)}</td><td className="num"><b>{money(t.tax)}</b></td>
                  <td><button className="btn ghost sm" onClick={() => setView(w.id)}>ดู / พิมพ์</button></td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WhtForm({ init, list, entries, cfg, onCancel, onSaved }) {
  const { users, toast } = useApp();
  const [w, setW] = useState(init);
  const [err, setErr] = useState("");
  const set = (k, v) => setW((x) => ({ ...x, [k]: v }));
  const setLine = (i, patch) => setW((x) => ({ ...x, lines: x.lines.map((l, j) => {
    if (j !== i) return l;
    const n = { ...l, ...patch };
    if ("amount" in patch || "rate" in patch) n.tax = n.rate === "" ? n.tax : String(Math.round(num(n.amount) * num(n.rate)) / 100);
    return n;
  }) }));
  const people = useMemo(() => {
    const m = new Map();
    for (const c of cfg.contacts) m.set(c.name, { taxId: c.taxId, address: c.address });
    for (const u of users) if (u.role === "staff" && u.fullName && !m.has(u.fullName)) m.set(u.fullName, { taxId: "", address: "" });
    return m;
  }, [cfg.contacts, users]);
  const pays = useMemo(() => [...vouchers(entries)].filter(([, ls]) => ls[0].type === "PV" || ls[0].type === "PC").reverse().slice(0, 150), [entries]);

  const pickPayee = (name) => {
    const p = people.get(name);
    setW((x) => ({ ...x, payee: name, payeeTaxId: p ? p.taxId || x.payeeTaxId : x.payeeTaxId, payeeAddress: p ? p.address || x.payeeAddress : x.payeeAddress, form: guessForm(name) }));
  };
  const pickRef = (no) => {
    const ls = no ? (vouchers(entries).get(no) || []) : [];
    if (!ls.length) return set("ref", "");
    const f = ls[0], amount = ls.reduce((s, e) => s + num(e.paid), 0), name = partyOf(f);
    const p = people.get(name) || {};
    setW((x) => ({ ...x, ref: no, payee: name, payeeTaxId: p.taxId || x.payeeTaxId, payeeAddress: p.address || x.payeeAddress, form: guessForm(name),
      lines: [{ ...x.lines[0], date: f.date, amount: String(amount), tax: String(Math.round(amount * num(x.lines[0].rate)) / 100), note: f.desc }] }));
  };

  // ลำดับที่ในแบบ: ลำดับของผู้ถูกหักภาษีในแบบ ภ.ง.ด. เดือนเดียวกัน
  const autoSeq = useMemo(() => {
    const m = monthOf(w.issueDate);
    const others = list.filter((x) => x.id !== w.id && x.form === w.form && monthOf(x.issueDate) === m);
    return String(others.length + 1);
  }, [list, w.id, w.form, w.issueDate]);
  const t = whtTotals(w);

  const save = async () => {
    setErr("");
    if (!w.payee.trim()) return setErr("ใส่ชื่อผู้ถูกหักภาษี");
    if (digits13(w.payeeTaxId).length !== 13) return setErr("เลขประจำตัวผู้เสียภาษีของผู้ถูกหักภาษีต้องมี 13 หลัก");
    if (!w.lines.some((l) => num(l.amount))) return setErr("ใส่จำนวนเงินที่จ่าย");
    if (digits13(cfg.biz.taxId).length !== 13) return setErr("ยังไม่มีเลขประจำตัวผู้เสียภาษีของกิจการ (ตั้งได้ที่ ⚙️ ตั้งค่า)");
    const dup = list.find((x) => x.id !== w.id && String(x.book) === String(w.book) && x.no === w.no);
    if (dup) return setErr(`เล่มที่ ${w.book} เลขที่ ${w.no} มีแล้ว`);
    const out = { ...w, payee: w.payee.trim(), payeeTaxId: digits13(w.payeeTaxId), seq: w.seq || autoSeq, ts: w.ts || Date.now() };
    await backend().put(COL, w.id, out);
    // จำเลขผู้เสียภาษีและที่อยู่ไว้ในผู้ติดต่อ ครั้งหน้าไม่ต้องพิมพ์ใหม่
    const c = cfg.contacts.find((x) => x.name === out.payee);
    if (!c || c.taxId !== out.payeeTaxId || (!c.address && out.payeeAddress)) {
      const contacts = c ? cfg.contacts.map((x) => (x === c ? { ...x, taxId: out.payeeTaxId, address: x.address || out.payeeAddress } : x))
        : [...cfg.contacts, { name: out.payee, nick: "", address: out.payeeAddress, phone: "", fax: "", taxId: out.payeeTaxId }];
      await backend().saveConfig({ ...cfg, contacts });
    }
    toast(`บันทึก 50 ทวิ เลขที่ ${w.book}/${w.no} แล้ว`);
    onSaved(w.id);
  };

  return (
    <div className="card wht-form">
      <div className="row-between"><h2>ออกหนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ)</h2><button className="btn ghost" onClick={onCancel}>ยกเลิก</button></div>
      <div className="grid3">
        <label>เล่มที่<input value={w.book} onChange={(e) => set("book", e.target.value)} /></label>
        <label>เลขที่<input value={w.no} onChange={(e) => set("no", e.target.value)} /></label>
        <label>วันที่ออกหนังสือ<input type="date" value={w.issueDate} onChange={(e) => set("issueDate", e.target.value)} /></label>
      </div>
      <label>ดึงข้อมูลจากใบจ่าย (ถ้ามี)
        <select value={w.ref} onChange={(e) => pickRef(e.target.value)}>
          <option value="">— ไม่อ้างอิง —</option>
          {pays.map(([no, ls]) => <option key={no} value={no}>{no} · {thaiDate(ls[0].date)} · {partyOf(ls[0]) || ls[0].desc} · {money(ls.reduce((s, e) => s + num(e.paid), 0))}</option>)}
        </select>
      </label>

      <h3>ผู้ถูกหักภาษี ณ ที่จ่าย</h3>
      <div className="grid2">
        <label>ชื่อ (บุคคล / บริษัท / หจก.)<input list="dl-wht" value={w.payee} onChange={(e) => pickPayee(e.target.value)} /></label>
        <label>เลขประจำตัวผู้เสียภาษี (13 หลัก)<input inputMode="numeric" value={w.payeeTaxId} onChange={(e) => set("payeeTaxId", e.target.value)} placeholder="บุคคล = เลขบัตรประชาชน" />
          <span className={`small ${digits13(w.payeeTaxId).length === 13 ? "ok-t" : "muted"}`}>{digits13(w.payeeTaxId).length}/13 หลัก</span></label>
        <label className="span2">ที่อยู่<input value={w.payeeAddress} onChange={(e) => set("payeeAddress", e.target.value)} /></label>
      </div>
      <datalist id="dl-wht">{[...people.keys()].map((n) => <option key={n} value={n} />)}</datalist>

      <div className="grid2">
        <label>ยื่นในแบบ
          <select value={w.form} onChange={(e) => set("form", e.target.value)}>{FORMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <span className="muted small">บุคคลธรรมดา = ภ.ง.ด.3 · บริษัท/หจก. = ภ.ง.ด.53</span>
        </label>
        <label>ลำดับที่ (ในแบบ ภ.ง.ด.)<input value={w.seq} onChange={(e) => set("seq", e.target.value)} placeholder={`อัตโนมัติ: ${autoSeq}`} /></label>
      </div>

      <h3>เงินได้ที่จ่าย</h3>
      {w.lines.map((l, i) => (
        <div key={i} className="wht-line">
          <label>ประเภทเงินได้<select value={l.row} onChange={(e) => setLine(i, { row: e.target.value })}>{ROW_PICK.map(([k, lb]) => <option key={k} value={k}>{lb}</option>)}</select></label>
          <label>ระบุ (ถ้ามี)<input value={l.note} onChange={(e) => setLine(i, { note: e.target.value })} placeholder="เช่น ค่าจ้างเขียนแบบ" /></label>
          <label>วันที่จ่าย<input type="date" value={l.date} onChange={(e) => setLine(i, { date: e.target.value })} /></label>
          <label>จำนวนเงินที่จ่าย<input inputMode="decimal" className="num" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} /></label>
          <label>อัตรา %<select value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value === "" ? "" : +e.target.value })}>{RATES.map((r) => <option key={r} value={r}>{r}%</option>)}<option value="">กำหนดเอง</option></select></label>
          <label>ภาษีที่หัก<input inputMode="decimal" className="num" value={l.tax} onChange={(e) => setLine(i, { tax: e.target.value, rate: "" })} /></label>
          <button type="button" className="btn ghost sm" onClick={() => setW((x) => ({ ...x, lines: x.lines.length > 1 ? x.lines.filter((_, j) => j !== i) : x.lines }))}>✕</button>
        </div>
      ))}
      <div className="row-between">
        <button type="button" className="btn ghost sm" onClick={() => setW((x) => ({ ...x, lines: [...x.lines, { row: "r5", note: "", date: x.issueDate, amount: "", rate: 3, tax: "" }] }))}>＋ เพิ่มรายการ</button>
        <div>รวมเงินที่จ่าย <b>{money(t.amount)}</b> · ภาษีที่หัก <b>{money(t.tax)}</b> <span className="muted small">({bahtText(t.tax)})</span></div>
      </div>
      <p className="muted small">อัตราที่ใช้บ่อย (ตรวจกับนักบัญชีอีกครั้ง): ค่าจ้างทำของ/ค่าบริการ 3% · ค่าโฆษณา 2% · ค่าขนส่ง 1% · ค่าเช่า 5%</p>

      <div className="grid3">
        <label>ผู้จ่ายเงิน<select value={w.payMode} onChange={(e) => set("payMode", e.target.value)}>{PAY_MODES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {w.payMode === "m4" && <label>ระบุ<input value={w.payModeNote} onChange={(e) => set("payModeNote", e.target.value)} /></label>}
        <label>ผู้ลงชื่อ (ผู้จ่ายเงิน)<input value={w.signer} onChange={(e) => set("signer", e.target.value)} /></label>
      </div>
      <details><summary className="muted">เงินสมทบกองทุน (ถ้ามี)</summary>
        <div className="grid3">
          <label>กบข./กสจ./กองทุนสงเคราะห์ครูฯ<input inputMode="decimal" value={w.fundGov} onChange={(e) => set("fundGov", e.target.value)} /></label>
          <label>กองทุนประกันสังคม<input inputMode="decimal" value={w.fundSSO} onChange={(e) => set("fundSSO", e.target.value)} /></label>
          <label>กองทุนสำรองเลี้ยงชีพ<input inputMode="decimal" value={w.fundPVD} onChange={(e) => set("fundPVD", e.target.value)} /></label>
        </div>
      </details>
      <label className="radio"><input type="checkbox" checked={!!w.useSig} onChange={(e) => set("useSig", e.target.checked)} /> ใส่รูปลายเซ็นของผู้ลงชื่อ (จากหน้า Licence)</label>
      {err && <p className="err">{err}</p>}
      <div className="actions"><button className="btn primary big" onClick={save}>💾 บันทึก แล้วดูก่อนพิมพ์</button></div>
    </div>
  );
}

// ---------- แบบฟอร์มสำหรับพิมพ์ (A4) ----------
function TaxBoxes({ id }) {
  const d = digits13(id).padEnd(13, " ");
  const groups = [[0, 1], [1, 5], [5, 10], [10, 12], [12, 13]];
  return <span className="tb">{groups.map(([a, b], gi) => <span key={gi} className="tb-g">{d.slice(a, b).split("").map((c, i) => <span key={i} className="tb-c">{c.trim()}</span>)}</span>)}</span>;
}
function WhtPaper({ w, cfg, users, copy }) {
  const b = cfg.biz;
  const t = whtTotals(w);
  const byRow = new Map();
  for (const l of w.lines) { const r = byRow.get(l.row) || []; r.push(l); byRow.set(l.row, r); }
  const signerUser = users.find((u) => u.fullName && u.fullName === w.signer);
  const [y, m, d] = String(w.issueDate).split("-").map(Number);
  const box = (on) => <span className="cb">{on ? "✓" : ""}</span>;
  return (
    <article className="paper wht">
      <div className="wht-copy">
        <div className={copy === 1 ? "on" : ""}>ฉบับที่ 1 (สำหรับผู้ถูกหักภาษี ณ ที่จ่าย ใช้แนบพร้อมกับแบบแสดงรายการภาษี)</div>
        <div className={copy === 2 ? "on" : ""}>ฉบับที่ 2 (สำหรับผู้ถูกหักภาษี ณ ที่จ่าย เก็บไว้เป็นหลักฐาน)</div>
      </div>
      <div className="wht-box">
        <div className="wht-title">
          <div><h1>หนังสือรับรองการหักภาษี ณ ที่จ่าย</h1><div>ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร</div></div>
          <div className="wht-no"><div>เล่มที่ <u>{w.book}</u></div><div>เลขที่ <u>{w.no}</u></div></div>
        </div>
        <section className="wht-party">
          <div className="wht-line1"><b>ผู้มีหน้าที่หักภาษี ณ ที่จ่าย :</b><span>เลขประจำตัวผู้เสียภาษีอากร (13 หลัก)* <TaxBoxes id={b.taxId} /></span></div>
          <div>ชื่อ <u className="fill">{b.name}</u></div>
          <div className="muted xs">(ให้ระบุว่าเป็น บุคคล นิติบุคคล บริษัท สมาคม หรือคณะบุคคล)</div>
          <div>ที่อยู่ <u className="fill">{b.address}</u></div>
        </section>
        <section className="wht-party">
          <div className="wht-line1"><b>ผู้ถูกหักภาษี ณ ที่จ่าย :</b><span>เลขประจำตัวผู้เสียภาษีอากร (13 หลัก)* <TaxBoxes id={w.payeeTaxId} /></span></div>
          <div>ชื่อ <u className="fill">{w.payee}</u></div>
          <div className="muted xs">(ให้ระบุว่าเป็น บุคคล นิติบุคคล บริษัท สมาคม หรือคณะบุคคล)</div>
          <div>ที่อยู่ <u className="fill">{w.payeeAddress}</u></div>
          <div className="wht-forms">
            <span>ลำดับที่ <span className="seqbox">{w.seq}</span> ในแบบ</span>
            {FORMS.map(([k, l]) => <span key={k}>{box(w.form === k)} {l}</span>)}
          </div>
        </section>
        <table className="wht-tbl">
          <thead><tr><th>ประเภทเงินได้พึงประเมินที่จ่าย</th><th>วัน เดือน<br />หรือปีภาษี ที่จ่าย</th><th>จำนวนเงินที่จ่าย</th><th>ภาษีที่หัก<br />และนำส่งไว้</th></tr></thead>
          <tbody>
            {WHT_ROWS.map(([k, label, lv]) => {
              const ls = byRow.get(k) || [];
              const note = ls.map((l) => l.note).filter(Boolean).join(", ");
              return (
                <tr key={k}>
                  <td style={{ paddingLeft: 6 + lv * 16 }}>{label}{note && <i> {note}</i>}</td>
                  <td className="c">{ls.map((l) => <div key={l.date + l.amount}>{l.date ? `${+l.date.slice(8)}/${+l.date.slice(5, 7)}/${+l.date.slice(0, 4) + 543}` : ""}</div>)}</td>
                  <td className="r">{ls.map((l, i) => <div key={i}>{money(l.amount)}</div>)}</td>
                  <td className="r">{ls.map((l, i) => <div key={i}>{money(l.tax)}</div>)}</td>
                </tr>
              );
            })}
            <tr className="tot"><td className="r" colSpan={2}><b>รวมเงินที่จ่ายและภาษีที่หักนำส่ง</b></td><td className="r"><b>{money(t.amount)}</b></td><td className="r"><b>{money(t.tax)}</b></td></tr>
            <tr><td colSpan={4}><b>รวมเงินภาษีที่หักนำส่ง (ตัวอักษร)</b> <span className="baht">{bahtText(t.tax)}</span></td></tr>
          </tbody>
        </table>
        <div className="wht-fund">เงินที่จ่ายเข้า กบข./กสจ./กองทุนสงเคราะห์ครูโรงเรียนเอกชน <u>{w.fundGov ? money(w.fundGov) : "........"}</u> บาท · กองทุนประกันสังคม <u>{w.fundSSO ? money(w.fundSSO) : "........"}</u> บาท · กองทุนสำรองเลี้ยงชีพ <u>{w.fundPVD ? money(w.fundPVD) : "........"}</u> บาท</div>
        <div className="wht-pay"><b>ผู้จ่ายเงิน</b> {PAY_MODES.map(([k, l]) => <span key={k}>{box(w.payMode === k)} {l}{k === "m4" && w.payModeNote ? ` ${w.payModeNote}` : ""}</span>)}</div>
        <div className="wht-foot">
          <div className="wht-warn"><b>คำเตือน</b> ผู้มีหน้าที่ออกหนังสือรับรองการหักภาษี ณ ที่จ่าย ฝ่าฝืนไม่ปฏิบัติตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร ต้องรับโทษทางอาญาตามมาตรา 35 แห่งประมวลรัษฎากร</div>
          <div className="wht-sign">
            <div>ขอรับรองว่าข้อความและตัวเลขดังกล่าวข้างต้นถูกต้องตรงกับความจริงทุกประการ</div>
            <div className="sig-row">ลงชื่อ <span className="sig-area">{w.useSig && signerUser && signerUser.sig && <img src={signerUser.sig} alt="ลายเซ็น" />}</span> ผู้จ่ายเงิน</div>
            <div>( {w.signer} )</div>
            <div>{d} {MONTHS[m - 1]} {y + 543}</div>
            <div className="muted xs">(วัน เดือน ปี ที่ออกหนังสือรับรองฯ)</div>
          </div>
        </div>
      </div>
      <div className="wht-note xs">หมายเหตุ เลขประจำตัวผู้เสียภาษีอากร (13 หลัก)* หมายถึง 1. กรณีบุคคลธรรมดาไทย ให้ใช้เลขประจำตัวประชาชนของกรมการปกครอง 2. กรณีนิติบุคคล ให้ใช้เลขทะเบียนนิติบุคคลของกรมพัฒนาธุรกิจการค้า 3. กรณีอื่น ๆ นอกเหนือจาก 1. และ 2. ให้ใช้เลขประจำตัวผู้เสียภาษีอากร (13 หลัก) ของกรมสรรพากร</div>
    </article>
  );
}
