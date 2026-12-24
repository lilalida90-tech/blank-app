import { FilesetResolver, PoseLandmarker } from './vision_bundle.mjs';

{
const $ = id => document.getElementById(id);
const W = 720, H = 1280;
const stage = $('stage'), ctx = stage.getContext('2d');
const statusEl = $('status');
const setStatus = (t, err) => { statusEl.textContent = t; statusEl.classList.toggle('err', !!err); };

// ---------- joints ----------
// "l" = the character's own left = right side of a front-facing picture (same as MediaPipe "left")
const J = ['nose', 'lSh', 'rSh', 'lEl', 'rEl', 'lWr', 'rWr', 'lHip', 'rHip', 'lKn', 'rKn', 'lAn', 'rAn'];
const MP = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const MP_MIRROR = [0, 12, 11, 14, 13, 16, 15, 24, 23, 26, 25, 28, 27];
const BONES = [ // name, from, to
  ['upL', 'lSh', 'lEl'], ['foL', 'lEl', 'lWr'], ['upR', 'rSh', 'rEl'], ['foR', 'rEl', 'rWr'],
  ['thL', 'lHip', 'lKn'], ['shL', 'lKn', 'lAn'], ['thR', 'rHip', 'rKn'], ['shR', 'rKn', 'rAn'],
];

// ---------- settings ----------
const defaults = { layout: 'split', side: 'L', size: 56, bg: '#bfe8ff', rmWhite: true, bones: false };
let S = { ...defaults };
try { Object.assign(S, JSON.parse(localStorage.getItem('dt-settings') || '{}')); } catch {}
const saveSettings = () => { try { localStorage.setItem('dt-settings', JSON.stringify(S)); } catch {} };

// ---------- character ----------
let charCanvas = null; // cropped, transparent
let rig = null;        // {nose:[x,y], ...} in charCanvas px
let mesh = null;

function drawSample() {
  const c = document.createElement('canvas'); c.width = 400; c.height = 1000;
  const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  const ink = '#141414', cloth = '#2a2a30', skin = '#f6d7bf';
  const limb = (pts, w, col) => {
    for (const [lw, cc] of [[w + 8, ink], [w, col]]) {
      g.lineWidth = lw; g.strokeStyle = cc; g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.stroke();
    }
  };
  // legs
  limb([[162, 515], [155, 730], [152, 915]], 58, cloth);
  limb([[238, 515], [245, 730], [248, 915]], 58, cloth);
  // shoes
  for (const [x, d] of [[146, -1], [254, 1]]) {
    g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 4;
    g.beginPath(); g.ellipse(x + d * 8, 945, 42, 22, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  // bun
  g.fillStyle = '#2b211c'; g.beginPath(); g.arc(258, 128, 24, 0, 7); g.fill();
  // neck
  g.fillStyle = skin; g.fillRect(186, 160, 28, 50);
  // torso
  g.fillStyle = cloth; g.strokeStyle = ink; g.lineWidth = 4;
  g.beginPath(); g.moveTo(140, 200); g.lineTo(260, 200); g.lineTo(282, 235); g.lineTo(266, 545); g.lineTo(134, 545); g.lineTo(118, 235); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#1b1b1f'; g.beginPath(); g.moveTo(176, 200); g.lineTo(200, 250); g.lineTo(224, 200); g.fill();
  g.strokeStyle = '#9a9aa3'; g.lineWidth = 3; g.beginPath(); g.moveTo(200, 250); g.lineTo(200, 540); g.stroke();
  // arms
  limb([[132, 228], [100, 370], [82, 500]], 42, cloth);
  limb([[268, 228], [300, 370], [318, 500]], 42, cloth);
  for (const x of [78, 322]) { g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.arc(x, 522, 19, 0, 7); g.fill(); g.stroke(); }
  // head
  g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.arc(200, 108, 58, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#2b211c'; g.beginPath(); g.moveTo(142, 112); g.quadraticCurveTo(140, 60, 200, 56); g.quadraticCurveTo(260, 60, 258, 112); g.quadraticCurveTo(232, 82, 200, 84); g.quadraticCurveTo(168, 82, 142, 112); g.fill();
  g.strokeStyle = '#2b211c'; g.lineWidth = 3; g.beginPath(); g.moveTo(146, 100); g.quadraticCurveTo(138, 140, 150, 168); g.moveTo(254, 100); g.quadraticCurveTo(262, 140, 250, 168); g.stroke();
  // cap
  g.fillStyle = '#111'; g.beginPath(); g.arc(200, 82, 60, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(200, 80, 74, 13, 0, 0, Math.PI * 2); g.fill();
  // face
  g.strokeStyle = ink; g.lineWidth = 3.5;
  g.strokeRect(158, 100, 36, 25); g.strokeRect(206, 100, 36, 25);
  g.beginPath(); g.moveTo(194, 108); g.lineTo(206, 108); g.stroke();
  g.fillStyle = ink; for (const x of [176, 224]) { g.beginPath(); g.arc(x, 113, 4.5, 0, 7); g.fill(); }
  g.beginPath(); g.arc(234, 135, 2.6, 0, 7); g.fill();
  g.fillStyle = '#f7a6a6aa'; for (const x of [160, 240]) { g.beginPath(); g.ellipse(x, 136, 10, 6, 0, 0, 7); g.fill(); }
  g.lineWidth = 3; g.beginPath(); g.arc(200, 132, 11, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  const r = {
    nose: [200, 120], lSh: [262, 215], rSh: [138, 215], lEl: [300, 370], rEl: [100, 370], lWr: [318, 500], rWr: [82, 500],
    lHip: [238, 520], rHip: [162, 520], lKn: [245, 730], rKn: [155, 730], lAn: [248, 915], rAn: [152, 915],
  };
  return { canvas: c, rig: r };
}

function templateRig(c) {
  const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) { x0 = 0; x1 = c.width; y0 = 0; y1 = c.height; }
  const h = y1 - y0, cx = (x0 + x1) / 2, P = (fx, fy) => [cx + fx * h, y0 + fy * h];
  return {
    nose: P(0, .09), lSh: P(.07, .2), rSh: P(-.07, .2), lEl: P(.11, .35), rEl: P(-.11, .35), lWr: P(.13, .49), rWr: P(-.13, .49),
    lHip: P(.045, .52), rHip: P(-.045, .52), lKn: P(.05, .74), rKn: P(-.05, .74), lAn: P(.05, .95), rAn: P(-.05, .95),
  };
}

function prepareUpload(img, removeWhite) {
  const scale = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h), d = id.data;
  if (removeWhite) {
    const seen = new Uint8Array(w * h), st = [];
    const isBg = i => d[i * 4 + 3] < 10 || (d[i * 4] > 228 && d[i * 4 + 1] > 228 && d[i * 4 + 2] > 228);
    for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
    while (st.length) {
      const i = st.pop(); if (seen[i] || !isBg(i)) continue; seen[i] = 1; d[i * 4 + 3] = 0;
      const x = i % w; if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < w * (h - 1)) st.push(i + w);
    }
    g.putImageData(id, 0, 0);
  }
  // crop to content
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return c;
  const p = 6; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w - 1, x1 + p); y1 = Math.min(h - 1, y1 + p);
  const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, -x0, -y0);
  return o;
}

// ---------- geometry ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = a => Math.hypot(a[0], a[1]);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const ang = a => Math.atan2(a[1], a[0]);
const rot = (a, t) => [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];
const wrap = t => Math.atan2(Math.sin(t), Math.cos(t));
function segDist(p, a, b) {
  const ab = sub(b, a), t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2 || 1)));
  return len(sub(p, add(a, mul(ab, t))));
}
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// all skin "influences": torso, head, 8 limbs
function restFrame(r) {
  const neck = mid(r.lSh, r.rSh), pelvis = mid(r.lHip, r.rHip);
  return { ...r, neck, pelvis };
}

