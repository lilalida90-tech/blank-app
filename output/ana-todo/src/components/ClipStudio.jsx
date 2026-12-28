import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-700.css";
import "@fontsource/noto-serif-thai/thai-400.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import { S, save, toast, useStore } from "../lib/store.js";
import { uid, today } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { CATS, toQuery } from "../lib/cutwords.js";
import { allMedia, putMedia, delMedia, allowed, allow, revoke, makeMedia, loadImage, PROJ_KEY, MAX_MB } from "../lib/cutlib.js";
import { loadAI, readImage, rank, stopAI, dot, textVec } from "../lib/cutai.js";
import { RATIOS, LAYS, cells, total, at, drawFrame, capFont, exportClip } from "../lib/cutrender.js";
import { partners } from "../lib/cutpair.js";
import { PACK_ST, packs, packOf, packSt, packIds, packsUsing, clipIds, sigOf, putFile, getFile, delFile, delPackFiles } from "../lib/packs.js";
import { scan, best, frameAt, beats, toBeat } from "../lib/cutsmart.js";
import { Ask, PackForm, PackList } from "./Packs.jsx";
import SlideMaker from "./SlideMaker.jsx";
import Collage from "./Collage.jsx";
import Cutout from "./Cutout.jsx";

// ตัดต่อคลิป: คลังรูปในเครื่อง → AI จัดหมวด/หารูป → เรียงเป็นคลิป → บันทึก หรือส่งต่อ CapCut
const OPT = { look: "bold", lay: "", ratio: "9:16", fit: "fill", cap: "low", move: true, fade: true, sound: 1, music: 0.5, small: true };
const blank = () => ({ clips: [], o: { ...OPT }, script: "", mu: "", pack: "", saved: "" });
const rd = () => { try { const p = JSON.parse(localStorage.getItem(PROJ_KEY) || "{}"); return { clips: p.clips || [], o: { ...OPT, ...p.o }, script: p.script || "", mu: p.mu || "", pack: p.pack || "", saved: p.saved || "" }; } catch (e) { return blank(); } };
const r1 = (x) => Math.round(x * 10) / 10;
const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const mkClip = (m, text = "", dur) => ({ id: uid(), m: m.id, kind: m.kind, dur: r1(m.kind === "video" ? Math.max(0.5, Math.min(dur || 4, m.dur || 4)) : dur || 2.5), from: 0, text, over: "", opos: "tr" });
const readTime = (s) => Math.min(6, Math.max(2, s.replace(/\s/g, "").length / 13));
// เครื่องมือทั้งหมดใช้รูปจากคลังเดียวกัน
const TOOLS = [["cut", "ตัดคลิป", "🎬"], ["slide", "ทำสไลด์", "🖼️"], ["collage", "ตกแต่งรูป", "🎀"], ["cutout", "ตัดพื้นหลัง", "✂️"]];
const LAY_T = [["", "เต็มจอ"], ["swap", "สลับช่อง (2 รูป)"], ["strips", "ซ้อนแถบ (4 รูป)"]];
const MIX = ["", "swap", "", "strips"];
const LOOKS = [["bold", "ตัวหนา"], ["quote", "ข้อคิด (ไทย + อังกฤษ)"]];
// แบบข้อคิด: บรรทัดอังกฤษที่ตามหลังบรรทัดไทย = คำแปลของช่วงเดียวกัน (หรือคั่นด้วย | ก็ได้)
function parse(script, look) {
  const out = [];
  for (const l of script.split("\n").map((s) => s.trim()).filter(Boolean)) {
    if (look !== "quote") { out.push({ text: l, sub: "" }); continue; }
    const [a, ...b] = l.split("|").map((s) => s.trim()), last = out[out.length - 1];
    if (!/[ก-๙]/.test(l) && !b.length && last && /[ก-๙]/.test(last.text) && !last.sub) last.sub = l;
    else out.push({ text: a, sub: b.join(" ") });
  }
  return out;
}
const pinUrl = (q) => "https://www.pinterest.com/search/pins/?q=" + encodeURIComponent(q);
const MEMES = ["มีมแมว", "มีมเหนื่อย", "มีมตกใจ", "มีมร้องไห้", "มีมหัวเราะ", "มีมทำงาน"];
const down = (b, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };

