import { useEffect, useState } from "react";
import { backend } from "../core/backend.js";
import { uid } from "../core/logic.js";
import { shrinkPhoto } from "../core/site.js";

// เอกสารแนบของแต่ละใบ (ผูกกับเลขที่เอกสาร)
// acct_files = ข้อมูลไฟล์ (ชื่อ ประเภท ใบไหน) โหลดเร็ว · acct_filedata = ตัวไฟล์ (รูป/PDF) โหลดเมื่อจะดู
export const FILE_KINDS = {
  slip_in: "สลิปโอน (รับเงิน)",
  slip_out: "สลิปโอน (จ่ายเงิน)",
  tax_invoice: "ใบกำกับภาษี",
  cash_bill: "บิลเงินสด / ใบเสร็จ",
  other: "เอกสารอื่น"
};
export const defaultKind = (type, payBy) => (type === "RV" ? (payBy === "โอน" ? "slip_in" : "cash_bill") : payBy === "โอน" ? "slip_out" : "cash_bill");
const MAX_PDF = 700 * 1024;

// แปลงไฟล์ก่อนเก็บ: รูปย่อเป็น JPEG · PDF เก็บได้ไม่เกิน ~700KB
export async function fileToData(file) {
  if (file.type.startsWith("image/")) return { d: await shrinkPhoto(file, 1600, 0.7), mime: "image/jpeg" };
  if (file.type === "application/pdf") {
    if (file.size > MAX_PDF) throw new Error(`ไฟล์ PDF “${file.name}” ใหญ่เกิน 700KB ถ่ายรูปหรือสแกนเป็นรูปแทน`);
    const d = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    return { d, mime: "application/pdf" };
  }
  throw new Error(`แนบได้เฉพาะรูปหรือ PDF (${file.name})`);
}
export async function uploadFiles(docNo, staged, by) {
  for (const s of staged) {
    const { d, mime } = await fileToData(s.file);
    const id = "f" + uid();
    await backend().put("acct_filedata", id, { d });
    await backend().put("acct_files", id, { docNo, kind: s.kind, name: s.file.name, mime, t: Date.now(), by: by || "" });
  }
}
export async function copyDataFile(docNo, d, kind, name, by) {
  const id = "f" + uid();
  await backend().put("acct_filedata", id, { d });
  await backend().put("acct_files", id, { docNo, kind, name, mime: "image/jpeg", t: Date.now(), by: by || "" });
}
export async function deleteFile(f) {
  await backend().del("acct_files", f.id);
  await backend().del("acct_filedata", f.id);
}
const isImgD = (d) => /^data:image\//.test(d || "");
const isPdfD = (d) => /^data:application\/pdf/.test(d || "");
function openPdf(d) {
  const bin = atob(d.split(",")[1]); const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([buf], { type: "application/pdf" })), "_blank", "noopener");
}

