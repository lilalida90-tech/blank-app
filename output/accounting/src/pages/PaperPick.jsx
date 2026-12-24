import { useState } from "react";

// เลือกขนาดกระดาษ/แนวตอนพิมพ์ (A4 / A3 · แนวตั้ง / แนวนอน) จำค่าล่าสุดไว้
export function usePaper() {
  const [paper, setPaper] = useState(() => localStorage.getItem("print-paper") || "A4");
  const [orient, setOrient] = useState(() => localStorage.getItem("print-orient") || "portrait");
  const set = (k, v) => { if (k === "p") { setPaper(v); localStorage.setItem("print-paper", v); } else { setOrient(v); localStorage.setItem("print-orient", v); } };
  return { paper, orient, setPaper: (v) => set("p", v), setOrient: (v) => set("o", v) };
}

export default function PaperPick({ s }) {
  return (
    <>
      <style>{`@media print { @page { size: ${s.paper} ${s.orient}; margin: 10mm; } }`}</style>
      <span className="paper-pick noprint">
        <select value={s.paper} onChange={(e) => s.setPaper(e.target.value)} aria-label="ขนาดกระดาษ"><option value="A4">กระดาษ A4</option><option value="A3">กระดาษ A3</option></select>
        <select value={s.orient} onChange={(e) => s.setOrient(e.target.value)} aria-label="แนวกระดาษ"><option value="portrait">แนวตั้ง</option><option value="landscape">แนวนอน</option></select>
      </span>
    </>
  );
}
