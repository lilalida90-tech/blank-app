import { useEffect, useRef, useState } from "react";
import { toast, getCap } from "../lib/store.js";
import { T } from "../lib/i18n.js";
import { addStk } from "../lib/myassets.js";

// ตัดพื้นหลังเอง: ครอปเป็นกรอบ หรือจิ้ม/ลากรอบตัวคนหรือวัตถุ แล้วตัดส่วนที่เหลือออก → PNG พื้นโปร่งใส + ขอบสติกเกอร์
const MAXV = 1600;
const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => res({ img: i, url: u }); i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; i.src = u; });
const toBlob = (c) => new Promise((res) => c.toBlob((b) => res(b), "image/png"));

// สร้างรูปที่ตัดแล้วจากรูปต้นฉบับ + จุดของรูปร่าง (พิกัดรูปต้นฉบับ)
export function makeCut(img, pts, o) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = (o.border || 0) + (o.feather || 0) + 4;
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad)), y0 = Math.max(0, Math.floor(Math.min(...ys) - pad));
  const x1 = Math.min(iw, Math.ceil(Math.max(...xs) + pad)), y1 = Math.min(ih, Math.ceil(Math.max(...ys) + pad));
  const w = Math.max(2, x1 - x0), h = Math.max(2, y1 - y0), k = Math.min(1, MAXV / Math.max(w, h));
  const cw = Math.round(w * k), ch = Math.round(h * k);
  const path = (g, dx = 0) => { g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"]((p[0] - x0) * k + dx, (p[1] - y0) * k)); g.closePath(); };
  const cut = document.createElement("canvas"); cut.width = cw; cut.height = ch; const g = cut.getContext("2d");
  g.drawImage(img, x0, y0, w, h, 0, 0, cw, ch);
  // หน้ากาก: ในรูปร่าง = เก็บไว้ (หรือกลับด้านเพื่อลบข้างใน)
  const mask = document.createElement("canvas"); mask.width = cw; mask.height = ch; const m = mask.getContext("2d");
  const bl = (o.feather || 0) * k;
  m.fillStyle = "#000";
  if (bl > 0) { m.shadowColor = "#000"; m.shadowBlur = bl; m.shadowOffsetX = 20000; path(m, -20000); m.fill(); }
  else { path(m); m.fill(); }
  if (o.invert) { const inv = document.createElement("canvas"); inv.width = cw; inv.height = ch; const n = inv.getContext("2d"); n.fillStyle = "#000"; n.fillRect(0, 0, cw, ch); n.globalCompositeOperation = "destination-out"; n.drawImage(mask, 0, 0); g.globalCompositeOperation = "destination-in"; g.drawImage(inv, 0, 0); }
  else { g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0); }
  g.globalCompositeOperation = "source-over";
  if (!o.border) return cut;
  // ขอบขาวแบบสติกเกอร์: เงาขาวของรูปตัดวางหลายทิศ แล้ววางรูปตัดทับ
  const b = Math.round(o.border * k);
  const sil = document.createElement("canvas"); sil.width = cw; sil.height = ch; const s = sil.getContext("2d");
  s.drawImage(cut, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = o.bcolor || "#fff"; s.fillRect(0, 0, cw, ch);
  const out = document.createElement("canvas"); out.width = cw; out.height = ch; const q = out.getContext("2d");
  for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; q.drawImage(sil, Math.cos(a) * b, Math.sin(a) * b); }
  q.drawImage(cut, 0, 0);
  return out;
}

