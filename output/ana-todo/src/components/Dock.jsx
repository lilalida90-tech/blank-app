import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { SECTIONS, IMG } from "../lib/util.js";

export default function Dock({ active }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const nav = ref.current, b = nav && nav.querySelector('[aria-current="page"]');
    if (!b) return;
    nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2, behavior: reduce ? "auto" : "smooth" });
  }, [active, reduce]);
  return (
    <nav className="dock" aria-label="เมนูหมวด">
      <div className="dock-in" ref={ref} data-lenis-prevent>
        {SECTIONS.map(([k, , th, short]) => {
          const on = k === active;
          return (
            <a key={k} href={k === "home" ? "#/" : "#/" + k} className={"dock-btn" + (on ? " on" : "")} aria-current={on ? "page" : undefined} title={th}>
              {on && <motion.span layoutId="dock-lens" className="dock-lens" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
              <img src={IMG(`icons/${k}.webp`)} alt="" className="dock-ic" width="32" height="32" decoding="async" />
              <span className="dock-lb">{short}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
