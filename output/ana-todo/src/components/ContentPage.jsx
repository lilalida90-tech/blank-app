import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { S, save, useStore, toast, getCap, blobUrl, status, cloudDoc, adoptRemote, fetchPhoto } from "../lib/store.js";
import { today, uid, thD } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { PLATFORMS, STATUSES, TAGS, PROMPTS, COLLECTIONS, TYPES, MAX_VIDEO_MB, posted, eng, stats, advice, aiText, saveVideo, loadVideo, delVideo, shrink, fromLink } from "../lib/clips.js";
import PageHead from "./PageHead.jsx";
import SlideMaker from "./SlideMaker.jsx";
import Collage from "./Collage.jsx";
import Cutout from "./Cutout.jsx";
import { STANDALONE } from "../lib/standalone.js";
import { packLabel, packIds, getFile, delPackFiles } from "../lib/packs.js";
import { getMedia, allowed } from "../lib/cutlib.js";

// ตัดต่อคลิป: มีเฉพาะเว็บบน GitHub (โหลดโมเดล AI จากภายนอก) และโหลดโค้ดเมื่อเปิดแท็บนี้เท่านั้น
const ClipStudio = STANDALONE ? lazy(() => import("./ClipStudio.jsx")) : null;

// หมวดคอนเทนต์: คลังคลิป/รูปของเราเอง (แนบไฟล์เก็บในเครื่องนี้) · แม่แบบ prompt · สถิติของช่องตัวเอง
const FRAMES = [["none", "ไม่มีกรอบ"], ["glass", "แก้วใส"], ["polaroid", "โพลารอยด์"], ["film", "ฟิล์ม"]];
const ACCENTS = [["#C9A24A", "ทอง"], ["#8DB48A", "เขียว"], ["#EBB8AA", "ชมพู"], ["#7FB2D9", "ฟ้า"], ["#F5F0E6", "ขาว"]];
const fk = (id, t, n = 0) => id + ":" + t + (n ? ":" + n : "");
const num = (v) => (+v > 0 ? +v : 0);
const fmtN = (v) => { v = num(v); return v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? (v / 1e3).toFixed(1) + "K" : String(v); };

export default function ContentPage() {
  useStore();
  const [tab, setTab] = useState("gallery");
  const [edit, setEdit] = useState(null); // null | "new" | id
  const [plat, setPlat] = useState("");
  const [pk, setPk] = useState(0); // เปิดหน้า "ชุด" จากการ์ดในคลัง
  const items = S.content.items.slice().sort((a, b) => ((b.date || "") < (a.date || "") ? -1 : 1));
  const list = plat ? items.filter((x) => (x.platform || "อื่นๆ") === plat) : items;
  const st = stats(S.content.items);
  const [lk, setLk] = useState("");
  const [cl, setCl] = useState(null);
  const [, tick2] = useState(0);
  const check = async () => {
    setCl({ busy: true });
    try { const d = cloudDoc("content"); if (!d || !d.get) { setCl({ msg: T("ตรวจที่เก็บออนไลน์ไม่ได้ในโหมดนี้") }); return; } const sn = await d.get(); const v = sn.exists ? sn.data() : null; if (!v) { setCl({ n: 0 }); return; } const ids = (v.items || []).flatMap((x) => [...(x.imgIds || []), ...(x.coverId ? [x.coverId] : [])]); let found = 0; for (const id of ids) { if (await fetchPhoto(id)) found++; } setCl({ n: (v.items || []).length, t: v.updatedAt, v, p: ids.length ? found + "/" + ids.length : "" }); tick2((k) => k + 1); }
    catch (e) { setCl({ msg: T("ตรวจไม่สำเร็จ") + " (" + ((e && e.code) || "error") + ")" }); }
  };
  useEffect(() => { const t = setTimeout(syncCloud, 1500); return () => clearTimeout(t); }, []);
  const addLink = (e) => { e.preventDefault(); const r = fromLink(lk); if (!r) { toast(T("วางลิงก์ที่ขึ้นต้นด้วย https:// ")); return; } setLk(""); setEdit({ ...r, text: r.platform + " " + thD(today()) }); };

  return (
    <section className="sect">
      <PageHead k="content">
        <button type="button" className="btn-ink" onClick={() => setEdit("new")}>{T("+ เพิ่มคอนเทนต์")}</button>
      </PageHead>
      <div className="lg-panel cp">
        <div className="cp-tabs" role="tablist">
          {[["gallery", "คลังของฉัน"], ...(STANDALONE ? [["cut", "ตัดต่อคลิป"]] : [["slide", "ทำสไลด์"], ["collage", "ตกแต่งรูป"], ["cutout", "ตัดพื้นหลัง"]]), ["tpl", "แม่แบบ"], ["stats", "สถิติ"]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => { setPk(0); setTab(k); }}>{T(l)}</button>
          ))}
        </div>
        {tab === "gallery" && (
          <>
            <form className="cp-link" onSubmit={addLink}>
              <input type="url" inputMode="url" value={lk} onChange={(e) => setLk(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData("text"); if (fromLink(t)) { e.preventDefault(); setLk(""); const q = fromLink(t); setEdit({ ...q, text: q.platform + " " + thD(today()) }); } }} placeholder={T("วางลิงก์คลิป (TikTok / IG / Facebook / YouTube) แล้วกรอกแค่ยอดวิว")} aria-label={T("วางลิงก์คลิป")} />
              <button type="submit" className="btn-pill sm">{T("เพิ่มจากลิงก์")}</button>
            </form>
            <div className="cp-filter">
              {["", ...PLATFORMS].map((p) => <button key={p || "all"} type="button" className={plat === p ? "on" : ""} onClick={() => setPlat(p)}>{p ? T(p) : T("ทั้งหมด")}</button>)}
            </div>
            {list.length ? (
              <div className="cp-grid">{list.map((x) => <Card key={x.id} x={x} avg={st.times(x)} onEdit={() => setEdit(x.id)} onPack={STANDALONE && x.pack ? () => { setPk(1); setTab("cut"); } : null} />)}</div>
            ) : (
              <p className="empty">{T("ยังไม่มีคอนเทนต์ กด “+ เพิ่มคอนเทนต์” แล้วแนบวิดีโอหรือรูปของเราเอง")}</p>
            )}
            <p className="cp-note">{T("รูปและภาพปกวิดีโอซิงค์ข้ามเครื่องให้ ส่วนไฟล์วิดีโอเต็มและเสียงเก็บในเครื่องที่แนบเท่านั้น (ข้ามเครื่องให้ดูจากลิงก์โพสต์) ชื่อ สถิติ และแคปชั่นซิงค์ตามปกติ")}</p>
            <div className="cp-sync" role="status">
              <span translate="no">{status.sync} · {S.content.items.length} {T("รายการในเครื่องนี้")}</span>
              <button type="button" className="btn-pill sm" onClick={async () => { await syncCloud(); save("content"); toast(T("ส่งข้อมูลของเครื่องนี้ขึ้นออนไลน์แล้ว")); }}>{T("ส่งข้อมูลเครื่องนี้ขึ้นออนไลน์ตอนนี้")}</button>
              <button type="button" className="btn-pill sm" onClick={check}>{T("ตรวจว่าออนไลน์มีกี่รายการ")}</button>
              {cl && (cl.msg ? <b translate="no">{cl.msg}</b> : cl.busy ? <b>…</b> : <b translate="no">{T("ออนไลน์มี {a} รายการ", { a: cl.n })}{cl.t ? " · " + cl.t.slice(0, 16).replace("T", " ") : ""}{cl.p ? " · " + T("รูปออนไลน์ {a}", { a: cl.p }) : ""}</b>)}
              {cl && cl.v && <button type="button" className="btn-pill sm" onClick={() => { adoptRemote("content", cl.v); toast(T("ดึงข้อมูลจากออนไลน์มาแทนที่แล้ว")); }}>{T("ดึงข้อมูลจากออนไลน์มาแทนที่เครื่องนี้")}</button>}
              <small>{T("กดบนเครื่องที่มีรายการครบที่สุด (เช่นโทรศัพท์) แล้วรีเฟรชอีกเครื่องเพื่อดึงลงมา")}</small>
            </div>
          </>
        )}
        {tab === "cut" && ClipStudio && <Suspense fallback={<p className="cp-note">{T("กำลังโหลด…")}</p>}><ClipStudio start={pk ? "sets" : "lib"} onStat={setEdit} /></Suspense>}
        {tab === "slide" && <SlideMaker />}
        {tab === "collage" && <Collage />}
        {tab === "cutout" && <Cutout onGo={setTab} />}
        {tab === "tpl" && <Templates />}
        {tab === "stats" && <Stats st={st} />}
      </div>
      {createPortal(<AnimatePresence>{edit && <Editor key={typeof edit === "object" ? edit.link : edit} init={typeof edit === "object" ? edit : null} id={edit === "new" || typeof edit === "object" ? null : edit} onClose={() => setEdit(null)} />}</AnimatePresence>, document.body)}
    </section>
  );
}