// influences: 0 torso, 1 head, 2.. BONES order (upL foL upR foR thL shL thR shR)
const ADJ = [[0, 1, 2, 4, 6, 8], [1, 0], [2, 0, 3], [3, 2], [4, 0, 5], [5, 4], [6, 0, 7], [7, 6], [8, 0, 9], [9, 8]];
const DRAW_ORDER = [6, 7, 8, 9, 0, 1, 2, 3, 4, 5];

function buildMesh() {
  const c = charCanvas, w = c.width, h = c.height, R = restFrame(rig);
  const data = c.getContext('2d').getImageData(0, 0, w, h).data;
  const torsoPoly = [R.lSh, R.rSh, R.rHip, R.lHip];
  const headR = len(sub(R.nose, R.neck)) * 0.75;
  const infl = [
    p => inPoly(p, torsoPoly) ? 0 : Math.min(...torsoPoly.map((q, i) => segDist(p, q, torsoPoly[(i + 1) % 4]))),
    p => Math.min(segDist(p, R.neck, R.nose), Math.max(0, len(sub(p, R.nose)) - headR)),
    ...BONES.map(([, a, b]) => p => segDist(p, R[a], R[b])),
  ];
  // 1. split the picture into body parts (nearest influence)
  const lab = new Int8Array(w * h).fill(-1);
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    let any = false;
    for (let dy = 0; dy < 2 && !any; dy++) for (let dx = 0; dx < 2; dx++) if (y + dy < h && x + dx < w && data[((y + dy) * w + x + dx) * 4 + 3] > 4) { any = true; break; }
    if (!any) continue;
    const p = [x + 1, y + 1]; let best = 0, bd = Infinity;
    for (let k = 0; k < infl.length; k++) { const d = infl[k](p); if (d < bd) { bd = d; best = k; } }
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (y + dy < h && x + dx < w && data[((y + dy) * w + x + dx) * 4 + 3] > 4) lab[(y + dy) * w + x + dx] = best;
  }
  // 2. one textured mesh per part, weights only between neighbouring bones
  const cell = Math.max(6, Math.round(h / 72)), soft = cell * 0.8, G = 3;
  const parts = [];
  for (let k = 0; k < infl.length; k++) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lab[y * w + x] === k) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) continue;
    x0 = Math.max(0, x0 - G); y0 = Math.max(0, y0 - G); x1 = Math.min(w - 1, x1 + G); y1 = Math.min(h - 1, y1 + G);
    const pw = x1 - x0 + 1, ph = y1 - y0 + 1;
    const pc = document.createElement('canvas'); pc.width = pw; pc.height = ph;
    const pg = pc.getContext('2d'), id = pg.createImageData(pw, ph), o = id.data;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let mine = lab[y * w + x] === k;
      if (!mine && lab[y * w + x] >= 0) for (let dy = -G; dy <= G && !mine; dy++) for (let dx = -G; dx <= G; dx++) {
        const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h && xx >= 0 && xx < w && lab[yy * w + xx] === k) { mine = true; break; }
      }
      if (!mine) continue;
      const si = (y * w + x) * 4, di = ((y - y0) * pw + x - x0) * 4;
      o[di] = data[si]; o[di + 1] = data[si + 1]; o[di + 2] = data[si + 2]; o[di + 3] = data[si + 3];
    }
    pg.putImageData(id, 0, 0);
    const nx = Math.ceil(pw / cell), ny = Math.ceil(ph / cell), vw = nx + 1;
    const pos = [], uv = [], wts = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const lx = Math.min(i * cell, pw), ly = Math.min(j * cell, ph), p = [x0 + lx, y0 + ly];
      pos.push(p); uv.push(lx / pw, ly / ph);
      const ws = ADJ[k].map(q => [q, 1 / (infl[q](p) + soft) ** 4]);
      const tot = ws.reduce((s, x) => s + x[1], 0);
      wts.push(ws.map(([q, v]) => [q, v / tot]).filter(x => x[1] > 0.002));
    }
    const idx = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let solid = false;
      for (let y = j * cell; y < Math.min(ph, (j + 1) * cell) && !solid; y++)
        for (let x = i * cell; x < Math.min(pw, (i + 1) * cell); x++) if (o[(y * pw + x) * 4 + 3] > 4) { solid = true; break; }
      if (!solid) continue;
      const a = j * vw + i, b = a + 1, cc = a + vw, d = cc + 1;
      idx.push(a, b, cc, b, d, cc);
    }
    parts[k] = { k, canvas: pc, pos, wts, uv: new Float32Array(uv), idx: new Uint32Array(idx), out: new Float32Array(pos.length * 2) };
  }
  mesh = { parts, R };
  glUpload();
}

