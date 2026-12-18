import { useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { todayISO } from "../core/logic.js";
import { PROVINCES, LATE_DAYS, daysSince, lastVisitOf, visitState, visitText, openUrl, navUrl, routeUrl, lateReport } from "../core/places.js";

// มุมมอง "แผนที่งาน": แยกจังหวัด/อำเภอ เรียงตามที่ไม่ได้ไปนานสุด
export default function PlaceMap({ projects, byProject, onPick }) {
  const { toast } = useApp();
  const [prov, setProv] = useState("ระยอง");
  const [dist, setDist] = useState("");
  const [limit, setLimit] = useState(LATE_DAYS);
  const [chk, setChk] = useState({});
  const rows = useMemo(() => projects.filter((p) => p.active !== false).map((p) => {
    const last = lastVisitOf(p, byProject.get(p.id));
    return { p, last, days: daysSince(last) };
  }), [projects, byProject]);
  const inProv = rows.filter((r) => r.p.province === prov);
  const shown = inProv.filter((r) => !dist || r.p.district === dist).sort((a, b) => (b.days ?? 9999) - (a.days ?? 9999));
  const noPlace = rows.filter((r) => !PROVINCES[r.p.province]);
  const picked = shown.filter((r) => chk[r.p.id]).map((r) => r.p);
  const visitToday = (p) => { backend().put("site_projects", p.id, { ...p, lastVisit: todayISO() }); toast(`บันทึกว่าไป “${p.name}” วันนี้แล้ว`); };
  const copy = () => { navigator.clipboard && navigator.clipboard.writeText(lateReport(rows, limit)); toast("คัดลอกรายงานแล้ว"); };
  const Row = ({ r }) => {
    const st = visitState(r.days, limit);
    return (
      <li className={`pm-row v-${st}`}>
        <input type="checkbox" checked={!!chk[r.p.id]} onChange={(e) => setChk((c) => ({ ...c, [r.p.id]: e.target.checked }))} aria-label="เลือกเข้าเส้นทาง" />
        <div className="grow">
          <button className="link-btn" onClick={() => onPick(r.p.id)}><b>{r.p.name}</b></button>
          <div className="small muted">{[r.p.district, (r.p.kinds || []).join("+"), r.p.stage].filter(Boolean).join(" · ")}</div>
          {r.p.nextAppt && <div className="small">📅 นัด {r.p.nextAppt}{r.p.nextApptNote ? ` · ${r.p.nextApptNote}` : ""}</div>}
        </div>
        <span className={`pm-days d-${st}`}>{st === "bad" ? "⚠️ " : st === "warn" ? "⏰ " : ""}{visitText(r.days)}</span>
        <div className="inline">
          <a className="btn sm" href={openUrl(r.p)} target="_blank" rel="noreferrer">📍 แผนที่</a>
          <a className="btn sm" href={navUrl(r.p)} target="_blank" rel="noreferrer">🧭 นำทาง</a>
          <button className="btn sm" onClick={() => visitToday(r.p)} title="บันทึกว่าไปวันนี้">✔️ ไปแล้ว</button>
        </div>
      </li>
    );
  };
  return (
    <div className="pm">
      <div className="card">
        <div className="row-between wrap">
          <div className="seg">{Object.keys(PROVINCES).map((k) => <button key={k} className={prov === k ? "on" : ""} onClick={() => { setProv(k); setDist(""); }}>{k} ({rows.filter((r) => r.p.province === k).length})</button>)}</div>
          <label className="inline small">เตือนเมื่อเกิน <input type="number" min="1" style={{ width: "4.5em" }} value={limit} onChange={(e) => setLimit(Math.max(1, +e.target.value || 1))} /> วัน</label>
        </div>
        <div className="dist-grid">
          {PROVINCES[prov].map((d) => {
            const rs = inProv.filter((r) => r.p.district === d);
            const worst = rs.reduce((m, r) => Math.max(m, r.days ?? 9999), -1);
            const st = rs.length ? visitState(worst === 9999 ? null : worst, limit) : "empty";
            return <button key={d} className={`dist d-${st} ${dist === d ? "on" : ""}`} onClick={() => setDist(dist === d ? "" : d)}><span>{d}</span><b>{rs.length}</b></button>;
          })}
        </div>
        <div className="legend"><span><i style={{ background: "#2e9e6b" }} />ไปเร็ว ๆ นี้</span><span><i style={{ background: "#e0a526" }} />เกิน {limit} วัน</span><span><i style={{ background: "#d9534f" }} />เกิน {limit * 2} วัน/ยังไม่เคยไป</span></div>
      </div>
      <div className="card">
        <div className="row-between wrap"><h3 style={{ margin: 0 }}>{dist || prov} · {shown.length} หน้างาน (เรียงที่ไม่ได้ไปนานสุดก่อน)</h3>
          <div className="inline">
            <button className="btn sm" disabled={!picked.length} onClick={() => window.open(routeUrl(picked), "_blank")}>🗺️ เส้นทาง {picked.length || ""} จุด</button>
            <button className="btn primary sm" onClick={copy}>📋 คัดลอก “ไม่ได้ไปนาน”</button>
          </div></div>
        {shown.length === 0 ? <p className="muted">ยังไม่มีหน้างานที่ระบุ{dist ? "อำเภอนี้" : "จังหวัดนี้"} — ใส่จังหวัด/อำเภอได้ที่ ✏️ แก้ไขหน้างาน</p> : <ul className="pm-list">{shown.map((r) => <Row key={r.p.id} r={r} />)}</ul>}
      </div>
      {noPlace.length > 0 && <div className="card"><h3>ยังไม่ระบุจังหวัด ({noPlace.length})</h3><ul className="pm-list">{noPlace.sort((a, b) => (b.days ?? 9999) - (a.days ?? 9999)).map((r) => <Row key={r.p.id} r={r} />)}</ul></div>}
    </div>
  );
}
