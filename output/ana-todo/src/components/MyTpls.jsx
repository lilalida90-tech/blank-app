import { useRef, useState, useEffect } from "react";
import { toast, useStore } from "../lib/store.js";
import { T } from "../lib/i18n.js";
import { tpls, makeTpl, refTpl, setDef, delTpl, readRef, shots } from "../lib/cuttpl.js";
import { FILTERS } from "../lib/cutrender.js";
import { putFile } from "../lib/packs.js";
import { makeSheet } from "../lib/genplan.js";

// แม่แบบของฉัน: บันทึกจากคลิปที่แต่งไว้ หรือจากวิดีโอตัวอย่าง · ⭐ = ใส่ให้คลิปใหม่อัตโนมัติ
export default function MyTpls({ cur, snap, onUse, useLabel, setErr, open, onSaved }) {
  useStore();
  const [name, setName] = useState(""), [end, setEnd] = useState(""), [work, setWork] = useState(""), [ref, setRef] = useState(null), [sure, setSure] = useState(""), inp = useRef(null), forId = useRef(""), file = useRef(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(""), 3500); return () => clearTimeout(t); }, [sure]);
  const list = tpls(), nm = (d) => name.trim() || d + (list.length ? " " + (list.length + 1) : "");
  const done = (t) => { if (onSaved) onSaved(t); setName(""); setEnd(""); setRef(null); toast(t.def ? T("บันทึกแม่แบบ “{a}” แล้ว คลิปใหม่จะใช้แบบนี้เลย", { a: t.name }) : T("บันทึกแม่แบบ “{a}” แล้ว", { a: t.name })); };
  const look = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; file.current = f; setErr(""); setWork(T("AI กำลังดูวิดีโอตัวอย่าง {a}%", { a: 0 })); try { const r = await readRef(f, (q) => alive.current && setWork(T("AI กำลังดูวิดีโอตัวอย่าง {a}%", { a: Math.round(q * 100) }))); if (alive.current) setRef(r); } catch (x) { if (alive.current) setErr(T("เปิดวิดีโอตัวอย่างนี้ไม่ได้ในเบราว์เซอร์นี้")); } if (alive.current) setWork(""); };
  const saveRef = () => {
    const f = file.current, r = ref, t = forId.current ? refTpl(forId.current, r) : makeTpl({ name: nm(T("แบบตามตัวอย่าง")), o: { ratio: r.ratio }, clip: { fl: r.fl }, style: r.wall ? "wall" : "rhythm", sh: r.wall ? null : r.sh, end }); forId.current = ""; done(t);
    // ภาพย่อของตัวอย่าง เก็บในเครื่องนี้ ไว้ส่งให้ Claude ดูตอนให้ช่วยคิด
    makeSheet([{ id: "ref", kind: "video", dur: r.len, blob: f, name: f.name }], null, 18).then((b) => putFile("t:" + t.id, b)).catch(() => {});
  };
  const attach = (id) => { forId.current = id || ""; inp.current.click(); };
  return (
    <details className="cu-auto my-t" open={open}><summary>⭐ {T("แม่แบบของฉัน")}{list.length ? " (" + list.length + ")" : ""}</summary>
      {list.length > 0 && <ul className="my-l">{list.map((t) => <li key={t.id} className={cur === t.id ? "on" : ""}>
        <div><b translate="no">{t.name}</b><small>{[t.def && T("ใช้อัตโนมัติ"), t.style === "wall" ? T("รูปลอย") : shots(t).length ? T("ตัดตาม {a} ช็อต", { a: shots(t).length }) : T("ยังไม่มีจังหวะตัด"), t.o.ratio && !t.o.ratio.startsWith("x") && t.o.ratio, t.look && t.look.fl && T((FILTERS.find((f) => f[0] === t.look.fl) || ["", ""])[1]), t.song && "🎵", t.end && "“" + t.end.slice(0, 16) + "”"].filter(Boolean).join(" · ")}</small>{t.style !== "wall" && !t.sh && <button type="button" className="lk" onClick={() => attach(t.id)}>{T("🎞️ แนบตัวอย่างให้แม่แบบนี้")}</button>}</div>
        <button type="button" className={"st" + (t.def ? " on" : "")} aria-pressed={!!t.def} aria-label={T("ใช้ “{a}” กับคลิปใหม่อัตโนมัติ", { a: t.name })} onClick={() => setDef(t.id)}>{t.def ? "★" : "☆"}</button>
        {onUse && <button type="button" className="btn-pill sm" onClick={() => onUse(cur === t.id ? null : t)}>{cur === t.id ? T("เลิกใช้") : useLabel}</button>}
        <button type="button" className="x" aria-label={T("ลบแม่แบบ {a}", { a: t.name })} onClick={() => (sure === t.id ? delTpl(t.id) : setSure(t.id))}>{sure === t.id ? T("ลบ?") : "✕"}</button></li>)}</ul>}
      <p className="cp-note">{list.length ? T("★ = คลิปใหม่จะใช้แม่แบบนี้ให้อัตโนมัติ") : T("ตั้งไว้ครั้งเดียว คลิปใหม่จะได้โทนสี ฟอนต์ ขนาด จังหวะ เพลง และข้อความจบแบบเดียวกันอัตโนมัติ")}</p>
      <div className="my-n"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={T("ชื่อแม่แบบ เช่น ทริปฮีลใจ")} aria-label={T("ชื่อแม่แบบ")} translate="no" /><input value={end} onChange={(e) => setEnd(e.target.value)} placeholder={T("ข้อความจบคลิป เช่น ชื่อช่อง (ไม่บังคับ)")} aria-label={T("ข้อความจบคลิป")} translate="no" /></div>
      <input ref={inp} type="file" accept="video/*" hidden onChange={look} data-tpl="ref" />
      {work ? <p className="cu-busy" role="status">{work}</p> : ref ? <div className="gn-un"><b>{T("AI เห็นว่า:")}</b> {T("ยาว {a} วินาที {b} ช็อต ช็อตละราว {c} วินาที", { a: ref.len, b: ref.rh.length, c: ref.mid })} · {ref.ratio} · {T("โทน")}{T(ref.flName)}{ref.wall ? " · " + T("ใกล้กับแบบรูปลอย") : <><br />{[ref.flash && T("แฟลชขาว {a} จุด", { a: ref.flash }), ref.fade && T("ค่อย ๆ จาง {a} จุด", { a: ref.fade }), ref.punch && T("ซูมกระแทก {a} จุด", { a: ref.punch })].filter(Boolean).join(" · ") || T("ตัดตรง ไม่มีเอฟเฟกต์เปลี่ยนช่วง")}</>}
        <div className="cps-act"><button type="button" className="btn-ink" onClick={saveRef}>{T("บันทึกเป็นแม่แบบ")}</button><button type="button" className="btn-pill sm" onClick={() => { forId.current = ""; setRef(null); }}>{T("ยกเลิก")}</button></div></div>
        : <div className="cl-chips">{snap && <button type="button" className="on" onClick={() => done(makeTpl({ ...snap(), name: nm(T("แบบของฉัน")), end: end || snap().end }))}>{T("💾 จำแบบที่แต่งอยู่ตอนนี้")}</button>}<button type="button" onClick={() => attach("")}>{T("🎞️ สร้างจากวิดีโอตัวอย่าง")}</button></div>}
    </details>
  );
}
