import { useEffect, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { uid, todayISO, thaiDateLong, thaiDate } from "../core/logic.js";
import { shrinkPhoto } from "../core/site.js";
import { HOL, POST, PRESET_2570, dayCount, monthName, dateRange, dayRange } from "../core/announce.js";

export default function Announce() {
  const { role } = useApp();
  const [tab, setTab] = useState("hol");
  const [years, setYears] = useState(null);
  const [posts, setPosts] = useState(null);
  useEffect(() => {
    const be = backend();
    const a = be.watchCol(HOL, setYears, () => setYears([])), b = be.watchCol(POST, setPosts, () => setPosts([]));
    return () => { a(); b(); };
  }, []);
  if (!years || !posts) return <div className="card muted">กำลังโหลด…</div>;
  const canEdit = role === "admin" || role === "approver";
  return (
    <div>
      <div className="card filters noprint">
        <div className="seg">
          <button className={tab === "hol" ? "on" : ""} onClick={() => setTab("hol")}>📅 วันหยุดประจำปี</button>
          <button className={tab === "post" ? "on" : ""} onClick={() => setTab("post")}>📢 ประกาศทั่วไป ({posts.length})</button>
        </div>
        <span className="muted small">พนักงานทุกคนเห็นประกาศและวันหยุดในหน้าของตัวเอง</span>
      </div>
      {tab === "hol" ? <Holidays years={years} canEdit={canEdit} /> : <Posts posts={posts} canEdit={canEdit} />}
    </div>
  );
}

// ---------- วันหยุดประจำปี ----------
function Holidays({ years, canEdit }) {
  const { users, toast } = useApp();
  const sorted = years.slice().sort((a, b) => b.year - a.year);
  const [yid, setYid] = useState(() => (sorted[0] ? sorted[0].id : ""));
  const [edit, setEdit] = useState(null);
  const cur = years.find((y) => y.id === yid) || sorted[0];
  const boss = users.find((u) => u.role === "approver") || {};

  const create = async (preset) => {
    const year = preset ? preset.year : +prompt("ปี พ.ศ.", String(new Date().getFullYear() + 544));
    if (!year) return;
    const id = "y" + year;
    if (years.some((y) => y.id === id)) { setYid(id); return toast(`มีปี ${year} อยู่แล้ว`); }
    const doc = { year, items: preset ? preset.items : [], notes: preset ? preset.notes : [], issueDate: todayISO(), signer: boss.fullName || "", useSig: false };
    await backend().put(HOL, id, doc); setYid(id); setEdit({ id, ...doc });
  };
  const save = async () => {
    const { id, ...rest } = edit;
    rest.items = rest.items.filter((h) => h.name.trim() && h.from).map((h) => ({ ...h, to: h.to && h.to >= h.from ? h.to : h.from })).sort((a, b) => a.from.localeCompare(b.from));
    rest.notes = (rest.notesText || "").split("\n").map((s) => s.trim()).filter(Boolean); delete rest.notesText;
    await backend().put(HOL, id, rest); setEdit(null); toast("บันทึกวันหยุดแล้ว");
  };
  const total = (y) => (y.items || []).reduce((s, h) => s + dayCount(h), 0);

  return (
    <>
      <div className="card filters noprint">
        {sorted.length > 0 && <select value={cur ? cur.id : ""} onChange={(e) => setYid(e.target.value)}>{sorted.map((y) => <option key={y.id} value={y.id}>ปี {y.year}</option>)}</select>}
        {canEdit && !years.some((y) => y.id === "y2570") && <button className="btn primary sm" onClick={() => create(PRESET_2570)}>＋ ใส่วันหยุดปี 2570 (ตามตารางบริษัท)</button>}
        {canEdit && <button className="btn sm" onClick={() => create(null)}>＋ ปีใหม่</button>}
        {cur && canEdit && !edit && <button className="btn ghost sm" onClick={() => setEdit({ id: cur.id, ...cur, items: (cur.items || []).map((h) => ({ ...h })), notesText: (cur.notes || []).join("\n") })}>✏️ แก้ไข</button>}
        {cur && <button className="btn primary sm" onClick={() => window.print()}>🖨️ พิมพ์ประกาศ</button>}
      </div>

      {edit && (
        <div className="card noprint">
          <h3>แก้ไขวันหยุดปี {edit.year}</h3>
          <div className="table-wrap">
            <table className="tbl edit">
              <thead><tr><th>วันสำคัญ</th><th>ตั้งแต่</th><th>ถึง</th><th>จำนวน</th><th>หมายเหตุ</th><th /></tr></thead>
              <tbody>
                {edit.items.map((h, i) => (
                  <tr key={i}>
                    <td><input value={h.name} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} /></td>
                    <td><input type="date" value={h.from} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)) })} /></td>
                    <td><input type="date" value={h.to} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)) })} /></td>
                    <td className="num">{dayCount(h)} วัน</td>
                    <td><input value={h.note} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) })} /></td>
                    <td><button className="btn ghost sm" onClick={() => setEdit({ ...edit, items: edit.items.filter((_, j) => j !== i) })}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn ghost sm" onClick={() => setEdit({ ...edit, items: [...edit.items, { name: "", from: "", to: "", note: "" }] })}>＋ เพิ่มวันหยุด</button>
          <div className="grid3">
            <label className="span3">ข้อความท้ายประกาศ (บรรทัดละข้อ)<textarea rows={3} value={edit.notesText} onChange={(e) => setEdit({ ...edit, notesText: e.target.value })} /></label>
            <label>ประกาศ ณ วันที่<input type="date" value={edit.issueDate} onChange={(e) => setEdit({ ...edit, issueDate: e.target.value })} /></label>
            <label>ผู้ลงนาม<input value={edit.signer} onChange={(e) => setEdit({ ...edit, signer: e.target.value })} /></label>
            <label className="radio"><input type="checkbox" checked={!!edit.useSig} onChange={(e) => setEdit({ ...edit, useSig: e.target.checked })} /> ใส่รูปลายเซ็นผู้ลงนาม</label>
          </div>
          <div className="actions"><button className="btn primary" onClick={save}>💾 บันทึก</button><button className="btn" onClick={() => setEdit(null)}>ยกเลิก</button></div>
        </div>
      )}

      {!cur ? <div className="card muted">ยังไม่มีวันหยุด{canEdit && " · กด “ใส่วันหยุดปี 2570”"}</div> : <HolidayPaper y={cur} total={total(cur)} users={users} />}
    </>
  );
}

