import { useEffect, useRef, useState } from "react";
import { toast, getCap } from "../lib/store.js";
import { T } from "../lib/i18n.js";
import { addStk } from "../lib/myassets.js";
import { STANDALONE } from "../lib/standalone.js";

// ตัดพื้นหลัง: ให้ AI ตัด (เฉพาะเว็บบน GitHub) แล้วเก็บงานด้วยแปรง หรือตัดเอง: ครอปเป็นกรอบ หรือจิ้ม/ลากรอบตัวคนหรือวัตถุ แล้วตัดส่วนที่เหลือออก → PNG พื้นโปร่งใส + ขอบสติกเกอร์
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
  return edge(cut, o, k);
}
// หน้ากากจาก AI/แปรง → รูปที่ตัดแล้ว ครอปให้พอดีตัวแบบ (คืน null เมื่อไม่เหลืออะไร)
export function makeMaskCut(img, mask, o) {
  const W = mask.width, H = mask.height, s = Math.min(1, 200 / Math.max(W, H)), t = document.createElement("canvas"); t.width = Math.max(1, Math.round(W * s)); t.height = Math.max(1, Math.round(H * s));
  const tg = t.getContext("2d", { willReadFrequently: true }); tg.drawImage(mask, 0, 0, t.width, t.height);
  if (o.invert) { tg.globalCompositeOperation = "source-out"; tg.fillRect(0, 0, t.width, t.height); }
  const d = tg.getImageData(0, 0, t.width, t.height).data; let x0 = t.width, y0 = t.height, x1 = -1, y1 = -1;
  for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 24) { const x = n % t.width, y = (n / t.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const kk = W / img.naturalWidth, pad = Math.ceil((o.border || 0) * kk) + 4;
  x0 = Math.floor((x0 - 1) / s) - pad; y0 = Math.floor((y0 - 1) / s) - pad; x1 = Math.ceil((x1 + 2) / s) + pad; y1 = Math.ceil((y1 + 2) / s) + pad;
  if (!o.border) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1); }
  const c = document.createElement("canvas"); c.width = x1 - x0; c.height = y1 - y0; const g = c.getContext("2d");
  g.drawImage(mask, -x0, -y0); if (o.invert) { g.globalCompositeOperation = "source-out"; g.fillRect(-x0, -y0, W, H); }
  g.globalCompositeOperation = "source-in"; g.drawImage(img, -x0, -y0, W, H);
  return edge(c, o, kk);
}
function edge(cut, o, k) {
  if (!o.border) return cut;
  const cw = cut.width, ch = cut.height;
  // ขอบขาวแบบสติกเกอร์: เงาขาวของรูปตัดวางหลายทิศ แล้ววางรูปตัดทับ
  const b = Math.round(o.border * k);
  const sil = document.createElement("canvas"); sil.width = cw; sil.height = ch; const s = sil.getContext("2d");
  s.drawImage(cut, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = o.bcolor || "#fff"; s.fillRect(0, 0, cw, ch);
  const out = document.createElement("canvas"); out.width = cw; out.height = ch; const q = out.getContext("2d");
  for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; q.drawImage(sil, Math.cos(a) * b, Math.sin(a) * b); }
  q.drawImage(cut, 0, 0);
  return out;
}