// ---------- WebGL renderer ----------
const glc = document.createElement('canvas'); glc.width = W; glc.height = H;
const gl = glc.getContext('webgl', { premultipliedAlpha: true, alpha: true });
let prog;
if (gl) {
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 t;uniform vec2 r;varying vec2 v;void main(){v=t;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0,1);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,v);}'));
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.getExtension('OES_element_index_uint');
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
let glParts = [];
function glUpload() {
  if (!gl) return;
  for (const g of glParts) { gl.deleteTexture(g.tex); gl.deleteBuffer(g.bPos); gl.deleteBuffer(g.bUV); gl.deleteBuffer(g.bIdx); }
  glParts = [];
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (const k of DRAW_ORDER) {
    const part = mesh.parts[k]; if (!part || !part.idx.length) continue;
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, part.canvas);
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
    const bPos = gl.createBuffer(), bUV = gl.createBuffer(), bIdx = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bUV); gl.bufferData(gl.ARRAY_BUFFER, part.uv, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, part.idx, gl.STATIC_DRAW);
    glParts.push({ part, tex, bPos, bUV, bIdx, n: part.idx.length });
  }
}
function glDraw() {
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(prog);
  gl.uniform2f(gl.getUniformLocation(prog, 'r'), W, H);
  const lp = gl.getAttribLocation(prog, 'p'), lt = gl.getAttribLocation(prog, 't');
  for (const g of glParts) {
    gl.bindBuffer(gl.ARRAY_BUFFER, g.bPos); gl.bufferData(gl.ARRAY_BUFFER, g.part.out, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, g.bUV); gl.enableVertexAttribArray(lt); gl.vertexAttribPointer(lt, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.bIdx);
    gl.bindTexture(gl.TEXTURE_2D, g.tex);
    gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
  }
}

