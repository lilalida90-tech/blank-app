import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { T, useLang } from "../lib/i18n.js";

// เครื่องเล่นเพลงจากลิงก์ YouTube (เพลย์ลิสต์หรือคลิปเดี่ยว) ใช้ YouTube IFrame Player
// เพลย์ลิสต์ที่ตั้งเป็นสาธารณะหรือ "ไม่แสดงในรายการ" เล่นได้ทันที ไม่ต้องล็อกอิน
const KEY = "todo-music";
const SPRING = { type: "spring", stiffness: 380, damping: 30 };

export function parseYT(u) {
  try {
    const x = new URL(String(u).trim());
    const list = x.searchParams.get("list");
    if (list) return { list, v: x.searchParams.get("v") || "" };
    if (/youtu\.be$/.test(x.hostname)) return { v: x.pathname.slice(1, 12) };
    const v = x.searchParams.get("v") || (x.pathname.match(/\/(?:embed|shorts)\/([\w-]{11})/) || [])[1];
    return v ? { v } : null;
  } catch (e) { return null; }
}

let apiP = null;
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiP) {
    apiP = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => { apiP = null; rej(new Error("load")); };
      document.head.appendChild(s);
      setTimeout(() => { if (!(window.YT && window.YT.Player)) { apiP = null; rej(new Error("timeout")); } }, 10000);
    });
  }
  return apiP;
}

