import { useEffect, useRef, useState } from "react";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-700.css";
import { toast, getCap } from "../lib/store.js";
import { uid } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import exSwap from "../assets/layouts/swap.webp";
import exBars from "../assets/layouts/bars.webp";
import { drawCollage, photoAt, insetRect, SWAPS, LAYOUTS, PALETTES, STICKERS, SIZES } from "../lib/collage.js";
import { loadVideo } from "../lib/clips.js";
import { look, collagePlan } from "../lib/photoai.js";
import { fontList, loadMyFonts, addFont, delFont, stkList, stkImage, addStk, delStk, tplList, saveTpls } from "../lib/myassets.js";

const PRESETS = [
  { id: "p1", name: "เช้านี้ 3 ช่อง + คำใหญ่", state: { size: "story", layout: "strip3", pal: "sage", grain: 20, bright: 0, items: [{ type: "tx", text: "trail", x: 0.3, y: 0.1, s: 330, rot: 0, color: "#ffffff", stroke: "", font: "prompt" }, { type: "tx", text: "hike", x: 0.27, y: 0.69, s: 330, rot: 0, color: "#ffffff", stroke: "", font: "prompt" }, { type: "st", kind: "alarm", x: 0.2, y: 0.96, s: 90, rot: 0, color: "#fff" }] } },
  { id: "p2", name: "ลิสต์สิ่งที่ต้องทำ (บับเบิล)", state: { size: "p34", layout: "full", pal: "sage", grain: 10, bright: 0, items: [{ type: "st", kind: "gem", x: 0.5, y: 0.3, s: 90, rot: 0, color: "#fff" }, { type: "tx", text: "drink water", x: 0.25, y: 0.34, s: 90, rot: 0, color: "#222222", stroke: "", font: "prompt", pill: true }, { type: "tx", text: "take in the view", x: 0.22, y: 0.46, s: 90, rot: 0, color: "#222222", stroke: "", font: "prompt", pill: true }, { type: "tx", text: "go on a hike", x: 0.75, y: 0.4, s: 90, rot: 0, color: "#222222", stroke: "", font: "prompt", pill: true }, { type: "tx", text: "read a book", x: 0.76, y: 0.55, s: 90, rot: 0, color: "#222222", stroke: "", font: "prompt", pill: true }] } },
  { id: "p4", name: "การ์ดค้นหาสถานที่ + กริดรูป", state: { size: "story", layout: "full", pal: "sky", grain: 0, bright: 0, items: [{ type: "sb", text: "ชื่อสถานที่", x: 0.5, y: 0.255, s: 150, rot: 0, color: "#fff", font: "prompt" }, { type: "grid", x: 0.5, y: 0.45, s: 150, rot: 0, color: "#fff", font: "prompt" }, { type: "card", title: "ชื่อสถานที่", sub: "4.5 ★ (12) · ประเภทสถานที่", chips: "ข้อมูลทั่วไป,รูปภาพ,รีวิว,เกี่ยวกับ", x: 0.5, y: 0.695, s: 150, rot: 0, color: "#fff", font: "prompt" }] } },
  { id: "p3", name: "โพลารอยด์ริมทะเล", state: { size: "story", layout: "polaroid", pal: "sea", grain: 15, bright: 0, items: [{ type: "st", kind: "shell", x: 0.82, y: 0.12, s: 120, rot: 15, color: "#fff" }, { type: "st", kind: "starfish", x: 0.9, y: 0.2, s: 100, rot: 20, color: "#fff" }, { type: "st", kind: "coconut", x: 0.15, y: 0.88, s: 100, rot: 0, color: "#fff" }, { type: "st", kind: "flower", x: 0.25, y: 0.95, s: 80, rot: 0, color: "#fff" }] } }
];

// ตกแต่งรูปแนวคอลลาจ: เลือกรูป → เลือกเลย์เอาต์/สี → วางสติกเกอร์ ข้อความ (ลากย้ายได้) → บันทึก
const loadImg = (file) => new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => res({ img: i, url: u }); i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; i.src = u; });
const blobOf = (c, png) => new Promise((res) => c.toBlob((b) => res(b), png ? "image/png" : "image/jpeg", 0.92));
const WHITE_LINE = ["sun", "star", "heart", "leaf", "spark", "cloud", "wave"];

