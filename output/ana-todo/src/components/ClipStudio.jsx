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
import { RATIOS, sizeOf, LAYS, cells, wallIds, playCells, total, at, drawFrame, grips, capFont, exportClip, FILTERS, EFFECTS, TRANS } from "../lib/cutrender.js";
import { partners } from "../lib/cutpair.js";
import { PACK_ST, packs, packOf, packSt, packIds, packsUsing, clipIds, sigOf, putFile, getFile, delFile, delPackFiles } from "../lib/packs.js";
import { scan, best, frameAt, beats, toBeat, speech, timeSubs, autoPlan, talkPlan, tidy } from "../lib/cutsmart.js";
import { bus } from "../lib/store.js";
import { STICKERS } from "../lib/collage.js";
import { stkList, stkImage } from "../lib/myassets.js";
import { toMp3 } from "../lib/songs.js";
import { look, autoAdj, clipPos } from "../lib/photoai.js";
import { SoundPanel, MicPanel } from "./CutAudio.jsx";
import { Ask, PackForm, PackList } from "./Packs.jsx";
import SlideMaker from "./SlideMaker.jsx";
import Collage, { Pv } from "./Collage.jsx";
import Cutout from "./Cutout.jsx";
import ToneSet from "./ToneSet.jsx";
import GenClip from "./GenClip.jsx";
import MyTpls from "./MyTpls.jsx";
import { tplOf, defTpl, dress, tplSong, follow, shots as tplShots, shotsOf, lookOf } from "../lib/cuttpl.js";
import { recap } from "../lib/genplan.js";

