import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { uid, todayISO, thaiDate, addMonth, monthOf, monthLabel } from "../core/logic.js";
import { TASK_STATUS, VIA, EVENT_KINDS, isClosed, isWorkEvent, readTodoBackup, cleanedBackup, statusOf, groupOf, taskCounts, taskMonths, buildTaskReport, parseTaskText } from "../core/secretary.js";
import { drawTaskImage, drawEventImage } from "../core/taskimage.js";
import { dayName } from "../core/site.js";
import { HOL, holidayDates } from "../core/announce.js";

const T = "sec_tasks", E = "sec_events", M = "sec_manuals";
const daysTo = (d) => Math.round((new Date(d + "T00:00") - new Date(todayISO() + "T00:00")) / 86400000);

export default function Secretary() {
  const { role, me, users } = useApp();
  const [tab, setTab] = useState("tasks");
  const [tasks, setTasks] = useState(null);
  const [events, setEvents] = useState(null);
  const [manuals, setManuals] = useState(null);
  useEffect(() => {
    const be = backend(), f = (s) => () => s([]);
    const a = be.watchCol(T, setTasks, f(setTasks)), b = be.watchCol(E, setEvents, f(setEvents)), c = be.watchCol(M, setManuals, f(setManuals));
    return () => { a(); b(); c(); };
  }, []);
  if (!tasks || !events || !manuals) return <div className="card muted">กำลังโหลด…</div>;
  const open = tasks.filter((t) => !isClosed(t));
  const bossName = (users.find((u) => u.role === "approver") || {}).fullName || "เจ้านาย";
  const myName = me.fullName || me.nick || "";

  return (
    <div className="sec">
      <div className="card filters noprint">
        <div className="seg">
          <button className={tab === "tasks" ? "on" : ""} onClick={() => setTab("tasks")}>📋 งานที่สั่ง ({open.length})</button>
          <button className={tab === "cal" ? "on" : ""} onClick={() => setTab("cal")}>📅 นัดหมาย</button>
          <button className={tab === "man" ? "on" : ""} onClick={() => setTab("man")}>📘 คู่มือ ({manuals.length})</button>
          {role === "admin" && <button className={tab === "imp" ? "on" : ""} onClick={() => setTab("imp")}>📥 ย้ายจาก To Do List</button>}
        </div>
        <span className="muted small">งานของเจ้านาย แยกจาก To Do List ส่วนตัว · อานาและเจ้านายเห็นและเพิ่มได้ทั้งคู่</span>
      </div>
      {tab === "tasks" && <Tasks tasks={tasks} role={role} me={me} bossName={bossName} myName={myName} />}
      {tab === "cal" && <Events events={events} tasks={tasks} me={me} />}
      {tab === "man" && <Manuals manuals={manuals} />}
      {tab === "imp" && <Importer tasks={tasks} events={events} manuals={manuals} />}
    </div>
  );
}

