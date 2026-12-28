import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../lib/store.js";
import { T } from "../lib/i18n.js";
import { thD, today } from "../lib/util.js";
import { PLATFORMS } from "../lib/clips.js";
import { PACK_ST, packSt, packLabel, packs, packIds, getFile } from "../lib/packs.js";

// กล่องถามยืนยัน: acts = [[ข้อความ, ฟังก์ชัน, แบบปุ่ม]]
export function Ask({ q, onClose }) {
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  return createPortal(
    <div className="cps pk-ask" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cps-in" role="alertdialog" aria-label={q.t}>
        <h3>{q.t}</h3><p>{q.d}</p>
        {q.names && <ul>{q.names.slice(0, 6).map((n, i) => <li key={i} translate="no">{n}</li>)}{q.names.length > 6 && <li>…</li>}</ul>}
        <div className="cps-act">{q.acts.map(([l, f, c]) => <button key={l} type="button" className={c || "btn-pill"} onClick={() => { onClose(); f(); }}>{l}</button>)}<button type="button" className="btn-pill" onClick={onClose}>{T("ยกเลิก")}</button></div>
      </div>
    </div>, document.body);
}

// ฟอร์มบันทึก/แก้ไขชุด · f = { mode: "media" | "cut" | "edit", id?, n }
export function PackForm({ f, map, url, onSave, onClose }) {
  const list = packs().slice().sort((a, b) => (packSt(a) === "posted") - (packSt(b) === "posted"));
  const x = f.mode === "edit" ? packs().find((p) => p.id === f.id) : null;
  const [to, setTo] = useState("new");
  const [v, setV] = useState(() => ({ text: x ? x.text : T("ชุด") + " " + thD(today()), st: x ? packSt(x) : "edit", platform: x ? x.platform : "TikTok", date: x ? x.date || "" : "", note: x ? x.note || "" : "" }));
  const [ids, setIds] = useState(() => (x ? x.pack.m || [] : []));
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, a) => setV((o) => ({ ...o, [k]: a }));
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  const add = !x && to === "old";
  const submit = async (e) => { e.preventDefault(); if (add ? !pick : !v.text.trim()) return; setBusy(true); await onSave(add ? { add: pick } : { ...v, text: v.text.trim(), m: ids }); setBusy(false); };
  return createPortal(
    <div className="cps" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="cps-in" role="dialog" aria-label={T(x ? "แก้ไขชุด" : "บันทึกเป็นชุด")} onSubmit={submit} data-lenis-prevent>
        <h3>📦 {T(x ? "แก้ไขชุด" : "บันทึกเป็นชุด")}</h3>
        {!x && <p className="cp-note">{f.mode === "cut" ? T("เก็บงานตัดนี้ไว้แต่งต่อได้ทุกเมื่อ") : T("เลือกไว้ {a} ไฟล์", { a: f.n })} · {T("รูปและวิดีโออยู่ในเครื่องนี้ ไม่อัปโหลด")}</p>}
        {!x && list.length > 0 && <div className="cl-chips" role="group" aria-label={T("เก็บไว้ที่")}><button type="button" className={!add ? "on" : ""} aria-pressed={!add} onClick={() => setTo("new")}>{T("ชุดใหม่")}</button><button type="button" className={add ? "on" : ""} aria-pressed={add} onClick={() => setTo("old")}>{T("เพิ่มเข้าชุดเดิม")}</button></div>}
        {add ? (
          <div className="pk-list" role="radiogroup" aria-label={T("เลือกชุด")}>{list.map((p) => <button key={p.id} type="button" role="radio" aria-checked={pick === p.id} className={pick === p.id ? "on" : ""} onClick={() => setPick(p.id)}><b translate="no">{p.text}</b><small>{T(packLabel(p))} · {T("{a} ไฟล์", { a: packIds(p).length })}</small></button>)}</div>
        ) : (
          <>
            <label>{T("ชื่อชุด")}<input value={v.text} onChange={(e) => set("text", e.target.value)} required maxLength={120} /></label>
            <div className="pk-st"><span>{T("สถานะ")}</span><div className="cl-chips" role="group" aria-label={T("สถานะ")}>{PACK_ST.map(([k, l]) => <button key={k} type="button" className={v.st === k ? "on" : ""} aria-pressed={v.st === k} onClick={() => set("st", k)}>{T(l)}</button>)}</div></div>
            <div className="cps-g">
              <label>{T("แพลตฟอร์ม")}<select value={v.platform} onChange={(e) => set("platform", e.target.value)}>{PLATFORMS.map((p) => <option key={p} value={p}>{T(p)}</option>)}</select></label>
              <label>{T("วันที่จะลง")}<input type="date" value={v.date} onChange={(e) => set("date", e.target.value)} /></label>
            </div>
            <label>{T("แคปชั่น")}<textarea rows="4" value={v.note} onChange={(e) => set("note", e.target.value)} /></label>
            {x && ids.some((i) => map.has(i)) && <div className="pk-edit"><span className="cp-note">{T("รูปในชุด แตะ ✕ เพื่อเอาออกจากชุด (รูปในคลังยังอยู่)")}</span><div className="sm-strip">{ids.filter((i) => map.has(i)).map((i) => <span key={i} className="cu-th"><img src={url(map.get(i))} alt="" /><button type="button" className="cu-x" aria-label={T("เอารูปนี้ออกจากชุด")} onClick={() => setIds((a) => a.filter((k) => k !== i))}><i aria-hidden="true">✕</i></button></span>)}</div></div>}
          </>
        )}
        <div className="cps-act"><button type="submit" className="btn-ink" disabled={busy || (add && !pick)}>{busy ? T("กำลังบันทึก…") : T("บันทึก")}</button><button type="button" className="btn-pill" onClick={onClose}>{T("ยกเลิก")}</button></div>
      </form>
    </div>, document.body);
}

