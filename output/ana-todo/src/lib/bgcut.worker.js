// AI ตัดพื้นหลังในเครื่อง ไฟล์โมเดลอยู่กับเว็บเอง รูปไม่ถูกส่งออกไปไหน
import * as ort from "onnxruntime-web/wasm";
import wasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import mjs from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import model from "../models/silueta.onnx?url";
const abs = (u) => new URL(u, self.location.href).href, S = 320, CACHE = "ana-models";
ort.env.wasm.wasmPaths = { wasm: abs(wasm), mjs: abs(mjs) };
ort.env.wasm.numThreads = 1;

async function getModel() {
  const u = abs(model); let c = null;
  try { c = await caches.open(CACHE); const hit = await c.match(u); if (hit) return hit.arrayBuffer(); } catch (e) { c = null; }
  const r = await fetch(u); if (!r.ok) throw new Error("model " + r.status);
  const all = +r.headers.get("content-length") || 0, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; self.postMessage({ ev: "load", mb: n / 1048576, all: all / 1048576 }); }
  const b = new Blob(parts);
  if (c) { try { for (const k of await c.keys()) if (/silueta/.test(k.url)) await c.delete(k); await c.put(u, new Response(b)); } catch (e) { /* ที่เต็ม โหลดใหม่คราวหน้า */ } }
  return b.arrayBuffer();
}
let ses = null;
const load = () => { if (!ses) { ses = getModel().then((b) => ort.InferenceSession.create(b, { executionProviders: ["wasm"] })); ses.catch(() => { ses = null; }); } return ses; };

self.onmessage = async ({ data: { id, px } }) => {
  try {
    const s = await load(); self.postMessage({ ev: "run" });
    let mx = 1; for (let i = 0; i < px.length; i++) if (i % 4 < 3 && px[i] > mx) mx = px[i];
    const N = S * S, x = new Float32Array(N * 3), me = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) x[k * N + i] = (px[i * 4 + k] / mx - me[k]) / sd[k];
    const out = (await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) }))[s.outputNames[0]].data;
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < N; i++) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
    const a = new Uint8ClampedArray(N); for (let i = 0; i < N; i++) a[i] = (((out[i] - lo) / (hi - lo || 1) - 0.1) / 0.65) * 255;
    self.postMessage({ id, a }, [a.buffer]);
  } catch (e) { self.postMessage({ id, err: String((e && e.message) || e) }); }
};