// ---------- pose → character ----------
const live = { pts: null, dirs: {}, base: null, delta: [0, 0], seen: 0 };

function restDirs(R) {
  const d = { torso: ang(sub(R.neck, R.pelvis)), head: ang(sub(R.nose, R.neck)), hips: ang(sub(R.lHip, R.rHip)) };
  for (const [n, a, b] of BONES) d[n] = ang(sub(R[b], R[a]));
  return d;
}

// pts: {joint:[x,y,vis]} in video px (already mirrored if needed)
function updateLive(pts) {
  const R = mesh.R, rest = restDirs(R);
  const ok = k => pts && pts[k] && pts[k][2] > 0.5;
  const target = {};
  const set = (name, ready, vec) => { target[name] = ready ? ang(vec) : rest[name]; };
  const P = k => [pts[k][0], pts[k][1]];
  const haveTorso = ok('lSh') && ok('rSh') && ok('lHip') && ok('rHip');
  let neck, pelvis;
  if (haveTorso) { neck = mid(P('lSh'), P('rSh')); pelvis = mid(P('lHip'), P('rHip')); }
  set('torso', haveTorso, haveTorso && sub(neck, pelvis));
  set('head', haveTorso && ok('nose'), haveTorso && sub(P('nose'), neck));
  const hipVec = ok('lHip') && ok('rHip') ? sub(P('lHip'), P('rHip')) : null;
  const torsoLen = haveTorso ? len(sub(neck, pelvis)) : 0;
  set('hips', hipVec && len(hipVec) > torsoLen * 0.25, hipVec);
  for (const [n, a, b] of BONES) set(n, ok(a) && ok(b), ok(a) && ok(b) && sub(P(b), P(a)));
  // smooth angles
  const k = haveTorso ? 0.55 : 0.08;
  for (const n in target) {
    const cur = live.dirs[n] ?? rest[n];
    live.dirs[n] = cur + wrap(target[n] - cur) * k;
  }
  // body translation (jumps, sways), measured in torso lengths
  if (haveTorso) {
    live.base = live.base ? add(mul(live.base, 0.97), mul(pelvis, 0.03)) : pelvis;
    const dl = mul(sub(pelvis, live.base), len(sub(R.neck, R.pelvis)) / torsoLen);
    const lim = len(sub(R.neck, R.pelvis)) * 1.2;
    const t = [Math.max(-lim, Math.min(lim, dl[0])), Math.max(-lim, Math.min(lim, dl[1]))];
    live.delta = add(mul(live.delta, 0.5), mul(t, 0.5));
  } else live.delta = mul(live.delta, 0.9);
}

function pose() {
  const R = mesh.R, rest = restDirs(R), D = n => live.dirs[n] ?? rest[n];
  const dTorso = wrap(D('torso') - rest.torso), dHips = wrap(D('hips') - rest.hips);
  const J2 = {};
  J2.pelvis = R.pelvis;
  J2.neck = add(J2.pelvis, rot(sub(R.neck, R.pelvis), dTorso));
  for (const s of ['lSh', 'rSh']) J2[s] = add(J2.neck, rot(sub(R[s], R.neck), dTorso));
  for (const s of ['lHip', 'rHip']) J2[s] = add(J2.pelvis, rot(sub(R[s], R.pelvis), dHips));
  J2.nose = add(J2.neck, rot(sub(R.nose, R.neck), wrap(D('head') - rest.head)));
  for (const [n, a, b] of BONES) J2[b] = add(J2[a], rot(sub(R[b], R[a]), wrap(D(n) - rest[n])));
  // one rigid transform per influence: p' = A' + rot(p - A, t)
  const T = [
    [R.pelvis, J2.pelvis, dTorso],
    [R.neck, J2.neck, wrap(D('head') - rest.head)],
    ...BONES.map(([n, a]) => [R[a], J2[a], wrap(D(n) - rest[n])]),
  ].map(([A, A2, t]) => [A, A2, Math.cos(t), Math.sin(t)]);
  return { J2, T };
}

function placement(area) {
  const R = mesh.R;
  const footY = Math.max(R.lAn[1], R.rAn[1]) + charCanvas.height * 0.02;
  const s = (area.h * S.size / 100) / footY;
  const ox = area.cx, oy = area.floor - s * (footY - R.pelvis[1]);
  return { s, ox, oy };
}

