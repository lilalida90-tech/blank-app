import { useState } from "react";
import { T } from "../lib/i18n.js";
import { toast } from "../lib/store.js";
import { VIBES, promptFor } from "../lib/aiprompt.js";

// ส่งต่อให้ Claude / ChatGPT: รูปต้นฉบับ (ไม่มีข้อความทับ) + คำสั่งที่เขียนให้แล้ว
const MAX = 10; // มือถือแชร์ได้ครั้งละ 10 ไฟล์
const WHO = { claude: ["Claude", "https://claude.ai/new"], gpt: ["ChatGPT", "https://chatgpt.com/"] };
export default function SendAI({ slides, credit }) {
  const [vibe, setVibe] = useState(""), [next, setNext] = useState(null), [see, setSee] = useState("claude"), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const copy = async (who) => { try { await navigator.clipboard.writeText(promptFor(who, slides, vibe, credit)); return true; } catch (e) { return false; } };
  const onlyCopy = async (who) => { setSee(who); setErr(""); if (await copy(who)) toast(T("คัดลอก prompt {a} แล้ว เปิดแอปแล้ววางได้เลย", { a: WHO[who][0] })); else setErr(T("คัดลอกไม่ได้ กดดู prompt แล้วกดค้างเพื่อคัดลอก")); };
  const send = async (who, from = 0) => {
    setBusy(true); setErr(""); setSee(who);
    try {
      const part = slides.slice(from, from + MAX), files = await Promise.all(part.map(async (x, i) => { const b = await (await fetch(x.url)).blob(), t = b.type || "image/jpeg"; return new File([b], String(from + i + 1).padStart(2, "0") + "." + (t === "image/png" ? "png" : t === "image/webp" ? "webp" : "jpg"), { type: t }); }));
      const ok = from ? true : await copy(who);
      if (!navigator.canShare || !navigator.canShare({ files })) { setErr(ok ? T("เครื่องนี้ส่งรูปตรงไม่ได้ คัดลอก prompt ให้แล้ว เปิด {a} แล้วแนบรูปเอง", { a: WHO[who][0] }) : T("คัดลอกไม่ได้ กดดู prompt แล้วกดค้างเพื่อคัดลอก")); setBusy(false); return; }
      if (ok && !from) toast(T("คัดลอก prompt ไว้ให้แล้ว ถ้าข้อความไม่ติดไปกับรูป ให้กดวาง"));
      const text = from ? T("รูปที่เหลือของชุดเดิม รูปที่ {a}–{b}", { a: from + 1, b: from + part.length }) : promptFor(who, slides, vibe, credit), full = { files, text };
      await navigator.share(navigator.canShare(full) ? full : { files });
      setNext(from + MAX < slides.length ? { who, from: from + MAX } : null);
    } catch (e) { if (!e || e.name !== "AbortError") setErr(T("ส่งไม่สำเร็จ ลองกดอีกครั้ง หรือคัดลอก prompt แล้วแนบรูปเอง")); }
    setBusy(false);
  };
  return (
    <div className="cu-smart sa">
      <b>{T("🤝 ส่งต่อให้ AI ทำให้")}</b>
      <div className="cl-chips" role="group" aria-label={T("แนวที่อยากได้")}>{VIBES.map(([k, l]) => <button key={k} type="button" className={vibe === k ? "on" : ""} aria-pressed={vibe === k} onClick={() => setVibe(k)}>{T(l)}</button>)}</div>
      <button type="button" className="btn-ink sa-b" disabled={busy} onClick={() => send("claude")}>{T("📤 ส่งรูป + คำสั่งให้ Claude")}</button>
      <button type="button" className="btn-pill sa-b" disabled={busy} onClick={() => send("gpt")}>{T("📤 ส่งรูป + prompt ให้ GPT")}</button>
      {next && <button type="button" className="btn-ink sa-b sa-n" disabled={busy} onClick={() => send(next.who, next.from)}>{T("ส่งรูปที่เหลือให้ {a} (รูปที่ {b}–{c})", { a: WHO[next.who][0], b: next.from + 1, c: Math.min(slides.length, next.from + MAX) })}</button>}
      <div className="sa-c"><button type="button" className="btn-pill" onClick={() => onlyCopy("claude")}>{T("📋 prompt Claude")}</button><button type="button" className="btn-pill" onClick={() => onlyCopy("gpt")}>{T("📋 prompt GPT")}</button></div>
      <details><summary>{T("ดู prompt")}</summary><div className="cl-chips">{Object.keys(WHO).map((k) => <button key={k} type="button" className={see === k ? "on" : ""} aria-pressed={see === k} onClick={() => setSee(k)}>{WHO[k][0]}</button>)}<a className="btn-pill sm" href={WHO[see][1]} target="_blank" rel="noopener noreferrer">{T("เปิด {a}", { a: WHO[see][0] })} ↗</a></div><p className="tn-cp" translate="no" data-lenis-prevent>{promptFor(see, slides, vibe, credit)}</p></details>
      {err && <p className="cps-err" role="alert">{err}</p>}
      <small>{slides.length > MAX ? T("มือถือส่งได้ครั้งละ {a} รูป ชุดนี้จะแบ่งส่งให้", { a: MAX }) + " · " : ""}{T("กดส่งแล้วเลือกแอปในหน้าต่างแชร์ รูปจะถูกส่งไปที่แอปนั้นเฉพาะตอนที่กดเอง")}</small>
    </div>
  );
}
