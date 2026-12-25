import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { S, useStore, bus, blobUrl } from "../lib/store.js";
import { today, pd, thD, z, ymd, addD, MONL, DS, navigate, yr } from "../lib/util.js";
import { T } from "../lib/i18n.js";
import { useMedia } from "../lib/hooks.js";
import { jList, tNo, stars, WEA, MOOD, editJournal, pickPhoto, toggleFavJ, shareJ, delPhotoJ, closed } from "../legacy/legacy.js";
import Book from "./Book.jsx";
import PageHead from "./PageHead.jsx";

const Ico = ({ d, className = "" }) => <svg className={"jico " + className} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;
const I_CAL = '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>';
const I_PPL = '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 19a6 6 0 0 1 12 0M14 19a4.5 4.5 0 0 1 7.5-3.3"/>';
const I_PIN = '<path d="M12 21s7-7.6 7-12a7 7 0 0 0-14 0c0 4.4 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>';
const TILT = [-4, 3, -2];

export default function JournalBook({ id }) {
  useStore();
  const all = jList();
  const single = useMedia("(max-width: 899px)");
  const book = useRef(null);
  const [toc, setToc] = useState(false);
  const [fresh, setFresh] = useState({});
  useEffect(() => bus.on("photo", ({ pid }) => setFresh((f) => ({ ...f, [pid]: true }))), []);

  let idx = id ? all.findIndex((x) => x.id === id) : 0;
  if (idx < 0) idx = 0;
  const e = all[idx] || null;
  const goTrip = (x) => navigate("/journal/" + encodeURIComponent(x.id));

  return (
    <section className="journal-page">
      <PageHead k="journal">
        <button type="button" className="btn-ink" onClick={() => editJournal(null)}>+ ทริปใหม่</button>
      </PageHead>
      <div className="jwrap">
        <Book
          ref={book}
          className="jbook"
          spreadKey={e ? e.id : "empty"}
          single={single}
          canPrev={idx > 0}
          canNext={idx < all.length - 1}
          onTurn={(dir) => { const n = all[idx + dir]; if (n) goTrip(n); }}
          labels={{ prev: "ทริปก่อนหน้า", next: "ทริปถัดไป", prevShort: "ใหม่กว่า", nextShort: "เก่ากว่า" }}
          left={<JLeft e={e} all={all} idx={idx} />}
          right={<JRight e={e} fresh={fresh} />}
          extra={
            <>
              <button type="button" className={"ribbon" + (toc ? " on" : "")} onClick={() => setToc((v) => !v)} aria-expanded={toc} aria-controls="jtoc">
                <span>สารบัญ</span>
              </button>
              <AnimatePresence>
                {toc && <Toc all={all} cur={e} onPick={(x) => { setToc(false); goTrip(x); }} onClose={() => setToc(false)} />}
              </AnimatePresence>
            </>
          }
        />
        <PunchCal e={e} />
      </div>
    </section>
  );
}