// ---------- การ์ดคอนเทนต์ ----------
// ---------- ซิงค์รูป/ภาพปกวิดีโอข้ามเครื่อง (ตัวไฟล์วิดีโอเต็มอยู่ในเครื่องที่แนบ) ----------
let lastErr = "";
async function cloudUp(blob) { try { const a = await getCap("assets"); if (!a) { lastErr = "no-assets"; return null; } const r = await a.upload(blob); return r && r.id; } catch (e) { lastErr = (e && (e.code || e.message)) || "error"; return null; } }
async function cloudRm(ids) { try { const a = await getCap("assets"); if (!a) return; for (const id of ids || []) { try { await a.delete(id); } catch (e) { /* ลบไปแล้ว */ } } } catch (e) { /* ไม่เป็นไร */ } }
function posterOf(file) {
  return new Promise((res) => {
    const u = URL.createObjectURL(file), v = document.createElement("video"); let done = false;
    const end = (b) => { if (done) return; done = true; URL.revokeObjectURL(u); res(b); };
    v.muted = true; v.playsInline = true; v.preload = "auto";
    v.onloadedmetadata = () => { try { v.currentTime = Math.min(1, (v.duration || 2) / 2); } catch (e) { end(null); } };
    v.onseeked = () => { try { const k = Math.min(1, 720 / Math.max(v.videoWidth, 1)), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => end(b), "image/jpeg", 0.7); } catch (e) { end(null); } };
    v.onerror = () => end(null); setTimeout(() => end(null), 9000); v.src = u;
  });
}
let syncing = false;
async function syncCloud() {
  if (syncing) return; syncing = true;
  try {
    const a = await getCap("assets"); if (!a) return;
    let n = 0;
    for (const it of S.content.items) {
      if (it.pack) continue; // ชุดคอนเทนต์: รูป/วิดีโออยู่ในเครื่องเท่านั้น ห้ามอัปโหลด
      try {
        if (it.nimg && !(it.imgIds && it.imgIds.length)) { const ids = []; for (let i = 1; i <= it.nimg; i++) { const b = await loadVideo(fk(it.id, "i", i)); if (!b) continue; const id = await cloudUp(await shrink(b, 1200, 0.75)); if (id) ids.push(id); } if (ids.length) { it.imgIds = ids; n++; } }
        if (it.hasVideo && !it.coverId) { const v = await loadVideo(fk(it.id, "v")); if (v) { const p = await posterOf(v); const id = p && (await cloudUp(p)); if (id) { it.coverId = id; n++; } } }
      } catch (e) { /* ข้ามรายการนี้ */ }
    }
    if (n) { save("content"); toast(T("ซิงค์รูปขึ้นออนไลน์แล้ว {a} รายการ เปิดบนเครื่องอื่นจะเห็นรูป", { a: n })); }
    else if (lastErr) toast(T("อัปโหลดรูปขึ้นออนไลน์ไม่สำเร็จ") + " (" + lastErr + ")");
  } finally { syncing = false; }
}

