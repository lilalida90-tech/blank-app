let w = null, n = 0, cb = null; const wait = new Map(), S = 320;
const fail = (m) => { wait.forEach((p) => p[1](new Error(m))); wait.clear(); if (w) w.terminate(); w = null; };
export const stopCut = () => fail("stop");
// คืนหน้ากาก (แคนวาส: ทึบ = เก็บไว้) ขนาดไม่เกิน max
export async function autoMask(img, max, onEv) {
  if (!w) {
    w = new Worker(new URL("./bgcut.worker.js", import.meta.url), { type: "module" });
    w.onmessage = ({ data: d }) => { if (d.ev) { if (cb) cb(d); return; } const p = wait.get(d.id); wait.delete(d.id); if (p) (d.err ? p[1](new Error(d.err)) : p[0](d.a)); };
    w.onerror = () => fail("worker");
  }
  cb = onEv;
  const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#fff"; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, S, S);
  const px = g.getImageData(0, 0, S, S).data;
  const a = await new Promise((res, rej) => { const id = ++n; wait.set(id, [res, rej]); w.postMessage({ id, px }, [px.buffer]); });
  const d = new ImageData(S, S); for (let i = 0; i < a.length; i++) d.data[i * 4 + 3] = a[i];
  g.putImageData(d, 0, 0);
  const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.min(1, max / Math.max(iw, ih)), m = document.createElement("canvas");
  m.width = Math.max(1, Math.round(iw * k)); m.height = Math.max(1, Math.round(ih * k));
  const q = m.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(c, 0, 0, m.width, m.height);
  return m;
}