export function PackList({ map, url, act }) {
  useStore();
  const [f, setF] = useState("");
  const all = packs(), n = {}; all.forEach((x) => { const s = packSt(x); n[s] = (n[s] || 0) + 1; });
  const ord = { ready: 0, edit: 1, posted: 2 };
  const list = all.filter((x) => !f || packSt(x) === f).sort((a, b) => ord[packSt(a)] - ord[packSt(b)] || (packSt(a) === "posted" ? ((b.date || "") < (a.date || "") ? -1 : 1) : (a.date || "9") < (b.date || "9") ? -1 : 1));
  if (!all.length) return <p className="cp-note pk-none">{T("ยังไม่มีชุด ไปที่ “คลังรูป” แตะเลือกรูป แล้วกด “📦 บันทึกเป็นชุด” หรือบันทึกจากหน้า “ตัดคลิป” ก็ได้")}</p>;
  return (
    <>
      <div className="cp-filter pk-f" role="group" aria-label={T("กรองตามสถานะ")}>{[["", "ทั้งหมด"], ...PACK_ST].map(([k, l]) => <button key={k} type="button" className={f === k ? "on" : ""} aria-pressed={f === k} onClick={() => setF(k)}>{T(l)} {k ? n[k] || 0 : all.length}</button>)}</div>
      {list.length ? <div className="pk-grid">{list.map((x) => <PackCard key={x.id} x={x} {...{ map, url, act }} />)}</div> : <p className="cp-note">{T("ยังไม่มีชุดในสถานะนี้")}</p>}
    </>
  );
}

function PackCard({ x, map, url, act }) {
  const p = x.pack, st = packSt(x), ids = packIds(x), here = ids.filter((i) => map.has(i)), th = here.slice(0, 4);
  const [cov, setCov] = useState(null), [clip, setClip] = useState(null);
  useEffect(() => { let dead = false; getFile(x.id + ":cov").then((b) => !dead && setCov(b || null)); getFile(x.id + ":out").then((b) => !dead && setClip(b ? b.size : 0)); return () => { dead = true; }; }, [x.id, x.updated, p.out && p.out.at]);
  const covU = useMemo(() => (cov ? URL.createObjectURL(cov) : ""), [cov]);
  useEffect(() => () => { if (covU) URL.revokeObjectURL(covU); }, [covU]);
  const vids = here.filter((i) => map.get(i).kind === "video").length;
  return (
    <article className={"pk s-" + st} data-pack={x.text}>
      <div className={"pk-img n" + Math.max(1, th.length)}>{th.length ? th.map((i) => <img key={i} src={url(map.get(i))} alt="" loading="lazy" />) : covU ? <img src={covU} alt="" /> : <span>{T("รูปอยู่ในเครื่องที่สร้างชุดนี้")}</span>}{clip > 0 && <em>▶ {T("มีคลิปแล้ว")}</em>}</div>
      <div className="pk-b">
        <h4 translate="no">{x.text}</h4>
        <div className="cpc-chips"><span className={"pill st-" + st}>{T(packLabel(x))}</span><span className="pill">{T(x.platform || "อื่นๆ")}</span>{x.date && <span className="pill">{thD(x.date)}</span>}</div>
        <p className="cp-note">{T("{a} ไฟล์", { a: ids.length })}{vids ? " · " + T("วิดีโอ {a}", { a: vids }) : ""}{p.proj ? " · " + T("งานตัด {a} ช่วง", { a: (p.proj.clips || []).length }) : ""}{clip > 0 ? " · " + (clip / 1048576).toFixed(1) + " MB" : ""}</p>
        {ids.length > 0 && here.length > 0 && here.length < ids.length && <p className="cp-note">{T("มีรูปที่ไม่อยู่ในเครื่องนี้ {a} ไฟล์", { a: ids.length - here.length })}</p>}
        {clip > 0 && p.out && p.out.sig !== p.sig && <p className="cp-note pk-old">{T("คลิปที่เก็บไว้เก่ากว่างานที่แก้ล่าสุด สร้างคลิปใหม่ก่อนลงนะ")}</p>}
        {x.note && <p className="pk-cap" translate="no">{x.note}</p>}
        <div className="pk-act">
          <button type="button" className="pk-go" onClick={() => act("cont", x)}>✏️ {T("แต่งต่อ")}</button>
          <button type="button" className="pk-go" onClick={() => act("send", x)}>📤 {T("ส่งไปลงแอป")}</button>
          <button type="button" onClick={() => act("cap", x)} disabled={!x.note}>{T("คัดลอกแคปชั่น")}</button>
          {st === "posted" ? <button type="button" onClick={() => act("stat", x)}>{T("ใส่ลิงก์/ยอดวิว")}</button> : <button type="button" onClick={() => act("posted", x)}>✓ {T("ลงแล้ว")}</button>}
          <button type="button" onClick={() => act("edit", x)}>{T("แก้ไข")}</button>
          <button type="button" className="danger" onClick={() => act("del", x)}>{T("ลบชุด")}</button>
        </div>
      </div>
    </article>
  );
}