function useMedia(x) {
  const [m, setM] = useState({ video: "", imgs: [], audio: "" });
  useEffect(() => {
    let dead = false;
    const urls = [];
    const mk = (b) => { if (!b) return ""; const u = URL.createObjectURL(b); urls.push(u); return u; };
    (async () => {
      try {
        if (x.pack) {
          // ชุดคอนเทนต์: อ่านจากคลังรูปในเครื่องนี้
          const out = await getFile(x.id + ":out"), ms = out || !allowed() ? [] : (await getMedia(packIds(x))).slice(0, 10), cov = !out && !ms.length ? await getFile(x.id + ":cov") : null;
          if (!dead) setM({ video: out ? mk(out) : "", imgs: [...ms.map((m) => mk(m.kind === "image" ? m.blob : m.thumb)), ...(cov ? [mk(cov)] : [])], audio: "" });
          return;
        }
        const video = x.hasVideo ? mk(await loadVideo(fk(x.id, "v"))) : "";
        const imgs = [];
        for (let i = 1; i <= (x.nimg || 0); i++) imgs.push(mk(await loadVideo(fk(x.id, "i", i))));
        const audio = x.hasAudio ? mk(await loadVideo(fk(x.id, "a"))) : "";
        if (!dead) setM({ video, imgs: imgs.filter(Boolean), audio });
      } catch (e) { /* เครื่องนี้เก็บไฟล์ไม่ได้ */ }
    })();
    return () => { dead = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [x.id, x.hasVideo, x.nimg, x.hasAudio, x.mediaV, x.updated]); // eslint-disable-line react-hooks/exhaustive-deps
  return m;
}

function Card({ x, avg, onEdit, onPack }) {
  const m = useMedia(x);
  const sc = useRef(null), au = useRef(null);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(false);
  const d = x.deco || {};
  const frame = d.frame || "none";
  const accent = d.accent || "#C9A24A";
  const [, tick] = useState(0);
  const need = [...(x.imgIds || []), ...(x.coverId ? [x.coverId] : [])].filter((id) => !blobUrl(id)).join(",");
  useEffect(() => { if (!need) return; let dead = false; Promise.all(need.split(",").map((id) => fetchPhoto(id))).then(() => { if (!dead) tick((v) => v + 1); }); return () => { dead = true; }; }, [need]);
  const cloud = (x.imgIds || []).map(blobUrl).filter(Boolean), cover = x.coverId ? blobUrl(x.coverId) : "";
  const imgs = m.imgs.length ? m.imgs : cloud, away = !m.video && !imgs.length && x.hasVideo && cover;
  const hasMedia = m.video || imgs.length || away;
  const onScroll = () => { const e = sc.current; if (e) setI(Math.round(e.scrollLeft / e.clientWidth)); };
  const toggleAudio = () => { const a = au.current; if (!a) return; if (a.paused) { a.play(); setPlay(true); } else { a.pause(); setPlay(false); } };
  const tags = (x.tags || []).concat();
  return (
    <article className={"cpc f-" + frame} style={{ "--ac": accent }}>
      {hasMedia ? (
        <div className="cpc-media">
          {m.video ? (
            <video src={m.video} controls playsInline preload="metadata" />
          ) : away ? (
            <div className="cpc-away"><img src={cover} alt={x.text} loading="lazy" draggable="false" /><span>{T("▶ วิดีโอเต็มอยู่ในเครื่องที่แนบ กด “เปิดโพสต์” เพื่อดูจากลิงก์")}</span></div>
          ) : (
            <>
              <div className="cpc-sc" ref={sc} onScroll={onScroll} data-lenis-prevent>
                {imgs.map((u, k) => <img key={k} src={u} alt={x.text} loading="lazy" draggable="false" />)}
              </div>
              {imgs.length > 1 && <span className="cpc-n">{i + 1}/{imgs.length}</span>}
              {imgs.length > 1 && <div className="cpc-dots" aria-hidden="true">{imgs.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>}
              {(d.title || d.sub) && (
                <div className={"cpc-ov " + (d.pos === "bottom" ? "bot" : "top")}>
                  {d.title && <b translate="no">{d.title}</b>}
                  {d.sub && <span translate="no">{d.sub}</span>}
                </div>
              )}
              {d.sign && <i className="cpc-sign" translate="no">{d.sign}</i>}
            </>
          )}
          {m.audio && (
            <>
              <audio ref={au} src={m.audio} loop preload="none" onEnded={() => setPlay(false)} />
              <button type="button" className={"cpc-snd" + (play ? " on" : "")} onClick={toggleAudio} aria-pressed={play} aria-label={play ? T("หยุดเสียงประกอบ") : T("เล่นเสียงประกอบ")}>♪</button>
            </>
          )}
        </div>
      ) : (
        <div className="cpc-empty"><span>{x.pack ? T("รูปอยู่ในเครื่องที่สร้างชุดนี้") : x.hasVideo ? T("วิดีโอนี้เก็บอยู่ในเครื่องที่แนบ ดูได้จากลิงก์โพสต์") : x.nimg ? T("รูปกำลังซิงค์ ลองเปิดหน้านี้ใหม่อีกสักครู่") : T("ยังไม่ได้แนบไฟล์")}</span></div>
      )}
      <div className="cpc-b">
        <h3 translate="no">{x.text}</h3>
        <div className="cpc-chips">
          <span className="pill">{T(x.platform || "อื่นๆ")}</span>
          {x.pack && <span className="pill">📦 {T("ชุด")}</span>}
          <span className={"pill " + (posted(x) ? "g" : "")}>{T(x.pack ? packLabel(x) : x.status || "ไอเดีย")}</span>
          {x.date && <span className="pill">{thD(x.date)}{x.time ? " " + x.time : ""}</span>}
          {tags.map((t) => <span key={t} className="pill">{T(t)}</span>)}
        </div>
        {posted(x) && (num(x.views) > 0 || eng(x) > 0) && (
          <p className="cpc-st">
            <span title={T("ยอดวิว")}>👁 {fmtN(x.views)}</span><span title={T("ไลก์")}>♥ {fmtN(x.likes)}</span><span title={T("คอมเมนต์")}>💬 {fmtN(x.comments)}</span><span title={T("แชร์")}>↗ {fmtN(x.shares)}</span>
            {avg > 0 && <em className={avg >= 1 ? "up" : ""}>{T("{a} เท่าของค่าเฉลี่ยช่องเรา", { a: avg.toFixed(1) })}</em>}
          </p>
        )}
        {x.note && <p className="cpc-cap" translate="no">{x.note}</p>}
        <div className="cpc-act">
          {x.link && /^https:\/\//.test(x.link) && <a href={x.link} target="_blank" rel="noopener">{T("เปิดโพสต์")}</a>}
          {onPack && <button type="button" onClick={onPack}>📦 {T("เปิดชุด")}</button>}
          <button type="button" onClick={onEdit}>✎ {T("แก้ไข")}</button>
        </div>
      </div>
    </article>
  );
}

// ---------- หน้าต่างแก้ไข / แนบไฟล์ / ตกแต่ง ----------
function Editor({ id, init, onClose }) {
  const old = id ? S.content.items.find((x) => x.id === id) : null;
  const [f, setF] = useState(() => ({
    text: "", platform: "TikTok", status: "ไอเดีย", date: today(), time: "", tags: [], views: "", likes: "", comments: "", shares: "", note: "", link: "",
    deco: { frame: "none", accent: "#C9A24A", pos: "top", title: "", sub: "", sign: "" }, ...(old ? JSON.parse(JSON.stringify(old)) : init ? { ...init, status: "โพสต์แล้ว" } : {})
  }));
  const [vid, setVid] = useState(null);         // ไฟล์ใหม่ที่เลือก
  const [imgs, setImgs] = useState([]);
  const [aud, setAud] = useState(null);
  const [rmVid, setRmVid] = useState(false), [rmImg, setRmImg] = useState(false), [rmAud, setRmAud] = useState(false);
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const dec = (k, v) => setF((o) => ({ ...o, deco: { ...o.deco, [k]: v } }));
  const tog = (t) => set("tags", f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t]);
  const ref = useRef(null);
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (!f.text.trim()) return;
    setBusy(true); setErr("");
    try {
      const it = old || { id: uid(), subs: [] };
      if (!old) S.content.items.push(it);
      Object.assign(it, {
        text: f.text.trim(), platform: f.platform, status: f.status, date: f.date, time: f.time, tags: f.tags, deco: f.deco,
        views: f.views === "" ? "" : num(f.views), likes: f.likes === "" ? "" : num(f.likes), comments: f.comments === "" ? "" : num(f.comments), shares: f.shares === "" ? "" : num(f.shares),
        note: f.note, link: f.link.trim(), done: f.status === "โพสต์แล้ว"
      });
      // ไฟล์: เก็บเฉพาะในเครื่องนี้
      if (rmVid && it.hasVideo) { await delVideo(fk(it.id, "v")); it.hasVideo = false; if (it.coverId) { await cloudRm([it.coverId]); it.coverId = ""; } }
      if (vid) { await saveVideo(fk(it.id, "v"), vid); it.hasVideo = true; if (it.coverId) await cloudRm([it.coverId]); it.coverId = ""; const pb = await posterOf(vid); const pid = pb && (await cloudUp(pb)); if (pid) it.coverId = pid; }
      if (rmImg || imgs.length) {
        for (let n = 1; n <= (it.nimg || 0); n++) await delVideo(fk(it.id, "i", n));
        it.nimg = 0; await cloudRm(it.imgIds); it.imgIds = [];
      }
      if (imgs.length) {
        let n = 0; const ids = [];
        for (const im of imgs) { const b = await shrink(im, 1600, 0.85); await saveVideo(fk(it.id, "i", ++n), b); const cid = await cloudUp(await shrink(im, 1200, 0.75)); if (cid) ids.push(cid); }
        it.nimg = n; it.imgIds = ids;
      }
      if (rmAud && it.hasAudio) { await delVideo(fk(it.id, "a")); it.hasAudio = false; }
      if (aud) { await saveVideo(fk(it.id, "a"), aud); it.hasAudio = true; }
      it.mediaV = Date.now(); if (it.pack) it.updated = Date.now();
      save("content");
      toast(T("บันทึกแล้ว"));
      onClose();
    } catch (x) { setErr(T("เครื่องนี้เก็บไฟล์ไม่ได้ ลองไฟล์เล็กลงหรือเปิดในเบราว์เซอร์ปกติ")); }
    setBusy(false);
  };
  const del = async () => {
    if (!old) return;
    if (!confirmed) { setConfirmed(true); setTimeout(() => setConfirmed(false), 3000); return; }
    if (old.pack) await delPackFiles(old.id);
    try { await delVideo(fk(old.id, "v")); await delVideo(fk(old.id, "a")); for (let n = 1; n <= (old.nimg || 0); n++) await delVideo(fk(old.id, "i", n)); await cloudRm([...(old.imgIds || []), ...(old.coverId ? [old.coverId] : [])]); } catch (x) { /* ไม่เป็นไร */ }
    S.content.items = S.content.items.filter((x) => x.id !== old.id);
    save("content"); toast(T("ลบแล้ว")); onClose();
  };
  const [confirmed, setConfirmed] = useState(false);
  const pick = (setter, max) => (e) => {
    const fl = [...(e.target.files || [])];
    e.target.value = "";
    if (max && fl.some((x) => x.size > max * 1024 * 1024)) { setErr(T("วิดีโอใหญ่เกินไป (ไม่เกิน {a} MB)", { a: max })); return; }
    setErr(""); setter(fl);
  };

  return (
    <motion.div className="cps" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.form ref={ref} className="cps-in" role="dialog" aria-label={T(old ? "แก้ไขคอนเทนต์" : "เพิ่มคอนเทนต์")} onSubmit={submit} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 340, damping: 32 }} data-lenis-prevent>
        <h3>{T(old ? "แก้ไขคอนเทนต์" : "เพิ่มคอนเทนต์")}</h3>
        <label>{T("ชื่อคลิป / ไอเดีย")}<input value={f.text} onChange={(e) => set("text", e.target.value)} required /></label>

        {old && old.pack ? <p className="cp-note">📦 {T("รูปและคลิปของชุดนี้จัดการได้ที่ ตัดต่อคลิป > ชุด")}</p> : <fieldset><legend>{T("แนบไฟล์ (เก็บในเครื่องนี้)")}</legend>
          <label className="cps-file">{T("วิดีโอ")} ({T("ไม่เกิน {a} MB", { a: MAX_VIDEO_MB })})<input type="file" accept="video/*" onChange={pick((a) => { setVid(a[0] || null); setRmVid(false); }, MAX_VIDEO_MB)} /></label>
          {(old && old.hasVideo && !rmVid && !vid) && <p className="cps-has">{T("มีวิดีโอแนบอยู่")} <button type="button" onClick={() => setRmVid(true)}>{T("ลบ")}</button></p>}
          {vid && <p className="cps-has">{vid.name} · {(vid.size / 1048576).toFixed(1)} MB</p>}
          <label className="cps-file">{T("รูป (เลือกได้หลายรูป เป็นสไลด์เลื่อนได้)")}<input type="file" accept="image/*" multiple onChange={pick((a) => { setImgs(a); setRmImg(false); })} /></label>
          {(old && old.nimg > 0 && !rmImg && !imgs.length) && <p className="cps-has">{T("มีรูปแนบอยู่ {a} รูป", { a: old.nimg })} <button type="button" onClick={() => setRmImg(true)}>{T("ลบ")}</button></p>}
          {imgs.length > 0 && <p className="cps-has">{T("เลือกรูปใหม่ {a} รูป (แทนชุดเดิม)", { a: imgs.length })}</p>}
          <label className="cps-file">{T("เสียงประกอบ (mp3 / m4a)")}<input type="file" accept="audio/*" onChange={pick((a) => { setAud(a[0] || null); setRmAud(false); })} /></label>
          {(old && old.hasAudio && !rmAud && !aud) && <p className="cps-has">{T("มีเสียงประกอบอยู่")} <button type="button" onClick={() => setRmAud(true)}>{T("ลบ")}</button></p>}
          {aud && <p className="cps-has">{aud.name}</p>}
        </fieldset>}

        <div className="cps-g">
          <label>{T("แพลตฟอร์ม")}<select value={f.platform} onChange={(e) => set("platform", e.target.value)}>{PLATFORMS.map((p) => <option key={p} value={p}>{T(p)}</option>)}</select></label>
          <label>{T("สถานะ")}<select value={f.status} onChange={(e) => set("status", e.target.value)}>{STATUSES.map((p) => <option key={p} value={p}>{T(p)}</option>)}</select></label>
          <label>{T("วันที่")}<input type="date" value={f.date || ""} onChange={(e) => set("date", e.target.value)} /></label>
          <label>{T("เวลาโพสต์")}<input type="time" value={f.time || ""} onChange={(e) => set("time", e.target.value)} /></label>
        </div>
        <fieldset><legend>{T("แนวคลิป")}</legend>
          <div className="cps-tags">{TAGS.map((t) => <button key={t} type="button" className={f.tags.includes(t) ? "on" : ""} aria-pressed={f.tags.includes(t)} onClick={() => tog(t)}>{T(t)}</button>)}</div>
        </fieldset>
        <fieldset><legend>{T("สถิติ (จดเองจากแอป)")}</legend>
          <div className="cps-g">
            {[["views", "ยอดวิว"], ["likes", "ไลก์"], ["comments", "คอมเมนต์"], ["shares", "แชร์"]].map(([k, l]) => <label key={k}>{T(l)}<input type="number" min="0" inputMode="numeric" value={f[k]} onChange={(e) => set(k, e.target.value)} /></label>)}
          </div>
        </fieldset>
        <label>{T("แคปชั่น / โน้ต")}<textarea rows="3" value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        <label>{T("ลิงก์โพสต์ (https)")}<input type="url" value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" inputMode="url" /></label>

        <fieldset><legend>{T("ตกแต่งการ์ด")}</legend>
          <div className="cps-g">
            <label>{T("กรอบ")}<select value={f.deco.frame} onChange={(e) => dec("frame", e.target.value)}>{FRAMES.map(([k, l]) => <option key={k} value={k}>{T(l)}</option>)}</select></label>
            <label>{T("ตำแหน่งข้อความบนรูป")}<select value={f.deco.pos} onChange={(e) => dec("pos", e.target.value)}><option value="top">{T("บน")}</option><option value="bottom">{T("ล่าง")}</option></select></label>
          </div>
          <div className="cps-ac" role="radiogroup" aria-label={T("สีเน้น")}>{ACCENTS.map(([c, l]) => <button key={c} type="button" role="radio" aria-checked={f.deco.accent === c} aria-label={T(l)} className={f.deco.accent === c ? "on" : ""} style={{ background: c }} onClick={() => dec("accent", c)} />)}</div>
          <label>{T("หัวข้อบนรูป (ตัวใหญ่)")}<input value={f.deco.title} onChange={(e) => dec("title", e.target.value)} /></label>
          <label>{T("ข้อความรอง (แคปซูล)")}<input value={f.deco.sub} onChange={(e) => dec("sub", e.target.value)} /></label>
          <label>{T("ลายเซ็นท้ายรูป")}<input value={f.deco.sign} onChange={(e) => dec("sign", e.target.value)} /></label>
        </fieldset>

        {err && <p className="cps-err" role="alert">{err}</p>}
        <div className="cps-act">
          <button type="submit" className="btn-ink" disabled={busy}>{busy ? T("กำลังบันทึก…") : T("บันทึก")}</button>
          <button type="button" className="btn-pill" onClick={onClose}>{T("ยกเลิก")}</button>
          {old && <button type="button" className="btn-pill danger" onClick={del}>{confirmed ? T("แตะอีกครั้งเพื่อลบ") : T("ลบ")}</button>}
        </div>
      </motion.form>
    </motion.div>
  );
}

