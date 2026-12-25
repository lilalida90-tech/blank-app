import { useEffect, useRef } from "react";
import { mount, unmount } from "../legacy/legacy.js";

// กล่องที่ระบบหมวดเดิมวาด HTML ลงไป
export default function Legacy({ view }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    mount(el, view);
    return () => unmount(el);
  }, [view]);
  return <div ref={ref} className="lg" data-legacy="" />;
}
