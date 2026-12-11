/**
 * ระบบติดตามงาน (รับเหมา / เขียนแบบ) + บอท LINE
 * - ข้อมูลอยู่ในชีต "งาน"
 * - เว็บจัดการงาน: doGet (เฉพาะอีเมลที่อยู่ในชีต "ทีม")
 * - บอท LINE: doPost (webhook) + ส่งสรุปให้เจ้านายหลัง 16:50 ทุกวัน
 */

// ===== ตั้งค่าที่แก้ได้ =====
const SUMMARY_TIME = '16:50';   // ส่งสรุปตั้งแต่เวลานี้เป็นต้นไป (วันละครั้ง)
const SKIP_DAYS = [0];          // วันที่ไม่ส่งสรุป 0=อาทิตย์ 6=เสาร์ ใส่ [] ถ้าส่งทุกวัน
const TZ = 'Asia/Bangkok';
const SHEET_ID = '1bci0MtQh4Ir8oRX1EiWnCtbGzNYAPendpIQ90It__gQ'; // ไอดี Google Sheet ที่เก็บงาน

// ===== ค่าคงที่ =====
const SHEET_JOBS = 'งาน';
const SHEET_TEAM = 'ทีม';
const SHEET_LOG = 'บันทึกจากไลน์';
const STATUSES = ['ใหม่', 'กำลังทำ', 'ค้าง', 'เสร็จ'];
const TYPES = ['รับเหมา', 'เขียนแบบ'];
const HEADERS = ['รหัส', 'ประเภทงาน', 'โครงการ/ลูกค้า', 'รายละเอียด', 'สถานะ', 'ด่วน',
  'เจ้าของงาน', 'วันนัดหมาย', 'เวลานัด', 'สถานที่', 'ความคืบหน้า (%)', 'กำหนดส่ง',
  'หมายเหตุล่าสุด', 'อัปเดตล่าสุด', 'อัปเดตโดย', 'วันที่สร้าง'];
const KEYS = ['id', 'type', 'project', 'detail', 'status', 'urgent',
  'owner', 'apptDate', 'apptTime', 'place', 'progress', 'due',
  'note', 'updatedAt', 'updatedBy', 'createdAt'];
const TEAM_HEADERS = ['ชื่อ', 'อีเมล (Gmail)', 'LINE userId', 'บทบาท'];

// ===== เมนูในชีต =====
function onOpen() {
  SpreadsheetApp.getUi().createMenu('ระบบงาน')
    .addItem('1) ตั้งค่าครั้งแรก', 'setup')
    .addItem('ส่งสรุปให้เจ้านายตอนนี้ (ทดสอบ)', 'sendSummaryNow')
    .addToUi();
}

function setup() {
  const ss = ss_();
  ss.setSpreadsheetTimeZone(TZ);

  const team = getOrCreate_(ss, SHEET_TEAM, TEAM_HEADERS);
  if (team.getLastRow() < 2) {
    team.getRange(2, 1, 4, 4).setValues([
      ['เจ้านาย', '', '', 'เจ้านาย'],
      ['อานา', '', '', 'ทีม'],
      ['เอิร์น', '', '', 'ทีม'],
      ['ข้าว', '', '', 'ทีม'],
    ]);
  }
  team.getRange('D2:D50').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['เจ้านาย', 'ทีม']).build());

  const jobs = getOrCreate_(ss, SHEET_JOBS, HEADERS);
  const col = (k) => KEYS.indexOf(k) + 1;
  const list = (arr) => SpreadsheetApp.newDataValidation().requireValueInList(arr).build();
  jobs.getRange(2, col('type'), 999).setDataValidation(list(TYPES));
  jobs.getRange(2, col('status'), 999).setDataValidation(list(STATUSES));
  jobs.getRange(2, col('urgent'), 999).insertCheckboxes();
  jobs.getRange(2, col('owner'), 999).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(team.getRange('A2:A50')).build());
  jobs.getRange(2, col('apptTime'), 999).setNumberFormat('@');
  jobs.setFrozenRows(1);

  getOrCreate_(ss, SHEET_LOG, ['เวลา', 'ชื่อ', 'ข้อความ']);

  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'checkDailySummary')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkDailySummary').timeBased().everyMinutes(5).create();

  console.log('ตั้งค่าเสร็จแล้ว ต่อไปกรอกอีเมลในชีต "ทีม" และใส่ LINE_TOKEN ใน Script properties');
}

