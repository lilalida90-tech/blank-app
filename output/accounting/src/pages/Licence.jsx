import { useState } from "react";
import { useApp } from "../App.jsx";
import { toEmail } from "../core/backend.js";
import { ROLES, uid } from "../core/logic.js";

const blank = (role) => ({ id: uid(), username: "", uid: "", fullName: "", nick: "", position: "", role, phone: "", sig: "" });

// รูปลายเซ็น: ย่อให้กว้างไม่เกิน 600px และทำพื้นขาวให้โปร่งใส จะได้วางทับเส้นเซ็นได้สวย
function loadSig(file, clearWhite) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 600 / img.width, 240 / img.height);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, c.width, c.height);
      if (clearWhite) {
        const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
        for (let i = 0; i < p.length; i += 4) {
          const v = (p[i] + p[i + 1] + p[i + 2]) / 3;
          if (v > 215) p[i + 3] = 0;
          else if (v > 160) p[i + 3] = Math.round(p[i + 3] * (215 - v) / 55);
        }
        g.putImageData(d, 0, 0);
      }
      URL.revokeObjectURL(u);
      res(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("เปิดรูปไม่ได้")); };
    img.src = u;
  });
}

export default function Licence() {
  const { users, saveUsers, cfg, me, toast, extraAdmins } = useApp();
  // UID ของบัญชีที่ใช้อยู่ตอนตั้งระบบ (บัญชีเว็บ To Do List เดิม) เก็บไว้เป็นผู้ดูแลด้วย จะได้เข้าเว็บ To Do List ได้ต่อ
  const [extra, setExtra] = useState(() => (extraAdmins.length ? extraAdmins : users.length ? [] : [me.uid].filter(Boolean)).join(", "));
  const extraList = extra.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  const [list, setList] = useState(() => {
    if (users.length) return JSON.parse(JSON.stringify(users));
    // ครั้งแรก: ตั้งต้นจากผู้จัดทำ/ผู้อนุมัติในข้อมูลกิจการ
    const a = { ...blank("admin"), fullName: cfg.biz.preparedBy || "" };
    const b = { ...blank("approver"), fullName: cfg.biz.approvedBy || "", position: "เจ้าของกิจการ", phone: cfg.biz.phone || "" };
    return [b, a];
  });
  const [clearWhite, setClearWhite] = useState(true);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(list) !== JSON.stringify(users) || extraList.join() !== extraAdmins.join();

  const set = (i, patch) => setList((l) => l.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  const pick = async (i, file) => {
    if (!file) return;
    try { set(i, { sig: await loadSig(file, clearWhite) }); } catch (e) { toast(e.message); }
  };

  const save = async () => {
    const out = list.map((u) => ({ ...u, username: u.username.trim().toLowerCase(), uid: u.uid.trim(), fullName: u.fullName.trim() })).filter((u) => u.username || u.fullName);
    if (!out.some((u) => u.role === "admin" && toEmail(u.username) === me.email)) {
      if (!confirm(`บัญชีที่ล็อกอินอยู่ตอนนี้ (${me.email}) ไม่มีชื่อในรายชื่อด้านบน หลังบันทึก บัญชีนี้จะเข้าเว็บบัญชีไม่ได้ ต้องล็อกอินใหม่ด้วยชื่อผู้ใช้ในรายชื่อ\n\nสร้างบัญชีใน Firebase และ Publish Rules ที่มี UID ใหม่แล้วใช่ไหม?`)) return;
    }
    setBusy(true);
    try { await saveUsers(out, extraList); setList(JSON.parse(JSON.stringify(out))); toast("บันทึก Licence แล้ว"); }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };

  const uidsOf = (r) => [...new Set([...list.filter((u) => u.role === r && u.uid.trim()).map((u) => u.uid.trim()), ...(r === "admin" ? extraList : [])])].map((x) => `"${x}"`);
  const admins = uidsOf("admin"), approvers = uidsOf("approver");
  const rules = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() { return request.auth != null && request.auth.uid in [${admins.join(", ") || '"ใส่_UID_ผู้ดูแล"'}]; }
    function isApprover() { return request.auth != null && request.auth.uid in [${approvers.join(", ") || '"ใส่_UID_ผู้อนุมัติ"'}]; }

    // ผู้ดูแลระบบ: อ่าน/เขียนได้ทุกอย่าง (รวมเว็บ To Do List)
    match /{document=**} {
      allow read, write: if isAdmin();
    }
    // ผู้อนุมัติ: อ่านบัญชีได้ และแก้ได้เฉพาะช่องอนุมัติ ของใบที่ผู้จัดทำอนุมัติแล้วเท่านั้น
    match /acct/{doc} {
      allow read: if isApprover();
    }
    // งานรับเหมา: ผู้อนุมัติอ่านและบันทึกได้
    match /site_projects/{id} {
      allow read, write: if isApprover();
    }
    match /site_logs/{id} {
      allow read, write: if isApprover();
    }
    match /site_photos/{id} {
      allow read, write: if isApprover();
    }
    match /acct_entries/{id} {
      allow read: if isApprover();
      allow update: if isApprover()
        && resource.data.status == "checked"
        && request.resource.data.status in ["approved", "rejected"]
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(["status", "appr2"]);
    }
  }
}`;

  return (
    <div className="settings">
      <div className="savebar noprint">
        <span className="muted">{dirty ? "มีการแก้ไขที่ยังไม่บันทึก" : "Licence เป็นปัจจุบัน"}</span>
        <button className="btn primary" disabled={!dirty || busy} onClick={save}>💾 บันทึก Licence</button>
      </div>

      <section className="card">
        <h2>🪪 Licence · ผู้ใช้งานระบบ</h2>
        <p className="muted small">ผู้ดูแลระบบ / ผู้จัดทำ: บันทึก แก้ไข อนุมัติคนแรก ตั้งค่า · ผู้อนุมัติ: ดูทุกอย่าง และอนุมัติจบ (แก้ไขรายการไม่ได้)</p>
        <label className="radio"><input type="checkbox" checked={clearWhite} onChange={(e) => setClearWhite(e.target.checked)} /> ทำพื้นหลังสีขาวของรูปลายเซ็นให้โปร่งใส</label>
        <div className="users">
          {list.map((u, i) => (
            <div className="user-card" key={u.id}>
              <div className="row-between">
                <h3>{u.nick ? `${u.nick} · ` : ""}{u.fullName || "ผู้ใช้ใหม่"} {(toEmail(u.username) === me.email || (u.uid && u.uid === me.uid)) && <span className="pill pill-ok">คุณ (บัญชีที่ล็อกอินอยู่)</span>}</h3>
                <button className="btn ghost sm" onClick={() => confirm("ลบผู้ใช้นี้?") && setList((l) => l.filter((_, j) => j !== i))}>🗑️ ลบ</button>
              </div>
              <div className="grid2">
                <label>ชื่อ-นามสกุล<input value={u.fullName} onChange={(e) => set(i, { fullName: e.target.value })} placeholder="เช่น นางสาว…" /></label>
                <label>ชื่อเล่น<input value={u.nick} onChange={(e) => set(i, { nick: e.target.value })} /></label>
                <label>ตำแหน่ง<input value={u.position} onChange={(e) => set(i, { position: e.target.value })} placeholder="เช่น เลขานุการ / เจ้าของกิจการ" /></label>
                <label>เบอร์โทรติดต่อ<input value={u.phone} onChange={(e) => set(i, { phone: e.target.value })} /></label>
                <label>ระดับสิทธิ์
                  <select value={u.role} onChange={(e) => set(i, { role: e.target.value })}>
                    {Object.entries(ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </label>
                {!list.some((x) => toEmail(x.username) === me.email || (x.uid && x.uid === me.uid)) && u.role === "admin" && (
                  <div className="hint link-me">
                    บัญชีที่ล็อกอินอยู่ (<b>{(me.email || "").split("@")[0]}</b>) ยังไม่ได้ผูกกับการ์ดไหน จึงยังใช้ลายเซ็นอนุมัติไม่ได้
                    <button className="btn sm" onClick={() => set(i, { username: (me.email || "").split("@")[0], uid: me.uid || "" })}>นี่คือฉัน: ผูกกับการ์ดนี้</button>
                  </div>
                )}
                <label>ชื่อผู้ใช้ (ใช้ล็อกอิน)<input value={u.username} onChange={(e) => set(i, { username: e.target.value })} autoCapitalize="none" placeholder="เช่น Datarone001" />
                  <span className="muted small">อีเมลใน Firebase: {u.username ? toEmail(u.username) : "-"}</span>
                </label>
                <label>User UID (จาก Firebase)<input value={u.uid} onChange={(e) => set(i, { uid: e.target.value })} placeholder="คัดลอกจาก Firebase > Authentication > Users" /></label>
                <div className="sig-edit">
                  <span className="lbl">ลายเซ็น</span>
                  <div className="sig-preview">{u.sig ? <img src={u.sig} alt="ลายเซ็น" /> : <span className="muted small">ยังไม่มีรูปลายเซ็น</span>}</div>
                  <div className="inline">
                    <label className="btn sm">📎 แนบรูปลายเซ็น<input type="file" accept="image/*" hidden onChange={(e) => { pick(i, e.target.files[0]); e.target.value = ""; }} /></label>
                    {u.sig && <button className="btn ghost sm" onClick={() => set(i, { sig: "" })}>ลบรูป</button>}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="inline wrap">
          <button className="btn ghost" onClick={() => setList((l) => [...l, blank("approver")])}>＋ เพิ่มผู้ใช้</button>
        </div>
        <p className="muted small">เคล็ดลับ: เซ็นบนกระดาษขาวด้วยปากกาสีน้ำเงินหรือดำ ถ่ายรูปให้ตรง แล้วครอปให้เหลือแค่ลายเซ็น</p>
      </section>

      <section className="card">
        <h2>🔐 ตั้งค่าสิทธิ์ใน Firebase (ทำครั้งเดียว)</h2>
        <ol className="steps">
          <li>เข้า Firebase Console &gt; Authentication &gt; Users &gt; <b>Add user</b> ใส่อีเมลตามช่อง “อีเมลใน Firebase” ของผู้อนุมัติ และตั้งรหัสผ่าน</li>
          <li>คัดลอก <b>User UID</b> ของแต่ละคนมาใส่ช่อง User UID ด้านบน แล้วกด <b>บันทึก Licence</b>{me.uid && <> (UID ของคุณคือ <code>{me.uid}</code>)</>}</li>
          <li>Firestore Database &gt; แท็บ <b>Rules</b> ลบของเดิม วางข้อความด้านล่าง แล้วกด <b>Publish</b></li>
        </ol>
        <label>UID เพิ่มเติมที่ให้สิทธิ์ผู้ดูแล <span className="muted small">(เช่น บัญชีเดิมของเว็บ To Do List เพื่อให้ยังเข้าเว็บ To Do List ได้ · คั่นด้วยจุลภาค)</span>
          <input value={extra} onChange={(e) => setExtra(e.target.value)} />
        </label>
        <textarea readOnly rows={14} value={rules} className="code" onFocus={(e) => e.target.select()} />
        <button className="btn" onClick={() => navigator.clipboard.writeText(rules).then(() => toast("คัดลอก Rules แล้ว"))}>📋 คัดลอก Rules</button>
        <p className="muted small">ผู้อนุมัติจะเห็นเฉพาะข้อมูลบัญชีและงานรับเหมา ไม่เห็นเว็บ To Do List · ในบัญชีแก้ไขรายการไม่ได้ อนุมัติได้อย่างเดียว · ในงานรับเหมาบันทึกได้</p>
      </section>
    </div>
  );
}