export default function ClipStudio({ start = "lib", onStat }) {
  useStore();
  const [ok, setOk] = useState(allowed);
  const [media, setMedia] = useState([]);
  const [view, setView] = useState(start);
  const [sel, setSel] = useState([]);
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null); // { q, ids } | null
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ai, setAi] = useState("off"); // off | load | on
  const [mb, setMb] = useState(0);
  const [read, setRead] = useState(null); // { n, all }
  const [p, setP] = useState(rd);
  const [del, setDel] = useState("");
  const [want, setWant] = useState("");    // เครื่องมือที่กำลังรอรูปจากคลัง
  const [feed, setFeed] = useState({});    // { slide: { n, files } } · เปิดเครื่องมือแล้วคงไว้ สลับไปมางานไม่หาย
  const [form, setForm] = useState(null);  // ฟอร์มชุด { mode, id, ids, n }
  const [q2, setQ2] = useState(null);      // กล่องถามยืนยัน
  const [link, setLink] = useState("");    // กำลังแต่งชุดรูปล้วนจากคลัง
  const [music, setMusicF] = useState(null);
  const made = useRef(null);               // คลิปล่าสุดที่สร้าง { blob, ext, W, H, sig }
  const [undo, setUndo] = useState(null); // ช่วงที่เพิ่งเอาออก { c, n }
  const files = useRef(null), dir = useRef(null), stop = useRef(false), mref = useRef([]), alive = useRef(true);
  mref.current = media;
  const map = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const urls = useRef(new Map());
  const url = (m) => { if (!urls.current.has(m.id)) urls.current.set(m.id, URL.createObjectURL(m.thumb)); return urls.current.get(m.id); };

  useEffect(() => {
    alive.current = true;
    if (ok) allMedia().then((a) => alive.current && setMedia((a || []).sort((x, y) => y.added - x.added))).catch(() => setErr(T("เปิดคลังในเครื่องนี้ไม่ได้ ถ้าใช้โหมดไม่ระบุตัวตนให้เปิดแบบปกติ")));
    const u = urls.current;
    return () => { alive.current = false; stop.current = true; u.forEach((x) => URL.revokeObjectURL(x)); u.clear(); stopAI(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ok) try { localStorage.setItem(PROJ_KEY, JSON.stringify(p)); } catch (e) { /* เต็ม */ } }, [p, ok]);
  useEffect(() => { if (!del) return; const t = setTimeout(() => setDel(""), 4000); return () => clearTimeout(t); }, [del]);

  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 8000); return () => clearTimeout(t); }, [undo]);

  // ---------- ชุดคอนเทนต์ ----------
  // เพลงเก็บในเครื่อง เปิดใหม่แล้วยังอยู่
  useEffect(() => { if (ok && p.mu) getFile("draft:music").then((f) => alive.current && f && setMusicF(f)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setMusic = (f) => { setMusicF(f); setP((x) => ({ ...x, mu: f ? f.name + "|" + f.size : "" })); if (f) putFile("draft:music", f).catch(() => {}); else delFile("draft:music"); };
  const pack = packOf(p.pack), sig = sigOf(p), dirty = p.clips.length > 0 && (!pack || sig !== p.saved);
  const touch = (x) => { x.updated = Date.now(); save("content"); };
  const fail = (e) => setErr(e && e.name === "QuotaExceededError" ? T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน") : T("บันทึกชุดไม่สำเร็จ ลองอีกครั้ง"));
  const cover = async (x) => { const m = map.get(packIds(x)[0]); if (m) await putFile(x.id + ":cov", m.thumb); };
  // งานตัดปัจจุบัน → ชุด (ไฟล์อยู่ในเครื่อง ออนไลน์มีแค่ข้อมูล)
  const cutInto = async (x) => {
    x.pack.proj = JSON.parse(JSON.stringify({ clips, o: p.o, script: p.script, mu: p.mu })); x.pack.sig = sig;
    x.pack.m = [...new Set([...(x.pack.m || []), ...clipIds(clips)])];
    if (music) await putFile(x.id + ":music", music); else await delFile(x.id + ":music");
    if (made.current && made.current.sig === sig) await keepOut(x, made.current);
    await cover(x); touch(x); setP((o) => ({ ...o, pack: x.id, saved: sig }));
  };
  const keepOut = async (x, r) => { await putFile(x.id + ":out", r.blob); x.pack.out = { ext: r.ext, W: r.W, H: r.H, size: r.blob.size, sig: r.sig, at: Date.now() }; };
  const quickSave = async () => { try { await cutInto(pack); toast(T("บันทึกในชุด “{a}” แล้ว", { a: pack.text })); return true; } catch (e) { fail(e); return false; } };
  // สร้างคลิปแล้ว: เก็บเข้าชุดที่กำลังแต่งให้เลย
  const onMade = async (r) => { made.current = r; const x = packOf(p.pack); if (!x) return; try { await cutInto(x); if (x.pack.out && x.pack.out.sig !== r.sig) { await keepOut(x, r); touch(x); } toast(T("เก็บคลิปไว้ในชุด “{a}” แล้ว", { a: x.text })); } catch (e) { fail(e); } };
  const setSt = (x, k) => { x.status = PACK_ST.find((s) => s[0] === k)[2]; x.done = k === "posted"; };
  const saveForm = async (v) => {
    const f = form; setErr("");
    try {
      if (v.add) {
        const x = packOf(v.add); if (!x) return;
        if (f.mode === "cut") {
          const go2 = async () => { try { await cutInto(x); setForm(null); toast(T("บันทึกในชุด “{a}” แล้ว", { a: x.text })); } catch (e) { fail(e); } };
          if (x.pack.proj && x.id !== p.pack) { setForm(null); setQ2({ t: T("ชุดนี้มีงานตัดอยู่แล้ว"), d: T("งานตัดเดิมใน “{a}” จะถูกแทนที่ด้วยงานนี้ รูปในชุดยังอยู่", { a: x.text }), acts: [[T("แทนที่เลย"), go2, "btn-ink"]] }); return; }
          await go2(); return;
        }
        const add = f.ids.filter((i) => !packIds(x).includes(i)), cs = add.map((i) => map.get(i)).filter(Boolean).map((m) => mkClip(m));
        x.pack.m = [...(x.pack.m || []), ...f.ids.filter((i) => !(x.pack.m || []).includes(i))];
        if (x.pack.proj && cs.length) { const pr = { ...x.pack.proj, clips: [...x.pack.proj.clips, ...cs] }; x.pack.proj = JSON.parse(JSON.stringify(pr)); x.pack.sig = sigOf({ ...pr, o: { ...OPT, ...pr.o } }); if (p.pack === x.id) setP((o) => { const n = { ...o, clips: [...o.clips, ...cs] }; return { ...n, saved: dirty ? o.saved : sigOf(n) }; }); }
        await cover(x); touch(x); setSel([]); toast(T("เพิ่มเข้าชุด “{a}” แล้ว {b} ไฟล์", { a: x.text, b: add.length }));
      } else {
        let x = f.id && packOf(f.id);
        if (f.id && !x) return;
        if (!x) { x = { id: uid(), subs: [], text: "", time: "", tags: [], views: "", likes: "", comments: "", shares: "", link: "", pack: { m: f.ids || [], proj: null, out: null, sig: "" } }; S.content.items.push(x); }
        else if (v.m && v.m.length < (x.pack.m || []).length) {
          const gone = x.pack.m.filter((i) => !v.m.includes(i)); x.pack.m = v.m;
          if (x.pack.proj) { x.pack.proj.clips = x.pack.proj.clips.filter((c) => !gone.includes(c.m)).map((c) => ({ ...c, ex: (c.ex || []).map((i) => (gone.includes(i) ? c.m : i)), over: gone.includes(c.over) ? "" : c.over })); x.pack.sig = sigOf({ ...x.pack.proj, o: { ...OPT, ...x.pack.proj.o } }); }
        }
        Object.assign(x, { text: v.text, platform: v.platform, date: v.date, note: v.note }); setSt(x, v.st); if (v.st === "posted" && !x.date) x.date = today();
        if (f.mode === "cut") await cutInto(x); else { await cover(x); touch(x); }
        if (f.mode === "media") setSel([]);
        toast(T("บันทึกชุด “{a}” แล้ว", { a: x.text }));
      }
      setForm(null); if (f.then) f.then();
    } catch (e) { setForm(null); fail(e); }
  };
  // ก่อนแทนที่งานตัดที่ยังไม่บันทึก
  const guard = (f) => {
    if (!dirty) { f(); return; }
    setQ2({ t: T("งานตัดนี้ยังไม่ได้บันทึก"), d: T("ถ้าไปต่อ งานที่ตัดค้างไว้ {a} ช่วงจะถูกแทนที่", { a: clips.length }), acts: [[T("📦 บันทึกก่อน"), async () => { if (pack) { if (await quickSave()) f(); } else setForm({ mode: "cut", then: f }); }, "btn-ink"], [T("แทนที่เลย"), f]] });
  };
  const openCut = async (n) => { setErr(""); made.current = null; const f = n.mu && n.pack ? await getFile(n.pack + ":music") : null; if (f) putFile("draft:music", f).catch(() => {}); else delFile("draft:music"); setMusicF(f || null); const nx = { ...blank(), ...n, mu: f ? n.mu : "" }; if (nx.pack) nx.saved = nx.saved === "" ? sigOf(nx) : nx.saved; setP(nx); setUndo(null); setView("cut"); };
  const contPack = (x) => {
    if (p.pack === x.id && p.clips.length) { setView("cut"); return; } // แต่งชุดนี้ค้างอยู่แล้ว
    const here = packIds(x).filter((i) => map.has(i));
    if (!here.length) { setErr(T("รูปของชุดนี้ไม่ได้อยู่ในเครื่องนี้ เปิดในเครื่องที่สร้างชุด หรือนำเข้ารูปใหม่")); return; }
    if (x.pack.proj && x.pack.proj.clips.some((c) => map.has(c.m))) { const pr = JSON.parse(JSON.stringify(x.pack.proj)); guard(() => openCut({ clips: pr.clips, o: { ...OPT, ...pr.o }, script: pr.script || "", mu: pr.mu || "", pack: x.id })); return; }
    setErr(""); setWant(""); setCat(""); setFound(null); setLink(x.id); setSel(here); setView("lib");
  };
  const sendPack = async (x) => {
    setErr(""); let cap = false;
    if (x.note) try { await navigator.clipboard.writeText(x.note); cap = true; } catch (e) { /* คัดลอกเองจากปุ่มได้ */ }
    const b = x.pack.out ? await getFile(x.id + ":out") : null, ids = packIds(x).filter((i) => map.has(i));
    if (!b && !ids.length) { setErr(T("รูปของชุดนี้ไม่ได้อยู่ในเครื่องนี้ เปิดในเครื่องที่สร้างชุด หรือนำเข้ารูปใหม่")); return; }
    if (cap) toast(T("คัดลอกแคปชั่นไว้แล้ว วางในแอปได้เลย"));
    if (!b) { sendMedia(ids); return; }
    const f = new File([b], (x.text.replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim().slice(0, 40) || "clip") + "." + x.pack.out.ext, { type: b.type });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else down(f, f.name); } catch (e) { if (!e || e.name !== "AbortError") down(f, f.name); }
  };
  const act = async (k, x0) => {
    const x = packOf(x0.id); if (!x) return;
    if (k === "cont") contPack(x);
    if (k === "send") sendPack(x);
    if (k === "cap") { try { await navigator.clipboard.writeText(x.note || ""); toast(T("คัดลอกแคปชั่นแล้ว")); } catch (e) { setErr(T("คัดลอกไม่ได้ในหน้านี้")); } }
    if (k === "edit") setForm({ mode: "edit", id: x.id });
    if (k === "stat" && onStat) onStat(x.id);
    if (k === "posted") { setSt(x, "posted"); if (!x.date || x.date > today()) x.date = today(); if (!x.time && x.date === today()) x.time = new Date().toTimeString().slice(0, 5); touch(x); toast(T("ย้ายไป “ลงแล้ว” แล้ว ใส่ลิงก์กับยอดวิวได้เลย")); }
    if (k === "del") setQ2({ t: T("ลบชุด “{a}”?", { a: x.text }), d: T("ข้อมูลชุด งานตัด และคลิปที่เก็บในชุดจะหายไป รวมถึงลิงก์และยอดวิวในคลังของฉัน ส่วนรูปและวิดีโอในคลังรูปยังอยู่ครบ"), acts: [[T("ลบชุด"), async () => { S.content.items = S.content.items.filter((i) => i.id !== x.id); save("content"); await delPackFiles(x.id); setP((o) => (o.pack === x.id ? { ...o, pack: "", saved: "" } : o)); toast(T("ลบชุดแล้ว รูปในคลังยังอยู่")); }, "btn-pill danger"]] });
  };

  // ---------- AI ช่วยตัด ----------
  const [smart, setSmart] = useState("");
  const [back, setBack] = useState(null); // เลิกทำสิ่งที่ AI ตัดให้
  useEffect(() => { if (!back) return; const t = setTimeout(() => setBack(null), 20000); return () => clearTimeout(t); }, [back]);
  // เลือกจุดเริ่มที่ดีที่สุดของวิดีโอ ถ้าเปิด AI อยู่และมีข้อความ จะดูด้วยว่าภาพตรงกับข้อความแค่ไหน
  const bestFrom = async (m, dur, text) => {
    const r = await scan(m), c = best(r, dur, ai === "on" && text ? 4 : 1); if (!c.length) return 0;
    const v = c.length > 1 ? await textVec(text) : null; if (!v) return c[0].from;
    for (const x of c) { const e = await readImage(await frameAt(m, x.from + dur / 2)); x.s += dot(e.emb, v) * 12; }
    return c.sort((a, b) => b.s - a.s)[0].from;
  };
  const cutBest = async (cs) => { const out = []; let bad = 0; for (const [i, c] of cs.entries()) { const m = map.get(c.m); if (!m || m.kind !== "video") { out.push(c); continue; } setSmart(T("AI กำลังดูวิดีโอ {a}/{b}", { a: i + 1, b: cs.length })); try { const dur = Math.min(c.dur, m.dur); out.push({ ...c, dur: r1(dur), from: await bestFrom(m, dur, [c.text, c.sub].filter(Boolean).join(" ")) }); } catch (e) { bad++; out.push(c); } } return { out, bad }; };
  const doBeat = async (cs) => { setSmart(T("AI กำลังฟังจังหวะเพลง…")); const b = await beats(music); if (!b) return null; return { bpm: b.bpm, out: toBeat(cs, b, (c) => { const m = map.get(c.m); return m && m.kind === "video" ? Math.max(0.5, m.dur - (c.from || 0)) : 10; }) }; };
  const aiCut = async (k, i) => {
    setErr(""); const old = clips; let out = clips, msg = "";
    try {
      if (k === "best" || k === "all") { const r = await cutBest(out); out = r.out; if (r.bad) setErr(T("อ่านวิดีโอไม่ได้ {a} ช่วง เลยคงไว้ตามเดิม", { a: r.bad })); msg = T("AI เลือกช่วงเด็ดให้แล้ว"); }
      if (k === "split") {
        const c = clips[i], m = map.get(c.m); setSmart(T("AI กำลังดูวิดีโอ {a}/{b}", { a: 1, b: 1 }));
        const n = Math.min(6, Math.max(2, Math.floor(m.dur / 5))), dur = r1(Math.min(3, m.dur / n)), parts = best(await scan(m), dur, n).sort((a, b) => a.from - b.from);
        out = [...clips.slice(0, i), ...parts.map((x, j) => ({ ...mkClip(m, j ? "" : c.text, dur), from: x.from, sub: j ? "" : c.sub || "" })), ...clips.slice(i + 1)]; msg = T("แบ่งเป็นช่วงเด็ด {a} ช่วงแล้ว", { a: parts.length });
      }
      if (k === "beat" || (k === "all" && music)) { const r = await doBeat(out); if (r) { out = r.out; msg = k === "all" ? T("AI ตัดให้แล้ว ตรงจังหวะเพลงราว {a} BPM", { a: r.bpm }) : T("ตัดให้ตรงจังหวะแล้ว ราว {a} BPM", { a: r.bpm }); } else setErr(T("เพลงนี้จับจังหวะไม่ชัด ลองเพลงที่มีเสียงกลองหรือเบสชัดกว่านี้")); }
      if (out !== old) { setBack(old); setP((x) => ({ ...x, clips: out })); toast(msg); }
    } catch (e) { setErr(T("AI ตัดไม่สำเร็จ วิดีโอหรือเพลงนี้เปิดไม่ได้ในเบราว์เซอร์นี้")); }
    setSmart("");
  };

  const upd = (m) => setMedia((a) => a.map((x) => (x.id === m.id ? m : x)));
  const clips = p.clips.filter((c) => map.has(c.m));
  const setClips = (f) => setP((x) => ({ ...x, clips: typeof f === "function" ? f(x.clips.filter((c) => mref.current.some((m) => m.id === c.m))) : f }));

  const add = async (e) => {
    const fl = [...(e.target.files || [])].filter((f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)$/i.test(f.name)); e.target.value = "";
    if (!fl.length) return;
    setErr(""); let n = 0, bad = 0, big = 0, full = false;
    const have = new Set(mref.current.map((m) => m.fp)), fresh = [];
    for (const f of fl) {
      setBusy(T("กำลังนำเข้า {a}/{b}", { a: ++n, b: fl.length }));
      if (have.has([f.name, f.size, f.lastModified].join("|"))) continue;
      try { const m = await makeMedia(f); await putMedia(m); if (!alive.current) return; have.add(m.fp); fresh.push(m); setMedia((a) => [m, ...a]); }
      catch (x) { if (x && x.message === "big") big++; else if (x && x.name === "QuotaExceededError") { full = true; break; } else bad++; }
    }
    setBusy(""); setFound(null); setCat("");
    if (want) { const ids = fresh.filter((m) => want === "cut" || m.kind === "image").map((m) => m.id); setSel((s) => (want === "cutout" ? ids.slice(0, 1) : [...s, ...ids])); }
    const msg = [full && T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน"), big && T("ข้ามวิดีโอที่ใหญ่เกิน {a} MB {b} ไฟล์", { a: MAX_MB, b: big }), bad && T("เปิดไม่ได้ {a} ไฟล์ (เช่น HEIC หรือวิดีโอที่เบราว์เซอร์นี้ไม่รองรับ)", { a: bad })].filter(Boolean);
    if (msg.length) setErr(msg.join(" · "));
    if (ai === "on") readAll();
  };

  // ---------- AI ----------
  const reading = useRef(false);
  const readAll = useCallback(async () => {
    if (reading.current) return; reading.current = true; stop.current = false;
    let n = 0, fail = 0;
    const tried = new Set();
    for (;;) {
      const m = mref.current.find((x) => !x.emb && !tried.has(x.id));
      if (!m || stop.current || !alive.current) break;
      tried.add(m.id);
      setRead({ n, all: n + mref.current.filter((x) => !x.emb).length });
      try {
        const r = await readImage(m.thumb), now = mref.current.find((x) => x.id === m.id);
        if (now) { const y = { ...now, emb: r.emb, cat: now.lock ? now.cat : r.cat }; await putMedia(y); if (alive.current) { upd(y); mref.current = mref.current.map((x) => (x.id === y.id ? y : x)); } }
      } catch (e) { fail++; }
      n++;
    }
    reading.current = false;
    if (!alive.current) return;
    setRead(null);
    if (fail) setErr(T("AI อ่านไม่ได้ {a} รูป", { a: fail })); else if (n && !stop.current) toast(T("AI จัดหมวดแล้ว {a} รูป", { a: n }));
  }, []);
  const startAI = async () => {
    setErr(""); setAi("load"); setMb(0);
    try { await loadAI((x) => alive.current && setMb(x)); if (!alive.current) return; setAi("on"); readAll(); return true; }
    catch (e) { if (!alive.current) return; stopAI(); setAi("off"); setErr(T("โหลด AI ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่ ระหว่างนี้จัดหมวดและตัดต่อเองได้ตามปกติ")); return false; }
  };
  const search = async (word) => {
    const t = (word ?? q).trim(); if (!t) { setFound(null); return; }
    setErr(""); setCat("");
    const low = t.toLowerCase(), plain = media.filter((m) => m.name.toLowerCase().includes(low) || catName(m.cat).includes(t)).map((m) => m.id);
    if (ai !== "on") { setFound({ q: t, ids: plain }); if (!plain.length) setErr(T("ค้นจากสิ่งที่อยู่ในรูปต้องเปิด AI ก่อน ตอนนี้ค้นได้แค่ชื่อไฟล์และหมวด")); return; }
    setBusy(T("กำลังหารูป…"));
    try {
      const r = await rank(t, media);
      if (!r) { setFound({ q: t, ids: plain }); setErr(T("AI ยังไม่รู้จักคำนี้ ลองคำอื่นที่ใกล้กัน หรือพิมพ์ภาษาอังกฤษ")); }
      else setFound({ q: t, ids: [...new Set([...r.slice(0, 40).map((x) => x.m.id)])] });
    } catch (e) { setErr(T("ค้นหาไม่สำเร็จ ลองอีกครั้ง")); }
    setBusy("");
  };

  // ให้ AI เรียงคลิป: 1 บรรทัด = 1 ช่วง หารูปที่ตรงกับประโยค ไม่ใช้รูปซ้ำจนกว่าจะหมด
  const auto = () => guard(autoRun);
  const autoRun = async () => {
    const ls = parse(p.script, p.o.look);
    const pool = sel.length >= 2 ? sel.map((id) => map.get(id)).filter(Boolean) : media;
    if (!pool.length) { setErr(T("ยังไม่มีรูปในคลัง นำเข้ารูปก่อนนะ")); return; }
    setErr(""); setBusy(T("AI กำลังเรียงคลิป…"));
    try {
      let out = [], unsure = 0;
      if (!ls.length) {
        // ไม่มีบท: เรียงตามเวลาที่ถ่าย สลับจังหวะสั้นยาว
        const base = pool.slice().sort((a, b) => a.taken - b.taken).slice(0, 15);
        const used = new Set();
        for (const m of base) {
          if (used.has(m.id)) continue; used.add(m.id);
          const lay = p.o.lay === "mix" ? MIX[out.length % 4] : p.o.lay, ex = await partners(m, lay, base, used); ex.forEach((x) => used.add(x));
          out.push({ ...mkClip(m, "", lay ? 3 : [2.5, 1.8, 1.8, 2.2][out.length % 4]), lay, ex });
        }
      } else {
        const used = new Set();
        for (const { text: line, sub } of ls) {
          const list = ai === "on" ? await rank(line + " " + sub, pool) : null;
          let m = list && (list.find((x) => !used.has(x.m.id)) || list[0]);
          m = m && m.m;
          if (!m) { unsure++; const { hit } = toQuery(line + " " + sub); m = pool.find((x) => !used.has(x.id) && x.cat && hit.some((h) => catName(x.cat).includes(h))) || pool.find((x) => !used.has(x.id)) || pool[out.length % pool.length]; }
          used.add(m.id);
          const lay = p.o.lay === "mix" ? MIX[out.length % 4] : p.o.lay, ex = await partners(m, lay, pool, used); ex.forEach((x) => used.add(x));
          out.push({ ...mkClip(m, line, readTime(line) + (sub ? 1 : 0) + (lay ? 0.8 : 0)), sub, lay, ex });
        }
      }
      if (out.some((c) => c.kind === "video")) { out = (await cutBest(out)).out; setSmart(""); }
      setClips(out); setSel([]); setView("cut");
      toast(unsure ? T("เรียงให้แล้ว มี {a} ช่วงที่เลือกรูปแบบเดา กดเปลี่ยนรูปได้", { a: unsure }) : T("เรียงคลิปให้แล้ว แก้ต่อได้เลย"));
    } catch (e) { setErr(T("เรียงคลิปไม่สำเร็จ ลองอีกครั้ง")); }
    setBusy("");
  };

  const toCut = () => {
    const a = sel.map((id) => map.get(id)).filter(Boolean).map((m) => mkClip(m)), lk = packOf(link);
    if (lk && !lk.pack.proj) { guard(() => { setSel([]); setLink(""); openCut({ clips: a, pack: lk.id, saved: "-" }); }); return; } // ชุดรูปล้วน → เริ่มงานตัดของชุดนั้น
    setLink(""); setClips((c) => [...c, ...a]); setSel([]); setWant(""); setView("cut"); };
  // ส่งรูปที่เลือกไปเครื่องมืออื่น
  const send = (k, ids = sel) => {
    if (k === "cut") { toCut(); return; }
    const all = ids.map((id) => map.get(id)).filter(Boolean), im = all.filter((m) => m.kind === "image").slice(0, k === "cutout" ? 1 : 20);
    if (!im.length) { setErr(T("หน้านี้ใช้ได้เฉพาะรูป ยังใช้วิดีโอไม่ได้")); return; }
    if (all.some((m) => m.kind === "video")) toast(T("ข้ามวิดีโอให้แล้ว หน้านี้ใช้ได้เฉพาะรูป"));
    setErr(""); setFeed((f) => ({ ...f, [k]: { n: (f[k] ? f[k].n : 0) + 1, files: im.map((m) => new File([m.blob], m.name, { type: m.blob.type })) } }));
    setSel([]); setWant(""); setLink(""); setView(k);
  };
  const ask = (k) => { setLink(""); setSel([]); setErr(""); setWant(k); setView("lib"); };
  const go = (k) => { setWant(""); setErr(""); if (want || link) setSel([]); setLink(""); if (k !== "lib" && k !== "cut" && k !== "sets") setFeed((f) => (f[k] ? f : { ...f, [k]: { n: 0, files: [] } })); setView(k); };
  const keepBlob = async (b, name) => { const m = await makeMedia(new File([b], name, { type: b.type, lastModified: Date.now() })); await putMedia(m); setMedia((a) => [m, ...a]); };
  const setCatOf = async (k) => { for (const id of sel) { const m = map.get(id); if (m) { const y = { ...m, cat: k, lock: true }; await putMedia(y); upd(y); } } toast(T("ย้ายหมวดแล้ว")); setSel([]); };
  const remove = async () => {
    const use = packsUsing(sel);
    if (use.length) { setQ2({ t: T("รูปที่เลือกอยู่ในชุดที่ยังไม่ลง"), d: T("ถ้าลบ รูปจะหายจากชุดเหล่านี้ด้วย (ต้นฉบับในโทรศัพท์ยังอยู่)"), names: use.map((x) => x.text), acts: [[T("ลบเลย"), removeNow, "btn-pill danger"]] }); return; }
    if (del !== "sel") { setDel("sel"); return; } removeNow();
  };
  const removeNow = async () => { setDel(""); for (const id of sel) await delMedia(id); setMedia((a) => a.filter((m) => !sel.includes(m.id))); setSel([]); };
  const wipe = async () => {
    const use = packs().filter((x) => packSt(x) !== "posted");
    if (use.length) { setQ2({ t: T("มีชุดที่ยังไม่ลง {a} ชุด", { a: use.length }), d: T("ถ้าลบทั้งหมด รูป วิดีโอ และคลิปในชุดเหล่านี้จะหายจากเว็บ เหลือแค่ชื่อกับแคปชั่น (ต้นฉบับในโทรศัพท์ยังอยู่)"), names: use.map((x) => x.text), acts: [[T("ลบทั้งหมด"), wipeNow, "btn-pill danger"]] }); return; }
    if (del !== "all") { setDel("all"); return; } wipeNow();
  };
  const wipeNow = async () => { setDel(""); stop.current = true; stopAI(); setAi("off"); await revoke(); setMedia([]); setSel([]); setFound(null); setP(blank()); setMusicF(null); setFeed({}); setWant(""); setOk(false); toast(T("ลบรูปในเว็บและถอนการอนุญาตแล้ว รูปในเครื่องยังอยู่ครบ")); };
  const sendMedia = async (ids) => {
    setErr("");
    const fs = ids.map((id) => map.get(id)).filter(Boolean).map((m, i) => new File([m.blob], String(i + 1).padStart(2, "0") + "-" + (m.name.replace(/\.[^.]+$/, "") || "media").slice(0, 40) + (m.kind === "video" ? (m.name.match(/\.[^.]+$/) || [".mp4"])[0] : m.blob.type === "image/jpeg" ? ".jpg" : "." + m.blob.type.split("/")[1]), { type: m.blob.type || "video/mp4" }));
    if (navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs }); return; } catch (x) { if (x && x.name === "AbortError") return; } }
    fs.forEach((f) => down(f, f.name)); toast(T("เครื่องนี้แชร์ตรงไม่ได้ เลยบันทึกไฟล์เรียงเลขไว้ให้ เปิด CapCut แล้วเลือกได้เลย"));
  };

  if (!ok) return (
    <div className="sm-empty cu-ask">
      <h3>{T("ขออนุญาตใช้รูปภาพและวิดีโอ")}</h3>
      <ul>
        <li>{T("เว็บเห็นเฉพาะรูปและวิดีโอที่คุณกดเลือกเอง เปิดดูทั้งเครื่องเองไม่ได้")}</li>
        <li>{T("รูปเก็บและตัดต่อในเครื่องนี้เท่านั้น ไม่ส่งขึ้นออนไลน์")}</li>
        <li>{T("ถอนการอนุญาตและลบออกจากเว็บได้ทุกเมื่อ รูปต้นฉบับในเครื่องไม่หาย")}</li>
      </ul>
      <button type="button" className="btn-ink" onClick={() => { allow(); setOk(true); }}>{T("อนุญาต")}</button>
    </div>
  );

  const counts = {}; media.forEach((m) => { counts[m.cat] = (counts[m.cat] || 0) + 1; });
  const shown = found ? found.ids.map((id) => map.get(id)).filter(Boolean) : cat ? media.filter((m) => (cat === "-" ? !m.cat : m.cat === cat)) : media;
  const left = media.filter((m) => !m.emb).length;
  const importBtn = <button type="button" className="btn-ink" disabled={!!busy} onClick={() => files.current.click()}>{T("+ เลือกรูป/วิดีโอ")}</button>;
  const aiBox = (
    <div className="cu-ai" role="status">
      {ai === "off" && <><span>{T("เปิด AI ให้จัดหมวดและหารูปจากสิ่งที่อยู่ในรูป โหลดครั้งแรกราว 165 MB แนะนำใช้ Wi-Fi")}</span><button type="button" className="btn-pill sm" onClick={startAI}>{T("✨ เปิด AI")}</button></>}
      {ai === "load" && <span>{T("กำลังโหลด AI… {a} MB", { a: Math.round(mb) })}</span>}
      {ai === "on" && (read ? <><span>{T("AI อ่านรูปแล้ว {a} จาก {b}", { a: read.n, b: read.all })}</span><button type="button" className="btn-pill sm" onClick={() => { stop.current = true; }}>{T("หยุดก่อน")}</button></> : <><span>{left ? T("เหลือ {a} รูปที่ AI ยังไม่ได้อ่าน", { a: left }) : T("AI พร้อมใช้ อ่านครบทุกรูปแล้ว")}</span>{left > 0 && <button type="button" className="btn-pill sm" onClick={readAll}>{T("อ่านต่อ")}</button>}</>)}
    </div>
  );

  return (
    <div className="sm cu">
      <input ref={files} type="file" accept="image/*,video/*" multiple hidden onChange={add} data-cut="files" />
      <input ref={dir} type="file" webkitdirectory="" multiple hidden onChange={add} />
      <div className="cl-chips cu-views" role="group" aria-label={T("ตัดต่อคลิป")}>
        <button type="button" className={view === "lib" ? "on" : ""} aria-pressed={view === "lib"} onClick={() => go("lib")}>📁 {T("คลังรูป")} ({media.length})</button>
        <button type="button" className={view === "sets" ? "on" : ""} aria-pressed={view === "sets"} onClick={() => go("sets")}>📦 {T("ชุด")}{packs().length ? " (" + packs().length + ")" : ""}</button>
        {TOOLS.map(([k, l, ic]) => <button key={k} type="button" className={view === k ? "on" : ""} aria-pressed={view === k} onClick={() => go(k)}>{ic} {T(l)}{k === "cut" && clips.length ? " (" + clips.length + ")" : ""}</button>)}
      </div>
      {busy && <p className="cu-busy" role="status">{busy}</p>}
      {err && <p className="cps-err" role="alert">{err}</p>}

      {view === "sets" && <PackList {...{ map, url, act }} />}

      {view === "lib" && (
        <>
          {packOf(link) && <p className="cu-undo" role="status"><span>📦 {T("เลือกรูปในชุด “{a}” ให้แล้ว เลือกด้านล่างว่าจะเอาไปทำอะไร", { a: packOf(link).text })}</span><button type="button" className="btn-pill sm" onClick={() => go("sets")}>{T("กลับ")}</button></p>}
          {want && <p className="cu-undo" role="status"><span>{want === "cutout" ? T("แตะรูปที่จะตัดพื้นหลัง 1 รูป") : T("แตะเลือกรูปสำหรับ “{a}”", { a: T(TOOLS.find((x) => x[0] === want)[1]) })}</span><button type="button" className="btn-pill sm" onClick={() => go(want)}>{T("กลับ")}</button></p>}
          <form className="cp-link" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <input value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setFound(null); }} placeholder={T("หารูป เช่น ขวดน้ำในห้อง")} aria-label={T("หารูป")} />
            <button type="submit" className="btn-pill sm" disabled={!!busy}>{T("📱 ในคลัง")}</button>
            <a className="btn-pill sm" href={pinUrl(q.trim() || "มีมตลก")} target="_blank" rel="noopener noreferrer">📌 Pinterest</a>
          </form>
          <details className="cu-pin">
            <summary>{T("หามีมใน Pinterest")}</summary>
            <div className="cl-chips">{MEMES.map((k) => <a key={k} className="btn-pill sm" href={pinUrl(k)} target="_blank" rel="noopener noreferrer">{T(k)}</a>)}</div>
            <p className="cp-note">{T("เปิดรูปที่ชอบ กดบันทึกลงเครื่อง แล้วกลับมากด “+ เลือกรูป/วิดีโอ” เพื่อใช้ในคลิป รูปใน Pinterest มีเจ้าของ เช็กก่อนใช้ในงานขายหรือโฆษณา")}</p>
          </details>
          <div className="cps-act cu-imp">{importBtn}<button type="button" className="btn-pill cu-desk" disabled={!!busy} onClick={() => dir.current.click()}>{T("เลือกทั้งโฟลเดอร์")}</button></div>
          {media.length > 0 && aiBox}
          {media.length > 0 && !found && (
            <div className="cp-filter cu-cats">
              <button type="button" className={!cat ? "on" : ""} onClick={() => setCat("")}>{T("ทั้งหมด")} {media.length}</button>
              {CATS.filter((c) => counts[c[0]]).map(([k, l, ic]) => <button key={k} type="button" className={cat === k ? "on" : ""} onClick={() => setCat(k)}>{ic} {T(l)} {counts[k]}</button>)}
              {counts[""] > 0 && counts[""] < media.length && <button type="button" className={cat === "-" ? "on" : ""} onClick={() => setCat("-")}>{T("ยังไม่จัดหมวด")} {counts[""]}</button>}
            </div>
          )}
          {found && <p className="cu-found"><span>{T("รูปที่ใกล้กับ “{a}” ที่สุด เรียงจากบน", { a: found.q })}</span><button type="button" className="btn-pill sm" onClick={() => { setFound(null); setQ(""); setErr(""); }}>{T("ล้างการค้นหา")}</button></p>}
          {media.length ? (
            <div className="cu-grid">
              {shown.map((m) => { const i = sel.indexOf(m.id); return (
                <button key={m.id} type="button" className={i >= 0 ? "on" : ""} aria-pressed={i >= 0} aria-label={m.name} onClick={() => (want === "cutout" ? send("cutout", [m.id]) : setSel((s) => (i >= 0 ? s.filter((x) => x !== m.id) : [...s, m.id])))}>
                  <img src={url(m)} alt="" loading="lazy" />{m.kind === "video" && <em>▶ {fmt(m.dur)}</em>}{i >= 0 && <b>{i + 1}</b>}
                </button>); })}
            </div>
          ) : <p className="cp-note">{T("เลือกรูปหรือวิดีโอได้ทีละหลายไฟล์ แล้วค่อยแตะเลือกตามลำดับที่อยากให้อยู่ในคลิป")}</p>}
          {sel.length > 0 && (
            <div className="cu-bar">
              {want ? <button type="button" className="btn-ink" onClick={() => send(want)}>{T("ใช้ {a} รูปนี้", { a: sel.length })}</button> : (
                <div className="cu-to" role="group" aria-label={T("เอารูปที่เลือกไปทำ")}><span>{T("เลือกแล้ว {a} เอาไปทำ", { a: sel.length })}</span>{TOOLS.map(([k, l, ic]) => <button key={k} type="button" disabled={k === "cutout" && sel.length !== 1} onClick={() => send(k)}>{ic}<br />{T(l)}</button>)}</div>
              )}
              {!want && <>
              {!link && <button type="button" className="btn-ink pk-save" onClick={() => setForm({ mode: "media", ids: sel, n: sel.length })}>{T("📦 บันทึกเป็นชุด")}</button>}
              <button type="button" className="btn-pill sm" onClick={() => sendMedia(sel)}>{T("ส่งไป CapCut")}</button>
              <select value="" onChange={(e) => setCatOf(e.target.value)} aria-label={T("ย้ายหมวด")}><option value="" disabled>{T("ย้ายหมวด")}</option>{CATS.map(([k, l, ic]) => <option key={k} value={k}>{ic} {T(l)}</option>)}</select>
              <button type="button" className="btn-pill sm" onClick={remove}>{del === "sel" ? T("กดอีกครั้งเพื่อยืนยัน") : T("ลบจากเว็บ")}</button>
              </>}
              <button type="button" className="btn-pill sm" onClick={() => { setSel([]); setLink(""); }}>{T("ยกเลิก")}</button>
            </div>
          )}
          <button type="button" className="cu-wipe" onClick={wipe}>{del === "all" ? T("กดอีกครั้งเพื่อยืนยัน") : T("ลบรูปทั้งหมดในเว็บและถอนการอนุญาต")}</button>
        </>
      )}

      {view === "cut" && (
        <>
          {p.clips.length > 0 && (
            <div className="pk-now" role="status">
              <span>{pack ? <>📦 <b translate="no">{pack.text}</b> · {dirty ? T("มีที่ยังไม่บันทึก") : T("บันทึกแล้ว")}</> : T("งานนี้ยังไม่อยู่ในชุด")}</span>
              {pack ? <button type="button" className={dirty ? "btn-ink" : "btn-pill sm"} disabled={!dirty} onClick={quickSave}>{T("💾 บันทึก")}</button> : <button type="button" className="btn-ink" onClick={() => setForm({ mode: "cut" })}>{T("📦 บันทึกเป็นชุด")}</button>}
              {pack && <button type="button" className="btn-pill sm" onClick={() => setForm({ mode: "cut" })}>{T("บันทึกเป็นชุดใหม่")}</button>}
              <button type="button" className="btn-pill sm" onClick={() => guard(() => openCut({}))}>{T("＋ เริ่มคลิปใหม่")}</button>
            </div>
          )}
          {clips.length > 0 && (
            <div className="cu-smart">
              <b>{T("✨ AI ช่วยตัด")}</b>
              {smart ? <span role="status">{smart}</span> : <>
                <div className="cl-chips">
                  <button type="button" className="on" onClick={() => aiCut("all")} disabled={!music && !clips.some((c) => c.kind === "video")}>{T("ตัดให้เลย")}</button>
                  <button type="button" onClick={() => aiCut("best")} disabled={!clips.some((c) => c.kind === "video")}>{T("หาช่วงเด็ดในวิดีโอ")}</button>
                  <button type="button" onClick={() => aiCut("beat")} disabled={!music}>{T("ตัดตามจังหวะเพลง")}</button>
                </div>
                <small>{!music && !clips.some((c) => c.kind === "video") ? T("ใส่วิดีโอหรือเพลงก่อน แล้ว AI จะช่วยตัดให้") : !music ? T("ใส่เพลงด้านล่างก่อน ถ้าอยากให้ตัดตามจังหวะ") : T("เลือกช่วงที่ภาพคม ไม่สั่น แสงพอดี และให้จุดตัดตรงจังหวะเพลง")}</small>
              </>}
              {back && !smart && <button type="button" className="btn-pill sm" onClick={() => { setP((x) => ({ ...x, clips: back })); setBack(null); }}>{T("↩ เลิกทำที่ AI ตัด")}</button>}
            </div>
          )}
          <details className="cu-auto" open={!clips.length}>
            <summary>{T("✨ ให้ AI เรียงคลิปให้")}</summary>
            <textarea rows="4" value={p.script} onChange={(e) => setP((x) => ({ ...x, script: e.target.value }))} placeholder={T("พิมพ์บททีละบรรทัด 1 บรรทัด = 1 ช่วง\nเช้านี้ออกไปวิ่งที่ทะเล\nกลับมากินข้าวกับไข่")} aria-label={T("บทของคลิป")} />
            <div className="cl-chips" role="group" aria-label={T("แบบข้อความ")}>{LOOKS.map(([k, l]) => <button key={k} type="button" className={p.o.look === k ? "on" : ""} aria-pressed={p.o.look === k} onClick={() => setP((x) => ({ ...x, o: { ...x.o, look: k } }))}>{T(l)}</button>)}</div>
            <div className="cl-chips" role="group" aria-label={T("จัดวางรูป")}>{[...LAY_T, ["mix", "ผสมให้"]].map(([k, l]) => <button key={k} type="button" className={p.o.lay === k ? "on" : ""} aria-pressed={p.o.lay === k} onClick={() => setP((x) => ({ ...x, o: { ...x.o, lay: k } }))}>{T(l)}</button>)}</div>
            {p.o.look === "quote" && <p className="cp-note">{T("พิมพ์ภาษาไทย 1 บรรทัด แล้วใส่คำแปลอังกฤษบรรทัดถัดไป ไม่ใส่คำแปลก็ได้")}</p>}
            {ai !== "on" && aiBox}
            <div className="cps-act"><button type="button" className="btn-ink" onClick={auto} disabled={!!busy || ai === "load"}>{clips.length ? T("เรียงใหม่ (แทนที่ของเดิม)") : T("เรียงคลิป")}</button></div>
            <p className="cp-note">{T("AI หารูปที่ตรงกับแต่ละบรรทัด ใส่ข้อความและตั้งเวลาให้ ถ้าไม่พิมพ์บทจะเรียงตามเวลาที่ถ่าย")}</p>
          </details>
          {undo && <p className="cu-undo" role="status"><span>{T("เอาช่วงที่ {a} ออกแล้ว", { a: undo.n + 1 })}</span><button type="button" className="btn-pill sm" onClick={() => { setClips((a) => [...a.slice(0, undo.n), undo.c, ...a.slice(undo.n)]); setUndo(null); }}>{T("เลิกทำ")}</button></p>}
          {clips.length ? <Cutter key="c" {...{ clips, setClips, map, media, url, o: p.o, setO: (k, v) => setP((x) => ({ ...x, o: { ...x.o, [k]: v } })), sendMedia, setErr, music, setMusic, sig, onMade, onSplit: (n) => aiCut("split", n), busy: !!smart, onKeep: pack ? null : () => setForm({ mode: "cut" }), onDrop: setUndo, onAdd: () => ask("cut") }} />
            : <p className="cp-note">{T("หรือไปที่ “คลังรูป” แตะเลือกรูปตามลำดับ แล้วกด “ตัดคลิป”")}</p>}
        </>
      )}

      {form && <PackForm key={form.mode + (form.id || "")} f={form} {...{ map, url }} onSave={saveForm} onClose={() => setForm(null)} />}
      {q2 && <Ask q={q2} onClose={() => setQ2(null)} />}
      {feed.slide && <div hidden={view !== "slide"}><SlideMaker feed={feed.slide} ask={() => ask("slide")} onSave={keepBlob} /></div>}
      {feed.collage && <div hidden={view !== "collage"}><Collage feed={feed.collage} ask={() => ask("collage")} onSave={keepBlob} show={view === "collage"} /></div>}
      {feed.cutout && <div hidden={view !== "cutout"}><Cutout feed={feed.cutout} ask={() => ask("cutout")} onSave={keepBlob} onGo={go} show={view === "cutout"} /></div>}
    </div>
  );
}
const catName = (k) => (CATS.find((c) => c[0] === k) || ["", ""])[1];

