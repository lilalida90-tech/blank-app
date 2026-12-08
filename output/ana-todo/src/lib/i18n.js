// สลับภาษา TH / EN
// - ข้อมูลที่บันทึกไว้ยังเป็นภาษาไทยเหมือนเดิม (สถานะ หมวด ฯลฯ) เปลี่ยนแค่สิ่งที่แสดงบนจอ
// - คอมโพเนนต์ React ใช้ T("ข้อความไทย {a}", { a }) ตรงๆ
// - หมวดเดิม (HTML จาก legacy.js) และหน้าต่างแก้ไข ใช้ตัวแปลบน DOM: แปลข้อความที่มีอักษรไทยตามพจนานุกรม
//   แล้วจำข้อความเดิมไว้ เพื่อสลับกลับเป็นไทยได้ทันที
import { useSyncExternalStore } from "react";
import { DICT, PATTERNS } from "./en.js";

const KEY = "todo-lang";
const TH = /[฀-๿]/;
let lang = "th";
try { const v = localStorage.getItem(KEY); if (v === "en" || v === "th") lang = v; } catch (e) { /* ใช้ภาษาไทย */ }

const subs = new Set();
export const getLang = () => lang;
export const isEN = () => lang === "en";
export const onLang = (f) => { subs.add(f); return () => subs.delete(f); };
export const useLang = () => useSyncExternalStore(onLang, getLang, getLang);

export function setLang(l) {
  if ((l !== "th" && l !== "en") || l === lang) return;
  lang = l;
  try { localStorage.setItem(KEY, l); } catch (e) { /* เก็บไม่ได้ก็ไม่เป็นไร */ }
  document.documentElement.lang = l;
  subs.forEach((f) => f(l));
  if (l === "en") startDom(); else stopDom();
}

// ---------- พจนานุกรม ----------
const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? "")) : s);
const missed = new Set();
function miss(s) {
  if (missed.has(s)) return;
  missed.add(s);
  if (typeof window !== "undefined") window.__trMiss = missed;
}

// ข้อความใน React: T("ทำแล้ว {a}/{b}", { a, b })
export function T(s, v) {
  if (lang === "en") {
    const e = DICT[s];
    if (e != null) return fill(e, v);
    miss(s);
  }
  return fill(s, v);
}

// แม่แบบที่มีค่าเปลี่ยนได้ เช่น "เหลือ {n} บท" -> regex ({n…} = ตัวเลข, ชื่ออื่น = ข้อความใดก็ได้)
const SEPS = [" · ", " • ", " — ", " | ", " / ", "\n"];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATS = PATTERNS.map(([th, en]) => {
  const keys = [];
  let lit = 0;
  const src = th.split(/(\{\w+\})/).map((p) => {
    const m = p.match(/^\{(\w+)\}$/);
    if (m) { keys.push(m[1]); return m[1][0] === "n" ? "(-?\\d[\\d.,]*)" : "([\\s\\S]+?)"; }
    lit += p.length;
    return esc(p);
  }).join("");
  return { re: new RegExp("^" + src + "$"), keys, en, lit, sep: SEPS.some((x) => th.includes(x)) };
}).sort((a, b) => b.lit - a.lit); // แม่แบบที่ยาวกว่า (เจาะจงกว่า) ลองก่อน

// ค่าที่จับได้จากแม่แบบ: แปลเฉพาะคำที่รู้จัก (ชื่องานของผู้ใช้ปล่อยตามเดิม)
function val(x) {
  if (!x || !TH.test(x)) return x;
  const c = x.trim();
  const r = core(c, true);
  return r == null ? x : x.replace(c, r);
}

function pat(c, withSep) {
  for (const p of PATS) {
    if (p.sep !== withSep) continue;
    const m = p.re.exec(c);
    if (m) {
      const got = {};
      p.keys.forEach((k, i) => { got[k] = val(m[i + 1]); });
      return fill(p.en, got);
    }
  }
  return null;
}

