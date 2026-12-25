/* global __STANDALONE__ */
import "lenis/dist/lenis.css";
import "./index.css";
import { createRoot } from "react-dom/client";
import { loadLocal, connect } from "./lib/store.js";
import "./legacy/legacy.js";
import App from "./App.jsx";
import AuthGate from "./components/AuthGate.jsx";
import { initLang } from "./lib/i18n.js";
import { initBg } from "./lib/bg.js";

loadLocal();
initLang();
initBg();
const root = createRoot(document.getElementById("root"));
if (__STANDALONE__) {
  // เว็บเวอร์ชันแยก: ต้องล็อกอินก่อนถึงจะเห็นข้อมูล (ฟอนต์เดโมไม่แจกบนเว็บสาธารณะ ใช้ Itim ทดแทน)
  import("./font-web.css");
  root.render(<AuthGate onReady={connect}><App /></AuthGate>);
} else {
  root.render(<App />);
  connect();
}