export default function Collage({ feed, ask, onSave, show = true }) {
  const [photos, setPhotos] = useState([]);
  const [o, setO] = useState({ size: "story", layout: "stack2", pal: "sky", grain: 25, bright: 0 });
  const [items, setItems] = useState([]);
  const [sel, setSel] = useState(null);
  const [focus, setFocus] = useState([]);
  const [pi, setPi] = useState(0); // รูปที่กำลังปรับ
  const [hasFont, setHasFont] = useState(false);
  const [fonts, setFonts] = useState(fontList);
  const [mine, setMine] = useState(stkList);
  const [stk, setStk] = useState({});
  const [tpls, setTpls] = useState(tplList);
  const [tname, setTname] = useState("");
  const [mg, setMg] = useState(false);
  const [hide, setHide] = useState(() => { try { return { l: [], p: [], t: [], ...JSON.parse(localStorage.getItem("todo-collage-hide") || "{}") }; } catch (e) { return { l: [], p: [], t: [] }; } });
  const [ed, setEd] = useState(false);
  const flip = (grp, k, all) => setHide((h) => { const on = h[grp].includes(k); if (!on && all.filter((x) => !h[grp].includes(x)).length <= 1 && grp !== "t") { toast(T("ต้องเหลือไว้อย่างน้อย 1 ตัวเลือก")); return h; } const n = { ...h, [grp]: on ? h[grp].filter((x) => x !== k) : [...h[grp], k] }; try { localStorage.setItem("todo-collage-hide", JSON.stringify(n)); } catch (e) { /* ไม่เป็นไร */ } return n; });
  const resetHide = () => { const n = { l: [], p: [], t: [] }; setHide(n); try { localStorage.removeItem("todo-collage-hide"); } catch (e) { /* ไม่เป็นไร */ } };
  const vis = (grp, k) => ed || !hide[grp].includes(k);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cv = useRef(null), fileIn = useRef(null), stIn = useRef(null), drag = useRef(null);
  const pal = PALETTES.find((p) => p.k === o.pal) || PALETTES[0];
  const lay = LAYOUTS.find((l) => l.k === o.layout) || LAYOUTS[0];
  const cur = items.find((i) => i.id === sel);

  useEffect(() => { loadVideo("font:slide").then((b) => b && b.arrayBuffer().then((buf) => { const f = new FontFace("MySlideFont", buf); return f.load().then(() => { document.fonts.add(f); setHasFont(true); }); })).catch(() => {}); }, []);
  useEffect(() => { loadMyFonts().then((l) => { setFonts(l); setO((p) => ({ ...p })); }); stkList().forEach((m) => stkImage(m.id).then((im) => im && setStk((a) => ({ ...a, [m.id]: im })))); }, []);
  useEffect(() => () => photos.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const paint = (canvas, exp) => {
    const c = canvas || cv.current; if (!c) return null;
    return document.fonts.load("700 80px Prompt", "กขคabc").catch(() => {}).then(() =>
      drawCollage(c, { size: o.size, layout: o.layout, sw: o.sw, bg: pal.bg, ac: pal.ac, imgs: photos.map((p) => p.img), focus, grain: o.grain, bright: o.bright, items, sel, export: exp, stk }));
  };
  useEffect(() => { paint(); }, [photos, o, items, sel, focus, pal, stk, fonts]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; addFiles(fl); };
  const addFiles = async (fl) => {
    if (!fl.length) return;
    if (photos.length + fl.length > 12) toast(T("ใส่ได้ไม่เกิน 12 รูป"));
    setBusy(true); setErr("");
    try { const out = []; for (const f of fl.slice(0, 12 - photos.length)) { const { img, url } = await loadImg(f); out.push({ id: uid(), img, url }); } setBack(null); setPhotos((a) => [...a, ...out]); setFocus((a) => [...a, ...out.map(() => ({ x: 50, y: 50 }))]); }
    catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
    setBusy(false);
  };
  // รูปที่ส่งมาจากคลังรูปในหน้าตัดต่อ (ไม่ต้องเปิดไฟล์ซ้ำ)
  const fed = useRef(0);
  useEffect(() => { if (feed && feed.n !== fed.current) { fed.current = feed.n; addFiles(feed.files); } }, [feed]); // eslint-disable-line react-hooks/exhaustive-deps
  // กลับมาหน้านี้: โหลดสติกเกอร์ที่เพิ่งตัดพื้นหลังไว้
  useEffect(() => { if (!show) return; const l = stkList(); setMine(l); l.forEach((m) => { if (!stk[m.id]) loadStk(m.id); }); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps
  // ✨ AI แต่งให้: เลือกแบบ สี ลำดับรูป และสติกเกอร์จากรูปที่ใส่ (กดซ้ำ = แบบถัดไป) ของที่วางเองไม่หาย
  const [ai, setAi] = useState(""), [back, setBack] = useState(null), turn = useRef(0);
  const aiGo = async () => {
    const old = { photos, o, items, focus }; setErr(""); setSel(null); setPi(0);
    try {
      const rs = []; for (const [n, x] of photos.entries()) { setAi(T("AI กำลังดูรูป {a}/{b}", { a: n + 1, b: photos.length })); rs.push(await look(x.img, (e) => setAi(e.ev === "load" ? T("กำลังโหลด AI ครั้งแรก… {a} MB", { a: Math.round(e.mb) }) : T("AI กำลังดูรูป {a}/{b}", { a: n + 1, b: photos.length })))); }
      const r = collagePlan(rs, turn.current++, hide.l);
      setPhotos(r.order.map((i) => photos[i])); setFocus(r.focus); setO((p) => ({ ...p, layout: r.layout, pal: r.pal, bright: r.bright, ...(r.layout === "swap" ? { sw: SWAPS.same } : {}) }));
      setItems((a) => [...a.filter((i) => !i.ai), ...r.items.map((i) => ({ ...i, id: uid() }))]); setBack(old); toast(T("AI จัดให้แล้ว กดอีกครั้งเพื่อดูแบบอื่น"));
    } catch (e) { setErr(T("AI จัดไม่สำเร็จ ลองอีกครั้ง")); }
    setAi("");
  };
  const rmPhoto = (i) => { setBack(null); setPi(0); URL.revokeObjectURL(photos[i].url); setPhotos((a) => a.filter((_, j) => j !== i)); setFocus((a) => a.filter((_, j) => j !== i)); };
  const addSt = (kind) => { const it = { id: uid(), type: "st", kind, x: 0.5, y: 0.5, s: 150, rot: 0, color: pal.ac }; setItems((a) => [...a, it]); setSel(it.id); };
  const addBlk = (type) => { const d = { sb: { text: T("ชื่อสถานที่"), y: 0.25 }, grid: { y: 0.45, cols: 3, rows: 3, asp: 1, gap: 2.5, rad: 18, frame: true, seed: 0 }, card: { title: T("ชื่อสถานที่"), sub: "4.5 ★ (12) · " + T("ประเภทสถานที่"), chips: T("ข้อมูลทั่วไป,รูปภาพ,รีวิว,เกี่ยวกับ"), y: 0.7 } }[type]; const it = { id: uid(), type, x: 0.5, s: 150, rot: 0, color: "#fff", font: "prompt", ...d }; setItems((a) => [...a, it]); setSel(it.id); };
  const addTx = () => { const it = { id: uid(), type: "tx", text: T("พิมพ์ข้อความ"), x: 0.5, y: 0.82, s: 160, rot: 0, color: "#ffffff", stroke: "#1c2a22", font: "prompt" }; setItems((a) => [...a, it]); setSel(it.id); };
  const upd = (k, v) => setItems((a) => a.map((i) => (i.id === sel ? { ...i, [k]: v } : i)));
  const delSel = () => { setItems((a) => a.filter((i) => i.id !== sel)); setSel(null); };
  const loadStk = async (id) => { const im = await stkImage(id); if (im) setStk((a) => ({ ...a, [id]: im })); return im; };
  const myStickers = async (e) => {
    const fl = [...(e.target.files || [])]; e.target.value = ""; if (!fl.length) return;
    try { let last = ""; for (const f of fl.slice(0, 40)) { const id = await addStk(f, f.name.replace(/\.[^.]+$/, "").replace(/^\d+-/, "")); await loadStk(id); last = id; } setMine(stkList()); if (fl.length === 1 && last) useStk(last); else toast(T("เพิ่มสติกเกอร์แล้ว {a} ชิ้น", { a: fl.length })); } catch (x) { setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); }
  };
  const useStk = (sid) => { const it = { id: uid(), type: "st", kind: "img", sid, x: 0.5, y: 0.5, s: 150, rot: 0, color: "#fff" }; setItems((a) => [...a, it]); setSel(it.id); };
  const rmStk = async (id) => { await delStk(id); setMine(stkList()); setItems((a) => a.filter((i) => i.sid !== id)); };
  const fontFile = useRef(null);
  const exportingRef = useRef(false);
  const zoomSel = (f) => { if (cur) setItems((a) => a.map((i) => (i.id === sel ? { ...i, s: Math.round(Math.min(900, Math.max(30, i.s * f))) } : i))); };
  const dupSel = () => { if (!cur) return; const c = { ...cur, id: uid(), x: Math.min(0.95, cur.x + 0.06), y: Math.min(0.95, cur.y + 0.04) }; delete c.r; delete c.rh; setItems((a) => [...a, c]); setSel(c.id); };
  const undoAdd = () => { setItems((a) => a.slice(0, -1)); setSel(null); };
  const [clr, setClr] = useState(false);
  const clearAll = () => { if (!clr) { setClr(true); setTimeout(() => setClr(false), 3000); return; } setItems([]); setSel(null); setClr(false); };
  useEffect(() => { const k = (e) => { if (show && (e.key === "Delete" || e.key === "Backspace") && sel && !/INPUT|TEXTAREA|SELECT/.test((e.target.tagName || ""))) { e.preventDefault(); delSel(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }); // eslint-disable-line
  const addMyFont = async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return; try { await addFont(f); setFonts(fontList()); toast(T("เพิ่มฟอนต์แล้ว")); } catch (x) { setErr(T("ใช้ไฟล์ฟอนต์นี้ไม่ได้ (รองรับ .ttf .otf .woff .woff2)")); } };
  const rmMyFont = async (id) => { await delFont(id); setFonts(fontList()); setItems((a) => a.map((i) => (i.font === "my:" + id ? { ...i, font: "prompt" } : i))); };
  const snap = () => ({ size: o.size, layout: o.layout, sw: o.sw, pal: o.pal, grain: o.grain, bright: o.bright, items: items.map(({ id, r, rh, img, ...r2 }) => r2) });
  const applyTpl = async (st) => { for (const i of st.items) if (i.sid) await loadStk(i.sid); setO((p) => ({ ...p, size: st.size, layout: st.layout, sw: st.sw, pal: st.pal, grain: st.grain, bright: st.bright })); setItems(st.items.map((i) => ({ ...i, id: uid() }))); setSel(null); };
  const saveTpl = () => { const n = tname.trim() || T("แม่แบบของฉัน"); const l = [...tpls, { id: uid(), name: n, state: snap() }]; saveTpls(l); setTpls(l); setTname(""); toast(T("บันทึกแม่แบบแล้ว")); };
  const delTpl = (id) => { const l = tpls.filter((t) => t.id !== id); saveTpls(l); setTpls(l); };

  // ลากย้ายบนภาพตัวอย่าง
  const pt = (e) => { const r = cv.current.getBoundingClientRect(), [W, H] = SIZES[o.size]; return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H, W, H }; };
  const down = (e) => {
    const p = pt(e);
    if (cur && !exportingRef.current) { const rw = cur.r || 80, rh = cur.type === "st" ? cur.r || 80 : (cur.rh || 80) + 8, a = (cur.rot * Math.PI) / 180, hx = cur.x * p.W + rw * Math.cos(a) + rh * Math.sin(a), hy = cur.y * p.H + rw * Math.sin(a) - rh * Math.cos(a); if (Math.hypot(p.x - hx, p.y - hy) < 60 * (p.W / 1080)) { delSel(); return; }
      const sx = cur.x * p.W - rw * Math.sin(-a) * 0 + (rw * Math.cos(a) - rh * Math.sin(a)), sy = cur.y * p.H + (rw * Math.sin(a) + rh * Math.cos(a));
      if (Math.hypot(p.x - sx, p.y - sy) < 60 * (p.W / 1080)) { drag.current = { id: cur.id, mode: "scale", d0: Math.max(20, Math.hypot(p.x - cur.x * p.W, p.y - cur.y * p.H)), s0: cur.s }; cv.current.setPointerCapture(e.pointerId); return; } }
    const hit = [...items].reverse().find((i) => { const dx = p.x - i.x * p.W, dy = p.y - i.y * p.H; return Math.abs(dx) <= (i.r || 80) && Math.abs(dy) <= (i.type !== "st" ? (i.rh || 80) + 20 : i.r || 80); });
    if (hit) { setSel(hit.id); drag.current = { id: hit.id, dx: hit.x - p.x / p.W, dy: hit.y - p.y / p.H }; cv.current.setPointerCapture(e.pointerId); }
    else {
      setSel(null);
      // ลากที่ตัวรูป = ขยับรูปในช่อง
      const c = photoAt(o, photos.length, p.x, p.y); if (!c) return;
      if (c.win !== undefined) { setPi(c.i); const r = insetRect(o, photos[c.i].img, focus[c.i] || {}, c.win, p.W, p.H); drag.current = { mode: "win", n: c.win, i: c.i, p, d0: [r.dx, r.dy] }; cv.current.setPointerCapture(e.pointerId); return; }
      const im = photos[c.i].img, f = { x: 50, y: 50, z: 1, ...focus[c.i] }, k = Math.max(c.w / im.naturalWidth, c.h / im.naturalHeight) * f.z;
      setPi(c.i); drag.current = { mode: "photo", i: c.i, p, f, sx: im.naturalWidth * k - c.w, sy: im.naturalHeight * k - c.h }; cv.current.setPointerCapture(e.pointerId);
    }
  };
  const setF = (i, v) => setFocus((a) => photos.map((_, j) => ({ x: 50, y: 50, z: 1, ...a[j], ...(j === i ? v : {}) })));
  const move = (e) => { if (!drag.current) return; const p = pt(e), d = drag.current;
    if (d.mode === "win") {
      // ลากในช่องกลาง = ขยับรูปในช่อง (ใกล้แนวเดิมจะดูดให้เส้นตรงกัน)
      let dx = d.d0[0] + p.x - d.p.x; if (Math.abs(dx) < 14) dx = 0;
      const v = o.sw || SWAPS.same, put = (x, y) => ({ ...v, ins: v.ins.map((q, k) => (k === d.n ? [x / p.W, y / (p.H / 2)] : q)) });
      const r = insetRect({ ...o, sw: put(dx, d.d0[1] + p.y - d.p.y) }, photos[d.i].img, focus[d.i] || {}, d.n, p.W, p.H); set("sw", put(r.dx, r.dy)); return;
    }
    if (d.mode === "photo") { const go = (v, m, s) => (s > 1 ? Math.min(100, Math.max(0, v - (m / s) * 100)) : v); setF(d.i, { x: go(d.f.x, p.x - d.p.x, d.sx), y: go(d.f.y, p.y - d.p.y, d.sy) }); return; } if (d.mode === "scale") { const k = Math.hypot(p.x - items.find((i) => i.id === d.id).x * p.W, p.y - items.find((i) => i.id === d.id).y * p.H) / d.d0; setItems((a) => a.map((i) => (i.id === d.id ? { ...i, s: Math.round(Math.min(900, Math.max(30, d.s0 * k))) } : i))); return; } setItems((a) => a.map((i) => (i.id === d.id ? { ...i, x: Math.min(1, Math.max(0, p.x / p.W + d.dx)), y: Math.min(1, Math.max(0, p.y / p.H + d.dy)) } : i))); };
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
  const toLib = async () => {
    setBusy(true); setErr("");
    try { await onSave(await render(), fname()); toast(T("เก็บเข้าคลังรูปแล้ว")); } catch (x) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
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
      <input ref={stIn} type="file" accept="image/*" multiple hidden onChange={myStickers} />
      <input ref={fontFile} type="file" accept=".ttf,.otf,.woff,.woff2,font/*" hidden onChange={addMyFont} />
      <div className="sm-strip" data-lenis-prevent>
        {photos.map((x, i) => <button key={x.id} type="button" aria-label={T("เอารูปที่ {a} ออก", { a: i + 1 })} onClick={() => rmPhoto(i)}><img src={x.url} alt="" /><b>✕</b></button>)}
        <button type="button" className="add" onClick={() => (ask ? ask() : fileIn.current.click())} disabled={busy} aria-label={T("เพิ่มรูป")}>＋</button>
      </div>
      <p className="cp-note">{o.layout === "clear" ? T("โหมดนี้ไม่ใช้รูป ใส่ข้อความและสติกเกอร์ แล้วบันทึกเป็น PNG พื้นโปร่งใส เอาไปวางทับรูปอื่นในแอปอื่นได้") : photos.length ? T("เลย์เอาต์นี้ใช้ {a} รูป ถ้ามีรูปไม่ครบช่องจะวนใช้รูปเดิม แตะ ✕ เพื่อเอารูปออก", { a: lay.n }) : T("เลือกรูปของเรา เว็บจะจัดเป็นคอลลาจให้ ลากสติกเกอร์และข้อความย้ายได้ ทำทั้งหมดในเครื่องนี้ ไม่อัปโหลดรูป")}</p>
      {photos.length > 0 && <div className="cu-smart"><b>{T("✨ AI ช่วยแต่งรูป")}</b>
        {ai ? <span role="status">{ai}</span> : <><div className="cl-chips"><button type="button" className="on" onClick={aiGo} disabled={busy}>{back ? T("ลองแบบอื่น") : T("แต่งให้เลย")}</button>{back && <button type="button" onClick={() => { setPhotos(back.photos); setO(back.o); setItems(back.items); setFocus(back.focus); setSel(null); setBack(null); }}>{T("↩ เลิกทำ")}</button>}</div><small>{T("เลือกแบบ สี ลำดับรูป และสติกเกอร์ให้เข้ากับรูป ของที่วางเองไม่หาย")}</small></>}
      </div>}
      <div className="cl-tools" role="toolbar" aria-label={T("เครื่องมือจัดการชิ้นส่วน")}>
        <button type="button" className="del" onClick={delSel} disabled={!cur}>🗑 {T("ลบชิ้นที่เลือก")}</button>
        <button type="button" onClick={() => zoomSel(1.2)} disabled={!cur} aria-label={T("ขยาย")}>＋ {T("ขยาย")}</button>
        <button type="button" onClick={() => zoomSel(1 / 1.2)} disabled={!cur} aria-label={T("ย่อ")}>－ {T("ย่อ")}</button>
        <button type="button" onClick={dupSel} disabled={!cur}>⧉ {T("ทำซ้ำ")}</button>
        <button type="button" onClick={undoAdd} disabled={!items.length}>↶ {T("ลบชิ้นล่าสุด")}</button>
        <button type="button" onClick={clearAll} disabled={!items.length}>{clr ? T("กดอีกครั้งเพื่อยืนยัน") : T("ล้างทั้งหมด")} ({items.length})</button>
      </div>
      <div className="sm-main">
        <canvas ref={cv} className={"sm-cv cl-cv" + (o.layout === "clear" ? " clr" : "")} role="img" aria-label={T("ตัวอย่างคอลลาจ")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: "none" }} />
        <div className="sm-f">
          <div className="cl-chips">
            <button type="button" className={ed ? "on" : ""} onClick={() => setEd(!ed)}>{ed ? T("เสร็จ") : T("✎ จัดการตัวเลือก (ซ่อนที่ไม่ชอบ)")}</button>
            {ed && (hide.l.length + hide.p.length + hide.t.length > 0) && <button type="button" onClick={resetHide}>{T("นำกลับทั้งหมด")}</button>}
          </div>
          {ed && <p className="cp-note" style={{ margin: 0 }}>{T("แตะตัวเลือกเพื่อซ่อน (✕) หรือนำกลับ (＋)")}</p>}
          {!ed && <div className="cl-ex" role="group" aria-label={T("ตัวอย่างเลย์เอาต์")}>
            {vis("l", "swap") && <button type="button" className={o.layout === "swap" ? "on" : ""} onClick={() => setO((p) => ({ ...p, layout: "swap", size: "p34", sw: SWAPS.demo, grain: 0 }))}><img src={exSwap} alt="" /><small>{T("สลับช่องกลาง 2 รูป")}</small></button>}
            {vis("l", "bars") && <button type="button" className={o.layout === "bars" ? "on" : ""} onClick={() => setO((p) => ({ ...p, layout: "bars", size: "p34", grain: 0 }))}><img src={exBars} alt="" /><small>{T("3 แถบลอยบนภาพ")}</small></button>}
          </div>}
          <div className="cl-chips" role="group" aria-label={T("เลย์เอาต์")}>
            {LAYOUTS.filter((l) => (ed || (l.k !== "swap" && l.k !== "bars")) && (vis("l", l.k) || o.layout === l.k)).map((l) => <button key={l.k} type="button" className={(o.layout === l.k ? "on" : "") + (ed && hide.l.includes(l.k) ? " off" : "")} onClick={() => (ed ? flip("l", l.k, LAYOUTS.map((x) => x.k)) : set("layout", l.k))}>{ed ? (hide.l.includes(l.k) ? "＋ " : "✕ ") : ""}{T(l.t)}</button>)}
          </div>
          <div className="cl-chips" role="group" aria-label={T("สี")}>
            {PALETTES.filter((p) => vis("p", p.k) || o.pal === p.k).map((p) => <button key={p.k} type="button" className={"cl-sw" + (o.pal === p.k ? " on" : "") + (ed && hide.p.includes(p.k) ? " off" : "")} aria-label={T(p.t)} onClick={() => (ed ? flip("p", p.k, PALETTES.map((x) => x.k)) : set("pal", p.k))} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.ac} 50%)` }} />)}
          </div>
          <div className="cl-chips" role="group" aria-label={T("ขนาด")}>
            <button type="button" className={o.size === "story" ? "on" : ""} onClick={() => set("size", "story")}>{T("สตอรี่ 1080×1920")}</button>
            <button type="button" className={o.size === "p34" ? "on" : ""} onClick={() => set("size", "p34")}>{T("โพสต์ 3:4")}</button>
          </div>
          <label>{T("เกรนฟิล์ม")}<input type="range" min="0" max="100" value={o.grain} onChange={(e) => set("grain", +e.target.value)} /></label>
          <label>{T("สว่าง / มืด")}<input type="range" min="-40" max="40" value={o.bright} onChange={(e) => set("bright", +e.target.value)} /></label>
          {o.layout === "swap" && (() => { const v = o.sw || SWAPS.same, y = (n, c) => set("sw", { ...v, y: v.y.map((a, k) => (k === n ? c : a)) }); return (
            <fieldset><legend>{T("ช่องกลาง")}</legend>
              <div className="cl-chips"><button type="button" onClick={() => set("sw", SWAPS.demo)}>{T("เหมือนตัวอย่าง")}</button><button type="button" onClick={() => set("sw", SWAPS.same)}>{T("ตำแหน่งเดียวกัน (เส้นต่อกัน)")}</button></div>
              <p className="cp-note" style={{ margin: 0 }}>{T("ลากในช่องกลางเพื่อขยับเฉพาะรูปในช่อง ลากนอกช่องเพื่อขยับรูปใหญ่")}</p>
              <label>{T("ขนาดช่อง")}<input type="range" min="0.2" max="0.75" step="0.005" value={v.q} onChange={(e) => set("sw", { ...v, q: +e.target.value })} /></label>
              <label>{T("ช่องบน ขึ้น-ลง")}<input type="range" min="0.1" max="0.9" step="0.005" value={v.y[0]} onChange={(e) => y(0, +e.target.value)} /></label>
              <label>{T("ช่องล่าง ขึ้น-ลง")}<input type="range" min="0.1" max="0.9" step="0.005" value={v.y[1]} onChange={(e) => y(1, +e.target.value)} /></label>
            </fieldset>); })()}
          {photos.length > 0 && o.layout !== "clear" && (
            <fieldset><legend>{T("ปรับรูปที่ {a}", { a: Math.min(pi, photos.length - 1) + 1 })}</legend>
              <p className="cp-note" style={{ margin: 0 }}>{T("แตะรูปบนภาพตัวอย่างเพื่อเลือก แล้วลากขยับได้ ถ้าลากไม่ไปให้ซูมก่อน")}</p>
              <label>{T("ซูม")}<input type="range" min="1" max="3" step="0.05" value={(focus[pi] && focus[pi].z) || 1} onChange={(e) => setF(pi, { z: +e.target.value })} /></label>
              {photos.length > 1 && <button type="button" className="btn-pill sm" onClick={() => { setPhotos((a) => [...a.slice(1), a[0]]); setFocus((a) => [...a.slice(1), a[0]]); }}>{T("สลับตำแหน่งรูป")}</button>}
            </fieldset>
          )}
        </div>
      </div>
      <h4>{T("สติกเกอร์และข้อความ")}</h4>
      <div className="cl-stk" data-lenis-prevent>
        {STICKERS.map((s) => <button key={s.k} type="button" onClick={() => addSt(s.k)} aria-label={T(s.t)}><Pv kind={s.k} /></button>)}
        <button type="button" className="txt" onClick={addTx}>Aa<small>{T("ข้อความ")}</small></button>
        <button type="button" className="txt" onClick={() => addBlk("sb")}>🔍<small>{T("ช่องค้นหา")}</small></button>
        <button type="button" className="txt" onClick={() => addBlk("grid")}>▦<small>{T("กริดรูป 3×3")}</small></button>
        <button type="button" className="txt" onClick={() => addBlk("card")}>▭<small>{T("การ์ดสถานที่")}</small></button>
        <button type="button" className="txt" onClick={() => stIn.current.click()}>＋<small>{T("เพิ่มสติกเกอร์")}</small></button>
      </div>
      {mine.length > 0 && (
        <>
          <div className="cl-chips"><span className="cp-note" style={{ margin: 0 }}>{T("สติกเกอร์ของฉัน")}</span><button type="button" onClick={() => setMg(!mg)}>{mg ? T("เสร็จ") : T("จัดการ")}</button></div>
          <div className="cl-stk" data-lenis-prevent>
            {mine.map((m) => <div key={m.id} className="cl-my"><button type="button" onClick={() => useStk(m.id)} aria-label={m.name}>{stk[m.id] ? <img src={stk[m.id].__url} alt="" /> : "…"}</button>{mg && <b role="button" tabIndex={0} aria-label={T("ลบ")} onClick={() => rmStk(m.id)}>✕</b>}</div>)}
          </div>
        </>
      )}
      <h4>{T("แม่แบบตกแต่ง")}</h4>
      <div className="cl-chips">
        {PRESETS.filter((t) => vis("t", t.id)).map((t) => <button key={t.id} type="button" className={ed && hide.t.includes(t.id) ? "off" : ""} onClick={() => (ed ? flip("t", t.id, []) : applyTpl(t.state))}>{ed ? (hide.t.includes(t.id) ? "＋ " : "✕ ") : ""}{T(t.name)}</button>)}
        {tpls.map((t) => <span key={t.id} className="cl-tp"><button type="button" onClick={() => applyTpl(t.state)} translate="no">{t.name}</button><b role="button" tabIndex={0} aria-label={T("ลบ")} onClick={() => delTpl(t.id)}>✕</b></span>)}
      </div>
      <div className="cl-save"><input value={tname} onChange={(e) => setTname(e.target.value)} placeholder={T("ชื่อแม่แบบของฉัน")} aria-label={T("ชื่อแม่แบบของฉัน")} translate="no" /><button type="button" className="btn-pill sm" onClick={saveTpl}>{T("+ บันทึกแบบที่ตกแต่งอยู่")}</button></div>
      {cur && (
        <fieldset className="cl-sel"><legend>{cur.type === "tx" ? T("ข้อความที่เลือก") : cur.type === "st" ? T("สติกเกอร์ที่เลือก") : T("ชิ้นส่วนที่เลือก")}</legend>
          {cur.type === "sb" && <label>{T("ข้อความในช่องค้นหา")}<input value={cur.text} onChange={(e) => upd("text", e.target.value)} translate="no" /></label>}
          {cur.type === "card" && <><label>{T("ชื่อสถานที่")}<input value={cur.title} onChange={(e) => upd("title", e.target.value)} translate="no" /></label><label>{T("บรรทัดรอง (คะแนน · ประเภท)")}<input value={cur.sub} onChange={(e) => upd("sub", e.target.value)} translate="no" /></label><label>{T("ปุ่มเล็ก 4 ปุ่ม (คั่นด้วย ,)")}<input value={cur.chips} onChange={(e) => upd("chips", e.target.value)} translate="no" /></label></>}
          {cur.type === "grid" && (<>
            <label>{T("จำนวนคอลัมน์")}: {cur.cols || 3}<input type="range" min="1" max="6" value={cur.cols || 3} onChange={(e) => upd("cols", +e.target.value)} /></label>
            <label>{T("จำนวนแถว")}: {cur.rows || 3}<input type="range" min="1" max="6" value={cur.rows || 3} onChange={(e) => upd("rows", +e.target.value)} /></label>
            <label>{T("ระยะห่างช่อง")}<input type="range" min="0" max="8" step="0.5" value={cur.gap ?? 2} onChange={(e) => upd("gap", +e.target.value)} /></label>
            <label>{T("มุมมน")}<input type="range" min="0" max="100" value={cur.rad || 0} onChange={(e) => upd("rad", +e.target.value)} /></label>
            <label>{T("รูปทรงช่อง")}<select value={cur.asp || 1} onChange={(e) => upd("asp", +e.target.value)}><option value="1">{T("จัตุรัส")}</option><option value="0.75">{T("แนวตั้ง 3:4")}</option><option value="1.333">{T("แนวนอน 4:3")}</option><option value="0.5625">{T("แนวตั้ง 9:16")}</option></select></label>
            <label>{T("ซูมรูปในช่อง")}<input type="range" min="1" max="4" step="0.1" value={cur.zoom || 1} onChange={(e) => upd("zoom", +e.target.value)} /></label>
            <label className="ck"><input type="checkbox" checked={!!cur.frame} onChange={(e) => upd("frame", e.target.checked)} /> {T("กรอบขาวรอบกริด")}</label>
            <button type="button" className="btn-pill sm" onClick={() => upd("seed", (cur.seed || 0) + 1)}>{T("สลับลำดับรูป")}</button>
            <p className="cp-note">{T("ช่องกริดใช้รูปที่เลือกไว้ ถ้ามีรูปเดียวจะครอปเป็นหลายมุมให้ ปรับซูมเพื่อให้เห็นรูปมากขึ้นหรือน้อยลง")}</p></>)}
          {cur.type === "tx" && <label>{T("ข้อความ")}<textarea rows="2" value={cur.text} onChange={(e) => upd("text", e.target.value)} translate="no" /></label>}
          <label>{T("ขนาด")}<input type="range" min="30" max="900" value={cur.s} onChange={(e) => upd("s", +e.target.value)} /></label>
          <label>{T("หมุน")}<input type="range" min="-180" max="180" value={cur.rot} onChange={(e) => upd("rot", +e.target.value)} /></label>
          {(cur.type === "tx" || WHITE_LINE.includes(cur.kind)) && <label>{T("สี")}<input type="color" value={cur.color} onChange={(e) => upd("color", e.target.value)} /></label>}
          {cur.type === "tx" && <label>{T("ฟอนต์")}<select value={cur.font} onChange={(e) => upd("font", e.target.value)}><option value="prompt">{T("ฟอนต์หนาเรียบ (Prompt)")}</option><option value="web">{T("ฟอนต์ลายมือของเว็บ")}</option>{hasFont && <option value="mine">{T("ฟอนต์ของฉัน")}</option>}{fonts.map((f) => <option key={f.id} value={"my:" + f.id}>{f.name}</option>)}</select></label>}
          {cur.type === "tx" && <div className="cl-chips"><button type="button" onClick={() => fontFile.current.click()}>{T("+ เพิ่มฟอนต์")}</button>{fonts.map((f) => <span key={f.id} className="cl-tp"><span translate="no">{f.name}</span><b role="button" tabIndex={0} aria-label={T("ลบ")} onClick={() => rmMyFont(f.id)}>✕</b></span>)}</div>}
          {cur.type === "tx" && <label className="ck"><input type="checkbox" checked={!!cur.pill} onChange={(e) => setItems((a) => a.map((i) => (i.id === sel ? { ...i, pill: e.target.checked, color: e.target.checked && /^#f{3,6}$/i.test(i.color) ? "#222222" : i.color } : i)))} /> {T("กล่องพื้นขาวมน (บับเบิล)")}</label>}
          {cur.type === "tx" && <label className="ck"><input type="checkbox" checked={!!cur.stroke} onChange={(e) => upd("stroke", e.target.checked ? "#1c2a22" : "")} /> {T("ขอบตัวอักษรเข้ม")}</label>}
          <button type="button" className="btn-pill sm" onClick={delSel}>{T("ลบชิ้นนี้")}</button>
        </fieldset>
      )}
      <div className="cps-act sm-act">
        <button type="button" className="btn-ink" onClick={save} disabled={busy}>{T("บันทึกรูปนี้")}</button>
        {onSave && <button type="button" className="btn-pill" onClick={toLib} disabled={busy}>{T("เก็บเข้าคลังรูป")}</button>}
        {typeof navigator !== "undefined" && navigator.canShare && <button type="button" className="btn-pill" onClick={share} disabled={busy}>{T("แชร์ลงมือถือ")}</button>}
      </div>
      <p className="cp-note">{T("ตัดพื้นหลังรูป (สติกเกอร์ขอบขาว) และเอฟเฟกต์บิดภาพ ต้องใช้แอปอื่นช่วย แล้วนำรูปที่ได้มาใส่ที่นี่ได้")}</p>
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
}

// ตัวอย่างสติกเกอร์ปุ่มเล็ก
import { drawSticker } from "../lib/collage.js";
export function Pv({ kind }) {
  const r = useRef(null);
  useEffect(() => { const c = r.current; c.width = c.height = 96; const g = c.getContext("2d"); g.clearRect(0, 0, 96, 96); g.translate(48, 48); drawSticker(g, kind, 36, WHITE_LINE.includes(kind) ? "#1f6b55" : "#fff"); }, [kind]);
  return <canvas ref={r} width="96" height="96" />;
}
