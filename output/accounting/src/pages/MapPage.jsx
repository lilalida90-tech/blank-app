import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { WORK_KINDS } from "../core/places.js";
import PlaceMap from "./PlaceMap.jsx";

// แท็บ "แผนที่งาน": รวมงานลูกค้าทั้งเขียนแบบและรับเหมา (ข้อมูลชุดเดียวกับแท็บงานลูกค้า)
export default function MapPage() {
  const { go } = useApp();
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
  const shown = kind ? projects.filter((p) => (p.kinds || []).includes(kind)) : projects;
  return (
    <>
      <div className="card row-between wrap">
        <div className="seg">{[["", "ทั้งหมด"], ...WORK_KINDS.map((k) => [k, k])].map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <span className="muted small">ใส่จังหวัด/อำเภอ/ลิงก์แผนที่ที่แท็บ “งานลูกค้า” › ✏️ แก้ไขหน้างาน</span>
      </div>
      <PlaceMap projects={shown} byProject={byProject} onPick={(id) => { localStorage.setItem("site-sel", id); go("site"); }} />
    </>
  );
}
