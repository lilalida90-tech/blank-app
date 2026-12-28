// คลังเพลงของฉัน: ไฟล์เพลงเก็บในเครื่องนี้ (IndexedDB) ใช้ร่วมกันทั้งปุ่มแผ่นเสียงและหน้าตัดคลิป
import { bus } from "./store.js";
import { uid } from "./util.js";
const DB = "todo-music-db", ST = "s";
const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function run(mode, f) {
  const d = await open();
  try { return await new Promise((res, rej) => { const t = d.transaction(ST, mode), q = f(t.objectStore(ST)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("abort")); }); }
  finally { d.close(); }
}
export const allSongs = () => run("readonly", (s) => s.getAll()).then((a) => (a || []).sort((x, y) => x.added - y.added)).catch(() => []);
export async function delSong(id) { await run("readwrite", (s) => { s.delete(id); }); bus.emit("songs"); }
export const dropSongs = () => new Promise((res) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => res(); });
export const songFile = (s) => new File([s.blob], s.name + (s.ext || ""), { type: s.blob.type || "audio/mpeg" });
export const isVideo = (f) => /^video\//.test(f.type) || (!f.type && /\.(mp4|mov|webm|m4v|mkv)$/i.test(f.name));

const durOf = (b) => new Promise((res) => { const u = URL.createObjectURL(b), a = new Audio(); const end = (d) => { URL.revokeObjectURL(u); res(d); }; a.preload = "metadata"; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(-1); a.src = u; setTimeout(() => res(0), 8000); });
// เพิ่มเพลง (ไฟล์เสียง หรือวิดีโอ → ดึงเสียงเป็น mp3) · ชื่อ+ขนาดซ้ำ = ใช้ตัวเดิม
export async function addSong(file, onP) {
  const vid = isVideo(file), name = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "song", fp = file.name + "|" + file.size, old = (await allSongs()).find((s) => s.fp === fp); if (old) return old;
  const blob = vid ? await toMp3(file, onP) : file, dur = await durOf(blob); if (dur < 0) throw new Error("audio");
  const s = { id: uid(), fp, name, ext: vid ? ".mp3" : (file.name.match(/\.[^.]+$/) || [".mp3"])[0], blob, dur, from: vid ? "video" : "file", added: Date.now() };
  await run("readwrite", (t) => { t.put(s); }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  bus.emit("songs"); return s;
}
// ดึงเสียงจากวิดีโอ/ไฟล์เสียงใด ๆ เป็น mp3 ในเครื่อง
export async function toMp3(file, onP) {
  const M = await import("mediabunny"), { registerMp3Encoder } = await import("@mediabunny/mp3-encoder");
  if (!toMp3.ok) { registerMp3Encoder(); toMp3.ok = true; }
  const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
  try {
    const tr = await input.getPrimaryAudioTrack(); if (!tr) throw new Error("silent");
    const target = new M.BufferTarget(), output = new M.Output({ format: new M.Mp3OutputFormat(), target });
    const c = await M.Conversion.init({ input, output, video: { discard: true }, audio: { codec: "mp3", bitrate: 160e3, numberOfChannels: 2, sampleRate: 44100, forceTranscode: true } });
    if (onP) c.onProgress = (p) => onP(p); await c.execute();
    return new Blob([target.buffer], { type: "audio/mpeg" });
  } finally { input.dispose(); }
}
