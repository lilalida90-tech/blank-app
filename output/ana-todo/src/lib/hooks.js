import { useEffect, useState } from "react";
import { SECTION_KEYS } from "./util.js";

// ---------- hash routing: #/ , #/todo , #/journal/:id ... ----------
export function parseHash() {
  let h = location.hash.replace(/^#/, "");
  if (!h.startsWith("/")) h = "/" + h;
  const parts = h.split("/").filter(Boolean);
  const name = SECTION_KEYS.includes(parts[0]) ? parts[0] : "home";
  let id = null;
  try { id = parts[1] ? decodeURIComponent(parts[1]) : null; } catch (e) { id = null; }
  return { name, id };
}

export function useRoute() {
  const [r, setR] = useState(() => {
    // ลิงก์แบบเว็บเดิม (#todo) เปลี่ยนเป็น #/todo
    if (location.hash && !location.hash.startsWith("#/")) {
      try { history.replaceState(null, "", "#/" + location.hash.slice(1)); } catch (e) { /* ไม่เป็นไร */ }
    }
    return parseHash();
  });
  useEffect(() => {
    const on = () => setR(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return r;
}

export function useMedia(q) {
  const [m, setM] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

// ---------- ช่วงเวลาของวัน ----------
export const periodOf = (h) => (h >= 6 && h < 10 ? "morning" : h >= 10 && h < 17 ? "day" : h >= 17 && h < 19 ? "evening" : "night");
export function useTimeOfDay() {
  const forced = new URLSearchParams(location.search).get("tod");
  const valid = ["morning", "day", "evening", "night"].includes(forced) ? forced : null;
  const [p, setP] = useState(() => valid || periodOf(new Date().getHours()));
  useEffect(() => {
    if (valid) return;
    const t = setInterval(() => setP(periodOf(new Date().getHours())), 30000);
    return () => clearInterval(t);
  }, [valid]);
  return p;
}
