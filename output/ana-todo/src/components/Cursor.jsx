import { useEffect, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useMedia } from "../lib/hooks.js";

// เคอร์เซอร์วงกลม เฉพาะเครื่องที่มีเมาส์
export default function Cursor() {
  const fine = useMedia("(hover: hover) and (pointer: fine)");
  const reduce = useReducedMotion();
  const x = useMotionValue(-100), y = useMotionValue(-100);
  const sx = useSpring(x, { stiffness: 520, damping: 42, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 520, damping: 42, mass: 0.5 });
  const [mode, setMode] = useState("");
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!fine) return;
    const root = document.documentElement;
    root.classList.add("has-cursor");
    const move = (e) => { if (e.pointerType !== "mouse") return; x.set(e.clientX); y.set(e.clientY); setShown(true); };
    const over = (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest("#modal:not([hidden])") && !t.closest(".sheet")) { setMode(""); return; }
      if (t.closest("input:not([type=checkbox]):not([type=file]),textarea,select,[contenteditable=true]")) setMode("text");
      else if (t.closest("[data-cursor=drag]") && !t.closest(".car-arrow,.car-dots")) setMode("drag");
      else if (t.closest("a,button,label,summary,[role=button],input[type=checkbox]")) setMode("hover");
      else setMode("");
    };
    const leave = () => setShown(false);
    addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerover", over, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      root.classList.remove("has-cursor");
      removeEventListener("pointermove", move);
      document.removeEventListener("pointerover", over);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, [fine, x, y]);

  if (!fine) return null;
  return (
    <motion.div className={"cursor " + mode} style={{ x: reduce ? x : sx, y: reduce ? y : sy, opacity: shown && mode !== "text" ? 1 : 0 }} aria-hidden="true">
      <span className="cursor-ring" />
      <span className="cursor-label">DRAG</span>
    </motion.div>
  );
}
