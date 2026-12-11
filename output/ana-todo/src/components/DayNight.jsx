import { motion } from "framer-motion";
import { useTimeOfDay, useTodPref, setTodPref } from "../lib/hooks.js";
import { T } from "../lib/i18n.js";

const SPRING = { type: "spring", stiffness: 380, damping: 30 };

// สวิตช์กลางวัน/กลางคืน ปรับท้องฟ้าเอง หรือกด AUTO ให้ตามเวลาจริง
export default function DayNight() {
  const tod = useTimeOfDay();
  const pref = useTodPref();
  const night = tod === "night";
  return (
    <div className="dn" translate="no">
      <button
        type="button"
        className={"dn-sw" + (night ? " night" : " day")}
        role="switch"
        aria-checked={night}
        aria-label={T("สลับกลางวัน / กลางคืน")}
        title={T("สลับกลางวัน / กลางคืน")}
        onClick={() => setTodPref(night ? "day" : "night")}
      >
        <svg className="dn-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" /><g stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></g></svg>
        <motion.span className="dn-knob" animate={{ x: night ? 24 : 0 }} transition={SPRING}>
          {night ? (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.2a8.8 8.8 0 1 0 5.3 15.1A7.4 7.4 0 0 1 15.5 3.2Z" fill="#d9ecff" /><circle cx="19" cy="6" r="1" fill="#d9ecff" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="#ffd166" /></svg>
          )}
        </motion.span>
      </button>
      <button type="button" className={"dn-auto" + (pref === "auto" ? " on" : "")} aria-pressed={pref === "auto"} onClick={() => setTodPref("auto")} title={T("ท้องฟ้าตามเวลาจริง")}>
        AUTO
      </button>
    </div>
  );
}
