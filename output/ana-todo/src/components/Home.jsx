import { useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { S, useStore, vDate, bus } from "../lib/store.js";
import { SECTIONS, IMG, DS, today, pd, addD, thL, thD, num, daysTo, navigate } from "../lib/util.js";
import { useMedia } from "../lib/hooks.js";
import { todayRows, dayPct, dayDone, todosOn, closed, calEvents, bahtSum } from "../legacy/legacy.js";
import Legacy from "./Legacy.jsx";

const EASE = [0.16, 1, 0.3, 1];

export default function Home() {
  useStore();
  const t = today();
  const rows = todayRows();
  const dn = rows.reduce((a, r) => a + r[1], 0), tot = rows.reduce((a, r) => a + r[2], 0);
  const pct = tot ? Math.round((dn / tot) * 100) : 0;
  return (
    <div className="home-page">
      <Hero pct={pct} dn={dn} tot={tot} rows={rows} allDone={dayDone(t)} />
      <WeekStrip />
      <section className="block">
        <header className="sec-title"><h2 className="display">Collections</h2><p className="thai-sub">หมวดทั้งหมด · ปัดหรือกดลูกศร</p></header>
        <Carousel />
      </section>
      <section className="block">
        <header className="sec-title"><h2 className="display">Today at a glance</h2><p className="thai-sub">ภาพรวมของวันนี้</p></header>
        <div className="lg-panel"><Legacy view="home" /></div>
      </section>
    </div>
  );
}

function Hero({ pct, dn, tot, rows, allDone }) {
  const reduce = useReducedMotion();
  const [hi, setHi] = useState(false);
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    let tm = 0;
    const off = bus.on("celebrate", () => { setCheer(true); clearTimeout(tm); tm = setTimeout(() => setCheer(false), 4200); });
    return () => { off(); clearTimeout(tm); };
  }, []);
  const pose = cheer || allDone ? "cheer" : "wave";
  return (
    <section className="hero" aria-labelledby="hero-h">
      <h1 id="hero-h" className="sr-only">To Do List ของอนา</h1>
      <motion.span className="hw hw1" aria-hidden="true" initial={{ x: "-75vw", opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 1.15, ease: EASE }}>TO DO</motion.span>
      <motion.span className="hw hw2" aria-hidden="true" initial={{ x: "75vw", opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 1.15, delay: 0.12, ease: EASE }}>LIST</motion.span>
      <div className="hero-sub">
        <p className="thai-sub">สมุดบันทึกประจำวันของอนา</p>
        <p className="hero-date">{thL(today())}</p>
      </div>
      <button type="button" className="hero-mascot" onClick={() => setHi((v) => !v)} aria-label="มาสคอตภูตใบไม้ แตะเพื่อทักทาย">
        <motion.img
          src={IMG(pose === "cheer" ? "mascot-cheer.webp" : "mascot-wave.webp")}
          alt=""
          draggable="false"
          animate={reduce ? undefined : { rotate: [0, -3, 2, -3, 0], y: [0, -3, 0] }}
          transition={reduce ? undefined : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        />
        <AnimatePresence>
          {(hi || pose === "cheer") && (
            <motion.span className="bubble" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {pose === "cheer" ? "เย้! ครบทุกงานแล้ว" : "สวัสดีค่ะอนา วันนี้ทำอะไรดี"}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      <Ring pct={pct} dn={dn} tot={tot} rows={rows} />
    </section>
  );
}

function Ring({ pct, dn, tot, rows }) {
  const reduce = useReducedMotion();
  return (
    <div className="ring-card glass frost">
      <div className="ring-wrap">
        <svg viewBox="0 0 120 120" className="pring" role="img" aria-label={`ทำแล้ว ${pct} เปอร์เซ็นต์`}>
          <circle cx="60" cy="60" r="52" className="pring-track" />
          <motion.circle
            cx="60" cy="60" r="52" className="pring-gold"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: pct / 100, opacity: pct ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 1.2, ease: [0.65, 0, 0.35, 1] }}
          />
        </svg>
        <div className="ring-mid"><b>{pct}<small>%</small></b><span>ทำแล้ว {dn}/{tot}</span></div>
      </div>
      <ul className="ring-rows">
        {rows.map((r) => (
          <li key={r[3]}><a href={"#/" + r[3]}><i className={r[2] && r[1] >= r[2] ? "ok" : ""} />{r[0]}<b>{r[1]}/{r[2]}</b></a></li>
        ))}
      </ul>
    </div>
  );
}