function getOrCreate_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f3e9dc');
  }
  return sh;
}

// ===== อ่าน/เขียนข้อมูล =====
function ss_() {
  return SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function getTeam_() {
  const sh = ss_().getSheetByName(SHEET_TEAM);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues()
    .filter(r => r[0])
    .map(r => ({ name: String(r[0]).trim(), email: String(r[1]).trim().toLowerCase(),
      lineId: String(r[2]).trim(), role: String(r[3]).trim() }));
}

function fmtDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return v ? String(v).trim() : '';
}
function fmtTime_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'HH:mm');
  return v ? String(v).trim() : '';
}
function today_(offsetDays) {
  const d = new Date(Date.now() + (offsetDays || 0) * 86400000);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

function readJobs_() {
  const sh = ss_().getSheetByName(SHEET_JOBS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, KEYS.length).getValues()
    .map((r, i) => {
      const j = { row: i + 2 };
      KEYS.forEach((k, c) => { j[k] = r[c]; });
      j.id = Number(j.id) || 0;
      j.urgent = j.urgent === true || j.urgent === 'TRUE';
      j.progress = j.progress === '' ? '' : Number(j.progress);
      ['apptDate', 'due', 'updatedAt', 'createdAt'].forEach(k => { j[k] = fmtDate_(j[k]); });
      j.apptTime = fmtTime_(j.apptTime);
      ['type', 'project', 'detail', 'status', 'owner', 'place', 'note', 'updatedBy']
        .forEach(k => { j[k] = String(j[k] || '').trim(); });
      return j;
    })
    .filter(j => j.id);
}

function writeJob_(job, byName) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = ss_().getSheetByName(SHEET_JOBS);
    const jobs = readJobs_();
    const existing = job.id ? jobs.find(j => j.id === Number(job.id)) : null;
    const merged = Object.assign({}, existing || {
      id: jobs.reduce((m, j) => Math.max(m, j.id), 0) + 1,
      status: 'ใหม่', createdAt: new Date(), urgent: false, progress: 0,
    }, job);
    merged.id = existing ? existing.id : merged.id;
    merged.updatedAt = new Date();
    merged.updatedBy = byName || '';
    if (Number(merged.progress) >= 100) merged.status = 'เสร็จ';
    const row = KEYS.map(k => (merged[k] === undefined || merged[k] === null) ? '' : merged[k]);
    if (existing) sh.getRange(existing.row, 1, 1, KEYS.length).setValues([row]);
    else sh.appendRow(row);
    return merged.id;
  } finally {
    lock.releaseLock();
  }
}

// ===== เว็บจัดการงาน =====
function currentMember_() {
  const email = (Session.getActiveUser().getEmail() || '').toLowerCase();
  if (!email) return null;
  return getTeam_().find(m => m.email === email) || null;
}

