import { useEffect, useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useTimeOfDay } from "../lib/hooks.js";
import { IMG, clamp } from "../lib/util.js";
import { useBg } from "../lib/bg.js";

const THEME = { morning: "#e7c98f", day: "#9cc3e0", evening: "#e3a08c", night: "#14223f" };
const PERIODS = ["morning", "day", "evening", "night"];

function Tints({ tod, kind }) {
  return PERIODS.map((p) => (
    <div key={p} className={`tint ${kind} ${p}`} style={{ opacity: tod === p ? 1 : 0 }} aria-hidden="true" />
  ));
}

export default function Background() {
  const reduce = useReducedMotion();
  const todAuto = useTimeOfDay();
  const bg = useBg();
  const custom = bg.mode !== "default";
  // พื้นหลังที่เลือกเอง: ตัวหนังสือสลับสีอ่อน/เข้มตามความสว่างของภาพ (ใช้ชุดสีเดียวกับกลางคืน/กลางวัน)
  const tod = custom ? (bg.tone === "light" ? "day" : "night") : todAuto;
  const saver = reduce || (typeof navigator !== "undefined" && navigator.connection && navigator.connection.saveData);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 36, damping: 16 });
  const sy = useSpring(my, { stiffness: 36, damping: 16 });
  const { scrollY } = useScroll();

  // เมาส์/เอียงเครื่อง: ฟ้า x6 y4 · เนิน x16 y8 · ดอกไม้ x34 y14 · เลื่อนหน้า: ฟ้า .05 เนิน .12 ดอกไม้ .25
  const skyX = useTransform(sx, (v) => -v * 6);
  const skyY = useTransform([sy, scrollY], ([m, s]) => -m * 4 + Math.min(s * 0.05, 70));
  const hillX = useTransform(sx, (v) => -v * 16);
  const hillY = useTransform([sy, scrollY], ([m, s]) => -m * 8 + s * 0.12);
  const flowX = useTransform(sx, (v) => -v * 34);
  const flowY = useTransform([sy, scrollY], ([m, s]) => -m * 14 + s * 0.25);

  useEffect(() => {
    document.documentElement.dataset.tod = tod;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.appendChild(meta); }
    meta.content = THEME[tod];
  }, [tod]);

  useEffect(() => {
    if (reduce) { mx.set(0); my.set(0); return; }
    const move = (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      mx.set(clamp((e.clientX / innerWidth - 0.5) * 2, -1, 1));
      my.set(clamp((e.clientY / innerHeight - 0.5) * 2, -1, 1));
    };
    const tilt = (e) => {
      if (e.gamma == null) return;
      mx.set(clamp(e.gamma / 25, -1, 1));
      my.set(clamp(((e.beta ?? 45) - 45) / 25, -1, 1));
    };
    // iOS ต้องขออนุญาตก่อนอ่านการเอียง ขอครั้งเดียวตอนแตะจอครั้งแรก
    const ask = () => {
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === "function") D.requestPermission().catch(() => {});
    };
    // บางกรอบ (เช่นหน้าอาร์ติแฟกต์) ไม่อนุญาตเซนเซอร์ ถ้าไม่อนุญาตก็ไม่ฟัง ใช้การเลื่อนหน้าแทน
    const fp = document.permissionsPolicy || document.featurePolicy;
    const canTilt = !(fp && fp.allowsFeature) || (fp.allowsFeature("accelerometer") && fp.allowsFeature("gyroscope"));
    addEventListener("pointermove", move, { passive: true });
    if (canTilt) {
      addEventListener("deviceorientation", tilt, { passive: true });
      addEventListener("touchend", ask, { once: true });
    }
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("deviceorientation", tilt);
      removeEventListener("touchend", ask);
    };
  }, [reduce, mx, my]);

  return (
    <div className="bg" aria-hidden="true">
      {custom && (
        <>
          {bg.kind === "video" && !saver
            ? <video className="bg-media" key={bg.url} src={bg.url} poster={bg.poster || undefined} autoPlay muted loop playsInline preload="auto" />
            : <div className="bg-media" style={{ backgroundImage: `url(${bg.poster || bg.url})` }} />}
          <div className={"bg-scrim " + bg.tone} />
        </>
      )}
      {!custom && <><motion.div className="bg-sky" style={{ x: skyX, y: skyY }}>
        <div className="bg-sky-img" style={{ backgroundImage: `url(${IMG("sky.webp")})` }} />
        <Tints tod={tod} kind="sky" />
      </motion.div>
      <motion.div className="bg-hills" style={{ x: hillX, y: hillY, backgroundImage: `url(${IMG("hills.webp")})` }} />
      <motion.div className="bg-flowers" style={{ x: flowX, y: flowY, backgroundImage: `url(${IMG("flowers.webp")})` }} />
      <Tints tod={tod} kind="land" />
      {!reduce && <Particles tod={tod} />}</>}
    </div>
  );
}

// ---------- กลีบดอกไม้ ผีเสื้อ 6 ตัว และหิ่งห้อยตอนกลางคืน ----------
const WING = [["#F4C7BA", "#E39A88"], ["#F8E9C4", "#D8B35E"], ["#FBF6EA", "#B7D1B2"]];

