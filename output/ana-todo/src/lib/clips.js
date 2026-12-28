// หมวดคอนเทนต์: ตัวช่วยคำนวณสถิติ + ไฟล์วิดีโอที่แนบ (เก็บในเครื่องนี้เท่านั้น ด้วย IndexedDB)
export const PLATFORMS = ["TikTok", "Instagram", "Facebook", "YouTube", "อื่นๆ"];
export const STATUSES = ["ไอเดีย", "เขียนสคริปต์", "ถ่าย/วาด", "ตัดต่อ", "พร้อมลง", "โพสต์แล้ว"];
export const TAGS = ["น้ำตก", "ป่า", "ฮีลใจ", "เที่ยวกินคาเฟ่", "รีวิวที่อื่น", "วาดรูป", "ไลฟ์สไตล์", "อาหาร", "ของใช้เดินป่า", "ของใช้ประจำวัน"];
export const MAX_VIDEO_MB = 200;

const n = (v) => (+v > 0 ? +v : 0);
// เดาแพลตฟอร์มและชื่อชั่วคราวจากลิงก์ (ไม่ได้เข้าไปอ่านโพสต์ ใช้เฉพาะตัวลิงก์)
export function fromLink(raw) {
  const u = (raw || "").trim(); let h = "";
  try { h = new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch (e) { return null; }
  if (!/^https:\/\//.test(u)) return null;
  const has = (...d) => d.some((x) => h === x || h.endsWith("." + x));
  const platform = has("tiktok.com") ? "TikTok" : has("instagram.com") ? "Instagram" : has("facebook.com", "fb.watch", "fb.com") ? "Facebook" : has("youtube.com", "youtu.be") ? "YouTube" : "อื่นๆ";
  return { link: u, platform };
}
export const posted = (x) => x.status === "โพสต์แล้ว" || x.done;
export const eng = (x) => n(x.likes) + n(x.comments) + n(x.shares);
export const rate = (x) => (n(x.views) ? eng(x) / n(x.views) : 0);

// ค่าเฉลี่ยของ "ช่องของเราเอง" เทียบกับคลิปนั้น ๆ (ไม่ใช่การทำนาย)
export function stats(items) {
  const p = items.filter((x) => posted(x) && n(x.views) > 0);
  const avg = (a, f) => (a.length ? a.reduce((s, x) => s + f(x), 0) / a.length : 0);
  const group = (keyf) => {
    const m = new Map();
    p.forEach((x) => { keyf(x).forEach((k) => { if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); });
    return [...m].map(([k, a]) => ({ k, n: a.length, views: avg(a, (x) => n(x.views)), rate: avg(a, rate) })).sort((a, b) => b.views - a.views);
  };
  const slot = (x) => { const h = +(x.time || "").slice(0, 2); if (!x.time) return []; return [h < 6 ? "ดึก (00–06)" : h < 11 ? "เช้า (06–11)" : h < 15 ? "กลางวัน (11–15)" : h < 19 ? "เย็น (15–19)" : "ค่ำ (19–24)"]; };
  const dow = (x) => (x.date ? [["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"][new Date(x.date + "T00:00").getDay()]] : []);
  const avgViews = avg(p, (x) => n(x.views));
  return {
    count: items.length, posted: p.length, avgViews,
    totalViews: p.reduce((s, x) => s + n(x.views), 0),
    avgRate: avg(p, rate),
    byPlatform: group((x) => [x.platform || "อื่นๆ"]),
    byTag: group((x) => x.tags || []),
    bySlot: group(slot), byDay: group(dow),
    // คลิปที่ดีกว่าค่าเฉลี่ยของตัวเองกี่เท่า (ใช้ได้เมื่อมีคลิปที่โพสต์แล้วอย่างน้อย 3 คลิป)
    times: (x) => (p.length >= 3 && avgViews && n(x.views) ? n(x.views) / avgViews : 0)
  };
}

// ---------- คำแนะนำจากสถิติของช่องเราเอง (กฎคำนวณ ไม่ใช่ AI และไม่ใช่การทำนาย) ----------
export function advice(items, st) {
  const out = [];
  const p = items.filter((x) => posted(x) && n(x.views) > 0);
  if (p.length < 3) return [{ k: "need", a: 3 - p.length }];
  const avg = st.avgViews;
  const best = (arr, min = 2) => arr.filter((r) => r.n >= min && avg > 0).sort((a, b) => b.views - a.views)[0];
  const tag = best(st.byTag); if (tag && tag.views >= avg * 1.15) out.push({ k: "tag", name: tag.k, x: tag.views / avg, n: tag.n });
  const plat = best(st.byPlatform); if (plat && st.byPlatform.length > 1) out.push({ k: "plat", name: plat.k, x: plat.views / avg, n: plat.n });
  const slot = best(st.bySlot); if (slot && st.bySlot.length > 1) out.push({ k: "slot", name: slot.k, x: slot.views / avg, n: slot.n });
  const day = best(st.byDay); if (day && st.byDay.length > 1) out.push({ k: "day", name: day.k, x: day.views / avg, n: day.n });
  const eng = p.slice().sort((a, b) => rate(b) - rate(a))[0];
  if (eng) out.push({ k: "eng", name: eng.text, r: rate(eng) });
  const top = p.slice().sort((a, b) => n(b.views) - n(a.views))[0];
  if (top && n(top.views) >= avg * 1.5) out.push({ k: "top", name: top.text, x: n(top.views) / avg });
  const weak = st.byTag.filter((r) => r.n >= 2).sort((a, b) => a.views - b.views)[0];
  if (weak && weak.views < avg * 0.7) out.push({ k: "weak", name: weak.k, x: weak.views / avg });
  return out;
}
// ข้อความสถิติให้คัดลอกไปวางถาม AI (ข้อมูลของเราเอง ไม่ส่งออกไปไหนเอง)
export function aiText(items, st) {
  const p = items.filter((x) => posted(x) && n(x.views) > 0).sort((a, b) => ((b.date || "") < (a.date || "") ? -1 : 1)).slice(0, 40);
  const rows = p.map((x) => [x.date || "-", x.time || "-", x.platform || "-", (x.tags || []).join("/") || "-", n(x.views), n(x.likes), n(x.comments), n(x.shares), (x.text || "").slice(0, 60)].join(" | "));
  return `ฉันทำคอนเทนต์แนวเดินป่า/ท่องเที่ยวธรรมชาติ ช่องอยู่ในช่วงเริ่มโต ช่วยวิเคราะห์สถิติคลิปของฉันด้านล่าง
ตอบเป็นภาษาไทย แยกเป็น: (1) แนวคลิปที่ควรทำต่อ พร้อมเหตุผลจากตัวเลข (2) แนวที่ควรลด (3) เวลาและแพลตฟอร์มที่เหมาะ (4) ไอเดียคลิปถัดไป 5 อัน (5) สิ่งที่ข้อมูลยังไม่พอจะสรุป ห้ามทำนายว่าคลิปจะไวรัลแน่นอน

สรุป: คลิปที่มีข้อมูล ${st.posted} คลิป วิวเฉลี่ย ${Math.round(st.avgViews)} วิวรวม ${st.totalViews} อัตราโต้ตอบเฉลี่ย ${(st.avgRate * 100).toFixed(1)}%

วันที่ | เวลา | แพลตฟอร์ม | แนว | วิว | ไลก์ | คอมเมนต์ | แชร์ | ชื่อคลิป
${rows.join("\n")}`;
}

// ---------- ไฟล์วิดีโอในเครื่อง ----------
const DB = "todo-clips-db", ST = "v";
const idb = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export async function saveVideo(id, file) { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).put(file, id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
export async function loadVideo(id) { const d = await idb(); return new Promise((res) => { const q = d.transaction(ST).objectStore(ST).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
export async function delVideo(id) { const d = await idb(); return new Promise((res) => { const t = d.transaction(ST, "readwrite"); t.objectStore(ST).delete(id); t.oncomplete = () => res(); t.onerror = () => res(); }); }

export function shrink(file, max = 1200, q = 0.8) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", q); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); };
    img.src = u;
  });
}

// ---------- แม่แบบ prompt (คลังเหมือนการ์ดสกิล: หมวด แท็ก ตัวอย่างผลงาน) ----------
// type: video = สร้างวิดีโอด้วย AI · image = สร้างภาพด้วย AI · text = ให้ AI เขียนข้อความ · app = ทำในแอปได้เลย
export const COLLECTIONS = [["ท่องเที่ยว", "🗺️"], ["ธรรมชาติ", "🌿"], ["เล่าเรื่อง", "📖"], ["ปกและสไลด์", "🖼️"], ["กราฟิกซ้อนภาพ", "🎮"], ["กริดคอลลาจ", "🧩"], ["ข้อความ", "✍️"]];
export const TYPES = [["video", "ใช้ AI สร้างวิดีโอ"], ["image", "ใช้ AI สร้างภาพ"], ["text", "ให้ AI เขียนข้อความ"], ["app", "ทำในแอปได้เลย"]];
export const PROMPTS = [
  { k: "gem", t: "ฟุตเทจเสริมวิวป่า/น้ำตก", u: "Gemini", type: "video", col: ["ธรรมชาติ"], tags: ["น้ำตก", "ป่า", "ฮีลใจ"], d: "คลิปวิวสั้นไว้แทรกระหว่างฟุตเทจจริง ให้ภาพดูต่อเนื่อง", p: "Cinematic 8-second vertical 9:16 video, [ป่าฝน / น้ำตกหินเรียบ / ลำธารใส], soft morning light through the trees, gentle camera push-in, leaves moving slightly, natural sounds only, calm healing mood, realistic photography look, no people, no text." },
  { k: "hook", t: "ฉากเปิด 3 วินาที (ฮุก)", u: "Gemini", type: "video", col: ["ท่องเที่ยว", "ธรรมชาติ"], tags: ["ฮุก", "เดินป่า"], d: "ช็อตเปิดมุมมองคนเดินเส้นทาง จบด้วยภาพกว้างให้คนหยุดดู", p: "Vertical 9:16, a hiker's point of view walking up a forest trail, camera slightly shaky like a phone, sunlight flickering, ends with a wide reveal of [น้ำตก/ทะเลสาบ], 6 seconds, realistic, no text." },
  { k: "script", t: "โครงคลิปยาว 30–60 วินาที (สคริปต์)", u: "Claude / GPT", type: "text", col: ["เล่าเรื่อง", "ข้อความ"], tags: ["สคริปต์"], d: "แบ่งคลิปเป็นช่วง บอกว่าถ่ายอะไร ใส่ข้อความอะไร", p: "ช่วยวางโครงคลิป [ความยาว เช่น 53] วินาที เรื่อง [สถานที่] สายเดินป่า/เที่ยวธรรมชาติ แบ่งเป็น: ฮุก 3 วินาที, 4–5 ช่วงสั้น (ช่วงละ 8–10 วินาที บอกว่าถ่ายอะไรและใส่ข้อความบนจออะไร), ปิดท้าย 5 วินาทีชวนคอมเมนต์ ภาษาพูดเป็นกันเอง ไม่ขายของ" },
  { k: "cover", t: "ปกสไลด์ท่องเที่ยว (ชื่อสถานที่ + แคปซูล)", u: "GPT", type: "image", col: ["ปกและสไลด์", "ท่องเที่ยว"], tags: ["ปก", "สถานที่"], d: "ชื่อสถานที่ตัวใหญ่ แคปซูลที่ตั้ง และลายเซ็นท้ายภาพ", p: "Use my attached travel photo as the background without changing it. Add a clean cover design for a vertical 3:4 slide: the place name \"[ชื่อสถานที่]\" in large bold white Thai text at the top with a soft shadow, below it a frosted-glass rounded pill with a small map-pin icon and the text \"[ตำบล · อำเภอ · จังหวัด]\", and a small letter-spaced signature \"[ชื่อช่อง]\" at the bottom center. Keep the photo realistic and the text sharp and readable. No other text." },
  { k: "slide", t: "สไลด์รายละเอียด (หัวข้อ + บรรทัดสั้น)", u: "GPT", type: "image", col: ["ปกและสไลด์", "ท่องเที่ยว"], tags: ["สไลด์"], d: "สไลด์ถัดไปในชุดเดียวกัน หัวข้อสั้น ๆ กับแคปซูลข้อความ", p: "Use my attached photo as the background. Add: a bold white Thai headline \"[หัวข้อ เช่น ทางขึ้นถ้ำ]\" near the top, under it a dark frosted pill with the line \"[ข้อความสั้น เช่น มียักษ์ 2 ตนเฝ้าอยู่]\", and a small signature \"[ชื่อช่อง]\" at the bottom. Same style as the other slides in this set. Keep the photo unchanged." },
  { k: "split", t: "ปกภาพแยกสามช่อง (มองขึ้น / ท้องฟ้า / เท้า)", u: "GPT", type: "image", col: ["ปกและสไลด์", "ธรรมชาติ"], tags: ["ปก", "ป่า"], d: "ภาพ 3 ช่องเรียงแนวตั้ง โทนสีเดียวกัน", p: "A vertical photo split into three stacked frames of the same forest trail: top frame looking up through tall trees, middle frame bright blue sky through leaves, bottom frame hiking shoes on the path with a fallen leaf. Natural photo look, same color tone across all frames." },
  { k: "game", t: "กราฟิกเกมซ้อนภาพเดินป่า", u: "GPT", type: "image", col: ["กราฟิกซ้อนภาพ"], tags: ["เกม", "เดินป่า"], d: "แถบหัวใจ แถบหิว ช่องไอเทม และป้ายความสำเร็จ แบบพิกเซล", p: "A transparent PNG overlay in pixel-game style: a hunger bar, a row of hearts, and a small item hotbar at the bottom, plus a green achievement banner at the top that says \"[ข้อความ เช่น ถึงยอดแล้ว!]\". No background, crisp pixel edges." },
  { k: "todo", t: "บับเบิลรายการ \"สิ่งที่ต้องทำ\" ซ้อนภาพ", u: "GPT", type: "image", col: ["กราฟิกซ้อนภาพ", "ท่องเที่ยว"], tags: ["บับเบิล"], d: "ข้อความลอยรอบตัวคนในภาพ เหมือนรายการสิ่งที่ต้องทำ", p: "A transparent PNG with 6 white rounded speech bubbles with small emoji, arranged around a person: \"[ดื่มน้ำ] [ชมวิว] [ถ่ายรูปพระอาทิตย์ตก] [เดิน 10 กม.] [อ่านหนังสือ] [กินข้าว]\", clean sans-serif font, soft shadow, no background." },
  { k: "map", t: "สตอรี่แผนที่เส้นทาง", u: "IG Story / CapCut", type: "app", col: ["ท่องเที่ยว", "กราฟิกซ้อนภาพ"], tags: ["แผนที่", "สตอรี่"], d: "แคปจอแผนที่ซ้อนบนภาพ ใส่ข้อความสั้น ๆ ไม่ต้องใช้ AI", p: "ใช้แคปจอแผนที่เส้นทางเดินป่าของเรา ซ้อนบนภาพตอนขึ้นเขา แล้วเติมข้อความสั้น ๆ เช่น \"วันนี้ไป [ที่ไหน] กี่กิโล\" (ทำในแอปได้เลย ไม่ต้องใช้ AI)" },
  { k: "cap", t: "ฮุกและแคปชั่นไทย", u: "Claude / GPT", type: "text", col: ["ข้อความ", "เล่าเรื่อง"], tags: ["แคปชั่น", "ฮุก"], d: "ประโยคเปิด 5 แบบ แคปชั่นสั้น 3 แบบ และแฮชแท็ก", p: "ฉันทำคลิปเดินป่าสายฮีลใจ ช่อง [TikTok/IG] คลิปนี้เกี่ยวกับ [ที่ไหน] ช่วยเขียน 5 ประโยคเปิดคลิป (ไม่เกิน 8 คำ) ที่ทำให้คนหยุดดู 3 วินาทีแรก 3 แคปชั่นสั้น ๆ แบบพูดเอง ไม่ขายของ และแฮชแท็ก 5 อัน" },
  { k: "grid3", t: "กริดตั้ง 3 ช่อง + คำใหญ่ (สไตล์เช้านี้วิ่ง)", u: "GPT", type: "image", col: ["กริดคอลลาจ", "เล่าเรื่อง"], tags: ["กริด", "สตอรี่", "เดินป่า"], d: "ภาพ 3 ช่องเรียงแนวตั้งต่อกันไม่มีขอบ มีคำใหญ่ขาวคาบเส้นช่อง", p: "Use my 3 attached photos as three equal panels stacked vertically with no gaps and no borders, forming one vertical 9:16 Instagram story. Keep the photos realistic and untouched. Panel order from top to bottom: [ภาพมุมกว้างของที่นั่น], [ภาพบรรยากาศ], [ภาพเท้าหรือของใช้ในมือ]. Add a huge clean white sans-serif word \"[คำที่ 1 เช่น morning]\" overlapping the first panel and a second huge word \"[คำที่ 2 เช่น walk]\" overlapping the third panel, with a small thin italic word above the first one. Add one small black rounded app-style tag with a green toggle (like a phone alarm) at the lower left. Subtle film grain. No other text." },
  { k: "checker", t: "ช่องหมากรุกสลับภาพ (ท้องฟ้า / พื้นน้ำ)", u: "GPT", type: "image", col: ["กริดคอลลาจ", "ธรรมชาติ"], tags: ["กริด", "ครีเอทีฟ"], d: "สองภาพสลับกันเป็นตารางหมากรุกกลางภาพเต็ม", p: "Make a vertical 9:16 image from my 2 attached photos: photo A [เช่น ท้องฟ้า] fills the top half and photo B [เช่น พื้นน้ำ/พื้นดิน] fills the bottom half. In the centre place a 2x2 checkerboard block made of four square tiles that swap the two photos: top-left shows A, top-right shows B, bottom-left shows B, bottom-right shows A (for the upper tile show a small crop of B, for the lower tile a small crop of A), so the pattern looks like a surreal swapped-window effect. Sharp tile edges, no borders, no text, keep both photos realistic with the same colour grade." },
  { k: "block", t: "กรอบสีฟ้าหลังต้นไม้ (กระดาษเกรน + ข้อความเล็ก)", u: "GPT", type: "image", col: ["กริดคอลลาจ", "ปกและสไลด์"], tags: ["ปก", "มินิมอล"], d: "สี่เหลี่ยมสีสดหลังวัตถุ ส่วนปลายกิ่งทะลุออกมานอกกรอบ", p: "Use my attached photo of [ต้นไม้/ภูเขา/วัตถุหลัก] on a clear sky. Create a minimalist vertical 9:16 poster on off-white paper with fine film grain. In the middle place a rectangle of saturated [สีฟ้า] cropped from the sky. The main subject sits in front of the rectangle and its branches/edges break out of the rectangle's borders onto the paper, with the lower part of the subject turning black-and-white over the paper. Add one tiny line of blue monospace text above the rectangle: \"[ประโยคสั้น ๆ ภาษาอังกฤษ]\" and a small handwritten signature at the bottom right: \"[ชื่อช่อง]\". Lots of empty space, calm and artsy." },
  { k: "sea", t: "เฟรมขาวบนพื้นทะเลประกาย + สติกเกอร์ชายหาด", u: "GPT", type: "image", col: ["กริดคอลลาจ", "ท่องเที่ยว"], tags: ["ชายหาด", "เฟรม", "สติกเกอร์"], d: "แม่แบบว่างสำหรับใส่รูป 2 ช่อง ตกแต่งเปลือกหอย ดาวทะเล", p: "Create a vertical 9:16 collage template: the whole background is sparkling blue sea water with tiny sun glitters. On top, two large white landscape photo frames with thick off-white borders stacked on the left side, each with an empty transparent window so I can place my own photos later (the right edge of each frame is a thicker white bar). Decorate the frame corners with realistic cut-out stickers with a thin white outline: a conch shell and a blue starfish on the upper frame, a half coconut, a white starfish and a cream frangipani flower on the lower frame. Output a PNG where the frame windows are fully transparent. No text." },
  { k: "memory", t: "โพสต์เฟรมขาว 3 ช่อง + ลายมือและสติกเกอร์ดอกไม้", u: "GPT", type: "image", col: ["กริดคอลลาจ", "เล่าเรื่อง"], tags: ["เฟรม", "ลายมือ", "ดอกไม้"], d: "สามเฟรมขาวซ้อนกันบนภาพพื้นหลัง ข้อความลายมือบาง ๆ", p: "Using my 3 attached photos, build a vertical 9:16 story collage. Use a blurred, slightly darkened version of one photo as the full background. Place the 3 photos as large rectangles with thin white borders, stacked down the story with small overlaps, each slightly different in size. Add thin elegant white script handwriting in the empty areas: a title \"[ข้อความหัวเรื่อง]\" at the top left, a short line \"[ข้อความสั้นรูปที่ 2]\" on photo 2, and \"[ข้อความท้าย]\" at the bottom. Add cut-out stickers with white outline: two frangipani flowers on the left edge, a small silver ribbon bow at the top right, tiny sparkles and stars. Soft film-like colour, keep the faces and photos unaltered." },
  { k: "enroute", t: "สตอรี่ \"En route\" ตัวอักษรสึกใหญ่ + เส้นทางแผนที่", u: "GPT", type: "image", col: ["กริดคอลลาจ", "ท่องเที่ยว"], tags: ["แผนที่", "เดินทาง", "สตอรี่"], d: "ภาพเต็มจอ ข้อความตัวสึกใหญ่ เส้นทางแผนที่ และการ์ดสรุประยะทาง", p: "Use my attached photo [เช่น มือถือเครื่องดื่มบนรถ] as a full-bleed vertical 9:16 background with a warm film grain. Overlay a blue route line with a red pin and a blue start dot like a navigation app, with a white callout \"[ระยะเวลา เช่น 3 hr 20 min]\". Add a huge distressed stencil title in white capital letters \"[EN ROUTE หรือชื่อทริป]\" across the upper third, and under it a small word in the local language \"[ชื่อจังหวัด]\" in muted gold. At the bottom add a rounded white info card: large orange \"[3h]\" with \"[ระยะทาง] km · Fastest route\". Tiny menu labels POST · STORY · REEL at the very top. Keep the photo realistic." },
];