function doGet() {
  const me = currentMember_();
  if (!me) {
    return HtmlService.createHtmlOutput(
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<p style="font-family:sans-serif;padding:24px">ไม่มีสิทธิ์เข้าใช้งาน ' +
      'กรุณาเข้าสู่ระบบด้วย Gmail ที่แอดมินลงทะเบียนไว้</p>');
  }
  return HtmlService.createHtmlOutput(INDEX_HTML)
    .setTitle('ระบบติดตามงาน')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getData() {
  const me = currentMember_();
  if (!me) throw new Error('ไม่มีสิทธิ์เข้าใช้งาน');
  return {
    me: me.name,
    today: today_(0),
    jobs: readJobs_().map(j => { delete j.row; return j; }),
    team: getTeam_().map(m => m.name),
    statuses: STATUSES,
    types: TYPES,
  };
}

function saveJob(job) {
  const me = currentMember_();
  if (!me) throw new Error('ไม่มีสิทธิ์เข้าใช้งาน');
  const clean = {};
  KEYS.forEach(k => { if (k in job && !['updatedAt', 'updatedBy', 'createdAt'].includes(k)) clean[k] = job[k]; });
  clean.urgent = !!job.urgent;
  clean.progress = job.progress === '' ? '' : Math.max(0, Math.min(100, Number(job.progress) || 0));
  return writeJob_(clean, me.name);
}

// ===== บอท LINE =====
function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    (body.events || []).forEach(ev => {
      if (ev.type === 'message' && ev.message.type === 'text') {
        handleText_(ev.message.text, ev.source.userId, ev.replyToken);
      }
    });
  } catch (err) {
    console.error(err);
  }
  return ContentService.createTextOutput('ok');
}

const HELP = [
  'วิธีใช้บอท',
  '• สรุป – ดูสรุปงานตอนนี้',
  '• งานของฉัน – งานที่ยังไม่เสร็จของเรา',
  '• งาน 12 60% – อัปเดตความคืบหน้า',
  '• งาน 12 เสร็จ / ค้าง / กำลังทำ – เปลี่ยนสถานะ',
  '• งาน 12 ด่วน / ไม่ด่วน',
  '• งาน 12 ข้อความอะไรก็ได้ – เป็นหมายเหตุ',
  '• ใหม่/รับเหมา/ชื่อโครงการ/รายละเอียด/เจ้าของงาน – เพิ่มงาน',
  '• ข้อความอื่น ๆ จะถูกบันทึกเป็นรายงาน',
].join('\n');