function Cutter({ clips, setClips, map, media, url, o, setO, sendMedia, setErr, onAdd, onDrop, music, setMusic, sig, onMade, onSplit, busy, onKeep }) {
  const [cur, setCur] = useState(0);
  const [play, setPlay] = useState(false);
  const [t, setT] = useState(0);
  const [pick, setPick] = useState(""); // "" | swap | over
  const [ex, setEx] = useState(null);
  const [res, setRes] = useState(null);
  const [cell, setCell] = useState(0);
  const cv = useRef(null), imgs = useRef(new Map()), vids = useRef(new Map()), ti = useRef(0), prev = useRef(null), ab = useRef(null), au = useRef(null), mus = useRef(null);
  const live = useRef({}); live.current = { clips, o };
  const i = Math.min(cur, clips.length - 1), c = clips[i], len = total(clips);
  const [W0, H0] = RATIOS[o.ratio], W = W0 / 2, H = H0 / 2;
  const set = (v) => { setClips((a) => a.map((x, n) => (n === i ? { ...x, ...v } : x))); setRes(null); };
  const opt = (k, v) => { setO(k, v); setRes(null); };

  const getImage = async (id) => { if (!imgs.current.has(id)) { const m = map.get(id); if (!m) return null; imgs.current.set(id, await loadImage(m.kind === "video" ? m.thumb : m.blob)); } return imgs.current.get(id); };
  const getVideo = (id) => { if (!vids.current.has(id)) { const m = map.get(id); if (!m) return null; const v = document.createElement("video"); v.src = URL.createObjectURL(m.blob); v.playsInline = true; v.preload = "auto"; vids.current.set(id, v); } return vids.current.get(id); };
  useEffect(() => { const v = vids.current; return () => { v.forEach((x) => { x.pause(); URL.revokeObjectURL(x.src); }); v.clear(); if (ab.current) ab.current.abort(); }; }, []);
  useEffect(() => { const a = au.current; if (a) a.volume = o.music; }, [o.music, music]);
  const mUrl = useMemo(() => (music ? URL.createObjectURL(music) : ""), [music]);
  useEffect(() => () => { if (mUrl) URL.revokeObjectURL(mUrl); }, [mUrl]);
  const rUrl = useMemo(() => (res ? URL.createObjectURL(res.blob) : ""), [res]);
  useEffect(() => () => { if (rUrl) URL.revokeObjectURL(rUrl); }, [rUrl]);

  const paint = (time, playing) => {
    const { clips: cs, o: op } = live.current, k = at(cs, time), cx = cv.current; if (!k || !cx) return null;
    const cl = cs[k.i];
    const srcs = cells(cl).map((id0) => {
      const id = map.has(id0) ? id0 : cl.m, v = map.get(id).kind === "video" ? getVideo(id) : null, src = v && v.readyState >= 2 ? v : imgs.current.get(id);
      if (!src) getImage(id).then(() => { if (!playing && cv.current) paint(ti.current, false); }).catch(() => {});
      return src;
    });
    if (cl.over && !imgs.current.has(cl.over)) getImage(cl.over).then(() => { if (!playing && cv.current) paint(ti.current, false); }).catch(() => {});
    drawFrame(cx.getContext("2d"), cx.width, cx.height, { srcs, still: !playing, over: cl.over && imgs.current.get(cl.over), c: cl, l: k.l, o: op, prev: playing ? prev.current : null });
    return k;
  };
  // หยุดอยู่: วาดช่วงที่เลือก
  useEffect(() => {
    if (play) return; let dead = false;
    const time = clips.slice(0, i).reduce((s, x) => s + x.dur, 0) + 0.01; ti.current = time; setT(time);
    const vs = c ? cells(c).filter((id) => map.has(id) && map.get(id).kind === "video").map((id) => [getVideo(id), id === c.m ? c.from || 0 : 0]) : [];
    const go = () => { if (!dead) paint(time, false); };
    vs.forEach(([v, from]) => { v.addEventListener("seeked", go); v.addEventListener("loadeddata", go); v.pause(); v.currentTime = from + 0.01; });
    capFont(c && c.text + (c.sub || "")).then(go); go();
    return () => { dead = true; vs.forEach(([v]) => { v.removeEventListener("seeked", go); v.removeEventListener("loadeddata", go); }); };
  }, [clips, i, o, play, W, H]); // eslint-disable-line react-hooks/exhaustive-deps
  // เล่น
  useEffect(() => {
    if (!play) return;
    let id = 0, last = performance.now(), on = -1, shown = 0;
    clips.forEach((x) => { cells(x).forEach((id) => getImage(id).catch(() => {})); if (x.over) getImage(x.over).catch(() => {}); });
    prev.current = null; if (au.current) { au.current.currentTime = ti.current % (au.current.duration || 1e9); au.current.play().catch(() => {}); }
    const loop = (now) => {
      ti.current += Math.min(0.1, (now - last) / 1000); last = now;
      const cs = live.current.clips;
      if (ti.current >= total(cs)) { ti.current = 0; setCur(0); setPlay(false); return; }
      const k = at(cs, ti.current);
      if (k.i !== on) {
        if (on >= 0) { const b = document.createElement("canvas"); b.width = cv.current.width; b.height = cv.current.height; b.getContext("2d").drawImage(cv.current, 0, 0); prev.current = b; }
        vids.current.forEach((v) => v.pause());
        const cl = cs[k.i];
        for (const id of new Set(cells(cl))) { if (!map.has(id) || map.get(id).kind !== "video") continue; const v = getVideo(id), main = id === cl.m; v.muted = !main; v.volume = live.current.o.sound; v.currentTime = (main ? cl.from || 0 : 0) + k.l; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
        on = k.i; setCur(on);
      }
      paint(ti.current, true);
      if (now - shown > 200) { shown = now; setT(ti.current); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const vs = vids.current, a = au.current;
    return () => { cancelAnimationFrame(id); vs.forEach((v) => v.pause()); if (a) a.pause(); };
  }, [play]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (d) => { const j = i + d; if (j < 0 || j >= clips.length) return; setClips((a) => { const b = a.slice(); [b[i], b[j]] = [b[j], b[i]]; return b; }); setCur(j); setRes(null); };
  const drop = (n) => { setPlay(false); setPick(""); setCell(0); onDrop({ c: clips[n], n }); setClips((a) => a.filter((_, k) => k !== n)); setCur(n < i || (n === i && n === clips.length - 1) ? Math.max(0, i - 1) : i); setRes(null); };
  const ci = Math.min(cell, LAYS[c.lay || ""] - 1), pos = { x: 0.5, y: 0.5, z: 1, ...(c.pos || {})[ci] };
  const setPos = (v) => set({ pos: { ...c.pos, [ci]: { ...pos, ...v } } });
  const setLay = async (k) => { const have = (c.ex || []).filter((id) => map.has(id)).slice(0, LAYS[k] - 1), more = have.length < LAYS[k] - 1 ? await partners(map.get(c.m), k, media, new Set([...have, ...clips.flatMap(cells)])) : []; setCell(0); set({ lay: k, ex: [...have, ...more.filter((id) => !have.includes(id)), ...more].slice(0, LAYS[k] - 1) }); };
  const choose = (m) => { if (pick === "over") set({ over: m.id }); else if (ci > 0) set({ ex: Array.from({ length: LAYS[c.lay] - 1 }, (_, n) => (n === ci - 1 ? m.id : (c.ex || [])[n] || c.m)) }); else { const n = mkClip(m, c.text, c.dur); set({ m: n.m, kind: n.kind, dur: n.dur, from: 0 }); } setPick(""); };
  const run = async () => {
    setPlay(false); setErr(""); setRes(null); setEx(0); const a = (ab.current = new AbortController());
    let lock = null; try { lock = navigator.wakeLock ? await navigator.wakeLock.request("screen") : null; } catch (e) { /* ไม่เป็นไร */ }
    try { const r = await exportClip({ clips, media: map, o, music, getImage, onP: setEx, signal: a.signal }); setRes(r); onMade({ blob: r.blob, ext: r.ext, W: r.W, H: r.H, sig }); if (r.noAudio) setErr(T("คลิปนี้ส่งออกแบบไม่มีเสียงบางส่วน เพราะเบราว์เซอร์เปิดเสียงไฟล์นั้นไม่ได้ ใส่เพลงต่อใน CapCut ได้")); }
    catch (e) {
      const m = String((e && e.message) || "");
      if (m === "stop") { /* ผู้ใช้กดยกเลิก */ }
      else if (m === "noenc") setErr(T("เบราว์เซอร์นี้สร้างไฟล์วิดีโอไม่ได้ ลองเปิดใน Chrome หรือส่งรูปไป CapCut แทน"));
      else if (m.startsWith("nodec:")) setErr(T("อ่านวิดีโอ “{a}” ไม่ได้ในเบราว์เซอร์นี้ เปลี่ยนวิดีโอหรือส่งไปตัดใน CapCut แทน", { a: m.slice(6) }));
      else setErr(T("สร้างคลิปไม่สำเร็จ ลองเลือกขนาด 720p หรือทำให้คลิปสั้นลง"));
    }
    if (lock) lock.release().catch(() => {});
    setEx(null);
  };
  const file = () => new File([res.blob], "clip-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") + "." + res.ext, { type: res.blob.type });
  const share = async () => { const f = file(); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else down(f, f.name); } catch (x) { if (x && x.name !== "AbortError") down(f, f.name); } };
  const copy = async () => { const s = clips.flatMap((x) => [x.text, o.look === "quote" ? x.sub : ""]).filter(Boolean).join("\n"); try { await navigator.clipboard.writeText(s); toast(T("คัดลอกข้อความแล้ว")); } catch (e) { setErr(T("คัดลอกไม่ได้ในหน้านี้")); } };
  const src = map.get(c.m), maxDur = c.kind === "video" ? Math.max(0.5, r1(src.dur - (c.from || 0))) : 10;

  return (
    <>
      <div className="sm-strip cu-strip" data-lenis-prevent>
        {clips.map((x, n) => <span key={x.id} className="cu-th"><button type="button" className={n === i ? "on" : ""} aria-label={T("ช่วงที่ {a}", { a: n + 1 })} onClick={() => { setPlay(false); setCur(n); setPick(""); setCell(0); }}><img src={url(map.get(x.m))} alt="" /><b>{r1(x.dur)}s</b></button><button type="button" className="cu-x" disabled={ex !== null} aria-label={T("เอาช่วงที่ {a} ออก", { a: n + 1 })} onClick={() => drop(n)}><i aria-hidden="true">✕</i></button></span>)}
        <button type="button" className="add" onClick={onAdd} aria-label={T("เพิ่มรูป")}>＋</button>
      </div>
      <div className="sm-main">
        <div className="cu-pv">
          <canvas ref={cv} width={W} height={H} className="cu-cv" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={T("ตัวอย่างคลิป")} />
          {mUrl && <audio ref={au} src={mUrl} loop />}
          <div className="cu-play"><button type="button" className="btn-ink" disabled={ex !== null} onClick={() => setPlay((v) => !v)}>{play ? T("❚❚ หยุด") : T("▶ เล่นดู")}</button><span translate="no">{fmt(t)} / {fmt(len)}</span></div>
        </div>
        <div className="sm-f">
          <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <label>{T("ข้อความบนคลิป")}<textarea rows="2" value={c.text} onChange={(e) => set({ text: e.target.value })} /></label>
            {o.look === "quote" && <label>{T("คำแปลอังกฤษ")}<textarea rows="2" value={c.sub || ""} onChange={(e) => set({ sub: e.target.value })} /></label>}
            <label>{T("ความยาว {a} วินาที", { a: r1(c.dur) })}<input type="range" min="0.5" max={Math.min(maxDur, 30)} step="0.1" value={c.dur} onChange={(e) => set({ dur: +e.target.value })} /></label>
            {c.kind === "video" && <label>{T("เริ่มที่วินาที {a}", { a: c.from || 0 })}<input type="range" min="0" max={Math.max(0, r1(src.dur - 0.5))} step="0.1" value={c.from || 0} onChange={(e) => { const f = +e.target.value; set({ from: f, dur: r1(Math.max(0.5, Math.min(c.dur, src.dur - f))) }); }} /></label>}
            <div className="cl-chips" role="group" aria-label={T("จัดวางรูป")}>{LAY_T.map(([k, l]) => <button key={k} type="button" className={(c.lay || "") === k ? "on" : ""} aria-pressed={(c.lay || "") === k} onClick={() => setLay(k)}>{T(l)}</button>)}</div>
            {c.lay && <div className="sm-strip cu-cells">{cells(c).map((id, n) => <button key={n} type="button" className={n === ci ? "on" : ""} aria-label={T("รูปที่ {a}", { a: n + 1 })} aria-pressed={n === ci} onClick={() => { setCell(n); setPick(""); }}><img src={url(map.get(id) || src)} alt="" /><b>{n + 1}</b></button>)}</div>}
            {(c.lay || o.fit === "fill") && <details className="cu-pos"><summary>{c.lay ? T("ขยับ/ซูมรูปที่ {a}", { a: ci + 1 }) : T("ขยับ/ซูมรูป")}</summary>
              <label>{T("ซูม")}<input type="range" min="1" max="3" step="0.05" value={pos.z} onChange={(e) => setPos({ z: +e.target.value })} /></label>
              <label>{T("ซ้าย-ขวา")}<input type="range" min="0" max="1" step="0.01" value={pos.x} onChange={(e) => setPos({ x: +e.target.value })} /></label>
              <label>{T("ขึ้น-ลง")}<input type="range" min="0" max="1" step="0.01" value={pos.y} onChange={(e) => setPos({ y: +e.target.value })} /></label>
            </details>}
            <div className="cl-chips">
              <button type="button" onClick={() => move(-1)} disabled={i === 0}>{T("← เลื่อนไปก่อน")}</button>
              <button type="button" onClick={() => move(1)} disabled={i === clips.length - 1}>{T("เลื่อนไปหลัง →")}</button>
              <button type="button" className={pick === "swap" ? "on" : ""} onClick={() => setPick(pick === "swap" ? "" : "swap")}>{c.lay ? T("เปลี่ยนรูปที่ {a}", { a: ci + 1 }) : T("เปลี่ยนรูป")}</button>
              <button type="button" className={pick === "over" ? "on" : ""} onClick={() => setPick(pick === "over" ? "" : "over")}>{T("แปะมีมทับ")}</button>
              <a className="cu-a" href={pinUrl((c.text ? c.text.slice(0, 40) + " " : "") + "มีม")} target="_blank" rel="noopener noreferrer">📌 {T("หามีมให้ช่วงนี้")}</a>
              {c.kind === "video" && src.dur >= 6 && <button type="button" disabled={busy} onClick={() => onSplit(i)}>{T("✨ แบ่งเป็นหลายช่วงเด็ด")}</button>}
              <button type="button" onClick={() => drop(i)}>{T("เอาช่วงนี้ออก")}</button>
            </div>
            {c.over && <div className="cl-chips" role="group" aria-label={T("ตำแหน่งมีม")}>{[["tl", "↖"], ["tr", "↗"], ["ml", "←"], ["mr", "→"]].map(([k, l]) => <button key={k} type="button" className={c.opos === k ? "on" : ""} onClick={() => set({ opos: k })}>{l}</button>)}<button type="button" onClick={() => set({ over: "" })}>{T("เอามีมออก")}</button></div>}
            {pick && <div className="cu-grid sm2" data-lenis-prevent>{media.filter((m) => pick === "swap" || m.kind === "image").sort((a, b) => (pick === "over" ? (b.cat === "meme") - (a.cat === "meme") : 0)).map((m) => <button key={m.id} type="button" aria-label={m.name} onClick={() => choose(m)}><img src={url(m)} alt="" loading="lazy" /></button>)}</div>}
          </fieldset>
          <fieldset><legend>{T("ใช้กับทั้งคลิป")}</legend>
            <div className="cl-chips" role="group" aria-label={T("แบบข้อความ")}>{LOOKS.map(([k, l]) => <button key={k} type="button" className={o.look === k ? "on" : ""} aria-pressed={o.look === k} onClick={() => opt("look", k)}>{T(l)}</button>)}</div>
            <div className="cl-chips" role="group" aria-label={T("สัดส่วน")}>{Object.keys(RATIOS).map((k) => <button key={k} type="button" className={o.ratio === k ? "on" : ""} onClick={() => opt("ratio", k)}>{k}</button>)}</div>
            <div className="cl-chips">{[["fill", "เต็มจอ"], ["all", "เห็นทั้งรูป"]].map(([k, l]) => <button key={k} type="button" className={o.fit === k ? "on" : ""} onClick={() => opt("fit", k)}>{T(l)}</button>)}</div>
            <div className="cl-chips" role="group" aria-label={T("ตำแหน่งข้อความ")}>{[["top", "ข้อความบน"], ["mid", "กลาง"], ["low", "ล่าง"]].map(([k, l]) => <button key={k} type="button" className={o.cap === k ? "on" : ""} onClick={() => opt("cap", k)}>{T(l)}</button>)}</div>
            <label className="ck"><input type="checkbox" checked={o.move} onChange={(e) => opt("move", e.target.checked)} /> {T("ซูมรูปช้า ๆ")}</label>
            <label className="ck"><input type="checkbox" checked={o.fade} onChange={(e) => opt("fade", e.target.checked)} /> {T("เปลี่ยนภาพแบบค่อย ๆ จาง")}</label>
            <input ref={mus} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) { setMusic(f); setRes(null); } }} />
            <div className="cl-chips"><button type="button" onClick={() => mus.current.click()}>{music ? "🎵 " + music.name.slice(0, 24) : T("🎵 ใส่เพลงจากเครื่อง")}</button>{music && <button type="button" onClick={() => { setMusic(null); setRes(null); }}>{T("เอาเพลงออก")}</button>}</div>
            {music && <label>{T("ความดังเพลง")}<input type="range" min="0" max="1" step="0.05" value={o.music} onChange={(e) => opt("music", +e.target.value)} /></label>}
            {clips.some((x) => x.kind === "video") && <label>{T("ความดังเสียงในวิดีโอ")}<input type="range" min="0" max="1" step="0.05" value={o.sound} onChange={(e) => opt("sound", +e.target.value)} /></label>}
            <div className="cl-chips" role="group" aria-label={T("ความคมชัด")}><button type="button" className={o.small ? "on" : ""} onClick={() => opt("small", true)}>{T("720p เร็วกว่า")}</button><button type="button" className={!o.small ? "on" : ""} onClick={() => opt("small", false)}>{T("1080p ชัดกว่า")}</button></div>
          </fieldset>
        </div>
      </div>
      {ex !== null ? (
        <div className="cu-ex" role="status"><progress max="1" value={ex} /><span>{T("กำลังสร้างคลิป {a}% เปิดหน้านี้ค้างไว้นะ", { a: Math.round(ex * 100) })}</span><button type="button" className="btn-pill sm" onClick={() => ab.current.abort()}>{T("ยกเลิก")}</button></div>
      ) : (
        <div className="cps-act sm-act">
          <button type="button" className={res ? "btn-pill" : "btn-ink"} onClick={run}>{res ? T("สร้างใหม่") : T("สร้างคลิป")}</button>
          <button type="button" className="btn-pill" onClick={() => sendMedia([...new Set(clips.flatMap(cells))])}>{T("ส่งรูปไปตัดต่อใน CapCut")}</button>
          {clips.some((x) => x.text) && <button type="button" className="btn-pill" onClick={copy}>{T("คัดลอกข้อความทั้งหมด")}</button>}
        </div>
      )}
      {res && (
        <div className="cu-res">
          <video src={rUrl} controls playsInline style={{ aspectRatio: `${res.W} / ${res.H}` }} />
          <p>{T("คลิปเสร็จแล้ว {a} MB", { a: (res.blob.size / 1048576).toFixed(1) })} · {res.ext.toUpperCase()}{res.ext === "webm" ? " · " + T("ไฟล์แบบนี้บางแอปเปิดไม่ได้") : ""}</p>
          <div className="cps-act"><button type="button" className="btn-ink" onClick={() => { const f = file(); down(f, f.name); }}>{T("บันทึกคลิป")}</button><button type="button" className="btn-pill" onClick={share}>{T("แชร์ / เปิดใน CapCut")}</button>{onKeep && <button type="button" className="btn-pill" onClick={onKeep}>{T("📦 เก็บคลิปนี้ในชุด")}</button>}</div>
        </div>
      )}
    </>
  );
}