// ---------- งานที่สั่ง ----------
const blankTask = (from, via) => ({ text: "", from, via, date: todayISO(), due: "", priority: "ปกติ", status: "ยังไม่เริ่ม", note: "", problem: "", fix: "" });
function Tasks({ tasks, role, me, bossName, myName }) {
  const { toast } = useApp();
  const [f, setF] = useState(() => blankTask(role === "approver" ? myName : bossName, role === "approver" ? "ในระบบ" : "บอกปากเปล่า"));
  const [edit, setEdit] = useState(null);
  const [show, setShow] = useState("open");
  const [rep, setRep] = useState(false);
  const cnt = taskCounts(tasks);
  const [imp, setImp] = useState(false), [impText, setImpText] = useState(""), [busyImg, setBusyImg] = useState(false);
  const parsed = useMemo(() => parseTaskText(impText), [impText]);
  const makeImage = async (share) => {
    setBusyImg(true);
    try {
      const blob = await drawTaskImage(tasks, { today: todayISO(), fmtDate: thaiDate, daysTo });
      const file = new File([blob], `งานค้าง-${todayISO()}.png`, { type: "image/png" });
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "รายงานงานค้าง" }); }
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("บันทึกรูปแล้ว"); }
    } catch (e) { if (!e || e.name !== "AbortError") toast("สร้างรูปไม่สำเร็จ: " + (e.message || e)); }
    setBusyImg(false);
  };
  const doImport = async () => {
    const base = blankTask(role === "approver" ? myName : bossName, "ในระบบ");
    for (const [i, t] of parsed.entries()) await backend().put(T, "t" + uid() + i, { ...base, ...t, from: t.from || base.from, via: "ในระบบ", done: t.status === "เสร็จแล้ว", doneAt: t.status === "เสร็จแล้ว" ? todayISO() : "", ts: Date.now() + i, by: myName });
    toast(`นำเข้า ${parsed.length} งานแล้ว`); setImpText(""); setImp(false);
  };
  const [q, setQ] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const add = async (e) => {
    e.preventDefault();
    if (!f.text.trim()) return;
    await backend().put(T, "t" + uid(), { ...f, text: f.text.trim(), done: false, ts: Date.now(), by: myName });
    setF(blankTask(f.from, f.via)); toast("เพิ่มงานแล้ว");
  };
  const setStatus = (t, status) => backend().put(T, t.id, { ...t, status, done: status === "เสร็จแล้ว", doneAt: status === "เสร็จแล้ว" ? todayISO() : t.doneAt || "" });
  const del = async (t) => { if (confirm(`ลบงาน “${t.text}”?`)) await backend().del(T, t.id); };
  const list = tasks.filter((t) => (show === "all" || groupOf(t) === show) && (!q || [t.text, t.note, t.problem, t.from].some((v) => String(v || "").includes(q))))
    .sort((a, b) => (show === "open" ? (a.due || "9999").localeCompare(b.due || "9999") || (b.priority === "ด่วน") - (a.priority === "ด่วน") : (b.date || "").localeCompare(a.date || "")));

  return (
    <>
      <form className="card" onSubmit={add}>
        <h3>{role === "approver" ? "สั่งงานเลขา" : "เพิ่มงานที่เจ้านายสั่ง"}</h3>
        <div className="sec-grid">
          <label className="span3">งาน<input value={f.text} onChange={(e) => set("text", e.target.value)} placeholder="เช่น ไปเอาเอกสาร อ.1 ที่ อบต.นิคมพัฒนา" required /></label>
          <label>ต้องเสร็จวันที่<input type="date" value={f.due} onChange={(e) => set("due", e.target.value)} /></label>
          <label>สั่งโดย<input list="dl-from" value={f.from} onChange={(e) => set("from", e.target.value)} /></label>
          <label>สั่งทาง<select value={f.via} onChange={(e) => set("via", e.target.value)}>{VIA.map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>ความเร่งด่วน<select value={f.priority} onChange={(e) => set("priority", e.target.value)}><option>ปกติ</option><option>ด่วน</option></select></label>
          <label>รายละเอียด<input value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        </div>
        <datalist id="dl-from"><option value={bossName} /><option value={myName} /></datalist>
        <button className="btn primary">＋ เพิ่มงาน</button>
      </form>

      <div className="stat3">
        {[["open", "ค้างอยู่", "⏳", "ยังไม่เริ่ม + กำลังทำ + เลื่อน"], ["done", "เสร็จสิ้น", "✅", "เสร็จแล้ว"], ["cancel", "ยกเลิก", "🚫", "งานที่ยกเลิก"]].map(([k, l, ic, sub]) => (
          <button key={k} className={`stat3-box s-${k} ${show === k ? "on" : ""}`} onClick={() => setShow(show === k ? "all" : k)}>
            <span className="s3-ic">{ic}</span><b>{cnt[k]}</b><span>{l}</span><small>{sub}</small>
          </button>
        ))}
      </div>
      <TaskChart tasks={tasks} cnt={cnt} />
      <div className="card">
        <div className="row-between"><h3 style={{ margin: 0 }}>📝 รายงานงานค้าง (คัดลอกส่งไลน์)</h3>
          <div className="inline"><button className="btn sm" onClick={() => setRep(!rep)}>{rep ? "ซ่อน" : "แสดงข้อความ"}</button>
            <button className="btn primary sm" onClick={() => { navigator.clipboard && navigator.clipboard.writeText(buildTaskReport(tasks, todayISO(), thaiDate, daysTo)); toast("คัดลอกรายงานแล้ว"); }}>📋 คัดลอก</button>
            <button className="btn sm" disabled={busyImg} onClick={() => makeImage(false)}>🖼️ ส่งออกเป็นรูป</button>
            <button className="btn sm" disabled={busyImg} onClick={() => makeImage(true)}>📤 แชร์รูป</button></div></div>
        {rep && <textarea className="rep-text" readOnly rows={Math.min(18, cnt.open + 6)} value={buildTaskReport(tasks, todayISO(), thaiDate, daysTo)} onFocus={(e) => e.target.select()} />}
      </div>
      <div className="card">
        <div className="row-between"><h3 style={{ margin: 0 }}>📥 นำเข้างานจากข้อความ</h3><button className="btn sm" onClick={() => setImp(!imp)}>{imp ? "ซ่อน" : "เปิด"}</button></div>
        {imp && <>
          <p className="muted small">วางข้อความ 1 บรรทัด = 1 งาน เช่น <code>ไปเอาเอกสาร อบต. ส่ง 25/12 ด่วน</code> ระบบอ่าน “ส่ง วัน/เดือน” (หรือ 25 ธ.ค. 69), คำว่า ด่วน, “สั่งโดย …” ได้ และอ่านข้อความรายงานที่คัดลอกจากหน้านี้ได้ด้วย</p>
          <textarea className="rep-text" rows={6} value={impText} onChange={(e) => setImpText(e.target.value)} placeholder={"ไปเอาเอกสาร อบต. ส่ง 25/12 ด่วน\nโทรตามงานแบบบ้านคุณสมชาย ส่ง 30 ธ.ค. 69"} />
          {parsed.length > 0 && <><div className="muted small" style={{ marginTop: ".5em" }}>ตรวจก่อนนำเข้า {parsed.length} งาน</div>
            <ul className="imp-prev">{parsed.map((t, i) => <li key={i}><b>{t.priority === "ด่วน" && "[ด่วน] "}{t.text}</b><span className="muted small"> · {t.status}{t.due ? ` · ส่ง ${thaiDate(t.due)}` : ""}{t.from ? ` · ${t.from}` : ""}</span></li>)}</ul>
            <button className="btn primary" onClick={doImport}>นำเข้า {parsed.length} งาน</button></>}
        </>}
      </div>
      <div className="card filters">
        <div className="seg">{[["open", "ค้างอยู่"], ["done", "เสร็จสิ้น"], ["cancel", "ยกเลิก"], ["all", "ทั้งหมด"]].map(([k, l]) => <button key={k} className={show === k ? "on" : ""} onClick={() => setShow(k)}>{l}</button>)}</div>
        <input type="search" placeholder="🔍 ค้นหางาน" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted small">{list.length} งาน</span>
      </div>

      <div className="task-list">
        {list.length === 0 && <div className="card muted">{show === "open" ? "🎉 ไม่มีงานค้าง" : "ไม่มีรายการ"}</div>}
        {list.map((t) => {
          const late = !isClosed(t) && t.due && daysTo(t.due) < 0;
          return (
            <div key={t.id} className={`card task ${late ? "late" : ""} ${isClosed(t) ? "closed" : ""}`}>
              {edit && edit.id === t.id ? <TaskEdit t={edit} setT={setEdit} onDone={() => setEdit(null)} /> : <>
                <div className="row-between">
                  <div className="grow">
                    <b>{t.priority === "ด่วน" && <span className="pill pill-warn">ด่วน</span>} {t.text}</b>
                    <div className="muted small">สั่ง {t.date ? thaiDate(t.date) : "-"}{t.from && ` · โดย ${t.from}`}{t.via && ` · ทาง ${t.via}`}{t.due && <span className={late ? "err-t" : ""}> · ส่ง {thaiDate(t.due)}{late ? ` (เลยมา ${-daysTo(t.due)} วัน)` : daysTo(t.due) >= 0 && !isClosed(t) ? ` (อีก ${daysTo(t.due)} วัน)` : ""}</span>}</div>
                    {t.note && <div className="small">{t.note}</div>}
                    {t.problem && <div className="small warn-t">ปัญหา: {t.problem}</div>}
                    {t.fix && <div className="small ok-t">แก้ไข: {t.fix}</div>}
                  </div>
                  <div className="inline">
                    <button className="btn ghost sm" onClick={() => setEdit({ ...t })} title="แก้ไข">✏️</button>
                    <button className="btn ghost sm" onClick={() => del(t)} title="ลบ">🗑️</button>
                  </div>
                </div>
                <div className="seg sts">{TASK_STATUS.map((s) => <button key={s} className={(t.status || (t.done ? "เสร็จแล้ว" : "ยังไม่เริ่ม")) === s ? "on" : ""} onClick={() => setStatus(t, s)}>{s}</button>)}</div>
              </>}
            </div>
          );
        })}
      </div>
    </>
  );
}
function TaskChart({ tasks, cnt }) {
  const total = tasks.length || 1;
  const segs = [["open", "ค้างอยู่", "var(--brand2)"], ["done", "เสร็จสิ้น", "#2e9e6b"], ["cancel", "ยกเลิก", "#9aa7b4"]];
  const months = taskMonths(tasks, todayISO().slice(0, 7));
  const mx = Math.max(1, ...months.flatMap((m) => [m.added, m.done]));
  const stat = TASK_STATUS.map((s) => [s, cnt.byStatus[s] || 0]);
  return (
    <div className="card">
      <h3>📊 สรุปงานที่สั่ง</h3>
      <div className="stackbar" role="img" aria-label="สัดส่วนสถานะงาน">{segs.map(([k, , c]) => cnt[k] > 0 && <span key={k} style={{ width: (cnt[k] / total * 100) + "%", background: c }}>{cnt[k]}</span>)}</div>
      <div className="legend">{segs.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l} {cnt[k]} ({Math.round(cnt[k] / total * 100)}%)</span>)}</div>
      <div className="grid2" style={{ marginTop: ".8em" }}>
        <div><div className="muted small">แยกตามสถานะ</div>
          <ul className="hbars">{stat.map(([s, n]) => <li key={s}><span className="hb-l">{s}</span><div className="hb-track"><span className="hb-bar" style={{ width: (n / total * 100) + "%" }} /></div><b>{n}</b></li>)}</ul></div>
        <div><div className="muted small">รายเดือน: สั่ง ▮ / เสร็จ ▮</div>
          <div className="mbars">{months.map((m) => (
            <div key={m.k} className="mb"><div className="mb-cols"><i className="a" style={{ height: (m.added / mx * 100) + "%" }} title={`สั่ง ${m.added}`} /><i className="d" style={{ height: (m.done / mx * 100) + "%" }} title={`เสร็จ ${m.done}`} /></div>
              <small>{m.added}/{m.done}</small><small>{monthLabel(m.k).split(" ")[0]}</small></div>))}</div></div>
      </div>
    </div>
  );
}
function TaskEdit({ t, setT, onDone }) {
  const set = (k, v) => setT((x) => ({ ...x, [k]: v }));
  const save = async () => { const { id, ...rest } = t; await backend().put(T, id, rest); onDone(); };
  return (
    <div className="sec-grid">
      <label className="span3">งาน<input value={t.text} onChange={(e) => set("text", e.target.value)} /></label>
      <label>สั่งวันที่<input type="date" value={t.date || ""} onChange={(e) => set("date", e.target.value)} /></label>
      <label>ต้องเสร็จวันที่<input type="date" value={t.due || ""} onChange={(e) => set("due", e.target.value)} /></label>
      <label>สั่งโดย<input value={t.from || ""} onChange={(e) => set("from", e.target.value)} /></label>
      <label>สั่งทาง<select value={t.via || ""} onChange={(e) => set("via", e.target.value)}><option value="" />{VIA.map((v) => <option key={v}>{v}</option>)}</select></label>
      <label>ความเร่งด่วน<select value={t.priority || "ปกติ"} onChange={(e) => set("priority", e.target.value)}><option>ปกติ</option><option>ด่วน</option></select></label>
      <label className="span3">รายละเอียด<input value={t.note || ""} onChange={(e) => set("note", e.target.value)} /></label>
      <label className="span2">ปัญหาที่เจอ<input value={t.problem || ""} onChange={(e) => set("problem", e.target.value)} /></label>
      <label className="span2">แก้ไขอย่างไร<input value={t.fix || ""} onChange={(e) => set("fix", e.target.value)} /></label>
      <div className="actions span3"><button className="btn primary" onClick={save}>💾 บันทึก</button><button className="btn" onClick={onDone}>ยกเลิก</button></div>
    </div>
  );
}

