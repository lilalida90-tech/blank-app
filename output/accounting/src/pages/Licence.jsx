import { useState } from "react";
import { useApp } from "../App.jsx";
import { toEmail, backend } from "../core/backend.js";
import { ROLES, uid } from "../core/logic.js";

export const seesAnn = (u) => (u.ann !== undefined ? !!u.ann : !/ฟรีแลนซ์|freelance/i.test(u.position || ""));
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
        // ความสว่างของพื้นกระดาษ: วัดจากขอบรูป (รูปถ่ายกระดาษมักเป็นสีเทา ไม่ใช่ขาวล้วน)
        const edge = [];
        for (let x = 0; x < c.width; x += 4) for (const y of [0, c.height - 1]) { const i = (y * c.width + x) * 4; edge.push((p[i] + p[i + 1] + p[i + 2]) / 3); }
        for (let y = 0; y < c.height; y += 4) for (const x of [0, c.width - 1]) { const i = (y * c.width + x) * 4; edge.push((p[i] + p[i + 1] + p[i + 2]) / 3); }
        edge.sort((a, b) => a - b);
        const bg = edge[Math.floor(edge.length / 2)] || 255;
        const hi = Math.min(bg - 18, 235), lo = hi - 55;
        for (let i = 0; i < p.length; i += 4) {
          const v = (p[i] + p[i + 1] + p[i + 2]) / 3;
          if (v > hi) p[i + 3] = 0;
          else if (v > lo) p[i + 3] = Math.round(p[i + 3] * (hi - v) / (hi - lo));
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
  const [extra, setExtra] = useState(() => extraAdmins.join(", "));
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
    try {
      await saveUsers(out, extraList);
      // พนักงาน: เก็บโปรไฟล์แยก (ไม่มีลายเซ็นของใคร) ให้พนักงานอ่านได้เฉพาะของตัวเอง
      const staffNow = out.filter((u) => u.role === "staff" && u.uid);
      for (const u of staffNow) await backend().put("acct_staff", u.uid, { userId: u.id, fullName: u.fullName, nick: u.nick, position: u.position, username: u.username, phone: u.phone, openingDebt: u.openingDebt || 0, openingDate: u.openingDate || "", openingNote: u.openingNote || "", repays: u.repays || [], ann: seesAnn(u) });
      for (const u of users) if (u.role === "staff" && u.uid && !staffNow.some((x) => x.uid === u.uid)) await backend().del("acct_staff", u.uid);
      setList(JSON.parse(JSON.stringify(out))); toast("บันทึก Licence แล้ว");
    }
    catch (e) { toast("บันทึกไม่สำเร็จ: " + ((e && e.code) || e)); }
    setBusy(false);
  };

  const uidsOf = (r) => [...new Set(list.filter((u) => u.role === r && u.uid.trim()).map((u) => u.uid.trim()))].map((x) => `"${x}"`);
  const admins = uidsOf("admin"), approvers = uidsOf("approver"), staffs = uidsOf("staff");
  const annStaff = list.filter((u) => u.role === "staff" && u.uid.trim() && seesAnn(u)).map((u) => `"${u.uid.trim()}"`);
  const todo = extraList.map((x) => `"${x}"`);
  // แยกสิทธิ์ 2 เว็บ: To Do List (app, photos) ใช้ได้เฉพาะบัญชี To Do List · บัญชี/งานรับเหมา ใช้ได้เฉพาะผู้ใช้ใน Licence
  const rules = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isTodo() { return request.auth != null && request.auth.uid in [${todo.join(", ") || '"ใส่_UID_บัญชี_To_Do_List"'}]; }
    function isAdmin() { return request.auth != null && request.auth.uid in [${admins.join(", ") || '"ใส่_UID_ผู้ดูแล"'}]; }
    function isApprover() { return request.auth != null && request.auth.uid in [${approvers.join(", ") || '"ใส่_UID_ผู้อนุมัติ"'}]; }
    function isStaff() { return request.auth != null && request.auth.uid in [${staffs.join(", ") || '"ไม่มีพนักงาน"'}]; }
    function isAnnStaff() { return request.auth != null && request.auth.uid in [${annStaff.join(", ") || '"ไม่มีพนักงาน"'}]; }

    // ===== เว็บ To Do List: เฉพาะบัญชี To Do List =====
    match /app/{doc=**} {
      allow read, write: if isTodo();
    }
    match /photos/{id} {
      allow read, write: if isTodo();
    }

    // ===== เว็บบัญชีรับ-จ่าย =====
    match /acct/{doc} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
    }
    // ผู้อนุมัติ: อ่านได้ และแก้ได้เฉพาะช่องอนุมัติ ของใบที่ผู้จัดทำอนุมัติแล้วเท่านั้น
    match /acct_entries/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
      allow read: if isStaff() && resource.data.ownerUid == request.auth.uid;
      allow update: if isApprover()
        && resource.data.status == "checked"
        && request.resource.data.status in ["approved", "rejected"]
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(["status", "appr2"]);
    }

    // ===== ประกาศ / วันหยุด: อานาและเจ้านายแก้ได้ พนักงานดูได้ =====
    match /ann_holidays/{id} {
      allow read, write: if isAdmin() || isApprover();
      allow read: if isAnnStaff();
    }
    match /ann_posts/{id} {
      allow read, write: if isAdmin() || isApprover();
      allow read: if isAnnStaff();
    }

    // ===== งานเลขา นัดหมาย คู่มือ: อานาและเจ้านาย =====
    match /sec_tasks/{id} {
      allow read, write: if isAdmin() || isApprover();
    }
    match /sec_events/{id} {
      allow read, write: if isAdmin() || isApprover();
    }
    match /sec_manuals/{id} {
      allow read, write: if isAdmin() || isApprover();
    }

    // ===== หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) =====
    match /acct_wht/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
    }
    // ===== เอกสารแนบ (สลิป ใบกำกับภาษี บิล) =====
    match /acct_files/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
    }
    match /acct_filedata/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
    }

    // ===== พนักงาน: ขอเบิก/ยืมเงิน เห็นเฉพาะของตัวเอง =====
    match /acct_staff/{uid} {
      allow read, write: if isAdmin();
      allow read: if request.auth != null && request.auth.uid == uid;
    }
    match /acct_requests/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
      allow read: if isStaff() && resource.data.uid == request.auth.uid;
      allow create: if isStaff() && request.resource.data.uid == request.auth.uid && request.resource.data.status == "submitted";
      allow delete: if isStaff() && resource.data.uid == request.auth.uid && resource.data.status == "submitted";
    }

    // ===== งานรับเหมา: ทั้งผู้ดูแลและผู้อนุมัติ =====
    match /site_projects/{id} {
      allow read, write: if isAdmin() || isApprover();
    }
    match /site_logs/{id} {
      allow read, write: if isAdmin() || isApprover();
    }
    match /site_photos/{id} {
      allow read, write: if isAdmin() || isApprover();
    }
    match /store_items/{id} {
      allow read, write: if isAdmin() || isApprover();
    }

    // ===== เงินเดือน: อานาแก้ได้ เจ้านายดูได้ =====
    match /pay_emps/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
    }
    match /pay_runs/{id} {
      allow read, write: if isAdmin();
      allow read: if isApprover();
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
        <p className="muted small">ผู้ดูแลระบบ / ผู้จัดทำ: บันทึก แก้ไข อนุมัติคนแรก ตั้งค่า · ผู้อนุมัติ: ดูทุกอย่าง และอนุมัติจบ (แก้ไขรายการไม่ได้) · พนักงาน: ขอเบิกเงินทดรอง/ยืมเงิน และดูยอดค้างของตัวเองเท่านั้น (ไม่เห็นบัญชี)</p>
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
                  {u.role === "staff" && <span className="radio small"><input type="checkbox" checked={seesAnn(u)} onChange={(e) => set(i, { ann: e.target.checked })} /> เห็นหน้าประกาศและวันหยุด</span>}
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
          <button className="btn ghost" onClick={() => setList((l) => [...l, { ...blank("staff"), position: "พนักงานเขียนแบบ" }])}>＋ เพิ่มพนักงาน</button>
          <button className="btn ghost" onClick={() => setList((l) => [...l, blank("approver")])}>＋ เพิ่มผู้อนุมัติ</button>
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
        <label>UID ของบัญชีเว็บ To Do List <span className="muted small">(บัญชีนี้เข้าได้เฉพาะเว็บ To Do List · ผู้ใช้ใน Licence เข้าได้เฉพาะเว็บบัญชี · คั่นด้วยจุลภาคถ้ามีหลายบัญชี)</span>
          <input value={extra} onChange={(e) => setExtra(e.target.value)} />
        </label>
        <textarea readOnly rows={14} value={rules} className="code" onFocus={(e) => e.target.select()} />
        <button className="btn" onClick={() => navigator.clipboard.writeText(rules).then(() => toast("คัดลอก Rules แล้ว"))}>📋 คัดลอก Rules</button>
        <p className="muted small">สองเว็บแยกสิทธิ์กัน: บัญชี To Do List ไม่เห็นข้อมูลบัญชี และผู้ใช้ใน Licence ไม่เห็นเว็บ To Do List · ในบัญชีแก้ไขรายการไม่ได้ อนุมัติได้อย่างเดียว · ในงานรับเหมาบันทึกได้</p>
      </section>
    </div>
  );
}
