import { useMemo, useRef, useState, useEffect } from "react";
import { useApp } from "../App.jsx";
import Attachments, { StagedFiles, uploadFiles } from "./Attachments.jsx";
import {
  TYPES, TYPE_KEYS, PAY_BY, todayISO, nextDocNo, docPrefix, guessCat, num, money, uid,
  apStatus, advStatus, recvCat, ownerFor, PC_KINDS, isDebtKind, catProblem, thaiDate, sortEntries, partyOf, UNCAT, STATUS, BANKS } from "../core/logic.js";

const blankLine = () => ({ k: uid(), desc: "", qty: "", amount: "", cat: "", auto: true });
let lastDate = todayISO();
let lastType = "PV";

export default function Entry({ draft }) {
  const { entries, cfg, write, toast, go, me, users, saveConfig } = useApp();
  const [staged, setStaged] = useState([]);
  const [learn, setLearn] = useState(true);
  const editing = draft && draft.mode === "edit";
  const [h, setH] = useState(() => draft ? { ...draft.header } : { type: lastType, date: lastDate, company: "", payee: "", ref: "", payBy: "", payBank: "", payDate: "", chqNo: "", remark: "" });
  const [lines, setLines] = useState(() => draft && draft.lines.length ? draft.lines.map((l) => ({ k: uid(), auto: !l.cat, ...l })) : [blankLine()]);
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
    for (const u of users) if (u.role === "staff" && u.fullName && !names.has(u.fullName)) names.set(u.fullName, 1);
    const top = [...freq.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([d]) => byDesc.get(d));
    const sortK = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    return { byDesc, top, descs: sortK(freq), names: sortK(names), comps: sortK(comps) };
  }, [entries, cfg.contacts]);

  const ap = useMemo(() => apStatus(entries), [entries]);
  const openAP = [...ap.values()].filter((a) => a.left > 0);
  const adv = useMemo(() => advStatus(entries, cfg), [entries, cfg]);
  const openAdv = [...adv.values()].filter((a) => a.left > 0 || (editing && a.docNo === draft.header.ref));
  const RECV = recvCat(cfg);
  // PC: เบิกคืน (ค่าใช้จ่ายจริง เลือกหมวดตามของที่ซื้อ) / ทดรองล่วงหน้า / ยืมเงิน (สองแบบหลังล็อกหมวดลูกหนี้พนักงาน)
  const [pcKind, setPcKind] = useState(() => {
    const old = draft && draft.ids && entries.find((e) => e.id === draft.ids[0]);
    if (old && old.kind) return old.kind;
    if (draft && draft.header.type === "PC" && draft.lines[0] && draft.lines[0].cat === recvCat(cfg)) return "advance";
    return "reimburse";
  });
  const lockCat = h.type === "PC" && isDebtKind(pcKind);
  const [openAfter, setOpenAfter] = useState(false);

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
    setLines((ls) => ls.map((l) => (lockCat ? { ...l, cat: RECV, auto: false } : l.auto || l.cat === RECV && h.type !== "RV" ? { ...l, cat: catFor(l.desc), auto: true } : l)));
  }, [h.type, h.company, h.payee, pcKind]); // eslint-disable-line react-hooks/exhaustive-deps

  // CL เคลียร์ / RV คืนเงิน: เลือกเลข PC ที่ยังค้างเคลียร์
  const pickAdv = (no) => {
    const a = adv.get(no);
    const src = entries.find((e) => e.docNo === no);
    setH((x) => ({ ...x, ref: no, payee: x.payee || (src && src.payee !== "-" ? src.payee : "") }));
    if (h.type === "RV" && a && !lines.some((l) => l.desc || l.amount)) {
      setLines([{ k: uid(), desc: `คืนเงินทดรองเหลือ (${no})`, qty: "", amount: String(a.left), cat: RECV, auto: false }]);
    }
  };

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
    if (e.type === "PC") setPcKind(e.kind || (e.cat === RECV ? "advance" : "reimburse"));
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
  const newCat = async (i) => {
    const hint = h.type === "RV" ? "หมวด 4: รายได้ (…)" : "หมวด 5: ค่าใช้จ่ายบริหาร (…)";
    const name = (prompt(`ชื่อหมวดใหม่ (ขึ้นต้นด้วยเลขหมวด เช่น ${hint})`, h.type === "RV" ? "หมวด 4: รายได้ ()" : "หมวด 5: ค่าใช้จ่ายบริหาร ()") || "").trim();
    if (!name || /\(\)$/.test(name)) return;
    if (!cfg.categories.includes(name)) await saveConfig({ ...cfg, categories: [...cfg.categories, name] });
    setLine(i, { cat: name, auto: false });
    toast(`เพิ่มหมวด “${name}” แล้ว`);
  };

  async function save(mode) {
    if (busy) return;
    setErr("");
    const andPrint = openAfter;
    const used = lines.filter((l) => l.desc.trim() || num(l.amount));
    if (!h.date) return setErr("ใส่วันที่ก่อน");
    if (!used.length) return setErr("ใส่รายการและจำนวนเงินอย่างน้อย 1 บรรทัด");
    if (used.some((l) => !l.desc.trim())) return setErr("มีบรรทัดที่ยังไม่ได้ใส่ 'รายการ'");
    if (used.some((l) => !num(l.amount))) return setErr("มีบรรทัดที่ยังไม่ได้ใส่จำนวนเงิน");
    // ตรวจหมวดบัญชีทุกบรรทัด
    const probs = used.map((l, i) => ({ i, p: catProblem({ type: h.type, kind: pcKind, cat: l.cat }, cfg) })).filter((x) => x.p);
    const hard = probs.find((x) => x.p.level === "error");
    if (hard) return setErr(`บรรทัดที่ ${hard.i + 1}: ${hard.p.msg}`);
    const soft = probs.filter((x) => x.p.level === "warn");
    if (soft.length && !confirm(soft.map((x) => `บรรทัดที่ ${x.i + 1}: ${x.p.msg}`).join("\n") + "\n\nบันทึกต่อไหม?")) return;
    if (!docNo.trim()) return setErr("ไม่มีเลขที่เอกสาร");
    if (h.type === "CL" && !adv.has(h.ref)) return setErr("เลือกเลข PC (เงินทดรอง) ที่จะเคลียร์ในช่อง “อ้างอิง”");
    if (mode === "checked" && !me.sig) return setErr("ยังไม่มีรูปลายเซ็นของคุณ แนบที่หน้า 🪪 Licence ก่อน หรือกด “บันทึก (Wait)” ไปก่อน");
    const old = editing ? entries.find((e) => e.id === draft.ids[0]) : null;
    if (old && (old.status === "approved" || old.status === "checked") && !confirm(`ใบนี้${STATUS[old.status].label}แล้ว ถ้าแก้ไข ใบจะกลับไปเริ่มขั้นตอนอนุมัติใหม่ ต้องการแก้ไขไหม?`)) return;
    const stamp = mode === "checked" ? { status: "checked", appr1: { id: me.id || "", uid: me.uid || "", name: me.fullName || me.nick || "", at: new Date().toISOString() } } : { status: "wait" };
    const mine = editing ? new Set(draft.ids) : new Set();
    if (entries.some((e) => e.docNo === docNo.trim() && !mine.has(e.id))) return setErr(`เลขที่ ${docNo} มีอยู่แล้ว ถ้าจะเพิ่มบรรทัดในใบเดิม ให้ไปที่หน้า 'รายการ' แล้วกดแก้ไขใบนั้น`);
    const ids = editing ? [...draft.ids] : [];
    const ts0 = editing ? draft.ts || Date.now() : Date.now();
    const puts = used.map((l, i) => ({
      id: ids[i] || "e" + uid(),
      date: h.date, type: h.type, docNo: docNo.trim(), line: i + 1,
      company: h.company.trim(), payee: h.payee.trim(), desc: l.desc.trim(), qty: num(l.qty) || "",
      cat: l.cat || "", ref: h.ref.trim(), payBy: h.payBy, payBank: h.payBy === "เงินสด" ? "" : (h.payBank || "").trim(), payDate: h.payBy === "โอน" ? h.payDate || "" : "", chqNo: h.payBy === "เช็ค" ? (h.chqNo || "").trim() : "",
      rec: T.side === "rec" ? num(l.amount) : 0, paid: T.side === "rec" ? 0 : num(l.amount),
      remark: i === 0 ? h.remark.trim() : (l.remark || ""), ts: ts0 + i, ...stamp,
      // พนักงานเห็นรายการของตัวเอง (เบิก/ยืม เคลียร์ คืนเงิน)
      ownerUid: ownerFor({ payee: h.payee, ref: h.ref }, entries, users) || (old && old.ownerUid) || "",
      kind: h.type === "PC" ? pcKind : old && old.kind, reqId: old && old.reqId
    }));
    const dels = ids.slice(used.length);
    setBusy(true);
    try {
      await write(puts, dels);
      if (staged.length) { await uploadFiles(docNo.trim(), staged, me.fullName || me.nick || ""); setStaged([]); }
      // จำหมวด: รายการที่เลือกหมวดเองและระบบยังจัดให้ไม่ได้ เพิ่มเป็นคำค้น ครั้งหน้าจะจัดให้อัตโนมัติ
      if (learn && !lockCat) {
        const add = [];
        for (const l of used) {
          const d = l.desc.trim();
          if (!l.cat || d.length < 3) continue;
          if (guessCat({ type: h.type, desc: d, company: h.company, payee: h.payee }, cfg) === l.cat) continue;
          if (cfg.keywords.some((k) => k.k === d && k.c === l.cat) || add.some((k) => k.k === d)) continue;
          add.push({ k: d, t: h.type === "RV" ? "RV" : "", c: l.cat });
        }
        if (add.length) await saveConfig({ ...cfg, keywords: [...cfg.keywords, ...add] });
      }
      lastDate = h.date; lastType = h.type;
      toast(`บันทึกแล้ว ${docNo} · ${money(total)} บาท · ${STATUS[stamp.status].label}`);
      if (andPrint) go("approve", { doc: docNo.trim() });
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
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save("wait"); }
    else if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault();
  };

  const recent = useMemo(() => sortEntries(entries).slice(-12).reverse(), [entries]);
  const allCats = cfg.categories;

  return (
    <div className="entry-wrap">
      <form className="card entry" onKeyDown={onKey} onSubmit={(e) => { e.preventDefault(); save("wait"); }}>
        <div className="row-between">
          <h2>{editing ? `แก้ไขใบ ${draft.docNo}` : draft && draft.title ? draft.title : draft && draft.mode === "copy" ? "ทำซ้ำรายการ" : "บันทึกรายการใหม่"}</h2>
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
              {PAY_BY.map((p) => <button type="button" key={p} className={h.payBy === p ? "on" : ""} onClick={() => { const v = h.payBy === p ? "" : p; setH((x) => ({ ...x, payBy: v, payBank: v && v !== "เงินสด" ? x.payBank || localStorage.getItem("last-bank") || "" : "", payDate: v === "โอน" ? x.payDate || x.date : x.payDate })); }}>{p}</button>)}
            </div>
          </label>
          {(h.payBy === "โอน" || h.payBy === "เช็ค") && <>
            <label>ธนาคาร (เลือกจากรายการหรือพิมพ์เอง)
              <input list="dl-bank" value={h.payBank || ""} onChange={(e) => { setHead("payBank", e.target.value); localStorage.setItem("last-bank", e.target.value); }} placeholder="เช่น กสิกรไทย" />
              <datalist id="dl-bank">{BANKS.map((b) => <option key={b} value={b} />)}</datalist></label>
            {h.payBy === "โอน" ? <label>วันที่โอน<input type="date" value={h.payDate || ""} onChange={(e) => setHead("payDate", e.target.value)} /></label>
              : <label>เลขที่เช็ค<input value={h.chqNo || ""} onChange={(e) => setHead("chqNo", e.target.value)} /></label>}
          </>}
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

        {h.type === "PC" && (
          <div className="pc-kind">
            <span className="muted small">PC แบบไหน:</span>
            <div className="seg">
              {Object.entries(PC_KINDS).map(([k, l]) => <button type="button" key={k} className={pcKind === k ? "on" : ""} onClick={() => setPcKind(k)}>{l}</button>)}
            </div>
          </div>
        )}
        <div className="grid2">
          <label>{h.type === "RV" ? "ได้รับเงินจาก (ลูกค้า)" : h.type === "PC" || h.type === "CL" ? "ผู้เบิก (พนักงาน)" : "ผู้รับเงิน / ลูกค้า"}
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
              <select value={l.cat} disabled={lockCat} onChange={(e) => (e.target.value === "__new" ? newCat(i) : setLine(i, { cat: e.target.value, auto: false }))} className={!l.cat ? "warn" : l.auto ? "auto" : ""} aria-label="หมวดบัญชี">
                <option value="">{UNCAT} – เลือกเอง</option>
                {[...new Set([...allCats, l.cat].filter(Boolean))].map((c) => <option key={c} value={c}>{c}</option>)}
                <option value="__new">＋ เพิ่มหมวดใหม่…</option>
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
          <label>{h.type === "CL" ? "เคลียร์เงินทดรองใบไหน (เลข PC)" : "อ้างอิง (เลข AP / PC / INV)"}
            {h.type === "CL" || (h.type === "RV" && openAdv.length > 0) ? (
              <select value={adv.has(h.ref) ? h.ref : ""} onChange={(e) => (e.target.value ? pickAdv(e.target.value) : setHead("ref", ""))}>
                <option value="">{h.type === "CL" ? "— เลือกเลข PC ที่จะเคลียร์ —" : "— ไม่ใช่เงินคืนจากเงินทดรอง —"}</option>
                {openAdv.map((a) => <option key={a.docNo} value={a.docNo}>{a.docNo} · {a.party} · ค้างเคลียร์ {money(a.left)}</option>)}
              </select>
            ) : h.type === "PV" && openAP.length > 0 ? (
              <select value={openAP.some((a) => a.docNo === h.ref) ? h.ref : ""} onChange={(e) => (e.target.value ? payAP(e.target.value) : setHead("ref", ""))}>
                <option value="">— ไม่ได้จ่ายหนี้ AP —</option>
                {openAP.map((a) => <option key={a.docNo} value={a.docNo}>{a.docNo} · {a.party} · ค้าง {money(a.left)}</option>)}
              </select>
            ) : <input value={h.ref} onChange={(e) => setHead("ref", e.target.value)} placeholder="ถ้ามี" />}
          </label>
          <label>หมายเหตุ<input value={h.remark} onChange={(e) => setHead("remark", e.target.value)} /></label>
        </div>

        {h.type === "PC" && <p className="hint">{pcKind === "reimburse"
          ? "เบิกคืน: พนักงานจ่ายค่าของไปก่อน มีบิลแล้ว · เลือกหมวดตามของที่ซื้อ (ไม่ใช่หนี้พนักงาน)"
          : pcKind === "advance"
            ? "เบิกเงินทดรองล่วงหน้า: ลงหมวดลูกหนี้พนักงาน · ได้บิลกลับมาให้ทำ CL เคลียร์ ถ้ามีเงินเหลือคืนให้ทำ RV แล้วเลือกเลข PC ในช่องอ้างอิง"
            : "ยืมเงิน: ลงหมวดลูกหนี้พนักงาน · เวลาคืนให้ทำ RV ผู้จ่ายเป็นชื่อพนักงาน (หรือเลือกเลข PC ในช่องอ้างอิง)"}</p>}
        {h.type === "CL" && <p className="hint">CL = เอาบิลค่าใช้จ่ายจริงมาหักล้างเงินทดรอง (ไม่ตัดยอดเงินซ้ำ เพราะเงินออกไปตอน PC แล้ว) ใส่แต่ละบิลเป็นบรรทัด แล้วเลือกหมวดให้ถูก{adv.get(h.ref) ? ` · ค้างเคลียร์ ${money(adv.get(h.ref).left)} บาท` : ""}</p>}
        {h.type === "AP" && <p className="hint">AP = ได้บิลแต่ยังไม่จ่าย (ไม่ตัดยอดเงินคงเหลือ) พอจ่ายจริงให้ทำ PV แล้วเลือกเลข AP ในช่อง “อ้างอิง”</p>}
        {lines.some((l) => l.desc || l.amount) && (() => {
          const msgs = lines.map((l, i) => (l.desc || l.amount) && l.cat ? catProblem({ type: h.type, kind: pcKind, cat: l.cat }, cfg) : null).map((p, i) => p && { i, p }).filter(Boolean);
          return msgs.length ? <ul className="cat-check">{msgs.map(({ i, p }) => <li key={i} className={p.level === "error" ? "err-t" : "warn-t"}>{p.level === "error" ? "⛔" : "⚠️"} บรรทัดที่ {i + 1}: {p.msg}</li>)}</ul> : null;
        })()}
        {editing ? <Attachments docNo={draft.docNo} editable type={h.type} payBy={h.payBy} by={me.fullName || me.nick} /> : <StagedFiles staged={staged} setStaged={setStaged} type={h.type} payBy={h.payBy} />}
        {!lockCat && <label className="radio small"><input type="checkbox" checked={learn} onChange={(e) => setLearn(e.target.checked)} /> 🧠 จำหมวดที่เลือกเอง ครั้งหน้าระบบจัดให้อัตโนมัติ</label>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="actions">
          <button className="btn big" disabled={busy}>💾 บันทึก (Wait) <span className="kbd">Ctrl+Enter</span></button>
          <button type="button" className="btn primary big" disabled={busy} onClick={() => save("checked")} title="บันทึกและเซ็นอนุมัติในฐานะผู้จัดทำ แล้วส่งต่อให้ผู้อนุมัติ">✅ Save approved</button>
          <label className="radio"><input type="checkbox" checked={openAfter} onChange={(e) => setOpenAfter(e.target.checked)} /> เปิดใบสำคัญหลังบันทึก</label>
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