function handleText_(text, userId, replyToken) {
  const t = String(text || '').trim();
  if (/^(myid|ไอดี)$/i.test(t)) return reply_(replyToken, 'LINE userId ของคุณคือ\n' + userId + '\nส่งรหัสนี้ให้แอดมินเพื่อลงทะเบียน');

  const member = getTeam_().find(m => m.lineId && m.lineId === userId);
  if (!member) return reply_(replyToken, 'ยังไม่ได้ลงทะเบียน พิมพ์ myid แล้วส่งรหัสให้แอดมินค่ะ');

  if (/^(วิธีใช้|help)$/i.test(t)) return reply_(replyToken, HELP);
  if (t === 'สรุป') return reply_(replyToken, buildSummary_());
  if (t === 'งานของฉัน') {
    const mine = readJobs_().filter(j => j.owner === member.name && j.status !== 'เสร็จ');
    return reply_(replyToken, mine.length ? 'งานของ ' + member.name + '\n' + listLines_(mine, 20) : 'ไม่มีงานค้างเลย 🎉');
  }

  let m = t.match(/^งาน\s*#?(\d+)\s+([\s\S]+)$/);
  if (m) {
    const job = readJobs_().find(j => j.id === Number(m[1]));
    if (!job) return reply_(replyToken, 'ไม่พบงานรหัส ' + m[1]);
    const rest = m[2].trim();
    const upd = { id: job.id };
    let msg;
    const pct = rest.match(/^(\d{1,3})\s*%$/);
    if (pct) { upd.progress = Math.min(100, Number(pct[1])); msg = 'ความคืบหน้า ' + upd.progress + '%'; }
    else if (STATUSES.includes(rest)) { upd.status = rest; msg = 'สถานะ: ' + rest; }
    else if (rest === 'ด่วน' || rest === 'ไม่ด่วน') { upd.urgent = rest === 'ด่วน'; msg = rest; }
    else { upd.note = rest; msg = 'หมายเหตุ: ' + rest; }
    writeJob_(upd, member.name);
    logLine_(member.name, t);
    return reply_(replyToken, '✅ อัปเดตงาน #' + job.id + ' ' + job.project + '\n' + msg);
  }

  m = t.match(/^ใหม่\s*\/([\s\S]+)$/);
  if (m) {
    const p = m[1].split('/').map(s => s.trim());
    const type = TYPES.includes(p[0]) ? p.shift() : '';
    const id = writeJob_({ type: type, project: p[0] || '', detail: p[1] || '',
      owner: p[2] || member.name }, member.name);
    logLine_(member.name, t);
    return reply_(replyToken, '🆕 เพิ่มงาน #' + id + ' แล้ว');
  }

  logLine_(member.name, t);
  return reply_(replyToken, '📝 บันทึกรายงานแล้ว (พิมพ์ "วิธีใช้" เพื่อดูคำสั่ง)');
}

function logLine_(name, text) {
  ss_().getSheetByName(SHEET_LOG).appendRow([new Date(), name, text]);
}

// ===== สรุปงาน =====
function jobLine_(j) {
  let s = '#' + j.id + ' ' + (j.project || '-');
  if (j.detail) s += ' – ' + j.detail;
  if (j.owner) s += ' (' + j.owner + ')';
  if (j.progress !== '' && j.status !== 'เสร็จ') s += ' ' + j.progress + '%';
  return s;
}
function listLines_(jobs, max) {
  const lines = jobs.slice(0, max).map(jobLine_);
  if (jobs.length > max) lines.push('…และอีก ' + (jobs.length - max) + ' งาน');
  return lines.join('\n');
}
function apptLine_(j) {
  return (j.apptTime ? j.apptTime + ' ' : '') + (j.project || '-') +
    (j.place ? ' @' + j.place : '') + (j.owner ? ' (' + j.owner + ')' : '');
}

function buildSummary_() {
  const today = today_(0), tomorrow = today_(1), soon = today_(3);
  const jobs = readJobs_();
  const open = jobs.filter(j => j.status !== 'เสร็จ');
  const section = (title, arr, fn) => arr.length ? '\n\n' + title + ' (' + arr.length + ')\n' +
    arr.slice(0, 10).map(fn).join('\n') + (arr.length > 10 ? '\n…และอีก ' + (arr.length - 10) : '') : '';

  let out = '📋 สรุปงาน ' + Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy');
  out += '\nยังไม่เสร็จ ' + open.length + ' งาน';
  out += section('🔴 งานด่วน', open.filter(j => j.urgent), jobLine_);
  out += section('⏳ งานค้าง', open.filter(j => j.status === 'ค้าง'), jobLine_);
  out += section('🆕 งานใหม่วันนี้', jobs.filter(j => j.createdAt === today), jobLine_);
  out += section('✅ เสร็จวันนี้', jobs.filter(j => j.status === 'เสร็จ' && j.updatedAt === today), jobLine_);
  out += section('⚠️ ใกล้กำหนดส่ง/เลยกำหนด', open.filter(j => j.due && j.due <= soon),
    j => j.due + ' ' + jobLine_(j));
  const byTime = (a, b) => a.apptTime.localeCompare(b.apptTime);
  out += section('📅 นัดวันนี้', jobs.filter(j => j.apptDate === today).sort(byTime), apptLine_);
  out += section('📅 นัดพรุ่งนี้', jobs.filter(j => j.apptDate === tomorrow).sort(byTime), apptLine_);

  const owners = {};
  open.forEach(j => { const k = j.owner || 'ไม่ระบุ'; owners[k] = (owners[k] || 0) + 1; });
  const ownerText = Object.keys(owners).map(k => k + ' ' + owners[k]).join(' · ');
  if (ownerText) out += '\n\n👥 งานที่ถือ: ' + ownerText;

  return out.length > 4900 ? out.slice(0, 4890) + '\n…' : out;
}

function checkDailySummary() {
  const now = new Date();
  const day = Number(Utilities.formatDate(now, TZ, 'u')) % 7; // 0=อาทิตย์
  if (SKIP_DAYS.includes(day)) return;
  if (Utilities.formatDate(now, TZ, 'HH:mm') < SUMMARY_TIME) return;
  const props = PropertiesService.getScriptProperties();
  const today = today_(0);
  if (props.getProperty('LAST_SUMMARY') === today) return;
  if (sendSummary_()) props.setProperty('LAST_SUMMARY', today);
}

function sendSummaryNow() { sendSummary_(); }

function sendSummary_() {
  const bosses = getTeam_().filter(m => m.role === 'เจ้านาย' && m.lineId);
  if (!bosses.length) { console.warn('ยังไม่มี LINE userId ของเจ้านายในชีต ทีม'); return false; }
  const text = buildSummary_();
  return bosses.map(b => push_(b.lineId, text)).every(Boolean);
}

// ===== LINE API =====
function lineCall_(path, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('LINE_TOKEN');
  if (!token) { console.error('ยังไม่ได้ตั้งค่า LINE_TOKEN'); return false; }
  const res = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/' + path, {
    method: 'post', contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify(payload), muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) { console.error(path, res.getResponseCode(), res.getContentText()); return false; }
  return true;
}
function reply_(replyToken, text) {
  return lineCall_('reply', { replyToken: replyToken, messages: [{ type: 'text', text: text }] });
}
function push_(to, text) {
  return lineCall_('push', { to: to, messages: [{ type: 'text', text: text }] });
}

