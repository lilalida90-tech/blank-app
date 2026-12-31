import { dot, textsVec, aiLive, stopAI } from "./cutai.js";
// คำบนรูปอัตโนมัติ: [สิ่งที่อยู่ในรูป (อังกฤษ ให้ AI เทียบ), ไทย 1, ไทย 2, อังกฤษ]
export const CAPS = [
  ["festive lights and decorations at night", "ไฟระยิบไปทั้งซอย", "คืนที่ทุกมุมเปล่งแสง", "All the little lights"],
  ["a christmas tree with lights", "ต้นไม้ที่สว่างที่สุดในคืนนี้", "กลิ่นอายปลายปี", "A tree full of light"],
  ["a street with old buildings at night", "ตึกเก่ากับแสงไฟยามค่ำ", "เดินช้า ๆ ในย่านเก่า", "Old town, night light"],
  ["an old building in the daytime", "ตึกเก่าที่ยังมีเรื่องเล่า", "ผนังเก่า ๆ ที่น่ามอง", "Walls with stories"],
  ["a crowded night market", "คนเยอะแต่ใจฟู", "เดินไปเรื่อย ๆ ก็มีความสุข", "Night market mood"],
  ["a shop full of goods and souvenirs", "ของน่ารักเต็มร้าน", "เข้ามาดูเฉย ๆ ออกไปมือไม่ว่าง", "Just looking, I said"],
  ["a parked motorcycle", "คันนี้จอดเท่มาก", "ขอยืนข้าง ๆ แป๊บ", "Parked like a star"],
  ["a colorful tuk tuk at night", "คันนี้สว่างกว่าใคร", "รถคันนี้มีปาร์ตี้ในตัว", "Brightest ride in town"],
  ["a wall covered with vintage posters", "ผนังที่พาย้อนเวลา", "โปสเตอร์เก่า เรื่องเล่าเพียบ", "A wall of old days"],
  ["a newspaper page", "ข่าวหน้าหนึ่งของวันนี้", "อ่านเรื่องเก่าในกระดาษใบเดียว", "Today's front page"],
  ["small animal figurines", "แก๊งตัวจิ๋วมารอรับ", "ตัวไหนก็อยากพากลับบ้าน", "Tiny gang"],
  ["a life-size character statue", "เจอตัวจริงเข้าให้แล้ว", "หันมาก็สบตากันพอดี", "Look who I met"],
  ["framed botanical drawings on a wall", "ดอกไม้ที่ไม่มีวันเหี่ยว", "ภาพวาดเล็ก ๆ เต็มผนัง", "Flowers that stay"],
  ["a glowing neon sign of a shop at night", "ป้ายไฟที่ต้องหยุดมอง", "แวะตรงนี้ก่อนนะ", "Follow the sign"],
  ["a plate of thai food", "มื้อนี้ไม่มีคำว่าเสียดาย", "อร่อยจนลืมถ่ายอีกรูป", "Worth every bite"],
  ["a bowl of noodles", "ชามนี้คือรางวัลของวัน", "ซดร้อน ๆ ให้ชื่นใจ", "Slurp time"],
  ["a dessert or cake", "ของหวานมีที่ว่างเสมอ", "หวานพอดีกับวันนี้", "Always room for dessert"],
  ["ice cream", "ละลายไปพร้อมใจ", "เย็นชื่นใจหนึ่งโคน", "Melting a little"],
  ["a cup of coffee in a cafe", "พักก่อน แก้วนี้รออยู่", "กาแฟกับเวลาว่าง ๆ", "Coffee and a slow hour"],
  ["iced tea or bubble tea", "แก้วนี้ช่วยชีวิต", "จิบไปเดินไป", "Sip and stroll"],
  ["a buddhist temple", "ใจนิ่งขึ้นอีกนิด", "เงียบ สงบ สวยงาม", "A quiet heart"],
  ["boats on a river", "ปล่อยใจไปกับสายน้ำ", "ลมแม่น้ำพัดเบา ๆ", "River breeze"],
  ["a sandy beach and the sea", "ทะเลไม่เคยถามอะไร", "ฟังเสียงคลื่นสักพัก", "Let the sea talk"],
  ["a waterfall in the forest", "เสียงน้ำที่ล้างใจ", "เย็นตั้งแต่ยังไม่ลงเล่น", "Falling water, rising mood"],
  ["misty mountains", "เช้าที่หมอกมาทักทาย", "สูงขึ้นอีกนิด ใจเบาขึ้นอีกหน่อย", "Morning in the mist"],
  ["a green forest with tall trees", "หายใจให้ลึกกว่าทุกวัน", "สีเขียวที่ทำให้ใจนิ่ง", "Breathe in green"],
  ["a close-up of flowers", "บานเงียบ ๆ แต่สวยมาก", "ดอกเล็ก ๆ ที่ทำให้ยิ้ม", "Blooming quietly"],
  ["a sunset sky", "ขอบคุณที่สวยให้ดูทุกวัน", "แสงสุดท้ายของวันนี้", "Last light of the day"],
  ["the moon in the night sky", "คืนนี้พระจันทร์มาด้วย", "มีดวงจันทร์เป็นเพื่อน", "The moon came along"],
  ["blue sky with clouds", "ฟ้าใสจนอยากเดินต่อ", "เมฆวันนี้น่ารักเป็นพิเศษ", "Big sky day"],
  ["a cat", "เจ้าถิ่นออกมาต้อนรับ", "ขออนุญาตเจ้าของที่ก่อน", "The local boss"],
  ["a dog", "เพื่อนใหม่ระหว่างทาง", "หางส่ายมาแต่ไกล", "A new friend"],
  ["birds", "เพื่อนมีปีกแวะมาทัก", "ฟังเสียงนกสักพัก", "Winged hello"],
  ["a woman standing alone seen from behind", "มาคนเดียวก็สนุกได้", "พาตัวเองมาเจอที่สวย ๆ", "Took myself here"],
  ["a selfie of a person", "วันนี้ยิ้มได้เต็มที่", "เก็บตัวเองในวันดี ๆ ไว้", "Me, on a good day"],
  ["a group of friends", "ไปกับใครสำคัญกว่าไปที่ไหน", "เสียงหัวเราะดังกว่าเพลง", "Better together"],
  ["a road trip view from a car", "ระหว่างทางก็สวยแล้ว", "ขับไปเรื่อย ๆ", "Along the way"],
  ["a train or railway station", "ขบวนนี้ไปที่ไหนก็ได้", "รอรถไฟไปกับลม", "Next stop, anywhere"],
  ["a bridge over water", "ข้ามไปอีกฝั่งด้วยกัน", "หยุดมองกลางสะพาน", "Halfway across"],
  ["a lake reflecting the sky", "ฟ้ามีสองผืนในรูปเดียว", "น้ำนิ่ง ใจก็นิ่งตาม", "Two skies"],
  ["green rice fields", "ทุ่งกว้างกับใจโล่ง ๆ", "ลมพัดเป็นคลื่นสีเขียว", "Green waves"],
  ["paintings in an art gallery", "ยืนดูรูปนี้อยู่นานเลย", "งานศิลปะที่คุยกับใจ", "Stood here a while"],
  ["street art graffiti on a wall", "กำแพงนี้พูดได้", "สีสันระหว่างทางเดิน", "The wall talks"],
  ["a cozy room interior", "มุมนี้น่านั่งทั้งวัน", "แสงอุ่น ๆ ในห้องเล็ก", "A corner to stay"],
  ["flags hanging across a street", "ธงโบกรับตั้งแต่หัวถนน", "เงยหน้าก็เจอความสนุก", "Look up"],
  ["people running in a race", "ก้าวต่อไปอีกนิด", "เหนื่อยแต่ภูมิใจ", "One more step"],
  ["a traditional thai dance performance", "งดงามทุกท่วงท่า", "มนต์ขลังบนเวที", "Grace on stage"],
  ["books on a shelf", "เลือกไม่ถูกสักเล่ม", "กลิ่นหนังสือกับเวลาเงียบ ๆ", "One more chapter"]
];
// เมื่อ AI ไม่แน่ใจว่าในรูปคืออะไร ใช้คำกลาง ๆ ตามหมวด
const BY = {"people": [["เก็บตัวเองในวันดี ๆ ไว้", "Me, on a good day"], ["วันธรรมดาที่พิเศษ", "An ordinary, special day"], ["พาตัวเองออกมาบ้าง", "Took myself out"]], "food": [["มื้อนี้ไม่มีคำว่าเสียดาย", "Worth every bite"], ["แวะเติมพลังก่อน", "Refuel stop"], ["อร่อยจนเงียบ", "Too good to talk"]], "drink": [["จิบไปเดินไป", "Sip and stroll"], ["แก้วนี้ช่วยชีวิต", "Saved by this cup"], ["พักก่อน แก้วนี้รออยู่", "A slow sip"]], "nature": [["หายใจให้ลึกกว่าทุกวัน", "Breathe in green"], ["สีเขียวที่ทำให้ใจนิ่ง", "Quiet green"], ["ธรรมชาติไม่เคยรีบ", "Nature never hurries"]], "water": [["ปล่อยใจไปกับสายน้ำ", "Let it flow"], ["ฟังเสียงน้ำสักพัก", "Listen to the water"], ["เย็นไปถึงข้างใน", "Cool, inside out"]], "animal": [["เพื่อนใหม่ระหว่างทาง", "A new friend"], ["ตัวนี้น่ารักเกินไป", "Too cute to pass"], ["ขอทักทายหน่อย", "Hello, you"]], "place": [["เดินช้า ๆ แล้วจะเห็นอะไรเยอะขึ้น", "Walk slow, see more"], ["มุมนี้ต้องหยุดมอง", "Stop and look"], ["ทุกมุมมีเรื่องเล่า", "Every corner has a story"], ["เลี้ยวไปทางไหนก็ได้รูป", "A photo at every turn"]], "sport": [["ก้าวต่อไปอีกนิด", "One more step"], ["เหนื่อยแต่ภูมิใจ", "Tired and proud"], ["วันนี้ก็ทำได้", "Did it again"]], "things": [["ของชิ้นเล็กที่ทำให้หยุดเดิน", "Small things"], ["เห็นแล้วต้องแวะ", "Had to stop"], ["รายละเอียดเล็ก ๆ ที่ชอบ", "The little details"]], "": [["เก็บไว้ในความทรงจำ", "Kept in memory"], ["ระหว่างทางก็สวยแล้ว", "Along the way"], ["วันนี้ดีจัง", "Such a good day"], ["อยากให้เวลาเดินช้าลงหน่อย", "Slow down, time"], ["แวะตรงนี้ก่อนนะ", "A little stop"]]};
const NIGHT = [["คืนนี้สวยเป็นพิเศษ", "A lovely night"], ["แสงไฟทำให้ทุกอย่างน่ามอง", "Everything glows"], ["เดินเล่นยามค่ำ", "An evening walk"], ["คืนที่ไม่อยากรีบกลับ", "Not going home yet"]];
const KEY = "todo-capvec-1";
let vec = null;
const ready = async () => { try { const c = await caches.open("transformers-cache"); return (await c.keys()).filter((r) => /clip.*onnx/.test(r.url)).length >= 2; } catch (e) { return false; } };
// ลายเซ็นของคำ: คำนวณครั้งเดียวแล้วจำไว้ในเครื่อง และทำเฉพาะเครื่องที่เคยโหลด AI แล้ว (ไม่แอบโหลดของใหญ่)
export async function capVecs() {
  if (vec) return vec;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.length === CAPS.length) return (vec = s.map((a) => a.map((x) => x / 1000))); } catch (e) { /* คำนวณใหม่ */ }
  if (!(await ready())) return null;
  const live = aiLive(); let v; try { v = await textsVec(CAPS.map((c) => "a photo of " + c[0])); } finally { if (!live) stopAI(); } // คืนหน่วยความจำ
  vec = v.map((a) => Array.from(a));
  try { localStorage.setItem(KEY, JSON.stringify(vec.map((a) => a.map((x) => Math.round(x * 1000))))); } catch (e) { /* ไม่เป็นไร */ }
  return vec;
}
// เลือกคำให้ทั้งชุดโดยไม่ซ้ำ · คืน { id: [[ไทย, อังกฤษ], ...ตัวเลือกถัดไป] }
export function capsFor(list, vs) {
  const used = new Set(), out = {}, free = (a) => a.filter((x) => !used.has(x[0]));
  const seen = (x) => { if (!vs || !x.emb) return []; return vs.map((v, i) => [dot(x.emb, v), CAPS[i]]).filter((a) => a[0] >= 0.235).sort((a, b) => b[0] - a[0]).slice(0, 2).map((a) => a[1]); };
  list.forEach((x, n) => {
    const see = seen(x).flatMap((c) => [[c[1], c[3]], [c[2], c[3]]]), base = [...(x.st.night && ["place", "", "things"].includes(x.cat) ? NIGHT : []), ...(BY[x.cat] || BY[""]), ...BY[""]], all = [...see, ...base];
    const f = free(all), pick = f[see.length ? 0 : Math.min(n % 2, Math.max(0, f.length - 1))]; if (pick) used.add(pick[0]);
    out[x.id] = pick ? [pick, ...all.filter((a) => a[0] !== pick[0])] : [["", ""], ...all];
  });
  return out;
}
