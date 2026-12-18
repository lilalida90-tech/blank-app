import { useEffect, useMemo, useState } from "react";
import { useApp } from "../App.jsx";
import { backend } from "../core/backend.js";
import { uid } from "../core/logic.js";
import { shrinkPhoto } from "../core/site.js";
import { SUPPLY_CATS, ASSET_CATS, SEED, isLow, depreciation, shopList } from "../core/store.js";

const C = "store_items";
const fmt = (n) => Number(n).toLocaleString("th-TH", { maximumFractionDigits: 0 });

export default function Store() {
  const { toast } = useApp();
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("supply");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const [big, setBig] = useState("");
  useEffect(() => backend().watchCol(C, setItems, (e) => setErr((e && e.code) || String(e))), []);
  const list = useMemo(() => (items || []).filter((i) => i.kind === tab && (!q || [i.name, i.cat, i.compat, i.note, i.model].some((v) => String(v || "").toLowerCase().includes(q.toLowerCase())))).sort((a, b) => (a.cat || "").localeCompare(b.cat || "", "th") || (a.name || "").localeCompare(b.name || "", "th")), [items, tab, q]);
  if (err) return <div className="card err">โหลดคลังไม่ได้ ({err}){/permission/.test(err) && " · ต้องเพิ่มกฎ store_items ใน Firestore Rules จากหน้า 🪪 Licence แล้วกด Publish"}</div>;
  if (!items) return <div className="card muted">กำลังโหลด…</div>;
  const low = items.filter(isLow);
  const seed = async () => {
    if (!confirm(`ใส่รายการเริ่มต้น ${SEED.length} รายการ (ไม่ซ้ำกับที่มีอยู่)?`)) return;
    const have = new Set(items.map((i) => i.name));
    await backend().putMany(C, SEED.filter((s) => !have.has(s.name)).map((s, i) => ({ id: "i" + uid() + i, ...s, ts: Date.now() + i })));
    toast("ใส่รายการเริ่มต้นแล้ว");
  };
  const bump = (it, d) => backend().put(C, it.id, { ...it, qty: Math.max(0, (Number(it.qty) || 0) + d) });
  const save = async (it) => {
    if (!it.name.trim()) return toast("ใส่ชื่อก่อน");
    const { id, ...rest } = it;
    await backend().put(C, id, { ...rest, name: it.name.trim(), ts: it.ts || Date.now() });
    setEdit(null); toast("บันทึกแล้ว");
  };
  const del = async (it) => { if (confirm(`ลบ “${it.name}”?`)) { await backend().del(C, it.id); setEdit(null); } };
  const dep = items.filter((i) => i.kind === "asset").map((i) => depreciation(i)).filter(Boolean);

  return (
    <>
      <div className="card">
        <div className="row-between wrap">
          <div className="seg">{[["supply", "📦 วัสดุสิ้นเปลือง"], ["asset", "🛠️ ทรัพย์สิน/เครื่องมือ"]].map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l} ({items.filter((i) => i.kind === k).length})</button>)}</div>
          <div className="inline wrap">
            <input type="search" placeholder="🔍 ค้นหา (พิมพ์ชื่อรุ่นเครื่องปริ้นเพื่อหาหมึกได้)" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn primary" onClick={() => setEdit({ id: "i" + uid(), kind: tab, cat: "", name: "", qty: tab === "asset" ? 1 : "", unit: "", min: "", photos: [], note: "" })}>＋ เพิ่ม</button>
          </div>
        </div>
        {items.length === 0 && <p className="muted">ยังว่างอยู่ — <button className="btn sm" onClick={seed}>ใส่รายการเริ่มต้น</button> (ชื่อ/จำนวนตามที่แจ้ง ส่วนรูปแนบเองได้)</p>}
      </div>

      {tab === "supply" && low.length > 0 && (
        <div className="card low-box"><b>⚠️ ใกล้หมด {low.length} รายการ</b>
          <ul className="small">{low.map((i) => <li key={i.id}>{i.name} — เหลือ {i.qty} {i.unit}</li>)}</ul>
          <button className="btn sm" onClick={() => { navigator.clipboard && navigator.clipboard.writeText(shopList(items)); toast("คัดลอกรายการซื้อแล้ว"); }}>📋 คัดลอกรายการที่ต้องซื้อ</button></div>
      )}
      {tab === "asset" && dep.length > 0 && <div className="card small muted">ค่าเสื่อมเส้นตรงรวมต่อปี (เฉพาะที่กรอกราคา+อายุ): <b>{fmt(dep.reduce((a, d) => a + d.perYear, 0))}</b> บาท · เป็นตัวเลขประกอบการคิดเท่านั้น ควรตรวจกับนักบัญชี</div>}

      {edit && <ItemForm it={edit} onSave={save} onCancel={() => setEdit(null)} onDelete={items.some((x) => x.id === edit.id) ? () => del(edit) : null} />}

      <div className="store-grid">
        {list.length === 0 && items.length > 0 && <div className="card muted">ไม่พบรายการ</div>}
        {list.map((it) => {
          const d = it.kind === "asset" ? depreciation(it) : null;
          return (
            <div key={it.id} className={`card store-card ${isLow(it) ? "low" : ""}`}>
              <div className="st-ph">{(it.photos || [])[0] ? <button className="ph" onClick={() => setBig(it.photos[0])}><img src={it.photos[0]} alt={it.name} /></button> : <span className="muted small">ยังไม่มีรูป</span>}</div>
              <div className="grow">
                <div className="muted small">{it.cat}</div>
                <b>{it.name}</b> {it.flag && <span className="pill pill-warn">{it.flag}</span>}
                {it.compat && <div className="small">🖨️ {it.compat}</div>}
                {it.note && <div className="small muted">{it.note}</div>}
                {d && <div className="small">ค่าเสื่อมสะสม {fmt(d.acc)} · มูลค่าตามบัญชี {fmt(d.book)} บาท</div>}
              </div>
              <div className="st-qty">
                {it.kind === "supply" ? <>
                  <button className="btn sm" onClick={() => bump(it, -1)} aria-label="ลด">−</button>
                  <b className={isLow(it) ? "err-t" : ""}>{it.qty === "" ? "?" : it.qty}</b>
                  <button className="btn sm" onClick={() => bump(it, 1)} aria-label="เพิ่ม">＋</button>
                  <span className="small">{it.unit}</span></> : <span className="small">{it.qty} {it.unit}</span>}
                <button className="btn ghost sm" onClick={() => setEdit({ photos: [], ...it })}>✏️</button>
              </div>
            </div>
          );
        })}
      </div>
      {big && <div className="lightbox" onClick={() => setBig("")} role="dialog"><img src={big} alt="" /></div>}
    </>
  );
}

