// AI อ่านรูปในเครื่อง (CLIP) ทำงานแยกจากหน้าจอ รูปไม่ถูกส่งออกไปไหน โหลดเฉพาะตัวโมเดลจาก Hugging Face
import { env, AutoTokenizer, AutoProcessor, CLIPTextModelWithProjection, CLIPVisionModelWithProjection, RawImage } from "@huggingface/transformers";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import mjs from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";

const ID = "Xenova/clip-vit-base-patch32";
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = { wasm: new URL(wasm, self.location.href).href, mjs: new URL(mjs, self.location.href).href };
env.backends.onnx.wasm.numThreads = 1;

let ready = null;
function load() {
  if (ready) return ready;
  const seen = {};
  const progress_callback = (p) => {
    if (p.status !== "progress" || !p.total) return;
    seen[p.file] = [p.loaded, p.total];
    const v = Object.values(seen);
    self.postMessage({ ev: "load", mb: v.reduce((s, x) => s + x[0], 0) / 1048576 });
  };
  const o = { dtype: "q8", device: "wasm", progress_callback };
  ready = (async () => {
    const tok = await AutoTokenizer.from_pretrained(ID, { progress_callback });
    const proc = await AutoProcessor.from_pretrained(ID, { progress_callback });
    const text = await CLIPTextModelWithProjection.from_pretrained(ID, o);
    const vision = await CLIPVisionModelWithProjection.from_pretrained(ID, o);
    return { tok, proc, text, vision };
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
const unit = (a) => { let s = 0; for (const x of a) s += x * x; s = Math.sqrt(s) || 1; return Float32Array.from(a, (x) => x / s); };

const jobs = {
  async load() { await load(); return true; },
  async text(list) {
    const m = await load(), out = [];
    for (const t of list) { const r = await m.text(m.tok([t], { padding: true, truncation: true })); out.push(unit(r.text_embeds.data)); }
    return out;
  },
  async image(blob) {
    const m = await load(), img = await RawImage.fromBlob(blob);
    const r = await m.vision(await m.proc(img.rgb()));
    return unit(r.image_embeds.data);
  }
};
let q = Promise.resolve();
self.onmessage = ({ data: { id, fn, arg } }) => {
  q = q.then(async () => {
    try { self.postMessage({ id, ok: await jobs[fn](arg) }); }
    catch (e) { self.postMessage({ id, err: String((e && e.message) || e) }); }
  });
};