function Particles({ tod }) {
  const ref = useRef(null);
  const todRef = useRef(tod);
  todRef.current = tod;

  useEffect(() => {
    const c = ref.current, g = c.getContext("2d");
    let w = 0, h = 0;
    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      w = c.clientWidth; h = c.clientHeight;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener("resize", resize);
    const R = Math.random, small = w < 700;
    const newPetal = (init) => ({ x: R() * w, y: init ? R() * h : -20, s: 3.5 + R() * 4.5, vy: 0.22 + R() * 0.4, vx: -0.1 + R() * 0.45, a: R() * 6.28, va: (R() - 0.5) * 0.04, sw: R() * 6.28, col: R() < 0.6 ? "#EBB8AA" : R() < 0.5 ? "#FBF3E4" : "#F2CFC4" });
    const petals = Array.from({ length: small ? 9 : 16 }, () => newPetal(true));
    const flies = Array.from({ length: 6 }, (_, i) => ({ x: R() * w, y: h * (0.3 + R() * 0.55), vx: (R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.45), ph: R() * 6.28, hue: i % 3, s: 6 + R() * 4, by: 0 }));
    flies.forEach((f) => (f.by = f.y));
    const flies2 = Array.from({ length: small ? 16 : 30 }, () => ({ x: R() * w, y: h * (0.35 + R() * 0.65), ph: R() * 6.28, vx: (R() - 0.5) * 0.35, vy: (R() - 0.5) * 0.25 }));

    let last = performance.now(), id = 0;
    const loop = (now) => {
      const dt = Math.min(50, now - last) / 16.67; last = now;
      g.clearRect(0, 0, w, h);
      const night = todRef.current === "night";
      g.globalAlpha = night ? 0.45 : 0.9;
      for (const p of petals) {
        p.sw += 0.02 * dt; p.x += (p.vx + Math.sin(p.sw) * 0.35) * dt; p.y += p.vy * dt; p.a += p.va * dt;
        if (p.y > h + 20 || p.x < -30 || p.x > w + 30) Object.assign(p, newPetal(false));
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.col;
        g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 6.283); g.fill();
        g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(-p.s * 0.25, -p.s * 0.12, p.s * 0.45, p.s * 0.18, 0, 0, 6.283); g.fill();
        g.restore();
      }
      g.globalAlpha = 1;
      if (!night) {
        for (const b of flies) {
          b.x += b.vx * dt; b.by += Math.sin(now * 0.0007 + b.ph) * 0.25 * dt;
          b.y = b.by + Math.sin(now * 0.004 + b.ph) * 8;
          if (b.x > w + 30) b.x = -30; if (b.x < -30) b.x = w + 30;
          if (b.by < h * 0.2 || b.by > h * 0.9) b.by = h * (0.3 + R() * 0.5);
          if (R() < 0.002) b.vx = -b.vx;
          const flap = 0.25 + 0.75 * Math.abs(Math.sin(now * 0.014 + b.ph)), s = b.s, [c1, c2] = WING[b.hue];
          g.save(); g.translate(b.x, b.y); g.rotate((b.vx < 0 ? -0.2 : 0.2) + Math.sin(now * 0.003 + b.ph) * 0.15);
          g.save(); g.scale(flap, 1);
          g.fillStyle = c1; g.beginPath(); g.ellipse(-s * 0.55, -s * 0.32, s * 0.62, s * 0.46, -0.5, 0, 6.283); g.ellipse(s * 0.55, -s * 0.32, s * 0.62, s * 0.46, 0.5, 0, 6.283); g.fill();
          g.fillStyle = c2; g.beginPath(); g.ellipse(-s * 0.38, s * 0.3, s * 0.36, s * 0.3, 0.45, 0, 6.283); g.ellipse(s * 0.38, s * 0.3, s * 0.36, s * 0.3, -0.45, 0, 6.283); g.fill();
          g.restore();
          g.fillStyle = "#4a3a2c"; g.beginPath(); g.ellipse(0, 0, s * 0.09, s * 0.55, 0, 0, 6.283); g.fill();
          g.restore();
        }
      } else {
        for (const f of flies2) {
          f.x += f.vx * dt + Math.sin(now * 0.001 + f.ph) * 0.2; f.y += f.vy * dt + Math.cos(now * 0.0013 + f.ph) * 0.15;
          if (f.x < 0) f.x = w; if (f.x > w) f.x = 0; if (f.y < h * 0.3) f.y = h; if (f.y > h) f.y = h * 0.35;
          const a = 0.35 + 0.65 * Math.max(0, Math.sin(now * 0.002 + f.ph));
          const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, 9);
          gr.addColorStop(0, `rgba(255,244,170,${a})`); gr.addColorStop(0.35, `rgba(230,240,140,${a * 0.45})`); gr.addColorStop(1, "rgba(230,240,140,0)");
          g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, 9, 0, 6.283); g.fill();
        }
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const vis = () => {
      cancelAnimationFrame(id);
      if (!document.hidden) { last = performance.now(); id = requestAnimationFrame(loop); }
    };
    document.addEventListener("visibilitychange", vis);
    return () => { cancelAnimationFrame(id); removeEventListener("resize", resize); document.removeEventListener("visibilitychange", vis); };
  }, []);

  return <canvas ref={ref} className="bg-canvas" />;
}