function skin(area) {
  const { T } = pose(), { s, ox, oy } = placement(area), R = mesh.R;
  const dx = live.delta[0] - R.pelvis[0], dy = live.delta[1] - R.pelvis[1];
  for (const part of mesh.parts) {
    if (!part) continue;
    const out = part.out;
    for (let i = 0; i < part.pos.length; i++) {
      const p = part.pos[i]; let x = 0, y = 0;
      for (const [k, wt] of part.wts[i]) {
        const [A, A2, c, sn] = T[k], px = p[0] - A[0], py = p[1] - A[1];
        x += wt * (A2[0] + px * c - py * sn); y += wt * (A2[1] + px * sn + py * c);
      }
      out[i * 2] = ox + s * (x + dx); out[i * 2 + 1] = oy + s * (y + dy);
    }
  }
}

// ---------- camera + detection ----------
const video = document.createElement('video'); video.playsInline = true; video.muted = true;
let stream = null, facing = 'user', landmarker = null, imgLandmarker = null, vision = null, modelBytes = null, lastT = -1;

async function loadModel() {
  try {
    const res = await fetch(new URL('pose_landmarker_lite.task', import.meta.url));
    const total = +res.headers.get('content-length') || 5777746, rd = res.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; setStatus(`กำลังโหลดตัวจับท่าทาง… ${Math.min(99, Math.round(got / total * 100))}%`); }
    modelBytes = new Uint8Array(got); let o = 0; for (const p of parts) { modelBytes.set(p, o); o += p.length; }
    vision = await FilesetResolver.forVisionTasks(new URL('wasm', import.meta.url).href);
    const mk = delegate => PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate }, runningMode: 'VIDEO', numPoses: 1 });
    try { landmarker = await mk('GPU'); } catch { landmarker = await mk('CPU'); }
    setStatus('พร้อมแล้ว กด "เปิดกล้อง" ได้เลย');
  } catch (e) {
    console.error(e); setStatus('โหลดตัวจับท่าทางไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง', true);
  }
}

async function startCam() {
  try {
    stream?.getTracks().forEach(t => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream; await video.play();
    $('overlay').classList.add('hide'); $('flipBtn').disabled = false; $('recBtn').disabled = false;
    $('camBtn').textContent = 'ปิดกล้อง';
    if (landmarker) setStatus('ยืนให้เห็นเต็มตัว แล้วเริ่มเต้นได้เลย');
  } catch (e) {
    console.error(e);
    const msg = e.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้' :
      'เปิดกล้องไม่ได้ในหน้านี้ ถ้าเปิดอยู่ในแอป Claude บนมือถือ ให้เปิดลิงก์ใน Chrome หรือ Safari แทน แล้วกดอนุญาตกล้อง';
    setStatus(msg, true);
  }
}
function stopCam() {
  stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
  $('overlay').classList.remove('hide'); $('flipBtn').disabled = true; $('recBtn').disabled = true; $('camBtn').textContent = 'เปิดกล้อง';
}

function detect() {
  if (window.__dtFake) { live.pts = window.__dtFake; return; }
  if (!landmarker || !stream || video.readyState < 2 || video.currentTime === lastT) return;
  lastT = video.currentTime;
  let res; try { res = landmarker.detectForVideo(video, performance.now()); } catch { return; }
  const lm = res.landmarks?.[0];
  if (!lm) { live.pts = null; return; }
  const mirror = facing === 'user', vw = video.videoWidth, vh = video.videoHeight, idx = mirror ? MP_MIRROR : MP;
  const pts = {};
  J.forEach((k, i) => { const p = lm[idx[i]]; pts[k] = [(mirror ? 1 - p.x : p.x) * vw, p.y * vh, p.visibility ?? 1]; });
  live.pts = pts; live.raw = lm;
}

// ---------- drawing ----------
let bgImg = null;
function cover(src, sw, sh, x, y, w, h, mirror) {
  const r = Math.max(w / sw, h / sh), dw = sw * r, dh = sh * r;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (mirror) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh); }
  else ctx.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
  return { r, dw, dh, ox: x + (w - dw) / 2, oy: y + (h - dh) / 2 };
}

