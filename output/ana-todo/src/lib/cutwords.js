// คำไทย → คำอังกฤษ ให้โมเดล CLIP (รู้จักอังกฤษ) ค้นรูปได้ + หมวดรูป 
// เพิ่มคำเองได้: ["คำไทย", "english"]
export const CATS = [
  ["people", "คน", "🙂", ["a photo of a person", "a selfie", "a photo of a group of people"]],
  ["food", "อาหาร", "🍛", ["a photo of food on a plate", "a photo of a meal", "a photo of dessert"]],
  ["drink", "เครื่องดื่ม", "🧋", ["a photo of a drink in a cup", "a photo of iced tea or coffee"]],
  ["nature", "ป่า/ภูเขา", "🌿", ["a photo of a forest", "a photo of a mountain", "a photo of trees and flowers"]],
  ["water", "ทะเล/น้ำตก", "🌊", ["a photo of the sea", "a photo of a beach", "a photo of a waterfall"]],
  ["animal", "สัตว์", "🐱", ["a photo of a cat", "a photo of a dog", "a photo of an animal"]],
  ["place", "สถานที่", "🏠", ["a photo of a building", "a photo of a street in a city", "a photo of a room interior"]],
  ["sport", "ออกกำลัง", "🏃", ["a photo of people running", "a photo of a gym", "a photo of running shoes"]],
  ["things", "ของใช้", "🎒", ["a photo of a product", "a photo of an object on a table"]],
  ["art", "งานวาด", "🎨", ["a cartoon drawing", "an anime illustration", "a digital painting"]],
  ["meme", "มีม", "😹", ["a funny meme with text", "a reaction meme image"]],
  ["doc", "แคปจอ/เอกสาร", "📄", ["a screenshot of a phone", "a photo of a document", "a page of text"]]
];

const W = `ขวดน้ำ|water bottle
แก้วน้ำ|glass of water
น้ำตก|waterfall
ทะเล|sea
ชายหาด|beach
หาดทราย|sandy beach
เกาะ|island
แม่น้ำ|river
ลำธาร|stream
ทะเลสาบ|lake
ภูเขา|mountain
เขา|hill
ยอดเขา|mountain summit
ดอย|mountain
ถ้ำ|cave
ป่า|forest
ต้นไม้|tree
ใบไม้|leaves
ดอกไม้|flowers
หญ้า|grass
สวน|garden
ทุ่งนา|rice field
ท้องฟ้า|sky
ฟ้า|sky
เมฆ|clouds
หมอก|fog
ฝน|rain
พระอาทิตย์ตก|sunset
พระอาทิตย์ขึ้น|sunrise
ตอนเย็น|at sunset
ตอนเช้า|in the morning
เช้า|in the morning
เย็น|in the evening
กลางคืน|at night
ดาว|stars
พระจันทร์|moon
แมว|cat
หมา|dog
สุนัข|dog
นก|bird
ปลา|fish
ผีเสื้อ|butterfly
วัว|cow
ช้าง|elephant
นอนหลับ|sleeping
หลับ|sleeping
นอน|lying down
วิ่ง|running
เดินป่า|hiking
เดิน|walking
ปีนเขา|climbing a mountain
ว่ายน้ำ|swimming
ปั่นจักรยาน|cycling
จักรยาน|bicycle
โยคะ|yoga
ออกกำลังกาย|exercise
ฟิตเนส|gym
ยิม|gym
รองเท้าวิ่ง|running shoes
รองเท้า|shoes
กระเป๋า|bag
เป้|backpack
เต็นท์|tent
แคมป์|camping
เสื้อผ้า|clothes
เสื้อ|shirt
ชุด|dress
หมวก|hat
แว่น|glasses
อาหาร|food
ข้าวกล่อง|lunch box
ข้าว|rice
ก๋วยเตี๋ยว|noodle soup
แกง|curry
ส้มตำ|papaya salad
สลัด|salad
ผัก|vegetables
ผลไม้|fruit
ขนมปัง|bread
ขนม|dessert
เค้ก|cake
ไอศกรีม|ice cream
ไข่|eggs
หมู|pork
ไก่|chicken
กุ้ง|shrimp
กาแฟ|coffee
ชาเขียว|green tea
ชาไทย|thai iced tea
ชาเย็น|thai iced tea
ชา|tea
นม|milk
น้ำแข็ง|ice
เครื่องดื่ม|drink
คาเฟ่|cafe
ร้านอาหาร|restaurant
ร้าน|shop
ตลาด|market
ทำอาหาร|cooking
ครัว|kitchen
ห้องนอน|bedroom
ห้องน้ำ|bathroom
ห้อง|room
บ้าน|house
ตึก|building
เมือง|city
ถนน|road
วัด|thai temple
พระพุทธรูป|buddha statue
สวดมนต์|praying
นั่งสมาธิ|meditation
สมาธิ|meditation
โรงเรียน|school
ออฟฟิศ|office
โต๊ะทำงาน|work desk
โต๊ะ|table
ทำงาน|working at a desk
คอม|computer
โน้ตบุ๊ก|laptop
โทรศัพท์|smartphone
มือถือ|smartphone
หนังสือ|book
สมุด|notebook
ปากกา|pen
วาดรูป|drawing a picture
วาด|drawing
ภาพวาด|illustration
ระบายสี|painting
การ์ตูน|cartoon
แต่งหน้า|makeup
ลิปสติก|lipstick
แปรง|brush
สไลม์|slime
หวีผม|hair brush
ผม|hair
มือ|hand
เท้า|feet
หน้า|face
ยิ้ม|smiling
หัวเราะ|laughing
ร้องไห้|crying
เศร้า|sad
เหนื่อย|tired person
โกรธ|angry
ตกใจ|surprised
ดีใจ|happy
มีความสุข|happy
รัก|love
หัวใจ|heart
เด็ก|child
ครอบครัว|family
เพื่อน|friends
ผู้หญิง|woman
ผู้ชาย|man
คนเดียว|one person alone
คน|person
เซลฟี่|selfie
รถไฟ|train
มอเตอร์ไซค์|motorcycle
รถ|car
เครื่องบิน|airplane
เรือ|boat
สนามบิน|airport
เที่ยว|travel
โรงแรม|hotel
เงิน|money
ของขวัญ|gift
คริสต์มาส|christmas
ปีใหม่|new year celebration
วันเกิด|birthday
เทียน|candle
ไฟ|lights
มีม|funny meme
ตลก|funny
แคปจอ|screenshot`;
// คำยาวจับก่อน เช่น "ขวดน้ำ" ก่อน "น้ำ"
const LIST = W.split("\n").map((l) => l.split("|")).sort((a, b) => b[0].length - a[0].length);

// คืน { q: ประโยคอังกฤษให้ AI, hit: คำที่รู้จัก } · ไม่รู้จักเลย = q ว่าง
export function toQuery(text) {
  const src = (text || "").toLowerCase();
  let s = src; const got = [];
  for (const [th, en] of LIST) {
    const i = s.indexOf(th);
    if (i >= 0) { got.push([i, en, th]); s = s.split(th).join(" ".repeat(th.length)); }
  }
  const eng = src.match(/[a-z][a-z' -]+/g) || [];
  got.sort((a, b) => a[0] - b[0]);
  const words = [...new Set([...got.map((g) => g[1]), ...eng.map((x) => x.trim())])].filter(Boolean).slice(0, 8);
  return { q: words.length ? "a photo of " + words.join(", ") : "", hit: got.map((g) => g[2]) };
}