export default function Cutout({ onGo }) {
  const [src, setSrc] = useState(null);       // { img, url, name }
  const [mode, setMode] = useState("lasso");  // lasso | free | crop
  const [pts, setPts] = useState([]);
  const [closed, setClosed] = useState(false);
  const [o, setO] = useState({ invert: false, feather: 2, border: 0, bcolor: "#ffffff" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cv = useRef(null), pv = useRef(null), fileIn = useRef(null), drag = useRef(null);
  const set = (k, v) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // วาดรูปต้นฉบับ + เส้นรอบ
  useEffect(() => {
    const c = cv.current; if (!c || !src) return;
    const iw = src.img.naturalWidth, ih = src.img.naturalHeight, k = Math.min(1, 900 / Math.max(iw, ih));
    c.width = Math.round(iw * k); c.height = Math.round(ih * k);
    const g = c.getContext("2d"); g.drawImage(src.img, 0, 0, c.width, c.height);
    if (pts.length) {
      const sc = c.width / iw;
      g.lineWidth = Math.max(2, c.width / 220); g.strokeStyle = "#ff3d81"; g.fillStyle = "rgba(255,61,129,.18)"; g.setLineDash(closed ? [] : [10, 8]);
      g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0] * sc, p[1] * sc)); if (closed) g.closePath(); g.stroke(); if (closed) g.fill();
      g.setLineDash([]); g.fillStyle = "#fff";
      pts.forEach((p, i) => { g.beginPath(); g.arc(p[0] * sc, p[1] * sc, i === 0 ? c.width / 60 : c.width / 110, 0, 7); g.fill(); g.stroke(); });
    }
  }, [src, pts, closed]);

  // ตัวอย่างผลลัพธ์
  useEffect(() => {
    const p = pv.current; if (!p || !src) return;
    if (!closed || pts.length < 3) { p.width = 2; p.height = 2; p.getContext("2d").clearRect(0, 0, 2, 2); return; }
    const r = makeCut(src.img, pts, o); p.width = r.width; p.height = r.height; const g = p.getContext("2d"); g.clearRect(0, 0, p.width, p.height); g.drawImage(r, 0, 0);
  }, [src, pts, closed, o]);

  const pick = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    setErr("");
    try { const r = await loadImg(f); if (src) URL.revokeObjectURL(src.url); setSrc({ ...r, name: f.name.replace(/\.[^.]+$/, "") }); setPts([]); setClosed(false); }
    catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
  };
  const pos = (e) => { const r = cv.current.getBoundingClientRect(), iw = src.img.naturalWidth, ih = src.img.naturalHeight; return [Math.min(iw, Math.max(0, ((e.clientX - r.left) / r.width) * iw)), Math.min(ih, Math.max(0, ((e.clientY - r.top) / r.height) * ih))]; };
  const near = (a, b) => { const r = cv.current.getBoundingClientRect(); return Math.hypot((a[0] - b[0]) * r.width / src.img.naturalWidth, (a[1] - b[1]) * r.height / src.img.naturalHeight) < 20; };
  const down = (e) => {
    if (!src) return; const p = pos(e);
    if (mode === "lasso") { if (closed) return; if (pts.length >= 3 && near(p, pts[0])) { setClosed(true); return; } setPts((a) => [...a, p]); }
    else { drag.current = { p0: p, pts: [p] }; setPts([p]); setClosed(false); cv.current.setPointerCapture(e.pointerId); }
  };
  const move = (e) => {
    const d = drag.current; if (!d) return; const p = pos(e);
    if (mode === "crop") setPts([d.p0, [p[0], d.p0[1]], p, [d.p0[0], p[1]]]);
    else { const last = d.pts[d.pts.length - 1]; if (!near(p, last)) { d.pts.push(p); setPts([...d.pts]); } }
  };
  const up = () => { const d = drag.current; drag.current = null; if (!d) return; if (pts.length >= 3) setClosed(true); else { setPts([]); } };
  const undo = () => { if (closed) setClosed(false); else setPts((a) => a.slice(0, -1)); };
  const reset = () => { setPts([]); setClosed(false); };
  const ready = closed && pts.length >= 3;

  const blob = async () => toBlob(makeCut(src.img, pts, o));
  const save = async () => {
    setBusy(true); setErr("");
    try { const b = await blob(), name = "cutout-" + Date.now().toString(36) + ".png"; const dl = await getCap("downloads");
      if (dl) await dl.save({ filename: name, data: b }); else { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      toast(T("บันทึกรูปแล้ว"));
    } catch (x) { setErr(T("บันทึกไม่ได้ในหน้านี้ ลองแชร์ หรือกดค้างที่รูปตัวอย่างแล้วเลือกบันทึกรูป")); }
    setBusy(false);
  };
  const keep = async (go) => {
    setBusy(true); setErr("");
    try { await addStk(await blob(), src.name); toast(T("เก็บเป็นสติกเกอร์ของฉันแล้ว")); if (go) onGo && onGo("collage"); }
    catch (x) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
    setBusy(false);
  };

  return (
    <div className="sm co">
      <input ref={fileIn} type="file" accept="image/*" hidden onChange={pick} />
      {!src ? (
        <div className="sm-empty">
          <p>{T("เลือกรูปของเรา แล้วจิ้มหรือลากรอบตัวคน/วัตถุที่ต้องการเก็บไว้ เว็บจะตัดพื้นหลังออกเป็น PNG พื้นโปร่งใส ใส่ขอบขาวแบบสติกเกอร์ได้ ทำทั้งหมดในเครื่องนี้")}</p>
          <button type="button" className="btn-ink" onClick={() => fileIn.current.click()}>{T("+ เลือกรูป")}</button>
          <p className="cp-note">{T("ตัดเองด้วยมือ ขอบจะไม่ละเอียดเท่าตัดอัตโนมัติด้วย AI ผมเส้นเล็ก ๆ ควรตัดในแอปอื่น")}</p>
        </div>
      ) : (
        <>
          <div className="cl-chips" role="group" aria-label={T("วิธีตัด")}>
            {[["lasso", "จิ้มทีละจุด"], ["free", "ลากรอบเอง"], ["crop", "ครอปกรอบ"]].map(([k, l]) => <button key={k} type="button" className={mode === k ? "on" : ""} onClick={() => { setMode(k); reset(); }}>{T(l)}</button>)}
          </div>
          <p className="cp-note">{mode === "lasso" ? T("จิ้มตามขอบตัวแบบไปเรื่อย ๆ แล้วจิ้มที่จุดแรก (วงใหญ่สีขาว) เพื่อปิดรูปร่าง") : mode === "free" ? T("ใช้นิ้วลากรอบตัวแบบ ปล่อยนิ้วแล้วปิดรูปร่างให้เอง") : T("ลากเป็นกรอบสี่เหลี่ยมเพื่อครอป")}</p>
          <div className="co-wrap"><canvas ref={cv} className="co-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "none" }} role="img" aria-label={T("รูปที่กำลังตัด")} /></div>
          <div className="cps-act">
            <button type="button" className="btn-pill sm" onClick={undo} disabled={!pts.length}>{T("ย้อนจุดล่าสุด")}</button>
            <button type="button" className="btn-pill sm" onClick={reset} disabled={!pts.length}>{T("เริ่มรอบใหม่")}</button>
            <button type="button" className="btn-pill sm" onClick={() => fileIn.current.click()}>{T("เปลี่ยนรูป")}</button>
          </div>
          <fieldset className="cl-sel"><legend>{T("ผลลัพธ์")}</legend>
            <div className="co-pv"><canvas ref={pv} /></div>
            {!ready && <p className="cp-note">{T("ปิดรูปร่างก่อน ถึงจะเห็นตัวอย่างที่ตัดแล้ว")}</p>}
            <label>{T("ขอบนุ่ม")}<input type="range" min="0" max="20" value={o.feather} onChange={(e) => set("feather", +e.target.value)} /></label>
            <label>{T("ขอบสติกเกอร์")}<input type="range" min="0" max="40" value={o.border} onChange={(e) => set("border", +e.target.value)} /></label>
            {o.border > 0 && <label>{T("สีขอบ")}<input type="color" value={o.bcolor} onChange={(e) => set("bcolor", e.target.value)} /></label>}
            <label className="ck"><input type="checkbox" checked={o.invert} onChange={(e) => set("invert", e.target.checked)} /> {T("ลบข้างในรูปร่างแทน (เก็บด้านนอก)")}</label>
          </fieldset>
          <div className="cps-act sm-act">
            <button type="button" className="btn-ink" onClick={save} disabled={!ready || busy}>{T("บันทึก PNG")}</button>
            <button type="button" className="btn-pill" onClick={() => keep(true)} disabled={!ready || busy}>{T("เก็บเป็นสติกเกอร์ แล้วไปตกแต่ง")}</button>
            <button type="button" className="btn-pill" onClick={() => keep(false)} disabled={!ready || busy}>{T("เก็บเป็นสติกเกอร์")}</button>
          </div>
        </>
      )}
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
}
