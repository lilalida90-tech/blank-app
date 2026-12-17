import { useEffect, useRef, useState } from "react";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-700.css";
import { toast, getCap } from "../lib/store.js";
import { uid } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { drawCollage, LAYOUTS, PALETTES, STICKERS, SIZES } from "../lib/collage.js";
import { loadVideo } from "../lib/clips.js";

// ตกแต่งรูปแนวคอลลาจ: เลือกรูป → เลือกเลย์เอาต์/สี → วางสติกเกอร์ ข้อความ (ลากย้ายได้) → บันทึก
const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => res({ img: i, url: u }); i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; i.src = u; });
const blobOf = (c, png) => new Promise((res) => c.toBlob((b) => res(b), png ? "image/png" : "image/jpeg", 0.92));
const WHITE_LINE = ["sun", "star", "heart", "leaf", "spark", "cloud", "wave"];

export default function Collage() {
  const [photos, setPhotos] = useState([]);
  const [o, setO] = useState({ size: "story", layout: "stack2", pal: "sky", grain: 25, bright: 0 });
  const [items, setItems] = useState([]);
  const [sel, setSel] = useState(null);
  const [focus, setFocus] = useState([]);
  const [hasFont, setHasFont] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cv = useRef(null), fileIn = useRef(null), stIn = useRef(null), drag = useRef(null);
  const pal = PALETTES.find((p) => p.k === o.pal) || PALETTES[0];
  const lay = LAYOUTS.find((l) => l.k === o.layout) || LAYOUTS[0];
  const cur = items.find((i) => i.id === sel);

  useEffect(() => { loadVideo("font:slide").then((b) => b && b.arrayBuffer().then((buf) => { const f = new FontFace("MySlideFont", buf); return f.load().then(() => { document.fonts.add(f); setHasFont(true); }); })).catch(() => {}); }, []);
  useEffect(() => () => photos.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const paint = (canvas, exp) => {
    const c = canvas || cv.current; if (!c) return null;
    return document.fonts.load("700 80px Prompt", "กขคabc").catch(() => {}).then(() =>
      drawCollage(c, { size: o.size, layout: o.layout, bg: pal.bg, ac: pal.ac, imgs: photos.map((p) => p.img), focus, grain: o.grain, bright: o.bright, items, sel, export: exp }));
  };
  useEffect(() => { paint(); }, [photos, o, items, sel, focus, pal]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (e) => {
    const fl = [...(e.target.files || [])]; e.target.value = ""; if (!fl.length) return;
    setBusy(true); setErr("");
    try { const out = []; for (const f of fl.slice(0, 12 - photos.length)) { const { img, url } = await loadImg(f); out.push({ id: uid(), img, url }); } setPhotos((a) => [...a, ...out]); setFocus((a) => [...a, ...out.map(() => ({ x: 50, y: 50 }))]); }
    catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
    setBusy(false);
  };
  const rmPhoto = (i) => { URL.revokeObjectURL(photos[i].url); setPhotos((a) => a.filter((_, j) => j !== i)); setFocus((a) => a.filter((_, j) => j !== i)); };
  const addSt = (kind) => { const it = { id: uid(), type: "st", kind, x: 0.5, y: 0.5, s: 150, rot: 0, color: pal.ac }; setItems((a) => [...a, it]); setSel(it.id); };
  const addTx = () => { const it = { id: uid(), type: "tx", text: T("พิมพ์ข้อความ"), x: 0.5, y: 0.82, s: 160, rot: 0, color: "#ffffff", stroke: "#1c2a22", font: "prompt" }; setItems((a) => [...a, it]); setSel(it.id); };
  const upd = (k, v) => setItems((a) => a.map((i) => (i.id === sel ? { ...i, [k]: v } : i)));
  const delSel = () => { setItems((a) => a.filter((i) => i.id !== sel)); setSel(null); };
  const myStickers = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const { img } = await loadImg(f); const it = { id: uid(), type: "st", kind: "img", img, x: 0.5, y: 0.5, s: 150, rot: 0, color: "#fff" }; setItems((a) => [...a, it]); setSel(it.id); } catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
  };

  // ลากย้ายบนภาพตัวอย่าง
  const pt = (e) => { const r = cv.current.getBoundingClientRect(), [W, H] = SIZES[o.size]; return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, W, H }; };
  const down = (e) => {
    const p = pt(e);
    const hit = [...items].reverse().find((i) => { const dx = p.x - i.x * p.W, dy = p.y - i.y * p.H; return Math.abs(dx) <= (i.r || 80) && Math.abs(dy) <= (i.type === "tx" ? (i.rh || 80) + 20 : i.r || 80); });
    if (hit) { setSel(hit.id); drag.current = { id: hit.id, dx: hit.x - p.x / p.W, dy: hit.y - p.y / p.H }; cv.current.setPointerCapture(e.pointerId); } else setSel(null);
  };
  const move = (e) => { if (!drag.current) return; const p = pt(e), d = drag.current; setItems((a) => a.map((i) => (i.id === d.id ? { ...i, x: Math.min(1, Math.max(0, p.x / p.W + d.dx)), y: Math.min(1, Math.max(0, p.y / p.H + d.dy)) } : i))); };
  const up = () => { drag.current = null; };

  const render = async () => { const c = document.createElement("canvas"); await paint(c, true); return blobOf(c, o.layout === "clear"); };
  const fname = () => "collage-" + o.layout + "-" + Date.now().toString(36) + (o.layout === "clear" ? ".png" : ".jpg");
  const save = async () => {
    setBusy(true); setErr("");
    try { const b = await render(), name = fname(); const dl = await getCap("downloads");
      if (dl) await dl.save({ filename: name, data: b }); else { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      toast(T("บันทึกรูปแล้ว"));
    } catch (x) { setErr(T("บันทึกไม่ได้ในหน้านี้ ลองแชร์ หรือกดค้างที่รูปตัวอย่างแล้วเลือกบันทึกรูป")); }
    setBusy(false);
  };
  const share = async () => {
    setBusy(true); setErr("");
    try { const f = new File([await render()], fname(), { type: o.layout === "clear" ? "image/png" : "image/jpeg" }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else setErr(T("เครื่องนี้แชร์ไฟล์ตรง ๆ ไม่ได้ ใช้ปุ่ม “บันทึกรูป” แทน")); }
    catch (x) { if (x && x.name !== "AbortError") setErr(T("แชร์ไม่ได้ในหน้านี้ ใช้ปุ่ม “บันทึกรูป” แทน")); }
    setBusy(false);
  };
  const set = (k, v) => setO((p) => ({ ...p, [k]: v }));

  return (
    <div className="sm cl">
      <input ref={fileIn} type="file" accept="image/*" multiple hidden onChange={add} />
      <input ref={stIn} type="file" accept="image/*" hidden onChange={myStickers} />
      <div className="sm-strip" data-lenis-prevent>
        {photos.map((x, i) => <button key={x.id} type="button" aria-label={T("เอารูปที่ {a} ออก", { a: i + 1 })} onClick={() => rmPhoto(i)}><img src={x.url} alt="" /><b>✕</b></button>)}
        <button type="button" className="add" onClick={() => fileIn.current.click()} disabled={busy} aria-label={T("เพิ่มรูป")}>＋</button>
      </div>
      <p className="cp-note">{o.layout === "clear" ? T("โหมดนี้ไม่ใช้รูป ใส่ข้อความและสติกเกอร์ แล้วบันทึกเป็น PNG พื้นโปร่งใส เอาไปวางทับรูปอื่นในแอปอื่นได้") : photos.length ? T("เลย์เอาต์นี้ใช้ {a} รูป ถ้ามีรูปไม่ครบช่องจะวนใช้รูปเดิม แตะ ✕ เพื่อเอารูปออก", { a: lay.n }) : T("เลือกรูปของเรา เว็บจะจัดเป็นคอลลาจให้ ลากสติกเกอร์และข้อความย้ายได้ ทำทั้งหมดในเครื่องนี้ ไม่อัปโหลดรูป")}</p>
      <div className="sm-main">
        <canvas ref={cv} className={"sm-cv cl-cv" + (o.layout === "clear" ? " clr" : "")} role="img" aria-label={T("ตัวอย่างคอลลาจ")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "none" }} />
        <div className="sm-f">
          <div className="cl-chips" role="group" aria-label={T("เลย์เอาต์")}>
            {LAYOUTS.map((l) => <button key={l.k} type="button" className={o.layout === l.k ? "on" : ""} onClick={() => set("layout", l.k)}>{T(l.t)}</button>)}
          </div>
          <div className="cl-chips" role="group" aria-label={T("สี")}>
            {PALETTES.map((p) => <button key={p.k} type="button" className={"cl-sw" + (o.pal === p.k ? " on" : "")} aria-label={T(p.t)} onClick={() => set("pal", p.k)} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.ac} 50%)` }} />)}
          </div>
          <div className="cl-chips" role="group" aria-label={T("ขนาด")}>
            <button type="button" className={o.size === "story" ? "on" : ""} onClick={() => set("size", "story")}>{T("สตอรี่ 1080×1920")}</button>
            <button type="button" className={o.size === "p34" ? "on" : ""} onClick={() => set("size", "p34")}>{T("โพสต์ 3:4")}</button>
          </div>
          <label>{T("เกรนฟิล์ม")}<input type="range" min="0" max="100" value={o.grain} onChange={(e) => set("grain", +e.target.value)} /></label>
          <label>{T("สว่าง / มืด")}<input type="range" min="-40" max="40" value={o.bright} onChange={(e) => set("bright", +e.target.value)} /></label>
          {photos.length > 0 && <label>{T("เลื่อนรูปที่ 1 ซ้าย-ขวา")}<input type="range" min="0" max="100" value={(focus[0] || { x: 50 }).x} onChange={(e) => setFocus((a) => a.map((f, i) => (i === 0 ? { ...f, x: +e.target.value } : f)))} /></label>}
        </div>
      </div>
      <h4>{T("สติกเกอร์และข้อความ")}</h4>
      <div className="cl-stk" data-lenis-prevent>
        {STICKERS.map((s) => <button key={s.k} type="button" onClick={() => addSt(s.k)} aria-label={T(s.t)}><Pv kind={s.k} /></button>)}
        <button type="button" className="txt" onClick={addTx}>Aa<small>{T("ข้อความ")}</small></button>
        <button type="button" className="txt" onClick={() => stIn.current.click()}>＋<small>{T("รูปของฉัน")}</small></button>
      </div>
      {cur && (
        <fieldset className="cl-sel"><legend>{cur.type === "tx" ? T("ข้อความที่เลือก") : T("สติกเกอร์ที่เลือก")}</legend>
          {cur.type === "tx" && <label>{T("ข้อความ")}<textarea rows="2" value={cur.text} onChange={(e) => upd("text", e.target.value)} translate="no" /></label>}
          <label>{T("ขนาด")}<input type="range" min="40" max="420" value={cur.s} onChange={(e) => upd("s", +e.target.value)} /></label>
          <label>{T("หมุน")}<input type="range" min="-180" max="180" value={cur.rot} onChange={(e) => upd("rot", +e.target.value)} /></label>
          {(cur.type === "tx" || WHITE_LINE.includes(cur.kind)) && <label>{T("สี")}<input type="color" value={cur.color} onChange={(e) => upd("color", e.target.value)} /></label>}
          {cur.type === "tx" && <label>{T("ฟอนต์")}<select value={cur.font} onChange={(e) => upd("font", e.target.value)}><option value="prompt">{T("ฟอนต์หนาเรียบ (Prompt)")}</option><option value="web">{T("ฟอนต์ลายมือของเว็บ")}</option>{hasFont && <option value="mine">{T("ฟอนต์ของฉัน")}</option>}</select></label>}
          {cur.type === "tx" && <label className="ck"><input type="checkbox" checked={!!cur.stroke} onChange={(e) => upd("stroke", e.target.checked ? "#1c2a22" : "")} /> {T("ขอบตัวอักษรเข้ม")}</label>}
          <button type="button" className="btn-pill sm" onClick={delSel}>{T("ลบชิ้นนี้")}</button>
        </fieldset>
      )}
      <div className="cps-act sm-act">
        <button type="button" className="btn-ink" onClick={save} disabled={busy}>{T("บันทึกรูปนี้")}</button>
        {typeof navigator !== "undefined" && navigator.canShare && <button type="button" className="btn-pill" onClick={share} disabled={busy}>{T("แชร์ลงมือถือ")}</button>}
      </div>
      <p className="cp-note">{T("ตัดพื้นหลังรูป (สติกเกอร์ขอบขาว) และเอฟเฟกต์บิดภาพ ต้องใช้แอปอื่นช่วย แล้วนำรูปที่ได้มาใส่ที่นี่ได้")}</p>
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
}

// ตัวอย่างสติกเกอร์ปุ่มเล็ก
import { drawSticker } from "../lib/collage.js";
function Pv({ kind }) {
  const r = useRef(null);
  useEffect(() => { const c = r.current; c.width = c.height = 96; const g = c.getContext("2d"); g.clearRect(0, 0, 96, 96); g.translate(48, 48); drawSticker(g, kind, 36, WHITE_LINE.includes(kind) ? "#1f6b55" : "#fff"); }, [kind]);
  return <canvas ref={r} width="96" height="96" />;
}
