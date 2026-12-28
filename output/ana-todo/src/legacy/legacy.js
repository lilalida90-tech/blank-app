// ระบบหมวดเดิมของเว็บ To Do List ย้ายมาเกือบทั้งหมด (สร้าง HTML แล้วดักคลิกในกล่อง data-legacy และ #modal)
import { T } from "../lib/i18n.js";
import { STUDIO, readStudio, mergeStudio } from "../lib/novel.js";
import { S, KEYS, norm, save, vDate, bus, toast, getCap, blobUrl } from "../lib/store.js";
import { $, MON, MONL, DAYS, DS, z, ymd, pd, addD, today, daysTo, thD, thL, uid, esc, num, clone, pill, line, empty, okUrl, navigate, yr } from "../lib/util.js";
import { onLang, text } from "../lib/i18n.js";
import { scrollToEl } from "../lib/scroll.js";

export { MON, DS, ymd };

// ---------- นิยามรายการ ----------
export const PRI = ["ปกติ", "ด่วน", "ด่วนมาก"];
export const F = {
  todo: { t: "To-do", done: "เสร็จสิ้น", due: "date", f: [["text", "งาน", "text", 1], ["date", "วันที่ทำ / ครบกำหนด", "date"], ["time", "เวลา", "time"], ["priority", "ความด่วน", "select", 0, PRI], ["cat", "หมวด", "select", 0, ["ทั่วไป", "งานเลขา", "ร้านน้ำ", "คอมมิชชั่น", "บ้าน", "สุขภาพ", "พัฒนาสกิล"]], ["status", "สถานะ", "select", 0, ["ยังไม่เริ่ม", "กำลังทำ", "เลื่อน", "เสร็จสิ้น", "ยกเลิก"]], ["note", "โน้ต", "area"]] },
  secretary: { t: "งานเลขา", done: "เสร็จแล้ว", due: "due", f: [["text", "งานที่ได้รับ", "text", 1], ["from", "สั่งโดย", "text"], ["via", "สั่งทาง", "select", 0, ["LINE", "สมุดสั่งงาน", "บอกปากเปล่า", "โทร", "อีเมล", "อื่นๆ"]], ["priority", "ความด่วน", "select", 0, PRI], ["status", "สถานะ", "select", 0, ["ยังไม่เริ่ม", "กำลังทำ", "รอคนอื่น", "เลื่อน", "เสร็จแล้ว", "ยกเลิก"]], ["date", "วันที่ได้รับ", "date"], ["due", "กำหนดส่ง", "date"], ["problem", "ปัญหาที่ต้องแก้", "area"], ["fix", "วิธีแก้ / ทำไปแล้ว", "area"], ["note", "โน้ต", "area"]] },
  projects: { t: "โปรเจกต์", done: "เสร็จแล้ว", due: "due", subs: "งานย่อย", f: [["text", "ชื่อโปรเจกต์", "text", 1], ["status", "สถานะ", "select", 0, ["กำลังทำ", "วางแผน", "รอคนอื่น", "พักไว้", "เสร็จแล้ว"]], ["due", "กำหนดเสร็จ", "date"], ["note", "โน้ต", "area"]] },
  content: { t: "คอนเทนต์", done: "โพสต์แล้ว", due: "date", f: [["text", "ไอเดีย / ชื่อคลิป", "text", 1], ["platform", "แพลตฟอร์ม", "select", 0, ["TikTok", "YouTube", "Facebook", "Instagram", "X", "อื่นๆ"]], ["status", "สถานะ", "select", 0, ["ไอเดีย", "เขียนสคริปต์", "ถ่าย/วาด", "ตัดต่อ", "พร้อมลง", "โพสต์แล้ว"]], ["date", "วันที่จะโพสต์", "date"], ["note", "รายละเอียด / แคปชั่น", "area"], ["result", "ผลลัพธ์ (ยอดวิว ไลก์)", "area"]] },
  trips: { t: "ทริป", done: "ไปแล้ว", due: "date", subs: "ของที่ต้องเตรียม", f: [["text", "ไปไหน", "text", 1], ["date", "วันไป", "date"], ["end", "วันกลับ", "date"], ["budget", "งบ (บาท)", "number"], ["status", "สถานะ", "select", 0, ["อยากไป", "กำลังวางแผน", "จองแล้ว", "ไปแล้ว"]], ["note", "ที่พัก / การเดินทาง / ที่เที่ยว", "area"]] },
  stock: { t: "ของสำรอง", due: "exp", f: [["text", "ของ", "text", 1], ["qty", "จำนวน", "text"], ["exp", "วันหมดอายุ", "date"]] },
  sites: { t: "หน้างาน", f: [["text", "ชื่อหน้างาน / ลูกค้า", "text", 1], ["place", "สถานที่", "text"], ["job", "ชื่องาน", "text"], ["status", "สถานะล่าสุด", "text"], ["cond", "เงื่อนไข", "area"]] }
};
export const closed = (x) => !!(x.done || /เสร็จ|ยกเลิก|โพสต์แล้ว|ไปแล้ว/.test(x.status || ""));
export const PR = (x) => (x.priority === "ด่วนมาก" ? 2 : x.priority === "ด่วน" ? 1 : 0);
const byDue = (sec) => (a, b) => { const ca = closed(a), cb = closed(b); if (ca !== cb) return ca ? 1 : -1; const pa = PR(a), pb = PR(b); if (pa !== pb) return pb - pa; const k = F[sec].due, da = a[k] || "9999", dB = b[k] || "9999"; return da < dB ? -1 : da > dB ? 1 : 0; };
export const byTime = (a, b) => { const ca = closed(a), cb = closed(b); if (ca !== cb) return ca ? 1 : -1; const pa = PR(a), pb = PR(b); if (pa !== pb) return pb - pa; return (a.time || "99") < (b.time || "99") ? -1 : 1; };

let root = null, tab = "home", calM = null, calSel = null, foodCat = "ทั้งหมด", foodQ = "", pendingImport = null, needRender = false, rq = 0;
const filt = {};

function isTyping() { const a = document.activeElement; return !!(a && root && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== "checkbox" && root.contains(a)); }
function schedule() { if (isTyping()) { needRender = true; return; } cancelAnimationFrame(rq); rq = requestAnimationFrame(render); }
export const refresh = schedule;
document.addEventListener("focusout", () => setTimeout(() => { if (needRender && !isTyping()) { needRender = false; render(); } }, 200));
bus.on("remote", () => schedule());
onLang(() => { if (root) render(); });