// ---------- คลังแม่แบบ (การ์ด + หมวด + ค้นหา + ตัวอย่างผลงานของเราเอง) ----------
const ICON = { video: "🎬", image: "🖼️", text: "✍️", app: "📱" };
const C = () => { if (!S.content.tpl) S.content.tpl = []; if (!S.content.saved) S.content.saved = []; if (!S.content.ex) S.content.ex = {}; return S.content; };
const allTpl = () => PROMPTS.concat((S.content.tpl || []).map((x) => ({ ...x, mine: true })));

async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (x) { /* ไม่เป็นไร */ }
    ta.remove(); return ok;
  }
}

function Templates() {
  useStore();
  const [q, setQ] = useState("");
  const [col, setCol] = useState("");
  const [ty, setTy] = useState("");
  const [open, setOpen] = useState(null); // key | "new"
  const saved = S.content.saved || [];
  const list = allTpl().filter((p) =>
    (!col || (p.col || []).includes(col)) && (!ty || (ty === "saved" ? saved.includes(p.k) : p.type === ty)) &&
    (!q.trim() || (p.t + " " + (p.d || "") + " " + (p.tags || []).join(" ") + " " + p.p).toLowerCase().includes(q.trim().toLowerCase())));
  const toggleSave = (k) => { const c = C(); c.saved = c.saved.includes(k) ? c.saved.filter((x) => x !== k) : [...c.saved, k]; save("content"); };
  return (
    <div className="cpt">
      <div className="cpt-cols" data-lenis-prevent>
        {COLLECTIONS.map(([n, ic]) => (
          <button key={n} type="button" className={col === n ? "on" : ""} aria-pressed={col === n} onClick={() => setCol(col === n ? "" : n)}>
            <span aria-hidden="true">{ic}</span><b>{T(n)}</b><small>{allTpl().filter((p) => (p.col || []).includes(n)).length} {T("แม่แบบ")}</small>
          </button>
        ))}
      </div>
      <input className="cpt-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("ค้นหาแม่แบบ เช่น ปก ฮุก แผนที่")} aria-label={T("ค้นหาแม่แบบ")} />
      <div className="cp-filter">
        {[["", "ทั้งหมด"], ...TYPES, ["saved", "★ บันทึกไว้"]].map(([k, l]) => <button key={k || "all"} type="button" className={ty === k ? "on" : ""} onClick={() => setTy(k)}>{T(l)}</button>)}
        <button type="button" className="add" onClick={() => setOpen("new")}>{T("+ แม่แบบของฉัน")}</button>
      </div>
      {list.length ? (
        <div className="cpt-grid">
          {list.map((p) => <TplCard key={p.k} p={p} saved={saved.includes(p.k)} onSave={() => toggleSave(p.k)} onOpen={() => setOpen(p.k)} />)}
        </div>
      ) : <p className="empty">{T("ไม่พบแม่แบบที่ตรงกัน")}</p>}
      {createPortal(<AnimatePresence>{open && <TplSheet key={open} k={open} onClose={() => setOpen(null)} />}</AnimatePresence>, document.body)}
    </div>
  );
}

