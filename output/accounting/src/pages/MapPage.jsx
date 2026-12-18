import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { WORK_KINDS } from "../core/places.js";
import PlaceMap from "./PlaceMap.jsx";
import { ProjectForm, blankProject } from "./Site.jsx";

// แท็บ "แผนที่งาน": รวมงานลูกค้าทั้งเขียนแบบและรับเหมา (ข้อมูลชุดเดียวกับแท็บงานลูกค้า)
export default function MapPage() {
  const { go, toast } = useApp();
  const [editP, setEditP] = useState(null);
  const [projects, setProjects] = useState(null);
  const [logs, setLogs] = useState(null);
  const [err, setErr] = useState("");
  const [kind, setKind] = useState("");
  useEffect(() => {
    const be = backend(), fail = (e) => setErr((e && e.code) || String(e));
    const a = be.watchCol("site_projects", setProjects, fail), b = be.watchCol("site_logs", setLogs, fail);
    return () => { a(); b(); };
  }, []);
  const byProject = useMemo(() => { const m = new Map(); for (const l of logs || []) { if (!m.has(l.projectId)) m.set(l.projectId, []); m.get(l.projectId).push(l); } return m; }, [logs]);
  if (err) return <div className="card err">โหลดไม่ได้ ({err}){/permission/.test(err) && " · ต้องอัปเดต Firestore Rules จากหน้า 🪪 Licence"}</div>;
  if (!projects || !logs) return <div className="card muted">กำลังโหลด…</div>;
  const saveProject = async (p) => {
    if (!p.name.trim()) return toast("ใส่ชื่อลูกค้าก่อน");
    try { await backend().put("site_projects", p.id, { ...p, name: p.name.trim(), maxPerWeek: Number(p.maxPerWeek) || 0, ts: p.ts || Date.now() }); setEditP(null); toast("บันทึกแล้ว"); }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
  };
  const delProject = async (p) => {
    const ls = byProject.get(p.id) || [];
    if (!confirm(`ลบ "${p.name}" และบันทึกเข้าหน้างาน ${ls.length} รายการ ใช่ไหม? ลบแล้วกู้คืนไม่ได้`)) return;
    try { for (const l of ls) await backend().del("site_logs", l.id); await backend().del("site_projects", p.id); setEditP(null); toast("ลบแล้ว"); }
    catch (e) { toast("ลบไม่สำเร็จ: " + ((e && e.code) || e.message || e)); }
  };
  const shown = kind ? projects.filter((p) => (p.kinds || []).includes(kind)) : projects;
  return (
    <>
      <div className="card row-between wrap">
        <div className="seg">{[["", "ทั้งหมด"], ...WORK_KINDS.map((k) => [k, k])].map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <span className="muted small">เพิ่ม/แก้ไข/ลบลูกค้า และใส่ลิงก์แผนที่ของแต่ละคนได้ที่นี่เลย</span>
      </div>
      {editP && <ProjectForm p={editP} onSave={saveProject} onCancel={() => setEditP(null)} onDelete={projects.some((x) => x.id === editP.id) ? () => delProject(editP) : null} />}
      <PlaceMap projects={shown} byProject={byProject} onAdd={() => setEditP({ ...blankProject(), kinds: kind ? [kind] : [] })} onEdit={(p) => { setEditP({ ...blankProject(), ...p }); window.scrollTo({ top: 0, behavior: "smooth" }); }} onDelete={delProject} onPick={(id) => { localStorage.setItem("site-sel", id); go("site"); }} />
    </>
  );
}
