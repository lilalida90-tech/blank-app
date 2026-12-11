import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SECTIONS, IMG } from "../lib/util.js";
import { T, useLang, setLang } from "../lib/i18n.js";
import { useMedia } from "../lib/hooks.js";
import DayNight from "./DayNight.jsx";

const SPRING = { type: "spring", stiffness: 380, damping: 30 };
const KEY = "todo-dock";
const Chev = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export default function Dock({ active }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const lang = useLang();
  const en = lang === "en";
  const top = useMedia("(min-width: 900px)"); // จอใหญ่แถบอยู่บน มือถืออยู่ล่าง
  // ซ่อนแถบเมนูได้ (เหมือนพับริบบอนใน Excel) และจำไว้ครั้งหน้า
  const [min, setMinRaw] = useState(() => { try { return localStorage.getItem(KEY) === "min"; } catch (e) { return false; } });
  const setMin = (v) => { setMinRaw(v); try { localStorage.setItem(KEY, v ? "min" : "open"); } catch (e) { /* ไม่เป็นไร */ } };

  useEffect(() => {
    const nav = ref.current, b = nav && nav.querySelector('[aria-current="page"]');
    if (!b) return;
    nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce, min]);

  const edge = top ? -18 : 18;
  const cur = SECTIONS.find((s) => s[0] === active) || SECTIONS[0];
  return (
    <nav className={"dock" + (min ? " is-min" : "")} aria-label={T("เมนูหมวด")}>
      <AnimatePresence initial={false}>
        {min ? (
          <motion.button
            key="mini"
            type="button"
            className="dock-mini"
            onClick={() => setMin(false)}
            aria-expanded="false"
            aria-label={T("แสดงแถบเมนู")}
            title={T("แสดงแถบเมนู")}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={SPRING}
          >
            <img src={IMG(`icons/${cur[0]}.webp`)} alt="" className="dock-ic" width="30" height="30" />
            <span className="dock-chev"><Chev /></span>
          </motion.button>
        ) : (
          <motion.div
            key="full"
            className="dock-in"
            initial={{ opacity: 0, y: edge, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: edge, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.2, 0.7, 0.3, 1] }}
          >
            <div className="dock-sc" ref={ref} data-lenis-prevent>
              {SECTIONS.map(([k, enT, th, short, enShort]) => {
                const on = k === active;
                return (
                  <a key={k} href={k === "home" ? "#/" : "#/" + k} className={"dock-btn" + (on ? " on" : "")} aria-current={on ? "page" : undefined} title={en ? enT : th}>
                    {on && <motion.span layoutId="dock-lens" className="dock-lens" transition={SPRING} />}
                    <img src={IMG(`icons/${k}.webp`)} alt="" className="dock-ic" width="32" height="32" decoding="async" />
                    <span className="dock-lb">{en ? enShort : short}</span>
                  </a>
                );
              })}
            </div>
            <div className="lang" role="group" aria-label={en ? "Language" : "เลือกภาษา"} translate="no">
              {["th", "en"].map((l) => (
                <button key={l} type="button" className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => setLang(l)} lang={l} title={l === "th" ? "ภาษาไทย" : "English"}>
                  {lang === l && <motion.span layoutId="lang-lens" className="lang-lens" transition={SPRING} />}
                  <span className="lang-t">{l.toUpperCase()}</span>
                </button>
              ))}
            </div>
            <DayNight />
            <button type="button" className="dock-hide" onClick={() => setMin(true)} aria-expanded="true" aria-label={T("ซ่อนแถบเมนู")} title={T("ซ่อนแถบเมนู")}>
              <Chev />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
