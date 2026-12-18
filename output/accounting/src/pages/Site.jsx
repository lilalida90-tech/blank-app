import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { todayISO, uid, monthLabel, monthOf } from "../core/logic.js";
import PlaceMap from "./PlaceMap.jsx";
import { PROVINCES, WORK_KINDS, STAGES, daysSince, lastVisitOf, visitState, visitText, openUrl, navUrl, embedUrl, landUrlOf, parseMapUrl } from "../core/places.js";
import { SITE_STATUS, dayName, shortDate, longToday, withOverdue, logsFromCSV, nameFromFile, toCSV, shrinkPhoto, cyclesOf, cutoffsOf } from "../core/site.js";

const P = "site_projects", L = "site_logs", PH = "site_photos";
const blankProject = () => ({ id: "s" + uid(), name: "", jobType: "", address: "", note: "", maxPerWeek: "", active: true, kinds: [], province: "", district: "", mapUrl: "", landUrl: "", stage: "", progress: "", nextAppt: "", nextApptNote: "", lastVisit: "" });

export default function Site() {
  const { users, me, toast } = useApp();
  const [projects, setProjects] = useState(null);
  const [logs, setLogs] = useState(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState(() => localStorage.getItem("site-sel") || "");
  const [editP, setEditP] = useState(null);
  const [month, setMonth] = useState("ALL");
  const [showDone, setShowDone] = useState(false);
  const [view, setView] = useState("sites");

  useEffect(() => {
    const be = backend();
    const fail = (e) => setErr((e && e.code) || String(e));
    const a = be.watchCol(P, setProjects, fail);
    const b = be.watchCol(L, setLogs, fail);
    return () => { a(); b(); };
  }, []);
  useEffect(() => { if (sel) localStorage.setItem("site-sel", sel); }, [sel]);

  const list = useMemo(() => (projects || []).slice().sort((a, b) => (b.active !== false) - (a.active !== false) || (a.name || "").localeCompare(b.name || "", "th")), [projects]);
  const byProject = useMemo(() => {
    const m = new Map();
    for (const l of logs || []) { if (!m.has(l.projectId)) m.set(l.projectId, []); m.get(l.projectId).push(l); }
    return m;
  }, [logs]);

  if (err) return <div className="card err">โหลดงานรับเหมาไม่ได้ ({err}){/permission/.test(err) && " · ต้องอัปเดต Firestore Rules ใหม่จากหน้า 🪪 Licence ก่อน"}</div>;
  if (!projects || !logs) return <div className="card muted">กำลังโหลด…</div>;

  const cur = list.find((p) => p.id === sel) || list.find((p) => p.active !== false) || list[0];
  const owners = [...new Set(users.map((u) => u.fullName).filter(Boolean))];
  const defOwner = (users.find((u) => u.role === "approver") || {}).fullName || owners[0] || "";

  const saveProject = async (p) => {
    if (!p.name.trim()) return toast("ใส่ชื่อหน้างานก่อน");
    await backend().put(P, p.id, { ...p, name: p.name.trim(), maxPerWeek: Number(p.maxPerWeek) || 0, ts: p.ts || Date.now() });
    setSel(p.id); setEditP(null); toast("บันทึกหน้างานแล้ว");
  };
  const delProject = async (p) => {
    const ls = byProject.get(p.id) || [];
    if (!confirm(`ลบหน้างาน "${p.name}" และบันทึก ${ls.length} รายการ ใช่ไหม? ลบแล้วกู้คืนไม่ได้`)) return;
    for (const l of ls) await backend().del(L, l.id);
    await backend().del(P, p.id);
    setEditP(null); setSel(""); toast("ลบหน้างานแล้ว");
  };

  const importCSV = async (files) => {
    let n = 0, made = 0;
    try {
      for (const f of files) {
        const rows = logsFromCSV(await f.text());
        const name = nameFromFile(f.name);
        let p = list.find((x) => x.name === name);
        if (!p) { p = { ...blankProject(), name, ts: Date.now() }; await backend().put(P, p.id, p); made++; }
        const have = new Set((byProject.get(p.id) || []).map((l) => l.date + "|" + l.detail));
        const add = rows.filter((r) => !have.has(r.date + "|" + r.detail)).map((r, i) => ({ id: "l" + uid() + i, projectId: p.id, ...r, photoCount: 0, ts: Date.now() + i, by: me.fullName || me.email }));
        await backend().putMany(L, add);
        n += add.length; setSel(p.id);
      }
      toast(`นำเข้าแล้ว ${n} รายการ${made ? ` · หน้างานใหม่ ${made}` : ""} (ใส่ประเภทงานและที่อยู่ได้ที่ปุ่ม ✏️ แก้ไขหน้างาน)`);
    } catch (e) { toast("นำเข้าไม่ได้: " + (e.message || e)); }
  };

  return (
    <>
    <section className="page-hero noprint">
      <img className="hero-img" src="./img/site.jpg" alt="" aria-hidden="true" />
      <div className="page-hero-title"><h1 className="hl"><span className="accent">งานรับเหมา</span><br />บันทึกเข้าหน้างาน</h1></div>
    </section>
    <div className="seg view-seg noprint"><button className={view === "sites" ? "on" : ""} onClick={() => setView("sites")}>🏗️ รายหน้างาน</button><button className={view === "map" ? "on" : ""} onClick={() => setView("map")}>📍 แผนที่งาน / ไม่ได้ไปนาน</button></div>
    {view === "map" ? <PlaceMap projects={list} byProject={byProject} onPick={(id) => { setSel(id); setEditP(null); setView("sites"); }} /> :
    <div className="site">
      <aside className="card site-side noprint">
        <div className="row-between"><h2>🏗️ หน้างาน</h2><button className="btn primary sm" onClick={() => setEditP(blankProject())}>＋ เพิ่ม</button></div>
        {list.length === 0 && <p className="muted small">ยังไม่มีหน้างาน กด “＋ เพิ่ม” หรือนำเข้าไฟล์ CSV จากเว็บ To Do List</p>}
        <ul className="plist">
          {list.filter((p) => showDone || p.active !== false).map((p) => {
            const ls = byProject.get(p.id) || [];
            const last = lastVisitOf(p, ls), dd = daysSince(last);
            return (
              <li key={p.id}>
                <button className={cur && cur.id === p.id ? "on" : ""} onClick={() => { setSel(p.id); setEditP(null); setMonth((p.cutoffs || []).length ? "c" + p.cutoffs.length : "ALL"); }}>
                  <b>{p.name}</b>{p.active === false && <span className="pill">ปิดงาน</span>}
                  <span className="muted small">{p.jobType || "-"} · {ls.length} ครั้ง{last && ` · ล่าสุด ${shortDate(last)}`}</span>
                  {p.active !== false && <span className={`small pm-days d-${visitState(dd)}`}>{visitText(dd)}{p.province ? ` · ${p.district || p.province}` : ""}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {list.some((p) => p.active === false) && <button className="btn ghost sm" onClick={() => setShowDone((v) => !v)}>{showDone ? "ซ่อน" : "แสดง"}หน้างานที่ปิดแล้ว</button>}
        <label className="btn ghost sm import-csv">📥 นำเข้า CSV จาก To Do List<input type="file" accept=".csv,text/csv" multiple hidden onChange={(e) => { importCSV([...e.target.files]); e.target.value = ""; }} /></label>
      </aside>

      <section className="site-main">
        {editP ? <ProjectForm p={editP} onSave={saveProject} onCancel={() => setEditP(null)} onDelete={list.some((x) => x.id === editP.id) ? () => delProject(editP) : null} />
          : cur ? <ProjectView key={cur.id} p={cur} logs={byProject.get(cur.id) || []} owners={owners} defOwner={defOwner} month={month} setMonth={setMonth} onEdit={() => setEditP({ ...blankProject(), ...cur })} />
            : <div className="card muted">เลือกหรือเพิ่มหน้างานทางซ้าย</div>}
      </section>
    </div>}
    </>
  );
}

function ProjectForm({ p, onSave, onCancel, onDelete }) {
  const [f, setF] = useState(p);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="card">
      <h2>{onDelete ? "แก้ไขหน้างาน" : "เพิ่มหน้างาน"}</h2>
      <div className="grid2">
        <label>ชื่อหน้างาน / ลูกค้า<input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="เช่น บ้านคุณ…" autoFocus /></label>
        <label>ประเภทงาน<input value={f.jobType} onChange={(e) => set("jobType", e.target.value)} placeholder="เช่น งานโครงสร้างฐานราก" /></label>
        <label>ที่อยู่หน้างาน<input value={f.address} onChange={(e) => set("address", e.target.value)} /></label>
        <label>เข้าหน้างานได้ไม่เกิน (วัน/สัปดาห์)
          <input inputMode="numeric" value={f.maxPerWeek || ""} onChange={(e) => set("maxPerWeek", e.target.value)} placeholder="เว้นว่าง = ไม่จำกัด" />
          <span className="muted small">วันที่เกินในสัปดาห์เดียวกัน (จันทร์–อาทิตย์) จะขึ้น “เกินกำหนด” สีแดงให้เอง</span>
        </label>
        <label className="span2">ข้อความเงื่อนไข (แสดงสีแดงใต้หัวกระดาษ)<input value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="เช่น หากเรียกให้เข้าหน้างานเกิน 2 วัน (วันที่ 3 เป็นต้นไป) คิดค่าใช้จ่ายเพิ่มตามจำนวนวัน" /></label>
        <div className="span2 place-box">
          <b>📍 สถานที่ลูกค้า / บ้านที่จะสร้าง</b>
          <div className="inline wrap">{WORK_KINDS.map((k) => <label key={k} className="radio"><input type="checkbox" checked={(f.kinds || []).includes(k)} onChange={(e) => set("kinds", e.target.checked ? [...(f.kinds || []), k] : (f.kinds || []).filter((x) => x !== k))} /> {k}</label>)}</div>
          <div className="grid2">
            <label>จังหวัด<select value={f.province || ""} onChange={(e) => { set("province", e.target.value); set("district", ""); }}><option value="">—</option>{Object.keys(PROVINCES).map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>อำเภอ<select value={f.district || ""} onChange={(e) => set("district", e.target.value)}><option value="">—</option>{(PROVINCES[f.province] || []).map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="span2">ลิงก์ Google Maps ของบ้าน/หน้างาน<input value={f.mapUrl || ""} onChange={(e) => set("mapUrl", e.target.value)} placeholder="วางลิงก์จากปุ่ม แชร์ ใน Google Maps" />
              {f.mapUrl && <span className="muted small">{parseMapUrl(f.mapUrl) ? "✅ อ่านพิกัดได้" : "ลิงก์สั้น/ไม่มีพิกัด ก็เปิดแผนที่ได้ตามปกติ"}</span>}</label>
            <label className="span2">ลิงก์แผนที่ที่ดิน/แปลงที่จะสร้าง (ถ้ามี)<input value={f.landUrl || ""} onChange={(e) => set("landUrl", e.target.value)} placeholder="ลิงก์ Google Maps / แผนที่โฉนด" /></label>
          </div>
        </div>
        <div className="span2 place-box">
          <b>📝 ความคืบหน้า / นัด (บันทึกช่วยจำ ไม่มีตัวเลขเงิน)</b>
          <div className="grid2">
            <label>ขั้นตอนตอนนี้<select value={f.stage || ""} onChange={(e) => set("stage", e.target.value)}><option value="">—</option>{STAGES.map((k) => <option key={k}>{k}</option>)}</select></label>
            <label>ไปล่าสุด (กรอกเองได้)<input type="date" value={f.lastVisit || ""} onChange={(e) => set("lastVisit", e.target.value)} /></label>
            <label className="span2">บันทึกความคืบหน้า<input value={f.progress || ""} onChange={(e) => set("progress", e.target.value)} placeholder="เช่น รอลูกค้าตัดสินใจแบบห้องน้ำ" /></label>
            <label>นัดครั้งหน้า<input type="date" value={f.nextAppt || ""} onChange={(e) => set("nextAppt", e.target.value)} /></label>
            <label>เรื่องที่นัด<input value={f.nextApptNote || ""} onChange={(e) => set("nextApptNote", e.target.value)} /></label>
          </div>
        </div>
        <label className="radio"><input type="checkbox" checked={f.active === false} onChange={(e) => set("active", !e.target.checked)} /> ปิดงานแล้ว (ซ่อนจากรายการ)</label>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={() => onSave(f)}>💾 บันทึก</button>
        <button className="btn" onClick={onCancel}>ยกเลิก</button>
        {onDelete && <button className="btn ghost" onClick={onDelete}>🗑️ ลบหน้างาน</button>}
      </div>
    </div>
  );
}

const blankLog = (owner) => ({ date: todayISO(), detail: "", owner, status: "เสร็จ", remark: "", overdue: false });

function ProjectView({ p, logs, owners, defOwner, month, setMonth, onEdit }) {
  const { me, toast } = useApp();
  const [f, setF] = useState(() => blankLog(defOwner));
  const [editId, setEditId] = useState("");
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [photoOf, setPhotoOf] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const all = useMemo(() => withOverdue(logs, p), [logs, p]);
  const months = [...new Set(all.map((l) => monthOf(l.date)))].sort().reverse();
  const cycles = cyclesOf(p);
  const cuts = cutoffsOf(p);
  // ช่วงที่แสดง: ALL / เดือน (2026-11) / รอบ (c0, c1…) / กำหนดเอง
  const [range, setRange] = useState({ from: "", to: "" });
  const [cutDate, setCutDate] = useState(todayISO());
  const sel = month.startsWith("c") ? cycles.find((c) => c.key === month) : null;
  const inView = (d) => {
    if (month === "ALL") return true;
    if (month === "CUSTOM") return (!range.from || d >= range.from) && (!range.to || d <= range.to);
    if (sel) return (!sel.from || d >= sel.from) && (!sel.to || d <= sel.to);
    return monthOf(d) === month;
  };
  const rows = all.filter((l) => inView(l.date));
  const viewLabel = month === "ALL" ? "" : month === "CUSTOM" ? `ช่วง ${range.from ? shortDate(range.from) : "เริ่ม"} – ${range.to ? shortDate(range.to) : "ปัจจุบัน"}` : sel ? sel.label : `เฉพาะเดือน${monthLabel(month)}`;
  const addCut = async () => {
    if (!cutDate) return;
    if (!confirm(`ตัดรอบวันที่ ${shortDate(cutDate)}? รายการหลังวันนี้จะนับเป็นรอบใหม่ (นับวันเกินกำหนดใหม่ด้วย)`)) return;
    await backend().put(P, p.id, { ...p, cutoffs: [...cuts, cutDate].filter((v, i, a) => a.indexOf(v) === i).sort() });
    setMonth("c" + (cuts.filter((c) => c < cutDate).length + 1));
    toast(`ตัดรอบ ${shortDate(cutDate)} แล้ว`);
  };
  const delCut = async (c) => {
    if (!confirm(`ยกเลิกการตัดรอบวันที่ ${shortDate(c)}?`)) return;
    await backend().put(P, p.id, { ...p, cutoffs: cuts.filter((x) => x !== c) });
    setMonth("ALL");
  };
  const overN = rows.filter((l) => l.isOver).length;
  const details = [...new Set(logs.map((l) => l.detail).filter(Boolean))];
  const others = owners.filter((o) => o !== f.owner);

  const save = async () => {
    if (!f.date || !f.detail.trim()) return toast("ใส่วันที่และรายละเอียดงานก่อน");
    setBusy(true);
    try {
      const id = editId || "l" + uid();
      const old = logs.find((l) => l.id === id);
      const photos = [];
      for (const file of files) photos.push(await shrinkPhoto(file));
      for (const d of photos) await backend().put(PH, "p" + uid(), { logId: id, projectId: p.id, d, t: Date.now() });
      await backend().put(L, id, {
        projectId: p.id, date: f.date, detail: f.detail.trim(), owner: f.owner.trim(), status: f.status,
        remark: f.remark.trim(), overdue: !!f.overdue, photoCount: ((old && old.photoCount) || 0) + photos.length,
        ts: (old && old.ts) || Date.now(), by: (old && old.by) || me.fullName || me.email
      });
      toast(editId ? "แก้ไขแล้ว" : `บันทึกแล้ว · ${shortDate(f.date)}`);
      setF((x) => ({ ...blankLog(x.owner), date: x.date })); setEditId(""); setFiles([]);
    } catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
    setBusy(false);
  };
  const del = async (l) => { if (confirm(`ลบบันทึก ${shortDate(l.date)} “${l.detail}”?`)) { await backend().del(L, l.id); toast("ลบแล้ว"); } };
  const exportCSV = () => {
    const blob = new Blob([toCSV(p, rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `หน้างาน-${p.name.replace(/\s+/g, "_")}-${todayISO()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return (
    <>
      <div className="card noprint">
        <div className="row-between">
          <div>
            <h2 className="site-h">{p.name}</h2>
            <div className="muted">{[p.jobType, p.address].filter(Boolean).join(" · ") || "ยังไม่ได้ใส่ประเภทงานและที่อยู่"}</div>
            {p.note && <div className="site-note">{p.note}</div>}
            <div className="small" style={{ marginTop: ".4em" }}>{[(p.kinds || []).join(" + "), p.province && `${p.district ? p.district + " " : ""}จ.${p.province}`, p.stage].filter(Boolean).join(" · ")}</div>
            {p.progress && <div className="small">📝 {p.progress}</div>}
            {p.nextAppt && <div className="small">📅 นัดครั้งหน้า {shortDate(p.nextAppt)}{p.nextApptNote ? ` · ${p.nextApptNote}` : ""}</div>}
            <div className={`small pm-days d-${visitState(daysSince(lastVisitOf(p, logs)))}`}>{visitText(daysSince(lastVisitOf(p, logs)))}</div>
          </div>
          <div className="inline wrap">
            <a className="btn" href={openUrl(p)} target="_blank" rel="noreferrer">📍 แผนที่บ้าน</a>
            <a className="btn" href={navUrl(p)} target="_blank" rel="noreferrer">🧭 นำทาง</a>
            {landUrlOf(p) && <a className="btn" href={landUrlOf(p)} target="_blank" rel="noreferrer">🌱 แผนที่ที่ดิน</a>}
            <button className="btn" onClick={async () => { await backend().put(P, p.id, { ...p, lastVisit: todayISO() }); toast("บันทึกว่าไปวันนี้แล้ว"); }}>✔️ ไปวันนี้</button>
            <button className="btn ghost" onClick={onEdit}>✏️ แก้ไขหน้างาน</button>
            <button className="btn ghost" onClick={exportCSV}>⬇️ CSV</button>
            <button className="btn primary" onClick={() => window.print()}>🖨️ พิมพ์</button>
          </div>
        </div>
      </div>

      {(p.mapUrl || p.district) && <details className="card noprint att-box"><summary><b>🗺️ ดูแผนที่ตำแหน่งบ้าน</b></summary><iframe className="mm-frame" title="แผนที่หน้างาน" src={embedUrl(p)} loading="lazy" /></details>}
      <Attach p={p} />
      <div className="card noprint site-form">
        <h3>{editId ? "แก้ไขบันทึก" : "บันทึกการเข้าหน้างาน"}</h3>
        <div className="site-grid">
          <label>วันที่<input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /><span className="muted small">{dayName(f.date)}</span></label>
          <label className="span3">รายละเอียดงาน<input list="dl-site" value={f.detail} onChange={(e) => set("detail", e.target.value)} placeholder="เช่น ตรวจเหล็กคาน รอบ 2" /></label>
          <label>ผู้รับผิดชอบ<input list="dl-owner" value={f.owner} onChange={(e) => set("owner", e.target.value)} /></label>
          <label>สถานะ<select value={f.status} onChange={(e) => set("status", e.target.value)}>{SITE_STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="span2">หมายเหตุ<input value={f.remark} onChange={(e) => set("remark", e.target.value)} /></label>
        </div>
        <div className="inline wrap">
          {others.map((o) => <button key={o} type="button" className="chip" onClick={() => set("remark", `${o} ไปนอกสถานที่ด้วย`)}>＋ {o} ไปนอกสถานที่ด้วย</button>)}
          <label className="radio"><input type="checkbox" checked={!!f.overdue} onChange={(e) => set("overdue", e.target.checked)} /> เกินกำหนด (ติ๊กเอง)</label>
          <label className="btn sm">📷 แนบรูป{files.length > 0 && ` (${files.length})`}<input type="file" accept="image/*" multiple hidden onChange={(e) => setFiles([...e.target.files])} /></label>
        </div>
        <div className="actions">
          <button className="btn primary" disabled={busy} onClick={save}>{busy ? "กำลังบันทึก…" : "💾 บันทึก"}</button>
          {editId && <button className="btn" onClick={() => { setEditId(""); setF(blankLog(defOwner)); setFiles([]); }}>ยกเลิกแก้ไข</button>}
        </div>
        <datalist id="dl-site">{details.map((d) => <option key={d} value={d} />)}</datalist>
        <datalist id="dl-owner">{owners.map((d) => <option key={d} value={d} />)}</datalist>
      </div>

      <div className="card filters noprint">
        <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="ช่วงที่แสดง">
          <option value="ALL">ทั้งหมด</option>
          {cuts.length > 0 && <optgroup label="รอบตัดยอด">{[...cycles].reverse().map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</optgroup>}
          <optgroup label="รายเดือน">{months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</optgroup>
          <option value="CUSTOM">กำหนดช่วงวันที่เอง…</option>
        </select>
        {month === "CUSTOM" && <>
          <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} aria-label="ตั้งแต่วันที่" />
          <span>ถึง</span>
          <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} aria-label="ถึงวันที่" />
        </>}
        <span>เข้าหน้างาน <b>{rows.length}</b> ครั้ง</span>
        {overN > 0 && <span className="warn-t">· เกินกำหนด <b>{overN}</b> วัน</span>}
      </div>

      <div className="card noprint cut-box">
        <b>✂️ ตัดรอบ</b>
        <span className="muted small">วันตัดรอบ = วันสุดท้ายของรอบเดิม รายการหลังวันนั้นนับเป็นรอบใหม่ (นับวันเกินกำหนดใหม่ด้วย)</span>
        <div className="inline wrap">
          <input type="date" value={cutDate} onChange={(e) => setCutDate(e.target.value)} aria-label="วันตัดรอบ" />
          <button className="btn sm" onClick={addCut}>✂️ ตัดรอบวันที่เลือก</button>
          {cuts.map((c) => <span key={c} className="chip">ตัดรอบ {shortDate(c)} <button className="btn ghost sm" onClick={() => delCut(c)} aria-label={`ยกเลิกตัดรอบ ${c}`}>✕</button></span>)}
        </div>
      </div>

      <article className="card site-sheet">
        <h1>{p.name}</h1>
        <div className="site-sub">{[p.jobType, p.address].filter(Boolean).join(" · ")}</div>
        {p.note && <div className="site-note">{p.note}</div>}
        <div className="site-printed">พิมพ์เมื่อ {longToday()}{viewLabel && ` · ${viewLabel}`}</div>
        <table className="site-tbl">
          <thead><tr><th>#</th><th>วันที่</th><th>รายละเอียดงาน</th><th>ผู้รับผิดชอบ</th><th>สถานะ</th><th>หมายเหตุ</th><th className="noprint" /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted center-t">ยังไม่มีบันทึก</td></tr>}
            {rows.map((l, i) => (
              <tr key={l.id} className={l.isOver ? "over" : ""}>
                <td>{i + 1}</td>
                <td>{shortDate(l.date)}<br />{dayName(l.date)}</td>
                <td>{l.detail}{l.photoCount > 0 && <button className="btn ghost sm noprint" onClick={() => setPhotoOf(photoOf === l.id ? "" : l.id)}>📷 {l.photoCount}</button>}</td>
                <td>{l.owner}</td>
                <td>{l.status}</td>
                <td>{[l.remark, l.isOver ? "เกินกำหนด" : ""].filter(Boolean).join(" · ")}</td>
                <td className="noprint nowrap">
                  <button className="btn ghost sm" title="แก้ไข" onClick={() => { setEditId(l.id); setF({ date: l.date, detail: l.detail, owner: l.owner || "", status: l.status || "เสร็จ", remark: l.remark || "", overdue: !!l.overdue }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>✏️</button>
                  <button className="btn ghost sm" title="ลบ" onClick={() => del(l)}>🗑️</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {overN > 0 && <p className="site-sum">รวมเข้าหน้างาน {rows.length} ครั้ง · เกินกำหนด {overN} วัน</p>}
        <div className="site-foot">บัญชีรับ-จ่าย · งานรับเหมา</div>
      </article>
      {photoOf && <Photos logId={photoOf} log={logs.find((l) => l.id === photoOf)} onClose={() => setPhotoOf("")} />}
    </>
  );
}

function Photos({ logId, log, onClose }) {
  const [list, setList] = useState(null);
  const [big, setBig] = useState("");
  useEffect(() => backend().watchCol(PH, setList, () => setList([]), "logId", logId), [logId]);
  const del = async (ph) => {
    if (!confirm("ลบรูปนี้?")) return;
    await backend().del(PH, ph.id);
    if (log) await backend().put(L, log.id, { ...log, photoCount: Math.max(0, (log.photoCount || 1) - 1) });
  };
  return (
    <div className="card noprint">
      <div className="row-between"><h3>📷 รูป · {log ? `${shortDate(log.date)} ${log.detail}` : ""}</h3><button className="btn ghost sm" onClick={onClose}>ปิด</button></div>
      {!list ? <p className="muted">กำลังโหลดรูป…</p> : list.length === 0 ? <p className="muted">ไม่มีรูป</p> : (
        <div className="photos">
          {list.sort((a, b) => a.t - b.t).map((ph) => (
            <figure key={ph.id}>
              <button className="ph" onClick={() => setBig(ph.d)}><img src={ph.d} alt="รูปหน้างาน" /></button>
              <button className="btn ghost sm" onClick={() => del(ph)}>ลบ</button>
            </figure>
          ))}
        </div>
      )}
      {big && <div className="lightbox" onClick={() => setBig("")} role="dialog" aria-label="รูปขนาดใหญ่"><img src={big} alt="รูปหน้างาน" /></div>}
    </div>
  );
}

// แนบแบบบ้าน / ที่ดิน (เก็บใน site_photos ที่มี projectId + kind)
const ATT = [["plan", "🏠 แบบบ้าน"], ["land", "🌱 ที่ดิน/โฉนด"], ["other", "📎 อื่น ๆ"]];
function Attach({ p }) {
  const { toast } = useApp();
  const [list, setList] = useState(null);
  const [kind, setKind] = useState("plan");
  const [big, setBig] = useState("");
  useEffect(() => backend().watchCol(PH, setList, () => setList([]), "projectId", p.id), [p.id]);
  const mine = (list || []).filter((x) => x.kind).sort((a, b) => a.t - b.t);
  const add = async (files) => {
    try { for (const f of files) await backend().put(PH, "p" + uid(), { projectId: p.id, kind, d: await shrinkPhoto(f), t: Date.now() }); toast("แนบรูปแล้ว"); }
    catch (e) { toast("แนบไม่ได้: " + ((e && e.code) || e.message || e)); }
  };
  return (
    <details className="card noprint att-box">
      <summary><b>🏠 แบบบ้าน / ที่ดิน ({mine.length})</b></summary>
      <div className="inline wrap" style={{ margin: ".5em 0" }}>
        <div className="seg">{ATT.map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <label className="btn sm">＋ แนบรูป<input type="file" accept="image/*" multiple hidden onChange={(e) => { add([...e.target.files]); e.target.value = ""; }} /></label>
      </div>
      {ATT.map(([k, l]) => { const xs = mine.filter((x) => x.kind === k); return xs.length > 0 && (
        <div key={k}><div className="muted small">{l}</div>
          <div className="photos">{xs.map((ph) => <figure key={ph.id}><button className="ph" onClick={() => setBig(ph.d)}><img src={ph.d} alt={l} /></button><button className="btn ghost sm" onClick={() => confirm("ลบรูปนี้?") && backend().del(PH, ph.id)}>ลบ</button></figure>)}</div></div>); })}
      {big && <div className="lightbox" onClick={() => setBig("")} role="dialog"><img src={big} alt="" /></div>}
    </details>
  );
}
