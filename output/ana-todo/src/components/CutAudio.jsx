import { useEffect, useRef, useState } from "react";
import { bus } from "../lib/store.js";
import { T } from "../lib/i18n.js";
import { allSongs, addSong, songFile, isVideo } from "../lib/songs.js";

const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
// ระบบเสียงของคลิป: เลือกเพลงจากคลังเพลง เพิ่ม mp3 หรือดึงเสียงจากวิดีโอมาเป็นเสียงประกอบ
export function SoundPanel({ music, setMusic, o, opt, media, url, clips, setErr, voices }) {
  const [songs, setSongs] = useState([]), [work, setWork] = useState(""), [from, setFrom] = useState(false), [md, setMd] = useState(0);
  const inp = useRef(null), alive = useRef(true);
  useEffect(() => { alive.current = true; const f = () => allSongs().then((a) => alive.current && setSongs(a)); f(); const off = bus.on("songs", f); return () => { alive.current = false; off(); }; }, []);
  useEffect(() => { setMd(0); if (!music) return; const u = URL.createObjectURL(music), a = new Audio(); a.preload = "metadata"; a.onloadedmetadata = () => alive.current && setMd(isFinite(a.duration) ? a.duration : 0); a.src = u; return () => { a.onloadedmetadata = null; a.removeAttribute("src"); URL.revokeObjectURL(u); }; }, [music]);
  const use = (f) => { setMusic(f); opt("mst", 0); };
  const take = async (f) => {
    setErr(""); setFrom(false); setWork(isVideo(f) ? T("กำลังดึงเสียงจากวิดีโอ {a}%", { a: 0 }) : T("กำลังเพิ่มเพลง…"));
    try { const s = await addSong(f, (q) => alive.current && setWork(T("กำลังดึงเสียงจากวิดีโอ {a}%", { a: Math.round(q * 100) }))); if (alive.current) use(songFile(s)); }
    catch (e) { if (alive.current) setErr(e && e.message === "silent" ? T("วิดีโอนี้ไม่มีเสียง") : e && e.name === "QuotaExceededError" ? T("พื้นที่ในเครื่องเต็ม ลบรูปที่ไม่ใช้ออกก่อน") : T("เปิดเสียงของไฟล์นี้ไม่ได้ในเบราว์เซอร์นี้")); }
    if (alive.current) setWork("");
  };
  const vids = media.filter((m) => m.kind === "video"), key = music && music.name + "|" + music.size;
  return (
    <fieldset><legend>{T("เสียงประกอบ")}</legend>
      <input ref={inp} type="file" accept="audio/*,video/*" hidden data-cut="music" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) take(f); }} />
      {work ? <p className="cu-busy" role="status">{work}</p> : <div className="cl-chips">
        <button type="button" onClick={() => inp.current.click()}>{T("🎵 เพิ่มเพลง mp3")}</button>
        <button type="button" className={from ? "on" : ""} disabled={!vids.length} onClick={() => setFrom(!from)}>{T("🎬 ดึงเสียงจากวิดีโอในคลัง")}</button>
      </div>}
      {from && <div className="cu-grid sm2" data-lenis-prevent>{vids.map((m) => <button key={m.id} type="button" aria-label={m.name} onClick={() => take(new File([m.blob], m.name, { type: m.blob.type || "video/mp4" }))}><img src={url(m)} alt="" loading="lazy" /><em>▶ {fmt(m.dur)}</em></button>)}</div>}
      {songs.length > 0 && <div className="cu-songs" role="group" aria-label={T("เพลงของฉัน")} data-lenis-prevent>{songs.map((s) => { const f = s.name + (s.ext || "") + "|" + s.blob.size, on = key === f; return <button key={s.id} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => use(songFile(s))}><b translate="no">{s.name}</b><small>{fmt(s.dur || 0)}</small></button>; })}</div>}
      {music && <>
        <div className="cl-chips"><span className="cu-now">🎵 <b translate="no">{music.name.slice(0, 40)}</b></span><button type="button" onClick={() => setMusic(null)}>{T("เอาเพลงออก")}</button></div>
        <label>{T("ความดังเพลง")}<input type="range" min="0" max="1" step="0.05" value={o.music} onChange={(e) => opt("music", +e.target.value)} /></label>
        {md > 5 && <label>{T("เริ่มเพลงที่ {a}", { a: fmt(o.mst || 0) })}<input type="range" min="0" max={Math.floor(md - 2)} step="0.5" value={o.mst || 0} onChange={(e) => opt("mst", +e.target.value)} /></label>}
        {voices.length > 0 && <label className="ck"><input type="checkbox" checked={o.duck !== false} onChange={(e) => opt("duck", e.target.checked)} /> {T("เบาเพลงลงตอนมีเสียงพูด")}</label>}
      </>}
      {clips.some((x) => x.kind === "video") && <label>{T("ความดังเสียงในวิดีโอ")}<input type="range" min="0" max="1" step="0.05" value={o.sound} onChange={(e) => opt("sound", +e.target.value)} /></label>}
      <p className="cp-note">{T("เพลงที่เพิ่มจะอยู่ในคลังเพลงเดียวกับปุ่มแผ่นเสียง ก่อนลงคลิปเช็กสิทธิ์เพลงด้วยนะ")}</p>
    </fieldset>
  );
}