function frame() {
  detect();
  const split = S.layout === 'split', left = S.side === 'L';
  const half = W / 2;
  const camRect = split ? { x: left ? half : 0, y: 0, w: half, h: H } : { x: 0, y: 0, w: W, h: H };
  const carRect = split ? { x: left ? 0 : half, y: 0, w: half, h: H } : { x: 0, y: 0, w: W, h: H };
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, W, H);
  // cartoon background
  if (split) {
    ctx.fillStyle = S.bg; ctx.fillRect(carRect.x, carRect.y, carRect.w, carRect.h);
    if (bgImg) cover(bgImg, bgImg.naturalWidth, bgImg.naturalHeight, carRect.x, carRect.y, carRect.w, carRect.h);
  }
  let vmap = null;
  if (stream && video.readyState >= 2) vmap = cover(video, video.videoWidth, video.videoHeight, camRect.x, camRect.y, camRect.w, camRect.h, facing === 'user');
  else if (!split) { ctx.fillStyle = S.bg; ctx.fillRect(0, 0, W, H); if (bgImg) cover(bgImg, bgImg.naturalWidth, bgImg.naturalHeight, 0, 0, W, H); }
  if (split) { ctx.fillStyle = '#fff'; ctx.fillRect(half - 1.5, 0, 3, H); }
  // skeleton on the person
  if (S.bones && vmap && live.pts) {
    ctx.save(); ctx.beginPath(); ctx.rect(camRect.x, camRect.y, camRect.w, camRect.h); ctx.clip();
    const m = p => [vmap.ox + p[0] * vmap.r, vmap.oy + p[1] * vmap.r];
    ctx.strokeStyle = '#ff3d7f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    const pairs = [['lSh', 'rSh'], ['lHip', 'rHip'], ['lSh', 'lHip'], ['rSh', 'rHip'], ...BONES.map(b => [b[1], b[2]])];
    for (const [a, b] of pairs) { const A = live.pts[a], B = live.pts[b]; if (A[2] > .5 && B[2] > .5) { ctx.beginPath(); ctx.moveTo(...m(A)); ctx.lineTo(...m(B)); ctx.stroke(); } }
    ctx.restore();
  }
  // cartoon
  if (mesh) {
    updateLive(live.pts);
    const area = split ? { cx: carRect.x + carRect.w / 2, floor: H * 0.95, h: H } :
      { cx: left ? W * 0.3 : W * 0.7, floor: H * 0.95, h: H };
    skin(area);
    if (gl) {
      glDraw();
      ctx.save(); if (split) { ctx.beginPath(); ctx.rect(carRect.x, carRect.y, carRect.w, carRect.h); ctx.clip(); }
      ctx.drawImage(glc, 0, 0); ctx.restore();
    }
  }
  requestAnimationFrame(frame);
}

// ---------- character management ----------
function setCharacter(c, r, persist) {
  charCanvas = c; rig = r; buildMesh();
  live.dirs = {}; live.base = null;
  $('charThumb').src = c.toDataURL('image/png');
  if (persist) {
    try { localStorage.setItem('dt-char', JSON.stringify({ img: c.toDataURL('image/png'), rig: r })); }
    catch { setStatus('รูปใหญ่เกินจะจำไว้ในเบราว์เซอร์ ครั้งหน้าต้องเพิ่มรูปใหม่'); }
  }
}
function useSample() {
  const s = drawSample(); setCharacter(s.canvas, s.rig, false);
  try { localStorage.removeItem('dt-char'); } catch {}
}
function loadImage(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }

async function autoRig(c) {
  if (!vision || !modelBytes) return null;
  try {
    if (!imgLandmarker) imgLandmarker = await PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1 });
    const pad = Math.round(c.height * 0.1), t = document.createElement('canvas');
    t.width = c.width + pad * 2; t.height = c.height + pad * 2;
    const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.drawImage(c, pad, pad);
    const lm = imgLandmarker.detect(t).landmarks?.[0];
    if (!lm) return null;
    const r = {}; J.forEach((k, i) => { r[k] = [lm[MP[i]].x * t.width - pad, lm[MP[i]].y * t.height - pad]; });
    return r;
  } catch (e) { console.error(e); return null; }
}

$('charFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  setStatus('กำลังเตรียมรูป…');
  try {
    const url = URL.createObjectURL(f), img = await loadImage(url); URL.revokeObjectURL(url);
    const c = prepareUpload(img, S.rmWhite);
    const r = (await autoRig(c)) || templateRig(c);
    setCharacter(c, r, true);
    setStatus('เพิ่มตัวการ์ตูนแล้ว เช็กจุดข้อต่อให้ตรงก่อนนะ');
    openRig();
  } catch (err) { console.error(err); setStatus('เปิดรูปนี้ไม่ได้ ลองไฟล์ PNG หรือ JPG', true); }
  e.target.value = '';
});
$('sampleBtn').onclick = useSample;

