import { useEffect, useMemo, useRef, useState } from "react";
import "@fontsource/prompt/thai-600.css";
import "@fontsource/prompt/thai-700.css";
import "@fontsource/prompt/latin-600.css";
import "@fontsource/prompt/latin-700.css";
import "@fontsource/noto-serif-thai/thai-400.css";
import "@fontsource/noto-serif-thai/thai-700.css";
import "@fontsource/noto-serif-thai/latin-400.css";
import "@fontsource/noto-serif-thai/latin-700.css";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-600-italic.css";
import "@fontsource/charmonman/thai-700.css";
import "@fontsource/charmonman/latin-700.css";
import { T } from "../lib/i18n.js";
import { S, toast } from "../lib/store.js";
import { PLACES, fromName } from "../lib/places.js";
import { capVecs, capsFor } from "../lib/caps.js";
import { STYLES, TW, scan, compose, styleFor, textFonts, postText } from "../lib/autotext.js";
import { loadImage } from "../lib/cutlib.js";
import { TONES, fitTo, read, pickTone, grade } from "../lib/tone.js";

// วันที่ของรูป: ใช้เมื่อเชื่อได้ (รูปที่ถ่ายไว้ก่อนใส่เว็บอย่างน้อย 1 ชม.) ไม่งั้นไม่ใส่ ดีกว่าใส่ผิดวัน
const dayOf = (m) => (m.taken && m.taken < (m.added || Date.now()) - 36e5 ? new Date(m.taken) : null);
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const RK = "todo-places", recent = () => { try { return JSON.parse(localStorage.getItem(RK)) || []; } catch (e) { return []; } };
const nameOf = (p) => p.th || p.en;
const Rec = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
// แต่งภาพทั้งชุด: ส่งรูปมาแล้วแต่งให้เลย ไม่ต้องพิมพ์ แตะโทนเพื่อเปลี่ยน แตะรูปเพื่อเทียบก่อน/หลัง
const PW = 520, PWR = [["น้อย", 0.55], ["พอดี", 1], ["จัดเต็ม", 1.4]];
const blobOf = (c, q = 0.86) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", q));
const rest = () => new Promise((r) => setTimeout(r, 0));
async function open(blob, max) { const im = await loadImage(blob); const c = fitTo(im, im.naturalWidth, im.naturalHeight, max); return c; }
const copy = (c, max = 9999) => fitTo(c, c.width, c.height, max);