// ---------- นัดหมาย (ปฏิทิน) ----------
const blankEvent = () => ({ date: todayISO(), end: "", time: "", text: "", kind: EVENT_KINDS[0], note: "" });
function Events({ events, tasks, me }) {
  const { toast } = useApp();
  const [ym, setYm] = useState(monthOf(todayISO()));
  const [f, setF] = useState(blankEvent);
  const [editId, setEditId] = useState("");
  const [hol, setHol] = useState([]);
  useEffect(() => backend().watchCol(HOL, (l) => setHol(holidayDates(l)), () => setHol([])), []);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    if (!f.text.trim() || !f.date) return;
    const id = editId || "e" + uid();
    await backend().put(E, id, { ...f, text: f.text.trim(), ts: Date.now(), by: me.fullName || me.nick || "" });
    setF(blankEvent()); setEditId(""); toast("บันทึกนัดหมายแล้ว");
  };
  const del = async (ev) => { if (confirm(`ลบนัด “${ev.text}”?`)) await backend().del(E, ev.id); };
  // รวมกำหนดส่งงานเลขาลงปฏิทินด้วย
  const onDay = (d) => [
    ...hol.filter((h) => h.date === d).map((h) => ({ id: "h-" + h.date + h.name, text: "🎌 " + h.name, kind: "วันหยุด", holiday: true })),
    ...events.filter((e) => e.date === d || (e.end && e.date <= d && d <= e.end)),
    ...tasks.filter((t) => t.due === d && !isClosed(t)).map((t) => ({ id: "t-" + t.id, text: "ส่ง: " + t.text, kind: "กำหนดส่ง", task: true }))
  ];
  const makeEvImage = async (share) => {
    try {
      const nd = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(), rows = [];
      for (let d = 1; d <= nd; d++) {
        const iso = `${ym}-${String(d).padStart(2, "0")}`;
        for (const ev of onDay(iso)) rows.push({ dateText: thaiDate(iso), day: dayName(iso), time: ev.time || "", text: String(ev.text).replace(/^🎌 /, ""), note: ev.note || "", kind: ev.kind || "", holiday: ev.holiday, task: ev.task });
      }
      const blob = await drawEventImage(rows, { title: `นัดหมาย ${monthLabel(ym)}`, sub: `Data Design Team · ${rows.length} รายการ` });
      const file = new File([blob], `นัดหมาย-${ym}.png`, { type: "image/png" });
      if (share && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: "นัดหมาย" });
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast("บันทึกรูปแล้ว"); }
    } catch (e) { if (!e || e.name !== "AbortError") toast("สร้างรูปไม่สำเร็จ: " + (e.message || e)); }
  };
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1), start = (first.getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  const cells = []; for (let i = 0; i < start; i++) cells.push(null); for (let d = 1; d <= days; d++) cells.push(`${ym}-${String(d).padStart(2, "0")}`);
  const upcoming = events.filter((e) => (e.end || e.date) >= todayISO()).sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || "")).slice(0, 12);

  return (
    <>
      <form className="card" onSubmit={save}>
        <h3>{editId ? "แก้ไขนัดหมาย" : "เพิ่มนัดหมาย"}</h3>
        <div className="sec-grid">
          <label className="span3">เรื่อง<input value={f.text} onChange={(e) => set("text", e.target.value)} placeholder="เช่น ประชุมก่อสร้าง บ้านคุณดอน" required /></label>
          <label>วันที่<input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></label>
          <label>ถึงวันที่ (ถ้าหลายวัน)<input type="date" value={f.end} onChange={(e) => set("end", e.target.value)} /></label>
          <label>เวลา<input type="time" value={f.time} onChange={(e) => set("time", e.target.value)} /></label>
          <label>ประเภท<select value={f.kind} onChange={(e) => set("kind", e.target.value)}>{EVENT_KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="span2">หมายเหตุ<input value={f.note} onChange={(e) => set("note", e.target.value)} /></label>
        </div>
        <div className="actions"><button className="btn primary">💾 บันทึก</button>{editId && <button type="button" className="btn" onClick={() => { setEditId(""); setF(blankEvent()); }}>ยกเลิก</button>}</div>
      </form>

      <div className="card">
        <div className="row-between">
          <div className="inline"><button className="btn ghost sm" onClick={() => setYm((v) => addMonth(v, -1))}>◀</button><b>{monthLabel(ym)}</b><button className="btn ghost sm" onClick={() => setYm((v) => addMonth(v, 1))}>▶</button></div>
          <div className="inline wrap"><button className="btn sm" onClick={() => makeEvImage(false)}>🖼️ ส่งออกเป็นรูป</button><button className="btn sm" onClick={() => makeEvImage(true)}>📤 แชร์รูป</button>
            <button className="btn ghost sm" onClick={() => setYm(monthOf(todayISO()))}>เดือนนี้</button></div>
        </div>
        <div className="cal">
          {["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"].map((d) => <div key={d} className="cal-h">{d}</div>)}
          {cells.map((d, i) => (
            <div key={i} className={`cal-d ${!d ? "empty" : ""} ${d === todayISO() ? "today" : ""}`}>
              {d && <><span className="cal-n">{+d.slice(8)}</span>{onDay(d).map((ev) => <span key={ev.id} className={`cal-ev k-${EVENT_KINDS.indexOf(ev.kind)} ${ev.task ? "k-task" : ""} ${ev.holiday ? "k-hol" : ""}`} title={ev.text}>{ev.time && `${ev.time} `}{ev.text}</span>)}</>}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>นัดที่กำลังจะถึง</h3>
        {upcoming.length === 0 ? <p className="muted">ไม่มีนัดหมาย</p> : (
          <ul className="ev-list">
            {upcoming.map((ev) => (
              <li key={ev.id}>
                <span className="ev-date">{thaiDate(ev.date)}<small>{dayName(ev.date)}{ev.time && ` · ${ev.time}`}</small></span>
                <span className="grow"><b>{ev.text}</b>{ev.end && ev.end !== ev.date && <span className="muted small"> ถึง {thaiDate(ev.end)}</span>}<div className="muted small">{ev.kind}{ev.note && ` · ${ev.note}`}</div></span>
                <button className="btn ghost sm" onClick={() => { setEditId(ev.id); setF({ ...blankEvent(), ...ev }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>✏️</button>
                <button className="btn ghost sm" onClick={() => del(ev)}>🗑️</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

// ---------- คู่มือเอกสาร ----------
function Manuals({ manuals }) {
  const [edit, setEdit] = useState(null);
  const save = async () => {
    const { id, itemsText, ...rest } = edit;
    await backend().put(M, id, { ...rest, items: itemsText.split("\n").map((s) => s.trim()).filter(Boolean) });
    setEdit(null);
  };
  const del = async (m) => { if (confirm(`ลบคู่มือ “${m.title}”?`)) await backend().del(M, m.id); };
  const copy = (m) => navigator.clipboard.writeText([m.title, ...(m.items || []).map((s, i) => `${i + 1}. ${s}`), m.sets ? `ชุดเอกสาร: ${m.sets}` : "", m.note || ""].filter(Boolean).join("\n"));
  return (
    <>
      <div className="card filters"><b>📘 คู่มือเอกสารขอไฟฟ้า / ประปา</b><button className="btn primary sm" onClick={() => setEdit({ id: "m-" + uid(), title: "", util: "", kind: "", sets: "", note: "", itemsText: "" })}>＋ เพิ่มคู่มือ</button></div>
      {edit && (
        <div className="card">
          <div className="sec-grid">
            <label className="span2">ชื่อคู่มือ<input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="เช่น ขอไฟฟ้าถาวร" /></label>
            <label>ระบบ<select value={edit.util} onChange={(e) => setEdit({ ...edit, util: e.target.value })}><option value="">-</option><option>ไฟ</option><option>น้ำ</option><option>อื่น ๆ</option></select></label>
            <label className="span3">เอกสารที่ต้องใช้ (บรรทัดละ 1 รายการ)<textarea rows={8} value={edit.itemsText} onChange={(e) => setEdit({ ...edit, itemsText: e.target.value })} /></label>
            <label className="span3">ชุดเอกสาร / อากร<input value={edit.sets} onChange={(e) => setEdit({ ...edit, sets: e.target.value })} /></label>
            <label className="span3">หมายเหตุ<textarea rows={3} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
          </div>
          <div className="actions"><button className="btn primary" onClick={save}>💾 บันทึก</button><button className="btn" onClick={() => setEdit(null)}>ยกเลิก</button></div>
        </div>
      )}
      <div className="man-grid">
        {manuals.length === 0 && <div className="card muted">ยังไม่มีคู่มือ (ย้ายจาก To Do List ได้ที่ 📥)</div>}
        {manuals.slice().sort((a, b) => (a.util || "").localeCompare(b.util || "") || (a.title || "").localeCompare(b.title || "")).map((m) => (
          <div key={m.id} className="card man">
            <div className="row-between"><h3>{m.util === "ไฟ" ? "⚡" : m.util === "น้ำ" ? "💧" : "📄"} {m.title}</h3>
              <div className="inline"><button className="btn ghost sm" onClick={() => copy(m)} title="คัดลอกรายการ">📋</button><button className="btn ghost sm" onClick={() => setEdit({ ...m, itemsText: (m.items || []).join("\n") })}>✏️</button><button className="btn ghost sm" onClick={() => del(m)}>🗑️</button></div></div>
            <ol>{(m.items || []).map((s, i) => <li key={i}>{s}</li>)}</ol>
            {m.sets && <p className="small"><b>ชุดเอกสาร:</b> {m.sets}</p>}
            {m.note && <p className="small muted pre">{m.note}</p>}
          </div>
        ))}
      </div>
    </>
  );
}

// ---------- ย้ายข้อมูลจากไฟล์สำรอง To Do List ----------
function Importer({ tasks, events, manuals }) {
  const { toast } = useApp();
  const [b, setB] = useState(null);
  const [pick, setPick] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState("");
  const load = async (file) => {
    setErr(""); setDone(null);
    try {
      const x = readTodoBackup(await file.text());
      setB(x); setPick(new Set(x.events.filter(isWorkEvent).map((e) => e.id)));
    } catch (e) { setErr(e.message || String(e)); }
  };
  const run = async () => {
    setBusy(true);
    try {
      const be = backend();
      const haveT = new Set(tasks.map((t) => t.id)), haveE = new Set(events.map((e) => e.id)), haveM = new Set(manuals.map((m) => m.id));
      const nt = b.tasks.filter((t) => !haveT.has(t.id)).map((t) => ({ id: t.id, text: t.text || "", from: t.from || "", via: t.via || "", date: t.date || "", due: t.due || "", priority: t.priority || "ปกติ",
        status: t.status || (t.done ? "เสร็จแล้ว" : "ยังไม่เริ่ม"), done: !!t.done, note: t.note || "", problem: t.problem || "", fix: t.fix || "", ts: Date.now(), by: "ย้ายจาก To Do List" }));
      const ne = b.events.filter((e) => pick.has(e.id) && !haveE.has(e.id)).map((e) => ({ id: e.id, date: e.date, end: e.end || "", time: e.time || "", text: e.text || "", kind: e.kind || EVENT_KINDS[0], note: e.note || "", ts: Date.now() }));
      const nm = b.manuals.filter((m) => !haveM.has(m.id)).map((m) => ({ id: m.id, title: m.title || "", util: m.util || "", kind: m.kind || "", items: m.items || [], sets: m.sets || "", note: m.note || "", keys: m.keys || [] }));
      await be.putMany(T, nt); await be.putMany(E, ne); await be.putMany(M, nm);
      // หน้างาน → แท็บงานรับเหมา (รวมกับหน้างานชื่อเดียวกันที่มีอยู่ ไม่เพิ่มซ้ำ)
      const projects = await once("site_projects"), logs = await once("site_logs");
      let np = 0, nl = 0;
      for (const s of b.sites) {
        const name = String(s.text || "").trim(); if (!name) continue;
        let p = projects.find((x) => x.name === name);
        if (!p) { p = { id: "s" + uid(), name, jobType: s.job || "", address: s.place || "", note: s.cond || "", maxPerWeek: 0, active: true, ts: Date.now() }; await be.put("site_projects", p.id, p); np++; }
        const have = new Set(logs.filter((l) => l.projectId === p.id).map((l) => l.date + "|" + l.detail));
        const add = (s.logs || []).filter((l) => !have.has(l.date + "|" + (l.detail || ""))).map((l, i) => ({ id: "l" + uid() + i, projectId: p.id, date: l.date, detail: l.detail || "", owner: l.person || "", status: l.status || "เสร็จ", remark: l.note === "เกินกำหนด" ? "" : l.note || "", overdue: !!l.flag, photoCount: 0, ts: Date.now() + i, by: "ย้ายจาก To Do List" }));
        await be.putMany("site_logs", add); nl += add.length;
      }
      setDone({ nt: nt.length, ne: ne.length, nm: nm.length, np, nl });
      toast("ย้ายข้อมูลแล้ว");
    } catch (e) { setErr("ย้ายไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
    setBusy(false);
  };
  const downloadClean = () => {
    const j = cleanedBackup(b.raw, pick);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type: "application/json" }));
    a.download = `todolist-ตัดงานเจ้านายออก-${todayISO()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return (
    <div className="card">
      <h2>📥 ย้ายงานเจ้านายจาก To Do List</h2>
      <ol className="steps">
        <li>เว็บ To Do List › สำรองข้อมูล › <b>ดาวน์โหลดไฟล์สำรอง</b> (เอาไฟล์ล่าสุด)</li>
        <li>เลือกไฟล์นั้นที่นี่ ตรวจรายการนัดหมาย แล้วกด <b>ย้ายเข้าเว็บบัญชี</b></li>
        <li>กด <b>ดาวน์โหลดไฟล์ To Do List ฉบับตัดงานเจ้านายออก</b> แล้วนำไปกู้คืนในเว็บ To Do List (สำรองข้อมูล › นำเข้าไฟล์ › ยืนยันกู้คืน) ทันที</li>
      </ol>
      <input type="file" accept=".json,application/json" onChange={(e) => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ""; }} />
      {err && <p className="err">{err}</p>}
      {b && (
        <>
          <p>พบ: งานเลขา <b>{b.tasks.length}</b> · นัดหมาย <b>{b.events.length}</b> · คู่มือ <b>{b.manuals.length}</b> · หน้างาน <b>{b.sites.length}</b> ({b.sites.map((s) => s.text).join(", ")})</p>
          <h3>นัดหมาย: ติ๊กเฉพาะงานเจ้านาย (ที่ไม่ติ๊กจะอยู่ใน To Do List ต่อ)</h3>
          <div className="pick-list">
            {b.events.slice().sort((x, y) => x.date.localeCompare(y.date)).map((e) => (
              <label key={e.id} className="radio"><input type="checkbox" checked={pick.has(e.id)} onChange={(ev) => setPick((s) => { const n = new Set(s); ev.target.checked ? n.add(e.id) : n.delete(e.id); return n; })} /> {thaiDate(e.date)} · {e.text} <span className="muted small">({e.kind})</span></label>
            ))}
          </div>
          <p className="muted small">รูปที่แนบไว้ในหน้างานของ To Do List ย้ายตามมาไม่ได้ (คนละระบบสิทธิ์) ถ้าต้องการ ให้แนบใหม่ในแท็บงานรับเหมา</p>
          <div className="actions">
            <button className="btn primary" disabled={busy} onClick={run}>{busy ? "กำลังย้าย…" : "➡️ ย้ายเข้าเว็บบัญชี"}</button>
            <button className="btn" disabled={!done} onClick={downloadClean}>⬇️ ดาวน์โหลดไฟล์ To Do List ฉบับตัดงานเจ้านายออก</button>
          </div>
          {done && <p className="ok-t">✅ ย้ายแล้ว: งานเลขา {done.nt} · นัดหมาย {done.ne} · คู่มือ {done.nm} · หน้างานใหม่ {done.np} · บันทึกหน้างาน {done.nl} (ที่มีอยู่แล้วไม่เพิ่มซ้ำ)</p>}
        </>
      )}
    </div>
  );
}
function once(name) {
  return new Promise((res) => { let off = () => {}; off = backend().watchCol(name, (l) => { res(l); setTimeout(() => off(), 0); }, () => res([])); });
}
