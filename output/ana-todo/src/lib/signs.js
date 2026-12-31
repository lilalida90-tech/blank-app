// อ่านป้ายภาษาอังกฤษในรูป (Tesseract) เพื่อเดาว่าไปที่ไหน ทำในเครื่อง รูปไม่ออกไปไหน · ไฟล์อ่านป้ายราว 7 MB อยู่ในเว็บเราเอง โหลดเมื่อใช้
import worker from "../../node_modules/tesseract.js/dist/worker.min.js?url";
import core from "../../node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import data from "../../node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import { loadImage } from "./cutlib.js";
import { fitTo } from "./tone.js";
import { fromSign } from "./places.js";
const abs = (u) => new URL(u, location.href).href;
export async function findPlace(blobs, on, stop) {
  const { createWorker } = await import("tesseract.js").then((m) => (m.createWorker ? m : m.default));
  // Tesseract ต่อชื่อ "/eng.traineddata.gz" ให้เอง ใส่ไว้หลัง ? เพื่อใช้ชื่อไฟล์จริงที่ build ตั้งให้
  const w = await createWorker("eng", 1, { workerPath: abs(worker), corePath: abs(core), langPath: abs(data) + "?f=", workerBlobURL: false, cacheMethod: "none", gzip: true });
  try {
    await w.setParameters({ tessedit_pageseg_mode: "11" });
    for (let i = 0; i < blobs.length; i++) {
      if (stop()) return null; on(i + 1);
      try { const im = await loadImage(blobs[i]), c = fitTo(im, im.naturalWidth, im.naturalHeight, 1100), r = await w.recognize(c), p = fromSign(r.data.text); if (p) return { place: p, n: i }; } catch (e) { /* ข้ามรูปนี้ */ }
    }
    return null;
  } finally { w.terminate(); }
}