function useEx(k) {
  const [urls, setUrls] = useState([]);
  const meta = (S.content.ex || {})[k];
  useEffect(() => {
    let dead = false; const us = [];
    (async () => {
      const out = [];
      try { for (let i = 1; i <= (meta ? meta.n : 0); i++) { const b = await loadVideo("tpl:" + k + ":" + i); if (b) { const u = URL.createObjectURL(b); us.push(u); out.push({ u, v: b.type.startsWith("video/") }); } } } catch (e) { /* ไม่เป็นไร */ }
      if (!dead) setUrls(out);
    })();
    return () => { dead = true; us.forEach((u) => URL.revokeObjectURL(u)); };
  }, [k, meta && meta.n, meta && meta.t]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

function TplCard({ p, saved, onSave, onOpen }) {
  const ex = useEx(p.k);
  const first = ex[0];
  return (
    <article className={"tc t-" + p.type}>
      <button type="button" className="tc-cover" onClick={onOpen} aria-label={T("ดูแม่แบบ") + " " + T(p.t)}>
        {first ? (first.v ? <video src={first.u} muted playsInline preload="metadata" /> : <img src={first.u} alt="" />) : <span className="tc-ic" aria-hidden="true">{ICON[p.type]}</span>}
        <span className="tc-badge">{T((TYPES.find((x) => x[0] === p.type) || [0, "ทำในแอปได้เลย"])[1])}</span>
      </button>
      <button type="button" className={"tc-save" + (saved ? " on" : "")} onClick={onSave} aria-pressed={saved} aria-label={T(saved ? "เอาออกจากที่บันทึก" : "บันทึกไว้")}>{saved ? "★" : "☆"}</button>
      <div className="tc-b">
        <div className="tc-tags">{p.u && <span className="pill">{p.u}</span>}{(p.tags || []).slice(0, 2).map((t) => <span key={t} className="pill" translate="no">{t}</span>)}</div>
        <h4 translate={p.mine ? "no" : undefined}>{p.mine ? p.t : T(p.t)}</h4>
        {p.d && <p translate={p.mine ? "no" : undefined}>{p.mine ? p.d : T(p.d)}</p>}
        <button type="button" className="btn-pill sm" onClick={onOpen}>{T("ดูแม่แบบ")}</button>
      </div>
    </article>
  );
}

function TplSheet({ k, onClose }) {
  useStore();
  const isNew = k === "new";
  const p = isNew ? null : allTpl().find((x) => x.k === k);
  const [f, setF] = useState(() => ({ t: "", u: "GPT", type: "image", d: "", tagsText: "", p: "" }));
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState("");
  const ex = useEx(isNew ? "-" : k);
  const fileRef = useRef(null);
  useEffect(() => { const h = (e) => e.key === "Escape" && onClose(); addEventListener("keydown", h); return () => removeEventListener("keydown", h); }, [onClose]);
  const saved = !isNew && (S.content.saved || []).includes(k);
  const copy = async () => { const d = await copyText(p.p); setOk(d); toast(T(d ? "คัดลอกแล้ว" : "คัดลอกไม่ได้ กดค้างที่ข้อความแล้วเลือกคัดลอก")); setTimeout(() => setOk(false), 2000); };
  const addEx = async (e) => {
    const fl = [...(e.target.files || [])]; e.target.value = "";
    if (!fl.length) return;
    try {
      const c = C(); const cur = c.ex[k] ? c.ex[k].n : 0; let n = cur;
      for (const fi of fl.slice(0, 6 - cur)) {
        if (/^video\//.test(fi.type)) { if (fi.size > MAX_VIDEO_MB * 1048576) { setErr(T("วิดีโอใหญ่เกินไป (ไม่เกิน {a} MB)", { a: MAX_VIDEO_MB })); continue; } await saveVideo("tpl:" + k + ":" + (++n), fi); }
        else if (/^image\//.test(fi.type)) await saveVideo("tpl:" + k + ":" + (++n), await shrink(fi, 1400, 0.85));
      }
      c.ex[k] = { n, t: Date.now() }; save("content");
    } catch (x) { setErr(T("เครื่องนี้เก็บไฟล์ไม่ได้ ลองไฟล์เล็กลงหรือเปิดในเบราว์เซอร์ปกติ")); }
  };
  const clearEx = async () => { const c = C(); const n = c.ex[k] ? c.ex[k].n : 0; for (let i = 1; i <= n; i++) await delVideo("tpl:" + k + ":" + i); delete c.ex[k]; save("content"); };
  const create = (e) => {
    e.preventDefault();
    if (!f.t.trim() || !f.p.trim()) return;
    const c = C();
    c.tpl.push({ k: "my" + uid(), t: f.t.trim(), u: f.u.trim(), type: f.type, d: f.d.trim(), p: f.p, col: [], tags: f.tagsText.split(/[,，\s]+/).filter(Boolean).slice(0, 5) });
    save("content"); toast(T("บันทึกแล้ว")); onClose();
  };
  const delMine = async () => { await clearEx(); const c = C(); c.tpl = c.tpl.filter((x) => x.k !== k); c.saved = c.saved.filter((x) => x !== k); save("content"); onClose(); };
  const toggleSave = () => { const c = C(); c.saved = c.saved.includes(k) ? c.saved.filter((x) => x !== k) : [...c.saved, k]; save("content"); };

  return (
    <motion.div className="cps" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {isNew ? (
        <motion.form className="cps-in" role="dialog" aria-label={T("เพิ่มแม่แบบของฉัน")} onSubmit={create} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} data-lenis-prevent>
          <h3>{T("เพิ่มแม่แบบของฉัน")}</h3>
          <label>{T("ชื่อแม่แบบ")}<input value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} required /></label>
          <div className="cps-g">
            <label>{T("ใช้กับ")}<input value={f.u} onChange={(e) => setF({ ...f, u: e.target.value })} placeholder="GPT / Gemini / CapCut" /></label>
            <label>{T("ประเภท")}<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{T(l)}</option>)}</select></label>
          </div>
          <label>{T("คำอธิบายสั้น ๆ")}<input value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} /></label>
          <label>{T("แท็ก (คั่นด้วยเว้นวรรค)")}<input value={f.tagsText} onChange={(e) => setF({ ...f, tagsText: e.target.value })} /></label>
          <label>{T("ข้อความ prompt")}<textarea rows="6" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} required /></label>
          <div className="cps-act"><button type="submit" className="btn-ink">{T("บันทึก")}</button><button type="button" className="btn-pill" onClick={onClose}>{T("ยกเลิก")}</button></div>
        </motion.form>
      ) : p && (
        <motion.section className="cps-in" role="dialog" aria-label={p.t} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} data-lenis-prevent>
          <div className="tc-tags">{p.u && <span className="pill">{p.u}</span>}<span className="pill">{T((TYPES.find((x) => x[0] === p.type) || [0, "ทำในแอปได้เลย"])[1])}</span>{(p.tags || []).map((t) => <span key={t} className="pill" translate="no">{t}</span>)}</div>
          <h3 translate={p.mine ? "no" : undefined}>{p.mine ? p.t : T(p.t)}</h3>
          {p.d && <p className="cp-note" translate={p.mine ? "no" : undefined}>{p.mine ? p.d : T(p.d)}</p>}
          <pre className="cpt-pre" translate="no">{p.p}</pre>
          <div className="cps-act">
            <button type="button" className="btn-ink" onClick={copy}>{ok ? T("คัดลอกแล้ว ✓") : T("คัดลอก prompt")}</button>
            <button type="button" className="btn-pill" onClick={toggleSave} aria-pressed={saved}>{saved ? "★ " + T("บันทึกไว้แล้ว") : "☆ " + T("บันทึกไว้")}</button>
          </div>
          <h4>{T("ตัวอย่างผลงาน")}</h4>
          {ex.length ? (
            <div className="tc-ex" data-lenis-prevent>{ex.map((m, i) => m.v ? <video key={i} src={m.u} controls playsInline preload="metadata" /> : <img key={i} src={m.u} alt="" />)}</div>
          ) : <p className="cp-note">{T("ยังไม่มีตัวอย่าง แนบผลงานที่เราทำจากแม่แบบนี้ไว้ดูทีหลัง (เก็บในเครื่องนี้)")}</p>}
          <div className="cps-act">
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={addEx} />
            <button type="button" className="btn-pill" onClick={() => fileRef.current && fileRef.current.click()} disabled={ex.length >= 6}>{T("+ แนบตัวอย่างของฉัน")}</button>
            {ex.length > 0 && <button type="button" className="btn-pill" onClick={clearEx}>{T("ลบตัวอย่าง")}</button>}
            {p.mine && <button type="button" className="btn-pill danger" onClick={delMine}>{T("ลบแม่แบบนี้")}</button>}
            <button type="button" className="btn-pill" onClick={onClose}>{T("ปิด")}</button>
          </div>
          {err && <p className="cps-err" role="alert">{err}</p>}
        </motion.section>
      )}
    </motion.div>
  );
}