// ไมค์: อัดเสียงพูดทับคลิป เริ่มจากช่วงที่เลือกอยู่
export function MicPanel({ rec, onRec, i, voices, upd, rm, o, opt, len, onFit }) {
  const [sure, setSure] = useState(""), end = voices.reduce((m, v) => Math.max(m, v.t + v.dur), 0);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(""), 3500); return () => clearTimeout(t); }, [sure]);
  return (
    <fieldset><legend>{T("เสียงพูดของฉัน")}</legend>
      <button type="button" className={"cu-rec" + (rec ? " on" : "")} aria-pressed={!!rec} disabled={rec === "wait"} onClick={onRec}><i aria-hidden="true" />{rec === "wait" ? T("กำลังเปิดไมค์…") : rec ? T("หยุดอัด") + " " + fmt(rec.s) : T("🎙️ อัดเสียง เริ่มที่ช่วงที่ {a}", { a: i + 1 })}</button>
      <p className="cp-note">{T("ตอนอัด คลิปจะเล่นแบบเงียบให้ดูไปพูดไป เสียงเก็บในเครื่องนี้เท่านั้น")}</p>
      {voices.map((v, n) => (
        <div key={v.id} className="cu-vo">
          <b>{T("เสียงที่ {a}", { a: n + 1 })} · {fmt(v.dur)}</b>
          <button type="button" className="btn-pill sm" onClick={() => (sure === v.id ? rm(v.id) : setSure(v.id))} aria-label={T("ลบเสียงที่ {a}", { a: n + 1 })}>{sure === v.id ? T("กดอีกครั้งเพื่อยืนยัน") : "✕"}</button>
          {v.blob === false ? <p className="cp-note">{T("เสียงนี้อยู่ในเครื่องที่อัดไว้ เล่นในเครื่องนี้ไม่ได้")}</p>
            : <label>{T("เริ่มพูดที่วินาที {a}", { a: v.t })}<input type="range" min="0" max={Math.max(0.5, Math.ceil(len))} step="0.1" value={v.t} onChange={(e) => upd(v.id, { t: +e.target.value })} /></label>}
        </div>
      ))}
      {voices.length > 0 && <label>{T("ความดังเสียงพูด")}<input type="range" min="0" max="2" step="0.05" value={o.voice ?? 1} onChange={(e) => opt("voice", +e.target.value)} /></label>}
      {end > len + 0.2 && <div className="cu-undo"><span>{T("เสียงพูดยาวกว่าคลิป {a} วินาที", { a: Math.round((end - len) * 10) / 10 })}</span><button type="button" className="btn-pill sm" onClick={() => onFit(end)}>{T("ยืดคลิปให้พอดี")}</button></div>}
    </fieldset>
  );
}