function JLeft({ e, all, idx }) {
  if (!e) {
    return (
      <div className="pg jl">
        <p className="j-no">TRAVEL JOURNAL</p>
        <h2 className="j-title">สมุดเที่ยวเล่มใหม่</h2>
        <p className="j-quote">“หน้าแรกรอเรื่องเล่าอยู่”</p>
        <p className="j-story">กด “+ ทริปใหม่” ใส่ที่ที่ไป วันที่ อากาศ ไปกับใคร แล้วเขียนเรื่องราวด้วยลายมือได้เลย</p>
        <button type="button" className="btn-ink" onClick={() => editJournal(null)}>+ ทริปใหม่</button>
      </div>
    );
  }
  const Y = e.date ? yr(pd(e.date).getFullYear()) : "";
  const dt = e.date ? thD(e.date) + (e.end && e.end > e.date ? " – " + thD(e.end) : "") + " " + Y : "ยังไม่ใส่วันที่";
  const maps = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(e.place || e.title || "");
  return (
    <div className="pg jl">
      <p className="j-no">{tNo(e, all)} <span>{T("· หน้า {a}/{b}", { a: idx + 1, b: all.length })}</span></p>
      <h2 className="j-title" translate="no">{e.title}</h2>
      <p className="j-route"><span>{e.from || "บ้าน"}</span><i aria-hidden="true" /><span translate="no">{e.place || e.title}</span></p>
      <dl className="j-facts">
        <div><dt>วันที่</dt><dd><Ico d={I_CAL} />{dt}</dd></div>
        <div><dt>อากาศ</dt><dd>{WEA[e.weather] ? <><Ico d={WEA[e.weather]} className="w" />{e.weather}</> : "–"}</dd></div>
        <div><dt>ไปกับ</dt><dd>{e.with ? <><Ico d={I_PPL} /><span translate="no">{e.with}</span></> : "–"}</dd></div>
        <div><dt>อารมณ์</dt><dd>{MOOD[e.mood] ? <><Ico d={MOOD[e.mood]} className="m" />{e.mood}</> : "–"}</dd></div>
      </dl>
      {e.quote && <p className="j-quote" translate="no">“{e.quote}”</p>}
      {e.desc && <p className="j-desc" translate="no">{e.desc}</p>}
      <div className="j-story">
        {e.story ? e.story.split("\n").map((p, i) => <p key={i} translate="no">{p || " "}</p>) : <p className="mute">ยังไม่ได้เขียนเรื่องราว กด “แก้ไข” แล้วเล่าทริปนี้ได้เลย</p>}
      </div>
      <p className="j-rate" aria-label={T("ความประทับใจ {a} จาก 5", { a: +e.rating || 0 })}><span>{stars(+e.rating || 0)}</span> ความประทับใจ</p>
      <div className="j-acts">
        <button type="button" onClick={() => editJournal(e.id)}>✎ แก้ไข</button>
        <button type="button" onClick={() => toggleFavJ(e.id)} aria-pressed={!!e.fav}>{e.fav ? "♥ ที่โปรดแล้ว" : "♡ ที่โปรด"}</button>
        <button type="button" onClick={() => shareJ(e.id)}>แชร์</button>
        <a href={maps} target="_blank" rel="noopener"><Ico d={I_PIN} />เส้นทาง</a>
      </div>
    </div>
  );
}

function JRight({ e, fresh }) {
  const ph = (e && e.photos) || [];
  return (
    <div className="pg jr">
      <p className="j-no right">PHOTOGRAPHS</p>
      <div className="polas">
        {[0, 1, 2].map((i) =>
          ph[i] ? (
            <Polaroid key={ph[i]} e={e} pid={ph[i]} i={i} isNew={!!fresh[ph[i]]} />
          ) : e && i === ph.length ? (
            <button key={"add" + i} type="button" className={"pola add p" + i} style={{ rotate: TILT[i] + "deg" }} onClick={() => pickPhoto({ jid: e.id })}>
              <span className="pola-img"><b>+</b><small>เพิ่มรูปทริป</small></span>
              <span className="tape" aria-hidden="true" />
            </button>
          ) : (
            <span key={"g" + i} className={"pola ghost p" + i} style={{ rotate: TILT[i] + "deg" }} aria-hidden="true"><span className="pola-img" /></span>
          )
        )}
      </div>
      {ph.length > 3 && <p className="pola-more">{T("และอีก {a} รูปในทริปนี้", { a: ph.length - 3 })}</p>}
      {e && ph.length >= 3 && <button type="button" className="btn-pill" onClick={() => pickPhoto({ jid: e.id })}>+ เพิ่มรูปอีก</button>}
      <p className="j-caption hand">{e ? (e.desc || e.place || e.title) : "รูปทริปจะติดเทปอยู่ตรงนี้"}</p>
    </div>
  );
}

function Polaroid({ e, pid, i, isNew }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3500); return () => clearTimeout(t); }, [armed]);
  const tilt = TILT[i];
  return (
    <motion.figure
      className={"pola p" + i}
      initial={isNew ? { y: -280, opacity: 0, rotate: tilt - 16, scale: 1.18 } : false}
      animate={{ y: 0, opacity: 1, rotate: tilt, scale: 1 }}
      transition={{ type: "spring", stiffness: 170, damping: 14, mass: 0.9 }}
    >
      <span className="pola-img"><img src={blobUrl(pid)} alt={T("รูปที่ {a} ของทริป {b}", { a: i + 1, b: e.title })} loading="lazy" /></span>
      <motion.span
        className="tape"
        aria-hidden="true"
        initial={isNew ? { scaleX: 0, opacity: 0 } : false}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{ delay: isNew ? 0.55 : 0, duration: 0.3, ease: "easeOut" }}
      />
      <button
        type="button"
        className={"pola-x" + (armed ? " armed" : "")}
        onClick={() => { if (!armed) { setArmed(true); return; } delPhotoJ(e.id, pid); }}
        aria-label={armed ? "แตะอีกครั้งเพื่อลบรูป" : T("ลบรูปที่ {a}", { a: i + 1 })}
      >
        {armed ? "ลบ?" : "×"}
      </button>
    </motion.figure>
  );
}