// ---------- สถิติของช่องเราเอง (ไม่ใช่การทำนาย) ----------
const ADV = {
  tag: (r) => T("แนว “{a}” วิวเฉลี่ยสูงกว่าค่าเฉลี่ยช่อง {b} เท่า (จาก {c} คลิป) ลองทำแนวนี้ต่อ", { a: r.name, b: r.x.toFixed(1), c: r.n }),
  plat: (r) => T("แพลตฟอร์ม {a} ให้วิวเฉลี่ย {b} เท่าของค่าเฉลี่ยช่อง (จาก {c} คลิป)", { a: r.name, b: r.x.toFixed(1), c: r.n }),
  slot: (r) => T("โพสต์ช่วง {a} ได้วิวเฉลี่ย {b} เท่าของค่าเฉลี่ย (จาก {c} คลิป)", { a: r.name, b: r.x.toFixed(1), c: r.n }),
  day: (r) => T("โพสต์วัน{a} ได้วิวเฉลี่ย {b} เท่าของค่าเฉลี่ย (จาก {c} คลิป)", { a: r.name, b: r.x.toFixed(1), c: r.n }),
  eng: (r) => T("คลิป “{a}” มีอัตราโต้ตอบสูงสุด {b}% ลองดูว่าฮุกและเนื้อหามีอะไรที่คนอินเป็นพิเศษ", { a: r.name, b: (r.r * 100).toFixed(1) }),
  top: (r) => T("คลิป “{a}” วิวสูงกว่าค่าเฉลี่ยช่อง {b} เท่า ลองทำภาคต่อหรือแนวคล้ายกัน", { a: r.name, b: r.x.toFixed(1) }),
  weak: (r) => T("แนว “{a}” วิวต่ำกว่าค่าเฉลี่ย ({b} เท่า) ลองลดความถี่ หรือเปลี่ยนฮุกก่อน", { a: r.name, b: r.x.toFixed(1) })
};