// ตัดต่อคลิป: คลังรูปในเครื่อง → AI จัดหมวด/หารูป → เรียงเป็นคลิป → บันทึก หรือส่งต่อ CapCut
const OPT = { look: "bold", lay: "", ratio: "9:16", fit: "fill", cap: "low", move: true, fade: true, sound: 1, music: 0.5, small: true };
const blank = () => ({ clips: [], o: { ...OPT }, script: "", mu: "", voices: [], pack: "", saved: "", tpl: "" });
const rd = () => { try { const p = JSON.parse(localStorage.getItem(PROJ_KEY) || "{}"); return { clips: p.clips || [], o: { ...OPT, ...p.o }, script: p.script || "", mu: p.mu || "", voices: p.voices || [], pack: p.pack || "", saved: p.saved || "", tpl: p.tpl || "" }; } catch (e) { return blank(); } };
const r1 = (x) => Math.round(x * 10) / 10;
const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const mkClip = (m, text = "", dur) => ({ id: uid(), m: m.id, kind: m.kind, dur: r1(m.kind === "video" ? Math.max(0.5, Math.min(dur || 4, m.dur || 4)) : dur || 2.5), from: 0, text, over: "", opos: "tr" });
const readTime = (s) => Math.min(6, Math.max(2, s.replace(/\s/g, "").length / 13));
// แถบเครื่องมือในหน้าตัดคลิป
const BAR = [["edit", "แก้ไข", "✂️"], ["audio", "ระบบเสียง", "🎵"], ["mic", "ไมค์", "🎙️"], ["text", "ข้อความ", "🔤"], ["fx", "เอฟเฟกต์", "🪄"], ["over", "ภาพซ้อน", "🖼️"], ["subs", "คำบรรยาย", "💬"], ["filter", "ฟิลเตอร์", "🎨"], ["adj", "ปรับแก้", "🎚️"], ["st", "สติกเกอร์", "🌸"], ["ratio", "อัตราส่วนภาพ", "📐"], ["bg", "พื้นหลัง", "🟩"]];
const BGS = [["", "เบลอจากรูป"], ["#000000", "ดำ"], ["#ffffff", "ขาว"], ["#f2e6d0", "ทราย"], ["#dfe8d6", "เขียวเสจ"], ["#cfe3f1", "ฟ้า"], ["#f6dde0", "ชมพู"], ["#1c2a22", "เขียวเข้ม"]];
const canFilter = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
// เครื่องมือทั้งหมดใช้รูปจากคลังเดียวกัน
const TOOLS = [["tone", "แต่งภาพ", "🪄"], ["cut", "ตัดคลิป", "🎬"], ["slide", "ทำสไลด์", "🖼️"], ["collage", "ตกแต่งรูป", "🎀"], ["cutout", "ตัดพื้นหลัง", "✂️"]];
const LAY_T = [["", "เต็มจอ"], ["swap", "สลับช่อง (2 รูป)"], ["strips", "ซ้อนแถบ (4 รูป)"], ["wall", "🌌 รูปลอย (หลายรูป)"]];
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
  // เสียงพูด: ไฟล์อยู่ในเครื่อง ออนไลน์มีแค่ตำแหน่งเวลา
  const [vb, setVb] = useState({});
  const vids = (p.voices || []).map((v) => v.id).join();
  useEffect(() => { (p.voices || []).filter((v) => vb[v.id] === undefined).forEach((v) => getFile("v:" + v.id).then((b) => alive.current && setVb((x) => (x[v.id] ? x : { ...x, [v.id]: b || false })))); }, [vids]); // eslint-disable-line react-hooks/exhaustive-deps
  const voices = useMemo(() => (p.voices || []).map((v) => ({ ...v, blob: vb[v.id] })), [p.voices, vb]);
  const pRef = useRef(p); pRef.current = p;
  // ลบไฟล์เสียงที่ไม่มีงานไหนใช้แล้ว
  const dropVoices = (ids, cur = pRef.current.voices || []) => ids.forEach((id) => { if (!cur.some((v) => v.id === id) && !packs().some((x) => x.pack.proj && (x.pack.proj.voices || []).some((v) => v.id === id))) delFile("v:" + id); });
  const addVoice = async (blob, t, dur) => { const id = uid(); await putFile("v:" + id, blob); if (!alive.current) return; setVb((x) => ({ ...x, [id]: blob })); setP((x) => ({ ...x, voices: [...(x.voices || []), { id, t, dur }] })); };
  const updVoice = (id, v) => setP((x) => ({ ...x, voices: x.voices.map((y) => (y.id === id ? { ...y, ...v } : y)) }));
  const rmVoice = (id) => { const nx = p.voices.filter((v) => v.id !== id); setP((x) => ({ ...x, voices: x.voices.filter((v) => v.id !== id) })); dropVoices([id], nx); };
  const pack = packOf(p.pack), sig = sigOf(p), dirty = p.clips.length > 0 && (!pack || sig !== p.saved);
  const touch = (x) => { x.updated = Date.now(); save("content"); };
  const fail = (e) => setErr(e && e.name === "QuotaExceededError" ? T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน") : T("บันทึกชุดไม่สำเร็จ ลองอีกครั้ง"));
  const cover = async (x) => { const m = map.get(packIds(x)[0]); if (m) await putFile(x.id + ":cov", m.thumb); };
  // งานตัดปัจจุบัน → ชุด (ไฟล์อยู่ในเครื่อง ออนไลน์มีแค่ข้อมูล)
  const cutInto = async (x) => {
    const oldV = ((x.pack.proj && x.pack.proj.voices) || []).map((v) => v.id);
    x.pack.proj = JSON.parse(JSON.stringify({ clips, o: p.o, script: p.script, mu: p.mu, ...(p.voices && p.voices.length ? { voices: p.voices } : {}) })); x.pack.sig = sig; dropVoices(oldV);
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
          if (x.pack.proj) { x.pack.proj.clips = x.pack.proj.clips.filter((c) => !gone.includes(c.m)).map((c) => ({ ...c, ex: (c.ex || []).map((i) => (gone.includes(i) ? c.m : i)), over: gone.includes(c.over) ? "" : c.over, ...(c.items ? { items: c.items.filter((q) => !gone.includes(q.m)) } : {}) })); x.pack.sig = sigOf({ ...x.pack.proj, o: { ...OPT, ...x.pack.proj.o } }); }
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
  const openCut = async (n) => { setErr(""); setBack(null); made.current = null; const oldV = (p.voices || []).map((v) => v.id); const f = n.mu && n.pack ? await getFile(n.pack + ":music") : null; if (f) putFile("draft:music", f).catch(() => {}); else delFile("draft:music"); setMusicF(f || null); const nx = { ...blank(), ...n, mu: f ? n.mu : "" }; if (nx.pack) nx.saved = nx.saved === "" ? sigOf(nx) : nx.saved; setP(nx); dropVoices(oldV, nx.voices); setUndo(null); setView("cut"); };
  // ---------- แม่แบบของฉัน ----------
  const fresh = async (cs, extra = {}) => { const t = defTpl(), f = await tplSong(t); await openCut({ clips: cs.map((c) => dress(t, c)), ...(t ? { o: { ...OPT, ...t.o, ...(f ? { mst: t.song.mst } : {}) }, tpl: t.id } : {}), ...extra }); if (f) setMusic(f); if (t) toast(T("ใส่แม่แบบ “{a}” ให้แล้ว", { a: t.name })); if (t && t.song && !f) setErr(T("ไม่เจอเพลงของแม่แบบ “{a}” ในเครื่องนี้ เพิ่มที่ปุ่มแผ่นเสียงได้", { a: t.song.name })); };
  const wear = async (t, cs) => {
    const f = music ? null : await tplSong(t); setP((x) => ({ ...x, clips: cs.map((c, i) => { const y = dress(t, c); return i === cs.length - 1 && t.end && !y.text && cs === x.clips ? { ...y, text: t.end } : y; }), o: { ...x.o, ...t.o, ...(f ? { mst: t.song.mst } : {}) }, tpl: t.id })); if (f) setMusic(f);
    toast(T("ใส่แม่แบบ “{a}” ให้แล้ว", { a: t.name })); if (t.song && !f && !music) setErr(T("ไม่เจอเพลงของแม่แบบ “{a}” ในเครื่องนี้ เพิ่มที่ปุ่มแผ่นเสียงได้", { a: t.song.name }));
  };
  // ใช้กับคลิปที่กำลังแต่ง · เลิกใช้ = กลับไปเหมือนก่อนใส่
  const preT = useRef(null);
  const useTpl = (t) => { if (!t) { const b = preT.current; setP((x) => (b && b.ids === x.clips.map((c) => c.id).join() ? { ...x, clips: x.clips.map((c, i) => ({ ...c, fl: b.clips[i].fl, fx: b.clips[i].fx, adj: b.clips[i].adj, text: b.clips[i].text })), o: b.o, tpl: "-" } : { ...x, tpl: "-" })); preT.current = null; return; } preT.current = { clips: p.clips, o: p.o, ids: p.clips.map((c) => c.id).join() }; wear(t, p.clips); };
  const contPack = (x) => {
    if (p.pack === x.id && p.clips.length) { setView("cut"); return; } // แต่งชุดนี้ค้างอยู่แล้ว
    const here = packIds(x).filter((i) => map.has(i));
    if (!here.length) { setErr(T("รูปของชุดนี้ไม่ได้อยู่ในเครื่องนี้ เปิดในเครื่องที่สร้างชุด หรือนำเข้ารูปใหม่")); return; }
    if (x.pack.proj && x.pack.proj.clips.some((c) => map.has(c.m))) { const pr = JSON.parse(JSON.stringify(x.pack.proj)); guard(() => openCut({ clips: pr.clips, o: { ...OPT, ...pr.o }, script: pr.script || "", mu: pr.mu || "", voices: pr.voices || [], pack: x.id })); return; }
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
    if (k === "del") setQ2({ t: T("ลบชุด “{a}”?", { a: x.text }), d: T("ข้อมูลชุด งานตัด และคลิปที่เก็บในชุดจะหายไป รวมถึงลิงก์และยอดวิวในคลังของฉัน ส่วนรูปและวิดีโอในคลังรูปยังอยู่ครบ"), acts: [[T("ลบชุด"), async () => { S.content.items = S.content.items.filter((i) => i.id !== x.id); save("content"); await delPackFiles(x.id); dropVoices(((x.pack.proj && x.pack.proj.voices) || []).map((v) => v.id)); setP((o) => (o.pack === x.id ? { ...o, pack: "", saved: "" } : o)); toast(T("ลบชุดแล้ว รูปในคลังยังอยู่")); }, "btn-pill danger"]] });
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
  const doBeat = async (cs) => { setSmart(T("AI กำลังฟังจังหวะเพลง…")); const b = await beats(music); if (!b) return null; return { bpm: b.bpm, out: toBeat(cs, b, (c) => { const m = map.get(c.m); return m && m.kind === "video" ? Math.max(0.5, m.dur - (c.from || 0)) : 10; }, p.o.mst || 0) }; };
  const aiCut = async (k, i) => {
    setErr(""); const old = clips; let out = clips, msg = "";
    try {
      if (k === "best" || k === "all") { const r = await cutBest(out); out = r.out; if (r.bad) setErr(T("อ่านวิดีโอไม่ได้ {a} ช่วง เลยคงไว้ตามเดิม", { a: r.bad })); msg = T("AI เลือกช่วงเด็ดให้แล้ว"); }
      if (k === "split") {
        const c = clips[i], m = map.get(c.m); setSmart(T("AI กำลังดูวิดีโอ {a}/{b}", { a: 1, b: 1 }));
        const n = Math.min(6, Math.max(2, Math.floor(m.dur / 5))), dur = r1(Math.min(3, m.dur / n)), parts = best(await scan(m), dur, n).sort((a, b) => a.from - b.from);
        out = [...clips.slice(0, i), ...parts.map((x, j) => ({ ...mkClip(m, j ? "" : c.text, dur), fl: c.fl, adj: c.adj, fx: c.fx, from: x.from, sub: j ? "" : c.sub || "" })), ...clips.slice(i + 1)]; msg = T("แบ่งเป็นช่วงเด็ด {a} ช่วงแล้ว", { a: parts.length });
      }
      if (k === "beat" || (k === "all" && music)) { const r = await doBeat(out); if (r) { out = r.out; msg = k === "all" ? T("AI ตัดให้แล้ว ตรงจังหวะเพลงราว {a} BPM", { a: r.bpm }) : T("ตัดให้ตรงจังหวะแล้ว ราว {a} BPM", { a: r.bpm }); } else setErr(T("เพลงนี้จับจังหวะไม่ชัด ลองเพลงที่มีเสียงกลองหรือเบสชัดกว่านี้")); }
      if (out !== old) { setBack((b) => [...(b || []).slice(-9), old]); setP((x) => ({ ...x, clips: out })); toast(msg); }
    } catch (e) { setErr(T("AI ตัดไม่สำเร็จ วิดีโอหรือเพลงนี้เปิดไม่ได้ในเบราว์เซอร์นี้")); }
    setSmart("");
  };

  // ตัดทั้งคลิปให้อัตโนมัติจากวิดีโอที่ใส่ไว้ (รูปที่ใส่ไว้ยังอยู่)
  const [alen, setAlen] = useState(30);
  const hasVid = p.clips.some((c) => c.kind === "video" && map.has(c.m));
  const seg = (c, m, q, first) => ({ ...c, id: first ? c.id : uid(), m: m.id, kind: m.kind, from: q.from, dur: q.dur, ...(first ? {} : { text: "", sub: "", tp: undefined, over: "", items: undefined }) });
  const doneCut = (old, out, msg) => { setBack((b) => [...(b || []).slice(-9), old]); setP((x) => ({ ...x, clips: out })); toast(msg); };
  // ตัดตามแม่แบบที่ใช้กับคลิปนี้ (จังหวะ เปลี่ยนช่วง เอฟเฟกต์ โทน)
  const tNow = tplOf(p.tpl), canT = tNow && (tNow.style === "wall" || tplShots(tNow).length > 0);
  const tplCut = async () => {
    setErr(""); const old = clips, ms = [...new Set(old.map((c) => map.get(c.m)))], ls = old.map((c) => [c.text, c.sub].filter(Boolean).join("|")).filter(Boolean); setSmart(T("กำลังตัดตามแม่แบบ…"));
    try {
      let out; if (tNow.style === "wall") { const b = music ? await beats(music).catch(() => null) : null, st = p.o.mst || 0; out = recap(ms, { notes: {}, len: 0, T: b && b.T, ph: b ? ((b.at[0] - st) % b.T + b.T) % b.T : 0, lines: ls.length ? ls.slice(0, 2) : tNow.end ? [tNow.end] : [] }).map((q) => ({ ...q, cut: true, ...(q.ex ? { lay: "wall" } : {}) })); }
      else out = (await follow(tNow, ms, { lines: ls, onP: (a, b) => setSmart(T("AI กำลังดูวิดีโอ {a}/{b}", { a, b })) })).out;
      out = out.map(({ m, ...q }) => ({ ...mkClip(m, q.text || "", q.dur), ...q, from: m.kind === "video" ? q.from || 0 : 0 })); doneCut(old, out, T("ทำตามแม่แบบ “{a}” {b} ช็อต {c} วินาที", { a: tNow.name, b: out.length, c: Math.round(total(out)) }));
    } catch (e) { setErr(T("AI ตัดไม่สำเร็จ วิดีโอหรือเพลงนี้เปิดไม่ได้ในเบราว์เซอร์นี้")); }
    setSmart("");
  };
  const autoCut = async () => {
    setErr(""); const old = clips, seen = new Set(), src = [];
    old.forEach((c) => { const m = map.get(c.m); if (m.kind === "video" && seen.has(m.id)) return; seen.add(m.id); src.push({ m, c }); });
    try {
      const r = await autoPlan(src, alen, (a, b) => setSmart(T("AI กำลังดูวิดีโอ {a}/{b}", { a, b }))); let out = r.out.map((q) => seg(q.c, q.m, q, q.first)), bpm = 0;
      if (r.bad) setErr(T("อ่านวิดีโอไม่ได้ {a} ช่วง เลยคงไว้ตามเดิม", { a: r.bad }));
      if (music) { const b = await doBeat(out).catch(() => null); if (b) { out = b.out; bpm = b.bpm; } else setErr(T("เพลงนี้จับจังหวะไม่ชัด ลองเพลงที่มีเสียงกลองหรือเบสชัดกว่านี้")); }
      const n = Math.round(total(out)); doneCut(old, out, n < alen - 3 ? T("ตัดให้แล้ว {a} ช่วง {b} วินาที วิดีโอที่ใส่มามีช่วงดีพอเท่านี้", { a: out.length, b: n }) : bpm ? T("ตัดให้แล้ว {a} ช่วง {b} วินาที ตรงจังหวะเพลง", { a: out.length, b: n }) : T("ตัดให้แล้ว {a} ช่วง {b} วินาที", { a: out.length, b: n }));
    } catch (e) { setErr(T("AI ตัดไม่สำเร็จ วิดีโอหรือเพลงนี้เปิดไม่ได้ในเบราว์เซอร์นี้")); }
    setSmart("");
  };
  const talkCut = async () => {
    setErr(""); const old = clips, seen = new Set(), out = []; let cut = 0, bad = 0, i = 0; const n = old.filter((c) => c.kind === "video").length;
    for (const c of old) {
      const m = map.get(c.m); if (m.kind !== "video") { out.push(c); continue; }
      if (seen.has(m.id)) continue; seen.add(m.id); setSmart(T("AI กำลังฟังเสียงพูด {a}/{b}", { a: ++i, b: n }));
      const mine = old.filter((x) => x.m === m.id); let q = null; try { q = await talkPlan(m); } catch (e) { bad++; }
      if (q) { cut++; q.forEach((x, k) => out.push(seg(c, m, x, !k))); } else out.push(...mine);
    }
    setSmart(""); if (bad) setErr(T("วิดีโอ {a} ไฟล์ไม่มีเสียงหรือเปิดเสียงไม่ได้ เลยคงไว้ตามเดิม", { a: bad }));
    if (cut) doneCut(old, out, T("ตัดช่วงเงียบออกแล้ว เหลือ {a} วินาที", { a: Math.round(total(out)) })); else if (!bad) toast(T("ไม่เจอช่วงเงียบให้ตัด"));
  };

  const tidyCut = async () => { setErr(""); const old = clips; try { const r = await tidy(old, map, alen, (a, b) => setSmart(T("AI กำลังดูช็อต {a}/{b}", { a, b }))); if (r.out.length) doneCut(old, r.keep, T("เอาออก {a} ช็อต เหลือ {b} วินาที", { a: r.out.length, b: Math.round(total(r.keep)) })); else toast(T("ทุกช็อตดีแล้ว ไม่มีอะไรต้องเอาออก")); } catch (e) { setErr(T("AI ดูช็อตไม่สำเร็จ ลองอีกครั้ง")); } setSmart(""); };

  const upd = (m) => setMedia((a) => a.map((x) => (x.id === m.id ? m : x)));
  const clips = p.clips.filter((c) => map.has(c.m));
  const setClips = (f) => setP((x) => ({ ...x, clips: typeof f === "function" ? f(x.clips.filter((c) => mref.current.some((m) => m.id === c.m))) : f }));

  const add = async (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; const got = await bring(fl); if (want) { const ids = got.fresh.filter((m) => want === "cut" || m.kind === "image").map((m) => m.id); setSel((s) => (want === "cutout" ? ids.slice(0, 1) : [...s, ...ids])); } };
  // นำไฟล์เข้าคลัง คืนทุกไฟล์ที่ใช้ได้ (รวมที่มีอยู่แล้ว)
  const bring = async (raw) => {
    const all = []; all.fresh = []; const fl = raw.filter((f) => /^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)$/i.test(f.name));
    if (!fl.length) return all;
    setErr(""); let n = 0, bad = 0, big = 0, full = false;
    const have = new Set(mref.current.map((m) => m.fp)), fresh = all.fresh;
    for (const f of fl) {
      setBusy(T("กำลังนำเข้า {a}/{b}", { a: ++n, b: fl.length }));
      { const fp = [f.name, f.size, f.lastModified].join("|"), was = have.has(fp) && [...fresh, ...mref.current].find((m) => m.fp === fp); if (was) { all.push(was); continue; } }
      try { const m = await makeMedia(f); await putMedia(m); if (!alive.current) return all; have.add(m.fp); fresh.push(m); all.push(m); setMedia((a) => [m, ...a]); }
      catch (x) { if (x && x.message === "big") big++; else if (x && x.name === "QuotaExceededError") { full = true; break; } else bad++; }
    }
    setBusy(""); setFound(null); setCat("");
    const msg = [full && T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน"), big && T("ข้ามวิดีโอที่ใหญ่เกิน {a} MB {b} ไฟล์", { a: MAX_MB, b: big }), bad && T("เปิดไม่ได้ {a} ไฟล์ (เช่น HEIC หรือวิดีโอที่เบราว์เซอร์นี้ไม่รองรับ)", { a: bad })].filter(Boolean);
    if (msg.length) setErr(msg.join(" · "));
    if (ai === "on") readAll();
    return all;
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
      if (!clips.length && !p.tpl && defTpl()) await wear(defTpl(), out); else setClips(out.map((x) => dress(tplOf(p.tpl), x))); setSel([]); setView("cut");
      toast(unsure ? T("เรียงให้แล้ว มี {a} ช่วงที่เลือกรูปแบบเดา กดเปลี่ยนรูปได้", { a: unsure }) : T("เรียงคลิปให้แล้ว แก้ต่อได้เลย"));
    } catch (e) { setErr(T("เรียงคลิปไม่สำเร็จ ลองอีกครั้ง")); }
    setBusy("");
  };

  const toCut = () => {
    const a = sel.map((id) => map.get(id)).filter(Boolean).map((m) => mkClip(m)), lk = packOf(link);
    if (lk && !lk.pack.proj) { guard(() => { setSel([]); setLink(""); fresh(a, { pack: lk.id, saved: "-" }); }); return; } // ชุดรูปล้วน → เริ่มงานตัดของชุดนั้น
    setLink(""); if (!clips.length && !p.tpl && defTpl()) wear(defTpl(), a); else setClips((c) => [...c, ...a.map((x) => dress(tplOf(p.tpl), x))]); setSel([]); setWant(""); setView("cut"); };
  // เลือกทั้งชุดโดยไม่ต้องจิ้มทีละรูป: วันเดียวกับรูปล่าสุดที่แตะ หรือทุกรูประหว่าง 2 รูปที่แตะ
  const dayOf = (m) => new Date(m.taken || m.added).toDateString();
  // ส่งรูปที่เลือกไปเครื่องมืออื่น
  const send = (k, ids = sel) => {
    if (k === "cut") { toCut(); return; }
    const all = ids.map((id) => map.get(id)).filter(Boolean), im = all.filter((m) => m.kind === "image").slice(0, k === "cutout" ? 1 : k === "tone" ? 60 : 20);
    if (!im.length) { setErr(T("หน้านี้ใช้ได้เฉพาะรูป ยังใช้วิดีโอไม่ได้")); return; }
    if (all.some((m) => m.kind === "video")) toast(T("ข้ามวิดีโอให้แล้ว หน้านี้ใช้ได้เฉพาะรูป"));
    if (k === "tone") { if (all.filter((m) => m.kind === "image").length > 60) toast(T("แต่งได้ครั้งละ 60 รูป เอา 60 รูปแรกให้ก่อน")); setErr(""); setFeed((f) => ({ ...f, tone: { n: (f.tone ? f.tone.n : 0) + 1, items: im } })); setSel([]); setWant(""); setLink(""); setView("tone"); return; }
    setErr(""); setFeed((f) => ({ ...f, [k]: { n: (f[k] ? f[k].n : 0) + 1, files: im.map((m) => new File([m.blob], m.name, { type: m.blob.type })) } }));
    setSel([]); setWant(""); setLink(""); setView(k);
  };
  const ask = (k) => { setLink(""); setSel([]); setErr(""); setWant(k); setView("lib"); };
  const go = (k) => { setWant(""); setErr(""); if (want || link) setSel([]); setLink(""); if (k !== "lib" && k !== "cut" && k !== "sets") setFeed((f) => (f[k] ? f : { ...f, [k]: { n: 0, files: [], items: [] } })); setView(k); };
  const keepBlob = async (b, name) => { const m = await makeMedia(new File([b], name, { type: b.type, lastModified: Date.now() })); await putMedia(m); setMedia((a) => [m, ...a]); };
  // รูปที่แต่งโทนแล้ว: เก็บเป็นรูปใหม่ อยู่หมวดเดิม วันที่เดิม
  const keepTone = async (b, name, src) => { const m = { ...(await makeMedia(new File([b], name, { type: b.type, lastModified: Date.now() }))), cat: src.cat, lock: src.lock, emb: src.emb, taken: src.taken, toned: true }; await putMedia(m); setMedia((a) => [m, ...a]); return m.id; };
  const downAll = async (ids) => { for (const id of ids) { const m = map.get(id); if (m) { down(m.blob, m.name.replace(/\.[^.]+$/, "") + (m.blob.type === "image/png" ? ".png" : m.blob.type === "image/webp" ? ".webp" : ".jpg")); await new Promise((r) => setTimeout(r, 350)); } } toast(T("บันทึกลงเครื่องแล้ว ดูในแกลเลอรีหรือโฟลเดอร์ดาวน์โหลด")); };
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
        <button type="button" className={"gn-tab" + (view === "gen" ? " on" : "")} aria-pressed={view === "gen"} onClick={() => go("gen")}>✨ {T("AI ทำทั้งคลิป")}</button>
      </div>
      {busy && <p className="cu-busy" role="status">{busy}</p>}
      {err && <p className="cps-err" role="alert">{err}</p>}

      {feed.gen && <div hidden={view !== "gen"}><GenClip {...{ media, map, url, bring, busy, p, clips, setClips, setO: (k, v) => setP((x) => ({ ...x, o: { ...x.o, [k]: v } })), music, setMusic, voices, guard, sig, onMade, setErr }} onKeep={pack ? null : () => setForm({ mode: "cut" })} onEdit={() => go("cut")}
        apply={(out, o, f, tpl) => { const oldV = (p.voices || []).map((v) => v.id); made.current = null; setBack(null); setUndo(null); setP((x) => ({ ...x, clips: out, o: { ...x.o, ...o }, script: "", voices: [], pack: "", saved: "", tpl: tpl || "-" })); dropVoices(oldV, []); if (f) setMusic(f); }} /></div>}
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
              {want !== "cutout" && (() => { const last = map.get(sel[sel.length - 1]), day = last ? media.filter((m) => dayOf(m) === dayOf(last) && !m.toned === !last.toned).map((m) => m.id) : [], [a, b] = sel.length === 2 ? sel.map((id) => shown.findIndex((m) => m.id === id)).sort((x, y) => x - y) : [-1, -1], btw = a >= 0 ? shown.slice(a, b + 1).map((m) => m.id) : [], more = (ids) => [...sel, ...ids.filter((id) => !sel.includes(id))];
                return <>{btw.length > 2 && <button type="button" className="btn-pill tn-s" onClick={() => setSel(btw)}>{T("↔ เลือกทุกรูประหว่าง 2 รูปนี้ ({a})", { a: btw.length })}</button>}{day.length > 1 && day.some((id) => !sel.includes(id)) && <button type="button" className="btn-pill tn-s" onClick={() => setSel(more(day))}>{T("📅 เลือกรูปวันเดียวกันทั้งหมด ({a})", { a: day.length })}</button>}{sel.length === 1 && shown.length > 2 && <small>{T("หรือแตะอีกรูปท้ายชุด เพื่อเลือกทั้งแถวในทีเดียว")}</small>}</>; })()}
              {want ? <button type="button" className="btn-ink" onClick={() => send(want)}>{T("ใช้ {a} รูปนี้", { a: sel.length })}</button> : (
                <div className="cu-to" role="group" aria-label={T("เอารูปที่เลือกไปทำ")}><span>{T("เลือกแล้ว {a} เอาไปทำ", { a: sel.length })}</span><button type="button" className="tn-b" onClick={() => send("tone")}>🪄 {T("แต่งภาพให้ทั้งชุดเลย")}</button>{TOOLS.filter((x) => x[0] !== "tone").map(([k, l, ic]) => <button key={k} type="button" disabled={k === "cutout" && sel.length !== 1} onClick={() => send(k)}>{ic}<br />{T(l)}</button>)}</div>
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
              <button type="button" className="btn-pill sm" onClick={() => guard(() => fresh([]))}>{T("＋ เริ่มคลิปใหม่")}</button>
            </div>
          )}
          {clips.length > 0 && (
            <div className="cu-smart">
              <b>{T("✨ AI ตัดคลิปอัตโนมัติ")}</b>
              {smart ? <span role="status">{smart}</span> : <>
                <div className="cl-chips" role="group" aria-label={T("ความยาวคลิป")}><span className="cu-lb">{T("ความยาว")}</span>{[15, 30, 60].map((n) => <button key={n} type="button" className={alen === n ? "on" : ""} aria-pressed={alen === n} onClick={() => setAlen(n)}>{T("{a} วิ", { a: n })}</button>)}</div>
                {canT && <button type="button" className="btn-ink cu-go cu-tpl" onClick={tplCut}>{T("⭐ ตัดตามแม่แบบ “{a}”", { a: tNow.name })}</button>}
                <button type="button" className={(canT ? "btn-pill" : "btn-ink") + " cu-go"} disabled={!hasVid} onClick={autoCut}>{T("✂️ ตัดคลิปให้เลย")}</button>
                <div className="cl-chips">
                  <button type="button" onClick={tidyCut} disabled={clips.length < 4}>{T("คัดช็อตที่ไม่จำเป็นออก")}</button>
                  <button type="button" onClick={talkCut} disabled={!hasVid}>{T("ตัดช่วงเงียบ (คลิปพูด)")}</button>
                  <button type="button" onClick={() => aiCut("best")} disabled={!hasVid}>{T("หาช่วงเด็ดในวิดีโอ")}</button>
                  <button type="button" onClick={() => aiCut("beat")} disabled={!music}>{T("ตัดตามจังหวะเพลง")}</button>
                </div>
                <small>{!hasVid ? T("เพิ่มวิดีโอก่อน แล้ว AI จะตัดให้") : music ? T("AI ดูวิดีโอทั้งหมด ตัดช่วงเบลอ สั่น มืด ออก เหลือช่วงเด็ด แล้วจบแต่ละช่วงตรงจังหวะเพลง") : T("AI ดูวิดีโอทั้งหมด ตัดช่วงเบลอ สั่น มืด ออก เหลือช่วงเด็ด ใส่เพลงที่ “ระบบเสียง” ก่อน ถ้าอยากให้ตัดตามจังหวะ")}</small>
              </>}
              {back && !smart && <button type="button" className="btn-pill sm" onClick={() => { setP((x) => ({ ...x, clips: back[back.length - 1] })); setBack(back.length > 1 ? back.slice(0, -1) : null); }}>{T("↩ เลิกทำที่ AI ตัด")}{back.length > 1 ? " (" + back.length + ")" : ""}</button>}
            </div>
          )}
          <MyTpls cur={p.tpl} setErr={setErr} useLabel={T("ใช้กับคลิปนี้")} onUse={clips.length ? useTpl : null} snap={clips.length ? () => { const c = lookOf(clips), sh = clips[0].lay === "wall" ? null : shotsOf(clips, p.o); return { o: p.o, clip: c, song: music, mst: p.o.mst, style: clips[0].lay === "wall" ? "wall" : sh ? "rhythm" : "cut", sh, end: "" }; } : null} onSaved={(t) => { if (clips.length) setP((x) => ({ ...x, tpl: t.id })); }} />
          <details className="cu-auto" open={!clips.length}>
            <summary>{T("✨ ให้ AI เรียงคลิปตามบท")}</summary>
            <textarea rows="4" value={p.script} onChange={(e) => setP((x) => ({ ...x, script: e.target.value }))} placeholder={T("พิมพ์บททีละบรรทัด 1 บรรทัด = 1 ช่วง\nเช้านี้ออกไปวิ่งที่ทะเล\nกลับมากินข้าวกับไข่")} aria-label={T("บทของคลิป")} />
            <div className="cl-chips" role="group" aria-label={T("แบบข้อความ")}>{LOOKS.map(([k, l]) => <button key={k} type="button" className={p.o.look === k ? "on" : ""} aria-pressed={p.o.look === k} onClick={() => setP((x) => ({ ...x, o: { ...x.o, look: k } }))}>{T(l)}</button>)}</div>
            <div className="cl-chips" role="group" aria-label={T("จัดวางรูป")}>{[...LAY_T.slice(0, 3), ["mix", "ผสมให้"]].map(([k, l]) => <button key={k} type="button" className={p.o.lay === k ? "on" : ""} aria-pressed={p.o.lay === k} onClick={() => setP((x) => ({ ...x, o: { ...x.o, lay: k } }))}>{T(l)}</button>)}</div>
            {p.o.look === "quote" && <p className="cp-note">{T("พิมพ์ภาษาไทย 1 บรรทัด แล้วใส่คำแปลอังกฤษบรรทัดถัดไป ไม่ใส่คำแปลก็ได้")}</p>}
            {ai !== "on" && aiBox}
            <div className="cps-act"><button type="button" className="btn-ink" onClick={auto} disabled={!!busy || ai === "load"}>{clips.length ? T("เรียงใหม่ (แทนที่ของเดิม)") : T("เรียงคลิป")}</button></div>
            <p className="cp-note">{T("AI หารูปที่ตรงกับแต่ละบรรทัด ใส่ข้อความและตั้งเวลาให้ ถ้าไม่พิมพ์บทจะเรียงตามเวลาที่ถ่าย")}</p>
          </details>
          {undo && <p className="cu-undo" role="status"><span>{T("เอาช่วงที่ {a} ออกแล้ว", { a: undo.n + 1 })}</span><button type="button" className="btn-pill sm" onClick={() => { setClips((a) => [...a.slice(0, undo.n), undo.c, ...a.slice(undo.n)]); setUndo(null); }}>{T("เลิกทำ")}</button></p>}
          {clips.length ? <Cutter key="c" {...{ clips, setClips, map, media, url, o: p.o, setO: (k, v) => setP((x) => ({ ...x, o: { ...x.o, [k]: v } })), sendMedia, setErr, music, setMusic, voices, addVoice, updVoice, rmVoice, sig, onMade, onSplit: (n) => aiCut("split", n), busy: !!smart, onKeep: pack ? null : () => setForm({ mode: "cut" }), onDrop: setUndo, onAdd: () => ask("cut") }} />
            : <p className="cp-note">{T("หรือไปที่ “คลังรูป” แตะเลือกรูปตามลำดับ แล้วกด “ตัดคลิป”")}</p>}
        </>
      )}

      {form && <PackForm key={form.mode + (form.id || "")} f={form} {...{ map, url }} onSave={saveForm} onClose={() => setForm(null)} />}
      {q2 && <Ask q={q2} onClose={() => setQ2(null)} />}
      {feed.tone && <div hidden={view !== "tone"}><ToneSet feed={feed.tone} ask={() => ask("tone")} onSave={keepTone} onShare={sendMedia} onDown={downAll} onDone={(ids) => { setFound(null); setCat(""); setView("lib"); setSel(ids); }} /></div>}
      {feed.slide && <div hidden={view !== "slide"}><SlideMaker feed={feed.slide} ask={() => ask("slide")} onSave={keepBlob} /></div>}
      {feed.collage && <div hidden={view !== "collage"}><Collage feed={feed.collage} ask={() => ask("collage")} onSave={keepBlob} show={view === "collage"} /></div>}
      {feed.cutout && <div hidden={view !== "cutout"}><Cutout feed={feed.cutout} ask={() => ask("cutout")} onSave={keepBlob} onGo={go} show={view === "cutout"} /></div>}
    </div>
  );
}
function MyStk({ m, onClick }) { const [u, setU] = useState(""); useEffect(() => { let on = true; stkImage(m.id).then((im) => on && im && setU(im.__url)); return () => { on = false; }; }, [m.id]); return <button type="button" aria-label={m.name} onClick={onClick}>{u ? <img src={u} alt="" /> : "…"}</button>; }
const catName = (k) => (CATS.find((c) => c[0] === k) || ["", ""])[1];