export default function Cutout({ onGo, feed, ask, onSave, show = true }) {
  const pickNew = () => (ask ? ask() : fileIn.current.click());
  const [src, setSrc] = useState(null);       // { img, url, name }
  const [mode, setMode] = useState(STANDALONE ? "auto" : "lasso");  // auto | lasso | free | crop
  const [pts, setPts] = useState([]);
  const [closed, setClosed] = useState(false);
  const [o, setO] = useState({ invert: false, feather: 2, border: 0, bcolor: "#ffffff" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ver, setVer] = useState(0);          // หน้ากากเปลี่ยน → วาดใหม่
  const [ai, setAi] = useState("");           // ข้อความระหว่าง AI ทำงาน
  const [tool, setTool] = useState("erase");  // erase | keep
  const [size, setSize] = useState(34);
  const mask = useRef(null), hist = useRef([]), job = useRef(0);
  const cv = useRef(null), pv = useRef(null), fileIn = useRef(null), drag = useRef(null);
  const set = (k, v) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { job.current = -1; if (STANDALONE) import("../lib/bgcut.js").then((m) => m.stopCut()); }, []);

  const auto = async (s = src) => {
    const id = ++job.current; setErr(""); setAi(T("กำลังเตรียม AI…"));
    try {
      const { autoMask } = await import("../lib/bgcut.js");
      const m = await autoMask(s.img, MAXV, (d) => { if (id === job.current) setAi(d.ev === "run" ? T("AI กำลังตัดพื้นหลัง…") : T("กำลังโหลด AI ครั้งแรก {a} / {b} MB", { a: Math.round(d.mb), b: Math.round(d.all) || 42 })); });
      if (id !== job.current) return; mask.current = m; hist.current = []; setVer((v) => v + 1); setAi("");
    } catch (e) { if (id !== job.current) return; setAi(""); setErr(T("AI ตัดไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่ หรือใช้จิ้มทีละจุดแทน")); }
  };
  const copyMask = () => { const m = mask.current, c = document.createElement("canvas"); c.width = m.width; c.height = m.height; c.getContext("2d").drawImage(m, 0, 0); return c; };
  const brush = (a, b) => {
    const m = mask.current, g = m.getContext("2d"), k = m.width / src.img.naturalWidth;
    g.globalCompositeOperation = tool === "erase" ? "destination-out" : "source-over"; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#000"; g.lineWidth = (size / cv.current.getBoundingClientRect().width) * m.width;
    g.beginPath(); g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k + 0.01, b[1] * k); g.stroke(); g.globalCompositeOperation = "source-over";
  };

  // วาดรูปต้นฉบับ + เส้นรอบ
  useEffect(() => {
    const c = cv.current; if (!c || !src) return;
    const iw = src.img.naturalWidth, ih = src.img.naturalHeight, k = Math.min(1, 900 / Math.max(iw, ih));
    c.width = Math.round(iw * k); c.height = Math.round(ih * k);
    const g = c.getContext("2d"); g.drawImage(src.img, 0, 0, c.width, c.height);
    if (mode === "auto") {
      if (mask.current) { const t = document.createElement("canvas"); t.width = c.width; t.height = c.height; const q = t.getContext("2d"); q.drawImage(mask.current, 0, 0, t.width, t.height); q.globalCompositeOperation = "source-out"; q.fillStyle = "#ff3d81"; q.fillRect(0, 0, t.width, t.height); g.globalAlpha = 0.62; g.drawImage(t, 0, 0); g.globalAlpha = 1; }
    } else if (pts.length) {
      const sc = c.width / iw;
      g.lineWidth = Math.max(2, c.width / 220); g.strokeStyle = "#ff3d81"; g.fillStyle = "rgba(255,61,129,.18)"; g.setLineDash(closed ? [] : [10, 8]);
      g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](p[0] * sc, p[1] * sc)); if (closed) g.closePath(); g.stroke(); if (closed) g.fill();
      g.setLineDash([]); g.fillStyle = "#fff";
      pts.forEach((p, i) => { g.beginPath(); g.arc(p[0] * sc, p[1] * sc, i === 0 ? c.width / 60 : c.width / 110, 0, 7); g.fill(); g.stroke(); });
    }
  }, [src, pts, closed, mode, ver]);

  // ตัวอย่างผลลัพธ์
  useEffect(() => {
    const p = pv.current; if (!p || !src) return;
    if (mode === "auto" && drag.current) return; // ระหว่างลากแปรง รอปล่อยนิ้วค่อยอัปเดต
    if (mode === "auto" ? !mask.current : !closed || pts.length < 3) { p.width = 2; p.height = 2; p.getContext("2d").clearRect(0, 0, 2, 2); return; }
    const r = mode === "auto" ? makeMaskCut(src.img, mask.current, o) : makeCut(src.img, pts, o); if (!r) { p.width = 2; p.height = 2; return; } p.width = r.width; p.height = r.height; const g = p.getContext("2d"); g.clearRect(0, 0, p.width, p.height); g.drawImage(r, 0, 0);
  }, [src, pts, closed, o, mode, ver]);

  const pick = (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; addFiles(fl); };
  const addFiles = async ([f]) => {
    if (!f) return;
    setErr("");
    try { const r = await loadImg(f); if (src) URL.revokeObjectURL(src.url); const s = { ...r, name: f.name.replace(/\.[^.]+$/, "") }; job.current++; mask.current = null; hist.current = []; setAi(""); setSrc(s); setPts([]); setClosed(false); if (mode === "auto") auto(s); }
    catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
  };
  // รูปที่ส่งมาจากคลังรูปในหน้าตัดต่อ (ไม่ต้องเปิดไฟล์ซ้ำ)
  const fed = useRef(0);
  useEffect(() => { if (feed && feed.n !== fed.current) { fed.current = feed.n; addFiles(feed.files); } }, [feed]); // eslint-disable-line react-hooks/exhaustive-deps
  // ออกจากหน้านี้แล้ว คืนหน่วยความจำของ AI (รูปและที่ตัดไว้ยังอยู่)
  useEffect(() => { if (STANDALONE && !show && !ai) import("../lib/bgcut.js").then((m) => m.stopCut()); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  const toLib = async () => {
    setBusy(true); setErr("");
    try { await onSave(await blob(), (src.name || "photo").slice(0, 40) + "-cut.png"); toast(T("เก็บเข้าคลังรูปแล้ว")); } catch (x) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
    setBusy(false);
  };
  const pos = (e) => { const r = cv.current.getBoundingClientRect(), iw = src.img.naturalWidth, ih = src.img.naturalHeight; return [Math.min(iw, Math.max(0, ((e.clientX - r.left) / r.width) * iw)), Math.min(ih, Math.max(0, ((e.clientY - r.top) / r.height) * ih))]; };
  const near = (a, b) => { const r = cv.current.getBoundingClientRect(); return Math.hypot((a[0] - b[0]) * r.width / src.img.naturalWidth, (a[1] - b[1]) * r.height / src.img.naturalHeight) < 20; };
  const down = (e) => {
    if (!src) return; const p = pos(e);
    if (mode === "auto") { if (!mask.current || ai) return; hist.current = [...hist.current.slice(-7), copyMask()]; drag.current = { last: p }; cv.current.setPointerCapture(e.pointerId); brush(p, p); setVer((v) => v + 1); return; }
    if (mode === "lasso") { if (closed) return; if (pts.length >= 3 && near(p, pts[0])) { setClosed(true); return; } setPts((a) => [...a, p]); }
    else { drag.current = { p0: p, pts: [p] }; setPts([p]); setClosed(false); cv.current.setPointerCapture(e.pointerId); }
  };
  const move = (e) => {
    const d = drag.current; if (!d) return; const p = pos(e);
    if (mode === "auto") { brush(d.last, p); d.last = p; setVer((v) => v + 1); return; }
    if (mode === "crop") setPts([d.p0, [p[0], d.p0[1]], p, [d.p0[0], p[1]]]);
    else { const last = d.pts[d.pts.length - 1]; if (!near(p, last)) { d.pts.push(p); setPts([...d.pts]); } }
  };
  const up = () => { const d = drag.current; drag.current = null; if (!d) return; if (mode === "auto") { setVer((v) => v + 1); return; } if (pts.length >= 3) setClosed(true); else { setPts([]); } };
  const undo = () => { if (mode === "auto") { const m = hist.current.pop(); if (m) { mask.current = m; setVer((v) => v + 1); } return; } if (closed) setClosed(false); else setPts((a) => a.slice(0, -1)); };
  const reset = () => { setPts([]); setClosed(false); };
  const ready = mode === "auto" ? !!mask.current && !ai : closed && pts.length >= 3;

  const blob = async () => { const c = mode === "auto" ? makeMaskCut(src.img, mask.current, o) : makeCut(src.img, pts, o); if (!c) throw new Error("empty"); return toBlob(c); };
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
          <p>{STANDALONE ? T("เลือกรูป แล้ว AI จะตัดพื้นหลังให้เลย ตัดได้ทั้งคน สัตว์ สิ่งของ และภาพวาด ใส่ขอบขาวแบบสติกเกอร์ได้ ทำทั้งหมดในเครื่องนี้") : T("เลือกรูปของเรา แล้วจิ้มหรือลากรอบตัวคน/วัตถุที่ต้องการเก็บไว้ เว็บจะตัดพื้นหลังออกเป็น PNG พื้นโปร่งใส ใส่ขอบขาวแบบสติกเกอร์ได้ ทำทั้งหมดในเครื่องนี้")}</p>
          <button type="button" className="btn-ink" onClick={pickNew}>{ask ? T("+ เลือกจากคลังรูป") : T("+ เลือกรูป")}</button>
          <p className="cp-note">{STANDALONE ? T("ครั้งแรกโหลด AI ราว 50 MB หลังจากนั้นใช้ได้เลย") : T("ตัดเองด้วยมือ ขอบจะไม่ละเอียดเท่าตัดอัตโนมัติด้วย AI ผมเส้นเล็ก ๆ ควรตัดในแอปอื่น")}</p>
        </div>
      ) : (
        <>
          <div className="cl-chips" role="group" aria-label={T("วิธีตัด")}>
            {[...(STANDALONE ? [["auto", "✨ AI ตัดให้"]] : []), ["lasso", "จิ้มทีละจุด"], ["free", "ลากรอบเอง"], ["crop", "ครอปกรอบ"]].map(([k, l]) => <button key={k} type="button" className={mode === k ? "on" : ""} onClick={() => { setMode(k); reset(); if (k === "auto" && !mask.current && !ai) auto(); }}>{T(l)}</button>)}
          </div>
          <p className="cp-note" role="status">{mode === "auto" ? ai || (mask.current ? T("สีชมพูคือส่วนที่ตัดออก ใช้นิ้วระบายบนรูปเพื่อแก้ได้") : T("กด “ให้ AI ตัดใหม่” เพื่อเริ่ม")) : mode === "lasso" ? T("จิ้มตามขอบตัวแบบไปเรื่อย ๆ แล้วจิ้มที่จุดแรก (วงใหญ่สีขาว) เพื่อปิดรูปร่าง") : mode === "free" ? T("ใช้นิ้วลากรอบตัวแบบ ปล่อยนิ้วแล้วปิดรูปร่างให้เอง") : T("ลากเป็นกรอบสี่เหลี่ยมเพื่อครอป")}</p>
          <div className="co-wrap"><canvas ref={cv} className="co-cv" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "none" }} role="img" aria-label={T("รูปที่กำลังตัด")} /></div>
          {mode === "auto" && mask.current && !ai && (
            <div className="co-br">
              <div className="cl-chips" role="group" aria-label={T("แปรง")}>{[["erase", "ลบเพิ่ม"], ["keep", "เอากลับ"]].map(([k, l]) => <button key={k} type="button" className={tool === k ? "on" : ""} aria-pressed={tool === k} onClick={() => setTool(k)}>{T(l)}</button>)}</div>
              <label>{T("ขนาดแปรง")}<input type="range" min="8" max="90" value={size} onChange={(e) => setSize(+e.target.value)} /></label>
            </div>
          )}
          <div className="cps-act">
            <button type="button" className="btn-pill sm" onClick={undo} disabled={mode === "auto" ? !hist.current.length : !pts.length}>{mode === "auto" ? T("ย้อนแปรง") : T("ย้อนจุดล่าสุด")}</button>
            <button type="button" className="btn-pill sm" onClick={() => (mode === "auto" ? auto() : reset())} disabled={mode === "auto" ? !!ai : !pts.length}>{mode === "auto" ? T("ให้ AI ตัดใหม่") : T("เริ่มรอบใหม่")}</button>
            <button type="button" className="btn-pill sm" onClick={pickNew}>{T("เปลี่ยนรูป")}</button>
          </div>
          <fieldset className="cl-sel"><legend>{T("ผลลัพธ์")}</legend>
            <div className="co-pv"><canvas ref={pv} /></div>
            {!ready && mode !== "auto" && <p className="cp-note">{T("ปิดรูปร่างก่อน ถึงจะเห็นตัวอย่างที่ตัดแล้ว")}</p>}
            {mode !== "auto" && <label>{T("ขอบนุ่ม")}<input type="range" min="0" max="20" value={o.feather} onChange={(e) => set("feather", +e.target.value)} /></label>}
            <label>{T("ขอบสติกเกอร์")}<input type="range" min="0" max="40" value={o.border} onChange={(e) => set("border", +e.target.value)} /></label>
            {o.border > 0 && <label>{T("สีขอบ")}<input type="color" value={o.bcolor} onChange={(e) => set("bcolor", e.target.value)} /></label>}
            <label className="ck"><input type="checkbox" checked={o.invert} onChange={(e) => set("invert", e.target.checked)} /> {mode === "auto" ? T("สลับ: เก็บพื้นหลัง ลบตัวแบบ") : T("ลบข้างในรูปร่างแทน (เก็บด้านนอก)")}</label>
          </fieldset>
          <div className="cps-act sm-act">
            <button type="button" className="btn-ink" onClick={save} disabled={!ready || busy}>{T("บันทึก PNG")}</button>
            {onSave && <button type="button" className="btn-pill" onClick={toLib} disabled={!ready || busy}>{T("เก็บเข้าคลังรูป")}</button>}
            <button type="button" className="btn-pill" onClick={() => keep(true)} disabled={!ready || busy}>{T("เก็บเป็นสติกเกอร์ แล้วไปตกแต่ง")}</button>
            <button type="button" className="btn-pill" onClick={() => keep(false)} disabled={!ready || busy}>{T("เก็บเป็นสติกเกอร์")}</button>
          </div>
        </>
      )}
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
}
