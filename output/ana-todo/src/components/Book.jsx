import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

// สมุดเปิด 2 หน้า (มือถือเหลือหน้าเดียว) พลิกหน้าแบบ 3D rotateY 0 → ∓180 ใน 0.7 วินาที มีเงาไล่บนกระดาษ
// หน้าที่กำลังพลิกใช้สำเนา HTML ของหน้าก่อน/หลัง จึงไม่ต้องวาดเนื้อหาซ้ำสองชุด
const FLIP = { duration: 0.7, ease: [0.645, 0.045, 0.355, 1] };

export default function Book({ ref, spreadKey, left, right, single, onTurn, canPrev = true, canNext = true, labels = {}, extra, className = "" }) {
  const reduce = useReducedMotion();
  const leftRef = useRef(null), rightRef = useRef(null);
  const pending = useRef(null);
  const [flip, setFlip] = useState(null);

  const turn = (dir) => {
    if (flip || pending.current) return;
    if ((dir > 0 && !canNext) || (dir < 0 && !canPrev)) return;
    if (reduce) { onTurn(dir); return; }
    const L = leftRef.current, Rr = rightRef.current;
    if (single) pending.current = { dir, front: Rr.innerHTML };
    else if (dir > 0) pending.current = { dir, front: Rr.innerHTML, under: L.innerHTML };
    else pending.current = { dir, front: L.innerHTML, under: Rr.innerHTML };
    const p = pending.current;
    setTimeout(() => { if (pending.current === p) pending.current = null; }, 600);
    onTurn(dir);
  };
  useImperativeHandle(ref, () => ({ turn }));

  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    const back = single ? "" : p.dir > 0 ? leftRef.current.innerHTML : rightRef.current.innerHTML;
    setFlip({ ...p, back, k: Date.now() });
  }, [spreadKey, single]);

  // กันหน้ากระดาษค้าง ถ้าแอนิเมชันไม่ได้แจ้งว่าจบ
  useEffect(() => {
    if (!flip) return;
    const t = setTimeout(() => setFlip((f) => (f && f.k === flip.k ? null : f)), 1100);
    return () => clearTimeout(t);
  }, [flip]);

  const pan = single
    ? {
        onPanEnd: (e, info) => {
          if (Math.abs(info.offset.x) < Math.abs(info.offset.y) * 1.2) return;
          if (info.offset.x < -55 || info.velocity.x < -500) turn(1);
          else if (info.offset.x > 55 || info.velocity.x > 500) turn(-1);
        },
        style: { touchAction: "pan-y" }
      }
    : {};

  const side = single ? "one" : flip && flip.dir > 0 ? "r" : "l";
  return (
    <motion.div className={"book " + (single ? "single " : "") + className} {...pan}>
      {!single && <div className="page left" ref={leftRef}>{left}</div>}
      <div className={"page " + (single ? "one" : "right")} ref={rightRef}>{single ? <>{left}{right}</> : right}</div>
      <span className="spine" aria-hidden="true" />
      {extra}

      {flip && !single && (
        <div className={"page under " + (flip.dir > 0 ? "left" : "right")} aria-hidden="true" dangerouslySetInnerHTML={{ __html: flip.under }} />
      )}
      {flip && (
        <>
          <motion.i
            className={"cast " + (single ? "one" : flip.dir > 0 ? "r" : "l")}
            aria-hidden="true"
            initial={{ opacity: 0.55 }}
            animate={{ opacity: 0 }}
            transition={FLIP}
          />
          <motion.div
            key={flip.k}
            className={"leaf " + side}
            aria-hidden="true"
            style={{ transformOrigin: flip.dir > 0 ? "left center" : "right center" }}
            initial={{ rotateY: 0 }}
            animate={{ rotateY: flip.dir > 0 ? -180 : 180 }}
            transition={FLIP}
            onAnimationComplete={() => setFlip(null)}
          >
            <div className={"page face front " + (single ? "one" : flip.dir > 0 ? "right" : "left")}>
              <div className="face-in" dangerouslySetInnerHTML={{ __html: flip.front }} />
              <motion.i className={"shade " + (flip.dir > 0 ? "from-l" : "from-r")} initial={{ opacity: 0 }} animate={{ opacity: [0, 0.5, 0.65] }} transition={FLIP} />
            </div>
            <div className={"page face back " + (single ? "one" : flip.dir > 0 ? "left" : "right")}>
              <div className="face-in" dangerouslySetInnerHTML={{ __html: flip.back }} />
              <motion.i className={"shade " + (flip.dir > 0 ? "from-r" : "from-l")} initial={{ opacity: 0.65 }} animate={{ opacity: [0.65, 0.4, 0] }} transition={FLIP} />
            </div>
          </motion.div>
        </>
      )}

      <div className="book-nav">
        <button type="button" className="turn prev" onClick={() => turn(-1)} disabled={!canPrev} aria-label={labels.prev || "หน้าก่อน"}>
          <span aria-hidden="true">‹</span> {labels.prevShort || ""}
        </button>
        <button type="button" className="turn next" onClick={() => turn(1)} disabled={!canNext} aria-label={labels.next || "หน้าถัดไป"}>
          {labels.nextShort || ""} <span aria-hidden="true">›</span>
        </button>
      </div>
    </motion.div>
  );
}