function Cutter({ clips, setClips, map, media, url, o, setO, sendMedia, setErr, onAdd, onDrop, music, setMusic, voices, addVoice, updVoice, rmVoice, sig, onMade, onSplit, busy, onKeep }) {
  const [cur, setCur] = useState(0);
  const [play, setPlay] = useState(false);
  const [t, setT] = useState(0);
  const [pick, setPick] = useState(""); // "" | swap | over
  const [ex, setEx] = useState(null);
  const [res, setRes] = useState(null);
  const [cell, setCell] = useState(0);
  const [tl, setTl] = useState("edit");      // เครื่องมือที่เปิดอยู่
  const [sel, setSel] = useState("");        // ชิ้นที่จับอยู่บนภาพ: text | id ของภาพซ้อน/สติกเกอร์
  const [rec, setRec] = useState(null);      // null | wait | { s }
  const [mine] = useState(stkList);
  const [sub, setSub] = useState(() => (o.subs || []).map((x) => x.t).join("\n"));
  const [note, setNote] = useState("");
  // รูปเล็กของช่วงวิดีโอ = ภาพจริงตรงจุดเริ่มของช่วงนั้น
  const [shots, setShots] = useState({}), shotUrls = useRef({});
  const need = clips.filter((x) => x.kind === "video").map((x) => x.m + "@" + x.from).join();
  useEffect(() => {
    let dead = false; const t = setTimeout(async () => { for (const k of new Set(need.split(",").filter(Boolean))) { if (dead) return; if (shotUrls.current[k]) continue; const [id, from] = k.split("@"), m = map.get(id); if (!m) continue; try { const b = await frameAt(m, Math.min(+from + 0.15, Math.max(0, m.dur - 0.1))); if (dead) return; shotUrls.current[k] = URL.createObjectURL(b); setShots({ ...shotUrls.current }); } catch (e) { /* ใช้รูปปกของวิดีโอ */ } } }, 500);
    return () => { dead = true; clearTimeout(t); };
  }, [need]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { Object.values(shotUrls.current).forEach((u) => URL.revokeObjectURL(u)); shotUrls.current = {}; }, []);
  const mr = useRef(null), vEl = useRef(new Map()), box = useRef({}), drag = useRef(null), hitRef = useRef(null), stk = useRef(new Map());
  const cv = useRef(null), imgs = useRef(new Map()), vids = useRef(new Map()), ti = useRef(0), prev = useRef(null), ab = useRef(null), au = useRef(null), mus = useRef(null);
  const live = useRef({}); live.current = { clips, o, voices, sel, rec, playing: play };
  const i = Math.min(cur, clips.length - 1), c = clips[i], len = total(clips);
  const [W0, H0] = sizeOf(o.ratio), W = W0 / 2, H = H0 / 2;
  const set = (v) => { setClips((a) => a.map((x, n) => (n === i ? { ...x, ...v } : x))); setRes(null); };
  const opt = (k, v) => { setO(k, v); setRes(null); };

  const getImage = async (id) => { if (!imgs.current.has(id)) { const th = id.endsWith("~"), m = map.get(th ? id.slice(0, -1) : id); if (!m) return null; imgs.current.set(id, await loadImage(th || m.kind === "video" ? m.thumb : m.blob)); } return imgs.current.get(id); };
  const getVideo = (id) => { if (!vids.current.has(id)) { const m = map.get(id); if (!m) return null; const v = document.createElement("video"); v.src = URL.createObjectURL(m.blob); v.playsInline = true; v.preload = "auto"; vids.current.set(id, v); } return vids.current.get(id); };
  useEffect(() => { const v = vids.current; return () => { v.forEach((x) => { x.pause(); URL.revokeObjectURL(x.src); }); v.clear(); if (ab.current) ab.current.abort(); vEl.current.forEach((a) => { a.pause(); URL.revokeObjectURL(a.src); }); vEl.current.clear(); if (mr.current) { mr.current.drop = true; mr.current.stop(); } }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setRes(null); }, [sig]);
  useEffect(() => { setSel(""); }, [i]);
  const getItem = async (it) => { if (it.t === "my") { if (!stk.current.has(it.sid)) stk.current.set(it.sid, await stkImage(it.sid)); return stk.current.get(it.sid); } return getImage(it.m); };
  const pic = (it) => (it.t === "my" ? stk.current.get(it.sid) : imgs.current.get(it.m));
  const voiceEl = (v) => { if (!v.blob) return null; if (!vEl.current.has(v.id)) { const a = new Audio(URL.createObjectURL(v.blob)); a.preload = "auto"; vEl.current.set(v.id, a); } return vEl.current.get(v.id); };
  useEffect(() => { const a = au.current; if (a) a.volume = o.music; }, [o.music, music]);
  const mUrl = useMemo(() => (music ? URL.createObjectURL(music) : ""), [music]);
  useEffect(() => () => { if (mUrl) URL.revokeObjectURL(mUrl); }, [mUrl]);
  const rUrl = useMemo(() => (res ? URL.createObjectURL(res.blob) : ""), [res]);
  useEffect(() => () => { if (rUrl) URL.revokeObjectURL(rUrl); }, [rUrl]);

  const paint = (time, playing) => {
    const { clips: cs, o: op } = live.current, k = at(cs, time), cx = cv.current; if (!k || !cx) return null;
    const cl = cs[k.i];
    const again2 = () => { if (!playing && cv.current) { clearTimeout(paint.t); paint.t = setTimeout(() => cv.current && !live.current.playing && paint(ti.current, false), 60); } };
    const srcs = cl.lay === "wall" ? wallIds(cl).map((id) => { const im = imgs.current.get(id); if (!im) getImage(id).then(again2).catch(() => {}); return im; }) : cells(cl).map((id0) => {
      const id = map.has(id0) ? id0 : cl.m, v = map.get(id).kind === "video" ? getVideo(id) : null, src = v && v.readyState >= 2 ? v : imgs.current.get(id);
      if (!src) getImage(id).then(() => { if (!playing && cv.current) paint(ti.current, false); }).catch(() => {});
      return src;
    });
    if (cl.over && !imgs.current.has(cl.over)) getImage(cl.over).then(() => { if (!playing && cv.current) paint(ti.current, false); }).catch(() => {});
    (cl.items || []).forEach((it) => { if (it.t !== "st" && !pic(it)) getItem(it).then((im) => { if (im && !playing && cv.current) paint(ti.current, false); }).catch(() => {}); });
    box.current = drawFrame(cx.getContext("2d"), cx.width, cx.height, { srcs, still: !playing, gt: time, pic, sel: playing ? "" : live.current.sel, over: cl.over && imgs.current.get(cl.over), c: cl, l: k.l, o: op, prev: playing ? prev.current : null });
    return k;
  };
  // หยุดอยู่: วาดช่วงที่เลือก
  useEffect(() => {
    if (play) return; let dead = false;
    const time = clips.slice(0, i).reduce((s, x) => s + x.dur, 0) + 0.01; ti.current = time; setT(time);
    const vs = c ? playCells(c).filter((id) => map.has(id) && map.get(id).kind === "video").map((id) => [getVideo(id), id === c.m ? c.from || 0 : 0]) : [];
    const go = () => { if (!dead) paint(time, false); };
    vs.forEach(([v, from]) => { v.addEventListener("seeked", go); v.addEventListener("loadeddata", go); v.pause(); v.currentTime = from + 0.01; });
    capFont((c ? c.text + (c.sub || "") : "") + (o.subs || []).map((x) => x.t).join("")).then(go); go();
    return () => { dead = true; vs.forEach(([v]) => { v.removeEventListener("seeked", go); v.removeEventListener("loadeddata", go); }); };
  }, [clips, i, o, play, W, H, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  // เล่น
  useEffect(() => {
    if (!play) return;
    let id = 0, last = performance.now(), on = -1, shown = 0; setSel(""); bus.emit("hush");
    clips.forEach((x) => { (x.lay === "wall" ? wallIds(x) : cells(x)).forEach((id) => getImage(id).catch(() => {})); if (x.over) getImage(x.over).catch(() => {}); });
    prev.current = null; if (au.current) { au.current.currentTime = (ti.current + (live.current.o.mst || 0)) % (au.current.duration || 1e9); au.current.muted = !!live.current.rec; au.current.play().catch(() => {}); }
    const loop = (now) => {
      ti.current += Math.min(0.1, (now - last) / 1000); last = now;
      const cs = live.current.clips;
      if (ti.current >= total(cs)) { ti.current = 0; setCur(0); setPlay(false); return; }
      const k = at(cs, ti.current);
      if (k.i !== on) {
        if (on >= 0) { const b = document.createElement("canvas"); b.width = cv.current.width; b.height = cv.current.height; b.getContext("2d").drawImage(cv.current, 0, 0); prev.current = b; }
        vids.current.forEach((v) => v.pause());
        const cl = cs[k.i];
        for (const id of new Set(playCells(cl))) { if (!map.has(id) || map.get(id).kind !== "video") continue; const v = getVideo(id), main = id === cl.m; v.muted = !main || !!live.current.rec; v.volume = live.current.o.sound; v.currentTime = (main ? cl.from || 0 : 0) + k.l; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); }
        on = k.i; setCur(on);
      }
      let talk = false;
      if (!live.current.rec) for (const v of live.current.voices) {
        const a = voiceEl(v), l = ti.current - v.t; if (!a) continue;
        if (l >= 0 && l < v.dur) { talk = true; if (a.paused && !a.ended) { a.currentTime = l; a.volume = Math.min(1, live.current.o.voice ?? 1); a.play().catch(() => {}); } } else if (!a.paused) a.pause();
      }
      if (au.current) au.current.volume = live.current.o.music * (talk && live.current.o.duck !== false ? 0.28 : 1);
      paint(ti.current, true);
      if (now - shown > 200) { shown = now; setT(ti.current); }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const vs = vids.current, a = au.current;
    return () => { cancelAnimationFrame(id); vs.forEach((v) => v.pause()); if (a) { a.pause(); a.muted = false; } vEl.current.forEach((x) => { x.pause(); x.currentTime = 0; }); };
  }, [play]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (d) => { const j = i + d; if (j < 0 || j >= clips.length) return; setClips((a) => { const b = a.slice(); [b[i], b[j]] = [b[j], b[i]]; return b; }); setCur(j); setRes(null); };
  const drop = (n) => { setPlay(false); setPick(""); setCell(0); onDrop({ c: clips[n], n }); setClips((a) => a.filter((_, k) => k !== n)); setCur(n < i || (n === i && n === clips.length - 1) ? Math.max(0, i - 1) : i); setRes(null); };
  const ci = Math.min(cell, cells(c).length - 1, LAYS[c.lay || ""] - 1), pos = { x: 0.5, y: 0.5, z: 1, ...(c.pos || {})[ci] };
  const setPos = (v) => set({ pos: { ...c.pos, [ci]: { ...pos, ...v } } });
  const setLay = async (k) => { const have = (c.ex || []).filter((id) => map.has(id)).slice(0, LAYS[k] - 1), more = have.length < LAYS[k] - 1 ? await partners(map.get(c.m), k, media, new Set([...have, ...clips.flatMap(cells)])) : []; setCell(0); set({ lay: k, ...(k === "wall" && c.kind === "image" ? { dur: Math.max(c.dur, 6) } : {}), ex: [...have, ...more.filter((id) => !have.includes(id)), ...more].slice(0, LAYS[k] - 1) }); };
  const choose = (m) => { if (pick === "over") addItem({ t: "im", m: m.id, s: 0.45, y: 0.3 }); else if (ci > 0) set({ ex: Array.from({ length: c.lay === "wall" ? cells(c).length - 1 : LAYS[c.lay] - 1 }, (_, n) => (n === ci - 1 ? m.id : (c.ex || [])[n] || c.m)) }); else { const n = mkClip(m, c.text, c.dur); set({ m: n.m, kind: n.kind, dur: n.dur, from: 0 }); } setPick(""); };
  const run = async () => {
    setPlay(false); setErr(""); setRes(null); setEx(0); const a = (ab.current = new AbortController());
    let lock = null; try { lock = navigator.wakeLock ? await navigator.wakeLock.request("screen") : null; } catch (e) { /* ไม่เป็นไร */ }
    try { const r = await exportClip({ clips, media: map, o, music, voices: voices.filter((v) => v.blob), getImage, getItem, onP: setEx, onRetry: () => { setEx(0); toast(T("เครื่องหนักไปหน่อย กำลังลองใหม่แบบเบาเครื่อง")); }, signal: a.signal }); setRes(r); onMade({ blob: r.blob, ext: r.ext, W: r.W, H: r.H, sig }); if (r.noAudio) setErr(T("คลิปนี้ส่งออกแบบไม่มีเสียงบางส่วน เพราะเบราว์เซอร์เปิดเสียงไฟล์นั้นไม่ได้ ใส่เพลงต่อใน CapCut ได้")); else if (r.froze.length) setErr(T("มีวิดีโอ {a} ไฟล์ที่เบราว์เซอร์นี้เปิดไม่ได้ เลยใช้ภาพนิ่งแทนช็อตนั้น", { a: r.froze.length })); }
    catch (e) {
      const m = String((e && e.message) || "");
      if (m === "stop") { /* ผู้ใช้กดยกเลิก */ }
      else if (m === "noenc") setErr(T("เบราว์เซอร์นี้สร้างไฟล์วิดีโอไม่ได้ ลองเปิดใน Chrome หรือส่งรูปไป CapCut แทน"));
      else if (m.startsWith("nodec:")) setErr(T("อ่านวิดีโอ “{a}” ไม่ได้ในเบราว์เซอร์นี้ เปลี่ยนวิดีโอหรือส่งไปตัดใน CapCut แทน", { a: m.slice(6) }));
      else setErr(T("สร้างคลิปไม่สำเร็จ ลองคัดช็อตออกให้คลิปสั้นลง หรือปิดแอปอื่นก่อน") + " (" + m.replace(/^fail:/, "") + ")");
    }
    if (lock) lock.release().catch(() => {});
    setEx(null);
  };
  const file = () => new File([res.blob], "clip-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") + "." + res.ext, { type: res.blob.type });
  const share = async () => { const f = file(); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else down(f, f.name); } catch (x) { if (x && x.name !== "AbortError") down(f, f.name); } };
  const copy = async () => { const s = clips.flatMap((x) => [x.text, o.look === "quote" ? x.sub : ""]).filter(Boolean).join("\n"); try { await navigator.clipboard.writeText(s); toast(T("คัดลอกข้อความแล้ว")); } catch (e) { setErr(T("คัดลอกไม่ได้ในหน้านี้")); } };
  // ---------- ไมค์ ----------
  const startRec = async () => {
    setErr(""); setPlay(false); setSel(""); setRec("wait"); bus.emit("hush"); let st;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { setRec(null); setErr(e && e.name === "NotAllowedError" ? T("ยังไม่ได้อนุญาตให้ใช้ไมค์ กดรูปแม่กุญแจข้างที่อยู่เว็บ แล้วเปิดไมโครโฟน") : T("เปิดไมค์ไม่ได้ในเครื่องนี้")); return; }
    if (!cv.current || !window.MediaRecorder) { st.getTracks().forEach((x) => x.stop()); setRec(null); if (cv.current) setErr(T("เปิดไมค์ไม่ได้ในเครื่องนี้")); return; }
    const r = new MediaRecorder(st), ch = [], t0 = r1(ti.current), at0 = Date.now(); mr.current = r;
    const tm = setInterval(() => setRec({ s: (Date.now() - at0) / 1000 }), 250);
    r.ondataavailable = (e) => { if (e.data.size) ch.push(e.data); };
    r.onstop = async () => {
      clearInterval(tm); st.getTracks().forEach((x) => x.stop()); mr.current = null; if (r.drop) return; setPlay(false); setRec("wait");
      try {
        const raw = new File([new Blob(ch, { type: r.mimeType })], "voice", { type: r.mimeType }), b = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await raw.arrayBuffer());
        if (b.duration < 0.3) throw new Error("short");
        const out = await toMp3(raw).catch(() => raw); await addVoice(out, t0, Math.round(b.duration * 100) / 100); toast(T("เก็บเสียงพูดแล้ว กด ▶ ฟังได้เลย"));
      } catch (e) { setErr(e && e.name === "QuotaExceededError" ? T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน") : T("อัดเสียงไม่สำเร็จ ลองอีกครั้ง")); }
      setRec(null);
    };
    live.current.rec = { s: 0 }; setRec({ s: 0 }); r.start(); setPlay(true);
  };
  const onRec = () => { if (mr.current) mr.current.stop(); else startRec(); };
  // ยืดช่วงที่เป็นรูปให้คลิปยาวเท่าเสียงพูด
  const fitTo = (end) => { const im = clips.filter((x) => x.kind === "image"); if (!im.length) { setErr(T("ช่วงทั้งหมดเป็นวิดีโอ ยืดให้ไม่ได้ เพิ่มรูปหรือวิดีโออีกช่วงแทน")); return; } const more = (end - len) / im.length; setClips((a) => a.map((x) => (x.kind === "image" ? { ...x, dur: Math.ceil((x.dur + more) * 10) / 10 } : x))); };
  // ---------- ลากข้อความ ภาพซ้อน สติกเกอร์ บนภาพตัวอย่าง ----------
  const items = c.items || [], one = sel && sel !== "text" ? items.find((x) => x.id === sel) : null;
  const pt = (e) => { const q = cv.current.getBoundingClientRect(); return [((e.clientX - q.left) / q.width) * W, ((e.clientY - q.top) / q.height) * H]; };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const hit = (q) => {
    if (play || rec || ex !== null) return null; const b = box.current, on = sel && b[sel];
    if (on) { const n = grips(on, W, H), dx = far(q, n.x), dz = far(q, n.z); if (Math.min(dx, dz) < n.R * 1.7) return [sel, dx < dz ? "x" : "z"]; }
    const pad = Math.min(W, H) * 0.02, k = [sel, "text", ...items.map((x) => x.id).reverse()].find((n) => n && b[n] && Math.abs(q[0] - b[n].x) < b[n].w / 2 + pad && Math.abs(q[1] - b[n].y) < b[n].h / 2 + pad); return k ? [k, "move"] : null;
  };
  hitRef.current = (e) => hit(pt(e));
  useEffect(() => { const k = cv.current, f = (e) => { if (e.touches.length === 1 && hitRef.current(e.touches[0])) e.preventDefault(); }; k.addEventListener("touchstart", f, { passive: false }); return () => k.removeEventListener("touchstart", f); }, []);
  const put = (k, v) => (k === "text" ? set({ tp: v }) : set({ items: items.map((x) => (x.id === k ? { ...x, x: v.x, y: v.y, s: v.k } : x)) }));
  const wipe = (k) => { setSel(""); if (k === "text") set({ text: "", sub: "", tp: undefined }); else set({ items: items.filter((x) => x.id !== k) }); };
  const grab = (e) => {
    const q = pt(e), h = hit(q); if (!h) { setSel(""); return; } const [k, how] = h; if (how === "x") { wipe(k); return; }
    const b = box.current[k], it = items.find((x) => x.id === k), now = k === "text" ? c.tp || { x: b.x / W, y: b.y / H, k: 1 } : { x: it.x, y: it.y, k: it.s };
    setSel(k); setTl(k === "text" ? "text" : it.t === "im" ? "over" : "st"); drag.current = { k, how, q, now, d: Math.max(12, far(q, [b.x, b.y])) }; cv.current.setPointerCapture(e.pointerId);
  };
  const dragTo = (e) => {
    const d = drag.current; if (!d) return; const q = pt(e);
    if (d.how === "z") { const [a, b] = d.k === "text" ? [0.4, 3] : [0.06, 2]; put(d.k, { ...d.now, k: Math.min(b, Math.max(a, (d.now.k * far(q, [d.now.x * W, d.now.y * H])) / d.d)) }); return; }
    if (!d.on && far(q, d.q) < 4) return; d.on = true; let x = Math.min(1, Math.max(0, d.now.x + (q[0] - d.q[0]) / W)); if (Math.abs(x - 0.5) < 0.02) x = 0.5;
    put(d.k, { ...d.now, x, y: Math.min(0.98, Math.max(0.02, d.now.y + (q[1] - d.q[1]) / H)) });
  };
  const drop1 = () => { drag.current = null; };
  const addItem = (v) => { if (items.length >= 12) { toast(T("ใส่ได้ไม่เกิน {a} ชิ้นต่อช่วง", { a: 12 })); return; } const it = { id: uid(), x: 0.5, y: 0.4, s: 0.3, ...v }; setPlay(false); set({ items: [...items, it] }); setSel(it.id); };
  // ---------- ใช้กับทุกช่วง / AI ปรับแสง ----------
  const toAll = (keys) => { setClips((a) => a.map((x) => ({ ...x, ...Object.fromEntries(keys.map((k) => [k, c[k]])) }))); toast(T("ใช้กับทุกช่วงแล้ว")); };
  const allBtn = (keys) => clips.length > 1 && <button type="button" className="btn-pill sm" onClick={() => toAll(keys)}>{T("ใช้แบบนี้ทุกช่วง")}</button>;
  const adj = { b: 0, c: 0, s: 0, w: 0, ...c.adj };
  const aiAdj = async (every) => {
    setNote(T("AI กำลังดูภาพ…"));
    try { const m2 = new Map(); for (const x of every ? clips : [c]) m2.set(x.id, autoAdj(await look(await getImage(x.m), null, false))); setClips((a) => a.map((x) => (m2.has(x.id) ? { ...x, adj: m2.get(x.id) } : x))); toast(T("AI ปรับแสงสีให้แล้ว")); } catch (e) { setErr(T("AI ปรับไม่สำเร็จ ลองอีกครั้ง")); }
    setNote("");
  };
  // จัดครอปรูปทุกช่วงให้เห็นตัวเด่น
  const aiPos = async () => {
    setErr(""); const m2 = new Map(), im = clips.filter((x) => x.kind === "image" && !x.lay);
    try { for (const [n, x] of im.entries()) { const say = T("AI กำลังดูรูป {a}/{b}", { a: n + 1, b: im.length }); setNote(say); const g = await getImage(x.m); m2.set(x.id, clipPos(g, await look(g, (e) => setNote(e.ev === "load" ? T("กำลังโหลด AI ครั้งแรก… {a} MB", { a: Math.round(e.mb) }) : say)), W / H)); } setClips((a) => a.map((x) => (m2.has(x.id) ? { ...x, pos: { ...x.pos, 0: m2.get(x.id) } } : x))); toast(T("จัดภาพให้เห็นตัวเด่นแล้ว")); }
    catch (e) { setErr(T("AI จัดไม่สำเร็จ ลองอีกครั้ง")); }
    setNote("");
  };
  // คำบรรยาย: 1 บรรทัด = 1 ช่วงคำพูด จับเวลาให้ตามเสียงที่อัด
  const makeSubs = async () => {
    const ls = sub.split("\n").map((x) => x.trim()).filter(Boolean); if (!ls.length) { opt("subs", []); return; }
    let seg = []; const vs = voices.filter((v) => v.blob); if (vs.length) { setNote(T("AI กำลังฟังเสียงพูด…")); for (const v of vs) try { (await speech(v.blob)).at.forEach(([a, b]) => seg.push([a + v.t, b + v.t])); } catch (e) { /* ใช้เวลาตามความยาวข้อความ */ } setNote(""); }
    seg = seg.filter(([a]) => a < len).sort((a, b) => a[0] - b[0]); opt("subs", timeSubs(ls, len, seg)); toast(seg.length ? T("จับเวลาคำบรรยายตามเสียงพูดแล้ว") : T("แบ่งเวลาคำบรรยายให้แล้ว"));
  };
  const nudge = (n, d) => opt("subs", o.subs.map((x, k) => { const t0 = Math.max(0, r1(o.subs[n].a + d)); return k === n ? { ...x, a: t0, b: Math.max(t0 + 0.3, x.b) } : k === n - 1 && Math.abs(x.b - o.subs[n].a) < 0.01 ? { ...x, b: Math.max(x.a + 0.2, t0) } : x; }));
  const src = map.get(c.m), maxDur = c.kind === "video" ? Math.max(0.5, r1(src.dur - (c.from || 0))) : 10;

  return (
    <>
      <div className="sm-strip cu-strip" data-lenis-prevent>
        {clips.map((x, n) => <span key={x.id} className="cu-th"><button type="button" className={n === i ? "on" : ""} aria-label={T("ช่วงที่ {a}", { a: n + 1 })} onClick={() => { setPlay(false); setCur(n); setPick(""); setCell(0); }}><img src={shots[x.m + "@" + x.from] || url(map.get(x.m))} alt="" /><b>{r1(x.dur)}s</b></button><button type="button" className="cu-x" disabled={ex !== null} aria-label={T("เอาช่วงที่ {a} ออก", { a: n + 1 })} onClick={() => drop(n)}><i aria-hidden="true">✕</i></button></span>)}
        <button type="button" className="add" onClick={onAdd} aria-label={T("เพิ่มรูป")}>＋</button>
      </div>
      <div className="sm-main">
        <div className="cu-pv">
          <canvas ref={cv} width={W} height={H} className="cu-cv" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={T("ตัวอย่างคลิป")} onPointerDown={grab} onPointerMove={dragTo} onPointerUp={drop1} onPointerCancel={drop1} />
          {mUrl && <audio ref={au} src={mUrl} loop />}
          <div className="cu-play"><button type="button" className="btn-ink" disabled={ex !== null || !!rec} onClick={() => setPlay((v) => !v)}>{play ? T("❚❚ หยุด") : T("▶ เล่นดู")}</button><span translate="no">{fmt(t)} / {fmt(len)}</span></div>
          <div className="cl-chips cu-size" role="group" aria-label={T("ขนาดคลิป")}>{[["9:16", "แนวตั้ง", 10, 17], ["16:9", "แนวนอน", 18, 10], ["1:1", "จัตุรัส", 14, 14]].map(([k, l, w, h]) => <button key={k} type="button" disabled={!!rec || ex !== null} className={o.ratio === k ? "on" : ""} aria-pressed={o.ratio === k} onClick={() => opt("ratio", k)}><i style={{ width: w, height: h }} aria-hidden="true" />{T(l)}</button>)}<button type="button" disabled={!!rec || ex !== null} className={!["9:16", "16:9", "1:1"].includes(o.ratio) ? "on" : ""} onClick={() => setTl("ratio")}>{T("ปรับเอง")}</button></div>
          {map.get(c.m).w > 0 && (W0 > H0) !== (map.get(c.m).w > map.get(c.m).h) && !c.lay && <div className="cl-chips cu-size">{[["fill", "ครอปเต็มจอ"], ["all", "เห็นทั้งรูป"]].map(([k, l]) => <button key={k} type="button" className={o.fit === k ? "on" : ""} aria-pressed={o.fit === k} onClick={() => opt("fit", k)}>{T(l)}</button>)}</div>}
        </div>
        <div className="cu-side">
        <div className="cu-tb" role="toolbar" aria-label={T("เครื่องมือตัดต่อ")} data-lenis-prevent>
          {BAR.map(([k, l, ic]) => <button key={k} type="button" className={tl === k ? "on" : ""} aria-pressed={tl === k} disabled={!!rec && k !== "mic"} onClick={(e) => { setTl(k); setPick(""); e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }}><span aria-hidden="true">{ic}</span>{T(l)}</button>)}
        </div>
        <div className="sm-f" data-tool={tl}>
          {tl === "edit" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <label>{T("ความยาว {a} วินาที", { a: r1(c.dur) })}<input type="range" min="0.5" max={Math.min(maxDur, 30)} step="0.1" value={c.dur} onChange={(e) => set({ dur: +e.target.value })} /></label>
            {c.kind === "video" && <label>{T("เริ่มที่วินาที {a}", { a: c.from || 0 })}<input type="range" min="0" max={Math.max(0, r1(src.dur - 0.5))} step="0.1" value={c.from || 0} onChange={(e) => { const f = +e.target.value; set({ from: f, dur: r1(Math.max(0.5, Math.min(c.dur, src.dur - f))) }); }} /></label>}
            <div className="cl-chips" role="group" aria-label={T("จัดวางรูป")}>{LAY_T.map(([k, l]) => <button key={k} type="button" className={(c.lay || "") === k ? "on" : ""} aria-pressed={(c.lay || "") === k} onClick={() => setLay(k)}>{T(l)}</button>)}</div>
            {c.lay && <div className="sm-strip cu-cells">{cells(c).map((id, n) => <button key={n} type="button" className={n === ci ? "on" : ""} aria-label={T("รูปที่ {a}", { a: n + 1 })} aria-pressed={n === ci} onClick={() => { setCell(n); setPick(""); }}><img src={url(map.get(id) || src)} alt="" /><b>{n + 1}</b></button>)}</div>}
            {(c.lay || o.fit === "fill") && <details className="cu-pos"><summary>{c.lay ? T("ขยับ/ซูมรูปที่ {a}", { a: ci + 1 }) : T("ขยับ/ซูมรูป")}</summary>
              <label>{T("ซูม")}<input type="range" min="1" max="3" step="0.05" value={pos.z} onChange={(e) => setPos({ z: +e.target.value })} /></label>
              <label>{T("ซ้าย-ขวา")}<input type="range" min="0" max="1" step="0.01" value={pos.x} onChange={(e) => setPos({ x: +e.target.value })} /></label>
              <label>{T("ขึ้น-ลง")}<input type="range" min="0" max="1" step="0.01" value={pos.y} onChange={(e) => setPos({ y: +e.target.value })} /></label>
            </details>}
            {o.fit === "fill" && clips.some((x) => x.kind === "image" && !x.lay) && <div className="cl-chips"><button type="button" className="on" disabled={!!note} onClick={aiPos}>{note || T("✨ AI จัดรูปให้เห็นตัวเด่น")}</button></div>}
            <div className="cl-chips">
              <button type="button" onClick={() => move(-1)} disabled={i === 0}>{T("← เลื่อนไปก่อน")}</button>
              <button type="button" onClick={() => move(1)} disabled={i === clips.length - 1}>{T("เลื่อนไปหลัง →")}</button>
              <button type="button" className={pick === "swap" ? "on" : ""} onClick={() => setPick(pick === "swap" ? "" : "swap")}>{c.lay ? T("เปลี่ยนรูปที่ {a}", { a: ci + 1 }) : T("เปลี่ยนรูป")}</button>
              {c.kind === "video" && src.dur >= 6 && <button type="button" disabled={busy} onClick={() => onSplit(i)}>{T("✨ แบ่งเป็นหลายช่วงเด็ด")}</button>}
              <button type="button" onClick={() => drop(i)}>{T("เอาช่วงนี้ออก")}</button>
            </div>
            {pick && <div className="cu-grid sm2" data-lenis-prevent>{media.filter((m) => pick === "swap" || m.kind === "image").sort((a, b) => (pick === "over" ? (b.cat === "meme") - (a.cat === "meme") : 0)).map((m) => <button key={m.id} type="button" aria-label={m.name} onClick={() => choose(m)}><img src={url(m)} alt="" loading="lazy" /></button>)}</div>}
            <label className="ck"><input type="checkbox" checked={o.move} onChange={(e) => opt("move", e.target.checked)} /> {T("ซูมรูปช้า ๆ")}</label>
          </fieldset>}
          {tl === "text" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <label>{T("ข้อความบนคลิป")}<textarea rows="2" value={c.text} onChange={(e) => set({ text: e.target.value })} /></label>
            {o.look === "quote" && <label>{T("คำแปลอังกฤษ")}<textarea rows="2" value={c.sub || ""} onChange={(e) => set({ sub: e.target.value })} /></label>}
            <p className="cp-note">{T("แตะข้อความบนภาพเพื่อย้าย ย่อ/ขยาย หรือลบ")}</p>
            {c.tp && <div className="cl-chips"><button type="button" onClick={() => { set({ tp: undefined }); setSel(""); }}>{T("กลับตำแหน่งเดิม")}</button><button type="button" onClick={() => toAll(["tp"])}>{T("ใช้ตำแหน่งนี้ทุกช่วง")}</button></div>}
            <div className="cl-chips" role="group" aria-label={T("แบบข้อความ")}>{LOOKS.map(([k, l]) => <button key={k} type="button" className={o.look === k ? "on" : ""} aria-pressed={o.look === k} onClick={() => opt("look", k)}>{T(l)}</button>)}</div>
            <div className="cl-chips" role="group" aria-label={T("ตำแหน่งข้อความ")}>{[["top", "ข้อความบน"], ["mid", "กลาง"], ["low", "ล่าง"]].map(([k, l]) => <button key={k} type="button" className={o.cap === k ? "on" : ""} onClick={() => { opt("cap", k); if (c.tp) set({ tp: undefined }); }}>{T(l)}</button>)}</div>
          </fieldset>}
          {tl === "audio" && <SoundPanel {...{ music, setMusic, o, opt, media, url, clips, setErr, voices }} />}
          {tl === "mic" && <MicPanel {...{ rec, onRec, i, voices, o, opt, len }} upd={updVoice} rm={(id) => { const a = vEl.current.get(id); if (a) { a.pause(); vEl.current.delete(id); } rmVoice(id); }} onFit={fitTo} />}
          {tl === "fx" && <><fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <div className="cl-chips" role="group" aria-label={T("เอฟเฟกต์")}>{EFFECTS.map(([k, l]) => <button key={k} type="button" className={(c.fx || "") === k ? "on" : ""} aria-pressed={(c.fx || "") === k} onClick={() => set({ fx: k })}>{T(l)}</button>)}</div>
            {allBtn(["fx"])}</fieldset>
            <fieldset><legend>{T("ตอนเปลี่ยนช่วง")}</legend><div className="cl-chips" role="group" aria-label={T("ตอนเปลี่ยนช่วง")}>{TRANS.map(([k, l]) => { const on = (o.tr ?? (o.fade ? "fade" : "")) === k; return <button key={k} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => { opt("tr", k); setClips((a) => a.map((x) => (x.tr !== undefined ? { ...x, tr: undefined } : x))); }}>{T(l)}</button>; })}</div></fieldset></>}
          {tl === "over" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <div className="cl-chips"><button type="button" className={pick === "over" ? "on" : ""} onClick={() => setPick(pick === "over" ? "" : "over")}>{T("＋ ซ้อนรูปหรือมีม")}</button>
              <a className="cu-a" href={pinUrl((c.text ? c.text.slice(0, 40) + " " : "") + "มีม")} target="_blank" rel="noopener noreferrer">📌 {T("หามีมให้ช่วงนี้")}</a>
            {one && one.t === "im" && <button type="button" onClick={() => wipe(one.id)}>{T("ลบชิ้นนี้")}</button>}</div>
            <p className="cp-note">{T("ลากบนภาพเพื่อย้าย · จุดเขียวย่อ/ขยาย · กด ✕ เพื่อลบ")}</p>
            {c.over && <div className="cl-chips" role="group" aria-label={T("ตำแหน่งมีม")}>{[["tl", "↖"], ["tr", "↗"], ["ml", "←"], ["mr", "→"]].map(([k, l]) => <button key={k} type="button" className={c.opos === k ? "on" : ""} onClick={() => set({ opos: k })}>{l}</button>)}<button type="button" onClick={() => set({ over: "" })}>{T("เอามีมออก")}</button></div>}
            {pick && <div className="cu-grid sm2" data-lenis-prevent>{media.filter((m) => pick === "swap" || m.kind === "image").sort((a, b) => (pick === "over" ? (b.cat === "meme") - (a.cat === "meme") : 0)).map((m) => <button key={m.id} type="button" aria-label={m.name} onClick={() => choose(m)}><img src={url(m)} alt="" loading="lazy" /></button>)}</div>}
          </fieldset>}
          {tl === "st" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            <div className="cl-stk" data-lenis-prevent>{mine.map((m) => <MyStk key={m.id} m={m} onClick={() => addItem({ t: "my", sid: m.id })} />)}{STICKERS.map((x) => <button key={x.k} type="button" aria-label={T(x.t)} onClick={() => addItem({ t: "st", k: x.k, c: "#ffffff", s: 0.24 })}><Pv kind={x.k} /></button>)}</div>
            {one && one.t === "st" && <label className="cu-col">{T("สี")}<input type="color" value={one.c || "#ffffff"} onChange={(e) => set({ items: items.map((x) => (x.id === one.id ? { ...x, c: e.target.value } : x)) })} /></label>}
            <p className="cp-note">{T("ลากบนภาพเพื่อย้าย · จุดเขียวย่อ/ขยาย · กด ✕ เพื่อลบ")}</p></fieldset>}
          {tl === "subs" && <fieldset><legend>{T("คำบรรยาย")}</legend>
            <label>{T("พิมพ์สิ่งที่พูด 1 บรรทัดต่อ 1 จังหวะ")}<textarea rows="4" value={sub} onChange={(e) => setSub(e.target.value)} /></label>
            <div className="cl-chips"><button type="button" className="on" disabled={!!note || !sub.trim()} onClick={makeSubs}>{note || (voices.length ? T("✨ จับเวลาให้ตรงเสียงพูด") : T("✨ แบ่งเวลาให้"))}</button>{(o.subs || []).length > 0 && <button type="button" onClick={() => { opt("subs", []); setSub(""); }}>{T("เอาคำบรรยายออก")}</button>}</div>
            {(o.subs || []).map((x, n) => <div key={n} className="cu-sb"><button type="button" aria-label={T("เร็วขึ้น")} onClick={() => nudge(n, -0.2)}>−</button><span translate="no">{r1(x.a)}s</span><button type="button" aria-label={T("ช้าลง")} onClick={() => nudge(n, 0.2)}>＋</button><b>{x.t}</b></div>)}</fieldset>}
          {tl === "filter" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            {!canFilter && <p className="cp-note">{T("เบราว์เซอร์นี้ใช้ฟิลเตอร์ได้ไม่ครบ ลองเปิดใน Chrome")}</p>}
            <div className="cu-fl" role="group" aria-label={T("ฟิลเตอร์")}>{FILTERS.map(([k, l, css, w]) => <button key={k} type="button" className={(c.fl || "") === k ? "on" : ""} aria-pressed={(c.fl || "") === k} onClick={() => set({ fl: k })}><span><img src={url(src)} alt="" style={{ filter: css || "none" }} />{w ? <i style={{ background: w > 0 ? "#ff9a3c" : "#3c8cff", opacity: Math.abs(w) * 0.7 }} /> : null}</span>{T(l)}</button>)}</div>
            {allBtn(["fl"])}</fieldset>}
          {tl === "adj" && <fieldset><legend>{T("ช่วงที่ {a}", { a: i + 1 })}</legend>
            {note ? <p className="cu-busy" role="status">{note}</p> : <div className="cl-chips"><button type="button" className="on" onClick={() => aiAdj(false)}>{T("✨ AI ปรับแสงสีให้")}</button>{clips.length > 1 && <button type="button" onClick={() => aiAdj(true)}>{T("✨ ปรับให้ทุกช่วง")}</button>}{c.adj && <button type="button" onClick={() => set({ adj: undefined })}>{T("คืนค่าเดิม")}</button>}</div>}
            {[["b", "ความสว่าง"], ["c", "ความเข้มแสงเงา"], ["s", "ความสดของสี"], ["w", "เย็น-อุ่น"]].map(([k, l]) => <label key={k}>{T(l)} {adj[k]}<input type="range" min="-50" max="50" step="1" value={adj[k]} onChange={(e) => set({ adj: { ...adj, [k]: +e.target.value } })} /></label>)}
            {allBtn(["adj"])}</fieldset>}
          {tl === "ratio" && <fieldset><legend>{T("ใช้กับทั้งคลิป")}</legend>
            <div className="cl-chips" role="group" aria-label={T("สัดส่วน")}>{Object.keys(RATIOS).map((k) => <button key={k} type="button" className={o.ratio === k ? "on" : ""} onClick={() => opt("ratio", k)}>{k}</button>)}</div>
            <label>{T("ปรับความกว้างเอง")} {W0}×{H0}<input type="range" min="0.56" max="1.78" step="0.01" value={Math.round((W0 / H0) * 100) / 100} onChange={(e) => opt("ratio", "x" + (+e.target.value).toFixed(2))} /></label>
            <div className="cl-chips" role="group" aria-label={T("ความคมชัด")}><button type="button" className={o.small ? "on" : ""} onClick={() => opt("small", true)}>{T("720p เร็วกว่า")}</button><button type="button" className={!o.small ? "on" : ""} onClick={() => opt("small", false)}>{T("1080p ชัดกว่า")}</button></div>
          </fieldset>}
          {tl === "bg" && <fieldset><legend>{T("ใช้กับทั้งคลิป")}</legend>
            <div className="cl-chips">{[["fill", "เต็มจอ"], ["all", "เห็นทั้งรูป"]].map(([k, l]) => <button key={k} type="button" className={o.fit === k ? "on" : ""} onClick={() => opt("fit", k)}>{T(l)}</button>)}</div>
            {o.fit === "all" ? <div className="cl-chips" role="group" aria-label={T("พื้นหลัง")}>{BGS.map(([k, l]) => <button key={k} type="button" className={(o.bg || "") === k ? "on" : ""} aria-pressed={(o.bg || "") === k} onClick={() => opt("bg", k)}>{k && <i className="cu-dot" style={{ background: k }} />}{T(l)}</button>)}</div> : <p className="cp-note">{T("เลือก “เห็นทั้งรูป” ก่อน ถึงจะเห็นพื้นหลังรอบรูป")}</p>}</fieldset>}
        </div>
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
