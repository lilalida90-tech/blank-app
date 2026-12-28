import { useEffect } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Lenis from "lenis";
import { useStore, bus, status } from "./lib/store.js";
import { useRoute } from "./lib/hooks.js";
import { navigate } from "./lib/util.js";
import { T, useLang } from "./lib/i18n.js";
import { scroller, scrollTop } from "./lib/scroll.js";
import Background from "./components/Background.jsx";
import Dock from "./components/Dock.jsx";
import Home from "./components/Home.jsx";
import TodoBook from "./components/TodoBook.jsx";
import JournalBook from "./components/JournalBook.jsx";
import SectionPage from "./components/SectionPage.jsx";
import ContentPage from "./components/ContentPage.jsx";
import Mascot from "./components/Mascot.jsx";
import Celebrate from "./components/Celebrate.jsx";
import Toast from "./components/Toast.jsx";
import Cursor from "./components/Cursor.jsx";
import Music from "./components/Music.jsx";
import BgPicker from "./components/BgPicker.jsx";
import { STANDALONE } from "./lib/standalone.js";

function useLenis(reduce) {
  useEffect(() => {
    const modal = document.getElementById("modal");
    const lock = () => document.documentElement.classList.toggle("modal-open", !modal.hidden);
    let l = null, id = 0;
    if (!reduce) {
      l = new Lenis({ lerp: 0.11, smoothWheel: true });
      scroller.lenis = l;
      const raf = (t) => { l.raf(t); id = requestAnimationFrame(raf); };
      id = requestAnimationFrame(raf);
    }
    const mo = new MutationObserver(() => {
      lock();
      if (l) (modal.hidden ? l.start() : l.stop());
    });
    mo.observe(modal, { attributes: true, attributeFilter: ["hidden"] });
    return () => { cancelAnimationFrame(id); mo.disconnect(); if (l) l.destroy(); scroller.lenis = null; };
  }, [reduce]);
}

async function signOutAndClear() {
  // ออกจากระบบ = ลบรูปในเครื่องนี้ เตือนก่อนถ้ามีชุดที่ยังไม่ลง
  const { packs, packSt } = await import("./lib/packs.js"), n = packs().filter((x) => packSt(x) !== "posted").length;
  const { allSongs, dropSongs } = await import("./lib/songs.js"), ns = (await allSongs()).length;
  if (!n && ns && !window.confirm(T("ออกจากระบบแล้วเพลงที่เก็บไว้ {a} เพลงในเว็บบนเครื่องนี้จะถูกลบ (ไฟล์ต้นฉบับยังอยู่) ออกเลยไหม", { a: ns }))) return;
  if (n && !window.confirm(T("มีชุดที่ยังไม่ลง {a} ชุด ถ้าออกจากระบบ รูป วิดีโอ และคลิปในเว็บบนเครื่องนี้จะถูกลบ (รูปต้นฉบับในโทรศัพท์ยังอยู่) ออกเลยไหม", { a: n }))) return;
  try { await (await import("./lib/backend-firebase.js")).logout(); } catch (e) { /* ไม่เป็นไร */ }
  try { await (await import("./lib/cutlib.js")).revoke(); } catch (e) { /* ไม่เป็นไร */ } // รูปในหมวดตัดต่อคลิป
  try { await dropSongs(); } catch (e) { /* ไม่เป็นไร */ }
  try { localStorage.removeItem("ana-site-v1"); } catch (e) { /* ไม่เป็นไร */ }
  location.reload(); // ล้างข้อมูลที่ค้างในเครื่อง แล้วกลับหน้าล็อกอิน
}

function Page({ route }) {
  if (route.name === "home") return <Home />;
  if (route.name === "todo") return <TodoBook />;
  if (route.name === "journal") return <JournalBook id={route.id} />;
  if (route.name === "content") return <ContentPage />;
  return <SectionPage view={route.name} />;
}

export default function App() {
  useStore();
  useLang();
  const route = useRoute();
  const reduce = useReducedMotion();
  useLenis(reduce);

  useEffect(() => {
    const a = bus.on("journalSaved", (id) => navigate("/journal/" + encodeURIComponent(id)));
    const b = bus.on("journalDeleted", () => navigate("/journal"));
    return () => { a(); b(); };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <Background />
      <Dock active={route.name} />
      <main className="main" id="main">
        <AnimatePresence mode="wait" onExitComplete={scrollTop}>
          <motion.div
            key={route.name}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.32, ease: [0.2, 0.7, 0.3, 1] }}
          >
            <Page route={route} />
          </motion.div>
        </AnimatePresence>
        <footer className="foot">
          <p className="foot-sync" role="status">{status.sync}</p>
          <p>เก็บข้อมูลไว้ในเว็บนี้ เปิดได้เฉพาะบัญชีเจ้าของ · กดหมวด “สำรองข้อมูล” เพื่อดาวน์โหลดเก็บไว้</p>
          {STANDALONE && <button type="button" className="btn-pill sm" onClick={signOutAndClear}>ออกจากระบบ</button>}
        </footer>
      </main>
      <Mascot hidden={route.name === "home"} />
      <div className="fabs"><BgPicker /><Music /></div>
      <Celebrate />
      <Toast />
      <Cursor />
    </MotionConfig>
  );
}