// ---------- rig editor ----------
const rc = $('rigc'), rg = rc.getContext('2d');
let editRig = null, dragKey = null;
const colorOf = k => k === 'nose' ? '#f5b700' : k[0] === 'r' ? '#ff3d7f' : '#0b9fa2';
function drawRig() {
  rg.clearRect(0, 0, rc.width, rc.height); rg.drawImage(charCanvas, 0, 0);
  const R = restFrame(editRig), u = Math.max(3, charCanvas.height / 220);
  rg.lineWidth = u * 1.4; rg.strokeStyle = '#18181bcc'; rg.lineCap = 'round';
  const lines = [['neck', 'nose'], ['lSh', 'rSh'], ['lHip', 'rHip'], ['neck', 'pelvis'], ...BONES.map(b => [b[1], b[2]])];
  for (const [a, b] of lines) { rg.beginPath(); rg.moveTo(...R[a]); rg.lineTo(...R[b]); rg.stroke(); }
  for (const k of J) { rg.fillStyle = colorOf(k); rg.strokeStyle = '#fff'; rg.lineWidth = u; rg.beginPath(); rg.arc(...editRig[k], u * 3.2, 0, 7); rg.fill(); rg.stroke(); }
}
function openRig() {
  rc.width = charCanvas.width; rc.height = charCanvas.height;
  editRig = JSON.parse(JSON.stringify(rig)); erasing = false; $('rigErase').setAttribute('aria-pressed', false); drawRig();
  $('rig').classList.add('show'); $('rigDone').focus();
}
const toImg = e => { const b = rc.getBoundingClientRect(), s = Math.min(b.width / rc.width, b.height / rc.height), ox = (b.width - rc.width * s) / 2, oy = (b.height - rc.height * s) / 2; return [(e.clientX - b.left - ox) / s, (e.clientY - b.top - oy) / s, s]; };
let erasing = false;
function floodErase(x0, y0) {
  const c = charCanvas, w = c.width, h = c.height, g = c.getContext('2d'), id = g.getImageData(0, 0, w, h), d = id.data;
  x0 = Math.round(x0); y0 = Math.round(y0); if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return;
  const near = i => d[i * 4 + 3] > 0 && d[i * 4] > 215 && d[i * 4 + 1] > 215 && d[i * 4 + 2] > 215;
  if (!near(y0 * w + x0)) return;
  const st = [y0 * w + x0];
  while (st.length) {
    const i = st.pop(); if (!near(i)) continue; d[i * 4 + 3] = 0;
    const x = i % w; if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (i >= w) st.push(i - w); if (i < w * (h - 1)) st.push(i + w);
  }
  g.putImageData(id, 0, 0); drawRig();
}
$('rigErase').onclick = () => { erasing = !erasing; $('rigErase').setAttribute('aria-pressed', erasing); };
rc.addEventListener('pointerdown', e => {
  const [x, y, s] = toImg(e);
  if (erasing) { floodErase(x, y); return; } let best = null, bd = 36 / s;
  for (const k of J) { const d = Math.hypot(editRig[k][0] - x, editRig[k][1] - y); if (d < bd) { bd = d; best = k; } }
  if (best) { dragKey = best; rc.setPointerCapture(e.pointerId); }
});
rc.addEventListener('pointermove', e => { if (!dragKey) return; const [x, y] = toImg(e); editRig[dragKey] = [Math.max(0, Math.min(rc.width, x)), Math.max(0, Math.min(rc.height, y))]; drawRig(); });
rc.addEventListener('pointerup', () => { dragKey = null; });
$('rigBtn').onclick = openRig;
$('rigReset').onclick = () => { editRig = templateRig(charCanvas); drawRig(); };
$('rigAuto').onclick = async () => { const r = await autoRig(charCanvas); if (r) { editRig = r; drawRig(); } else setStatus('หาจุดอัตโนมัติไม่เจอ ลากจุดเองได้เลย'); };
$('rigDone').onclick = () => { $('rig').classList.remove('show'); setCharacter(charCanvas, editRig, charCanvas !== sampleCanvasRef()); };
let _sample = null; const sampleCanvasRef = () => _sample;
addEventListener('keydown', e => { if (e.key === 'Escape') $('rig').classList.remove('show'); });

// ---------- layout controls ----------
function syncUI() {
  $('lySplit').setAttribute('aria-pressed', S.layout === 'split'); $('lySame').setAttribute('aria-pressed', S.layout === 'same');
  $('sideL').setAttribute('aria-pressed', S.side === 'L'); $('sideR').setAttribute('aria-pressed', S.side === 'R');
  $('size').value = S.size; $('bgColor').value = S.bg; $('rmWhite').checked = S.rmWhite; $('showBones').checked = S.bones;
}
const setS = (k, v) => { S[k] = v; saveSettings(); syncUI(); window.claude?.hot?.snapshot?.(() => S); };
$('lySplit').onclick = () => setS('layout', 'split');
$('lySame').onclick = () => setS('layout', 'same');
$('sideL').onclick = () => setS('side', 'L');
$('sideR').onclick = () => setS('side', 'R');
$('size').oninput = e => setS('size', +e.target.value);
$('bgColor').oninput = e => setS('bg', e.target.value);
$('rmWhite').onchange = e => setS('rmWhite', e.target.checked);
$('showBones').onchange = e => setS('bones', e.target.checked);
$('bgFile').onchange = async e => { const f = e.target.files[0]; if (f) { const u = URL.createObjectURL(f); bgImg = await loadImage(u); } e.target.value = ''; };
$('bgClear').onclick = () => { bgImg = null; };
$('camBtn').onclick = () => stream ? stopCam() : startCam();
$('flipBtn').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; startCam(); };