// ---------- รูปหน้างาน + ส่งออก ----------
let photoTarget = null;
const photosHtml = (sid, l) => (l.photos && l.photos.length) ? `<div class="photos">${l.photos.map((p) => `<span class="ph"><img src="${esc(blobUrl(p))}" alt="รูปหน้างาน" loading="lazy"><button class="x" data-pdel="${esc(sid)}|${esc(l.id)}|${esc(p)}" aria-label="ลบรูป">×</button></span>`).join("")}</div>` : "";
function shrink(file, max, q) { return new Promise((res, rej) => { const u = URL.createObjectURL(file), img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", q); }; img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; img.src = u; }); }
export function pickPhoto(t) { photoTarget = t; const i = $("#photoIn"); i.value = ""; i.click(); }
async function uploadPhoto(file) {
  const t = photoTarget; photoTarget = null; if (!t) return;
  if (t.jid) return uploadJ(t.jid, file);
  const s = find("sites", t.sid), l = s && (s.logs || []).find((x) => x.id === t.lid);
  if (!l) { toast("ไม่พบรายการนี้แล้ว"); return; }
  const assets = await getCap("assets"); if (!assets) { toast("แนบรูปได้เฉพาะตอนเปิดในบัญชีเจ้าของ"); return; }
  toast("กำลังแนบรูป…");
  let blob; try { blob = await shrink(file, 1600, 0.82); } catch (e) { if (file.size > 20 * 1024 * 1024) { toast("รูปใหญ่เกินไป"); return; } blob = file; }
  try { const r = await assets.upload(blob); l.photos = (l.photos || []).concat(r.id); save("sites"); render(); toast("แนบรูปแล้ว"); } catch (e) { toast("แนบรูปไม่สำเร็จ" + (e && e.code ? " (" + e.code + ")" : "")); }
}
async function deleteAsset(pid) { const a = await getCap("assets"); try { if (a) await a.delete(pid); } catch (e) { /* ไฟล์อาจถูกลบไปแล้ว */ } }
// แก้แถวบันทึกเข้าหน้างาน (วันที่ผิดก็แก้ได้ ไม่ต้องลบแล้วจดใหม่)
function editSiteLog(sid, lid) {
  const s = find("sites", sid), l = s && (s.logs || []).find((x) => x.id === lid);
  if (!l) { toast("ไม่พบรายการนี้แล้ว"); return; }
  const sts = ["เสร็จ", "กำลังทำ", "เลื่อน"];
  if (l.status && !sts.includes(l.status)) sts.push(l.status);
  openSheet(`<form data-form="sitelog|${esc(sid)}|${esc(lid)}"><h3>แก้ไขบันทึกหน้างาน</h3><p class="meta">${esc(s.text)}</p>
 <label>วันที่<input type="date" name="date" value="${esc(l.date)}" required></label>
 <label>รายละเอียดงาน<input name="detail" value="${esc(l.detail)}" required></label>
 <label>ผู้รับผิดชอบ<input name="person" value="${esc(l.person || "")}"></label>
 <label>สถานะ<select name="status">${sts.map((x) => `<option ${x === l.status ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
 <label>หมายเหตุ<input name="note" value="${esc(l.note || "")}"></label>
 <label class="ck"><input type="checkbox" name="flag" ${l.flag ? "checked" : ""}> เกินกำหนด / คิดเพิ่ม</label>
 <div class="actions"><button class="btn">บันทึก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button><button type="button" class="btn danger" data-del="sitelog|${esc(sid)}|${esc(lid)}">ลบแถวนี้</button></div></form>`);
}
function siteLogs(sid, from, to) { const s = find("sites", sid); return s ? { s, logs: (s.logs || []).filter((l) => (!from || l.date >= from) && (!to || l.date <= to)).sort((a, b) => (a.date < b.date ? -1 : 1)) } : null; }
// เลือกช่วงวันที่ก่อนส่งออก (ตัดแถวนอกช่วงออกจากไฟล์ ข้อมูลในเว็บไม่ถูกลบ)
function openExport(sid, kind) {
  const d = siteLogs(sid); if (!d || !d.logs.length) { toast("ยังไม่มีรายการให้ส่งออก"); return; }
  openSheet(`<form data-form="sxport|${esc(sid)}|${kind}"><h3>${kind === "png" ? "ส่งออกเป็นรูปตาราง" : "ส่งออก Excel (CSV)"}</h3><p class="meta">${esc(d.s.text)} · เลือกช่วงวันที่ที่จะใส่ในไฟล์ (แถวนอกช่วงจะไม่ถูกส่งออก แต่ไม่ถูกลบ)</p>
 <label>ตั้งแต่วันที่<input type="date" name="from" value="${d.logs[0].date}"></label><label>ถึงวันที่<input type="date" name="to" value="${d.logs[d.logs.length - 1].date}"></label>
 <div class="actions"><button class="btn">ส่งออก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button></div></form>`);
}
const fileName = (s, ext) => ("หน้างาน-" + s.text + "-" + today() + "." + ext).replace(/[\\/:*?"<>|\r\n]/g, "").slice(0, 200);
async function saveFile(name, data, ok) { const dl = await getCap("downloads"); if (!dl) { toast("บันทึกไฟล์จากหน้านี้ไม่ได้"); return; } try { await dl.save({ filename: name, data }); toast(ok); } catch (e) { toast(e && e.code === "declined" ? "ยกเลิกการบันทึก" : "บันทึกไม่ได้ ลองอีกครั้ง"); } }
async function exportCsv(sid, from, to) {
  const d = siteLogs(sid, from, to); if (!d || !d.logs.length) { toast("ยังไม่มีรายการให้ส่งออก"); return; }
  const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const head = ["ลำดับ", "วันที่", "วัน", "รายละเอียดงาน", "ผู้รับผิดชอบ", "สถานะ", "หมายเหตุ", "เกินกำหนด", "จำนวนรูป"];
  const rows = d.logs.map((l, i) => [i + 1, l.date, DAYS[pd(l.date).getDay()], l.detail, l.person, l.status, l.note, l.flag ? "ใช่" : "", (l.photos || []).length].map(q).join(","));
  await saveFile(fileName(d.s, "csv"), "﻿" + [head.map(q).join(","), ...rows].join("\r\n") + "\r\n", "บันทึก Excel (CSV) แล้ว");
}
async function exportPng(sid, from, to) {
  const d = siteLogs(sid, from, to); if (!d || !d.logs.length) { toast("ยังไม่มีรายการให้ส่งออก"); return; }
  const { s, logs } = d;
  try { await Promise.race([document.fonts.load('20px "Anuphan"'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* ใช้ฟอนต์ระบบ */ }
  const PX = 2, W = 1100, M = 32, TW = W - 2 * M, cw = [56, 140, 380, 160, 100]; cw.push(TW - cw.reduce((a, b) => a + b, 0));
  const F1 = 'bold 34px "Anuphan",sans-serif', F2 = '22px "Anuphan",sans-serif', F3 = '20px "Anuphan",sans-serif', LH = 30;
  const m = document.createElement("canvas").getContext("2d");
  const wrap = (t, w, f) => { m.font = f; const out = []; String(t ?? "").split("\n").forEach((par) => { let ln = ""; for (const ch of par) { const x = ln + ch; if (ln && m.measureText(x).width > w - 16) { out.push(ln); ln = ch; } else ln = x; } out.push(ln); }); return out; };
  const blocks = []; const add = (t, f, col, lh) => blocks.push({ lines: wrap(t, TW, f), f, col, lh: lh || LH });
  add(s.text, F1, "#24402A", 44);
  const meta = [s.job, s.place].filter(Boolean).join(" · "); if (meta) add(meta, F2, "#333");
  if (s.cond) add(s.cond, F2, "#b3261e");
  add("พิมพ์เมื่อ " + thL(today()), F3, "#777");
  let hTop = 28; blocks.forEach((b) => (hTop += b.lines.length * b.lh + 10));
  const head = ["#", "วันที่", "รายละเอียดงาน", "ผู้รับผิดชอบ", "สถานะ", "หมายเหตุ"];
  const rows = logs.map((l, i) => {
    const cells = [String(i + 1), thD(l.date) + " " + (yr(pd(l.date).getFullYear()) % 100) + "\n" + DAYS[pd(l.date).getDay()], l.detail, l.person || "", l.status || "", [l.note, l.flag && !String(l.note || "").includes("เกินกำหนด") ? "เกินกำหนด" : ""].filter(Boolean).join(" · ")].map((t, k) => wrap(t, cw[k], F3));
    return { cells, h: Math.max(...cells.map((c) => c.length)) * LH + 16, flag: !!l.flag };
  });
  const H = hTop + 46 + rows.reduce((a, r) => a + r.h, 0) + 40;
  const c = document.createElement("canvas"); c.width = W * PX; c.height = H * PX; const g = c.getContext("2d"); g.scale(PX, PX);
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.textBaseline = "top";
  let y = 28; blocks.forEach((b) => { g.font = b.f; g.fillStyle = b.col; b.lines.forEach((t, k) => g.fillText(t, M, y + k * b.lh)); y += b.lines.length * b.lh + 10; });
  const top = y; g.fillStyle = "#24402A"; g.fillRect(M, y, TW, 46); g.font = F3; g.fillStyle = "#fff";
  let hx = M; head.forEach((t, k) => { g.fillText(t, hx + 8, y + 12); hx += cw[k]; });
  y += 46;
  rows.forEach((r) => {
    if (r.flag) { g.fillStyle = "#fde4e4"; g.fillRect(M, y, TW, r.h); }
    let x = M; r.cells.forEach((lines, k) => { g.font = F3; g.fillStyle = r.flag ? "#b3261e" : "#222"; lines.forEach((t, j) => g.fillText(t, x + 8, y + 8 + j * LH)); x += cw[k]; });
    g.strokeStyle = "#cfd8c9"; g.lineWidth = 1; g.beginPath(); g.moveTo(M, y + r.h + 0.5); g.lineTo(M + TW, y + r.h + 0.5); g.stroke(); y += r.h;
  });
  g.strokeStyle = "#cfd8c9"; g.beginPath(); let vx = M; cw.forEach((w, k) => { if (k > 0) { g.moveTo(vx + 0.5, top); g.lineTo(vx + 0.5, y); } vx += w; }); g.stroke();
  g.strokeRect(M + 0.5, top + 0.5, TW - 1, y - top);
  g.font = F3; g.fillStyle = "#999"; g.fillText("To Do List", M, y + 14);
  const blob = await new Promise((r) => c.toBlob(r, "image/png"));
  await saveFile(fileName(s, "png"), blob, "บันทึกรูปตารางแล้ว");
}

// ---------- การ์ดรายการ ----------
function card(sec, it) {
  const c = F[sec], dk = it[c.due], dd = daysTo(dk), cl = closed(it), p = [];
  if (it.status && !(sec === "todo" && it.status === "ยังไม่เริ่ม")) p.push(pill(it.status, /เสร็จ|โพสต์แล้ว|ไปแล้ว/.test(it.status) ? "g" : ""));
  if (it.priority && it.priority !== "ปกติ") p.push(pill(it.priority, "r"));
  if (it.platform) p.push(pill(it.platform, "g"));
  if (it.from || it.via) p.push(pill([it.from, it.via].filter(Boolean).join(" · "), "g"));
  if (it.cat && it.cat !== "ทั่วไป") p.push(pill(it.cat, "g"));
  if (it.problem && !it.fix && !cl) p.push(pill("มีปัญหายังไม่แก้", "r"));
  if (dk) {
    if (sec === "stock") p.push(pill("หมดอายุ " + thD(dk) + (dd < 0 ? " (หมดแล้ว)" : dd <= 30 ? " (อีก " + dd + " วัน)" : ""), dd <= 30 ? "r" : ""));
    else { const late = dd < 0 && !cl; p.push(pill((c.due === "due" ? "ส่ง " : "") + thD(dk) + (it.time ? " " + it.time : "") + (late ? " · เลยมา " + -dd + " วัน" : dd === 0 && !cl ? " · วันนี้" : ""), late ? "r" : dd === 0 && !cl ? "y" : "")); }
  } else if (it.time) p.push(pill(it.time));
  let ex = "";
  if (sec === "trips" && it.budget) ex += line("งบ", num(it.budget) + " บาท" + (it.end && it.end !== it.date ? " · กลับ " + thD(it.end) : ""));
  if (it.qty) ex += line("จำนวน", it.qty);
  [["problem", "ปัญหา"], ["fix", "วิธีแก้"], ["note", "โน้ต"], ["result", "ผลลัพธ์"]].forEach(([k, l]) => { if (it[k]) ex += line(l, it[k]); });
  let subs = "";
  if (c.subs) {
    const l = it.subs || [], n = l.filter((s) => s.done).length;
    subs = `<div class="subs">${l.length ? `<p class="meta">${c.subs} ${n}/${l.length}</p><div class="pbar"><i style="width:${(n / l.length) * 100}%"></i></div>` : ""}${l.map((s) => `<div class="sub ${s.done ? "closed" : ""}"><label><input type="checkbox" data-sub="${sec}|${it.id}|${s.id}" ${s.done ? "checked" : ""}><span>${esc(s.text)}</span></label><button class="x" data-subdel="${sec}|${it.id}|${s.id}" aria-label="ลบ${c.subs}">×</button></div>`).join("")}<form class="row" data-form="subadd|${sec}|${it.id}"><input name="t" placeholder="+ เพิ่ม${c.subs}" aria-label="เพิ่ม${c.subs}" required><button class="btn sm">เพิ่ม</button></form></div>`;
  }
  const st = (sec === "todo" || sec === "secretary") && !it.done ? `<div class="sts">${[["กำลังทำ", "กำลังทำ"], ["เลื่อน", "เลื่อน"], [c.done, "เสร็จ"], ["ยกเลิก", "ยกเลิก"]].map(([v, l]) => `<button type="button" class="${it.status === v ? "on" : ""}" data-st="${sec}|${it.id}|${v}">${l}</button>`).join("")}</div>` : "";
  const ms = sec === "secretary" ? manualsFor(it.text) : [];
  const mr = ms.length ? `<div class="sts">${ms.map((m) => `<button type="button" data-man="${m.id}|${it.id}">คู่มือ: ${esc(m.title)} ${mProg(m, it)}/${m.items.length}</button>`).join("")}</div>` : "";
  return `<article class="item ${cl ? "closed" : ""}"><div class="top">${c.done ? `<input type="checkbox" data-done="${sec}|${it.id}" ${it.done ? "checked" : ""} aria-label="ทำเสร็จแล้ว">` : ""}<div class="grow"><div class="t">${esc(it.text)}</div><div>${p.join("")}</div>${ex}</div><button class="icon" data-edit="${sec}|${it.id}" aria-label="แก้ไข">✎</button></div>${st}${mr}${subs}</article>`;
}
const mini = (sec, x, extra = "") => `<li class="mini ${closed(x) ? "closed" : ""}">${F[sec].done ? `<input type="checkbox" data-done="${sec}|${x.id}" ${x.done ? "checked" : ""} aria-label="ทำเสร็จแล้ว">` : ""}<span>${esc(x.text)}${x.time ? ` <small>${esc(x.time)}</small>` : ""}${extra}</span>${PR(x) ? pill(x.priority, "r") : ""}</li>`;

function listView(sec) {
  const c = F[sec], f = filt[sec] || "open"; let it = S[sec].items.slice(); const nOpen = it.filter((x) => !closed(x)).length;
  if (c.done) { if (f === "open") it = it.filter((x) => !closed(x)); else if (f === "done") it = it.filter(closed); }
  it.sort(byDue(sec));
  return `<div class="head"><h2>${c.t} <small>${c.done ? nOpen + " ยังไม่เสร็จ" : it.length + " รายการ"}</small></h2><button class="btn" data-new="${sec}">+ เพิ่มแบบละเอียด</button></div>
 <form class="row" data-form="quick|${sec}"><input name="t" placeholder="พิมพ์แล้วกด Enter เพื่อเพิ่มเร็ว" aria-label="เพิ่ม${c.t}" required><button class="btn">เพิ่ม</button></form>
 ${c.done ? `<div class="seg">${[["open", "ยังไม่เสร็จ " + nOpen], ["done", "เสร็จแล้ว " + (S[sec].items.length - nOpen)], ["all", "ทั้งหมด"]].map(([k, l]) => `<button type="button" class="${f === k ? "on" : ""}" data-filt="${sec}|${k}">${l}</button>`).join("")}</div>` : ""}
 ${it.length ? it.map((x) => card(sec, x)).join("") : empty(f === "open" && c.done ? "ไม่มีอะไรค้าง" : "ยังไม่มีรายการ")}`;
}

function dayNav(key, d) { return `<div class="daynav"><button type="button" class="btn ghost sq" data-shift="${key}|-1" aria-label="วันก่อน">‹</button><input type="date" data-pick="${key}" value="${d}" aria-label="เลือกวัน"><button type="button" class="btn ghost sq" data-shift="${key}|1" aria-label="วันถัดไป">›</button>${d !== today() ? `<button type="button" class="btn ghost" data-shift="${key}|0">กลับวันนี้</button>` : ""}</div>`; }

// ---------- คู่มือเอกสาร ----------
function manualsFor(t) { t = t || ""; const e = /ไฟ/.test(t), w = /ประปา|น้ำ/.test(t), k = /ประกัน/.test(t) ? "deposit" : /ชั่วคราว/.test(t) ? "temp" : /ถาวร/.test(t) ? "perm" : ""; return S.manuals.items.filter((m) => (k && m.kind === k && ((m.util === "ไฟ" && e) || (m.util === "น้ำ" && w))) || (m.keys || []).some((x) => x && t.includes(x))); }
function mProg(m, it) { const c = (it && it.chk) || {}; return m.items.filter((_, i) => c[m.id + ":" + i]).length; }
function showManual(mid, tid) {
  const m = S.manuals.items.find((x) => x.id === mid); if (!m) return; const it = tid ? S.secretary.items.find((x) => x.id === tid) : null, c = (it && it.chk) || {};
  openSheet(`<h3>${esc(m.title)}</h3>${it ? `<p class="meta">สำหรับงาน: ${esc(it.text)}</p>` : ""}${m.sets ? `<p class="tip">${esc(m.sets)}</p>` : ""}
 <p class="meta">เอกสารที่ต้องเตรียม${it ? ` (${mProg(m, it)}/${m.items.length})` : ""}</p>
 <ul class="checks">${m.items.map((x, i) => `<li>${it ? `<label><input type="checkbox" data-mchk="${m.id}|${tid}|${i}" ${c[m.id + ":" + i] ? "checked" : ""}><span><b>${esc(x)}</b></span></label>` : `<span style="padding:8px 2px">• ${esc(x)}</span>`}</li>`).join("")}</ul>
 ${m.note ? `<p class="ln" style="white-space:pre-wrap"><b>หมายเหตุ:</b> ${esc(m.note)}</p>` : ""}
 <div class="actions"><button type="button" class="btn" data-close="1">ปิด</button><button type="button" class="btn ghost" data-manedit="${m.id}">แก้คู่มือ</button><button type="button" class="btn ghost" data-copyman="${m.id}|${tid || ""}">คัดลอกรายการ</button></div>`);
}
function editManual(mid) {
  const m = mid ? S.manuals.items.find((x) => x.id === mid) : { title: "", keys: [], sets: "", items: [], note: "" }; if (!m) return;
  openSheet(`<form data-form="manual|${mid || ""}"><h3>${mid ? "แก้คู่มือ" : "คู่มือใหม่"}</h3><label>ชื่อคู่มือ<input name="title" value="${esc(m.title)}" required></label><label>คำที่ทำให้ปุ่มคู่มือขึ้น (คั่นด้วย ,)<input name="keys" value="${esc((m.keys || []).join(", "))}"></label><label>ใช้กี่ชุด / อากรแสตมป์<input name="sets" value="${esc(m.sets || "")}"></label><label>เอกสารที่ต้องใช้ (บรรทัดละ 1 อย่าง)<textarea name="items" rows="8">${esc(m.items.join("\n"))}</textarea></label><label>หมายเหตุ<textarea name="note">${esc(m.note || "")}</textarea></label>
 <div class="actions"><button class="btn">บันทึก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button>${mid ? `<button type="button" class="btn danger" data-del="manual|${mid}">ลบคู่มือ</button>` : ""}</div></form>`);
}

// ---------- แผ่นแก้ไข ----------
function openSheet(h) { $("#sheet").innerHTML = h; $("#modal").hidden = false; setTimeout(() => { const f = $("#sheet").querySelector("input:not([type=checkbox]),textarea,button"); f && f.focus(); }, 30); }
export function closeModal() { $("#modal").hidden = true; $("#sheet").innerHTML = ""; }
export function openEditor(sec, id, preset) {
  const c = F[sec], it = id ? S[sec].items.find((x) => x.id === id) : Object.assign({}, preset || {}); if (!it) return;
  openSheet(`<form data-form="edit|${sec}|${id || ""}"><h3>${id ? "แก้ไข" : "เพิ่ม"}${c.t}</h3>${c.f.map(([k, l, t, req, o]) => {
    const v = it[k] ?? (t === "select" ? o[0] : "");
    if (t === "select") return `<label>${l}<select name="${k}">${o.map((x) => `<option ${x === v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
    if (t === "area") return `<label>${l}<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`;
    return `<label>${l}<input name="${k}" type="${t}" value="${esc(v)}" ${req ? "required" : ""}></label>`;
  }).join("")}
 <div class="actions"><button class="btn">บันทึก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button>${id ? `<button type="button" class="btn danger" data-del="list|${sec}|${id}">ลบ</button>` : ""}</div></form>`);
}

// ---------- ค่ากิน ----------
export const bahtSum = (d) => S.baht.items.filter((b) => b.date === d).reduce((a, b) => a + (+b.amount || 0), 0);
function bahtMonth(m) { const [Y, M] = m.split("-").map(Number), n = new Date(Y, M, 0).getDate(), t = today(), B = +S.settings.budget || 50, days = []; for (let i = 1; i <= n; i++) { const d = m + "-" + z(i); days.push({ d, v: bahtSum(d), has: S.baht.items.some((b) => b.date === d), fut: d > t }); } return { days, B, n }; }
export function monthStats(m) { const { days, B, n } = bahtMonth(m), past = days.filter((x) => !x.fut), spent = past.reduce((a, x) => a + x.v, 0), logged = days.filter((x) => x.has).length; return { spent, logged, elapsed: past.length, btd: B * past.length, full: B * n, avg: logged ? spent / logged : 0 }; }
function bahtChart(m, sel) {
  const { days, B } = bahtMonth(m), mx = Math.max(B * 1.5, ...days.map((x) => x.v * 1.08)), t = today();
  return `<div class="chart"><div class="bars" style="--b:${(B / mx) * 100}">${days.map((x) => `<button type="button" data-bar="${x.d}" class="${x.d === t ? "today" : ""} ${x.v > B ? "over" : ""} ${x.fut ? "fut" : ""} ${x.d === sel ? "sel" : ""}" style="--h:${x.fut ? 0 : x.has ? Math.max(2, (x.v / mx) * 100) : 0}%" aria-label="${thD(x.d)} ${x.has ? num(x.v) + " บาท" : "ยังไม่จด"}"></button>`).join("")}<span class="bline"><em>งบ ${num(B)}</em></span></div>
 <div class="ticks">${days.map((x, i) => `<span>${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ""}</span>`).join("")}</div><p class="readout" data-readout="1">แตะแท่งเพื่อดูยอดแต่ละวัน · ทอง = วันนี้ · ชมพูเข้ม = เกินงบ</p></div>`;
}

// ---------- อาหาร (kcal) ----------
const FOODS = [["ข้าวสวย 1 ทัพพี", 80, 0, "ข้าว"], ["ข้าวกล้อง 1 ทัพพี", 85, 0, "ข้าว"], ["ข้าวเหนียว 1 ห่อ", 230, 0, "ข้าว"], ["กะเพราหมูสับ+ข้าว", 580, 6, "ข้าว"], ["กะเพราไก่ไข่ดาว+ข้าว", 630, 6, "ข้าว"], ["ข้าวผัดหมู", 560, 4, "ข้าว"], ["ข้าวผัดกุ้ง", 520, 4, "ข้าว"], ["ข้าวมันไก่ต้ม", 600, 3, "ข้าว"], ["ข้าวมันไก่ทอด", 690, 8, "ข้าว"], ["ข้าวขาหมู", 690, 12, "ข้าว"], ["ข้าวหมูแดง", 540, 15, "ข้าว"], ["ข้าวหมูกรอบ", 640, 12, "ข้าว"], ["ข้าวไข่เจียว", 450, 1, "ข้าว"], ["ข้าวผัดพริกแกง", 550, 6, "ข้าว"], ["ข้าวคั่วกลิ้งหมู", 350, 3, "ข้าว"], ["ข้าวคลุกกะปิ", 410, 10, "ข้าว"], ["ข้าวราดแกง 1 อย่าง", 450, 5, "ข้าว"], ["ข้าวราดแกง 2 อย่าง", 600, 7, "ข้าว"], ["ข้าวต้มหมู", 220, 1, "ข้าว"], ["โจ๊กหมู", 250, 1, "ข้าว"], ["ข้าวกล่อง 7-11", 450, 6, "ข้าว"],
  ["ก๋วยเตี๋ยวน้ำใส", 350, 3, "เส้น"], ["ก๋วยเตี๋ยวต้มยำ", 400, 8, "เส้น"], ["เย็นตาโฟ", 380, 12, "เส้น"], ["ก๋วยเตี๋ยวเรือ ชามเล็ก", 150, 4, "เส้น"], ["ผัดไทย", 590, 15, "เส้น"], ["ผัดซีอิ๊ว", 680, 8, "เส้น"], ["ราดหน้า", 490, 6, "เส้น"], ["ขนมจีนน้ำยา", 320, 3, "เส้น"], ["บะหมี่หมูแดง", 400, 8, "เส้น"], ["สุกี้น้ำ", 300, 6, "เส้น"], ["มาม่า 1 ซอง", 220, 2, "เส้น"], ["ยำวุ้นเส้น", 160, 6, "เส้น"],
  ["ส้มตำไทย", 120, 8, "อีสาน"], ["ส้มตำปู/ปลาร้า", 80, 3, "อีสาน"], ["ไก่ย่าง น่อง 1 ชิ้น", 220, 3, "อีสาน"], ["หมูย่าง 1 ไม้", 120, 4, "อีสาน"], ["คอหมูย่าง 1 ขีด", 330, 4, "อีสาน"], ["ลาบหมู", 250, 2, "อีสาน"], ["น้ำตกหมู", 270, 2, "อีสาน"], ["ต้มแซ่บ", 200, 1, "อีสาน"],
  ["แกงเขียวหวานไก่ 1 ถ้วย", 240, 4, "แกง/กับข้าว"], ["แกงส้ม 1 ถ้วย", 120, 6, "แกง/กับข้าว"], ["ต้มยำกุ้งน้ำใส", 120, 2, "แกง/กับข้าว"], ["ต้มข่าไก่", 330, 3, "แกง/กับข้าว"], ["แกงจืดเต้าหู้", 150, 1, "แกง/กับข้าว"], ["ไข่พะโล้", 300, 12, "แกง/กับข้าว"], ["แกงเผ็ด", 250, 4, "แกง/กับข้าว"], ["ผัดผักบุ้ง", 150, 2, "แกง/กับข้าว"], ["ผัดผักรวม", 180, 3, "แกง/กับข้าว"], ["ไข่เจียว 1 ฟอง", 230, 0, "แกง/กับข้าว"], ["ปลาทูทอด 1 ตัว", 200, 0, "แกง/กับข้าว"],
  ["ไข่ต้ม 1 ฟอง", 75, 0, "โปรตีน/7-11"], ["ไข่ดาว 1 ฟอง", 120, 0, "โปรตีน/7-11"], ["อกไก่ 7-11 1 ชิ้น", 120, 1, "โปรตีน/7-11"], ["ไส้กรอก 1 ชิ้น", 90, 2, "โปรตีน/7-11"], ["ลูกชิ้น 1 ไม้", 70, 3, "โปรตีน/7-11"], ["หมูปิ้ง 1 ไม้", 110, 5, "โปรตีน/7-11"], ["ปลากระป๋อง 1 กระป๋อง", 230, 5, "โปรตีน/7-11"], ["ทูน่ากระป๋อง (ในน้ำแร่)", 100, 0, "โปรตีน/7-11"], ["เต้าหู้ไข่ 1 หลอด", 120, 0, "โปรตีน/7-11"], ["แซนด์วิช 7-11", 280, 5, "โปรตีน/7-11"], ["ซาลาเปาหมูแดง", 230, 10, "โปรตีน/7-11"], ["ขนมจีบ 4 ชิ้น", 180, 3, "โปรตีน/7-11"],
  ["ขนมปัง 1 แผ่น", 80, 2, "ขนม"], ["ปาท่องโก๋ 1 คู่", 140, 1, "ขนม"], ["โรตีกล้วยไข่", 430, 20, "ขนม"], ["บัวลอย", 250, 25, "ขนม"], ["ข้าวเหนียวมะม่วง", 450, 30, "ขนม"], ["ขนมไทย 1 ชิ้น", 150, 15, "ขนม"], ["มันฝรั่งทอด ซองเล็ก", 150, 1, "ขนม"], ["เค้ก 1 ชิ้น", 350, 30, "ขนม"], ["โดนัท 1 ชิ้น", 250, 15, "ขนม"], ["ไอศกรีม 1 ถ้วย", 200, 18, "ขนม"], ["ช็อกโกแลต 1 แท่ง", 230, 24, "ขนม"], ["คุกกี้ 2 ชิ้น", 140, 10, "ขนม"],
  ["กล้วยหอม 1 ลูก", 105, 0, "ผลไม้"], ["กล้วยน้ำว้า 1 ลูก", 60, 0, "ผลไม้"], ["ฝรั่ง 1 ลูกเล็ก", 70, 0, "ผลไม้"], ["แตงโม 1 ถ้วย", 50, 0, "ผลไม้"], ["มะละกอ 1 ถ้วย", 60, 0, "ผลไม้"], ["สับปะรด 1 ถ้วย", 80, 0, "ผลไม้"], ["ส้ม 1 ลูก", 60, 0, "ผลไม้"], ["มะม่วงสุก 1 ลูก", 200, 0, "ผลไม้"], ["แอปเปิ้ล 1 ลูก", 95, 0, "ผลไม้"], ["ข้าวโพดต้ม 1 ฝัก", 130, 0, "ผลไม้"], ["มันเทศเผา 1 หัว", 130, 0, "ผลไม้"],
  ["นมจืด 200 มล.", 130, 0, "นม"], ["นมหวาน 200 มล.", 150, 8, "นม"], ["นมถั่วเหลือง 1 กล่อง", 160, 12, "นม"], ["โยเกิร์ตรสธรรมชาติ", 100, 0, "นม"], ["โยเกิร์ตผลไม้", 150, 15, "นม"]];
const FCATS = ["ทั้งหมด", ...new Set(FOODS.map((f) => f[3]))];
const DRINKS = { "ชาไทย": [300, 38], "ชาเขียวนม": [280, 35], "ชาไทยปั่น": [380, 45], "ชานมไข่มุก": [350, 38], "ชาดำเย็น": [160, 38], "ชามะนาว": [160, 38], "มัทฉะลาเต้": [220, 22], "กาแฟเย็น (เย็นโบราณ)": [260, 32], "ลาเต้เย็น": [200, 20], "คาปูชิโน่": [170, 15], "มอคค่าเย็น": [300, 32], "อเมริกาโน่": [120, 28], "โกโก้เย็น": [320, 38], "นมชมพู": [280, 40], "นมสดเย็น": [220, 25], "โอวัลตินเย็น": [280, 30], "น้ำแดงโซดา": [180, 45], "น้ำผลไม้ปั่น": [220, 30], "น้ำอ้อย": [250, 60], "น้ำอัดลม 1 กระป๋อง": [140, 35], "เครื่องดื่มชูกำลัง 1 ขวด": [100, 25] };
const SWEET = [["0%", 0], ["25%", 0.25], ["50%", 0.5], ["หวานปกติ 100%", 1], ["หวานมาก 125%", 1.25]];
function drinkCalc(n, sw, sz) { const [k, su] = DRINKS[n], m = sz === "22" ? 1.35 : 1, sugar = su * sw * m; return { kcal: Math.round((k - su * 4) * m + sugar * 4), sugar: Math.round(sugar) }; }
function fgrid() { const q = foodQ.trim(); return FOODS.map((f, i) => [f, i]).filter(([f]) => (foodCat === "ทั้งหมด" || f[3] === foodCat) && (!q || f[0].includes(q) || text(f[0], true).toLowerCase().includes(q.toLowerCase()))).map(([f, i]) => `<button type="button" data-fadd="${i}">${esc(f[0])}<small>${f[1]} kcal${f[2] ? " · น้ำตาล " + f[2] + " ก." : ""}</small></button>`).join("") || `<p class="meta">ไม่พบเมนู ลองพิมพ์เองในช่องด้านบน</p>`; }
const MET = { "เดินเร็ว": 4, "เดินป่า": 6, "วิ่ง": 9, "เวท": 5, "โยคะ / ยืดเหยียด": 2.5, "ปั่นจักรยาน": 7, "ว่ายน้ำ": 7, "อื่นๆ": 4 };
const curKg = () => { const w = S.exercise.weights.slice().sort((a, b) => (a.date < b.date ? -1 : 1)); return w.length ? +w[w.length - 1].kg : 55; };

// ---------- ปฏิทิน ----------
const KIND = ["นัด/งานทั่วไป", "ด่วน/จ่ายเงิน", "งานค้าง", "หลายวัน", "ลา"];
const SRC = { todo: "To-do", secretary: "งานเลขา", site: "หน้างาน", trip: "ทริป", content: "คอนเทนต์", projects: "โปรเจกต์" };
export function calEvents() {
  const M = {}, add = (d, o) => { (M[d] = M[d] || []).push(o); }, span = (a, b, fn) => { let d = a, g = 0; const e = b && b > a ? b : a; while (d <= e && g++ < 62) { fn(d); d = addD(d, 1); } };
  S.calendar.items.forEach((e) => span(e.date, e.end, (d) => add(d, { t: (e.time ? e.time + " " : "") + e.text, k: Math.max(0, KIND.indexOf(e.kind)), src: "ev", id: e.id, note: e.note })));
  S.todo.items.forEach((x) => { if (x.date) add(x.date, { t: (x.time ? x.time + " " : "") + x.text, k: 5, src: "todo", done: closed(x) }); });
  S.secretary.items.forEach((x) => { if (x.due && !closed(x)) add(x.due, { t: "ส่ง: " + x.text, k: 2, src: "secretary" }); });
  S.projects.items.forEach((p) => { if (p.due && !closed(p)) add(p.due, { t: "โปรเจกต์: " + p.text, k: 2, src: "projects" }); });
  S.sites.items.forEach((s) => (s.logs || []).forEach((l) => add(l.date, { t: s.text + ": " + l.detail, k: 6, src: "site" })));
  S.trips.items.forEach((x) => { if (x.date) span(x.date, x.end, (d) => add(d, { t: "ทริป: " + x.text, k: 3, src: "trip" })); });
  S.content.items.forEach((x) => { if (x.date) add(x.date, { t: "โพสต์: " + x.text, k: 5, src: "content", done: closed(x) }); });
  return M;
}
export function overdueList() {
  const t = today(), o = [];
  S.todo.items.forEach((x) => { if (!closed(x) && x.date && x.date < t) o.push({ s: "todo", x, d: x.date, l: "To-do" }); });
  S.secretary.items.forEach((x) => { if (!closed(x) && x.due && x.due < t) o.push({ s: "secretary", x, d: x.due, l: "งานเลขา" }); });
  S.projects.items.forEach((p) => { if (closed(p)) return; if (p.due && p.due < t) o.push({ s: "projects", x: p, d: p.due, l: "โปรเจกต์" }); (p.subs || []).forEach((s) => { if (!s.done && s.due && s.due < t) o.push({ s: "projects", x: { text: p.text + " → " + s.text }, d: s.due, l: "งานย่อย" }); }); });
  S.content.items.forEach((x) => { if (!closed(x) && x.date && x.date < t) o.push({ s: "content", x, d: x.date, l: "คอนเทนต์" }); });
  return o.sort((a, b) => (a.d < b.d ? -1 : 1));
}

// ---------- ตัวเลขของวัน (ใช้ที่หน้าแรกและสมุด To-do) ----------
export const todosOn = (d) => S.todo.items.filter((x) => (x.date || today()) === d);
export function dayPct(d) { const td = S.todo.items.filter((x) => x.date === d), dl = S.daily.log[d] || {}, defs = S.daily.defs, tot = td.length + defs.length, dn = td.filter(closed).length + defs.filter((x) => dl[x.id]).length; return { tot, dn, p: tot ? dn / tot : 0 }; }
export function todayRows() {
  const t = today(), dw = pd(t).getDay(), td = S.todo.items.filter((x) => x.date === t), defs = S.daily.defs, dl = S.daily.log[t] || {}, plan = S.exercise.plan[dw] || "", exDone = S.exercise.logs.some((l) => l.date === t), ate = S.baht.items.some((b) => b.date === t);
  return [["To-do วันนี้", td.filter(closed).length, td.length, "todo"], ["เช็กลิสต์", defs.filter((x) => dl[x.id]).length, defs.length, "daily"], ["ออกกำลัง", exDone ? 1 : 0, plan || exDone ? 1 : 0, "exercise"], ["จดค่ากิน", ate ? 1 : 0, 1, "baht"]];
}
export const dayDone = (d) => { const l = todosOn(d); return l.length > 0 && l.every(closed); };

// ---------- หน้าต่างๆ ----------
const V = {};
V.home = () => {
  const t = today(), y = addD(t, -1), todos = S.todo.items.filter((x) => x.date === t).sort(byTime), od = overdueList(), sec = S.secretary.items.filter((x) => !closed(x)).sort(byDue("secretary"));
  const B = +S.settings.budget || 50, left = B - bahtSum(t), yLog = S.baht.items.some((b) => b.date === y), defs = S.daily.defs, dl = S.daily.log[t] || {}, dn = defs.filter((x) => dl[x.id]).length;
  const wd = daysTo(S.settings.work), N = S.novel, nd = daysTo(N.deadline), nDone = N.chapters.filter((c) => c.done && !c.intro).length, tot = +N.total || 0, warn = S.news.items.filter((n) => n.level === "warn"), m = t.slice(0, 7), st = monthStats(m);
  const E = S.exercise, dow = pd(t).getDay(), w = E.weights.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), last = w.length ? w[w.length - 1] : null, wk = S.drawing.items.filter((x) => daysTo(x.date) > -7).length;
  return `<section class="greet"><div class="chips">${S.settings.work && wd > 0 ? pill("อีก " + wd + " วันกลับไปทำงาน (" + thD(S.settings.work) + ")", "y") : ""}${nd !== null && nd >= 0 ? pill("อีก " + nd + " วันถึงเส้นตายนิยาย", "g") : ""}</div></section>
 ${yLog ? "" : `<div class="alert"><div><b>ยังไม่ได้จดค่ากินเมื่อวาน</b><p>${thL(y)} · ถ้าไม่ได้ซื้ออะไรก็จด 0 บาทได้</p></div><button type="button" class="btn" data-go="baht|${y}">จดค่ากินเมื่อวาน</button></div>`}
 <div class="tiles"><button type="button" class="tile" data-go="todo"><span>งานวันนี้</span><b>${todos.filter(closed).length}/${todos.length}</b><small>เสร็จแล้ว / ทั้งหมด</small></button>
 <button type="button" class="tile ${od.length ? "bad" : ""}" data-go="overdue"><span>งานเลยกำหนด</span><b>${od.length}</b><small>${od.length ? "เคลียร์ก่อนเริ่มงานใหม่" : "ไม่มีงานเลยกำหนด"}</small></button>
 <button type="button" class="tile ${left < 0 ? "bad" : ""}" data-go="baht"><span>ค่ากินเหลือวันนี้</span><b>${num(left)}</b><small>จากงบ ${num(B)} บาท</small></button>
 <button type="button" class="tile" data-go="daily"><span>เช็กลิสต์วันนี้</span><b>${dn}/${defs.length}</b><small>ข้อ</small></button></div>
 <div class="home"><div>
 <section class="card"><div class="head"><h3>งานวันนี้</h3><button type="button" class="btn ghost sm" data-go="todo">เปิดสมุด</button></div><ul class="minis">${todos.map((x) => mini("todo", x)).join("") || `<li class="meta">ยังไม่มีงานวันนี้ เพิ่มได้เลย</li>`}</ul>
 <form class="row" data-form="quick|todo|${t}"><input name="t" placeholder="เพิ่มงานวันนี้… กด Enter" aria-label="เพิ่มงานวันนี้" required><button class="btn">เพิ่ม</button></form></section>
 <section class="card" id="od"><h3>เลยกำหนด <small>${od.length}</small></h3><ul class="minis">${od.slice(0, 8).map((o) => `<li class="mini"><span>${esc(o.x.text)}<small>${esc(o.l)} · กำหนด ${thD(o.d)}</small></span>${pill("เลยมา " + -daysTo(o.d) + " วัน", "r")}</li>`).join("") || `<li class="meta">ไม่มีงานเลยกำหนด</li>`}</ul>${od.some((o) => o.s === "todo") ? `<button type="button" class="btn ghost sm" data-movelate="1">ย้าย To-do ที่ค้างมาวันนี้</button>` : ""}</section>
 <section class="card"><div class="head"><h3>งานเจ้านาย</h3><a class="btn ghost sm" href="../accounting/#secretary" target="_blank" rel="noopener">เปิดเว็บบัญชี ↗</a></div><p class="meta">งานเลขา นัดหมายงาน คู่มือ และหน้างาน ย้ายไปอยู่ในเว็บบัญชีรับ-จ่ายแล้ว (แยกจากเรื่องส่วนตัว)</p></section>
 </div><div>
 <section class="card"><h3>ค่ากิน${MONL[+m.slice(5) - 1]}: ใช้ไป ${num(st.spent)} จากงบ ${num(st.btd)} บาท</h3><p class="meta">${st.spent <= st.btd ? "ยังอยู่ในงบ เหลือ " + num(st.btd - st.spent) + " บาท" : "เกินงบถึงวันนี้ " + num(st.spent - st.btd) + " บาท"} · จดแล้ว ${st.logged}/${st.elapsed} วัน</p>${bahtChart(m, null)}</section>
 <section class="card"><h3>ออกกำลังวันนี้</h3><p class="big" style="font-size:22px;white-space:normal">${esc(E.plan[dow] || "ยังไม่ได้ตั้งตาราง")}</p><p class="meta">${last ? "น้ำหนักล่าสุด " + last.kg + " กก. (" + thD(last.date) + ") · อีก " + Math.max(0, last.kg - E.goal).toFixed(1) + " กก. ถึงเป้า " + E.goal : "ยังไม่ได้ชั่งน้ำหนัก"}</p><button type="button" class="btn ghost sm" data-go="exercise">บันทึกการออกกำลัง</button></section>
 <section class="card"><h3>${esc(N.title)}</h3><p class="meta">เขียนเสร็จ ${nDone}${tot ? "/" + tot : ""} บท · ${nd >= 0 ? "เหลือ " + nd + " วัน" : "เลยเส้นตายแล้ว"} · วาดรูป 7 วันนี้ ${wk} รูป</p>${tot ? `<div class="meter"><i style="width:${Math.min(100, (nDone / tot) * 100)}%"></i></div>` : ""}<button type="button" class="btn ghost sm" data-go="novel">เปิดนิยาย & วาดรูป</button></section>
 ${warn.length ? `<section class="card"><h3>ข่าวที่ควรรู้</h3><ul class="minis">${warn.map((n) => `<li class="mini"><span>${esc(n.title)}${n.fake ? " " + pill("ข่าวปลอม", "r") : ""}<small>${esc(n.summary || "")}</small></span></li>`).join("")}</ul><button type="button" class="btn ghost sm" data-go="news">ข่าวทั้งหมด</button></section>` : ""}
 </div></div>`;
};

V.daily = () => {
  const t = today(), d = vDate.daily || t, defs = S.daily.defs, log = S.daily.log[d] || {}, n = defs.filter((x) => log[x.id]).length, cells = [];
  for (let i = 34; i >= 0; i--) { const dd = addD(t, -i), l = S.daily.log[dd] || {}, c = defs.filter((x) => l[x.id]).length; cells.push({ dd, c }); }
  return `<div class="head"><h2>เช็กลิสต์ประจำวัน <small>${n}/${defs.length}</small></h2></div>${dayNav("daily", d)}
 <div class="two"><section class="card"><p class="meta">${d === t ? "วันนี้" : thL(d)} · ติ๊กใหม่ทุกวัน</p><div class="meter"><i style="width:${defs.length ? (n / defs.length) * 100 : 0}%"></i></div>
 <ul class="checks">${defs.map((x) => `<li><label><input type="checkbox" data-chk="${d}|${x.id}" ${log[x.id] ? "checked" : ""}><span><b>${esc(x.text)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span></label></li>`).join("") || `<li class="meta">ยังไม่มีรายการ เพิ่มได้ด้านล่าง</li>`}</ul></section>
 <section class="card"><h3>35 วันที่ผ่านมา</h3><div class="streak">${cells.map((c) => `<button type="button" data-shift="daily|=${c.dd}" class="s${defs.length ? Math.round((c.c / defs.length) * 4) : 0} ${c.dd === d ? "sel" : ""}" aria-label="${thD(c.dd)} ทำได้ ${c.c} ข้อ"></button>`).join("")}</div><p class="meta">ช่องเข้มสุด = ทำครบทุกข้อ · แตะช่องเพื่อดูวันนั้น</p></section></div>
 <details class="card"><summary>แก้รายการเช็กลิสต์</summary><ul class="plain">${defs.map((x) => `<li><span>${esc(x.text)}</span><button class="x" data-del="dailydef|${x.id}" aria-label="ลบข้อ ${esc(x.text)}">×</button></li>`).join("")}</ul><form class="row" data-form="dailydef"><input name="t" placeholder="ข้อใหม่" aria-label="ข้อใหม่" required><button class="btn">เพิ่ม</button></form></details>`;
};

V.secretary = () => `<details class="card"><summary>คู่มือเอกสารขอไฟฟ้า / ประปา (${S.manuals.items.length})</summary><p class="meta">พิมพ์งานที่มีคำว่า "ไฟถาวร" "ประปาชั่วคราว" "เงินประกันไฟ" แล้วปุ่มคู่มือจะขึ้นที่การ์ดงานเอง</p><p class="tip">หนังสือมอบอำนาจแยกเรื่องละ 1 ชุด อากรแสตมป์เรื่องละ 10 บาท · ทำทั้งไฟและน้ำ (ถาวร + รับเงินประกันคืน) = 4 ชุด รวม 40 บาท</p><div class="row">${S.manuals.items.map((m) => `<button type="button" class="btn ghost sm" data-man="${m.id}|">${esc(m.title)}</button>`).join("")}<button type="button" class="btn ghost sm" data-manedit="">+ คู่มือใหม่</button></div></details>` + listView("secretary");
["projects", "content", "trips", "stock"].forEach((k) => (V[k] = () => listView(k)));
// สำรองไว้ ถ้าเปิดหมวด todo ผ่านระบบเดิม
V.todo = () => listView("todo");

V.sites = () => `<div class="head"><h2>บันทึกออกหน้างาน</h2><button class="btn" data-new="sites">+ หน้างานใหม่</button></div>` + (S.sites.items.map((s) => {
  const logs = (s.logs || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1)), fl = logs.filter((l) => l.flag).length, last = logs[logs.length - 1];
  return `<article class="card"><div class="head"><div><h3>${esc(s.text)}</h3><p class="meta">${esc([s.job, s.place].filter(Boolean).join(" · "))}</p></div><button class="icon" data-edit="sites|${s.id}" aria-label="แก้ไขหน้างาน">✎</button></div>
 <div class="chips">${s.status ? pill(s.status, "g") : ""}${pill("เข้าหน้างาน " + logs.length + " วัน")}${fl ? pill("เกินกำหนด " + fl + " วัน", "r") : ""}${last ? pill("ล่าสุด " + thD(last.date)) : ""}</div>${s.cond ? `<p class="warnln">${esc(s.cond)}</p>` : ""}${logs.length ? `<div class="expbar"><button type="button" class="btn ghost sm" data-xpng="${esc(s.id)}">ส่งออกเป็นรูปตาราง</button><button type="button" class="btn ghost sm" data-xcsv="${esc(s.id)}">ส่งออก Excel (CSV)</button></div>` : ""}
 ${logs.length ? `<ol class="loglist">${logs.map((l, i) => `<li class="${l.flag ? "flag" : ""}"><span><b>${i + 1}. ${thD(l.date)} ${yr(pd(l.date).getFullYear()) % 100} · ${DAYS[pd(l.date).getDay()]}</b>${esc(l.detail)}<small>${esc([l.person, l.status, l.note].filter(Boolean).join(" · "))}</small>${photosHtml(s.id, l)}</span>${l.flag ? pill("เกินกำหนด", "r") : ""}<span class="rowacts"><button type="button" class="btn ghost sm" data-logedit="${esc(s.id)}|${esc(l.id)}" aria-label="แก้ไขแถวนี้" title="แก้ไขแถวนี้">✎</button><button type="button" class="btn ghost sm" data-photo="${esc(s.id)}|${esc(l.id)}" aria-label="แนบรูป">📷</button><button class="x" data-del="sitelog|${s.id}|${l.id}" aria-label="ลบแถว">×</button></span></li>`).join("")}</ol><div class="scroll logs"><table><thead><tr><th>#</th><th>วันที่</th><th>รายละเอียดงาน</th><th>ผู้รับผิดชอบ</th><th>สถานะ</th><th>หมายเหตุ</th><th><span hidden>แก้ไข / ลบ</span></th></tr></thead><tbody>${logs.map((l, i) => `<tr class="${l.flag ? "flag" : ""}"><td data-l="ลำดับ">${i + 1}</td><td data-l="วันที่">${thD(l.date)} ${yr(pd(l.date).getFullYear()) % 100}<br><small>${DAYS[pd(l.date).getDay()]}</small></td><td data-l="รายละเอียด">${esc(l.detail)}${photosHtml(s.id, l)}</td><td data-l="ผู้รับผิดชอบ">${esc(l.person || "")}</td><td data-l="สถานะ">${esc(l.status || "")}</td><td data-l="หมายเหตุ">${esc(l.note || "")}${l.flag ? " " + pill("เกินกำหนด", "r") : ""}</td><td data-l=""><span class="rowacts"><button type="button" class="btn ghost sm" data-logedit="${esc(s.id)}|${esc(l.id)}" aria-label="แก้ไขแถวนี้" title="แก้ไขแถวนี้">✎</button><button type="button" class="btn ghost sm" data-photo="${esc(s.id)}|${esc(l.id)}" aria-label="แนบรูป">📷</button><button class="x" data-del="sitelog|${s.id}|${l.id}" aria-label="ลบแถว">×</button></span></td></tr>`).join("")}</tbody></table></div>` : ""}
 <details><summary class="btn ghost sm" style="margin-top:10px">+ บันทึกวันเข้าหน้างาน</summary><form class="grid2" data-form="sitelog|${s.id}"><label>วันที่<input type="date" name="date" value="${today()}" required></label><label>รายละเอียดงาน<input name="detail" required></label><label>ผู้รับผิดชอบ<input name="person" value="${esc(last ? last.person : "")}"></label><label>สถานะ<select name="status"><option>เสร็จ</option><option>กำลังทำ</option><option>เลื่อน</option></select></label><label>หมายเหตุ<input name="note"></label><label class="ck"><input type="checkbox" name="flag"> เกินกำหนด / คิดเพิ่ม</label><button class="btn">บันทึก</button></form></details></article>`;
}).join("") || empty("ยังไม่มีหน้างาน"));

V.cal = () => {
  const t = today(), m = calM || t.slice(0, 7), [Y, Mo] = m.split("-").map(Number), lead = new Date(Y, Mo - 1, 1).getDay(), n = new Date(Y, Mo, 0).getDate(), sel = calSel || t, M = calEvents(), cells = [];
  for (let i = lead; i > 0; i--) cells.push(addD(m + "-01", -i)); for (let i = 1; i <= n; i++) cells.push(m + "-" + z(i)); while (cells.length % 7) cells.push(addD(cells[cells.length - 1], 1));
  const prev = ymd(new Date(Y, Mo - 2, 1)).slice(0, 7), next = ymd(new Date(Y, Mo, 1)).slice(0, 7), list = M[sel] || [];
  return `<div class="head"><h2>${MONL[Mo - 1]} ${yr(Y)}</h2><div class="row" style="margin:0"><button type="button" class="btn ghost sq" data-calm="${prev}" aria-label="เดือนก่อน">‹</button><button type="button" class="btn ghost" data-calm="${t.slice(0, 7)}">เดือนนี้</button><button type="button" class="btn ghost sq" data-calm="${next}" aria-label="เดือนถัดไป">›</button></div></div>
 <div class="legend">${KIND.map((k, i) => `<span><i class="k${i}"></i>${k}</span>`).join("")}<span><i class="k5"></i>To-do / คอนเทนต์</span><span><i class="k6"></i>หน้างาน</span></div>
 <div class="cal">${DS.map((d, i) => `<div class="dh ${i === 0 ? "sun" : ""}">${d}</div>`).join("")}${cells.map((d) => { const ev = M[d] || []; return `<button type="button" class="d ${d.slice(0, 7) !== m ? "out" : ""} ${d === t ? "today" : ""} ${d === sel ? "sel" : ""}" data-day="${d}" aria-label="${thD(d)} มี ${ev.length} รายการ"><span class="n">${+d.slice(8)}</span><span class="evs">${ev.slice(0, 3).map((e) => `<span class="ev k${e.k} ${e.done ? "dn" : ""}"><i></i><b>${esc(e.t)}</b></span>`).join("")}${ev.length > 3 ? `<span class="more">+${ev.length - 3}</span>` : ""}</span></button>`; }).join("")}</div>
 <section class="card"><h3>${thL(sel)}</h3>${list.length ? `<ul class="plain">${list.map((e) => `<li><i class="dot k${e.k}"></i><span>${esc(e.t)}${e.note ? `<small>${esc(e.note)}</small>` : ""}</span>${e.src === "ev" ? `<button class="x" data-del="ev|${e.id}" aria-label="ลบนัดนี้">×</button>` : `<small class="meta">${SRC[e.src]}</small>`}</li>`).join("")}</ul>` : `<p class="meta">ยังไม่มีอะไรในวันนี้</p>`}
 <form class="grid2" data-form="ev|${sel}"><label>เรื่อง<input name="text" required></label><label>เวลา<input type="time" name="time"></label><label>ประเภท<select name="kind">${KIND.map((k) => `<option>${k}</option>`).join("")}</select></label><label>ถึงวันที่ (ถ้าหลายวัน)<input type="date" name="end" min="${sel}"></label><button class="btn">+ เพิ่มในวันนี้</button></form></section>`;
};

V.baht = () => {
  const t = today(), d = vDate.baht || t, m = d.slice(0, 7), B = +S.settings.budget || 50, list = S.baht.items.filter((b) => b.date === d), sp = bahtSum(d), left = B - sp, st = monthStats(m);
  return `<div class="head"><h2>จดค่ากิน <small>งบวันละ ${num(B)} บาท</small></h2></div>${dayNav("baht", d)}
 <div class="two"><section class="card"><p class="meta">${d === t ? "เหลือใช้วันนี้" : "เหลือของวันที่ " + thD(d)}</p><p class="big ${left < 0 ? "neg" : ""}">${num(left)} <small>บาท</small></p>
 <div class="meter"><i class="${left < 0 ? "over" : ""}" style="width:${Math.min(100, (sp / B) * 100)}%"></i></div><p class="meta">ใช้ไป ${num(sp)} จาก ${num(B)} บาท${left < 0 ? " · เกิน " + num(-left) + " บาท พรุ่งนี้ค่อยประหยัดเพิ่ม" : ""} · ประหยัดที่ราคา ไม่ใช่กินน้อยจนหิว</p>
 <form class="row" data-form="baht|${d}"><input name="amt" type="number" inputmode="decimal" min="0" step="any" placeholder="บาท" aria-label="จำนวนเงิน" required style="flex:0 1 110px"><input name="note" placeholder="กินอะไร (ไม่ใส่ก็ได้)" aria-label="กินอะไร"><button class="btn">จด</button></form>
 <ul class="plain">${list.map((b) => `<li><span>${esc(b.note || "ค่ากิน")}</span><b>${num(b.amount)} บาท</b><button class="x" data-del="baht|${b.id}" aria-label="ลบรายการ">×</button></li>`).join("") || `<li class="meta">ยังไม่ได้จด ถ้าไม่ได้ซื้ออะไรก็จด 0 บาท</li>`}</ul></section>
 <section class="card"><h3>${MONL[+m.slice(5) - 1]}: ใช้ไป ${num(st.spent)} จากงบ ${num(st.btd)} บาท</h3><p class="meta">${st.spent <= st.btd ? "อยู่ในงบ เหลือ " + num(st.btd - st.spent) + " บาท" : "เกินงบ " + num(st.spent - st.btd) + " บาท"} · จดแล้ว ${st.logged}/${st.elapsed} วัน · เฉลี่ยวันละ ${num(Math.round(st.avg))} บาท · งบทั้งเดือน ${num(st.full)}</p>${bahtChart(m, d)}</section></div>
 <details class="card"><summary>ตั้งค่างบ</summary><label>งบกินต่อวัน (บาท)<input type="number" min="0" data-set="settings.budget" value="${esc(B)}"></label></details>`;
};

V.food = () => {
  const t = today(), d = vDate.food || t, list = S.food.items.filter((f) => f.date === d), k = list.reduce((a, f) => a + (+f.kcal || 0), 0), su = list.reduce((a, f) => a + (+f.sugar || 0), 0), by = {};
  S.food.items.forEach((f) => { const n = daysTo(f.date); if (n > -7 && n <= 0) by[f.date] = (by[f.date] || 0) + (+f.kcal || 0); }); const vs = Object.values(by), avg = vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : 0;
  return `<div class="head"><h2>แคลอรีและน้ำตาล</h2></div>${dayNav("food", d)}
 <div class="tiles"><div class="tile"><span>พลังงาน</span><b>${num(k)}</b><small>kcal</small></div><div class="tile ${su > 24 ? "bad" : ""}"><span>น้ำตาล</span><b>${num(su)}</b><small>กรัม · ไม่ควรเกิน 24</small></div><div class="tile"><span>เฉลี่ย 7 วัน</span><b>${avg ? num(avg) : "–"}</b><small>kcal ต่อวันที่จด</small></div></div>
 ${su > 24 ? `<p class="warnln">น้ำตาลเกินแล้ววันนี้ ลองสั่งชาไทยหรือชาเขียวหวาน 25% ลดได้เกือบ 30 กรัมต่อแก้ว</p>` : ""}
 <div class="two"><section class="card"><h3>รายการ${d === t ? "วันนี้" : " " + thD(d)}</h3><ul class="plain">${list.map((f) => `<li><span>${esc(f.name)}<small>${num(f.kcal)} kcal${f.sugar ? " · น้ำตาล " + f.sugar + " ก." : ""}</small></span><button class="x" data-del="food|${f.id}" aria-label="ลบ">×</button></li>`).join("") || `<li class="meta">ยังไม่ได้บันทึก</li>`}</ul>
 <form class="grid2" data-form="foodman|${d}"><label>ชื่ออาหาร<input name="name" required></label><label>kcal<input name="kcal" type="number" min="0" required></label><label>น้ำตาล (กรัม)<input name="sugar" type="number" min="0"></label><button class="btn">เพิ่ม</button></form></section>
 <section class="card"><h3>เครื่องดื่ม</h3><form class="grid2" data-form="drink|${d}"><label>เมนู<select name="n">${Object.keys(DRINKS).map((n) => `<option>${n}</option>`).join("")}</select></label><label>ความหวาน<select name="sw">${SWEET.map(([l, v]) => `<option value="${v}" ${v === 0.25 ? "selected" : ""}>${l}</option>`).join("")}</select></label><label>ขนาดแก้ว<select name="sz"><option value="16">16 oz</option><option value="22">22 oz</option></select></label><button class="btn">เพิ่มเครื่องดื่ม</button></form><p class="meta">ชาไทย 16 oz หวานปกติ ≈ ${drinkCalc("ชาไทย", 1, "16").sugar} ก. · หวาน 25% ≈ ${drinkCalc("ชาไทย", 0.25, "16").sugar} ก.</p></section></div>
 <section class="card"><h3>เมนูสำเร็จรูป (แตะเพื่อเพิ่ม)</h3><input data-fq="1" placeholder="ค้นหาเมนู" value="${esc(foodQ)}" aria-label="ค้นหาเมนู"><div class="seg scroll">${FCATS.map((c) => `<button type="button" class="${c === foodCat ? "on" : ""}" data-fcat="${c}">${c}</button>`).join("")}</div><div class="fgrid" id="fgrid" data-lenis-prevent>${fgrid()}</div></section>`;
};

V.novel = () => {
  const N = S.novel, t = today(), ch = N.chapters, done = ch.filter((c) => c.done && !c.intro).length, tot = +N.total || 0, dl = daysTo(N.deadline), rem = tot ? Math.max(0, tot - done) : 0, dr = S.drawing.items.slice().sort((a, b) => (a.date < b.date ? 1 : -1)), mm = dr.filter((x) => x.date.slice(0, 7) === t.slice(0, 7)), wk = dr.filter((x) => daysTo(x.date) > -7), mins = (a) => a.reduce((s, x) => s + (+x.min || 0), 0);
  return `<section class="card nv-st"><h2>สตูดิโอนิยาย Dream Again</h2>
 <p>เขียนต้นฉบับ จัดหน้า และอ่านแบบพลิกหน้าได้ในสตูดิโอ</p>
 <a class="btn" href="${STUDIO}" target="_blank" rel="noopener">เปิดสตูดิโอเขียนนิยาย ↗</a>
 ${N.studio ? `<p class="meta"><span>ดึงบทล่าสุด</span> <span translate="no">${esc(N.studio.title)} · ${thD(String(N.studio.at).slice(0, 10))} · ${num(ch.reduce((a, c) => a + (+c.chars || 0), 0))}</span> <span>ตัวอักษร</span></p>` : ""}
 <details><summary>ดึงรายชื่อบทจากสตูดิโอ</summary>
 <ol class="nv-how"><li>ในสตูดิโอ เปิดเมนู “ตั้งค่า”</li><li>กด “สำรองข้อมูลทั้งหมด (JSON)” เพื่อบันทึกไฟล์ลงเครื่อง</li><li>กลับมาเลือกไฟล์นั้นที่นี่</li></ol>
 <label>เลือกไฟล์ .json จากสตูดิโอ<input type="file" id="nvfile" accept=".json,application/json,text/plain"></label>
 <label>ถ้าสตูดิโอให้คัดลอกแทน วางข้อความที่นี่<textarea id="nvtext" rows="3"></textarea></label><button type="button" class="btn ghost sm" data-nvsync="1">ดึงบทจากข้อความ</button>
 <p class="tip">เก็บแค่ชื่อเล่ม ชื่อบท และจำนวนตัวอักษร ไม่เก็บเนื้อเรื่อง บทที่ติ๊กไว้แล้วไม่หาย</p></details></section>
 <div class="two"><section class="card"><h2>${esc(N.title)}</h2><p class="meta">เป้า: จบภายใน ${thD(N.deadline)} ${yr(pd(N.deadline).getFullYear())} · ${dl >= 0 ? "เหลืออีก " + dl + " วัน" : "เลยเส้นตายแล้ว"}</p>
 <p class="big">${done}<small> ${tot ? "/ " + tot + " บท" : "บทที่เขียนเสร็จ"}</small></p>
 ${tot ? `<div class="meter"><i style="width:${Math.min(100, (done / tot) * 100)}%"></i></div><p class="meta">${rem ? "เหลือ " + rem + " บท" + (dl > 0 ? " · ต้องได้ประมาณ " + ((rem / dl) * 7).toFixed(1) + " บทต่อสัปดาห์" : "") : "ครบทุกบทแล้ว เก่งมาก"}</p>` : `<p class="tip">ใส่จำนวนบทของภาค 1 ด้านล่าง แล้วจะคำนวณให้ว่าต้องเขียนสัปดาห์ละกี่บท</p>`}
 <div class="chaps">${ch.map((c) => `<label class="chap ${c.done ? "on" : ""}"><input type="checkbox" data-chap="${c.id}" ${c.done ? "checked" : ""}><span translate="no">${esc(c.name)}</span>${c.chars ? `<small>${num(c.chars)}</small>` : ""}</label>`).join("")}<button type="button" class="btn ghost sm" data-addchap="1">+ บทถัดไป</button></div>
 <div class="grid2"><label>ภาค 1 มีทั้งหมดกี่บท (ไม่นับบทนำ)<input type="number" min="0" data-set="novel.total" value="${tot || ""}"></label><label>เส้นตาย<input type="date" data-set="novel.deadline" value="${esc(N.deadline)}"></label></div>
 ${okUrl(N.link) ? `<p><a href="${esc(N.link)}" target="_blank" rel="noopener">เปิดต้นฉบับนิยาย</a></p>` : ""}</section>
 <section class="card"><h2>บันทึกการวาดรูป</h2><div class="tiles"><div class="tile"><span>7 วันนี้</span><b>${wk.length}</b><small>รูป · ${mins(wk)} นาที</small></div><div class="tile"><span>เดือนนี้</span><b>${mm.length}</b><small>รูป · ${mins(mm)} นาที</small></div></div>
 <form class="grid2" data-form="draw"><label>วันที่<input type="date" name="date" value="${t}" required></label><label>วาดอะไร<input name="what" required placeholder="เช่น ภาพประกอบบทที่ 15"></label><label>ใช้เวลา (นาที)<input type="number" name="min" min="0"></label><button class="btn">บันทึก</button></form>
 <ul class="plain">${dr.slice(0, 12).map((x) => `<li><span>${esc(x.what)}<small>${thD(x.date)}${x.min ? " · " + x.min + " นาที" : ""}</small></span><button class="x" data-del="draw|${x.id}" aria-label="ลบ">×</button></li>`).join("") || `<li class="meta">ยังไม่มีบันทึก วาดเสร็จแล้วมาจดกัน</li>`}</ul></section></div>`;
};

V.exercise = () => {
  const E = S.exercise, t = today(), dow = pd(t).getDay(), w = E.weights.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), last = w.length ? +w[w.length - 1].kg : null, wk = E.logs.filter((l) => daysTo(l.date) > -7), logs = E.logs.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 10);
  return `<div class="tiles"><div class="tile"><span>น้ำหนักล่าสุด</span><b>${last ?? "–"}</b><small>กก.${w.length ? " · " + thD(w[w.length - 1].date) : ""}</small></div><div class="tile"><span>อีกถึงเป้า</span><b>${last != null ? Math.max(0, last - E.goal).toFixed(1) : "–"}</b><small>เป้า ${esc(E.goal)} กก.</small></div><div class="tile"><span>7 วันนี้ออกกำลัง</span><b>${wk.length}</b><small>ครั้ง · ${wk.reduce((a, l) => a + (+l.min || 0), 0)} นาที</small></div></div>
 <div class="two"><section class="card"><h2>น้ำหนักเทียบเป้า</h2><div class="wchart" id="wchart"></div>
 <form class="row" data-form="kg"><input name="kg" type="number" step="0.05" min="20" placeholder="น้ำหนักวันนี้ (กก.)" aria-label="น้ำหนักวันนี้" required><button class="btn">บันทึก</button></form>
 <label>เป้าหมาย (กก.)<input type="number" step="0.5" data-set="exercise.goal" value="${esc(E.goal)}"></label></section>
 <section class="card"><h2>ตารางประจำสัปดาห์</h2><ul class="week">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<li class="${i === dow ? "on" : ""}"><b>${DAYS[i]}${i === dow ? " · วันนี้" : ""}</b><input data-plan="${i}" value="${esc(E.plan[i])}" aria-label="แผนวัน${DAYS[i]}"></li>`).join("")}</ul></section></div>
 <section class="card"><h2>บันทึกการออกกำลัง</h2><form class="grid2" data-form="exlog"><label>วันที่<input type="date" name="date" value="${t}" max="${t}" required></label><label>ทำอะไร<select name="type">${Object.keys(MET).map((k) => `<option>${k}</option>`).join("")}</select></label><label>ใช้เวลา (นาที)<input type="number" name="min" min="1" required></label><label>ระยะทาง (กม.)<input type="number" step="0.1" name="km" min="0"></label><label>รายละเอียด<input name="detail" placeholder="เช่น ดันกำแพง 60 ครั้ง"></label><button class="btn">บันทึก</button></form>
 <ul class="plain">${logs.map((l) => `<li><span>${esc(l.detail || l.type)}<small>${thD(l.date)} · ${esc(l.type)}${l.min ? " · " + l.min + " นาที" : ""}${l.km ? " · " + l.km + " กม." : ""}${l.kcal ? " · ~" + l.kcal + " kcal" : ""}</small></span><button class="x" data-del="exlog|${l.id}" aria-label="ลบ">×</button></li>`).join("") || `<li class="meta">ยังไม่มีบันทึก</li>`}</ul></section>
 ${w.length ? `<details class="card"><summary>ประวัติน้ำหนัก (${w.length})</summary><ul class="plain">${w.slice().reverse().map((x) => `<li><span>${thD(x.date)}</span><b>${x.kg} กก.</b><button class="x" data-del="weight|${x.date}" aria-label="ลบ">×</button></li>`).join("")}</ul></details>` : ""}`;
};
function drawW() {
  const s = $("#wchart"); if (!s) return; const w = S.exercise.weights.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), G = +S.exercise.goal || 0;
  if (w.length < 2) { s.innerHTML = `<p class="meta">ชั่งน้ำหนักอย่างน้อย 2 วัน แล้วกราฟจะขึ้นตรงนี้${w.length ? " · ตอนนี้มี " + w[0].kg + " กก. เมื่อ " + thD(w[0].date) : ""}</p>`; return; }
  const W = s.clientWidth || 300, H = s.clientHeight || 190, p = { l: 36, r: 50, t: 14, b: 26 }, pts = w.slice(-30), vs = pts.map((x) => +x.kg).concat(G), mn = Math.floor(Math.min(...vs) - 0.5), mx = Math.ceil(Math.max(...vs) + 0.5);
  const X = (i) => p.l + ((W - p.l - p.r) * i) / (pts.length - 1), Y = (v) => p.t + (H - p.t - p.b) * (1 - (v - mn) / (mx - mn)), lp = pts[pts.length - 1];
  s.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="น้ำหนัก ${pts.length} ครั้งล่าสุด ล่าสุด ${lp.kg} กก. เป้า ${G} กก."><line x1="${p.l}" x2="${W - p.r}" y1="${Y(mx)}" y2="${Y(mx)}" stroke="rgba(36,64,42,.15)"/><line x1="${p.l}" x2="${W - p.r}" y1="${Y(mn)}" y2="${Y(mn)}" stroke="rgba(36,64,42,.15)"/><text x="${p.l - 6}" y="${Y(mx) + 4}" text-anchor="end">${mx}</text><text x="${p.l - 6}" y="${Y(mn) + 4}" text-anchor="end">${mn}</text>
 <line x1="${p.l}" x2="${W - p.r}" y1="${Y(G)}" y2="${Y(G)}" stroke="#C9A24A" stroke-width="2" stroke-dasharray="6 5"/><text x="${W - p.r + 4}" y="${Y(G) + 4}">เป้า ${G}</text>
 <path d="${pts.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(+x.kg).toFixed(1)).join("")}" fill="none" stroke="#24402A" stroke-width="2.5" stroke-linejoin="round"/>${pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(+x.kg)}" r="3.5" fill="#24402A"/>`).join("")}
 <text x="${X(pts.length - 1) + 6}" y="${Y(+lp.kg) - 6}">${lp.kg}</text><text x="${p.l}" y="${H - 6}">${thD(pts[0].date)}</text><text x="${W - p.r}" y="${H - 6}" text-anchor="end">${thD(lp.date)}</text></svg>`;
}
const wro = new ResizeObserver(() => drawW());

V.money = () => {
  const M = S.money, G = [["now", "เงินเดือนนี้"], ["year", "ก่อนปีใหม่"], ["later", "หลังหนี้บางลง"]];
  return `<div class="head"><h2>เป้าเงินและเป้าหมาย</h2></div><div class="two">${M.plan.length ? `<section class="card"><h3>แผนเงินเดือนนี้</h3><dl class="money">${M.plan.map((r) => `<div class="${r.sum ? "sum" : ""}"><dt>${esc(r.label)}</dt><dd>${esc(r.amount)}</dd></div>`).join("")}</dl></section>` : ""}
 ${G.map(([g, l]) => { const it = M.items.filter((x) => x.group === g), n = it.filter((x) => x.done).length; return `<section class="card"><h3>${l} <small>${n}/${it.length}</small></h3><ul class="checks">${it.map((x) => `<li><label><input type="checkbox" data-money="${x.id}" ${x.done ? "checked" : ""}><span><b>${esc(x.text)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ""}</span></label><button class="x" data-del="money|${x.id}" aria-label="ลบ">×</button></li>`).join("")}</ul><form class="row" data-form="money|${g}"><input name="t" placeholder="เพิ่มเป้าหมาย" aria-label="เพิ่มใน${l}" required><button class="btn sm">เพิ่ม</button></form></section>`; }).join("")}</div>`;
};

V.news = () => {
  const N = S.news, it = N.items.slice().sort((a, b) => (b.level === "warn") - (a.level === "warn"));
  return `<div class="head"><h2>ข่าวเช้า</h2><small class="meta">${N.updatedAt ? "อัปเดต " + esc(new Date(N.updatedAt).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })) : "รายงานเช้าจะมาอัปเดตตรงนี้"}</small></div>
 <div class="news">${it.map((n) => `<article class="card ${n.level === "warn" ? "warn" : ""}"><div>${pill(n.cat || "ข่าว", n.level === "warn" ? "r" : "g")}${n.fake ? pill("ข่าวปลอม", "r") : ""}</div><h3 style="margin-top:6px">${esc(n.title)}</h3><p class="meta">${esc(n.summary)}</p>${okUrl(n.url) ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">อ่านต่อ (${esc(n.source || "แหล่งข่าว")})</a>` : ""}</article>`).join("") || empty("ยังไม่มีข่าว")}</div>`;
};

// ---------- คลัง Prompt ----------
let pCat = "ทั้งหมด", pQ = "";
const SAMPLE_PROMPT = { title: "ตัวอักษรลอยขึ้นทีละคำ (ตัวอย่าง)", cat: "Motion graphics", text: "สร้างวิดีโอ motion graphics ความยาว 8 วินาที อัตราส่วน 9:16 เป็นไฟล์ HTML หน้าเดียวที่เล่นอัตโนมัติ\n\nเนื้อหา: ประโยค \"[ใส่ประโยคของคุณ]\"\n\nลักษณะ:\n- พื้นหลังสีครีมอ่อน มีแสงไล่เฉดจางๆ\n- คำขึ้นมาทีละคำ ลอยจากด้านล่างพร้อมเบลอแล้วค่อยชัด ห่างกันคำละ 0.25 วินาที\n- คำสุดท้ายเป็นตัวเอียง มีเส้นขีดเส้นใต้วาดตามจากซ้ายไปขวา\n- ใช้ easing นุ่มๆ แบบ ease-out ไม่มีอะไรเด้ง\n- ฟอนต์ serif ตัวใหญ่ อยู่กลางจอ\n- จบด้วยภาพนิ่ง 2 วินาทีให้อ่านทัน\n\nขอโค้ดทั้งหมดในไฟล์เดียว ไม่ใช้ไลบรารีภายนอก", src: "", note: "แก้ข้อความในวงเล็บเหลี่ยมก่อนใช้" };
export async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch (e) { const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { /* เบราว์เซอร์ไม่ยอม */ } ta.remove(); return ok; } }
function pList() { const q = pQ.trim().toLowerCase(); return S.prompts.items.filter((p) => (pCat === "ทั้งหมด" || p.cat === pCat) && (!q || ((p.title || "") + " " + (p.text || "") + " " + (p.note || "")).toLowerCase().includes(q))).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || ((b.created || "") < (a.created || "") ? -1 : 1)); }
function pCard(p) {
  return `<article class="item"><div class="top"><button type="button" class="icon ${p.fav ? "pfav" : ""}" data-pfav="${esc(p.id)}" aria-label="${p.fav ? "เอาออกจากรายการโปรด" : "ติดดาว"}">${p.fav ? "★" : "☆"}</button><div class="grow"><div class="t">${esc(p.title)}</div><div>${p.cat ? pill(p.cat, "g") : ""}${p.used ? pill("ใช้ไป " + p.used + " ครั้ง") : ""}</div>${p.note ? line("โน้ต", p.note) : ""}${okUrl(p.src) ? `<p class="ln"><a href="${esc(p.src)}" target="_blank" rel="noopener">ที่มา / ต้นฉบับ</a></p>` : ""}</div><button class="icon" data-pedit="${esc(p.id)}" aria-label="แก้ไข prompt">✎</button></div>
 <pre class="ptext" id="pt-${esc(p.id)}">${esc(p.text)}</pre>
 <div class="row"><button type="button" class="btn" data-pcopy="${esc(p.id)}">คัดลอก prompt</button>${(p.text || "").split("\n").length > 6 || (p.text || "").length > 300 ? `<button type="button" class="btn ghost sm" data-pmore="${esc(p.id)}">ดูทั้งหมด</button>` : ""}</div></article>`;
}
const pListHtml = () => { const l = pList(); return l.length ? l.map(pCard).join("") : S.prompts.items.length ? empty("ไม่พบ prompt ที่ค้นหา") : `<p class="empty">ยังไม่มี prompt กด "+ เพิ่ม prompt" แล้ววางข้อความที่เจอมาได้เลย<br><button type="button" class="btn ghost sm" style="margin-top:10px" data-psample="1">ใส่ตัวอย่าง 1 อัน</button></p>`; };
V.prompts = () => {
  const cats = ["ทั้งหมด", ...new Set(S.prompts.items.map((p) => p.cat).filter(Boolean))];
  return `<div class="head"><h2>คลัง Prompt <small>${S.prompts.items.length} อัน</small></h2><button type="button" class="btn" data-pedit="">+ เพิ่ม prompt</button></div>
 <p class="meta">เก็บ prompt ที่เจอหรือเขียนเอง กด "คัดลอก prompt" แล้วไปวางในแชต Claude ได้เลย</p>
 <input data-pq="1" placeholder="ค้นหา prompt" value="${esc(pQ)}" aria-label="ค้นหา prompt">
 ${cats.length > 2 ? `<div class="seg scroll">${cats.map((c) => `<button type="button" class="${c === pCat ? "on" : ""}" data-pcat="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : `<div style="height:12px"></div>`}
 <div id="plist">${pListHtml()}</div>`;
};
function editPrompt(id) {
  const p = id ? find("prompts", id) : { title: "", cat: "", text: "", src: "", note: "" }; if (!p) return; const cats = [...new Set(S.prompts.items.map((x) => x.cat).filter(Boolean))];
  openSheet(`<form data-form="prompt|${id || ""}"><h3>${id ? "แก้ไข prompt" : "เพิ่ม prompt"}</h3><label>ชื่อ<input name="title" value="${esc(p.title)}" required placeholder="เช่น ตัวอักษรลอยขึ้น"></label><label>หมวด<input name="cat" list="pcats" value="${esc(p.cat || "")}" placeholder="เช่น Motion graphics"><datalist id="pcats">${cats.map((c) => `<option value="${esc(c)}">`).join("")}</datalist></label><label>ข้อความ prompt<textarea name="text" rows="10" required>${esc(p.text)}</textarea></label><label>ลิงก์ที่มา (ไม่ใส่ก็ได้)<input name="src" type="url" value="${esc(p.src || "")}" placeholder="https://"></label><label>โน้ต<input name="note" value="${esc(p.note || "")}"></label>
 <div class="actions"><button class="btn">บันทึก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button>${id ? `<button type="button" class="btn danger" data-del="prompt|${esc(id)}">ลบ</button>` : ""}</div></form>`);
}

// ---------- สมุดเที่ยว (ส่วนข้อมูล ฟอร์ม และไอคอน หน้าตาอยู่ใน React) ----------
export const stars = (n) => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
export const jList = () => S.journal.items.slice().sort((a, b) => ((a.date || "") < (b.date || "") ? 1 : -1));
export const WEA = { "แดด": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', "แดดมีเมฆ": '<path d="M8 3v1.5M3.2 5.7l1 1M12.8 5.7l-1 1M1.5 10.5H3"/><path d="M5 11a3.2 3.2 0 0 1 6-1.6"/><path d="M8.5 20h9a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.5A3.3 3.3 0 0 0 8.5 20z"/>', "มีเมฆ": '<path d="M7 18h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 7 18z"/>', "ฝน": '<path d="M7 14h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 7 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>', "หนาว": '<path d="M12 2v20M4 7l16 10M20 7L4 17M9 3l3 3 3-3M9 21l3-3 3 3"/>' };
export const MOOD = { "มีความสุข": '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4"/>', "ชิลล์": '<circle cx="12" cy="12" r="9"/><path d="M8 10.5c.6-.7 1.4-.7 2 0M14 10.5c.6-.7 1.4-.7 2 0M9 15h6"/>', "ตื่นเต้น": '<circle cx="12" cy="12" r="9"/><path d="M9 9.5h.01M15 9.5h.01M8.5 13.5h7a3.5 3.5 0 0 1-7 0z"/>', "เหนื่อยแต่คุ้ม": '<circle cx="12" cy="12" r="9"/><path d="M8 10h2.5M13.5 10H16M9.5 15.5c1.6-1 3.4-1 5 0"/>' };
export const tNo = (e, all) => { const Y = e.date ? yr(pd(e.date).getFullYear()) : "----"; return "T-" + Y + "-" + String(all.length - all.indexOf(e)).padStart(3, "0"); };
export function editJournal(id) {
  const e = id ? find("journal", id) : { title: "", from: "บ้าน", place: "", date: today(), end: "", weather: "", with: "", mood: "", desc: "", quote: "", story: "", rating: 5 }; if (!e) return;
  const sel = (n, o, v) => `<select name="${n}"><option value="">ไม่ระบุ</option>${o.map((x) => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("")}</select>`;
  openSheet(`<form data-form="journal|${esc(id || "")}"><h3>${id ? "แก้บันทึกทริป" : "ทริปใหม่"}</h3>
 <div class="grid2"><label>ออกเดินทางจาก<input name="from" value="${esc(e.from || "บ้าน")}"></label><label>ไปที่ไหน<input name="title" value="${esc(e.title)}" required placeholder="เช่น เชียงใหม่"></label></div>
 <label>สถานที่ / ที่อยู่ (ใช้เปิดเส้นทางใน Google Maps)<input name="place" value="${esc(e.place || "")}"></label>
 <div class="grid2"><label>วันไป<input type="date" name="date" value="${esc(e.date || "")}"></label><label>วันกลับ<input type="date" name="end" value="${esc(e.end || "")}"></label>
 <label>อากาศ${sel("weather", Object.keys(WEA), e.weather)}</label><label>ไปกับ<input name="with" list="jwith" value="${esc(e.with || "")}" placeholder="คนเดียว"><datalist id="jwith"><option value="คนเดียว"><option value="เพื่อน"><option value="ครอบครัว"><option value="แฟน"></datalist></label>
 <label>อารมณ์${sel("mood", Object.keys(MOOD), e.mood)}</label><label>ความประทับใจ<select name="rating">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}" ${+e.rating === n ? "selected" : ""}>${stars(n)} ${n} ดาว</option>`).join("")}</select></label></div>
 <label>คำสั้นๆ ตัวเขียน<input name="quote" value="${esc(e.quote || "")}" maxlength="60" placeholder="เช่น ฟ้าที่นี่สีอะไรนะ"></label>
 <label>สรุปสั้นๆ<input name="desc" value="${esc(e.desc || "")}" maxlength="140"></label>
 <label>บันทึกเรื่องราว<textarea name="story" rows="6">${esc(e.story || "")}</textarea></label>
 <div class="actions"><button class="btn">บันทึก</button><button type="button" class="btn ghost" data-close="1">ยกเลิก</button>${id ? `<button type="button" class="btn danger" data-del="journal|${esc(id)}">ลบทริปนี้</button>` : ""}</div></form>`);
}
async function uploadJ(jid, file) {
  const e = find("journal", jid); if (!e) return; const assets = await getCap("assets"); if (!assets) { toast("แนบรูปได้เฉพาะตอนเปิดในบัญชีเจ้าของ"); return; }
  toast("กำลังแนบรูป…"); let blob; try { blob = await shrink(file, 1600, 0.82); } catch (er) { if (file.size > 20 * 1024 * 1024) { toast("รูปใหญ่เกินไป"); return; } blob = file; }
  try { const r = await assets.upload(blob); bus.emit("photo", { jid, pid: r.id }); e.photos = (e.photos || []).concat(r.id); save("journal"); toast("แนบรูปแล้ว"); } catch (er) { toast("แนบรูปไม่สำเร็จ" + (er && er.code ? " (" + er.code + ")" : "")); }
}
export async function shareJ(id) {
  const e = find("journal", id); if (!e) return; const t = [e.title, e.place, e.date ? thL(e.date) : "", e.desc, e.story].filter(Boolean).join("\n");
  try { if (navigator.share) { await navigator.share({ title: e.title, text: t }); return; } } catch (er) { if (er && er.name === "AbortError") return; }
  toast((await copyText(t)) ? "คัดลอกบันทึกแล้ว วางส่งให้เพื่อนได้เลย" : "แชร์ไม่ได้");
}
export function toggleFavJ(id) { const e = find("journal", id); if (e) { e.fav = !e.fav; save("journal"); } }
export function delPhotoJ(jid, pid) { if (DEL.jphoto(jid, pid)) { save("journal"); toast("ลบรูปแล้ว"); } }

V.backup = () => `<div class="head"><h2>สำรองและย้ายข้อมูล</h2></div><div class="two">
<section class="card"><h3>ส่งออกข้อมูลทั้งหมด</h3><p>ได้ไฟล์ .json ที่เก็บทุกหมวดในเว็บนี้ ควรกดสัปดาห์ละครั้ง</p><p class="meta">${S.settings.lastBackup ? "สำรองล่าสุด " + thD(String(S.settings.lastBackup).slice(0, 10)) : "ยังไม่เคยสำรอง"}</p><div class="row"><button type="button" class="btn" data-export="file">ดาวน์โหลดไฟล์สำรอง</button><button type="button" class="btn ghost" data-export="text">แสดงเป็นข้อความ</button></div><textarea id="exout" hidden readonly rows="6" aria-label="ข้อมูลสำรอง"></textarea><button type="button" class="btn ghost sm" id="excopy" data-copy="exout" hidden>คัดลอกข้อความ</button></section>
<section class="card"><h3>นำเข้าไฟล์</h3><p>ใช้กู้คืนจากไฟล์สำรอง หรือย้ายค่ากินกับเช็กลิสต์จาก "ทูดูลิสต์เดิม" (กดส่งออกที่หน้านั้นก่อน แล้วเลือกไฟล์หรือวางข้อความที่นี่)</p><label>เลือกไฟล์ .json<input type="file" id="imfile" accept=".json,application/json,text/plain"></label><label>หรือวางข้อความ<textarea id="imtext" rows="4"></textarea></label><button type="button" class="btn" data-import="1">ตรวจข้อมูลก่อนนำเข้า</button><div id="impre"></div></section></div>`;

// ---------- วาดหน้า ----------
function render() {
  if (!root) return;
  try { root.innerHTML = (V[tab] || V.home)(); } catch (err) { root.innerHTML = `<p class="warnln">หน้านี้แสดงไม่ได้: ${esc(err.message)}</p>`; console.error(err); }
  wro.disconnect(); const wc = root.querySelector("#wchart"); if (wc) { wro.observe(wc); drawW(); }
}
export function mount(el, view) { root = el; tab = V[view] ? view : "home"; render(); }
export function unmount(el) { if (root === el) { root = null; wro.disconnect(); } }
function go(t, date) {
  if (date) vDate[t] = date;
  if (tab === t && root) { render(); return; }
  navigate(t === "home" ? "/" : "/" + t);
}
function tickDaily(date, id) { if (!S.daily.defs.some((x) => x.id === id)) return; const L = (S.daily.log[date] = S.daily.log[date] || {}); if (!L[id]) { L[id] = true; save("daily"); } }
function find(sec, id) { return S[sec].items.find((x) => x.id === id); }

// ---------- ใช้จาก React ----------
export function quickAdd(sec, text, date, priority) { FORMS.quick({ t: text, p: priority }, sec, date); }
export function setDone(sec, id, checked) {
  const x = find(sec, id); if (!x) return false; const was = sec === "todo" && dayDone(x.date || today());
  x.done = checked; const c = F[sec];
  if (c.done) { if (checked) x.status = c.done; else if (x.status === c.done) x.status = c.f.find((f) => f[0] === "status")[4][0]; }
  save(sec); schedule();
  if (sec === "todo" && checked && !was && dayDone(x.date || today())) bus.emit("celebrate");
  return true;
}
export function setStatus(sec, id, st) {
  const it = find(sec, id); if (!it) return; const was = sec === "todo" && dayDone(it.date || today());
  it.status = st; it.done = st === F[sec].done; save(sec); schedule();
  if (sec === "todo" && !was && dayDone(it.date || today())) bus.emit("celebrate");
}
export function moveLate() { const t = today(); let n = 0; S.todo.items.forEach((x) => { if (!closed(x) && x.date && x.date < t) { x.date = t; n++; } }); save("todo"); schedule(); toast("ย้าย " + n + " งานมาวันนี้แล้ว"); }

// ---------- ฟอร์ม ----------
const FORMS = {
  quick(fd, sec, date) { const c = F[sec], so = c.f.find((f) => f[0] === "status"), it = { id: uid(), text: String(fd.t || "").trim(), done: false, subs: [] }; if (so) it.status = so[4][0]; if (sec === "todo") { it.date = date || today(); it.priority = fd.p || "ปกติ"; } if (sec === "secretary") it.date = today(); if (!it.text) return; S[sec].items.push(it); save(sec); },
  subadd(fd, sec, id) { const it = find(sec, id); if (!it || !fd.t.trim()) return; (it.subs = it.subs || []).push({ id: uid(), text: fd.t.trim(), done: false }); save(sec); },
  edit(fd, sec, id) { const c = F[sec]; let it = id ? find(sec, id) : null; if (!it) { it = { id: uid(), done: false, subs: [] }; if (sec === "sites") it.logs = []; S[sec].items.push(it); } c.f.forEach(([k]) => { if (k in fd) it[k] = String(fd[k]).trim(); }); if (c.done) it.done = it.status === c.done; closeModal(); save(sec); },
  baht(fd, date) { const a = parseFloat(fd.amt); if (!(a >= 0)) return; S.baht.items.push({ id: uid(), date, amount: a, note: (fd.note || "").trim() }); save("baht"); tickDaily(date, "d2"); toast("จดแล้ว " + num(a) + " บาท"); },
  sxport(fd, sid, kind) { closeModal(); (kind === "png" ? exportPng : exportCsv)(sid, fd.from, fd.to); },
  sitelog(fd, sid, lid) {
    const s = find("sites", sid); if (!s) return;
    const v = { date: fd.date, detail: fd.detail.trim(), person: (fd.person || "").trim(), status: fd.status, note: (fd.note || "").trim(), flag: !!fd.flag };
    if (lid) { // แก้แถวเดิม (รูปที่แนบไว้ยังอยู่)
      const l = (s.logs || []).find((x) => x.id === lid); if (!l) { closeModal(); toast("ไม่พบรายการนี้แล้ว"); return; }
      Object.assign(l, v); closeModal(); save("sites"); toast("แก้ไขแล้ว"); return;
    }
    (s.logs = s.logs || []).push({ id: uid(), ...v }); save("sites");
  },
  ev(fd, date) { if (!fd.text.trim()) return; S.calendar.items.push({ id: uid(), date, end: fd.end && fd.end > date ? fd.end : "", time: fd.time || "", text: fd.text.trim(), kind: fd.kind }); save("calendar"); },
  dailydef(fd) { S.daily.defs.push({ id: "c" + uid(), text: fd.t.trim(), sub: "" }); save("daily"); },
  draw(fd) { S.drawing.items.push({ id: uid(), date: fd.date, what: fd.what.trim(), min: +fd.min || 0 }); save("drawing"); tickDaily(fd.date, "d4"); },
  kg(fd) { const k = +fd.kg; if (!(k > 0)) return; const t = today(); S.exercise.weights = S.exercise.weights.filter((x) => x.date !== t); S.exercise.weights.push({ date: t, kg: k }); save("exercise"); },
  exlog(fd) { const m = +fd.min || 0, km = +fd.km || 0; S.exercise.logs.push({ id: uid(), date: fd.date, type: fd.type, min: m, km, detail: (fd.detail || "").trim(), kcal: Math.round(((MET[fd.type] || 4) * curKg() * m) / 60), moves: [], sets: "" }); save("exercise"); },
  foodman(fd, date) { S.food.items.push({ id: uid(), date, name: fd.name.trim(), kcal: +fd.kcal || 0, sugar: +fd.sugar || 0 }); save("food"); },
  drink(fd, date) { const sw = +fd.sw, r = drinkCalc(fd.n, sw, fd.sz), l = SWEET.find((x) => x[1] === sw)[0]; S.food.items.push({ id: uid(), date, name: `${fd.n} ${fd.sz} oz (${l.startsWith("หวาน") ? l : "หวาน " + l})`, kcal: r.kcal, sugar: r.sugar, drink: 1 }); save("food"); },
  money(fd, g) { S.money.items.push({ id: "g" + uid(), group: g, text: fd.t.trim(), sub: "", done: false }); save("money"); },
  manual(fd, mid) { let m = mid ? S.manuals.items.find((x) => x.id === mid) : null; if (!m) { m = { id: "m-" + uid(), util: "", kind: "" }; S.manuals.items.push(m); } m.title = fd.title.trim(); m.keys = fd.keys.split(/[,\n]/).map((x) => x.trim()).filter(Boolean); m.sets = fd.sets.trim(); m.items = fd.items.split("\n").map((x) => x.trim()).filter(Boolean); m.note = fd.note.trim(); closeModal(); save("manuals"); },
  journal(fd, id) { let e = id ? find("journal", id) : null; if (!e) { e = { id: uid(), photos: [], fav: false, created: new Date().toISOString() }; S.journal.items.push(e); } ["title", "from", "place", "date", "end", "weather", "with", "mood", "desc", "quote", "story"].forEach((k) => (e[k] = String(fd[k] || "").trim())); e.rating = +fd.rating || 0; closeModal(); save("journal"); toast("บันทึกแล้ว"); bus.emit("journalSaved", e.id); },
  prompt(fd, id) { let p = id ? find("prompts", id) : null; if (!p) { p = { id: uid(), created: new Date().toISOString(), used: 0, fav: false }; S.prompts.items.push(p); } p.title = fd.title.trim(); p.cat = (fd.cat || "").trim(); p.text = fd.text; p.src = (fd.src || "").trim(); p.note = (fd.note || "").trim(); closeModal(); save("prompts"); toast("บันทึก prompt แล้ว"); }
};
const inScope = (el) => !!(el && el.closest && el.closest("[data-legacy],#modal"));
document.addEventListener("submit", (e) => {
  const f = e.target, k = f.dataset && f.dataset.form; if (!k || !inScope(f)) return; e.preventDefault();
  const fd = Object.fromEntries(new FormData(f)), [a, b, c] = k.split("|");
  if (FORMS[a]) { FORMS[a](fd, b, c); render(); }
});

// ---------- ลบ ----------
const DEL = {
  photo(sid, lid, pid) { const s = find("sites", sid), l = s && (s.logs || []).find((x) => x.id === lid); if (!l) return null; l.photos = (l.photos || []).filter((p) => p !== pid); deleteAsset(pid); return "sites"; },
  list(sec, id) { S[sec].items = S[sec].items.filter((x) => x.id !== id); closeModal(); return sec; },
  baht(id) { S.baht.items = S.baht.items.filter((x) => x.id !== id); return "baht"; },
  food(id) { S.food.items = S.food.items.filter((x) => x.id !== id); return "food"; },
  exlog(id) { S.exercise.logs = S.exercise.logs.filter((x) => x.id !== id); return "exercise"; },
  weight(d) { S.exercise.weights = S.exercise.weights.filter((x) => x.date !== d); return "exercise"; },
  draw(id) { S.drawing.items = S.drawing.items.filter((x) => x.id !== id); return "drawing"; },
  ev(id) { S.calendar.items = S.calendar.items.filter((x) => x.id !== id); return "calendar"; },
  sitelog(sid, lid) { const s = find("sites", sid); if (s) s.logs = (s.logs || []).filter((l) => l.id !== lid); closeModal(); return "sites"; },
  money(id) { S.money.items = S.money.items.filter((x) => x.id !== id); return "money"; },
  dailydef(id) { S.daily.defs = S.daily.defs.filter((x) => x.id !== id); return "daily"; },
  manual(id) { S.manuals.items = S.manuals.items.filter((x) => x.id !== id); closeModal(); return "manuals"; },
  journal(id) { const e = find("journal", id); if (e) (e.photos || []).forEach(deleteAsset); S.journal.items = S.journal.items.filter((x) => x.id !== id); closeModal(); bus.emit("journalDeleted", id); return "journal"; },
  jphoto(jid, pid) { const e = find("journal", jid); if (!e) return null; e.photos = (e.photos || []).filter((p) => p !== pid); deleteAsset(pid); return "journal"; },
  prompt(id) { S.prompts.items = S.prompts.items.filter((x) => x.id !== id); closeModal(); return "prompts"; }
};

// ---------- คลิก ----------
const ACT = {
  photo: (v) => { const [sid, lid] = v.split("|"); pickPhoto({ sid, lid }); },
  logedit: (v) => { const [sid, lid] = v.split("|"); editSiteLog(sid, lid); },
  pdel: (v, b) => ACT.del("photo|" + v, b),
  xpng: (v) => openExport(v, "png"),
  xcsv: (v) => openExport(v, "csv"),
  go: (v) => { const [t, d] = v.split("|"); if (t === "overdue") { scrollToEl(document.getElementById("od")); return; } go(t, d); },
  edit: (v) => { const [s, id] = v.split("|"); openEditor(s, id); },
  new: (v) => { const [s, d] = v.split("|"); openEditor(s, null, d ? { date: d } : s === "secretary" ? { date: today() } : {}); },
  st: (v) => { const [s, id, st] = v.split("|"); setStatus(s, id, st); render(); },
  subdel: (v) => { const [s, id, sid] = v.split("|"), it = find(s, id); if (!it) return; it.subs = (it.subs || []).filter((x) => x.id !== sid); save(s); render(); },
  man: (v) => { const [m, t] = v.split("|"); showManual(m, t); },
  manedit: (v) => editManual(v || null),
  copyman: async (v, b) => { const [mid, tid] = v.split("|"), m = S.manuals.items.find((x) => x.id === mid), it = tid ? find("secretary", tid) : null, c = (it && it.chk) || {}; if (!m) return; const txt = m.title + "\n" + (m.sets ? m.sets + "\n" : "") + m.items.map((x, i) => (c[m.id + ":" + i] ? "[x] " : "[ ] ") + x).join("\n"); b.textContent = (await copyText(txt)) ? "คัดลอกแล้ว" : "คัดลอกไม่ได้"; },
  shift: (v) => { const [k, n] = v.split("|"), cur = vDate[k] || today(); vDate[k] = n.startsWith("=") ? n.slice(1) : n === "0" ? today() : addD(cur, +n); render(); },
  movelate: () => { moveLate(); render(); },
  bar: (v, b) => { if (tab === "baht") { vDate.baht = v; render(); return; } const r = b.closest(".chart").querySelector("[data-readout]"), has = S.baht.items.some((x) => x.date === v); r.textContent = thL(v) + ": " + (has ? num(bahtSum(v)) + " บาท" : "ยังไม่จด"); },
  day: (v) => { calSel = v; render(); },
  calm: (v) => { calM = v; calSel = v === today().slice(0, 7) ? today() : v + "-01"; render(); },
  fcat: (v) => { foodCat = v; render(); },
  fadd: (v) => { const f = FOODS[+v]; if (!f) return; S.food.items.push({ id: uid(), date: vDate.food || today(), name: f[0], kcal: f[1], sugar: f[2] }); save("food"); render(); toast("เพิ่ม " + f[0]); },
  nvsync: () => novelSync($("#nvtext").value),
  addchap: () => { const n = S.novel.chapters.filter((c) => !c.intro).length + 1; S.novel.chapters.push({ id: "ch" + uid(), name: "บทที่ " + n, done: false }); save("novel"); render(); },
  filt: (v) => { const [s, k] = v.split("|"); filt[s] = k; render(); },
  close: () => closeModal(),
  export: (v) => doExport(v),
  copy: async (v, b) => { b.textContent = (await copyText($("#" + v).value)) ? "คัดลอกแล้ว" : "คัดลอกไม่ได้ กดค้างที่ข้อความแล้วเลือกคัดลอก"; },
  pcopy: async (v, b) => { const p = find("prompts", v); if (!p) return; if (await copyText(p.text)) { p.used = (p.used || 0) + 1; save("prompts"); b.textContent = "คัดลอกแล้ว ✓"; toast("คัดลอกแล้ว ไปวางในแชต Claude ได้เลย"); setTimeout(() => { if (b.isConnected) b.textContent = "คัดลอก prompt"; }, 2500); } else toast("คัดลอกไม่ได้ กด 'ดูทั้งหมด' แล้วกดค้างที่ข้อความเพื่อคัดลอก"); },
  pmore: (v, b) => { const el = document.getElementById("pt-" + v); if (!el) return; el.classList.toggle("open"); b.textContent = el.classList.contains("open") ? "ย่อ" : "ดูทั้งหมด"; },
  pedit: (v) => editPrompt(v || null),
  pfav: (v) => { const p = find("prompts", v); if (p) { p.fav = !p.fav; save("prompts"); render(); } },
  pcat: (v) => { pCat = v; render(); },
  psample: () => { S.prompts.items.push(Object.assign({ id: uid(), created: new Date().toISOString(), used: 0, fav: false }, SAMPLE_PROMPT)); save("prompts"); render(); },
  import: () => checkImport(),
  importok: () => applyImport(),
  del: (v, b) => {
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.dataset.txt = b.textContent; b.textContent = b.classList.contains("x") ? "ลบ?" : "แตะอีกครั้งเพื่อลบ"; setTimeout(() => { if (b.isConnected && b.classList.contains("armed")) { b.classList.remove("armed"); b.textContent = b.dataset.txt; } }, 3500); return; }
    const [k, ...a] = v.split("|"), key = DEL[k] && DEL[k](...a); if (key) { save(key); render(); toast("ลบแล้ว"); }
  }
};
const ORDER = Object.keys(ACT);
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || !inScope(b)) return;
  for (const k of ORDER) { if (b.dataset[k] !== undefined) { ACT[k](b.dataset[k], b, e); return; } }
});
document.getElementById("modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });
document.addEventListener("change", (e) => {
  const el = e.target, d = el.dataset;
  if (el.id === "photoIn") { if (el.files && el.files[0]) { const f = el.files[0]; el.value = ""; uploadPhoto(f); } return; }
  if (!inScope(el)) return;
  if (d.done) { const [s, id] = d.done.split("|"); setDone(s, id, el.checked); render(); }
  else if (d.sub) { const [s, id, sid] = d.sub.split("|"), it = find(s, id), sb = it && (it.subs || []).find((x) => x.id === sid); if (sb) { sb.done = el.checked; save(s); render(); } }
  else if (d.chk) { const [dt, id] = d.chk.split("|"), L = (S.daily.log[dt] = S.daily.log[dt] || {}); if (el.checked) L[id] = true; else delete L[id]; save("daily"); render(); }
  else if (d.mchk) { const [mid, tid, i] = d.mchk.split("|"), it = find("secretary", tid); if (!it) return; it.chk = it.chk || {}; it.chk[mid + ":" + i] = el.checked; save("secretary"); render(); showManual(mid, tid); }
  else if (d.money) { const x = S.money.items.find((i) => i.id === d.money); if (x) { x.done = el.checked; save("money"); render(); } }
  else if (d.chap) { const c = S.novel.chapters.find((i) => i.id === d.chap); if (c) { c.done = el.checked; c.date = el.checked ? today() : ""; save("novel"); render(); } }
  else if (d.set) { const [k, f] = d.set.split("."); S[k][f] = el.type === "number" ? (el.value === "" ? 0 : +el.value) : el.value; save(k); render(); }
  else if (d.plan !== undefined) { S.exercise.plan[+d.plan] = el.value.trim(); save("exercise"); }
  else if (d.pick) { vDate[d.pick] = el.value || today(); render(); }
  else if (el.id === "nvfile") { if (el.files && el.files[0]) el.files[0].text().then(novelSync).catch(() => toast("อ่านไฟล์ไม่ได้")); }
  else if (el.id === "imfile" && el.files && el.files[0]) { el.files[0].text().then((t) => { $("#imtext").value = t; checkImport(); }).catch(() => toast("อ่านไฟล์ไม่ได้")); }
});
document.addEventListener("input", (e) => {
  if (!inScope(e.target)) return;
  if (e.target.dataset.fq) { foodQ = e.target.value; $("#fgrid").innerHTML = fgrid(); }
  else if (e.target.dataset.pq) { pQ = e.target.value; $("#plist").innerHTML = pListHtml(); }
});

// ---------- ดึงบทจากสตูดิโอนิยาย ----------
function novelSync(raw) {
  if (!String(raw || "").trim()) { toast("เลือกไฟล์หรือวางข้อความก่อน"); return; }
  const b = readStudio(raw, S.novel.studio && S.novel.studio.id); if (!b) { toast("ไฟล์นี้ไม่ใช่ไฟล์สำรองจากสตูดิโอนิยาย หรือยังไม่มีบท"); return; }
  const n = mergeStudio(S.novel, b); save("novel"); render(); toast(T("ดึงมาแล้ว {a} บท เพิ่มใหม่ {b} บท", { a: b.chapters.length, b: n.added }));
}

// ---------- สำรอง / นำเข้า ----------
async function doExport(mode) {
  const data = {}; KEYS.forEach((k) => (data[k] = S[k])); const txt = JSON.stringify({ app: "To Do List", v: 1, exportedAt: new Date().toISOString(), data }, null, 1);
  if (mode === "file") {
    const dl = await getCap("downloads");
    if (dl) { try { await dl.save({ filename: "todolist-backup-" + today() + ".json", data: txt }); S.settings.lastBackup = new Date().toISOString(); save("settings"); render(); toast("บันทึกไฟล์แล้ว"); return; } catch (e) { if (e && e.code === "declined") { toast("ยกเลิกการดาวน์โหลด"); return; } } }
    toast("ดาวน์โหลดไม่ได้ในหน้านี้ เลยแสดงเป็นข้อความให้คัดลอกแทน");
  }
  const ta = $("#exout"); ta.hidden = false; ta.value = txt; $("#excopy").hidden = false; S.settings.lastBackup = new Date().toISOString(); save("settings");
}
function checkImport() {
  const box = $("#impre"), raw = ($("#imtext").value || "").trim(); pendingImport = null; if (!raw) { box.innerHTML = `<p class="warnln">ยังไม่มีข้อมูล เลือกไฟล์หรือวางข้อความก่อน</p>`; return; }
  let j; try { j = JSON.parse(raw); } catch (e) { box.innerHTML = `<p class="warnln">อ่านข้อมูลไม่ได้ ตรวจว่าคัดลอกมาครบทั้งหมด</p>`; return; }
  if (j && j.data && typeof j.data === "object" && j.app) { const ks = KEYS.filter((k) => j.data[k]); pendingImport = { type: "full", j }; box.innerHTML = `<p class="tip">ไฟล์สำรองวันที่ ${esc(String(j.exportedAt || "").slice(0, 10))} มี ${ks.length} หมวด การนำเข้าจะแทนที่ข้อมูลหมวดเหล่านี้ในเว็บ</p><button type="button" class="btn danger" data-importok="1">ยืนยันกู้คืน</button>`; return; }
  if (j && j.source === "ana-todolist" && j.keys) { const K = j.keys, f = Array.isArray(K["ana-food"]) ? K["ana-food"] : [], days = Object.keys(K).filter((k) => /^ana-daily-\d{4}-\d{2}-\d{2}$/.test(k)).length, once = Object.keys(K["ana-once"] || {}).filter((k) => K["ana-once"][k]).length; pendingImport = { type: "old", K }; box.innerHTML = `<p class="tip">จากทูดูลิสต์เดิม: ค่ากิน ${f.length} รายการ · เช็กลิสต์ ${days} วัน · เป้าเงินที่ติ๊กแล้ว ${once} ข้อ จะรวมเข้ากับข้อมูลที่มีอยู่ ไม่ลบของเดิม และนำเข้าซ้ำได้โดยไม่ซ้ำ</p><button type="button" class="btn" data-importok="1">ยืนยันนำเข้า</button>`; return; }
  box.innerHTML = `<p class="warnln">ไม่รู้จักรูปแบบไฟล์นี้</p>`;
}
function applyImport() {
  const P = pendingImport; if (!P) return;
  if (P.type === "full") { KEYS.forEach((k) => { if (k !== "news" && P.j.data[k]) { S[k] = clone(P.j.data[k]); norm(k); save(k); } }); toast("กู้คืนข้อมูลแล้ว"); }
  else {
    const K = P.K; let nb = 0, nd = 0, nm = 0;
    (Array.isArray(K["ana-food"]) ? K["ana-food"] : []).forEach((f, i) => { const src = "old:" + f.d + ":" + i + ":" + f.v; if (f && f.d && isFinite(+f.v) && !S.baht.items.some((b) => b.src === src)) { S.baht.items.push({ id: uid(), date: f.d, amount: +f.v, note: "จากทูดูลิสต์เดิม", src }); nb++; } });
    Object.keys(K).forEach((k) => { const m = k.match(/^ana-daily-(\d{4}-\d{2}-\d{2})$/); if (!m) return; const o = K[k] || {}, L = (S.daily.log[m[1]] = S.daily.log[m[1]] || {}); Object.keys(o).forEach((id) => { if (o[id] && !L[id]) { L[id] = true; nd++; } }); });
    const once = K["ana-once"] || {}; S.money.items.forEach((x) => { if (once[x.id] && !x.done) { x.done = true; nm++; } });
    save("baht"); save("daily"); save("money"); toast(`นำเข้าค่ากิน ${nb} รายการ · เช็กลิสต์ ${nd} ข้อ · เป้าเงิน ${nm} ข้อ`);
  }
  pendingImport = null; render();
}
