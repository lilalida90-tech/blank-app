import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { bus } from "../lib/store.js";

// อยู่ใต้แถบเมนูบนจอใหญ่ และชิดขอบบนบนมือถือ (แถบเมนูอยู่ล่าง) จึงไม่บังปุ่มเมนู
export default function Toast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let tm = 0;
    const off = bus.on("toast", (t) => {
      setMsg({ t, k: Date.now() });
      clearTimeout(tm);
      tm = setTimeout(() => setMsg(null), 2600);
    });
    return () => { off(); clearTimeout(tm); };
  }, []);
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <AnimatePresence>
        {msg && (
          <motion.div key={msg.k} className="toast" initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            {msg.t}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
