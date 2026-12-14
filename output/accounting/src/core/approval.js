// ขั้นตอนอนุมัติ: Wait → ผู้จัดทำอนุมัติ (checked) → ผู้อนุมัติอนุมัติจบ (approved) หรือส่งกลับ (rejected)
// ทุกบรรทัดของใบเดียวกันเก็บสถานะเหมือนกัน
const now = () => new Date().toISOString();
const sign = (me) => ({ id: me.id || "", uid: me.uid || "", name: me.fullName || me.nick || me.email || "", at: now() });

function linesOf(entries, docNo) { return entries.filter((e) => e.docNo === docNo); }
function strip(e, keys) { const o = { ...e }; keys.forEach((k) => delete o[k]); return o; }

export const canSign = (me) => !!(me && me.sig);

export function approveFirst(entries, docNo, me) {
  return linesOf(entries, docNo).map((e) => ({ ...strip(e, ["appr2"]), status: "checked", appr1: sign(me) }));
}
// ผู้อนุมัติแก้ได้เฉพาะ status กับ appr2 (Firestore Rules บังคับไว้)
export function approveFinal(entries, docNo, me) {
  return linesOf(entries, docNo).map((e) => ({ ...e, status: "approved", appr2: sign(me) }));
}
export function rejectDoc(entries, docNo, me, note) {
  return linesOf(entries, docNo).map((e) => ({ ...e, status: "rejected", appr2: { ...sign(me), rejected: true, note: note || "" } }));
}
// เจ้านายเซ็นบนกระดาษแล้ว: ผู้จัดทำปิดใบเองได้
export function paperSigned(entries, docNo, me, approverName) {
  return linesOf(entries, docNo).map((e) => ({ ...e, status: "approved", appr2: { id: "", uid: "", name: approverName || "", at: now(), paper: true, by: me.fullName || me.nick || "" } }));
}
export function resetToWait(entries, docNo) {
  return linesOf(entries, docNo).map((e) => ({ ...strip(e, ["appr1", "appr2"]), status: "wait" }));
}

export function approveLink(docNo) {
  return location.origin + location.pathname + "#approve/" + encodeURIComponent(docNo);
}
