import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { bus } from "../lib/store.js";
import { IMG } from "../lib/util.js";
import { useMedia } from "../lib/hooks.js";

const SAY = { wave: "สวัสดีค่ะอนา สู้ๆ นะ", cheer: "เย้! ครบทุกงานแล้ว" };

// ภูตใบไม้เดินไปมาที่ขอบล่าง หันกลับที่ขอบจอ แตะแล้วโบกมือ ทำงานครบแล้วดีใจ
export default function Mascot({ hidden }) {
  const reduce = useReducedMotion();
  const mobile = useMedia("(max-width: 899px)");
  const H = mobile ? 74 : 96, W = Math.round((H * 138) / 220);
  const x = useMotionValue(24);
  const [face, setFace] = useState(1);
  const [pose, setPose] = useState(null);
  const poseRef = useRef(null);
  const st = useRef({ x: 24, dir: 1 });
  const tm = useRef(0);
  poseRef.current = pose;

  const show = (p, ms) => {
    setPose(p);
    clearTimeout(tm.current);
    tm.current = setTimeout(() => setPose(null), ms);
  };

  useEffect(() => bus.on("celebrate", () => show("cheer", 4200)), []);
  useEffect(() => () => clearTimeout(tm.current), []);

  useEffect(() => {
    if (reduce || hidden) return;
    let id = 0, last = performance.now();
    const loop = (now) => {
      const dt = Math.min(64, now - last) / 1000; last = now;
      const s = st.current, max = innerWidth - W - 10;
      if (!poseRef.current && !document.hidden) {
        s.x += s.dir * 34 * dt;
        if (s.x >= max) { s.x = max; s.dir = -1; setFace(-1); }
        if (s.x <= 10) { s.x = 10; s.dir = 1; setFace(1); }
        x.set(s.x);
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [reduce, hidden, W, x]);

  if (hidden) return null;
  const src = pose === "cheer" ? "mascot-cheer.webp" : pose === "wave" ? "mascot-wave.webp" : reduce ? "mascot-walk-still.webp" : "mascot-walk.webp";
  const flip = !pose && !reduce && face < 0;

  return (
    <motion.button
      type="button"
      className={"mascot" + (reduce ? " still" : "")}
      style={reduce ? undefined : { x }}
      onClick={() => show("wave", 2400)}
      aria-label="มาสคอตภูตใบไม้ แตะเพื่อทักทาย"
    >
      <img src={IMG(src)} alt="" style={{ height: H, transform: flip ? "scaleX(-1)" : undefined }} draggable="false" />
      <AnimatePresence>
        {pose && (
          <motion.span key={pose} className="bubble" initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.2 }}>
            {SAY[pose]}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