function WeekStrip() {
  const t = today(), dw = pd(t).getDay(), mon = addD(t, -((dw + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addD(mon, i));
  return (
    <nav className="wkstrip glass frost" aria-label="สัปดาห์นี้">
      {days.map((d) => {
        const x = dayPct(d), off = 94.25 * (1 - x.p);
        return (
          <button key={d} type="button" className={d === t ? "on" : ""} onClick={() => { vDate.todo = d; navigate("/todo"); }} aria-label={`${thL(d)} ทำแล้ว ${x.dn}/${x.tot}`}>
            <span>{DS[pd(d).getDay()]}</span>
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15" className="wk-t" />
              <circle cx="18" cy="18" r="15" className="wk-p" style={{ strokeDashoffset: off.toFixed(1), opacity: x.p ? 1 : 0 }} />
              <text x="18" y="22.5" textAnchor="middle">{+d.slice(8)}</text>
            </svg>
          </button>
        );
      })}
    </nav>
  );
}

function statOf(k) {
  const t = today();
  switch (k) {
    case "cal": { const n = (calEvents()[t] || []).length; return n ? `วันนี้มี ${n} รายการ` : "วันนี้ยังว่าง"; }
    case "todo": { const l = todosOn(t); return `วันนี้เสร็จ ${l.filter(closed).length}/${l.length} งาน`; }
    case "daily": { const defs = S.daily.defs, L = S.daily.log[t] || {}; return `ติ๊กแล้ว ${defs.filter((x) => L[x.id]).length}/${defs.length} ข้อ`; }
    case "secretary": case "projects": case "content": return `ค้างอยู่ ${S[k].items.filter((x) => !closed(x)).length} รายการ`;
    case "trips": return `วางแผนไว้ ${S.trips.items.filter((x) => !closed(x)).length} ทริป`;
    case "sites": return `${S.sites.items.length} หน้างาน`;
    case "journal": return `${S.journal.items.length} ทริปในสมุด`;
    case "baht": return `เหลือวันนี้ ${num((+S.settings.budget || 50) - bahtSum(t))} บาท`;
    case "food": return `วันนี้ ${num(S.food.items.filter((f) => f.date === t).reduce((a, f) => a + (+f.kcal || 0), 0))} kcal`;
    case "novel": { const n = S.novel.chapters.filter((c) => c.done && !c.intro).length; return `เขียนแล้ว ${n}${+S.novel.total ? "/" + S.novel.total : ""} บท`; }
    case "exercise": return `7 วันนี้ ${S.exercise.logs.filter((l) => daysTo(l.date) > -7).length} ครั้ง`;
    case "money": { const it = S.money.items; return `สำเร็จ ${it.filter((x) => x.done).length}/${it.length} เป้า`; }
    case "stock": { const n = S.stock.items.filter((x) => x.exp && daysTo(x.exp) <= 30).length; return n ? `ใกล้หมดอายุ ${n} อย่าง` : `${S.stock.items.length} รายการ`; }
    case "news": return `${S.news.items.length} ข่าว`;
    case "prompts": return `${S.prompts.items.length} prompt`;
    case "backup": return S.settings.lastBackup ? `สำรองล่าสุด ${thD(String(S.settings.lastBackup).slice(0, 10))}` : "ยังไม่เคยสำรอง";
    default: return "";
  }
}

const CARDS = SECTIONS.filter((s) => s[0] !== "home");

function Carousel() {
  const [i, setI] = useState(0);
  const n = CARDS.length;
  const narrow = useMedia("(max-width: 640px)");
  const W = narrow ? 228 : 276, gap = W * 0.72;
  const drag = useMotionValue(0);
  const moved = useRef(false);
  const go = (d) => setI((v) => (v + d + n) % n);

  return (
    <div className="carousel" style={{ "--cw": W + "px" }} onKeyDown={(e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); }}>
      <motion.div
        className="car-stage"
        data-cursor="drag"
        style={{ x: drag, touchAction: "pan-y" }}
        onPanStart={() => { moved.current = true; }}
        onPan={(e, info) => drag.set(info.offset.x * 0.5)}
        onPanEnd={(e, info) => {
          if (info.offset.x < -40 || info.velocity.x < -400) go(1);
          else if (info.offset.x > 40 || info.velocity.x > 400) go(-1);
          animate(drag, 0, { type: "spring", stiffness: 300, damping: 30 });
          setTimeout(() => { moved.current = false; }, 60);
        }}
      >
        {CARDS.map((c, k) => {
          let off = k - i;
          if (off > n / 2) off -= n;
          if (off < -n / 2) off += n;
          const a = Math.abs(off);
          return (
            <motion.div
              key={c[0]}
              className={"ccard" + (off === 0 ? " center" : "")}
              initial={false}
              animate={{ x: off * gap, scale: off === 0 ? 1 : 0.82, rotateY: off === 0 ? 0 : off < 0 ? 18 : -18, opacity: off === 0 ? 1 : a === 1 ? 0.55 : a === 2 ? 0.22 : 0, zIndex: 10 - a }}
              transition={{ type: "spring", stiffness: 260, damping: 32 }}
              style={{ pointerEvents: a <= 1 ? "auto" : "none" }}
              aria-hidden={off !== 0}
            >
              <button
                type="button"
                className="ccard-in"
                tabIndex={off === 0 ? 0 : -1}
                onClick={() => { if (moved.current) return; if (off === 0) navigate("/" + c[0]); else go(off); }}
              >
                <span className="medal big"><img src={IMG(`icons/${c[0]}.webp`)} alt="" draggable="false" /></span>
                <span className="ccard-en">{c[1]}</span>
                <span className="ccard-th">{c[2]}</span>
                <span className="ccard-stat">{statOf(c[0])}</span>
                <span className="ccard-go">เปิดหมวด <span aria-hidden="true">→</span></span>
              </button>
            </motion.div>
          );
        })}
      </motion.div>
      <button type="button" className="car-arrow l" onClick={() => go(-1)} aria-label="การ์ดก่อนหน้า">‹</button>
      <button type="button" className="car-arrow r" onClick={() => go(1)} aria-label="การ์ดถัดไป">›</button>
      <div className="car-dots">
        {CARDS.map((c, k) => (
          <button key={c[0]} type="button" className={k === i ? "on" : ""} onClick={() => setI(k)} aria-label={`ไปที่การ์ด ${c[2]}`} aria-current={k === i ? "true" : undefined} />
        ))}
      </div>
    </div>
  );
}
