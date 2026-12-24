// บันทึกการหักหนี้พนักงาน (เก็บในโปรไฟล์พนักงาน ไม่ต้องสร้างใบสำคัญ/ไม่ต้องอนุมัติ)
import { backend } from "./backend.js";
import { seesAnn } from "../pages/Licence.jsx";

export const mirrorStaff = (u) => backend().put("acct_staff", u.uid, { userId: u.id, fullName: u.fullName, nick: u.nick, position: u.position, username: u.username, phone: u.phone, openingDebt: u.openingDebt || 0, openingDate: u.openingDate || "", openingNote: u.openingNote || "", repays: u.repays || [], ann: seesAnn(u) });

// changes: { [uid]: (oldRepays) => newRepays }
export async function updateRepays(users, saveUsers, extraAdmins, changes) {
  const list = users.map((u) => (changes[u.uid] ? { ...u, repays: changes[u.uid](u.repays || []) } : u));
  await saveUsers(list, extraAdmins);
  for (const uid of Object.keys(changes)) {
    const u = list.find((x) => x.uid === uid);
    if (u) await mirrorStaff(u);
  }
}
