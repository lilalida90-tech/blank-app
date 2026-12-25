import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { bus, toast } from "../lib/store.js";

// ทำครบทุกงานของวัน: กลีบดอกไม้โปรย 2.5 วินาที
export default function Celebrate() {
  const [run, setRun] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => bus.on("celebrate", () => {
    toast("ทำครบทุกงานของวันแล้ว เก่งมากเลย");
    if (!reduce) setRun(Date.now());
  }), [reduce]);
  if (!run) return null;
  return <Burst key={run} onDone={() => setRun(0)} />;
}

const COLS = ["#EBB8AA", "#F2CFC4", "#FBF3E4", "#E7A796", "#F6EFDF", "#C9A24A"];

function Burst({ onDone }) {
  const ref = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const c = ref.current, g = c.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight, R = Math.random;
    c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = w < 700 ? 70 : 120;
    const ps = Array.from({ length: n }, () => ({ x: R() * w, y: -20 - R() * h * 0.6, vx: (R() - 0.5) * 1.6, vy: 2 + R() * 3.2, s: 4 + R() * 6, a: R() * 6.28, va: (R() - 0.5) * 0.2, sw: R() * 6.28, col: COLS[(R() * COLS.length) | 0] }));
    const start = performance.now();
    let id = 0;
    const loop = (now) => {
      const t = now - start;
      g.clearRect(0, 0, w, h);
      g.globalAlpha = t > 2000 ? Math.max(0, 1 - (t - 2000) / 500) : 1;
      for (const p of ps) {
        p.sw += 0.06; p.x += p.vx + Math.sin(p.sw) * 0.9; p.y += p.vy; p.vy += 0.015; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.col;
        g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.283); g.fill(); g.restore();
      }
      if (t < 2500) id = requestAnimationFrame(loop); else done.current();
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} className="burst-canvas" aria-hidden="true" />;
}