const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const Ic = ({ d, s = 18 }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor" aria-hidden="true">{d}</svg>;
const I_PLAY = <path d="M8 5.5v13l11-6.5z" />;
const I_PAUSE = <path d="M7 5h4v14H7zM13 5h4v14h-4z" />;
const I_PREV = <path d="M11 6v12l-8.5-6zM20 6v12l-8.5-6z" />;
const I_NEXT = <path d="M13 6v12l8.5-6zM4 6v12l8.5-6z" />;
const I_NOTE = <path d="M9 4v11.2A3.4 3.4 0 1 0 11 18V8l8-1.6v6.8a3.4 3.4 0 1 0 2 3.1V3z" />;
const I_HEART = <path d="M12 20.5S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5z" />;
const I_SHUF = <path d="M16 4h4v4l-1.5-1.5L4.7 20.3 3.3 18.9 17.1 5.1zM3.3 5.1 4.7 3.7 9 8l-1.4 1.4zM15 15l1.4-1.4 2.1 2.1L20 14.2V19h-4.8l1.6-1.6z" />;
const I_REP = <path d="M7 7h10v3l4-4-4-4v3H5v6h2zM17 17H7v-3l-4 4 4 4v-3h12v-6h-2z" />;
const I_VOL = <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fillRule="evenodd" />;
const FAVK = "todo-music-fav";
const readFav = () => { try { return JSON.parse(localStorage.getItem(FAVK) || "[]"); } catch (e) { return []; } };

export default function Music() {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(false);
  const [url, setUrl] = useState(() => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } });
  const [draft, setDraft] = useState(url);
  const [state, setState] = useState("idle"); // idle | loading | ready | playing | paused | error
  const [info, setInfo] = useState({ title: "", author: "", vid: "", t: 0, d: 0, i: 0, n: 0 });
  const [shuf, setShuf] = useState(false);
  const [rep, setRep] = useState(false);
  const [favs, setFavs] = useState(readFav);
  const [thumbOk, setThumbOk] = useState(true);
  const [vol, setVol] = useState(70);
  const [err, setErr] = useState("");
  const pl = useRef(null), host = useRef(null);
  const cfg = parseYT(url);

  // สร้างเครื่องเล่นเมื่อมีลิงก์
  useEffect(() => {
    if (!cfg) return;
    let dead = false;
    setState("loading"); setErr("");
    loadYT().then((YT) => {
      if (dead) return;
      host.current.innerHTML = "<div></div>";
      pl.current = new YT.Player(host.current.firstChild, {
        width: 200, height: 200,
        videoId: cfg.list ? undefined : cfg.v,
        playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, ...(cfg.list ? { listType: "playlist", list: cfg.list } : {}) },
        events: {
          onReady: (e) => { e.target.setVolume(vol); setState("ready"); },
          onStateChange: (e) => setState(e.data === 1 ? "playing" : e.data === 2 ? "paused" : e.data === 0 ? "paused" : e.data === 3 ? "loading" : "ready"),
          onError: (e) => { setState("error"); setErr(e.data === 150 || e.data === 101 || e.data === 100 ? "คลิปนี้เล่นนอก YouTube ไม่ได้ หรือเพลย์ลิสต์เป็นส่วนตัว" : "เล่นเพลงไม่ได้"); }
        }
      });
    }).catch(() => { if (!dead) { setState("error"); setErr("โหลดเครื่องเล่น YouTube ไม่ได้ (ตรวจอินเทอร์เน็ต หรือหน้านี้ไม่อนุญาต)"); } });
    return () => { dead = true; try { pl.current && pl.current.destroy(); } catch (e) { /* ไม่เป็นไร */ } pl.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // อัปเดตเวลา/ชื่อเพลง
  useEffect(() => {
    if (state !== "playing" && state !== "paused") return;
    const tick = () => {
      const p = pl.current; if (!p || !p.getCurrentTime) return;
      let title = "", author = "", vid = "", i = 0, n = 0;
      try { const vd = p.getVideoData() || {}; title = vd.title || ""; author = vd.author || ""; vid = vd.video_id || ""; i = p.getPlaylistIndex(); n = (p.getPlaylist() || []).length; } catch (e) { /* ยังไม่พร้อม */ }
      setInfo((o) => { if (o.vid !== vid) setThumbOk(true); return { title, author, vid, t: p.getCurrentTime(), d: p.getDuration(), i, n }; });
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [state]);

  const p = () => pl.current;
  const play = () => { const x = p(); if (!x) return; state === "playing" ? x.pauseVideo() : x.playVideo(); };
  const go = (d) => { const x = p(); if (!x) return; try { d > 0 ? x.nextVideo() : x.previousVideo(); } catch (e) { /* ไม่เป็นไร */ } };
  const setV = (v) => { setVol(v); try { p() && p().setVolume(v); } catch (e) { /* ไม่เป็นไร */ } };
  const seek = (v) => { try { p() && p().seekTo(+v, true); } catch (e) { /* ไม่เป็นไร */ } setInfo((o) => ({ ...o, t: +v })); };
  const toggleShuf = () => { const v = !shuf; setShuf(v); try { p() && p().setShuffle(v); } catch (e) { /* ไม่เป็นไร */ } };
  const toggleRep = () => { const v = !rep; setRep(v); try { p() && p().setLoop(v); } catch (e) { /* ไม่เป็นไร */ } };
  const isFav = !!info.vid && favs.some((f) => f.id === info.vid);
  const toggleFav = () => {
    if (!info.vid) return;
    const next = isFav ? favs.filter((f) => f.id !== info.vid) : [...favs, { id: info.vid, title: info.title }];
    setFavs(next);
    try { localStorage.setItem(FAVK, JSON.stringify(next)); } catch (e) { /* ไม่เป็นไร */ }
  };
  const save = (e) => {
    e.preventDefault();
    const v = draft.trim();
    if (v && !parseYT(v)) { setErr("ลิงก์นี้ไม่ใช่ลิงก์ YouTube"); return; }
    try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (x) { /* ไม่เป็นไร */ }
    setErr(""); setUrl(v); setPanel(false);
    if (!v) { setState("idle"); setInfo({ title: "", author: "", vid: "", t: 0, d: 0, i: 0, n: 0 }); }
  };

  const playing = state === "playing";
  const title = info.title || (cfg ? (state === "loading" ? T("กำลังโหลด…") : T("กดเล่นเพื่อเริ่ม")) : T("ยังไม่ได้ใส่ลิงก์เพลง"));
  const sub = info.author || (info.n > 1 ? `${info.i + 1}/${info.n}` : "");
  const left = Math.max(0, (info.d || 0) - (info.t || 0));
  const dis = !cfg || state === "error";
  const G = ({ on, onClick, label, d, cls = "", dim }) => (
    <button type="button" className={"gm-fl " + cls + (on ? " on" : "")} onClick={onClick} disabled={dim} aria-label={label} aria-pressed={on === undefined ? undefined : !!on} title={label}>
      <Ic d={d} s={22} />
    </button>
  );

  return (
    <div className={"music" + (open ? " open" : "")} translate="no">
      <div className="yt-host" ref={host} aria-hidden="true" />
      <AnimatePresence initial={false} mode="wait">
        {!open ? (
          <motion.button
            key="fab"
            type="button"
            className="music-fab"
            onClick={() => setOpen(true)}
            aria-label={T("เปิดเครื่องเล่นเพลง")}
            title={T("เปิดเครื่องเล่นเพลง")}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={SPRING}
          >
            <span className={"vinyl" + (playing ? " spin" : "")}><i className="vlabel" /></span>
          </motion.button>
        ) : (
          <motion.section
            key="card"
            className="gm"
            aria-label={T("เครื่องเล่นเพลง")}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={SPRING}
          >
            <button type="button" className="gm-min" onClick={() => { setOpen(false); setPanel(false); }} aria-label={T("ย่อเครื่องเล่น")} title={T("ย่อเครื่องเล่น")}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div className="gm-drop">
              <span className="gm-shine" aria-hidden="true" />
              <div className="gm-top">
                <span className="gm-art">
                  {info.vid && thumbOk ? <img src={`https://i.ytimg.com/vi/${info.vid}/mqdefault.jpg`} alt="" onError={() => setThumbOk(false)} /> : null}
                </span>
                <div className="gm-txt">
                  <p className="gm-title" title={title}>{title}</p>
                  <p className="gm-sub">{sub || "\u00a0"}</p>
                </div>
                <span className={"gm-wave" + (playing ? " on" : "")} aria-hidden="true"><i /><i /><i /><i /><i /></span>
              </div>
              <div className="gm-time">
                <span>{fmt(info.t)}</span>
                <input type="range" min="0" max={Math.max(1, Math.floor(info.d || 1))} step="1" value={Math.floor(info.t || 0)} onChange={(e) => seek(e.target.value)} disabled={dis || !info.d} aria-label={T("เลื่อนเวลาเพลง")} style={{ "--p": (info.d ? Math.min(100, (info.t / info.d) * 100) : 0) + "%" }} />
                <span>-{fmt(left)}</span>
              </div>
              <div className="gm-ctl">
                <button type="button" onClick={() => go(-1)} disabled={dis} aria-label={T("เพลงก่อนหน้า")}><Ic d={I_PREV} s={26} /></button>
                <button type="button" className="go" onClick={play} disabled={dis || state === "loading"} aria-label={playing ? T("หยุดชั่วคราว") : T("เล่น")}><Ic d={playing ? I_PAUSE : I_PLAY} s={30} /></button>
                <button type="button" onClick={() => go(1)} disabled={dis} aria-label={T("เพลงถัดไป")}><Ic d={I_NEXT} s={26} /></button>
                <label className="gm-vol"><Ic d={I_VOL} s={16} /><input type="range" min="0" max="100" value={vol} onChange={(e) => setV(+e.target.value)} aria-label={T("ระดับเสียง")} style={{ "--p": vol + "%" }} /></label>
              </div>
            </div>
            <G cls="tl" on={rep} onClick={toggleRep} label={T("เล่นวนซ้ำ")} d={I_REP} dim={dis} />
            <G cls="tr" on={panel} onClick={() => setPanel((v) => !v)} label={T("ตั้งค่าเพลย์ลิสต์")} d={I_NOTE} />
            <G cls="bl" on={shuf} onClick={toggleShuf} label={T("สุ่มเพลง")} d={I_SHUF} dim={dis} />
            <G cls="br" on={isFav} onClick={toggleFav} label={T("เพลงโปรด")} d={I_HEART} dim={!info.vid} />
            {panel && (
              <form className="gm-panel" onSubmit={save}>
                <label>{T("ลิงก์เพลย์ลิสต์ YouTube")}<input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://www.youtube.com/playlist?list=…" inputMode="url" /></label>
                <p className="gm-hint">{T("เพลย์ลิสต์ที่ตั้งเป็น “สาธารณะ” หรือ “ไม่แสดงในรายการ” เล่นได้เลยโดยไม่ต้องล็อกอิน")}</p>
                <button type="submit" className="btn-pill sm">{T("บันทึกลิงก์")}</button>
              </form>
            )}
            {err && <p className="gm-err" role="alert">{T(err)}</p>}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
