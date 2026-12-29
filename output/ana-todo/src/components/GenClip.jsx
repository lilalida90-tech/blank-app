import { useEffect, useRef, useState } from "react";
import { toast } from "../lib/store.js";
import { uid } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { sizeOf, total, exportClip, wallIds, drawFrame, capFont } from "../lib/cutrender.js";
import { loadImage } from "../lib/cutlib.js";
import { autoPlan, talkPlan, scan, best, frameAt, beats, toBeat, tidy } from "../lib/cutsmart.js";
import { understand, placeOf, weave, spread, makeSheet, makePrompt, readPlan } from "../lib/genplan.js";
import { stkImage } from "../lib/myassets.js";
import { SoundPanel } from "./CutAudio.jsx";
import { recap } from "../lib/genplan.js";
import MyTpls from "./MyTpls.jsx";
import { tplOf, defTpl, dress, tplSong, follow, shots as tplShots, shotsOf, lookOf } from "../lib/cuttpl.js";
import { getFile } from "../lib/packs.js";

const pull = async (map, id) => { const th = id.endsWith("~"), m = map.get(th ? id.slice(0, -1) : id); return m ? loadImage(th || m.kind === "video" ? m.thumb : m.blob) : null; };

// AI ทำทั้งคลิป: ใส่ไฟล์ + บอกสิ่งที่อยากได้ → เจน → ตรวจทีละช็อต → เรนเดอร์
const STEPS = ["ใส่คลิป + ภาพ", "เจนให้", "ตรวจทีละช็อต", "เรนเดอร์"];
const HINTS = ["โทนฮีลใจ ช้า ๆ", "สนุก ตัดเร็ว", "โทนฟิล์ม", "ตัดช่วงเงียบ", "ยาว 30 วิ", "ไม่จำกัดเวลา", "แนวนอน"];
const r1 = (x) => Math.round(x * 10) / 10;
const down = (b, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const shot = (m, q) => ({ id: uid(), m: m.id, kind: m.kind, from: m.kind === "video" ? q.from : 0, dur: q.dur, text: q.text || "", sub: q.sub || "", over: "", opos: "tr", fl: q.fl || "", fx: q.fx || "" });

// รูปเล็กของช็อต: โหลดเฉพาะที่เลื่อนมาเห็น ทีละ 2 รูป จะได้ไม่หน่วง
const TH = new Map(), Q = []; let going = 0;
const pump = () => { while (going < 2 && Q.length) { const j = Q.shift(); if (j.dead) continue; going++; frameAt(j.m, j.t).then((b) => { if (TH.size > 240) { const [k, u] = TH.entries().next().value; URL.revokeObjectURL(u); TH.delete(k); } TH.set(j.k, URL.createObjectURL(b)); if (!j.dead) j.f(TH.get(j.k)); }).catch(() => {}).finally(() => { going--; pump(); }); } };
function useThumb(c, m, on) {
  const el = useRef(null), k = m.id + "@" + c.from, [u, setU] = useState(() => TH.get(k) || ""), [see, setSee] = useState(false);
  useEffect(() => { const e = el.current; if (!e) return; const io = new IntersectionObserver((a) => { if (a.some((x) => x.isIntersecting)) { setSee(true); io.disconnect(); } }, { rootMargin: "300px" }); io.observe(e); return () => io.disconnect(); }, []);
  useEffect(() => { if (!on || !see) return; if (TH.has(k)) { setU(TH.get(k)); return; } const j = { k, m, t: Math.min(c.from + 0.15, Math.max(0, m.dur - 0.1)), f: setU }; Q.push(j); pump(); return () => { j.dead = true; }; }, [k, see, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return [el, u];
}
const WHY = { dup: "ภาพซ้ำ", weak: "เบลอ มืด หรือสั่น", time: "เกินเวลา" };

export default function GenClip({ media, map, url, bring, busy, p, clips, setClips, setO, music: musicNow, setMusic: setMus, voices, guard, apply, sig, onMade, onKeep, onEdit, setErr }) {
  const [step, setStep] = useState(0), [ids, setIds] = useState([]), [notes, setNotes] = useState({}), [ask, setAsk] = useState(() => (defTpl() || {}).ask || ""), [tid, setTid] = useState(() => (defTpl() || {}).id || ""), own = useRef(false), [lines, setLines] = useState("");
  const [lib, setLib] = useState(false), [work, setWork] = useState(""), [info, setInfo] = useState([]), [cl, setCl] = useState(null), [ans, setAns] = useState("");
  const vi = useRef(null), im = useRef(null), gen = useRef(""), alive = useRef(true), tries = useRef({});
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [rem, setRem] = useState([]), [grid, setGrid] = useState(true), [mark2, setMark2] = useState([]), [tlen, setTlen] = useState(0), order = useRef([]);
  const head = useRef(null), was = useRef(0); useEffect(() => { if (was.current !== step) { was.current = step; if (head.current && head.current.offsetParent) window.scrollTo({ top: head.current.getBoundingClientRect().top + window.scrollY - 16, behavior: "smooth" }); } }, [step]);
  const music = musicNow, setMusic = (f) => { own.current = true; setMus(f); };
  const ms = ids.map((i) => map.get(i)).filter(Boolean), vids = ms.filter((m) => m.kind === "video"), pics = ms.filter((m) => m.kind === "image");
  const put = (l) => { setCl(null); setIds((a) => [...new Set([...a, ...l])].slice(0, 60)); };
  const take = async (e) => { const fl = [...(e.target.files || [])]; e.target.value = ""; if (fl.length) put((await bring(fl)).map((m) => m.id)); };
  const un = understand(ask), [style, setStyle] = useState(() => { const t = defTpl(); return !t ? "cut" : t.style !== "wall" && tplShots(t).length ? "rhythm" : t.style; }), wall = style === "wall" || un.wall;
  // แทนที่งานตัดเดิม (ถ้ายังไม่บันทึกจะถามก่อน ยกเว้นงานที่เพิ่งเจนจากหน้านี้เอง)
  const safe = (f) => { if (gen.current && gen.current === cs) f(); else guard(f); };
  const cs = JSON.stringify(p.clips), mark = useRef(false); useEffect(() => { if (mark.current) { mark.current = false; gen.current = cs; } }, [cs]);
  const finish = (out, o, notesOut, f) => { mark.current = true; tries.current = {}; setMark2([]); apply(out, o, f, tid); setInfo(notesOut); setWork(""); setStep(2); };

  const tp = tplOf(tid);
  const pat = tplShots(tp); useEffect(() => { if (style === "rhythm" && !pat.length) setStyle("cut"); }, [tp, style]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickT = (t) => { setCl(null); const was = tp; setTid(t ? t.id : ""); own.current = false; setStyle(!t ? "cut" : t.style !== "wall" && tplShots(t).length ? "rhythm" : t.style); setAsk((a) => (!a || (was && a === was.ask) ? (t ? t.ask : "") : a)); };
  // ตั้งแม่แบบอัตโนมัติใหม่ระหว่างที่หน้านี้เปิดอยู่: ใช้ให้เลยถ้ายังไม่ได้เริ่มกรอก
  const dId = (defTpl() || {}).id || "", dWas = useRef(dId); useEffect(() => { if (dWas.current === dId) return; dWas.current = dId; if (dId && !tid && !ask) pickT(defTpl()); }, [dId]); // eslint-disable-line react-hooks/exhaustive-deps
  // ใส่หน้าตาของแม่แบบ (คำสั่งที่พิมพ์ใหม่ชนะแม่แบบ)
  const withT = (out, o, seen, end = true) => {
    if (!tp) return [out, o]; const base = understand(tp.ask).set, st = understand(ask).set, keep = (k) => (st[k] || "") === (base[k] || "");
    const l = tp.look ? out.map((c) => { const y = dress(tp, c); return { ...y, fl: keep("fl") ? y.fl : c.fl, fx: keep("fx") ? y.fx : c.fx }; }) : out, z = l[l.length - 1]; if (end && tp.end && z && !z.text) l[l.length - 1] = { ...z, text: tp.end };
    const n = { ...o }; Object.keys(tp.o).forEach((k) => { if (n[k] === undefined || ((k === "tr" || k === "look") && keep(k))) n[k] = tp.o[k]; }); return [l, n];
  };
  const run = () => safe(async () => {
    const tf = tp && !own.current ? await tplSong(tp) : null, music = tf || musicNow, mst = tf ? tp.song.mst || 0 : p.o.mst || 0;
    setErr(""); setStep(1); setWork(T("กำลังอ่านสิ่งที่บอก…")); const say = [], warn = (s) => say.push(s); let kept = []; setRem([]);
    try {
      const st = un.set, len = un.len === null ? 30 : un.len || Math.min(120, vids.reduce((s, m) => s + m.dur, 0) * 0.7 + pics.length * 2.4), pace = st.pace || 2.4, picD = r1(Math.max(1.2, Math.min(4, pace)));
      if (wall) {
        let b = null; if (music) { setWork(T("AI กำลังฟังจังหวะเพลง…")); b = await beats(music).catch(() => null); }
        setWork(T("กำลังเรียงรูปลอย…")); const ls = lines.split("\n").map((x) => x.trim()).filter(Boolean); if (tp && tp.end && ls.length < 2) ls.push(tp.end); const r = recap(ms, { notes, len: un.len || 0, T: b && b.T, ph: b ? ((b.at[0] - mst) % b.T + b.T) % b.T : 0, lines: ls });
        if (ms.length < 8) warn(T("มี {a} รูป เลยใช้ซ้ำบ้าง ใส่สัก 12 รูปขึ้นไปจะสวยกว่า", { a: ms.length })); if (ls.length > 2) warn(T("แบบรูปลอยใส่ข้อความได้ 2 บรรทัด คือช่วงเปิดกับช่วงจบ"));
        finish(...withT(r.map((q) => ({ ...shot(q.m, q), cut: true, ...(q.ex ? { lay: "wall", ex: q.ex } : {}) })), { ...(un.ratio ? { ratio: un.ratio } : {}), ...(st.look ? { look: st.look } : {}), cap: "mid", subs: [], mst }, say), say, tf); return;
      }
      let shots = [];
      const rhy = style === "rhythm" && pat.length > 0, ownLen = un.len && un.len !== understand(tp ? tp.ask : "").len ? un.len : 0, ls0 = lines.split("\n").map((x) => x.trim()).filter(Boolean);
      if (rhy) {
        const r = await follow(tp, ms, { len: ownLen, lines: ls0, onP: (a, b) => setWork(T("AI กำลังดูวิดีโอ {a}/{b}", { a, b })) }), base = understand(tp.ask).set, typed = (k) => st[k] && st[k] !== base[k];
        const out = r.out.map((q) => { const { m, from, dur, ...look } = q; return { ...shot(m, q), ...look, ...(typed("fl") ? { fl: st.fl, adj: undefined } : {}), ...(typed("fx") ? { fx: st.fx } : {}), ...(typed("tr") && dur >= 0.6 ? { tr: st.tr } : {}) }; });
        const nT = (k) => out.filter((c) => c.tr === k).length; say.push("✓ " + [T("ทำตามแม่แบบ “{a}” {b} ช็อต {c} วินาที", { a: tp.name, b: out.length, c: Math.round(total(out)) }), nT("flash") && T("แฟลชขาว {a} จุด", { a: nT("flash") }), nT("fade") && T("ค่อย ๆ จาง {a} จุด", { a: nT("fade") }), out.some((c) => c.fx === "punch") && T("ซูมกระแทก {a} จุด", { a: out.filter((c) => c.fx === "punch").length })].filter(Boolean).join(" · "));
        if (ms.length < out.length / 3) warn(T("แม่แบบมี {a} ช็อต แต่ใส่มา {b} ไฟล์ เลยมีภาพซ้ำ", { a: out.length, b: ms.length })); if (r.left) warn(T("ข้อความยาวกว่าจำนวนช็อต เหลือ {a} บรรทัดที่ยังไม่ได้ใส่", { a: r.left }));
        const o2 = { ...tp.o, ...(un.ratio ? { ratio: un.ratio } : {}), ...(typed("look") ? { look: st.look } : {}), subs: [], mst }; delete o2.tr; finish(out, o2, say, tf); return;
      }
      else if (vids.length) {
        if (un.talk) {
          for (const [i, m] of vids.entries()) { setWork(T("AI กำลังฟังเสียงพูด {a}/{b}", { a: i + 1, b: vids.length })); let q = null; try { q = await talkPlan(m); } catch (e) { warn(T("วิดีโอที่ {a} ไม่มีเสียง เลยใช้ทั้งคลิป", { a: i + 1 })); } shots.push(...(q || [{ from: 0, dur: r1(m.dur - 0.05) }]).map((x) => shot(m, x))); }
          if (un.len) { let t = 0; const lim = Math.max(3, len - pics.length * picD), cut = shots.filter((x) => { const go = t < lim; t += x.dur; return go; }); if (cut.length < shots.length) { shots = cut; warn(T("ตัดท้ายออกให้เหลือราว {a} วินาที เช็กว่าไม่มีประโยคสำคัญหาย", { a: Math.round(total(cut)) })); } }
        } else {
          const r = await autoPlan(vids.map((m) => ({ m, c: null })), Math.max(vids.length * 1.2, len - pics.length * picD), (a, b) => setWork(T("AI กำลังดูวิดีโอ {a}/{b}", { a, b })), pace);
          shots = r.out.map((q) => shot(q.m, q)); if (r.bad) warn(T("อ่านวิดีโอไม่ได้ {a} ไฟล์ เลยใช้ช่วงต้นคลิป", { a: r.bad }));
        }
      }
      if (!alive.current) return; setWork(T("กำลังเรียงช็อต…"));
      let out = weave(shots, pics.map((m) => ({ q: shot(m, { dur: picD }), at: placeOf(notes[m.id]) })));
      if (music && un.beat && !un.talk) { setWork(T("AI กำลังฟังจังหวะเพลง…")); const b = await beats(music).catch(() => null); if (b) out = toBeat(out, b, (c) => { const m = map.get(c.m); return m.kind === "video" ? Math.max(0.5, m.dur - c.from) : 10; }, mst); else warn(T("เพลงนี้จับจังหวะไม่ชัด เลยไม่ได้ตัดตามจังหวะ")); }
      out = out.map((c) => ({ ...c, fl: st.fl || "", fx: st.fx || "" }));
      const ls = lines.split("\n").map((x) => x.trim()).filter(Boolean); if (ls.length) { const s = spread(out, ls); out = s.out; if (s.left) warn(T("ข้อความยาวกว่าจำนวนช็อต เหลือ {a} บรรทัดที่ยังไม่ได้ใส่", { a: s.left })); }
      if (un.len !== 0 && total(out) > len * 1.2) { const all = out, r = await slim(out, len, true); if (r.out.length) { out = r.keep; order.current = all.map((c) => c.id); kept = r.out; warn(T("ไฟล์เยอะเกินความยาว AI คัดออก {a} ช็อตให้พอดีราว {b} วินาที เอากลับได้ด้านล่าง", { a: r.out.length, b: Math.round(total(out)) })); } }
      const n = Math.round(total(out)); if (un.len && n < un.len - 3) warn(T("ได้ {a} วินาที เพราะวิดีโอมีช่วงดีพอเท่านี้", { a: n }));
      finish(...withT(out, { ...(un.ratio ? { ratio: un.ratio } : {}), ...(st.tr ? { tr: st.tr } : {}), ...(st.look ? { look: st.look } : {}), subs: [], mst }, say), say, tf); setRem(kept);
    } catch (e) { if (!alive.current) return; setWork(""); setStep(0); setErr(T("AI ตัดไม่สำเร็จ วิดีโอหรือเพลงนี้เปิดไม่ได้ในเบราว์เซอร์นี้")); }
  });
  // ---------- ให้ Claude ช่วยคิด ----------
  const prep = async () => { setErr(""); setCl("load"); try { const mm = ms.slice(0, 26), rb = tp ? await getFile("t:" + tp.id).catch(() => null) : null, rf = rb ? new File([rb], "template-frames.jpg", { type: "image/jpeg" }) : null, b = await makeSheet(mm, (a, n) => alive.current && setWork(T("กำลังเตรียมภาพ {a}/{b}", { a, b: n }))); if (!alive.current) return; setCl({ f: new File([b], "clip-frames.jpg", { type: "image/jpeg" }), t: makePrompt(mm, { ask, notes, lines: lines.trim(), music: !!music, tpl: tp ? tp.name : "", sh: pat, ref: !!rf }), ms: mm, rf }); } catch (e) { setCl(null); setErr(T("เตรียมภาพไม่สำเร็จ ลองอีกครั้ง")); } setWork(""); };
  const copy = async () => { try { await navigator.clipboard.writeText(cl.t); toast(T("คัดลอกคำสั่งแล้ว ไปวางในแชต Claude")); } catch (e) { setErr(T("คัดลอกไม่ได้ในหน้านี้")); } };
  const share = async () => { const l = [cl.f, cl.rf].filter(Boolean), save = () => l.forEach((f) => down(f, f.name)); try { if (navigator.canShare && navigator.canShare({ files: l })) await navigator.share({ files: l }); else save(); } catch (e) { if (!e || e.name !== "AbortError") save(); } };
  const usePlan = () => { const r = readPlan(ans, cl.ms); if (!r) { setErr(T("อ่านคำตอบไม่ได้ คัดลอกคำตอบของ Claude มาให้ครบตั้งแต่ { ถึง }")); return; } setErr(""); safe(() => { finish(r.shots.map((q) => shot(q.m, q)), { ...r.o, subs: [] }, r.skip ? [T("ข้าม {a} ช็อตที่ไม่ตรงกับไฟล์ของเรา", { a: r.skip })] : []); setCl(null); setAns(""); }); };

  // ---------- ตรวจทีละช็อต ----------
  const upd = (id, v) => setClips((a) => a.map((x) => (x.id === id ? { ...x, ...v } : x)));
  const move = (i, d) => setClips((a) => { const b = a.slice(), j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  const again = async (c) => {
    const m = map.get(c.m); setWork(T("กำลังหาช่วงอื่น…"));
    try { const used = clips.filter((x) => x.m === c.m && x.id !== c.id), l = best(await scan(m), c.dur, 12).filter((q) => used.every((x) => q.from + c.dur <= x.from + 0.05 || q.from >= x.from + x.dur - 0.05)), k = (tries.current[c.id] = (tries.current[c.id] || 0) + 1), o = l.filter((q) => Math.abs(q.from - c.from) > 0.3); if (o.length) upd(c.id, { from: o[(k - 1) % o.length].from }); else toast(T("วิดีโอนี้ไม่มีช่วงอื่นที่ดีพอแล้ว")); }
    catch (e) { setErr(T("หาช่วงอื่นไม่ได้")); } setWork("");
  };
  // AI คัดช็อตที่ไม่จำเป็นออก · แตะเอากลับได้ทีละช็อต
  const slim = async (l, len, fill) => tidy(l, map, len, (a, b) => alive.current && setWork(T("AI กำลังดูช็อต {a}/{b}", { a, b })), fill);
  const clean = async () => { setErr(""); try { const r = await slim(clips, tlen); if (!alive.current) return; if (!r.out.length) toast(T("ทุกช็อตดีแล้ว ไม่มีอะไรต้องเอาออก")); else { if (!rem.length) order.current = clips.map((c) => c.id); setRem((a) => [...a, ...r.out]); setMark2([]); setClips(() => r.keep); toast(T("เอาออก {a} ช็อต เหลือ {b} วินาที", { a: r.out.length, b: Math.round(total(r.keep)) })); } } catch (e) { setErr(T("AI ดูช็อตไม่สำเร็จ ลองอีกครั้ง")); } setWork(""); };
  const putBack = (l) => { const o = order.current; setClips((a) => { let b = a.slice(); for (const x of l) { if (b.some((c) => c.id === x.c.id)) continue; const k = o.indexOf(x.c.id); let at = 0; b.forEach((c, i) => { const q = o.indexOf(c.id); if (q >= 0 && q < k) at = i + 1; }); b.splice(at, 0, x.c); } return b; }); setRem((a) => a.filter((x) => !l.includes(x))); };
  const cutMarked = () => { const l = clips.map((c, i) => ({ c, i, why: "me" })).filter((x) => mark2.includes(x.c.id)); if (!rem.length) order.current = clips.map((c) => c.id); setRem((a) => [...a, ...l]); setClips((a) => a.filter((c) => !mark2.includes(c.id))); setMark2([]); };
  const ready = clips.length > 0;
  return (
    <div className="gn">
      <ol className="gn-st" ref={head}>{STEPS.map((s, i) => <li key={s}><button type="button" className={i === step ? "on" : ""} aria-current={i === step ? "step" : undefined} disabled={!!work || i === 1 || (i > 1 && !ready)} onClick={() => setStep(i)}><b>{i + 1}</b>{T(s)}</button></li>)}</ol>

      {step === 0 && <>
        <input ref={vi} type="file" accept="video/*" multiple hidden onChange={take} data-gen="vid" /><input ref={im} type="file" accept="image/*,video/*" multiple hidden onChange={take} data-gen="img" />
        <button type="button" className="gn-drop big" disabled={!!busy} onClick={() => vi.current.click()}><b>{vids.length ? "✓ " + T("วิดีโอ {a} ไฟล์", { a: vids.length }) : T("🎬 ใส่วิดีโอ")}</b><small>{busy || T("กดเลือกได้หลายไฟล์ mp4 mov")}</small></button>
        <button type="button" className="gn-drop" disabled={!!busy} onClick={() => im.current.click()}><b>{pics.length ? "✓ " + T("รูป {a} ไฟล์", { a: pics.length }) : T("＋ ภาพประกอบ")}</b><small>{T("ไม่มีก็ข้ามได้ เลือกได้หลายไฟล์")}</small></button>
        {media.length > 0 && <button type="button" className="btn-pill sm" onClick={() => setLib(!lib)}>{lib ? T("ปิดคลังรูป") : T("📁 เลือกจากคลังรูป")}</button>}
        {lib && <div className="cu-grid sm2" data-lenis-prevent>{media.map((m) => <button key={m.id} type="button" aria-label={m.name} aria-pressed={ids.includes(m.id)} className={ids.includes(m.id) ? "on" : ""} onClick={() => (ids.includes(m.id) ? setIds((a) => a.filter((x) => x !== m.id)) : put([m.id]))}><img src={url(m)} alt="" loading="lazy" />{m.kind === "video" && <em>▶ {Math.round(m.dur)}s</em>}</button>)}</div>}
        {ms.length > 0 && <ul className="gn-files">{ms.map((m) => <li key={m.id}><img src={url(m)} alt="" /><div><b translate="no">{m.name}</b>{m.kind === "image" ? <input value={notes[m.id] || ""} onChange={(e) => { setCl(null); setNotes((n) => ({ ...n, [m.id]: e.target.value })); }} placeholder={T("ใช้ตอนไหน เช่น ต้นคลิป ท้ายคลิป วินาทีที่ 10")} aria-label={T("ใช้รูปนี้ตอนไหน")} /> : <small>{r1(m.dur)}s</small>}</div><button type="button" onClick={() => { setCl(null); setIds((a) => a.filter((x) => x !== m.id)); }} aria-label={T("เอา {a} ออก", { a: m.name })}>✕</button></li>)}</ul>}
        {tp && <p className="gn-tp">⭐ <span>{T("ใช้แม่แบบ")} <b translate="no">{tp.name}</b></span><button type="button" className="btn-pill sm" onClick={() => pickT(null)}>{T("ไม่ใช้")}</button></p>}
        <MyTpls cur={tid} setErr={setErr} useLabel={T("เลือก")} onUse={pickT} onSaved={pickT} />
        {tp && tp.style !== "wall" && !pat.length && <p className="gn-un gn-no">{T("แม่แบบนี้จำแค่โทนสี ฟอนต์ และขนาด ยังไม่มีจังหวะตัด AI เลยตัดแบบทั่วไป ถ้าอยากให้ตัดตาม เปิดกล่องแม่แบบแล้วกด “แนบตัวอย่างให้แม่แบบนี้”")}</p>}
        <div className="gn-sty" role="group" aria-label={T("แบบคลิป")}>{[["cut", "🎬", "ตัดช่วงเด็ด", "เล่าเรื่องจากวิดีโอและรูป"], ["wall", "🌌", "รูปลอย", "รูปผุดในความมืด พุ่งเข้าหา แล้วสลับเร็ว"], ...(pat.length ? [["rhythm", "🎞️", "ตามแม่แบบ", "จังหวะ เอฟเฟกต์ และโทนเดียวกับแม่แบบ"]] : [])].reverse().map(([k, ic, l, d]) => <button key={k} type="button" className={(wall ? "wall" : style) === k ? "on" : ""} aria-pressed={(wall ? "wall" : style) === k} onClick={() => setStyle(k)}><b>{ic} {T(l)}</b><small>{T(d)}</small></button>)}</div>
        {wall && <p className="gn-un">{T("ใส่ 12-40 รูป รูปแรกเป็นฉากหลัง รูปท้ายเป็นภาพจบ หรือพิมพ์ “ฉากหลัง” “ท้ายคลิป” ในช่องของรูปที่อยากได้ ใส่เพลงด้วยจะสลับรูปตรงจังหวะ")}</p>}
        <label className="gn-l">{T("บอก AI เพิ่ม (ไม่บังคับ)")}<textarea rows="3" value={ask} onChange={(e) => { setCl(null); setAsk(e.target.value); }} placeholder={T("เช่น คลิปนี้อยากได้โทนฮีลใจ ยาวราว 45 วิ ตัดช่วงเงียบออก")} /></label>
        <div className="cl-chips">{HINTS.map((h) => <button key={h} type="button" onClick={() => { setCl(null); setAsk((a) => (a.includes(T(h)) ? a : (a ? a.trim() + " " : "") + h)); }}>＋ {T(h)}</button>)}</div>
        {ask.trim() && <p className="gn-un">{un.seen.length ? <><b>{T("AI เข้าใจว่า:")}</b> {un.seen.map((s) => T(s[0], s[1])).join(" · ")}</> : T("AI ในเว็บยังไม่เข้าใจประโยคนี้ ลองแตะตัวเลือกข้างบน หรือใช้ “ให้ Claude ช่วยคิด”")}</p>}
        <label className="gn-l">{T("ข้อความบนคลิป (ไม่บังคับ)")}<textarea rows="3" value={lines} onChange={(e) => { setCl(null); setLines(e.target.value); }} placeholder={T("1 บรรทัด = 1 ช็อต")} /></label>
        <details className="cu-auto"><summary>{tp && tp.song && !own.current ? "🎵 " + T("เพลงจากแม่แบบ") + ": " + tp.song.name.slice(0, 24) : music ? "🎵 " + music.name.slice(0, 30) : T("🎵 เพลงประกอบ (ไม่บังคับ)")}</summary><div className="sm-f"><SoundPanel {...{ music, setMusic, o: p.o, opt: setO, media, url, clips: [], setErr, voices: [] }} /></div></details>
        <button type="button" className="btn-ink gn-go" disabled={!ms.length || !!busy || cl === "load"} onClick={run}>{T("✨ เจนให้ทั้งคลิป")}</button>
        <details className="cu-auto gn-cl"><summary>{T("🧠 ให้ Claude ช่วยคิด (ใช้แอป Claude ของเรา)")}</summary>
          <p className="cp-note">{T("Claude อ่านภาพกับคำสั่งแบบอิสระได้ และคิดข้อความให้ ไม่เสียเงินเพิ่มจากแพ็กเกจที่ใช้อยู่ ส่งออกเฉพาะรูปตารางภาพย่อที่เรากดส่งเอง")}</p>
          {!cl || cl === "load" ? <button type="button" className="btn-pill" disabled={!ms.length || cl === "load"} onClick={prep}>{cl === "load" ? work || "…" : T("1. เตรียมภาพกับคำสั่ง")}</button> : <>
            <div className="cps-act"><button type="button" className="btn-ink" onClick={copy}>{T("2. คัดลอกคำสั่ง")}</button><button type="button" className="btn-ink" onClick={share}>{T("3. ส่งรูปไปแชต Claude")}</button></div>
            <label className="gn-l">{T("4. วางคำตอบของ Claude ที่นี่")}<textarea rows="3" value={ans} onChange={(e) => setAns(e.target.value)} /></label>
            <button type="button" className="btn-ink" disabled={!ans.trim()} onClick={usePlan}>{T("สร้างคลิปตามแผนนี้")}</button></>}
        </details>
      </>}

      {step === 1 && <div className="gn-wait" role="status"><span className="gn-spin" aria-hidden="true" /><b>{work}</b><small>{T("ทำในเครื่องนี้ เปิดหน้านี้ค้างไว้นะ")}</small></div>}

      {step === 2 && ready && <>
        <p className="gn-sum"><b>{T("{a} ช็อต รวม {b} วินาที", { a: clips.length, b: Math.round(total(clips)) })}</b>{work ? " · " + work : ""}</p>
        {info.map((s) => (s[0] === "✓" ? <p key={s} className="gn-un">{s}</p> : <p key={s} className="cp-note gn-warn">⚠️ {s}</p>))}
        <div className="cu-smart"><b>{T("✂️ AI คัดช็อตที่ไม่จำเป็นออก")}</b>
          {work ? <span role="status">{work}</span> : <><div className="cl-chips" role="group" aria-label={T("ความยาวที่อยากได้")}>{[[0, "ไม่จำกัด"], [15, "15 วิ"], [30, "30 วิ"], [60, "60 วิ"]].map(([k, l]) => <button key={k} type="button" className={tlen === k ? "on" : ""} aria-pressed={tlen === k} onClick={() => setTlen(k)}>{T(l)}</button>)}</div>
            <button type="button" className="btn-ink cu-go" onClick={clean}>{T("วิเคราะห์แล้วคัดออกให้")}</button><small>{T("เอาภาพซ้ำ เบลอ มืด สั่น ออก แล้วเลือกช็อตที่ดีสุดให้พอดีเวลา ช็อตที่มีข้อความไม่ถูกตัด")}</small></>}
          {rem.length > 0 && <details className="gn-rem" hidden={!!work}><summary>{T("เอาออกแล้ว {a} ช็อต แตะเพื่อเอากลับ", { a: rem.length })}</summary><p className="cp-note">{Object.keys(WHY).map((k) => [k, rem.filter((x) => x.why === k).length]).filter((x) => x[1]).map(([k, n]) => T(WHY[k]) + " " + n).join(" · ")}</p>
            <div className="gn-grid">{rem.filter((x) => map.has(x.c.m)).map((x) => <Cell key={x.c.id} c={x.c} m={map.get(x.c.m)} url={url} ratio={p.o.ratio} n="↩" on={false} onClick={() => putBack([x])} label={T("เอากลับ")} />)}</div><button type="button" className="btn-pill sm" onClick={() => putBack(rem.slice())}>{T("เอากลับทั้งหมด")}</button></details>}
        </div>
        <div className="cl-chips" role="group" aria-label={T("วิธีดูช็อต")}><button type="button" className={grid ? "on" : ""} aria-pressed={grid} onClick={() => setGrid(true)}>{T("▦ ดูรวม")}</button><button type="button" className={!grid ? "on" : ""} aria-pressed={!grid} onClick={() => setGrid(false)}>{T("☰ ทีละช็อต")}</button></div>
        {grid ? <>
          <p className="cp-note">{T("แตะช็อตที่ไม่เอา แล้วกดเอาออกทีเดียว แตะช็อตเดียวเพื่อแก้")}</p>
          <div className="gn-grid">{clips.map((c, i) => <Cell key={c.id} c={c} m={map.get(c.m)} url={url} ratio={p.o.ratio} n={i + 1} on={mark2.includes(c.id)} onClick={() => setMark2((a) => (a.includes(c.id) ? a.filter((x) => x !== c.id) : [...a, c.id]))} label={T("ช็อตที่ {a}", { a: i + 1 })} />)}</div>
          {mark2.length > 0 && <div className="cu-bar gn-bar"><button type="button" className="btn-ink" onClick={cutMarked}>{T("เอาออก {a} ช็อต", { a: mark2.length })}</button><button type="button" className="btn-pill sm" onClick={() => setMark2([])}>{T("ยกเลิก")}</button></div>}
          {mark2.length === 1 && (() => { const i = clips.findIndex((x) => x.id === mark2[0]), c = clips[i]; return c ? <ol className="gn-shots"><Shot key={c.id} {...{ c, i, n: clips.length, m: map.get(c.m), url, upd, move, again, look: p.o.look, ratio: p.o.ratio, map, o: p.o, busy: !!work }} rm={cutMarked} /></ol> : null; })()}
        </> : <ol className="gn-shots">{clips.map((c, i) => <Shot key={c.id} {...{ c, i, n: clips.length, m: map.get(c.m), url, upd, move, again, look: p.o.look, ratio: p.o.ratio, map, o: p.o, busy: !!work }} rm={() => setClips((a) => a.filter((x) => x.id !== c.id))} />)}</ol>}
        <MyTpls cur="" setErr={setErr} snap={() => { const c = lookOf(clips), sh = clips[0].lay === "wall" ? null : shotsOf(clips, p.o); return { o: p.o, clip: c, song: musicNow, mst: p.o.mst, style: clips[0].lay === "wall" ? "wall" : sh ? "rhythm" : "cut", sh, ask, end: clips[clips.length - 1].text }; }} />
        <div className="cps-act"><button type="button" className="btn-ink" onClick={() => setStep(3)}>{T("ถัดไป: เรนเดอร์")}</button><button type="button" className="btn-pill" onClick={onEdit}>{T("▶ ดูทั้งคลิป / แก้ละเอียด")}</button><button type="button" className="btn-pill" onClick={() => setStep(0)}>{T("เจนใหม่")}</button></div>
      </>}
      {step === 3 && ready && <Render {...{ clips, map, p, music, voices, sig, onMade, onKeep, onEdit, setErr, setO }} />}
      {step > 1 && !ready && <p className="cp-note">{T("ไม่มีช็อตเหลือแล้ว กลับไปขั้นที่ 1 เพื่อเจนใหม่")}</p>}
    </div>
  );
}

function Cell({ c, m, url, ratio, n, on, onClick, label }) {
  const [W, H] = sizeOf(ratio), [el, th] = useThumb(c, m, m.kind === "video" && c.lay !== "wall");
  return <button ref={el} type="button" className={on ? "on" : ""} aria-pressed={on} aria-label={label} onClick={onClick} style={{ aspectRatio: `${W} / ${H}` }}><img src={th || url(m)} alt="" /><b>{on ? "✕" : n}</b><em>{r1(c.dur)}s{c.text ? " · Aa" : ""}</em></button>;
}

function Shot({ c, i, n, m, url, upd, move, again, rm, look, ratio, busy, map, o }) {
  const isW = c.lay === "wall";
  const [play, setPlay] = useState(false), v = useRef(null), src = useRef(""), [W, H] = sizeOf(ratio), isV = m.kind === "video" && !isW, [sure, setSure] = useState(false);
  const [el, th] = useThumb(c, m, isV);
  useEffect(() => { setPlay(false); }, [c.from]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]);
  useEffect(() => { if (!play || isW) return; const e = v.current; src.current = URL.createObjectURL(m.blob); e.src = src.current; e.currentTime = c.from; e.play().catch(() => {}); return () => { e.pause(); URL.revokeObjectURL(src.current); }; }, [play]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li className="gn-shot" ref={el}>
      <button type="button" className="gn-pv" style={{ aspectRatio: `${W} / ${H}` }} disabled={!isV && !isW} onClick={() => setPlay(!play)} aria-label={play ? T("หยุดช็อตที่ {a}", { a: i + 1 }) : T("เล่นช็อตที่ {a}", { a: i + 1 })}>
        {isW ? <Wall {...{ c, map, o, play, W, H }} /> : play ? <video ref={v} playsInline onTimeUpdate={(e) => { if (e.target.currentTime >= c.from + c.dur || e.target.ended) { e.target.currentTime = c.from; e.target.play().catch(() => {}); } }} /> : <img src={th || url(m)} alt="" />}
        {c.text && !isW && <span>{c.text}</span>}<b>{i + 1}</b>{(isV || isW) && !play && <i aria-hidden="true">▶</i>}
      </button>
      <div>
        <small>{r1(c.dur)}s{isV ? " · " + T("จากวินาที {a}", { a: r1(c.from) }) : " · " + (isW ? T("รูปลอย {a} รูป", { a: (c.ex || []).length + 1 }) : T("รูปนิ่ง"))}</small>
        <textarea rows="2" value={c.text} onChange={(e) => upd(c.id, { text: e.target.value })} placeholder={T("ข้อความบนช็อตนี้")} aria-label={T("ข้อความช็อตที่ {a}", { a: i + 1 })} />
        {look === "quote" && <input value={c.sub || ""} onChange={(e) => upd(c.id, { sub: e.target.value })} placeholder={T("คำแปลอังกฤษ")} aria-label={T("คำแปลอังกฤษ")} />}
        <div className="cl-chips">{isV && <button type="button" disabled={busy} onClick={() => again(c)}>{T("↻ ช่วงอื่น")}</button>}<button type="button" disabled={!i} onClick={() => move(i, -1)} aria-label={T("เลื่อนขึ้น")}>↑</button><button type="button" disabled={i === n - 1} onClick={() => move(i, 1)} aria-label={T("เลื่อนลง")}>↓</button><button type="button" onClick={() => (sure ? rm() : setSure(true))} aria-label={T("เอาช็อตที่ {a} ออก", { a: i + 1 })}>{sure ? T("เอาออก?") : "✕"}</button></div>
      </div>
    </li>
  );
}

// ตัวอย่างแบบรูปลอยในการ์ดช็อต
function Wall({ c, map, o, play, W, H }) {
  const cv = useRef(null), im = useRef(new Map()), [n, setN] = useState(0), ids = wallIds(c), key = ids.join();
  useEffect(() => { let dead = false; capFont(c.text + (c.sub || "")); Promise.all(ids.map(async (id) => { if (!im.current.has(id)) { const x = await pull(map, id).catch(() => null); if (x) im.current.set(id, x); } })).then(() => { if (!dead) setN((x) => x + 1); }); return () => { dead = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let id = 0; const g = cv.current.getContext("2d"), draw = (l, still) => drawFrame(g, cv.current.width, cv.current.height, { srcs: ids.map((x) => im.current.get(x)), c, l, o, still, gt: l, pic: () => null }), t0 = performance.now();
    if (!play) { draw(0, true); return; } const loop = (t) => { draw(((t - t0) / 1000) % c.dur, false); id = requestAnimationFrame(loop); }; id = requestAnimationFrame(loop); return () => cancelAnimationFrame(id);
  }, [play, n, c, o]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = 336 / Math.max(W, H) * 1.4; return <canvas ref={cv} width={Math.round(W * k)} height={Math.round(H * k)} />;
}

function Render({ clips, map, p, music, voices, sig, onMade, onKeep, onEdit, setErr, setO }) {
  const [lite, setLite] = useState(false), [ex, setEx] = useState(null), [res, setRes] = useState(null), ab = useRef(null), [u, setU] = useState("");
  useEffect(() => () => { if (ab.current) ab.current.abort(); }, []);
  useEffect(() => { setRes(null); }, [sig]);
  useEffect(() => { if (!res) { setU(""); return; } const x = URL.createObjectURL(res.blob); setU(x); return () => URL.revokeObjectURL(x); }, [res]);
  const run = async () => {
    setErr(""); setRes(null); setLite(false); setEx(0); const a = (ab.current = new AbortController()), c = new Map(), img = async (id) => { if (!c.has(id)) { const im = await pull(map, id); if (!im) return null; c.set(id, im); } return c.get(id); };
    let lock = null; try { lock = navigator.wakeLock ? await navigator.wakeLock.request("screen") : null; } catch (e) { /* ไม่เป็นไร */ }
    try { const r = await exportClip({ clips, media: map, o: p.o, music, voices: voices.filter((v) => v.blob), getImage: img, getItem: (it) => (it.t === "my" ? stkImage(it.sid) : img(it.m)), onP: setEx, onRetry: () => { setLite(true); setEx(0); c.clear(); }, signal: a.signal }); setRes(r); onMade({ blob: r.blob, ext: r.ext, W: r.W, H: r.H, sig }); if (r.noAudio) setErr(T("คลิปนี้ส่งออกแบบไม่มีเสียงบางส่วน เพราะเบราว์เซอร์เปิดเสียงไฟล์นั้นไม่ได้ ใส่เพลงต่อใน CapCut ได้")); else if (r.froze.length) setErr(T("มีวิดีโอ {a} ไฟล์ที่เบราว์เซอร์นี้เปิดไม่ได้ เลยใช้ภาพนิ่งแทนช็อตนั้น", { a: r.froze.length })); }
    catch (e) { const m = String((e && e.message) || ""); if (m !== "stop") setErr(m === "noenc" ? T("เบราว์เซอร์นี้สร้างไฟล์วิดีโอไม่ได้ ลองเปิดใน Chrome หรือส่งรูปไป CapCut แทน") : m.startsWith("nodec:") ? T("อ่านวิดีโอ “{a}” ไม่ได้ในเบราว์เซอร์นี้ เปลี่ยนวิดีโอหรือส่งไปตัดใน CapCut แทน", { a: m.slice(6) }) : T("สร้างคลิปไม่สำเร็จ ลองคัดช็อตออกให้คลิปสั้นลง หรือปิดแอปอื่นก่อน") + " (" + m.replace(/^fail:/, "") + ")"); }
    if (lock) lock.release().catch(() => {}); setEx(null);
  };
  const file = () => new File([res.blob], "clip-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") + "." + res.ext, { type: res.blob.type });
  const share = async () => { const f = file(); try { if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else down(f, f.name); } catch (e) { if (!e || e.name !== "AbortError") down(f, f.name); } };
  return (
    <>
      <p className="gn-sum"><b>{T("{a} ช็อต รวม {b} วินาที", { a: clips.length, b: Math.round(total(clips)) })}</b> · {sizeOf(p.o.ratio).join("×")}{music ? " · 🎵" : ""}</p>
      {ex === null && !res && total(clips) > 75 && <p className="gn-un">{T("คลิปยาว {a} วินาที ใช้เวลาสร้างนานและกินแรงเครื่อง ถ้าลง TikTok หรือ Reels ลองคัดให้เหลือ 30-60 วินาทีในขั้นที่ 3 ก่อน", { a: Math.round(total(clips)) })}</p>}
      {ex === null && <div className="cl-chips" role="group" aria-label={T("ความคมชัด")}><button type="button" className={p.o.small ? "on" : ""} onClick={() => setO("small", true)}>{T("720p เร็วกว่า")}</button><button type="button" className={!p.o.small ? "on" : ""} onClick={() => setO("small", false)}>{T("1080p ชัดกว่า")}</button></div>}
      {ex !== null ? <div className="cu-ex" role="status"><progress max="1" value={ex} />{lite && <small>{T("เครื่องหนักไปหน่อย กำลังลองใหม่แบบเบาเครื่อง")}</small>}<span>{T("กำลังสร้างคลิป {a}% เปิดหน้านี้ค้างไว้นะ", { a: Math.round(ex * 100) })}</span><button type="button" className="btn-pill sm" onClick={() => ab.current.abort()}>{T("ยกเลิก")}</button></div>
        : <div className="cps-act"><button type="button" className={res ? "btn-pill" : "btn-ink gn-go"} onClick={run}>{res ? T("สร้างใหม่") : T("🎬 เรนเดอร์คลิป")}</button>{!res && <button type="button" className="btn-pill" onClick={onEdit}>{T("▶ ดูทั้งคลิป / แก้ละเอียด")}</button>}</div>}
      {res && u && <div className="cu-res"><video src={u} controls playsInline style={{ aspectRatio: `${res.W} / ${res.H}` }} /><p>{T("คลิปเสร็จแล้ว {a} MB", { a: (res.blob.size / 1048576).toFixed(1) })} · {res.ext.toUpperCase()}</p><div className="cps-act"><button type="button" className="btn-ink" onClick={() => { const f = file(); down(f, f.name); }}>{T("บันทึกคลิป")}</button><button type="button" className="btn-pill" onClick={share}>{T("แชร์ / เปิดใน CapCut")}</button>{onKeep && <button type="button" className="btn-pill" onClick={onKeep}>{T("📦 เก็บคลิปนี้ในชุด")}</button>}</div></div>}
    </>
  );
}
