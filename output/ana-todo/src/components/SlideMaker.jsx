import { useEffect, useRef, useState } from "react";
import "@fontsource/prompt/thai-600.css";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-600.css";
import "@fontsource/prompt/latin-700.css";
import { toast, getCap } from "../lib/store.js";
import { uid } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { drawSlide, knobs, loadFonts, W, H } from "../lib/slide.js";
import { saveVideo, loadVideo, delVideo } from "../lib/clips.js";
import SendAI from "./SendAI.jsx";
import { look, slidePlan, coverScore } from "../lib/photoai.js";

// เครื่องมือทำปกและสไลด์ท่องเที่ยว: เลือกรูป → พิมพ์หัวข้อ แคปซูล เครดิต → บันทึกเป็นภาพ 1080×1440
const KEY = "todo-slide";
const DEF = { credit: "A N A L I D A", gap: 18, pos: "top", fontT: "prompt", fontC: "prompt", pin: true };
const rd = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { return { ...DEF }; } };
const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => res({ img: i, url: u }); i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; i.src = u; });
const blobOf = (c) => new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.92));

async function useMyFont(file) {
  const buf = await file.arrayBuffer();
  const f = new FontFace("MySlideFont", buf);
  await f.load(); document.fonts.add(f);
}

export default function SlideMaker({ feed, ask, onSave }) {
  const pickNew = () => (ask ? ask() : fileIn.current.click());
  const [o, setO] = useState(rd);
  const [slides, setSlides] = useState([]);
  const [cur, setCur] = useState(0);
  const [hasFont, setHasFont] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState("");   // ข้อความที่จับอยู่: title | pill | credit
  const [guide, setGuide] = useState(false);
  const [undo, setUndo] = useState(null); // ข้อความที่เพิ่งลบ
  const box = useRef({}), drag = useRef(null), hitRef = useRef(null);
  const cv = useRef(null), fileIn = useRef(null), fontIn = useRef(null);
  const s = slides[cur];
  const setS = (k, v) => setSlides((a) => a.map((x, i) => (i === cur ? { ...x, [k]: v } : x)));
  const setG = (k, v) => setO((p) => { const n = { ...p, [k]: v }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch (e) { /* ไม่เป็นไร */ } return n; });

  useEffect(() => { loadVideo("font:slide").then((b) => b && useMyFont(b).then(() => setHasFont(true)).catch(() => {})).catch(() => {}); }, []);
  useEffect(() => () => slides.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const mk = (x) => ({ ...o, img: x.img, title: x.title, pill: x.pill, focus: x.focus, fx: x.fx, big: x.big, credit: x.noCredit ? "" : o.credit, at: { ...x.at, credit: o.atCredit } });
  // วาดใหม่ทุกครั้งที่ตัวเลือกเปลี่ยน
  useEffect(() => {
    if (!s || !cv.current) return;
    let dead = false;
    const opt = { ...mk(s), sel, guide };
    if (drag.current) { box.current = drawSlide(cv.current, opt); return; } // ลากอยู่: วาดทันที ไม่รอฟอนต์
    loadFonts(opt).then(() => { if (!dead && cv.current) box.current = drawSlide(cv.current, opt); });
    return () => { dead = true; };
  }, [s, o, hasFont, sel, guide]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(""); }, [cur]);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 8000); return () => clearTimeout(t); }, [undo]);

  // ---------- ลากข้อความบนภาพ ----------
  const NAMES = { title: "หัวข้อ", pill: "แคปซูล", credit: "เครดิต" };
  const place = (k, v) => (k === "credit" ? setG("atCredit", v) : setSlides((a) => a.map((x, i) => (i === cur ? { ...x, at: { ...x.at, [k]: v } } : x))));
  const pt = (e) => { const r = cv.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const hit = (p) => {
    const b = box.current, on = sel && b[sel];
    if (on) { const n = knobs(on), dx = far(p, n.x), dz = far(p, n.z); if (Math.min(dx, dz) < 74) return [sel, dx < dz ? "x" : "z"]; }
    const k = [sel, "title", "pill", "credit"].find((n) => n && b[n] && Math.abs(p[0] - b[n].x) < b[n].w / 2 + 24 && Math.abs(p[1] - b[n].y) < Math.max(b[n].h / 2, 50) + 14);
    return k ? [k, "move"] : null;
  };
  hitRef.current = (t) => hit(pt(t));
  // แตะโดนข้อความ = ลากข้อความ · แตะที่ว่าง = เลื่อนหน้าได้ตามปกติ
  const has = !!s;
  useEffect(() => { const c = cv.current; if (!c) return; const f = (e) => { if (e.touches.length === 1 && hitRef.current(e.touches[0])) e.preventDefault(); }; c.addEventListener("touchstart", f, { passive: false }); return () => c.removeEventListener("touchstart", f); }, [has]);
  const wipe = (k) => {
    setUndo({ k, id: s.id, v: k === "credit" ? s.noCredit : s[k] }); setSel("");
    if (k === "credit") setS("noCredit", true); else setS(k, "");
  };
  const down = (e) => {
    const p = pt(e), h = hit(p); if (!h) { setSel(""); return; }
    const [k, how] = h; if (how === "x") { wipe(k); return; }
    const b = box.current[k], now = (k === "credit" ? o.atCredit : (s.at || {})[k]) || { x: b.x / W, y: b.y / H, k: 1 };
    setSel(k); drag.current = { k, how, p, now, d: Math.max(30, far(p, [b.x, b.y])) }; cv.current.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current; if (!d) return; const p = pt(e);
    if (d.how === "z") { place(d.k, { ...d.now, k: Math.min(4, Math.max(0.35, (d.now.k * far(p, [d.now.x * W, d.now.y * H])) / d.d)) }); return; }
    if (!d.on && far(p, d.p) < 8) return; d.on = true;
    let x = Math.min(1, Math.max(0, d.now.x + (p[0] - d.p[0]) / W)); const mid = Math.abs(x - 0.5) < 0.018; if (mid) x = 0.5;
    setGuide(mid); place(d.k, { ...d.now, x, y: Math.min(0.98, Math.max(0.02, d.now.y + (p[1] - d.p[1]) / H)) });
  };
  const up = () => { drag.current = null; setGuide(false); };
  const moved = s && (o.atCredit || Object.values(s.at || {}).some(Boolean));
  const resetAt = () => { setS("at", {}); setG("atCredit", null); setSel(""); };
  const atAll = () => { setSlides((a) => a.map((x) => ({ ...x, at: { ...s.at } }))); toast(T("ใช้ตำแหน่งนี้ทุกสไลด์แล้ว")); };

  const add = (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; addFiles(fl); };
  const addFiles = async (fl) => {
    if (!fl.length) return;
    setBusy(true); setErr("");
    try {
      const out = [];
      for (const f of fl.slice(0, 20)) { const { img, url } = await loadImg(f); out.push({ id: uid(), name: f.name, img, url, title: "", pill: "", focus: 50, big: slides.length + out.length === 0 }); }
      setBack(null); setSlides((a) => [...a, ...out]); if (!slides.length) setCur(0); else setCur(slides.length);
    } catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
    setBusy(false);
  };
  // รูปที่ส่งมาจากคลังรูปในหน้าตัดต่อ (ไม่ต้องเปิดไฟล์ซ้ำ)
  const fed = useRef(0);
  useEffect(() => { if (feed && feed.n !== fed.current) { fed.current = feed.n; addFiles(feed.files); } }, [feed]); // eslint-disable-line react-hooks/exhaustive-deps
  const toLib = async () => {
    setBusy(true); setErr("");
    try { for (let i = 0; i < slides.length; i++) await onSave(await render(slides[i]), fname(slides[i], i)); toast(T("เก็บเข้าคลังรูปแล้ว")); } catch (x) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
    setBusy(false);
  };
  // ✨ AI จัดให้: หาตัวเด่น จัดครอป วางข้อความในที่โล่ง เลือกรูปปก (กดซ้ำ = แบบถัดไป)
  const [ai, setAi] = useState(""), [back, setBack] = useState(null), turn = useRef(0);
  const aiGo = async () => {
    const old = { slides, cur }; setErr(""); setSel("");
    try {
      const rs = []; for (const [n, x] of slides.entries()) { setAi(T("AI กำลังดูรูป {a}/{b}", { a: n + 1, b: slides.length })); rs.push(await look(x.img, (e) => setAi(e.ev === "load" ? T("กำลังโหลด AI ครั้งแรก… {a} MB", { a: Math.round(e.mb) }) : T("AI กำลังดูรูป {a}/{b}", { a: n + 1, b: slides.length })))); }
      const v = turn.current++; let out = slides.map((x, n) => ({ x: { ...x, ...slidePlan(x.img, rs[n], v) }, s: coverScore(rs[n]) }));
      if (!slides.some((x) => x.title || x.pill)) { const m = out.reduce((a, b) => (b.s > a.s ? b : a)); out = [m, ...out.filter((q) => q !== m)]; }
      setSlides(out.map((q, n) => ({ ...q.x, big: n === 0 }))); setCur(0); setBack(old); toast(T("AI จัดให้แล้ว กดอีกครั้งเพื่อดูแบบอื่น"));
    } catch (e) { setErr(T("AI จัดไม่สำเร็จ ลองอีกครั้ง")); }
    setAi("");
  };
  const del = () => { setBack(null); URL.revokeObjectURL(s.url); const a = slides.filter((_, i) => i !== cur); setSlides(a); setCur(Math.max(0, cur - 1)); };
  const font = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { await useMyFont(f); await saveVideo("font:slide", f); setHasFont(true); setG("fontT", "mine"); setG("fontC", "mine"); } catch (x) { setErr(T("ใช้ไฟล์ฟอนต์นี้ไม่ได้ (รองรับ .ttf .otf .woff .woff2)")); }
  };
  const rmFont = async () => { await delVideo("font:slide"); setHasFont(false); if (o.fontT === "mine") setG("fontT", "prompt"); if (o.fontC === "mine") setG("fontC", "prompt"); toast(T("ลบฟอนต์แล้ว (รีเฟรชหน้าเพื่อล้างจากหน่วยความจำ)")); };

  const render = async (x) => {
    const c = document.createElement("canvas");
    const opt = mk(x);
    await loadFonts(opt); drawSlide(c, opt);
    return blobOf(c);
  };
  const fname = (x, i) => "slide-" + String(i + 1).padStart(2, "0") + "-" + (x.title || "photo").replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 40) + ".jpg";
  const saveOne = async (x, i) => {
    const b = await render(x), name = fname(x, i);
    const dl = await getCap("downloads");
    if (dl) { await dl.save({ filename: name, data: b }); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const save = async (all) => {
    setBusy(true); setErr("");
    try {
      const list = all ? slides : [s];
      for (let i = 0; i < list.length; i++) await saveOne(list[i], all ? i : cur);
      toast(T("บันทึกรูปแล้ว"));
    } catch (x) { setErr(T("บันทึกไม่ได้ในหน้านี้ ลองแชร์ หรือกดค้างที่รูปตัวอย่างแล้วเลือกบันทึกรูป")); }
    setBusy(false);
  };
  const share = async (all) => {
    setBusy(true); setErr("");
    try {
      const list = all ? slides : [s];
      const files = []; for (let i = 0; i < list.length; i++) files.push(new File([await render(list[i])], fname(list[i], all ? i : cur), { type: "image/jpeg" }));
      if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files });
      else setErr(T("เครื่องนี้แชร์ไฟล์ตรง ๆ ไม่ได้ ใช้ปุ่ม “บันทึกรูป” แทน"));
    } catch (x) { if (x && x.name !== "AbortError") setErr(T("แชร์ไม่ได้ในหน้านี้ ใช้ปุ่ม “บันทึกรูป” แทน")); }
    setBusy(false);
  };

  const fontSel = (k) => (
    <select value={o[k]} onChange={(e) => setG(k, e.target.value)}>
      <option value="prompt">{T("ฟอนต์หนาเรียบ (Prompt)")}</option>
      <option value="web">{T("ฟอนต์ลายมือของเว็บ")}</option>
      {hasFont && <option value="mine">{T("ฟอนต์ของฉัน")}</option>}
    </select>
  );

  return (
    <div className="sm">
      <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={add} />
      <input ref={fontIn} type="file" accept=".ttf,.otf,.woff,.woff2,font/*" hidden onChange={font} />
      {!slides.length ? (
        <div className="sm-empty">
          <p>{T("เลือกรูปท่องเที่ยวของเรา (เลือกได้หลายรูป) เว็บจะทำปกและสไลด์สไตล์ชื่อสถานที่ตัวใหญ่ + แคปซูล + เครดิตท้ายภาพ ให้บันทึกเป็นรูป 1080×1440")}</p>
          <button type="button" className="btn-ink" onClick={pickNew} disabled={busy}>{busy ? T("กำลังเปิดรูป…") : ask ? T("+ เลือกจากคลังรูป") : T("+ เลือกรูป")}</button>
          <p className="cp-note">{T("รูปไม่ถูกอัปโหลด ทำทั้งหมดในเครื่องนี้")}</p>
        </div>
      ) : (
        <>
          <div className="sm-strip" data-lenis-prevent>
            {slides.map((x, i) => <button key={x.id} type="button" className={i === cur ? "on" : ""} aria-label={T("สไลด์ {a}", { a: i + 1 })} onClick={() => setCur(i)}><img src={x.url} alt="" /><b>{i + 1}</b></button>)}
            <button type="button" className="add" onClick={pickNew} aria-label={T("เพิ่มรูป")}>＋</button>
          </div>
          <div className="cu-smart"><b>{T("✨ AI ช่วยจัดสไลด์")}</b>
            {ai ? <span role="status">{ai}</span> : <><div className="cl-chips"><button type="button" className="on" onClick={aiGo} disabled={busy}>{back ? T("ลองแบบอื่น") : T("จัดให้เลย")}</button>{back && <button type="button" onClick={() => { setSlides(back.slides); setCur(back.cur); setBack(null); }}>{T("↩ เลิกทำ")}</button>}</div><small>{T("จัดภาพให้เห็นตัวเด่น วางข้อความตรงที่โล่ง และเลือกรูปปกให้")}</small></>}
          </div>
          <SendAI slides={slides} credit={o.credit} />
          <div className="sm-main">
            <div className="sl-pv">
              <canvas ref={cv} className="sm-cv" role="img" aria-label={T("ตัวอย่างสไลด์")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
              {undo && undo.id === s.id ? <p className="cu-undo" role="status"><span>{T("ลบ{a}แล้ว", { a: T(NAMES[undo.k]) })}</span><button type="button" className="btn-pill sm" onClick={() => { setS(undo.k === "credit" ? "noCredit" : undo.k, undo.v); setUndo(null); }}>{T("เลิกทำ")}</button></p>
                : <p className="cp-note">{sel ? T("ลากเพื่อย้าย · จุดเขียวย่อ/ขยาย · กด ✕ เพื่อลบ") : T("แตะข้อความบนภาพเพื่อย้าย ย่อ/ขยาย หรือลบ")}</p>}
              {moved && <div className="cl-chips"><button type="button" onClick={resetAt}>{T("กลับตำแหน่งเดิม")}</button>{slides.length > 1 && <button type="button" onClick={atAll}>{T("ใช้ตำแหน่งนี้ทุกสไลด์")}</button>}</div>}
            </div>
            <div className="sm-f">
              <label>{T("หัวข้อ (ชื่อสถานที่)")}<input value={s.title} onChange={(e) => setS("title", e.target.value)} placeholder={T("เช่น น้ำตกเขาชะเมา")} /></label>
              <label>{T("แคปซูลข้อความ")}<input value={s.pill} onChange={(e) => setS("pill", e.target.value)} placeholder={T("เช่น ตำบล · อำเภอ · จังหวัด")} /></label>
              <label>{T("เลื่อนตำแหน่งภาพขึ้น-ลง")}<input type="range" min="0" max="100" value={s.focus} onChange={(e) => setS("focus", +e.target.value)} /></label>
              {s.img.naturalWidth / s.img.naturalHeight > 0.76 && <label>{T("เลื่อนตำแหน่งภาพซ้าย-ขวา")}<input type="range" min="0" max="100" value={s.fx ?? 50} onChange={(e) => setS("fx", +e.target.value)} /></label>}
              <label className="ck"><input type="checkbox" checked={s.big} onChange={(e) => setS("big", e.target.checked)} /> {T("หัวข้อใหญ่พิเศษ (สำหรับปก)")}</label>
              <label className="ck"><input type="checkbox" checked={!s.noCredit} onChange={(e) => setS("noCredit", !e.target.checked)} /> {T("แสดงเครดิตในสไลด์นี้")}</label>
              <button type="button" className="btn-pill sm" onClick={del}>{T("เอาสไลด์นี้ออก")}</button>
              <fieldset><legend>{T("ใช้กับทุกสไลด์")}</legend>
                <label>{T("เครดิตท้ายภาพ")}<input value={o.credit} onChange={(e) => setG("credit", e.target.value)} /></label>
                <label>{T("ระยะห่างตัวอักษรเครดิต")}<input type="range" min="0" max="40" value={o.gap} onChange={(e) => setG("gap", +e.target.value)} /></label>
                <label>{T("ตำแหน่งข้อความ")}<select value={o.pos} onChange={(e) => setG("pos", e.target.value)}><option value="top">{T("บนภาพ")}</option><option value="bottom">{T("ล่างภาพ")}</option></select></label>
                <label>{T("ฟอนต์หัวข้อ")}{fontSel("fontT")}</label>
                <label>{T("ฟอนต์เครดิต")}{fontSel("fontC")}</label>
                <label className="ck"><input type="checkbox" checked={o.pin} onChange={(e) => setG("pin", e.target.checked)} /> {T("แสดงไอคอนหมุดในแคปซูล")}</label>
                <div className="cps-act">
                  <button type="button" className="btn-pill sm" onClick={() => fontIn.current.click()}>{T("+ นำเข้าฟอนต์ของฉัน")}</button>
                  {hasFont && <button type="button" className="btn-pill sm" onClick={rmFont}>{T("ลบฟอนต์ที่นำเข้า")}</button>}
                </div>
              </fieldset>
            </div>
          </div>
          <div className="cps-act sm-act">
            <button type="button" className="btn-ink" onClick={() => save(false)} disabled={busy}>{T("บันทึกรูปนี้")}</button>
            {slides.length > 1 && <button type="button" className="btn-pill" onClick={() => save(true)} disabled={busy}>{T("บันทึกทั้งชุด ({a} รูป)", { a: slides.length })}</button>}
            {onSave && <button type="button" className="btn-pill" onClick={toLib} disabled={busy}>{T("เก็บเข้าคลังรูป")}</button>}
            {typeof navigator !== "undefined" && navigator.canShare && <button type="button" className="btn-pill" onClick={() => share(slides.length > 1)} disabled={busy}>{T("แชร์ลงมือถือ")}</button>}
          </div>
        </>
      )}
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
}
