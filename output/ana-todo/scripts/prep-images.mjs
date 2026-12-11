// เตรียมภาพทั้งหมดของเว็บ: รันซ้ำได้ (npm run images)
// ต้องมี ffmpeg ในเครื่องสำหรับวิดีโอมาสคอต
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SRC = "assets-src", OUT = "public/img";
mkdirSync(OUT, { recursive: true });

// 1) พื้นหลัง 3 ชั้น
await sharp(`${SRC}/sky.png`).resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 74 }).toFile(`${OUT}/sky.webp`);
for (const n of ["hills", "flowers"]) {
  // ตัดเฉพาะส่วนที่มีภาพ (ส่วนบนใสหมด) จะได้ไฟล์เล็กลง
  const { info } = await sharp(`${SRC}/${n}.png`).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
  await sharp(`${SRC}/${n}.png`).trim({ threshold: 1 }).resize({ width: 1920, withoutEnlargement: true })
    .webp({ quality: 76, alphaQuality: 90 }).toFile(`${OUT}/${n}.webp`);
  console.log(n, info.width, info.height);
}

// 2) ไอคอนขาว 19 อัน จากแผ่น 5x4 พื้นเขียวเข้ม -> ขาวพื้นใส 256x256 ขนาดวัตถุเท่ากัน
const ICONS = ["home","cal","todo","daily","secretary","sites","projects","content","trips","journal","baht","food","novel","exercise","money","stock","news","prompts","backup"];
const COLS = [0, 318, 572, 828, 1092, 1402], ROWS = [0, 318, 578, 832, 1122];
const sheet = sharp(`${SRC}/icons.png`).removeAlpha();
const { data: px, info: si } = await sheet.raw().toBuffer({ resolveWithObject: true });
const bgL = 52, mask = Buffer.alloc(si.width * si.height);
for (let i = 0; i < si.width * si.height; i++) {
  const l = (px[i*3] * .3 + px[i*3+1] * .59 + px[i*3+2] * .11);
  mask[i] = Math.max(0, Math.min(255, Math.round((l - bgL) / (235 - bgL) * 255)));
}
mkdirSync(`${OUT}/icons`, { recursive: true });
for (let k = 0; k < ICONS.length; k++) {
  const c = k % 5, r = Math.floor(k / 5);
  const x0 = COLS[c], x1 = COLS[c+1], y0 = ROWS[r], y1 = ROWS[r+1];
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (mask[y*si.width+x] > 60) { if (x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
  const w = maxX - minX + 1, h = maxY - minY + 1, buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = mask[(minY+y)*si.width + minX + x], o = (y*w+x)*4; buf[o]=255; buf[o+1]=255; buf[o+2]=255; buf[o+3]=a; }
  const S = 208, sc = S / Math.max(w, h);
  const icon = await sharp(buf, { raw: { width: w, height: h, channels: 4 } }).resize(Math.round(w*sc), Math.round(h*sc)).png().toBuffer();
  await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } })
    .composite([{ input: icon, gravity: "centre" }]).webp({ quality: 90, alphaQuality: 100 }).toFile(`${OUT}/icons/${ICONS[k]}.webp`);
}

// 3) มาสคอตภาพนิ่ง 3 ท่า (โบกมือ / อ่าน / ดีใจ)
const mp = sharp(`${SRC}/mascot-poses.png`), mm = await mp.metadata(), third = Math.floor(mm.width / 3);
for (const [i, n] of ["wave", "read", "cheer"].entries()) {
  const part = await sharp(`${SRC}/mascot-poses.png`).extract({ left: i * third, top: 0, width: third, height: mm.height }).png().toBuffer();
  await sharp(part).trim({ threshold: 1 })
    .resize({ height: 360 }).webp({ quality: 82, alphaQuality: 90 }).toFile(`${OUT}/mascot-${n}.webp`);
}