// ===== หน้าเว็บ (รวมไว้ในไฟล์เดียว) =====
const INDEX_HTML = `<!DOCTYPE html>
<html>
<head>
<base target="_top">
<style>
  :root { --bg:#f6f3ee; --card:#fff; --ink:#1f1d1a; --muted:#7a736b; --accent:#d9765a; --red:#d64545; --line:#e6e0d8; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: "Sarabun", "Noto Sans Thai", system-ui, sans-serif; background:var(--bg); color:var(--ink); font-size:15px; }
  header { position:sticky; top:0; background:var(--bg); padding:14px 16px 8px; border-bottom:1px solid var(--line); z-index:5; }
  h1 { font-size:19px; margin:0 0 10px; display:flex; justify-content:space-between; align-items:center; }
  h1 small { font-size:13px; color:var(--muted); font-weight:normal; }
  .chips { display:flex; gap:8px; overflow-x:auto; padding-bottom:6px; }
  .chip { flex:none; background:var(--card); border:1px solid var(--line); border-radius:999px; padding:6px 12px; cursor:pointer; white-space:nowrap; }
  .chip b { margin-left:4px; }
  .chip.on { background:var(--ink); color:#fff; border-color:var(--ink); }
  .filters { display:flex; gap:8px; flex-wrap:wrap; margin-top:6px; }
  input, select, textarea { font:inherit; padding:8px 10px; border:1px solid var(--line); border-radius:8px; background:#fff; }
  .filters input { flex:1 1 160px; }
  main { padding:12px 16px 90px; max-width:900px; margin:0 auto; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:10px; cursor:pointer; }
  .card.urgent { border-left:4px solid var(--red); }
  .row { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
  .title { font-weight:600; }
  .meta { color:var(--muted); font-size:13px; margin-top:4px; }
  .tag { font-size:12px; padding:2px 8px; border-radius:999px; background:#eee; white-space:nowrap; }
  .tag.ใหม่ { background:#e3f0ff; } .tag.กำลังทำ { background:#fff3d6; } .tag.ค้าง { background:#ffe1dc; } .tag.เสร็จ { background:#dff3e3; }
  .bar { height:6px; background:#eee; border-radius:3px; margin-top:8px; overflow:hidden; }
  .bar i { display:block; height:100%; background:var(--accent); }
  .fab { position:fixed; right:18px; bottom:18px; background:var(--accent); color:#fff; border:0; border-radius:999px; padding:14px 20px; font:inherit; font-weight:600; box-shadow:0 4px 12px rgba(0,0,0,.2); cursor:pointer; }
  dialog { border:0; border-radius:14px; padding:0; width:min(560px, 94vw); }
  dialog form { padding:18px; display:grid; gap:10px; }
  dialog label { display:grid; gap:4px; font-size:13px; color:var(--muted); }
  .two { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .actions { display:flex; justify-content:flex-end; gap:8px; margin-top:6px; }
  button.btn { font:inherit; padding:9px 16px; border-radius:8px; border:1px solid var(--line); background:#fff; cursor:pointer; }
  button.primary { background:var(--ink); color:#fff; border-color:var(--ink); }
  .empty { text-align:center; color:var(--muted); padding:40px 0; }
</style>
</head>
<body>
<header>
  <h1>ระบบติดตามงาน <small id="me"></small></h1>
  <div class="chips" id="chips"></div>
  <div class="filters">
    <input id="q" placeholder="ค้นหาโครงการ / รายละเอียด">
    <select id="fType"><option value="">ทุกประเภท</option></select>
    <select id="fOwner"><option value="">ทุกคน</option></select>
    <select id="fStatus"><option value="">ยังไม่เสร็จ</option><option value="*">ทั้งหมด</option></select>
  </div>
</header>
<main id="list"><div class="empty">กำลังโหลด…</div></main>
<button class="fab" onclick="openForm()">+ เพิ่มงาน</button>

<dialog id="dlg">
  <form id="form" method="dialog">
    <div class="row"><b id="formTitle">เพิ่มงาน</b><span class="meta" id="formMeta"></span></div>
    <input type="hidden" name="id">
    <div class="two">
      <label>ประเภทงาน<select name="type"></select></label>
      <label>สถานะ<select name="status"></select></label>
    </div>
    <label>โครงการ / ลูกค้า<input name="project" required></label>
    <label>รายละเอียด<textarea name="detail" rows="2"></textarea></label>
    <div class="two">
      <label>เจ้าของงาน<select name="owner"></select></label>
      <label>ความคืบหน้า (%)<input name="progress" type="number" min="0" max="100"></label>
    </div>
    <div class="two">
      <label>วันนัดหมาย<input name="apptDate" type="date"></label>
      <label>เวลานัด<input name="apptTime" type="time"></label>
    </div>
    <div class="two">
      <label>สถานที่<input name="place"></label>
      <label>กำหนดส่ง<input name="due" type="date"></label>
    </div>
    <label>หมายเหตุล่าสุด<textarea name="note" rows="2"></textarea></label>
    <label style="display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" name="urgent"> งานด่วน</label>
    <div class="actions">
      <button class="btn" type="button" onclick="dlg.close()">ยกเลิก</button>
      <button class="btn primary" type="submit" id="saveBtn">บันทึก</button>
    </div>
  </form>
</dialog>

<script>
let DATA = null, chip = '';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opts = (arr, first) => (first ? '<option value="">' + first + '</option>' : '') + arr.map(v => '<option>' + esc(v) + '</option>').join('');

function load() {
  google.script.run.withSuccessHandler(d => {
    DATA = d;
    $('me').textContent = 'สวัสดี ' + d.me;
    $('fType').innerHTML = opts(d.types, 'ทุกประเภท');
    $('fOwner').innerHTML = opts(d.team, 'ทุกคน');
    $('fStatus').innerHTML = '<option value="">ยังไม่เสร็จ</option><option value="*">ทั้งหมด</option>' + opts(d.statuses);
    const f = $('form');
    f.type.innerHTML = opts(d.types, '-'); f.status.innerHTML = opts(d.statuses);
    f.owner.innerHTML = opts(d.team, '-');
    render();
  }).withFailureHandler(e => { $('list').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }).getData();
}

const CHIPS = [
  ['', 'ทั้งหมด', j => j.status !== 'เสร็จ'],
  ['urgent', '🔴 ด่วน', j => j.urgent && j.status !== 'เสร็จ'],
  ['stuck', '⏳ ค้าง', j => j.status === 'ค้าง'],
  ['new', '🆕 ใหม่', j => j.status === 'ใหม่'],
  ['appt', '📅 นัดวันนี้', j => j.apptDate === DATA.today],
  ['mine', '👤 งานของฉัน', j => j.owner === DATA.me && j.status !== 'เสร็จ'],
];

function render() {
  $('chips').innerHTML = CHIPS.map(c =>
    '<span class="chip ' + (chip === c[0] ? 'on' : '') + '" data-k="' + c[0] + '">' + c[1] +
    '<b>' + DATA.jobs.filter(c[2]).length + '</b></span>').join('');
  const q = $('q').value.trim().toLowerCase(), ft = $('fType').value, fo = $('fOwner').value, fs = $('fStatus').value;
  const chipFn = CHIPS.find(c => c[0] === chip)[2];
  let jobs = DATA.jobs.filter(j =>
    (chip ? chipFn(j) : true) &&
    (!q || (j.project + ' ' + j.detail + ' ' + j.place).toLowerCase().includes(q)) &&
    (!ft || j.type === ft) && (!fo || j.owner === fo) &&
    (fs === '*' ? true : fs ? j.status === fs : j.status !== 'เสร็จ'));
  jobs.sort((a, b) => (b.urgent - a.urgent) || String(a.due || '9').localeCompare(String(b.due || '9')) || b.id - a.id);
  $('list').innerHTML = jobs.length ? jobs.map(j => {
    const bits = [j.type, j.owner && '👤 ' + j.owner, j.apptDate && '📅 ' + j.apptDate + ' ' + j.apptTime,
      j.due && 'ส่ง ' + j.due].filter(Boolean).map(esc).join(' · ');
    const p = Number(j.progress) || 0;
    return '<div class="card ' + (j.urgent ? 'urgent' : '') + '" data-id="' + j.id + '">' +
      '<div class="row"><span class="title">#' + j.id + ' ' + esc(j.project) + '</span>' +
      '<span class="tag ' + esc(j.status) + '">' + esc(j.status) + '</span></div>' +
      (j.detail ? '<div>' + esc(j.detail) + '</div>' : '') +
      '<div class="meta">' + bits + '</div>' +
      (j.note ? '<div class="meta">📝 ' + esc(j.note) + '</div>' : '') +
      '<div class="bar"><i style="width:' + p + '%"></i></div></div>';
  }).join('') : '<div class="empty">ไม่มีงานในมุมมองนี้</div>';
}

function openForm(id) {
  const f = $('form'); f.reset();
  const j = id ? DATA.jobs.find(x => x.id === id) : { status: 'ใหม่', owner: DATA.me, progress: 0 };
  $('formTitle').textContent = id ? 'แก้ไขงาน #' + id : 'เพิ่มงาน';
  $('formMeta').textContent = id && j.updatedAt ? 'อัปเดต ' + j.updatedAt + ' โดย ' + j.updatedBy : '';
  ['id','type','status','project','detail','owner','progress','apptDate','apptTime','place','due','note']
    .forEach(k => { f[k].value = j[k] == null ? '' : j[k]; });
  f.urgent.checked = !!j.urgent;
  $('dlg').showModal();
}

$('form').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, job = {};
  ['id','type','status','project','detail','owner','progress','apptDate','apptTime','place','due','note']
    .forEach(k => { job[k] = f[k].value; });
  job.id = job.id ? Number(job.id) : 0;
  job.urgent = f.urgent.checked;
  $('saveBtn').disabled = true;
  google.script.run.withSuccessHandler(() => { $('saveBtn').disabled = false; $('dlg').close(); load(); })
    .withFailureHandler(err => { $('saveBtn').disabled = false; alert(err.message); }).saveJob(job);
});

$('chips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) { chip = c.dataset.k; render(); } });
$('list').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openForm(Number(c.dataset.id)); });
['q','fType','fOwner','fStatus'].forEach(id => $(id).addEventListener('input', render));
load();
</script>
</body>
</html>
`;
