import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { T, useLang } from "../lib/i18n.js";
import { IMG } from "../lib/util.js";
import { PRESETS, MAX_VIDEO_MB, useBg, useDefault, usePreset, importFile, loadCustom, removeCustom, hasCustom } from "../lib/bg.js";

const SPRING = { type: "spring", stiffness: 380, damping: 30 };
const ERR = { type: "ไฟล์นี้ไม่ใช่รูปหรือวิดีโอ", size: "วิดีโอใหญ่เกินไป (ไม่เกิน {a} MB)", fail: "ใช้ไฟล์นี้ไม่ได้ ลองไฟล์อื่น" };

// ปุ่มเลือกธีมพื้นหลัง: ธีมเดิม · ธีมสำเร็จรูป · นำเข้ารูป/วิดีโอจากเครื่อง
export default function BgPicker() {
  const en = useLang() === "en";
  const bg = useBg();
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const file = useRef(null), box = useRef(null);

  useEffect(() => { hasCustom().then(setMine); }, [open, bg.mode]);
  useEffect(() => {
    if (!open) return;
    const k = (e) => { if (e.key === "Escape") setOpen(false); };
    const c = (e) => { if (box.current && !box.current.contains(e.target) && !e.target.closest(".bgfab")) setOpen(false); };
    addEventListener("keydown", k);
    addEventListener("pointerdown", c);
    return () => { removeEventListener("keydown", k); removeEventListener("pointerdown", c); };
  }, [open]);

  const pick = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setBusy(true); setMsg("");
    const r = await importFile(f);
    setBusy(false);
    if (r !== "ok") setMsg(T(ERR[r] || ERR.fail, { a: MAX_VIDEO_MB }));
  };
  const Tile = ({ on, onClick, children, label }) => (
    <button type="button" className={"bgt" + (on ? " on" : "")} onClick={onClick} aria-pressed={on}>
      <span className="bgt-img">{children}</span>
      <span className="bgt-l">{label}</span>
    </button>
  );

  return (
    <>
      <button type="button" className="bgfab" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={T("เลือกพื้นหลัง")} title={T("เลือกพื้นหลัง")}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="M3.5 17l5-4.5 4 3.5 3-2.5 5 4" />
        </svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.section
            ref={box}
            className="bgpanel"
            role="dialog"
            aria-label={T("เลือกพื้นหลัง")}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={SPRING}
          >
            <header className="bgp-h">
              <h2>{T("พื้นหลัง")}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label={T("ปิด")}>×</button>
            </header>
            <div className="bgp-grid">
              <Tile on={bg.mode === "default"} onClick={useDefault} label={T("ทุ่งหญ้าตามเวลา")}>
                <img src={IMG("sky.webp")} alt="" />
              </Tile>
              {PRESETS.map((p) => (
                <Tile key={p.id} on={bg.mode === "preset" && bg.id === p.id} onClick={() => usePreset(p.id)} label={en ? p.en : p.th}>
                  <img src={IMG(p.poster)} alt="" />
                  <i className="bgt-vid" aria-hidden="true">▶</i>
                </Tile>
              ))}
              {mine && (
                <Tile on={bg.mode === "custom"} onClick={() => loadCustom(true)} label={T("ไฟล์ของฉัน")}>
                  {bg.mode === "custom" && bg.kind === "image" ? <img src={bg.url} alt="" /> : <span className="bgt-ph">{bg.mode === "custom" && bg.kind === "video" ? "▶" : "★"}</span>}
                </Tile>
              )}
            </div>
            <input ref={file} type="file" accept="image/*,video/*" hidden onChange={pick} />
            <div className="bgp-acts">
              <button type="button" className="btn-pill sm" onClick={() => file.current && file.current.click()} disabled={busy}>
                {busy ? T("กำลังใส่…") : T("+ นำเข้ารูป/วิดีโอจากเครื่อง")}
              </button>
              {mine && <button type="button" className="btn-pill sm" onClick={removeCustom}>{T("ลบไฟล์ของฉัน")}</button>}
            </div>
            {msg && <p className="bgp-err" role="alert">{msg}</p>}
            <p className="bgp-hint">{T("ไฟล์ที่นำเข้าเก็บไว้ในเครื่องนี้เท่านั้น ไม่ขึ้นเซิร์ฟเวอร์ และไม่ซิงค์ข้ามเครื่อง วิดีโอไม่เกิน {a} MB (ยิ่งเล็กยิ่งประหยัดแบต) พื้นหลังวิดีโอจะเป็นภาพนิ่งเมื่อเปิดโหมดลดการเคลื่อนไหวหรือประหยัดข้อมูล", { a: MAX_VIDEO_MB })}</p>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