// 4) มาสคอตเดิน: ลบพื้นน้ำเงิน + เงาใต้เท้าเป็นเงาดำโปร่ง แล้วทำ WebP เคลื่อนไหววนลูป
const tmp = "assets-src/.frames"; rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp);
const FPS = 15, H = 220;
execFileSync("ffmpeg", ["-v", "error", "-i", `${SRC}/mascot-walk.mp4`, "-vf", `fps=${FPS}`, `${tmp}/f%03d.png`]);
const files = readdirSync(tmp).filter(f => f.endsWith(".png")).sort();
const BG = [6, 106, 212];
async function key(file) {
  const { data, info } = await sharp(join(tmp, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    let r = data[i*3], g = data[i*3+1], b = data[i*3+2];
    const blueish = b > r + 50 && b > g + 25;
    let a;
    if (blueish) {
      // พื้นหลังหรือเงา: ยิ่งมืดกว่าพื้นยิ่งเป็นเงา
      const dl = (BG[2] - b) / BG[2];
      a = Math.max(0, Math.min(1, (dl - .06) * 2.2)) * .55; r = g = b = 20;
    } else {
      const d = Math.hypot(r - BG[0], g - BG[1], b - BG[2]);
      a = Math.max(0, Math.min(1, (d - 70) / 70));
      if (b > Math.max(r, g)) b = Math.max(r, g); // ล้างขอบสีน้ำเงิน
    }
    const o = i*4; out[o]=r; out[o+1]=g; out[o+2]=b; out[o+3]=Math.round(a*255);
  }
  return { out, w: info.width, h: info.height };
}
const keyed = [];
for (const f of files) keyed.push(await key(f));
// หาจังหวะเดินครบรอบ: เทียบเฟรมกับเฟรมอ้างอิงด้วยภาพย่อ
const small = await Promise.all(keyed.map(k => sharp(k.out, { raw: { width: k.w, height: k.h, channels: 4 } }).resize(64, 36).greyscale().raw().toBuffer()));
const start = FPS; let best = -1, bestD = 1e18;
for (let j = start + Math.round(FPS * .6); j < small.length; j++) {
  let d = 0; for (let p = 0; p < small[0].length; p++) d += (small[start][p] - small[j][p]) ** 2;
  if (d < bestD) { bestD = d; best = j; }
}
// ใช้หลายรอบเดินจนได้ยาวที่สุดที่ยังวนเนียน
const period = best - start, loop = keyed.slice(start, start + period);
console.log("walk period", period, "frames", loop.length);
// ครอปกรอบรวมทุกเฟรม
let bx0 = 1e9, by0 = 1e9, bx1 = 0, by1 = 0;
for (const k of loop) for (let y = 0; y < k.h; y += 2) for (let x = 0; x < k.w; x += 2) if (k.out[(y*k.w+x)*4+3] > 40) { bx0=Math.min(bx0,x); bx1=Math.max(bx1,x); by0=Math.min(by0,y); by1=Math.max(by1,y); }
bx0 = Math.max(0, bx0 - 6); by0 = Math.max(0, by0 - 6); bx1 = Math.min(loop[0].w - 1, bx1 + 6); by1 = Math.min(loop[0].h - 1, by1 + 6);
const cw = bx1 - bx0 + 1, ch = by1 - by0 + 1, ow = Math.round(cw * H / ch);
const framesOut = [];
for (const k of loop) framesOut.push(await sharp(k.out, { raw: { width: k.w, height: k.h, channels: 4 } }).extract({ left: bx0, top: by0, width: cw, height: ch }).resize(ow, H).raw().toBuffer());
const strip = Buffer.concat(framesOut);
await sharp(strip, { raw: { width: ow, height: H * framesOut.length, channels: 4, pageHeight: H } })
  .webp({ quality: 72, alphaQuality: 80, loop: 0, delay: framesOut.map(() => Math.round(1000 / FPS)), effort: 5 })
  .toFile(`${OUT}/mascot-walk.webp`);
await sharp(framesOut[0], { raw: { width: ow, height: H, channels: 4 } }).webp({ quality: 80 }).toFile(`${OUT}/mascot-walk-still.webp`);
rmSync(tmp, { recursive: true, force: true });

let total = 0; const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); if (s.isDirectory()) walk(p); else { total += s.size; } } };
walk(OUT); console.log("รวมภาพทั้งหมด", (total / 1024 / 1024).toFixed(2), "MB");
