import { useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import AllocHelp from "./AllocHelp.jsx";
import AllocHistory from "./AllocHistory.jsx";
import { TYPE_KEYS, num, monthLabel, uid, fundCats } from "../core/logic.js";

export default function Settings() {
  const { cfg, saveConfig, entries, write, toast } = useApp();
  const [c, setC] = useState(() => JSON.parse(JSON.stringify(cfg)));
  const [busy, setBusy] = useState(false);
  const [imp, setImp] = useState(null);
  const [impMode, setImpMode] = useState("replace");
  const [impCfg, setImpCfg] = useState(true);
  const [msg, setMsg] = useState("");
  const dirty = JSON.stringify(c) !== JSON.stringify(cfg);

  const setBiz = (k, v) => setC((x) => ({ ...x, biz: { ...x.biz, [k]: v } }));
  const setList = (key, i, patch) => setC((x) => ({ ...x, [key]: x[key].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const delRow = (key, i) => setC((x) => ({ ...x, [key]: x[key].filter((_, j) => j !== i) }));
  const setPart = (i, patch) => setC((x) => ({ ...x, alloc: { ...x.alloc, parts: x.alloc.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)) } }));

  const save = async () => {
    setBusy(true);
    const out = {
      ...c,
      openingCash: num(c.openingCash),
      categories: c.categories.map((s) => s.trim()).filter(Boolean),
      keywords: c.keywords.filter((k) => k.k.trim() && k.c),
      contacts: c.contacts.filter((x) => x.name.trim()).map(({ _k, ...x }) => x),
      alloc: { ...c.alloc, parts: c.alloc.parts.map((p) => ({ ...p, pct: num(p.pct), open: num(p.open) })), checkpoints: (c.alloc.checkpoints || []).filter((k) => k.ym).map((k) => ({ ym: k.ym, vals: Object.fromEntries(c.alloc.parts.map((p) => [p.name, num((k.vals || {})[p.name])])) })).sort((a, b) => a.ym.localeCompare(b.ym)) }
    };
    try { await saveConfig(out); setC(JSON.parse(JSON.stringify(out))); toast("บันทึกการตั้งค่าแล้ว"); }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };

  const pickFile = async (file) => {
    if (!file) return;
    setMsg("กำลังอ่านไฟล์…"); setImp(null);
    try {
      const { readWorkbook } = await import("../core/excel.js");
      setImp(await readWorkbook(file));
      setMsg("");
    } catch (e) { setMsg("อ่านไฟล์ไม่ได้: " + (e.message || e)); }
  };

  const doImport = async () => {
    const have = new Set(entries.map((e) => e.docNo));
    const puts = impMode === "replace" ? imp.entries : imp.entries.filter((e) => !have.has(e.docNo));
    const dels = impMode === "replace" ? entries.map((e) => e.id) : [];
    if (impMode === "replace" && entries.length && !confirm(`ลบรายการเดิม ${entries.length} รายการ แล้วใช้ข้อมูลจากไฟล์ ${imp.entries.length} รายการ ใช่ไหม?`)) return;
    setBusy(true); setMsg("กำลังนำเข้า…");
    try {
      await write(puts, dels);
      if (impCfg) { await saveConfig(imp.config); setC(JSON.parse(JSON.stringify(imp.config))); }
      setMsg(`✅ นำเข้าแล้ว ${puts.length} รายการ${impCfg ? " พร้อมการตั้งค่า หมวดบัญชี และผู้ติดต่อ" : ""}`);
      setImp(null);
    } catch (e) { setMsg("นำเข้าไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };

  const exportX = async () => { const { exportWorkbook } = await import("../core/excel.js"); exportWorkbook(entries, cfg); };
  const backup = () => {
    const blob = new Blob([JSON.stringify({ app: "drafting-accounting", v: 1, at: new Date().toISOString(), config: cfg, entries }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `สำรองบัญชี-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const restore = async (file) => {
    if (!file) return;
    try {
      const d = JSON.parse(await file.text());
      if (d.app !== "drafting-accounting" || !Array.isArray(d.entries)) throw new Error("ไม่ใช่ไฟล์สำรองของเว็บนี้");
      if (!confirm(`กู้คืนจากไฟล์สำรอง (${d.entries.length} รายการ) จะแทนที่ข้อมูลปัจจุบันทั้งหมด ใช่ไหม?`)) return;
      setBusy(true);
      const keep = new Set(d.entries.map((e) => e.id));
      await write(d.entries, entries.map((e) => e.id).filter((id) => !keep.has(id)));
      await saveConfig(d.config); setC(JSON.parse(JSON.stringify(d.config)));
      toast("กู้คืนข้อมูลแล้ว");
    } catch (e) { toast("กู้คืนไม่ได้: " + (e.message || e)); }
    setBusy(false);
  };

  return (
    <div className="settings">
      <div className="savebar noprint">
        <span className="muted">{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "ตั้งค่าเป็นปัจจุบัน"}</span>
        <button className="btn primary" disabled={!dirty || busy} onClick={save}>💾 บันทึกการตั้งค่า</button>
      </div>

      <section className="card">
        <h2>📥 นำเข้าจากไฟล์ Excel เดิม</h2>
        <p className="muted">เลือกไฟล์ “ระบบบันทึกรับ-จ่าย และใบสำคัญ” (.xlsx) ระบบจะดึงชีต บันทึกรายการ, หมวดบัญชี, ผู้ติดต่อ, ตั้งค่า และยอดยกมาในสรุปยอด</p>
        <input type="file" accept=".xlsx,.xlsm,.xls" onChange={(e) => { pickFile(e.target.files[0]); e.target.value = ""; }} />
        {imp && (
          <div className="import-box">
            <p>พบ <b>{imp.entries.length}</b> รายการ · หมวด {imp.config.categories.length} · คำค้น {imp.config.keywords.length} · ผู้ติดต่อ {imp.config.contacts.length}
              {imp.entries.length > 0 && <> · ช่วง {imp.entries[0].date} ถึง {imp.entries[imp.entries.length - 1].date}</>}</p>
            <label className="radio"><input type="radio" checked={impMode === "replace"} onChange={() => setImpMode("replace")} /> แทนที่รายการทั้งหมดในเว็บ (แนะนำตอนย้ายครั้งแรก)</label>
            <label className="radio"><input type="radio" checked={impMode === "add"} onChange={() => setImpMode("add")} /> เพิ่มเฉพาะเลขที่เอกสารที่ยังไม่มีในเว็บ</label>
            <label className="radio"><input type="checkbox" checked={impCfg} onChange={(e) => setImpCfg(e.target.checked)} /> นำเข้าการตั้งค่า หมวดบัญชี คำค้น ผู้ติดต่อ และยอดยกมาด้วย</label>
            <button className="btn primary" disabled={busy} onClick={doImport}>นำเข้า</button>
          </div>
        )}
        {msg && <p role="status">{msg}</p>}
      </section>

      <section className="card">
        <h2>🏢 ข้อมูลกิจการ (หัวใบสำคัญ)</h2>
        <div className="grid2">
          {[["name", "ชื่อกิจการ"], ["taxId", "เลขประจำตัวผู้เสียภาษี"], ["address", "ที่อยู่"], ["phone", "โทร"], ["preparedBy", "ผู้จัดทำ (Prepared by)"], ["approvedBy", "ผู้อนุมัติ (Approved by)"]].map(([k, l]) => (
            <label key={k}>{l}<input value={c.biz[k]} onChange={(e) => setBiz(k, e.target.value)} /></label>
          ))}
          <label>ปีในเลขที่เอกสาร
            <select value={c.yearFmt} onChange={(e) => setC({ ...c, yearFmt: e.target.value })}>
              <option value="ค.ศ.">ค.ศ. → PV-2612-001</option>
              <option value="พ.ศ.">พ.ศ. → PV-6912-001</option>
            </select>
          </label>
          <label>ยอดเงินคงเหลือตั้งต้น (ก่อนรายการแรก)<input inputMode="decimal" value={c.openingCash} onChange={(e) => setC({ ...c, openingCash: e.target.value })} /></label>
        </div>
      </section>

      <section className="card">
        <h2>💰 แบ่งยอด (สรุปยอด)</h2>
        <AllocHelp cfg={c} />
        <label className="narrow">เริ่มสะสมตั้งแต่เดือน
          <input type="month" value={c.alloc.start} onChange={(e) => setC({ ...c, alloc: { ...c.alloc, start: e.target.value } })} />
        </label>
        <p className="muted small">รายจ่ายหมวดที่เลือกไว้ จะหักจากกองนั้นกองเดียว (เช่น โบนัสที่จ่าย หักจากกอง Bonus) ไม่ไปลดกอง Office/Emergency · รายจ่ายหมวดอื่นหักจากกำไรรวมแล้วแบ่งตามเปอร์เซ็นต์ · เลือกหลายหมวดกด Ctrl ค้าง (มือถือแตะเลือกได้หลายอัน)</p>
        <p className="muted small">ยอดยกมาคือยอดสะสม ณ สิ้นเดือนก่อน {c.alloc.start ? monthLabel(c.alloc.start) : "เดือนเริ่ม"} ระบบจะบวกส่วนแบ่งของแต่ละเดือนต่อให้เอง</p>
        <table className="tbl edit">
          <thead><tr><th>ชื่อ</th><th>เปอร์เซ็นต์</th><th>ยอดยกมา</th><th>หมวดรายจ่ายที่หักจากกองนี้</th></tr></thead>
          <tbody>
            {c.alloc.parts.map((p, i) => (
              <tr key={i}>
                <td><input value={p.name} onChange={(e) => setPart(i, { name: e.target.value })} /></td>
                <td><input inputMode="decimal" value={p.pct} onChange={(e) => setPart(i, { pct: e.target.value })} /></td>
                <td><input inputMode="decimal" value={p.open} onChange={(e) => setPart(i, { open: e.target.value })} /></td>
                <td><select multiple size={3} value={fundCats(c, p)} onChange={(e) => setPart(i, { cats: [...e.target.selectedOptions].map((o) => o.value) })}>{c.categories.filter((x) => /^หมวด 5/.test(x)).map((x) => <option key={x} value={x}>{x.replace(/^หมวด 5: /, "")}</option>)}</select></td>
              </tr>
            ))}
          </tbody>
        </table>
        <AllocHistory c={c} setC={setC} />
      </section>

      <section className="card">
        <h2>📂 หมวดบัญชี</h2>
        <p className="muted small">หนึ่งบรรทัดต่อหนึ่งหมวด</p>
        <textarea rows={Math.min(22, c.categories.length + 2)} value={c.categories.join("\n")} onChange={(e) => setC({ ...c, categories: e.target.value.split("\n") })} />
      </section>

      <section className="card">
        <h2>🔎 คำค้นจัดหมวดอัตโนมัติ</h2>
        <p className="muted small">ถ้า รายการ / บริษัท / ชื่อผู้รับเงิน มีคำนี้ → ได้หมวดนี้ · ถ้าตรงหลายคำ ใช้คำที่อยู่ล่างสุด (ใส่คำเฉพาะไว้ล่าง) · เว้น “ประเภท” ว่าง = ใช้ได้ทุกประเภท</p>
        <div className="table-wrap">
          <table className="tbl edit">
            <thead><tr><th>คำค้น</th><th>ประเภท</th><th>หมวดบัญชีที่ได้</th><th /></tr></thead>
            <tbody>
              {c.keywords.map((k, i) => (
                <tr key={i}>
                  <td><input value={k.k} onChange={(e) => setList("keywords", i, { k: e.target.value })} /></td>
                  <td><select value={k.t} onChange={(e) => setList("keywords", i, { t: e.target.value })}><option value="">ทุกประเภท</option>{TYPE_KEYS.map((t) => <option key={t}>{t}</option>)}</select></td>
                  <td><select value={k.c} onChange={(e) => setList("keywords", i, { c: e.target.value })}>{[...new Set([...c.categories, k.c])].filter(Boolean).map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td><button className="btn ghost sm" onClick={() => delRow("keywords", i)} aria-label="ลบ">✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn ghost" onClick={() => setC({ ...c, keywords: [...c.keywords, { k: "", t: "", c: c.categories[0] || "" }] })}>＋ เพิ่มคำค้น</button>
      </section>

      <section className="card">
        <h2>👥 ผู้ติดต่อ</h2>
        <p className="muted small">ชื่อต้องตรงกับที่บันทึก ใบสำคัญจะดึงที่อยู่/เบอร์ไปเอง</p>
        <div className="table-wrap">
          <table className="tbl edit">
            <thead><tr><th>ชื่อ</th><th>ชื่อเล่น</th><th>ที่อยู่</th><th>เบอร์โทร</th><th>แฟกซ์</th><th>เลขผู้เสียภาษี</th><th /></tr></thead>
            <tbody>
              {c.contacts.map((x, i) => (
                <tr key={x._k || i}>
                  {["name", "nick", "address", "phone", "fax", "taxId"].map((k) => <td key={k}><input value={x[k] || ""} onChange={(e) => setList("contacts", i, { [k]: e.target.value })} /></td>)}
                  <td><button className="btn ghost sm" onClick={() => delRow("contacts", i)} aria-label="ลบ">✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className="btn ghost" onClick={() => setC({ ...c, contacts: [...c.contacts, { _k: uid(), name: "", nick: "", address: "", phone: "", fax: "", taxId: "" }] })}>＋ เพิ่มผู้ติดต่อ</button>
      </section>

      <section className="card">
        <h2>💾 สำรอง / ส่งออก</h2>
        <div className="inline wrap">
          <button className="btn" onClick={exportX}>📤 ส่งออกเป็น Excel</button>
          <button className="btn" onClick={backup}>⬇️ ดาวน์โหลดไฟล์สำรอง (.json)</button>
          <label className="btn">⬆️ กู้คืนจากไฟล์สำรอง<input type="file" accept=".json" hidden onChange={(e) => { restore(e.target.files[0]); e.target.value = ""; }} /></label>
        </div>
      </section>

      <section className="card">
        <h2>🔒 บัญชีผู้ใช้</h2>
        <p className="muted small">เปลี่ยนรหัสผ่านได้ที่ Firebase Console &gt; Authentication &gt; Users</p>
        <button className="btn" onClick={() => backend().logout()}>ออกจากระบบ</button>
      </section>
    </div>
  );
}