// ---------- music + recording ----------
const music = $('music');
let actx = null, adest = null, recorder = null, chunks = [], recBlob = null, recTimer = null;
$('musicFile').onchange = e => { const f = e.target.files[0]; if (!f) return; music.src = URL.createObjectURL(f); $('musicName').textContent = f.name; };
const pickMime = () => ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => window.MediaRecorder?.isTypeSupported?.(m)) || '';

$('recBtn').onclick = async () => {
  if (!window.MediaRecorder) { setStatus('เบราว์เซอร์นี้อัดคลิปไม่ได้ ลองใช้ Chrome', true); return; }
  if (music.src && !actx) {
    try { actx = new AudioContext(); const src = actx.createMediaElementSource(music); adest = actx.createMediaStreamDestination(); src.connect(actx.destination); src.connect(adest); } catch (e) { console.error(e); }
  }
  actx?.resume();
  $('recBtn').disabled = true;
  const cd = $('count'); cd.style.display = 'grid';
  for (const n of [3, 2, 1]) { cd.textContent = n; await new Promise(r => setTimeout(r, 1000)); }
  cd.style.display = 'none';
  const st = stage.captureStream(30);
  if (adest && music.src) { adest.stream.getAudioTracks().forEach(t => st.addTrack(t)); music.currentTime = 0; music.play().catch(() => {}); }
  const mime = pickMime();
  recorder = new MediaRecorder(st, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : {});
  chunks = [];
  recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    music.pause(); clearTimeout(recTimer);
    recBlob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
    const v = $('result'); v.src = URL.createObjectURL(recBlob); v.style.display = 'block';
    $('recdot').style.display = 'none'; $('stopBtn').disabled = true; $('recBtn').disabled = !stream;
    $('saveBtn').style.display = '';
    setStatus('อัดเสร็จแล้ว ดูคลิปด้านล่าง แล้วกดบันทึกได้เลย');
  };
  recorder.start(500);
  $('recdot').style.display = 'block'; $('stopBtn').disabled = false;
  recTimer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), 60000);
};
$('stopBtn').onclick = () => recorder?.state === 'recording' && recorder.stop();

let downloads = null;
$('saveBtn').onclick = async () => {
  if (!recBlob) return;
  const ext = recBlob.type.includes('mp4') ? 'mp4' : 'webm';
  if (!downloads) { // normal website: plain download link
    const a = document.createElement('a'); a.href = URL.createObjectURL(recBlob); a.download = `dance-twin-${Date.now()}.${ext}`;
    document.body.appendChild(a); a.click(); a.remove(); setStatus('บันทึกคลิปแล้ว ดูในโฟลเดอร์ดาวน์โหลด'); return;
  }
  try { await downloads.save({ filename: `dance-twin.${ext}`, data: recBlob }); setStatus('บันทึกคลิปแล้ว'); }
  catch (e) {
    const c = e?.code;
    setStatus(c === 'declined' ? 'ยกเลิกการบันทึก' : c === 'host_unavailable' ? 'แอปนี้บันทึกไฟล์ไม่ได้ ลองเปิดลิงก์ในเบราว์เซอร์' : 'บันทึกไม่สำเร็จ ลองอีกครั้ง', c !== 'declined');
  }
};

// ---------- boot ----------
function start(data) {
  if (data && typeof data === 'object' && data.layout) Object.assign(S, data);
  syncUI();
  const s = drawSample(); _sample = s.canvas;
  let restored = false;
  try {
    const saved = JSON.parse(localStorage.getItem('dt-char') || 'null');
    if (saved?.img && saved.rig) { restored = true; loadImage(saved.img).then(img => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); setCharacter(c, saved.rig, false); }).catch(() => setCharacter(s.canvas, s.rig, false)); }
  } catch {}
  if (!restored) setCharacter(s.canvas, s.rig, false);
  if (!gl) setStatus('เครื่องนี้แสดงตัวการ์ตูนไม่ได้ (ไม่รองรับ WebGL)', true);
  requestAnimationFrame(frame);
  loadModel();
  window.claude?.use?.('downloads').then(d => { downloads = d; }).catch(() => {});
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
window.__dt = { live, get mesh() { return mesh; }, updateLive, J };
}