export default function ToneSet({ feed, ask, onSave, onDone, onShare, onDown }) {
  const [list, setList] = useState([]);   // { id, m, c (รูปย่อ), st, cat, ev, skip }
  const [tone, setTone] = useState("");
  const [best, setBest] = useState([]);
  const [pw, setPw] = useState(1);
  const [out, setOut] = useState({});     // id → url ของรูปที่แต่งแล้ว
  const [chip, setChip] = useState({});   // โทน → url ตัวอย่างจากรูปของเราเอง
  const [msg, setMsg] = useState("");
  const [big, setBig] = useState("");
  const [raw, setRaw] = useState(false);
  const [done, setDone] = useState(null); // ids ที่เก็บแล้ว
  const [err, setErr] = useState("");
  const [sty, setSty] = useState("");     // แบบตัวหนังสือ "" = ไม่ใส่
  const [styMan, setStyMan] = useState(false);
  const [place, setPlace] = useState(null), [how, setHow] = useState(""), [look, setLook] = useState(""), [pick, setPick] = useState(false), [name, setName] = useState(""), [mic, setMic] = useState(false);
  const [caps, setCaps] = useState({}), [ci, setCi] = useState({}), [cover, setCover] = useState(""), [schip, setSchip] = useState({});
  const placeRef = useRef(false), schipU = useRef([]), rec = useRef(null);
  const job = useRef(0), urls = useRef({}), keys = useRef({}), cu = useRef([]), origs = useRef([]), stop = useRef(false), root = useRef(null);

  useEffect(() => {
    if (!feed || !feed.items || !feed.items.length) return; let dead = false; job.current++;
    (async () => {
      setErr(""); setDone(null); setBig(""); setList([]); setTone(""); setOut({}); setChip({}); setPw(1);
      Object.values(urls.current).concat(cu.current, origs.current).forEach((u) => URL.revokeObjectURL(u)); urls.current = {}; keys.current = {}; cu.current = []; origs.current = [];
      const a = []; let bad = 0;
      for (const m of feed.items) {
        if (dead) return; setMsg(T("AI กำลังดูแสงและสี {a} จาก {b}", { a: a.length + 1, b: feed.items.length }));
        try { const c = await open(m.blob, PW), o = URL.createObjectURL(await blobOf(c)); origs.current.push(o); a.push({ id: m.id, m, c, o, st: read(c), cat: m.cat || "", ev: 0, skip: false }); } catch (e) { bad++; }
        await rest();
      }
      if (dead) return; if (!a.length) { setMsg(""); setErr(T("เปิดรูปนี้ไม่ได้ ลองรูป JPG หรือ PNG")); return; }
      const b = pickTone(a), sm = copy(a[0].c, 150), ch = {};
      for (const [k] of TONES) { const u = URL.createObjectURL(await blobOf(grade(copy(sm), a[0].st, k))); cu.current.push(u); ch[k] = u; }
      if (dead) return; if (bad) toast(T("ข้าม {a} รูปที่เปิดไม่ได้", { a: bad })); setMsg(""); setBest(b); setChip(ch); setList(a); setTone(b[0]); await textFonts(); if (dead) return;
      // ปก = รูปที่เด่นสุด · คำ = จับคู่กับสิ่งที่อยู่ในรูป · สถานที่ = ทริปที่จดไว้ → ป้ายในรูป
      const cv = a.map((x) => [x.id, Math.min(1, x.st.sat / 90) + Math.min(1, (x.st.hi - x.st.mid) / 120) + (["place", "nature", "water"].includes(x.cat) ? 0.7 : 0) - (["paper", "doc", "screen"].includes(x.cat) ? 1 : 0)]).sort((p, q) => q[1] - p[1])[0][0];
      placeRef.current = false; setPlace(null); setHow(""); setPick(false); setCi({}); setCover(cv); const byT = a.slice().sort((p, q) => (p.m.taken || 0) - (q.m.taken || 0)).map((x) => ({ ...x, emb: x.m.emb })); setCaps(capsFor(byT, null)); setStyMan(false); setSty(styleFor(b[0]));
      capVecs().then((v) => { if (v && !dead) setCaps(capsFor(byT, v)); }).catch(() => {});
      const ds = a.map((x) => dayOf(x.m)).filter(Boolean).map(iso), trip = S.trips.items.find((t) => t.date && t.text && ds.filter((d) => d >= t.date && d <= (t.end || t.date)).length >= Math.max(1, ds.length / 2));
      if (trip && fromName(trip.text)) { placeRef.current = true; setPlace(fromName(trip.text)); setHow("trip"); }
      else import("../lib/signs.js").then(async ({ findPlace }) => {
        const im = a.slice(0, 24); setLook(T("AI กำลังอ่านป้ายในรูปว่าไปที่ไหน…"));
        const r = await findPlace(im.map((x) => x.m.blob), (i) => { if (!dead) setLook(T("AI กำลังอ่านป้ายในรูป {a} จาก {b}", { a: i, b: im.length })); }, () => dead || placeRef.current || stop.current === "off");
        if (dead || placeRef.current) return; if (r) { placeRef.current = true; setPlace(r.place); setHow("sign"); } else setPick(true);
      }).catch(() => { if (!dead && !placeRef.current) setPick(true); }).finally(() => { if (!dead) setLook(""); });
      setTimeout(() => { if (!dead && root.current) root.current.scrollIntoView({ behavior: "smooth", block: "start" }); }, 200);
    })();
    return () => { dead = true; };
  }, [feed]);
  useEffect(() => () => { stop.current = "off"; job.current = -1; schipU.current.forEach((u) => URL.revokeObjectURL(u)); if (rec.current) rec.current.abort(); Object.values(urls.current).concat(cu.current, origs.current).forEach((u) => URL.revokeObjectURL(u)); }, []);

  // เรียงตามเวลาถ่าย ปกขึ้นก่อน
  const seq = useMemo(() => { const a = list.slice().sort((x, y) => (x.m.taken || 0) - (y.m.taken || 0)), c = a.find((x) => x.id === cover); return c && sty ? [c, ...a.filter((x) => x !== c)] : a; }, [list, cover, sty]);
  const capOf = (id) => { const l = caps[id] || [["", ""]], i = ci[id] || 0; return i < 0 ? ["", ""] : l[i % l.length]; };
  const opts = (x, no, st = sty) => { const d = dayOf(x.m); return { style: st, cover: no === 0, no: no + 1, place, cap: capOf(x.id), date: d ? [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((v) => String(v).padStart(2, "0")).join(" . ") : "" }; };
  const wear = (c, x, no, w, st = sty) => (st ? compose(c, scan(c), opts(x, no, st), w) : c);
  const toned = (x, c, k = tone) => (x.skip ? c : grade(c, x.st, k, pw, x.ev));

  // แต่งตัวอย่างใหม่เฉพาะรูปที่ค่าเปลี่ยน
  useEffect(() => {
    if (!tone || !list.length) return; const id = ++job.current;
    (async () => {
      for (let no = 0; no < seq.length; no++) {
        const x = seq[no], key = [tone, pw, x.ev, x.skip, sty, sty ? JSON.stringify([no, place, capOf(x.id)]) : ""].join(); if (keys.current[x.id] === key) continue;
        const b = await blobOf(wear(toned(x, copy(x.c)), x, no, 540)); if (job.current !== id) return;
        if (urls.current[x.id]) URL.revokeObjectURL(urls.current[x.id]); urls.current[x.id] = URL.createObjectURL(b); keys.current[x.id] = key; setOut({ ...urls.current }); await rest(); if (job.current !== id) return;
      }
    })();
  }, [tone, pw, seq, sty, place, caps, ci]); // eslint-disable-line react-hooks/exhaustive-deps
  // ตัวอย่างแบบตัวหนังสือจากรูปปกจริง
  useEffect(() => {
    const x = list.find((y) => y.id === cover); if (!x || !tone) return; let dead = false;
    (async () => { const o = {}, us = []; for (const [k] of STYLES) { const u = URL.createObjectURL(await blobOf(wear(toned(x, copy(x.c)), x, 0, 240, k))); us.push(u); o[k] = u; } if (dead) { us.forEach((u) => URL.revokeObjectURL(u)); return; } schipU.current.forEach((u) => URL.revokeObjectURL(u)); schipU.current = us; setSchip(o); })();
    return () => { dead = true; };
  }, [tone, pw, cover, place, list]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (p) => { if (!p) return; placeRef.current = true; setDone(null); setPlace(p); setHow("me"); setPick(false); setLook(""); setName(""); const r = [p, ...recent().filter((x) => nameOf(x) !== nameOf(p))].slice(0, 6); try { localStorage.setItem(RK, JSON.stringify(r)); } catch (e) { /* ไม่เป็นไร */ } };
  const listen = () => {
    if (mic) { if (rec.current) rec.current.stop(); return; }
    const r = new Rec(); rec.current = r; r.lang = "th-TH"; r.maxAlternatives = 3; r.onend = () => setMic(false);
    r.onresult = (e) => { const a = [...e.results[0]].map((x) => x.transcript); choose(a.map(fromName).find((p) => p && PLACES.includes(p)) || fromName(a[0])); };
    r.onerror = (e) => { setMic(false); if (e.error !== "aborted") toast(T("ฟังไม่ชัด ลองพูดอีกที หรือแตะเลือกชื่อด้านล่าง")); }; setMic(true); r.start();
  };
  const near = useMemo(() => { const a = [...recent(), ...S.trips.items.map((t) => t.text && fromName(t.text)).filter(Boolean), ...PLACES.filter((p) => !name || p.th.includes(name) || p.en.includes(name.toUpperCase()) || p.alt.some((x) => x.includes(name)))]; return [...new Map(a.map((p) => [nameOf(p), p])).values()].slice(0, 14); }, [name, pick]);

  const upd = (id, v) => { setDone(null); setList((a) => a.map((x) => (x.id === id ? { ...x, ...v } : x))); };
  const change = (f) => { setDone(null); f(); };
  const order = [...best, ...TONES.map((x) => x[0]).filter((k) => !best.includes(k))].map((k) => TONES.find((x) => x[0] === k));
  const finish = async () => {
    setErr(""); const ids = []; stop.current = false; const name = tone;
    try {
      for (let no = 0; no < seq.length; no++) { const x = seq[no];
        if (stop.current) break; setMsg(T("กำลังแต่งเต็มความละเอียด {a} จาก {b}", { a: ids.length + 1, b: list.length }));
        if (x.skip && !sty) { ids.push(x.id); continue; }
        const c = await open(x.m.blob, 1920); toned(x, c); const b = await blobOf(wear(c, x, no, TW), 0.92); c.width = c.height = 1;
        ids.push(await onSave(b, (x.m.name || "photo").replace(/\.[^.]+$/, "").slice(0, 40) + "-" + name + (sty ? "-" + String(no + 1).padStart(2, "0") : "") + ".jpg", x.m)); await rest();
      }
      if (!stop.current) { setDone(ids); toast(T("แต่งเสร็จแล้ว เก็บเข้าคลังให้ {a} รูป", { a: ids.length })); }
    } catch (e) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
    setMsg("");
  };

  const n = seq.length, bi = seq.findIndex((x) => x.id === big), bx = seq[bi];
  if (!n) return (
    <div className="sm-empty">
      {msg ? <p role="status">{msg}</p> : <><p>{T("เลือกรูปทั้งชุด แล้ว AI จะดูแสงและสีของแต่ละรูป ปรับให้พอดี และใส่โทนเดียวกันให้ทั้งชุด ไม่ต้องพิมพ์อะไร")}</p><button type="button" className="btn-ink" onClick={ask}>{T("+ เลือกจากคลังรูป")}</button></>}
      {err && <p className="cps-err" role="alert">{err}</p>}
    </div>
  );
  return (
    <div className="tn" ref={root}>
      <p className="tn-h">{T("แต่งให้แล้ว {a} รูป แตะโทนเพื่อเปลี่ยนทั้งชุด", { a: n })}</p>
      <div className="tn-ch" role="group" aria-label={T("โทนสี")} data-lenis-prevent>
        {order.map(([k, l, ic], i) => <button key={k} type="button" className={tone === k ? "on" : ""} aria-pressed={tone === k} disabled={!!msg} onClick={() => change(() => { setTone(k); if (sty && !styMan) setSty(styleFor(k)); })}><img src={chip[k]} alt="" /><span>{ic} {T(l)}</span>{i === 0 && <em>{T("AI แนะนำ")}</em>}</button>)}
      </div>
      <div className="cl-chips" role="group" aria-label={T("แต่งแรงแค่ไหน")}><span className="cu-lb">{T("แรงแค่ไหน")}</span>{PWR.map(([l, v]) => <button key={v} type="button" className={pw === v ? "on" : ""} aria-pressed={pw === v} disabled={!!msg} onClick={() => change(() => setPw(v))}>{T(l)}</button>)}</div>
      <div className="tn-tx">
        <b>{T("🔤 ตัวหนังสืออัตโนมัติ")}</b>
        <div className="tn-ch tn-st" role="group" aria-label={T("แบบตัวหนังสือ")} data-lenis-prevent>
          {STYLES.map(([k, l]) => <button key={k} type="button" className={sty === k ? "on" : ""} aria-pressed={sty === k} disabled={!!msg} onClick={() => change(() => { setSty(k); setStyMan(true); })}>{schip[k] ? <img src={schip[k]} alt="" /> : <i />}<span>{T(l)}</span></button>)}
          <button type="button" className={"tn-no" + (sty ? "" : " on")} aria-pressed={!sty} disabled={!!msg} onClick={() => change(() => setSty(""))}><i>🚫</i><span>{T("ไม่ใส่")}</span></button>
        </div>
        {sty && <div className="tn-pl" role="status"><span>{look && !place ? "🔎 " + look : place ? <>📍 <b translate="no">{nameOf(place)}</b> {how === "sign" ? T("AI อ่านจากป้ายในรูป") : how === "trip" ? T("จากทริปที่จดไว้") : ""}</> : T("📍 ยังไม่รู้ว่าไปที่ไหน แตะเลือกได้เลย")}</span>{!pick && <button type="button" className="btn-pill sm" disabled={!!msg} onClick={() => setPick(true)}>{place ? T("เปลี่ยนที่") : T("เลือกเอง")}</button>}</div>}
        {sty && pick && <div className="tn-pk">
          {Rec && <button type="button" className={"btn-ink" + (mic ? " rec" : "")} aria-pressed={mic} onClick={listen}>{mic ? T("🎤 กำลังฟัง พูดชื่อที่ไปเลย") : T("🎤 พูดชื่อสถานที่")}</button>}
          <div className="cl-chips">{near.map((p) => <button key={nameOf(p)} type="button" translate="no" onClick={() => choose(p)}>{nameOf(p)}</button>)}</div>
          <form className="cp-link" onSubmit={(e) => { e.preventDefault(); choose(fromName(name)); }}><input value={name} onChange={(e) => setName(e.target.value)} placeholder={T("หรือพิมพ์ชื่อที่อื่น")} aria-label={T("ชื่อสถานที่")} /><button type="submit" className="btn-pill sm" disabled={!name.trim()}>{T("ใช้ชื่อนี้")}</button></form>
          {Rec && <small>{T("การพูดใช้ระบบฟังเสียงของเบราว์เซอร์ เสียงอาจถูกส่งไปแปลงเป็นข้อความ ส่วนรูปไม่ถูกส่งไปไหน")}</small>}
        </div>}
      </div>
      {bx && (
        <div className="tn-big">
          <button type="button" className="tn-im" aria-pressed={raw} onClick={() => setRaw((v) => !v)}><img src={raw || (bx.skip && !sty) ? bx.o : out[bx.id] || bx.o} alt={bx.m.name} /><b>{raw || (bx.skip && !sty) ? T("ก่อนแต่ง") : T("หลังแต่ง")}</b><small>{T("แตะรูปเพื่อสลับก่อน/หลัง")}</small></button>
          <div className="tn-act">
            {sty && bi > 0 && <button type="button" className="btn-pill tn-t" disabled={!!msg} onClick={() => { setRaw(false); setDone(null); setCi((o) => ({ ...o, [bx.id]: Math.max(0, (o[bx.id] || 0)) + 1 })); }}>🔁 {T("เปลี่ยนคำ")}</button>}
            {sty && bi > 0 && <button type="button" className="btn-pill tn-t" disabled={!!msg} onClick={() => { setRaw(false); setDone(null); setCi((o) => ({ ...o, [bx.id]: (o[bx.id] || 0) < 0 ? 0 : -1 })); }}>{(ci[bx.id] || 0) < 0 ? T("ใส่คำ") : T("ไม่ใส่คำ")}</button>}
            {sty && bi > 0 && <button type="button" className="btn-pill tn-t tn-w" disabled={!!msg} onClick={() => { setRaw(false); setDone(null); setCover(bx.id); }}>⭐ {T("ใช้รูปนี้เป็นปก")}</button>}
            <button type="button" className="btn-pill" disabled={!!msg || bx.skip || bx.ev >= 3} onClick={() => { setRaw(false); upd(bx.id, { ev: bx.ev + 1 }); }}>☀️ {T("สว่างขึ้น")}</button>
            <button type="button" className="btn-pill" disabled={!!msg || bx.skip || bx.ev <= -3} onClick={() => { setRaw(false); upd(bx.id, { ev: bx.ev - 1 }); }}>🌙 {T("มืดลง")}</button>
            <button type="button" className="btn-pill" disabled={!!msg} onClick={() => { setRaw(false); upd(bx.id, { skip: !bx.skip }); }}>{bx.skip ? T("แต่งรูปนี้ด้วย") : T("ไม่แต่งรูปนี้")}</button>
            <button type="button" className="btn-pill" disabled={!!msg || n < 2} onClick={() => { setDone(null); setBig(seq[bi + 1] ? seq[bi + 1].id : seq[bi - 1].id); if (bx.id === cover) setCover(seq[bi + 1] ? seq[bi + 1].id : seq[0].id); setList((a) => a.filter((x) => x.id !== bx.id)); }}>{T("เอาออกจากชุด")}</button>
            <button type="button" className="btn-pill" onClick={() => { setRaw(false); setBig(seq[(bi + 1) % n].id); }}>{T("รูปถัดไป")} ›</button>
            <button type="button" className="btn-pill" onClick={() => setBig("")}>{T("ปิด")}</button>
          </div>
        </div>
      )}
      <div className={"cu-grid tn-g" + (sty ? " tx" : "")}>{seq.map((x) => <button key={x.id} type="button" className={x.id === big ? "on" : ""} aria-label={T("ดูรูปใหญ่") + " " + x.m.name} onClick={(e) => { setRaw(false); setBig(x.id); const el = e.currentTarget.closest(".tn"); setTimeout(() => { const q = el.querySelector(".tn-big"); if (q) q.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); }}><img src={x.skip && !sty ? x.o : out[x.id] || x.o} alt="" />{x.skip && <em>{T("ไม่แต่ง")}</em>}</button>)}</div>
      {done ? (
        <div className="cu-res tn-done" role="status">
          <b>✅ {T("แต่งเสร็จแล้ว {a} รูป รูปเดิมยังอยู่ครบ", { a: done.length })}</b>
          <button type="button" className="btn-ink" onClick={() => onDown(done)}>{T("📲 บันทึกลงเครื่อง")}</button>
          <button type="button" className="btn-pill" onClick={async () => { try { await navigator.clipboard.writeText(postText(place, tone)); toast(T("คัดลอกแคปชั่นแล้ว เอาไปวางได้เลย")); } catch (e) { toast(T("คัดลอกไม่ได้ กดค้างที่ข้อความแทน")); } }}>{T("📋 คัดลอกแคปชั่นพร้อมแฮชแท็ก")}</button>
          <p className="tn-cp" translate="no">{postText(place, tone)}</p>
          <button type="button" className="btn-pill" onClick={() => onShare(done)}>{T("แชร์ไปแอปอื่น")}</button>
          <button type="button" className="btn-pill" onClick={() => onDone(done)}>{T("เอาไปทำสไลด์ คลิป หรือชุดต่อ")}</button>
        </div>
      ) : msg ? <p className="cu-busy" role="status">{msg}</p> : (
        <div className="tn-go"><button type="button" className="btn-ink" onClick={finish}>{T("✓ เอาแบบนี้ เก็บทั้ง {a} รูป", { a: n })}</button></div>
      )}
      {err && <p className="cps-err" role="alert">{err}</p>}
      {!msg && <button type="button" className="btn-pill tn-new" onClick={ask}>{T("เลือกรูปใหม่")}</button>}
      <p className="cp-note">{T("ปรับแสง สี และวางตัวหนังสือให้ ไม่วาดอะไรเพิ่มในรูป ทำในเครื่องนี้ทั้งหมด รูปที่แต่งแล้วเก็บเป็นรูปใหม่")}</p>
    </div>
  );
}
