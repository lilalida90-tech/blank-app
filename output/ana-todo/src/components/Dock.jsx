import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { SECTIONS, IMG } from "../lib/util.js";
import { T, useLang, setLang } from "../lib/i18n.js";

const SPRING = { type: "spring", stiffness: 380, damping: 30 };

export default function Dock({ active }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const lang = useLang();
  const en = lang === "en";
  useEffect(() => {
    const nav = ref.current, b = nav && nav.querySelector('[aria-current="page"]');
    if (!b) return;
    nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce]);
  return (
    <nav className="dock" aria-label={T("เมนูหมวด")}>
      <div className="dock-in">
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
      </div>
    </nav>
  );
}
