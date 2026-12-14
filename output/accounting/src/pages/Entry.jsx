import { useMemo, useRef, useState, useEffect } from "react";
import { useApp } from "../App.jsx";
import {
  TYPES, TYPE_KEYS, PAY_BY, todayISO, nextDocNo, docPrefix, guessCat, num, money, uid,
  apStatus, thaiDate, sortEntries, partyOf, UNCAT
} from "../core/logic.js";

const blankLine = () => ({ k: uid(), desc: "", qty: "", amount: "", cat: "", auto: true });
let lastDate = todayISO();
let lastType = "PV";

export default function Entry({ draft }) {
  const { entries, cfg, write, toast, go } = useApp();
  const editing = draft && draft.mode === "edit";
  const [h, setH] = useState(() => draft ? { ...draft.header } : { type: lastType, date: lastDate, company: "", payee: "", ref: "", payBy: "", remark: "" });
  const [lines, setLines] = useState(() => draft && draft.lines.length ? draft.lines.map((l) => ({ k: uid(), auto: false, ...l })) : [blankLine()]);
  const [manualNo, setManualNo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const firstDesc = useRef(null);
  const T = TYPES[h.type];

  // ---------- ข้อมูลช่วยกรอกจากประวัติ ----------
  const hist = useMemo(() => {
    const byDesc = new Map(), freq = new Map(), names = new Map(), comps = new Map();
    for (const e of sortEntries(entries)) {
      if (e.desc) { byDesc.set(e.desc, e); freq.set(e.desc, (freq.get(e.desc) || 0) + 1); }
      if (e.payee && e.payee !== "-") names.set(e.payee, (names.get(e.payee) || 0) + 1);
      if (e.company && e.company !== "-") comps.set(e.company, (comps.get(e.company) || 0) + 1);
    }
    for (const c of cfg.contacts) { if (!names.has(c.name)) names.set(c.name, 0); }
    const top = [...freq.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([d]) => byDesc.get(d));
    const sortK = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    return { byDesc, top, descs: sortK(freq), names: sortK(names), comps: sortK(comps) };
  }, [entries, cfg.contacts]);

  const ap = useMemo(() => apStatus(entries), [entries]);
  const openAP = [...ap.values()].filter((a) => a.left > 0);

  const original = editing ? draft.docNo : "";
  const autoNo = useMemo(() => {
    if (editing && original.startsWith(docPrefix(h.type, h.date || todayISO(), cfg))) return original;
    return nextDocNo(h.type, h.date || todayISO(), entries, cfg);
  }, [editing, original, h.type, h.date, entries, cfg]);
  const docNo = manualNo != null ? manualNo : autoNo;

  // ---------- หมวดอัตโนมัติ ----------
  const catFor = (desc, hh = h) => {
    const prev = hist.byDesc.get(desc);
    if (prev && prev.cat && prev.type === hh.type) return prev.cat;
    return guessCat({ type: hh.type, desc, company: hh.company, payee: hh.payee }, cfg);
  };
  useEffect(() => {
    setLines((ls) => ls.map((l) => (l.auto ? { ...l, cat: catFor(l.desc) } : l)));
  }, [h.type, h.company, h.payee]); // eslint-disable-line react-hooks/exhaustive-deps

  const setHead = (k, v) => setH((x) => ({ ...x, [k]: v }));
  const setLine = (i, patch) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const onDesc = (i, desc) => {
    const prev = hist.byDesc.get(desc);
    const patch = { desc };
    if (lines[i].auto) patch.cat = catFor(desc);
    if (prev && i === 0) {
      // เลือกรายการที่เคยบันทึก → เติมคน/บริษัท/วิธีชำระให้ ถ้ายังว่าง
      setH((x) => ({
        ...x,
        company: x.company || (prev.company && prev.company !== "-" ? prev.company : ""),
        payee: x.payee || (prev.payee && prev.payee !== "-" ? prev.payee : ""),
        payBy: x.payBy || prev.payBy || ""
      }));
    }
    setLine(i, patch);
  };

  const applyTemplate = (e) => {
    const amt = num(e.rec) || num(e.paid);
    const hh = { ...h, type: e.type, company: e.company === "-" ? "" : e.company || "", payee: e.payee === "-" ? "" : e.payee || "", payBy: e.payBy || h.payBy };
    setH(hh);
    setLines([{ k: uid(), desc: e.desc, qty: e.qty || "", amount: amt ? String(amt) : "", cat: e.cat || catFor(e.desc, hh), auto: !e.cat }]);
    setManualNo(null);
    setTimeout(() => { const el = document.getElementById("amt-0"); if (el) { el.focus(); el.select(); } }, 0);
  };

  const payAP = (no) => {
    setHead("ref", no);
    const a = ap.get(no);
    if (!a) return;
    const src = entries.find((e) => e.docNo === no);
    setH((x) => ({ ...x, ref: no, company: x.company || (src && src.company !== "-" ? src.company : ""), payee: x.payee || (src && src.payee !== "-" ? src.payee : "") }));
    if (!lines.some((l) => l.desc || l.amount)) {
      setLines([{ k: uid(), desc: src ? src.desc : "", qty: "", amount: String(a.left), cat: src ? src.cat : "", auto: false }]);
    }
  };

  const total = lines.reduce((s, l) => s + num(l.amount), 0);

  async function save(andPrint) {
    if (busy) return;
    setErr("");
    const used = lines.filter((l) => l.desc.trim() || num(l.amount));
    if (!h.date) return setErr("ใส่วันที่ก่อน");
    if (!used.length) return setErr("ใส่รายการและจำนวนเงินอย่างน้อย 1 บรรทัด");
    if (used.some((l) => !l.desc.trim())) return setErr("มีบรรทัดที่ยังไม่ได้ใส่ 'รายการ'");
    if (used.some((l) => !num(l.amount))) return setErr("มีบรรทัดที่ยังไม่ได้ใส่จำนวนเงิน");
    if (!docNo.trim()) return setErr("ไม่มีเลขที่เอกสาร");
    const mine = editing ? new Set(draft.ids) : new Set();
    if (entries.some((e) => e.docNo === docNo.trim() && !mine.has(e.id))) return setErr(`เลขที่ ${docNo} มีอยู่แล้ว ถ้าจะเพิ่มบรรทัดในใบเดิม ให้ไปที่หน้า 'รายการ' แล้วกดแก้ไขใบนั้น`);
    const ids = editing ? [...draft.ids] : [];
    const ts0 = editing ? draft.ts || Date.now() : Date.now();
    const puts = used.map((l, i) => ({
      id: ids[i] || "e" + uid(),
      date: h.date, type: h.type, docNo: docNo.trim(), line: i + 1,
      company: h.company.trim(), payee: h.payee.trim(), desc: l.desc.trim(), qty: num(l.qty) || "",
      cat: l.cat || "", ref: h.ref.trim(), payBy: h.payBy,
      rec: T.side === "rec" ? num(l.amount) : 0, paid: T.side === "rec" ? 0 : num(l.amount),
      remark: i === 0 ? h.remark.trim() : (l.remark || ""), ts: ts0 + i
    }));
    const dels = ids.slice(used.length);
    setBusy(true);
    try {
      await write(puts, dels);
      lastDate = h.date; lastType = h.type;
      toast(`บันทึกแล้ว ${docNo} · ${money(total)} บาท`);
      if (andPrint) go("voucher", { doc: docNo.trim() });
      else if (editing) go("ledger");
      else {
        setLines([blankLine()]);
        setH((x) => ({ ...x, company: "", payee: "", ref: "", remark: "" }));
        setManualNo(null);
        setTimeout(() => firstDesc.current && firstDesc.current.focus(), 0);
      }
    } catch (e) { setErr("บันทึกไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  }

  const onKey = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(false); }
    else if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
  };

  const recent = useMemo(() => sortEntries(entries).slice(-12).reverse(), [entries]);
  const allCats = cfg.categories;

  return (
    <div className="entry-wrap">
      <form className="card entry" onKeyDown={onKey} onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <div className="row-between">
          <h2>{editing ? `แก้ไขใบ ${draft.docNo}` : draft && draft.mode === "copy" ? "ทำซ้ำรายการ" : "บันทึกรายการใหม่"}</h2>
          {editing && <button type="button" className="btn ghost" onClick={() => go("ledger")}>ยกเลิก</button>}
        </div>

        <div className="types" role="radiogroup" aria-label="ประเภท">
          {TYPE_KEYS.map((k) => (
            <button type="button" key={k} role="radio" aria-checked={h.type === k} className={`type t-${k} ${h.type === k ? "on" : ""}`} onClick={() => { setHead("type", k); setManualNo(null); }}>
              <b>{k}</b><span>{TYPES[k].short}</span>
            </button>
          ))}
        </div>

        <div className="grid3">
          <label>วันที่
            <div className="inline">
              <input type="date" value={h.date} onChange={(e) => setHead("date", e.target.value)} required />
              <button type="button" className="btn ghost sm" onClick={() => setHead("date", todayISO())}>วันนี้</button>
            </div>
          </label>
          <label>เลขที่เอกสาร
            <div className="inline">
              {manualNo == null
                ? <><output className="docno">{docNo}</output><button type="button" className="btn ghost sm" onClick={() => setManualNo(docNo)}>แก้เอง</button></>
                : <><input value={manualNo} onChange={(e) => setManualNo(e.target.value)} /><button type="button" className="btn ghost sm" onClick={() => setManualNo(null)}>อัตโนมัติ</button></>}
            </div>
          </label>
          <label>ชำระโดย
            <div className="seg">
              {PAY_BY.map((p) => <button type="button" key={p} className={h.payBy === p ? "on" : ""} onClick={() => setHead("payBy", h.payBy === p ? "" : p)}>{p}</button>)}
            </div>
          </label>
        </div>

        {!editing && hist.top.length > 0 && (
          <div className="chips">
            <span className="muted small">รายการที่ใช้บ่อย (กดเพื่อเติมให้):</span>
            {hist.top.map((e) => (
              <button type="button" key={e.desc} className={`chip t-${e.type}`} onClick={() => applyTemplate(e)} title={`${e.type} · ${partyOf(e)} · ${money(num(e.rec) || num(e.paid))}`}>
                <b>{e.type}</b> {e.desc}
              </button>
            ))}
          </div>
        )}

        <div className="grid2">
          <label>{h.type === "RV" ? "ได้รับเงินจาก (ลูกค้า)" : "ผู้รับเงิน / ลูกค้า"}
            <input list="dl-names" value={h.payee} onChange={(e) => setHead("payee", e.target.value)} placeholder="พิมพ์ชื่อ หรือเลือกจากรายชื่อ" />
          </label>
          <label>บริษัท / หจก. / ร้าน <span className="muted small">(ถ้ามี)</span>
            <input list="dl-comps" value={h.company} onChange={(e) => setHead("company", e.target.value)} />
          </label>
        </div>

        <div className="lines">
          <div className="line head"><span>รายการ</span><span>จำนวน</span><span>{T.side === "rec" ? "รับ (บาท)" : "จ่าย (บาท)"}</span><span>หมวดบัญชี</span><span /></div>
          {lines.map((l, i) => (
            <div className="line" key={l.k}>
              <input ref={i === 0 ? firstDesc : null} list="dl-desc" value={l.desc} onChange={(e) => onDesc(i, e.target.value)} placeholder={i === 0 ? "เช่น ค่าน้ำมัน, รับค่าเขียนแบบ…" : "รายการเพิ่ม (ใบเดียวกัน)"} aria-label="รายการ" autoFocus={i === 0 && !draft} />
              <input inputMode="decimal" value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} aria-label="จำนวน" />
              <input id={`amt-${i}`} inputMode="decimal" className="num" value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} placeholder="0.00" aria-label="จำนวนเงิน" />
              <select value={l.cat} onChange={(e) => setLine(i, { cat: e.target.value, auto: false })} className={!l.cat ? "warn" : l.auto ? "auto" : ""} aria-label="หมวดบัญชี">
                <option value="">{UNCAT} – เลือกเอง</option>
                {[...new Set([...allCats, l.cat].filter(Boolean))].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <button type="button" className="btn ghost sm x" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [blankLine()]))} aria-label="ลบบรรทัด">✕</button>
            </div>
          ))}
          <div className="row-between">
            <button type="button" className="btn ghost sm" onClick={() => setLines((ls) => [...ls, blankLine()])}>＋ เพิ่มบรรทัด (ใบเดียวกัน)</button>
            <div className="total">รวม <b>{money(total)}</b> บาท</div>
          </div>
        </div>

        <div className="grid2">
          <label>อ้างอิง (เลข AP / INV)
            {h.type !== "AP" && h.type !== "RV" && openAP.length > 0 ? (
              <select value={openAP.some((a) => a.docNo === h.ref) ? h.ref : ""} onChange={(e) => (e.target.value ? payAP(e.target.value) : setHead("ref", ""))}>
                <option value="">— ไม่ได้จ่ายหนี้ AP —</option>
                {openAP.map((a) => <option key={a.docNo} value={a.docNo}>{a.docNo} · {a.party} · ค้าง {money(a.left)}</option>)}
              </select>
            ) : <input value={h.ref} onChange={(e) => setHead("ref", e.target.value)} placeholder="ถ้ามี" />}
          </label>
          <label>หมายเหตุ<input value={h.remark} onChange={(e) => setHead("remark", e.target.value)} /></label>
        </div>

        {h.type === "AP" && <p className="hint">AP = ได้บิลแต่ยังไม่จ่าย (ไม่ตัดยอดเงินคงเหลือ) พอจ่ายจริงให้ทำ PV แล้วเลือกเลข AP ในช่อง “อ้างอิง”</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions">
          <button className="btn primary big" disabled={busy}>💾 บันทึก <span className="kbd">Ctrl+Enter</span></button>
          <button type="button" className="btn big" disabled={busy} onClick={() => save(true)}>🖨️ บันทึกแล้วพิมพ์ใบสำคัญ</button>
        </div>
      </form>

      <aside className="card recent">
        <h3>บันทึกล่าสุด</h3>
        {recent.length === 0 && <p className="muted">ยังไม่มีรายการ · นำเข้าจาก Excel เดิมได้ที่หน้า ⚙️ ตั้งค่า</p>}
        <ul>
          {recent.map((e) => (
            <li key={e.id}>
              <span className={`badge t-${e.type}`}>{e.type}</span>
              <div className="grow">
                <div className="ellip">{e.desc}</div>
                <div className="muted small">{thaiDate(e.date)} · {e.docNo} · {partyOf(e) || "-"}</div>
              </div>
              <b className={num(e.rec) ? "pos" : "neg"}>{money(num(e.rec) || num(e.paid))}</b>
            </li>
          ))}
        </ul>
      </aside>

      <datalist id="dl-desc">{hist.descs.map((d) => <option key={d} value={d} />)}</datalist>
      <datalist id="dl-names">{hist.names.map((d) => <option key={d} value={d} />)}</datalist>
      <datalist id="dl-comps">{hist.comps.map((d) => <option key={d} value={d} />)}</datalist>
    </div>
  );
}