function core(c, quiet) {
  const d = DICT[c];
  if (d != null) return d;
  let r = pat(c, true);
  if (r != null) return r;
  // แยกส่วนที่คั่นด้วย " · " ฯลฯ แล้วแปลทีละส่วน
  for (const sep of SEPS) {
    if (c.includes(sep)) return c.split(sep).map((x) => text(x, quiet)).join(sep);
  }
  r = pat(c, false);
  if (r != null) return r;
  // "หัวข้อ: ค่า"
  const kv = c.match(/^([^:]{1,40}?)(\s*:\s*)([\s\S]*)$/);
  if (kv && DICT[kv[1]] != null) return DICT[kv[1]] + kv[2] + (kv[3] ? text(kv[3], true) : "");
  if (!quiet) miss(c);
  return quiet ? null : c;
}

// แปลทั้งก้อน รักษาช่องว่างหัวท้าย
export function text(s, quiet) {
  if (!s || !TH.test(s)) return s;
  const a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0];
  const c = s.slice(a.length, s.length - b.length);
  const r = core(c, quiet);
  return r == null ? s : a + r + b;
}

// ---------- ตัวแปลบน DOM ----------
const orig = new WeakMap(); // text node -> ข้อความไทยเดิม
const mine = new WeakMap(); // text node -> ข้อความที่เราใส่
const attrO = new WeakMap(); // element -> { attr: [เดิม, ที่เราใส่] }
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
const NOKIDS = /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/i; // แปลป้าย (placeholder ฯลฯ) ได้ แต่ไม่แตะข้อความข้างใน
let mo = null;

const skipEl = (el) => el.getAttribute("translate") === "no" || el.isContentEditable;
function skipped(n) {
  const p = n.nodeType === 1 ? n : n.parentElement;
  if (n.nodeType === 3 && p && NOKIDS.test(p.tagName)) return true;
  for (let e = p; e && e !== document.body; e = e.parentElement) if (skipEl(e)) return true;
  return false;
}

function doText(n) {
  const v = n.nodeValue;
  if (mine.get(n) === v) return;
  if (!TH.test(v)) { orig.delete(n); mine.delete(n); return; }
  const p = n.parentElement;
  // <option> ที่ไม่มี value ใช้ข้อความเป็นค่า: ล็อกค่าไทยไว้ก่อนแปล ไม่ให้ข้อมูลที่บันทึกกลายเป็นอังกฤษ
  if (p && p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", p.textContent);
  const t = text(v);
  orig.set(n, v);
  mine.set(n, t);
  if (t !== v) n.nodeValue = t;
}

function doAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const rec = attrO.get(el) || {};
    if (rec[a] && rec[a][1] === v) continue;
    if (!TH.test(v)) { delete rec[a]; continue; }
    const t = text(v);
    rec[a] = [v, t];
    attrO.set(el, rec);
    if (t !== v) el.setAttribute(a, t);
  }
}

function walk(rootEl) {
  if (rootEl.nodeType === 3) { if (!skipped(rootEl)) doText(rootEl); return; }
  if (rootEl.nodeType !== 1 || skipped(rootEl)) return;
  doAttrs(rootEl);
  const tw = document.createTreeWalker(rootEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 ? (skipEl(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NOKIDS.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === 3) doText(n);
    else doAttrs(n);
  }
}

function onMut(list) {
  for (const m of list) {
    if (m.type === "characterData") { if (!skipped(m.target)) doText(m.target); }
    else if (m.type === "attributes") { if (!skipped(m.target)) doAttrs(m.target); }
    else m.addedNodes.forEach(walk);
  }
}

function startDom() {
  if (typeof document === "undefined" || !document.body) return;
  walk(document.body);
  if (!mo) mo = new MutationObserver(onMut);
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

function stopDom() {
  if (mo) { onMut(mo.takeRecords()); mo.disconnect(); }
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (orig.has(n) && mine.get(n) === n.nodeValue) n.nodeValue = orig.get(n);
    orig.delete(n); mine.delete(n);
  }
  document.body.querySelectorAll("[placeholder],[title],[aria-label],[alt]").forEach((el) => {
    const rec = attrO.get(el);
    if (!rec) return;
    for (const a in rec) if (el.getAttribute(a) === rec[a][1]) el.setAttribute(a, rec[a][0]);
    attrO.delete(el);
  });
}

// เรียกครั้งเดียวตอนเปิดเว็บ
export function initLang() {
  document.documentElement.lang = lang;
  if (lang === "en") startDom();
}