function Stats({ st }) {
  const items = S.content.items;
  const adv = advice(items, st);
  const [ok, setOk] = useState(false);
  const copyAI = async () => { const d = await copyText(aiText(items, st)); setOk(d); toast(T(d ? "คัดลอกแล้ว ไปวางใน Claude หรือ GPT ได้เลย" : "คัดลอกไม่ได้ กดค้างที่ข้อความแล้วเลือกคัดลอก")); setTimeout(() => setOk(false), 2500); };
  const rows = (a, f) => a.map((r) => (
    <li key={r.k}><span>{T(r.k)}</span><b>{fmtN(r.views)}</b><small>{r.n} {T("คลิป")}{f ? "" : ""}</small></li>
  ));
  const best = S.content.items.filter((x) => posted(x) && num(x.views) > 0).sort((a, b) => num(b.views) - num(a.views)).slice(0, 3);
  if (!st.posted) return <p className="empty">{T("ยังไม่มีสถิติ กรอกยอดวิวในคลิปที่โพสต์แล้ว เว็บจะเทียบกับค่าเฉลี่ยของช่องเราเอง")}</p>;
  return (
    <div className="cps-st">
      <p className="cp-note">{T("นี่คือสถิติจากข้อมูลที่เราจดเอง ไม่ใช่การทำนาย ยิ่งจดมาก ยิ่งเห็นว่าแนวไหน เวลาไหนที่ช่องเราเด่นกว่าปกติ")}</p>
      <div className="cps-tiles">
        <div><span>{T("คลิปที่มีข้อมูล")}</span><b>{st.posted}</b></div>
        <div><span>{T("วิวรวม")}</span><b>{fmtN(st.totalViews)}</b></div>
        <div><span>{T("วิวเฉลี่ย/คลิป")}</span><b>{fmtN(Math.round(st.avgViews))}</b></div>
        <div><span>{T("อัตราโต้ตอบเฉลี่ย")}</span><b>{(st.avgRate * 100).toFixed(1)}%</b></div>
      </div>
      {st.posted < 3 && <p className="cp-note">{T("จดอย่างน้อย 3 คลิป ถึงจะเทียบ “กี่เท่าของค่าเฉลี่ย” ได้")}</p>}
      <h4>{T("คำแนะนำจากสถิติของช่องเรา")}</h4>
      {adv[0] && adv[0].k === "need" ? <p className="cp-note">{T("จดยอดวิวของคลิปที่โพสต์แล้วอีก {a} คลิป เว็บจะเริ่มแนะนำให้", { a: adv[0].a })}</p> : (
        <ul className="cps-adv">{adv.map((r, i) => <li key={i}>{ADV[r.k](r)}</li>)}</ul>
      )}
      <p className="cp-note">{T("คำแนะนำมาจากการคำนวณตัวเลขที่เราจดเอง ถ้าคลิปน้อยหรือแนวไม่หลากหลาย ผลอาจคลาดเคลื่อน ใช้เป็นแนวทาง ไม่ใช่คำรับรองว่าจะแมส")}</p>
      <button type="button" className="btn-pill" onClick={copyAI}>{ok ? T("คัดลอกแล้ว ✓") : T("คัดลอกสถิติไปถาม AI")}</button>
      {best.length > 0 && <><h4>{T("คลิปที่วิวสูงสุด")}</h4><ol className="cps-list">{best.map((x) => <li key={x.id}><span translate="no">{x.text}</span><b>{fmtN(x.views)}</b></li>)}</ol></>}
      {[["ตามแพลตฟอร์ม", st.byPlatform], ["ตามแนวคลิป", st.byTag], ["ตามช่วงเวลาที่โพสต์", st.bySlot], ["ตามวันที่โพสต์", st.byDay]].map(([h, a]) => a.length > 0 && (
        <section key={h}><h4>{T(h)} <small>{T("วิวเฉลี่ย")}</small></h4><ul className="cps-list">{rows(a)}</ul></section>
      ))}
    </div>
  );
}