function ItemForm({ it, onSave, onCancel, onDelete }) {
  const [f, setF] = useState(it);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const asset = f.kind === "asset";
  const addPhotos = async (files) => {
    setBusy(true);
    const ps = [...(f.photos || [])];
    for (const x of files) if (ps.length < 3) ps.push(await shrinkPhoto(x, 800, 0.7));
    set("photos", ps); setBusy(false);
  };
  return (
    <div className="card">
      <h3>{onDelete ? "แก้ไขรายการ" : "เพิ่มรายการ"} · {asset ? "ทรัพย์สิน/เครื่องมือ" : "วัสดุสิ้นเปลือง"}</h3>
      <div className="grid2">
        <label className="span2">ชื่อ<input value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus /></label>
        <label>หมวด<input list="dl-cat" value={f.cat || ""} onChange={(e) => set("cat", e.target.value)} /></label>
        <datalist id="dl-cat">{(asset ? ASSET_CATS : SUPPLY_CATS).map((c) => <option key={c} value={c} />)}</datalist>
        <label>จำนวน<input inputMode="decimal" value={f.qty} onChange={(e) => set("qty", e.target.value)} /></label>
        <label>หน่วย<input value={f.unit || ""} onChange={(e) => set("unit", e.target.value)} placeholder="รีม / ด้าม / กล่อง" /></label>
        {!asset && <label>เตือนเมื่อเหลือ ≤<input inputMode="decimal" value={f.min ?? ""} onChange={(e) => set("min", e.target.value)} /></label>}
        <label className="span2">ใช้กับรุ่นเครื่อง / รหัสหมึก<input value={f.compat || ""} onChange={(e) => set("compat", e.target.value)} placeholder="เช่น Brother T500W, T510W" /></label>
        <label className="span2">หมายเหตุ<input value={f.note || ""} onChange={(e) => set("note", e.target.value)} /></label>
        {asset && <>
          <label>วันที่ซื้อ<input type="date" value={f.buyDate || ""} onChange={(e) => set("buyDate", e.target.value)} /></label>
          <label>ราคาซื้อ (บาท)<input inputMode="decimal" value={f.cost || ""} onChange={(e) => set("cost", e.target.value)} /></label>
          <label>อายุใช้งาน (ปี)<input inputMode="decimal" value={f.life || ""} onChange={(e) => set("life", e.target.value)} /></label>
          <label>ราคาซาก (บาท)<input inputMode="decimal" value={f.residual || ""} onChange={(e) => set("residual", e.target.value)} placeholder="0" /></label>
        </>}
      </div>
      <div className="photos">{(f.photos || []).map((d, i) => <figure key={i}><img src={d} alt="" /><button className="btn ghost sm" onClick={() => set("photos", f.photos.filter((_, j) => j !== i))}>ลบ</button></figure>)}</div>
      <div className="actions">
        <label className="btn sm">📷 แนบรูป ({(f.photos || []).length}/3)<input type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos([...e.target.files]); e.target.value = ""; }} /></label>
        <button className="btn primary" disabled={busy} onClick={() => onSave(f)}>💾 บันทึก</button>
        <button className="btn" onClick={onCancel}>ยกเลิก</button>
        {onDelete && <button className="btn ghost" onClick={onDelete}>🗑️ ลบ</button>}
      </div>
    </div>
  );
}