function Toc({ all, cur, onPick, onClose }) {
  const [fav, setFav] = useState(false);
  const list = fav ? all.filter((x) => x.fav) : all;
  useEffect(() => {
    const k = (ev) => { if (ev.key === "Escape") onClose(); };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <motion.div
      id="jtoc"
      className="toc"
      role="dialog"
      aria-label="สารบัญทริป"
      initial={{ opacity: 0, y: -24, rotate: -1.5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      data-lenis-prevent
    >
      <div className="toc-h">
        <p className="pg-title">Contents</p>
        <p className="pg-th">{T("สารบัญทริป · {a} ทริป", { a: all.length })}</p>
        <button type="button" className="toc-x" onClick={onClose} aria-label="ปิดสารบัญ">×</button>
      </div>
      <div className="toc-f">
        <button type="button" className={fav ? "" : "on"} onClick={() => setFav(false)}>{T("ทั้งหมด {a}", { a: all.length })}</button>
        <button type="button" className={fav ? "on" : ""} onClick={() => setFav(true)}>{T("♥ ที่โปรด {a}", { a: all.filter((x) => x.fav).length })}</button>
      </div>
      <ol className="toc-l">
        {list.map((x) => (
          <li key={x.id}>
            <button type="button" className={cur && x.id === cur.id ? "on" : ""} onClick={() => onPick(x)}>
              <small>{tNo(x, all)}</small>
              <b translate="no">{x.title}</b>
              <span>{x.date ? thD(x.date) : ""}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="toc-empty">{fav ? "ยังไม่มีทริปที่โปรด" : "ยังไม่มีทริป"}</li>}
      </ol>
      <button type="button" className="btn-ink" onClick={() => { onClose(); editJournal(null); }}>+ ทริปใหม่</button>
    </motion.div>
  );
}

// ปฏิทินรูเจาะตั๋ว: ไปแล้ว = เขียว · ทริปนี้ = ทอง · วางแผน (หมวดทริป) = เส้นประ
function PunchCal({ e }) {
  const [m, setM] = useState(null);
  useEffect(() => setM(null), [e && e.id]);
  const mm = m || ((e && e.date) || today()).slice(0, 7);
  const [Y, Mo] = mm.split("-").map(Number), lead = new Date(Y, Mo - 1, 1).getDay(), n = new Date(Y, Mo, 0).getDate(), t = today();
  const hit = {}, plan = {};
  const span = (x, fn) => { let d = x.date, g = 0; const end = x.end && x.end > x.date ? x.end : x.date; while (d <= end && g++ < 40) { fn(d); d = addD(d, 1); } };
  S.journal.items.forEach((x) => { if (x.date) span(x, (d) => { if (!hit[d]) hit[d] = x; }); });
  S.trips.items.forEach((x) => { if (x.date && !closed(x)) span(x, (d) => { plan[d] = x.text; }); });
  const inSel = (d) => !!(e && e.date && d >= e.date && d <= (e.end && e.end > e.date ? e.end : e.date));
  const prev = ymd(new Date(Y, Mo - 2, 1)).slice(0, 7), next = ymd(new Date(Y, Mo, 1)).slice(0, 7);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(<span key={"b" + i} />);
  for (let i = 1; i <= n; i++) {
    const d = mm + "-" + z(i), now = d === t ? " now" : "";
    if (hit[d]) cells.push(<button key={d} type="button" className={"hit" + (inSel(d) ? " sel" : "") + now} onClick={() => navigate("/journal/" + encodeURIComponent(hit[d].id))} aria-label={`${i} ${hit[d].title}`}>{i}</button>);
    else if (plan[d]) cells.push(<span key={d} className={"plan" + now} title={plan[d]}>{i}</span>);
    else cells.push(<span key={d} className={now.trim()}>{i}</span>);
  }
  return (
    <section className="pcal" aria-label="ปฏิทินทริป">
      <div className="pcal-h">
        <button type="button" onClick={() => setM(prev)} aria-label="เดือนก่อน">‹</button>
        <b>{MONL[Mo - 1]} {yr(Y)}</b>
        <button type="button" onClick={() => setM(next)} aria-label="เดือนถัดไป">›</button>
      </div>
      <div className="pcal-g">
        {DS.map((d) => <i key={d}>{d}</i>)}
        {cells}
      </div>
      <p className="pcal-leg"><span><i className="hit" />ไปมาแล้ว</span><span><i className="sel" />ทริปนี้</span><span><i className="plan" />วางแผนไว้</span></p>
    </section>
  );
}