// แสดง (และแนบเพิ่ม/ลบ ถ้า editable) เอกสารของใบนี้
export default function Attachments({ docNo, editable, type, payBy, by, printable }) {
  const [list, setList] = useState(null);
  const [big, setBig] = useState("");
  const [kind, setKind] = useState(defaultKind(type, payBy));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { setList(null); return backend().watchCol("acct_files", setList, () => setList([]), "docNo", docNo); }, [docNo]);
  useEffect(() => setKind(defaultKind(type, payBy)), [type, payBy]);

  const add = async (files) => {
    setErr(""); setBusy(true);
    try { await uploadFiles(docNo, files.map((file) => ({ file, kind })), by); } catch (e) { setErr(e.message || String(e)); }
    setBusy(false);
  };
  const del = async (f) => { if (confirm(`ลบเอกสารแนบ “${f.name}”?`)) await deleteFile(f); };
  const files = (list || []).slice().sort((a, b) => a.t - b.t);

  return (
    <div className="attach">
      <div className="row-between">
        <b>📎 เอกสารแนบ {files.length > 0 && <span className="muted">({files.length})</span>}</b>
        {editable && (
          <div className="inline wrap">
            <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="ประเภทเอกสาร">{Object.entries(FILE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <label className="btn sm">{busy ? "กำลังแนบ…" : "＋ แนบไฟล์"}<input type="file" accept="image/*,application/pdf" multiple hidden disabled={busy} onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} /></label>
          </div>
        )}
      </div>
      {err && <p className="err small">{err}</p>}
      {!list ? <p className="muted small">กำลังโหลด…</p> : files.length === 0 ? <p className="muted small">ยังไม่มีเอกสารแนบ{editable ? " (สลิปโอน ใบกำกับภาษี บิลเงินสด)" : ""}</p> : (
        <div className="att-grid">
          {files.map((f) => (
            <figure key={f.id}>
              <Thumb id={f.id} name={f.name} onBig={setBig} />
              <figcaption><span className="att-kind">{FILE_KINDS[f.kind] || f.kind}</span><span className="muted small ellip">{f.name}</span></figcaption>
              {editable && <button className="btn ghost sm" onClick={() => del(f)}>ลบ</button>}
            </figure>
          ))}
        </div>
      )}
      {big && <div className="lightbox" onClick={() => setBig("")} role="dialog" aria-label="เอกสารแนบ"><img src={big} alt="เอกสารแนบ" /></div>}
      {printable && files.some((f) => /^image\//.test(f.mime || "")) && (
        <div className="att-print">
          {files.filter((f) => /^image\//.test(f.mime || "")).map((f) => <div key={f.id} className="att-page"><div className="muted small">{docNo} · {FILE_KINDS[f.kind]} · {f.name}</div><Thumb id={f.id} name={f.name} plain /></div>)}
        </div>
      )}
    </div>
  );
}

// ไฟล์ที่เลือกไว้ก่อนบันทึกใบใหม่ (ยังไม่มีเลขที่)
export function StagedFiles({ staged, setStaged, type, payBy }) {
  const [kind, setKind] = useState(defaultKind(type, payBy));
  useEffect(() => setKind(defaultKind(type, payBy)), [type, payBy]);
  return (
    <div className="attach">
      <div className="row-between">
        <b>📎 เอกสารแนบ {staged.length > 0 && <span className="muted">({staged.length} ไฟล์ จะแนบตอนบันทึก)</span>}</b>
        <div className="inline wrap">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="ประเภทเอกสาร">{Object.entries(FILE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <label className="btn sm">＋ แนบไฟล์<input type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { const fs = [...e.target.files].map((file) => ({ file, kind, k: uid() })); e.target.value = ""; setStaged((s) => [...s, ...fs]); }} /></label>
        </div>
      </div>
      {staged.length === 0 ? <p className="muted small">สลิปโอน ใบกำกับภาษี บิลเงินสด (รูปถ่ายหรือ PDF)</p> : (
        <ul className="staged">
          {staged.map((s) => <li key={s.k}><span className="att-kind">{FILE_KINDS[s.kind]}</span> {s.file.name} <button type="button" className="btn ghost sm" onClick={() => setStaged((x) => x.filter((y) => y.k !== s.k))}>✕</button></li>)}
        </ul>
      )}
    </div>
  );
}

// โหลดตัวไฟล์ทีละไฟล์เมื่อแสดง
export function Thumb({ id, name, onBig, plain }) {
  const [d, setD] = useState(null);
  useEffect(() => backend().watchDoc("acct_filedata", id, (x) => setD(x ? x.d : ""), () => setD("")), [id]);
  if (d === null) return <span className="ph muted small">…</span>;
  if (plain) return isImgD(d) ? <img src={d} alt={name} /> : null;
  if (isImgD(d)) return <button className="ph" onClick={() => onBig && onBig(d)}><img src={d} alt={name} /></button>;
  if (isPdfD(d)) return <button className="ph pdf" onClick={() => openPdf(d)}>📄 PDF</button>;
  return <span className="ph">?</span>;
}

// เอกสารประกอบเป็นหน้า A4 ต่อท้ายใบสำคัญ (เห็นบนจอเมื่อเลื่อนลง และพิมพ์ออกมาด้วย)
export function AttachPages({ docNo, hidePrint, caption }) {
  const [list, setList] = useState(null);
  useEffect(() => { setList(null); return backend().watchCol("acct_files", setList, () => setList([]), "docNo", docNo); }, [docNo]);
  const files = (list || []).slice().sort((a, b) => a.t - b.t);
  if (!files.length) return null;
  return (
    <div className={`att-pages ${hidePrint ? "no-print-pages" : ""}`}>
      {files.map((f, i) => (
        <article key={f.id} className="paper att-paper">
          <div className="att-cap">{caption ? `${caption} · ` : ""}เอกสารประกอบ {i + 1}/{files.length} · {docNo} · {FILE_KINDS[f.kind] || f.kind} · <span className="muted">{f.name}</span></div>
          <PageBody id={f.id} name={f.name} />
        </article>
      ))}
    </div>
  );
}
function PageBody({ id, name }) {
  const [d, setD] = useState(null);
  useEffect(() => backend().watchDoc("acct_filedata", id, (x) => setD(x ? x.d : ""), () => setD("")), [id]);
  if (d === null) return <p className="muted">กำลังโหลด…</p>;
  if (isImgD(d)) return <img className="att-img" src={d} alt={name} />;
  if (isPdfD(d)) return <PdfInline d={d} name={name} />;
  return null;
}

// แสดงไฟล์ PDF ในหน้าเลย (แปลงทุกหน้าเป็นรูป) · พิมพ์ต่อท้ายใบสำคัญได้เหมือนรูปภาพ
function PdfInline({ d, name }) {
  const [pages, setPages] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const bin = atob(d.split(",")[1]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const doc = await pdfjs.getDocument({ data: bytes }).promise;
        const out = [];
        for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
          const page = await doc.getPage(n);
          const vp0 = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: Math.min(2.5, 1500 / vp0.width) });
          const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
          await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
          out.push(cv.toDataURL("image/jpeg", 0.88));
          if (dead) return;
        }
        if (!dead) setPages(out);
      } catch (e) { if (!dead) setErr(String((e && e.message) || e)); }
    })();
    return () => { dead = true; };
  }, [d]);
  if (err) return (
    <div className="att-pdf">
      <p>📄 ไฟล์ PDF: {name}</p>
      <button className="btn noprint" onClick={() => openPdf(d)}>เปิดดู / พิมพ์ไฟล์ PDF</button>
      <p className="muted small">แสดงในหน้าไม่ได้ ({err})</p>
    </div>
  );
  if (!pages) return <p className="muted">กำลังแสดงไฟล์ PDF…</p>;
  return <>{pages.map((src, i) => <img key={i} className="att-img att-pdf-pg" src={src} alt={`${name} หน้า ${i + 1}`} />)}</>;
}
