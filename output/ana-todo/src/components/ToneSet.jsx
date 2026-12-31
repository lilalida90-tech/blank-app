import { useEffect, useRef, useState } from "react";
import { T } from "../lib/i18n.js";
import { toast } from "../lib/store.js";
import { loadImage } from "../lib/cutlib.js";
import { TONES, fitTo, read, pickTone, grade } from "../lib/tone.js";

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
      if (dead) return; if (bad) toast(T("ข้าม {a} รูปที่เปิดไม่ได้", { a: bad })); setMsg(""); setBest(b); setChip(ch); setList(a); setTone(b[0]); setTimeout(() => { if (!dead && root.current) root.current.scrollIntoView({ behavior: "smooth", block: "start" }); }, 200);
    })();
    return () => { dead = true; };
  }, [feed]);
  useEffect(() => () => { stop.current = true; job.current = -1; Object.values(urls.current).concat(cu.current, origs.current).forEach((u) => URL.revokeObjectURL(u)); }, []);

  // แต่งตัวอย่างใหม่เฉพาะรูปที่ค่าเปลี่ยน
  useEffect(() => {
    if (!tone || !list.length) return; const id = ++job.current;
    (async () => {
      for (const x of list) {
        if (x.skip) continue; const key = [tone, pw, x.ev].join(); if (keys.current[x.id] === key) continue;
        const b = await blobOf(grade(copy(x.c), x.st, tone, pw, x.ev)); if (job.current !== id) return;
        if (urls.current[x.id]) URL.revokeObjectURL(urls.current[x.id]); urls.current[x.id] = URL.createObjectURL(b); keys.current[x.id] = key; setOut({ ...urls.current }); await rest(); if (job.current !== id) return;
      }
    })();
  }, [tone, pw, list]);

  const upd = (id, v) => { setDone(null); setList((a) => a.map((x) => (x.id === id ? { ...x, ...v } : x))); };
  const change = (f) => { setDone(null); f(); };
  const order = [...best, ...TONES.map((x) => x[0]).filter((k) => !best.includes(k))].map((k) => TONES.find((x) => x[0] === k));
  const finish = async () => {
    setErr(""); const ids = []; stop.current = false; const name = tone;
    try {
      for (const x of list) {
        if (stop.current) break; setMsg(T("กำลังแต่งเต็มความละเอียด {a} จาก {b}", { a: ids.length + 1, b: list.length }));
        if (x.skip) { ids.push(x.id); continue; }
        const c = await open(x.m.blob, 1920); grade(c, x.st, tone, pw, x.ev); const b = await blobOf(c, 0.92); c.width = c.height = 1;
        ids.push(await onSave(b, (x.m.name || "photo").replace(/\.[^.]+$/, "").slice(0, 40) + "-" + name + ".jpg", x.m)); await rest();
      }
      if (!stop.current) { setDone(ids); toast(T("แต่งเสร็จแล้ว เก็บเข้าคลังให้ {a} รูป", { a: ids.length })); }
    } catch (e) { setErr(T("เก็บไม่ได้ พื้นที่ในเครื่องอาจเต็ม")); }
    setMsg("");
  };

  const n = list.length, bi = list.findIndex((x) => x.id === big), bx = list[bi];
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
        {order.map(([k, l, ic], i) => <button key={k} type="button" className={tone === k ? "on" : ""} aria-pressed={tone === k} disabled={!!msg} onClick={() => change(() => setTone(k))}><img src={chip[k]} alt="" /><span>{ic} {T(l)}</span>{i === 0 && <em>{T("AI แนะนำ")}</em>}</button>)}
      </div>
      <div className="cl-chips" role="group" aria-label={T("แต่งแรงแค่ไหน")}><span className="cu-lb">{T("แรงแค่ไหน")}</span>{PWR.map(([l, v]) => <button key={v} type="button" className={pw === v ? "on" : ""} aria-pressed={pw === v} disabled={!!msg} onClick={() => change(() => setPw(v))}>{T(l)}</button>)}</div>
      {bx && (
        <div className="tn-big">
          <button type="button" className="tn-im" aria-pressed={raw} onClick={() => setRaw((v) => !v)}><img src={raw || bx.skip ? bx.o : out[bx.id] || bx.o} alt={bx.m.name} /><b>{raw || bx.skip ? T("ก่อนแต่ง") : T("หลังแต่ง")}</b><small>{T("แตะรูปเพื่อสลับก่อน/หลัง")}</small></button>
          <div className="tn-act">
            <button type="button" className="btn-pill" disabled={!!msg || bx.skip || bx.ev >= 3} onClick={() => { setRaw(false); upd(bx.id, { ev: bx.ev + 1 }); }}>☀️ {T("สว่างขึ้น")}</button>
            <button type="button" className="btn-pill" disabled={!!msg || bx.skip || bx.ev <= -3} onClick={() => { setRaw(false); upd(bx.id, { ev: bx.ev - 1 }); }}>🌙 {T("มืดลง")}</button>
            <button type="button" className="btn-pill" disabled={!!msg} onClick={() => { setRaw(false); upd(bx.id, { skip: !bx.skip }); }}>{bx.skip ? T("แต่งรูปนี้ด้วย") : T("ไม่แต่งรูปนี้")}</button>
            <button type="button" className="btn-pill" disabled={!!msg || n < 2} onClick={() => { setDone(null); setBig(list[bi + 1] ? list[bi + 1].id : list[bi - 1].id); setList((a) => a.filter((x) => x.id !== bx.id)); }}>{T("เอาออกจากชุด")}</button>
            <button type="button" className="btn-pill" onClick={() => { setRaw(false); setBig(list[(bi + 1) % n].id); }}>{T("รูปถัดไป")} ›</button>
            <button type="button" className="btn-pill" onClick={() => setBig("")}>{T("ปิด")}</button>
          </div>
        </div>
      )}
      <div className="cu-grid tn-g">{list.map((x) => <button key={x.id} type="button" className={x.id === big ? "on" : ""} aria-label={T("ดูรูปใหญ่") + " " + x.m.name} onClick={(e) => { setRaw(false); setBig(x.id); const el = e.currentTarget.closest(".tn"); setTimeout(() => { const q = el.querySelector(".tn-big"); if (q) q.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); }}><img src={x.skip ? x.o : out[x.id] || x.o} alt="" />{x.skip && <em>{T("ไม่แต่ง")}</em>}</button>)}</div>
      {done ? (
        <div className="cu-res tn-done" role="status">
          <b>✅ {T("แต่งเสร็จแล้ว {a} รูป รูปเดิมยังอยู่ครบ", { a: done.length })}</b>
          <button type="button" className="btn-ink" onClick={() => onDown(done)}>{T("📲 บันทึกลงเครื่อง")}</button>
          <button type="button" className="btn-pill" onClick={() => onShare(done)}>{T("แชร์ไปแอปอื่น")}</button>
          <button type="button" className="btn-pill" onClick={() => onDone(done)}>{T("เอาไปทำสไลด์ คลิป หรือชุดต่อ")}</button>
        </div>
      ) : msg ? <p className="cu-busy" role="status">{msg}</p> : (
        <div className="tn-go"><button type="button" className="btn-ink" onClick={finish}>{T("✓ เอาแบบนี้ เก็บทั้ง {a} รูป", { a: n })}</button></div>
      )}
      {err && <p className="cps-err" role="alert">{err}</p>}
      {!msg && <button type="button" className="btn-pill" onClick={ask}>{T("เลือกรูปใหม่")}</button>}
      <p className="cp-note">{T("ปรับแค่แสงและสี ไม่วาดหรือเพิ่มอะไรในรูป ทำในเครื่องนี้ทั้งหมด รูปที่แต่งแล้วเก็บเป็นรูปใหม่")}</p>
    </div>
  );
}
