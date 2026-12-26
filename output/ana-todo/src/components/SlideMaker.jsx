import { useEffect, useRef, useState } from "react";
import "@fontsource/prompt/thai-600.css";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-600.css";
import "@fontsource/prompt/latin-700.css";
import { toast, getCap } from "../lib/store.js";
import { uid } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { drawSlide, loadFonts, W, H } from "../lib/slide.js";
import { saveVideo, loadVideo, delVideo } from "../lib/clips.js";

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
  const cv = useRef(null), fileIn = useRef(null), fontIn = useRef(null);
  const s = slides[cur];
  const setS = (k, v) => setSlides((a) => a.map((x, i) => (i === cur ? { ...x, [k]: v } : x)));
  const setG = (k, v) => setO((p) => { const n = { ...p, [k]: v }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch (e) { /* ไม่เป็นไร */ } return n; });

  useEffect(() => { loadVideo("font:slide").then((b) => b && useMyFont(b).then(() => setHasFont(true)).catch(() => {})).catch(() => {}); }, []);
  useEffect(() => () => slides.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  // วาดใหม่ทุกครั้งที่ตัวเลือกเปลี่ยน
  useEffect(() => {
    if (!s || !cv.current) return;
    let dead = false;
    const opt = { ...o, img: s.img, title: s.title, pill: s.pill, focus: s.focus, big: s.big };
    loadFonts(opt).then(() => { if (!dead && cv.current) drawSlide(cv.current, opt); });
    return () => { dead = true; };
  }, [s, o, hasFont]);

  const add = (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; addFiles(fl); };
  const addFiles = async (fl) => {
    if (!fl.length) return;
    setBusy(true); setErr("");
    try {
      const out = [];
      for (const f of fl.slice(0, 20)) { const { img, url } = await loadImg(f); out.push({ id: uid(), name: f.name, img, url, title: "", pill: "", focus: 50, big: slides.length + out.length === 0 }); }
      setSlides((a) => [...a, ...out]); if (!slides.length) setCur(0); else setCur(slides.length);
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
  const del = () => { URL.revokeObjectURL(s.url); const a = slides.filter((_, i) => i !== cur); setSlides(a); setCur(Math.max(0, cur - 1)); };
  const font = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { await useMyFont(f); await saveVideo("font:slide", f); setHasFont(true); setG("fontT", "mine"); setG("fontC", "mine"); } catch (x) { setErr(T("ใช้ไฟล์ฟอนต์นี้ไม่ได้ (รองรับ .ttf .otf .woff .woff2)")); }
  };
  const rmFont = async () => { await delVideo("font:slide"); setHasFont(false); if (o.fontT === "mine") setG("fontT", "prompt"); if (o.fontC === "mine") setG("fontC", "prompt"); toast(T("ลบฟอนต์แล้ว (รีเฟรชหน้าเพื่อล้างจากหน่วยความจำ)")); };

  const render = async (x) => {
    const c = document.createElement("canvas");
    const opt = { ...o, img: x.img, title: x.title, pill: x.pill, focus: x.focus, big: x.big };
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

  const sel = (k) => (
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
          <div className="sm-main">
            <canvas ref={cv} className="sm-cv" role="img" aria-label={T("ตัวอย่างสไลด์")} />
            <div className="sm-f">
              <label>{T("หัวข้อ (ชื่อสถานที่)")}<input value={s.title} onChange={(e) => setS("title", e.target.value)} placeholder={T("เช่น น้ำตกเขาชะเมา")} /></label>
              <label>{T("แคปซูลข้อความ")}<input value={s.pill} onChange={(e) => setS("pill", e.target.value)} placeholder={T("เช่น ตำบล · อำเภอ · จังหวัด")} /></label>
              <label>{T("เลื่อนตำแหน่งภาพขึ้น-ลง")}<input type="range" min="0" max="100" value={s.focus} onChange={(e) => setS("focus", +e.target.value)} /></label>
              <label className="ck"><input type="checkbox" checked={s.big} onChange={(e) => setS("big", e.target.checked)} /> {T("หัวข้อใหญ่พิเศษ (สำหรับปก)")}</label>
              <button type="button" className="btn-pill sm" onClick={del}>{T("เอาสไลด์นี้ออก")}</button>
              <fieldset><legend>{T("ใช้กับทุกสไลด์")}</legend>
                <label>{T("เครดิตท้ายภาพ")}<input value={o.credit} onChange={(e) => setG("credit", e.target.value)} /></label>
                <label>{T("ระยะห่างตัวอักษรเครดิต")}<input type="range" min="0" max="40" value={o.gap} onChange={(e) => setG("gap", +e.target.value)} /></label>
                <label>{T("ตำแหน่งข้อความ")}<select value={o.pos} onChange={(e) => setG("pos", e.target.value)}><option value="top">{T("บนภาพ")}</option><option value="bottom">{T("ล่างภาพ")}</option></select></label>
                <label>{T("ฟอนต์หัวข้อ")}{sel("fontT")}</label>
                <label>{T("ฟอนต์เครดิต")}{sel("fontC")}</label>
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