export function HolidayPaper({ y, total, users }) {
  const { cfg } = useApp();
  const signer = users.find((u) => u.fullName && u.fullName === y.signer);
  return (
    <article className="paper notice">
      <header className="notice-head">
        <img src="./logo.png" alt="Data Design Team" />
        <div><div className="notice-org">{cfg.biz.name || "Data Design Team"}</div><div className="muted small">{cfg.biz.address}</div></div>
        <span className="notice-tag">ประกาศ</span>
      </header>
      <div className="notice-title">
        <h1><span className="accent">วันหยุดประจำปี</span> {y.year}</h1>
        <div className="notice-badge">รวมวันหยุดทั้งปี <b>{total}</b> วัน</div>
      </div>
      <table className="notice-tbl">
        <thead><tr><th>เดือน</th><th>วันสำคัญ</th><th>วันที่</th><th>วัน</th><th className="c">จำนวนวัน</th><th>หมายเหตุ</th></tr></thead>
        <tbody>
          {(y.items || []).map((h, i) => (
            <tr key={i}><td>{monthName(h)}</td><td><b>{h.name}</b></td><td>{dateRange(h)}</td><td>{dayRange(h)}</td><td className="c">{dayCount(h)} วัน</td><td>{h.note && <span className="notice-note">{h.note}</span>}</td></tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={4}>รวมวันหยุดของปี {y.year} ทั้งหมด</td><td className="c">{total} วัน</td><td /></tr></tfoot>
      </table>
      {(y.notes || []).length > 0 && <ul className="notice-notes">{y.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      <div className="notice-sign">
        <div>ประกาศ ณ วันที่ {thaiDateLong(y.issueDate)}</div>
        <div className="sig-area">{y.useSig && signer && signer.sig && <img src={signer.sig} alt="ลายเซ็น" />}</div>
        <div>( {y.signer || "................................"} )</div>
        <div className="muted small">{signer && signer.position ? signer.position : "ผู้มีอำนาจลงนาม"}</div>
      </div>
    </article>
  );
}

// ---------- ประกาศทั่วไป ----------
const blankPost = () => ({ title: "", subtitle: "", body: "", date: todayISO(), time: "", place: "", image: "", pinned: true, issueDate: todayISO() });
function Posts({ posts, canEdit }) {
  const { toast, me } = useApp();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState("");
  const list = posts.slice().sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || ""));
  const cur = posts.find((p) => p.id === view);
  const save = async () => {
    if (!edit.title.trim()) return toast("ใส่หัวข้อประกาศ");
    const { id, ...rest } = edit;
    const pid = id || "p" + uid();
    await backend().put(POST, pid, { ...rest, title: rest.title.trim(), by: me.fullName || me.nick || "", ts: rest.ts || Date.now() });
    setEdit(null); setView(pid); toast("บันทึกประกาศแล้ว");
  };
  const del = async (p) => { if (confirm(`ลบประกาศ “${p.title}”?`)) { await backend().del(POST, p.id); setView(""); } };

  if (edit) return (
    <div className="card noprint">
      <h3>{edit.id ? "แก้ไขประกาศ" : "สร้างประกาศ"}</h3>
      <div className="grid2">
        <label className="span2">หัวข้อ<input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="เช่น กิจกรรมจับฉลากปีใหม่" /></label>
        <label className="span2">หัวข้อรอง (ถ้ามี)<input value={edit.subtitle} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} placeholder="เช่น New Year Lucky Draw Party" /></label>
        <label className="span2">รายละเอียด (บรรทัดละข้อ)<textarea rows={5} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder={"มาร่วมสนุกกับเกมและลุ้นของรางวัลใหญ่\nอย่าลืมนำของขวัญมูลค่า 500 บาท มาแลกเปลี่ยนกัน"} /></label>
        <label>วันที่จัด<input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
        <label>เวลา<input value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} placeholder="เช่น 17:00 – 21:00" /></label>
        <label>สถานที่<input value={edit.place} onChange={(e) => setEdit({ ...edit, place: e.target.value })} placeholder="เช่น ออฟฟิศ" /></label>
        <label>วันที่ประกาศ<input type="date" value={edit.issueDate} onChange={(e) => setEdit({ ...edit, issueDate: e.target.value })} /></label>
      </div>
      <div className="inline wrap">
        <label className="btn sm">🖼️ แนบรูปประกอบ<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) setEdit({ ...edit, image: await shrinkPhoto(f, 1400, 0.75) }); }} /></label>
        {edit.image && <><img src={edit.image} alt="" className="bill-prev" /><button className="btn ghost sm" onClick={() => setEdit({ ...edit, image: "" })}>ลบรูป</button></>}
        <label className="radio"><input type="checkbox" checked={!!edit.pinned} onChange={(e) => setEdit({ ...edit, pinned: e.target.checked })} /> แสดงให้พนักงานเห็น</label>
      </div>
      <div className="actions"><button className="btn primary" onClick={save}>💾 บันทึก</button><button className="btn" onClick={() => setEdit(null)}>ยกเลิก</button></div>
    </div>
  );

  if (cur) return (
    <>
      <div className="card filters noprint">
        <button className="btn ghost" onClick={() => setView("")}>◀ กลับ</button>
        {canEdit && <button className="btn ghost" onClick={() => setEdit({ ...blankPost(), ...cur })}>✏️ แก้ไข</button>}
        {canEdit && <button className="btn ghost" onClick={() => del(cur)}>🗑️ ลบ</button>}
        <button className="btn primary" onClick={() => window.print()}>🖨️ พิมพ์โปสเตอร์</button>
      </div>
      <PostPaper p={cur} />
    </>
  );

  return (
    <>
      {canEdit && <div className="card filters"><button className="btn primary" onClick={() => setEdit(blankPost())}>＋ สร้างประกาศ</button></div>}
      <div className="post-grid">
        {list.length === 0 && <div className="card muted">ยังไม่มีประกาศ</div>}
        {list.map((p) => (
          <button key={p.id} className="card post-card" onClick={() => setView(p.id)}>
            {p.image ? <img src={p.image} alt="" /> : <div className="post-ph">📢</div>}
            <div><b>{p.title}</b><div className="muted small">{p.date && `${thaiDate(p.date)} · `}{p.place}{!p.pinned && " · ซ่อนจากพนักงาน"}</div></div>
          </button>
        ))}
      </div>
    </>
  );
}

export function PostPaper({ p }) {
  const { cfg } = useApp();
  const lines = String(p.body || "").split("\n").map((s) => s.trim()).filter(Boolean);
  return (
    <article className="paper poster">
      <header className="notice-head"><img src="./logo.png" alt="Data Design Team" /><div className="notice-org">{cfg.biz.name || "Data Design Team"}</div><span className="notice-tag">ประกาศ</span></header>
      {p.image && <img className="poster-img" src={p.image} alt="" />}
      <h1 className="poster-title"><span className="accent">{p.title}</span></h1>
      {p.subtitle && <div className="poster-sub">{p.subtitle}</div>}
      {lines.length > 0 && <ul className="poster-lines">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      <div className="poster-info">
        {p.place && <div>📍 {p.place}</div>}
        {p.time && <div>🕔 เวลา {p.time}</div>}
        {p.date && <div>📅 {thaiDateLong(p.date)}</div>}
      </div>
      <div className="poster-foot muted small">ประกาศ ณ วันที่ {thaiDateLong(p.issueDate || p.date)}</div>
    </article>
  );
}
