/**
 * public/js/arena/buildings.js
 * Gedung & properti pinggir jalan gaya komik (acuan: landing-bg-city).
 *
 * API:
 *   const city = createBuildings({ metrics: track.metrics, seed: 7 });
 *   scene.add(city.group);
 *   city.update(dt, speed);   // segmen bergerak ke +Z lalu didaur ulang ke ujung jauh (-Z)
 *   city.dispose();
 *
 * Varian: toko berkanopi, ruko bertingkat, menara+antena, apartemen multi-warna,
 *         kantor bata, slab kuning (6 gedung) + lampu jalan melengkung, semak berpot, rambu (3 prop).
 * Fasad = CanvasTexture (outline navy + halftone + jendela) → 1 draw call badan + 1 draw call
 * ekstra (kanopi/atap/antena, vertex-color) per gedung. Prop = 1 draw call.
 */
import * as THREE from 'three';
import { PALETTE, deriveMetrics } from './track.js';

const PPU = 48;   // piksel tekstur per unit dunia
const hex = n => '#' + n.toString(16).padStart(6, '0');
const C = {
  navy: hex(PALETTE.navy), blue: hex(PALETTE.blue), gold: hex(PALETTE.gold), cream: hex(PALETTE.cream),
  red: hex(PALETTE.red), sky: hex(PALETTE.sky), purple: hex(PALETTE.purple),
  deepBlue: '#0E4DB8', paleBlue: '#7DB6FF', brick: '#D1342B', darkRed: '#A3221D', darkGold: '#D9A300'
};
const GREEN = 0x2FA84F, LIME = 0x7AD14B, POLE = 0x1B2C5A;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(w)); c.height = Math.max(8, Math.round(h)); return [c, c.getContext('2d')]; };
function canvasTex(cv, aniso) { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }

/* ======================= Painter kanvas (gaya komik) ======================= */
function halftone(g, x, y, w, h, color, { step = 7, rMax = 2.6, dir = 'down' } = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = color;
  for (let py = y, row = 0; py < y + h + step; py += step, row++)
    for (let px = x + (row % 2) * step / 2; px < x + w + step; px += step) {
      const tx = (px - x) / w, ty = (py - y) / h;
      const t = dir === 'down' ? ty : dir === 'up' ? 1 - ty : dir === 'right' ? tx : dir === 'left' ? 1 - tx : 1;
      const r = rMax * Math.max(0, Math.min(1, t));
      if (r < 0.5) continue;
      g.beginPath(); g.arc(px, py, r, 0, 6.2832); g.fill();
    }
  g.restore();
}
function rect(g, x, y, w, h, fill, lw = 4) {
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  if (lw) { g.lineWidth = lw; g.strokeStyle = C.navy; g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw); }
}
function windowPane(g, x, y, w, h, rng, o = {}) {
  const cols = o.cols || 2, rows = o.rows || 2, t = Math.max(3, Math.min(w, h) * 0.14);
  g.fillStyle = C.navy; g.fillRect(x, y, w, h);
  g.fillStyle = o.frame || C.cream; g.fillRect(x + 2, y + 2, w - 4, h - 4);
  const px = x + 2 + t, py = y + 2 + t, pw = w - 4 - 2 * t, ph = h - 4 - 2 * t, gap = 2.5;
  const cw = (pw - gap * (cols - 1)) / cols, ch = (ph - gap * (rows - 1)) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = px + c * (cw + gap), cy = py + r * (ch + gap), roll = rng();
    g.fillStyle = roll < (o.lit ?? 0.55) ? C.gold : roll < 0.8 ? C.sky : roll < 0.92 ? C.purple : C.cream;
    g.fillRect(cx, cy, cw, ch);
    g.strokeStyle = 'rgba(255,248,232,.85)'; g.lineWidth = 1.6;      // kilau kaca
    g.beginPath(); g.moveTo(cx + cw * 0.2, cy + ch * 0.85); g.lineTo(cx + cw * 0.55, cy + ch * 0.15); g.stroke();
  }
}
function circle(g, cx, cy, r, fill) {
  g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.fillStyle = fill; g.fill(); g.lineWidth = 4; g.strokeStyle = C.navy; g.stroke();
}

function paintShop(g, W, H, r) {
  rect(g, 0, 0, W, H, C.red, 0); halftone(g, 0, 0, W, H, C.darkRed, { dir: 'right' });
  for (let i = 0; i < 3; i++) windowPane(g, W * (0.09 + i * 0.3), H * 0.08, W * 0.22, H * 0.36, r, { frame: C.blue });
  rect(g, 0, H * 0.5, W, H * 0.09, C.blue);
  windowPane(g, W * 0.06, H * 0.66, W * 0.52, H * 0.3, r, { frame: C.cream, cols: 3, rows: 1, lit: 0.85 });
  rect(g, W * 0.66, H * 0.62, W * 0.27, H * 0.38, C.blue);
  circle(g, W * 0.795, H * 0.78, W * 0.07, C.gold);
}
function paintRuko(g, W, H, r) {
  rect(g, 0, 0, W, H, C.gold, 0); halftone(g, 0, 0, W, H, C.darkGold, { dir: 'down' });
  const fh = H * 0.235;
  for (let f = 0; f < 3; f++) {
    for (let i = 0; i < 3; i++) windowPane(g, W * (0.1 + i * 0.29), H * 0.035 + f * fh, W * 0.22, fh * 0.72, r, { frame: C.blue });
    rect(g, 0, H * 0.035 + f * fh + fh * 0.8, W, H * 0.02, C.red, 3);
  }
  rect(g, 0, H * 0.78, W, H * 0.07, C.red);
  rect(g, W * 0.08, H * 0.86, W * 0.5, H * 0.14, C.blue);
  for (let y = H * 0.89; y < H * 0.99; y += H * 0.025) rect(g, W * 0.08, y, W * 0.5, 2, C.navy, 0);
  windowPane(g, W * 0.66, H * 0.86, W * 0.26, H * 0.14, r, { cols: 1, rows: 1, lit: 1 });
}
function paintTower(g, W, H, r) {
  rect(g, 0, 0, W, H, C.blue, 0); halftone(g, 0, 0, W, H, C.deepBlue, { dir: 'left' });
  g.fillStyle = 'rgba(255,248,232,.35)';
  for (const fx of [0.05, 0.36, 0.67, 0.93]) g.fillRect(W * fx - 2, 0, 5, H);
  const rows = Math.max(4, Math.floor(H / (PPU * 1.15))), area = H * 0.8, rh = area / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < 3; x++)
    windowPane(g, W * (0.1 + x * 0.3), H * 0.07 + y * rh, W * 0.22, rh * 0.7, r, { cols: 1, rows: 2, lit: 0.5 });
  rect(g, 0, 0, W, H * 0.035, C.red);
  rect(g, 0, H * 0.9, W, H * 0.1, C.navy);
  rect(g, W * 0.3, H * 0.915, W * 0.4, H * 0.085, C.gold);
}
function paintApartment(g, W, H, r) {
  rect(g, 0, 0, W, H, C.blue, 0);
  const rows = Math.max(4, Math.floor(H / (PPU * 1.35))), rh = (H * 0.88) / rows, bands = [C.red, C.gold, C.blue];
  for (let y = 0; y < rows; y++) {
    const col = bands[Math.floor(y / 2) % 3], y0 = y * rh;
    rect(g, 0, y0, W, rh, col, 0);
    halftone(g, 0, y0, W, rh, 'rgba(16,27,53,.35)', { dir: 'down', rMax: 2.2 });
    for (let x = 0; x < 3; x++) windowPane(g, W * (0.09 + x * 0.3), y0 + rh * 0.12, W * 0.22, rh * 0.62, r, { frame: C.cream });
    rect(g, W * 0.04, y0 + rh * 0.82, W * 0.92, rh * 0.14, C.navy, 0);              // balkon
    g.fillStyle = C.cream; for (let b = 0; b < 14; b++) g.fillRect(W * 0.06 + b * (W * 0.88 / 14), y0 + rh * 0.84, 2, rh * 0.1);
  }
  rect(g, 0, H * 0.88, W, H * 0.12, C.navy);
  rect(g, W * 0.12, H * 0.9, W * 0.3, H * 0.1, C.gold); rect(g, W * 0.58, H * 0.9, W * 0.3, H * 0.1, C.sky);
}
function paintOffice(g, W, H, r) {
  rect(g, 0, 0, W, H, C.brick, 0); halftone(g, 0, 0, W, H, C.darkRed, { dir: 'right', rMax: 3 });
  const rows = Math.max(6, Math.floor(H / (PPU * 0.95))), rh = (H * 0.86) / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < 5; x++)
    windowPane(g, W * (0.06 + x * 0.18), H * 0.04 + y * rh, W * 0.13, rh * 0.68, r, { cols: 1, rows: 1, lit: 0.45 });
  rect(g, 0, 0, W, H * 0.025, C.navy);
  rect(g, 0, H * 0.9, W, H * 0.1, C.blue);
  rect(g, W * 0.38, H * 0.915, W * 0.24, H * 0.085, C.cream);
}
function paintSlab(g, W, H, r) {
  rect(g, 0, 0, W, H, C.gold, 0); halftone(g, 0, 0, W, H, C.darkGold, { dir: 'right', rMax: 3 });
  const rows = Math.max(5, Math.floor(H / (PPU * 1.1))), rh = (H * 0.84) / rows;
  for (const sx of [0.12, 0.58]) for (let y = 0; y < rows; y++)
    windowPane(g, W * sx, H * 0.05 + y * rh, W * 0.3, rh * 0.74, r, { cols: 2, rows: 1, lit: 0.4 });
  for (let y = 3; y < rows; y += 3) rect(g, 0, H * 0.05 + y * rh - rh * 0.1, W, rh * 0.1, C.blue, 3);
  rect(g, 0, H * 0.9, W, H * 0.1, C.blue);
}

/* ======================= Geometri vertex-color (baked) ======================= */
const _d = new THREE.Object3D();
function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], ol = 0) {
  _d.position.set(p[0], p[1], p[2]); _d.rotation.set(r[0], r[1], r[2]); _d.scale.set(s[0], s[1], s[2]); _d.updateMatrix();
  return { geo, color, m: _d.matrix.clone(), ol };
}
const box = (w, h, d, color, p, r, ol) => part(new THREE.BoxGeometry(w, h, d), color, p, r, undefined, ol);
const cyl = (rt, rb, h, color, p, r, ol, seg = 8) => part(new THREE.CylinderGeometry(rt, rb, h, seg), color, p, r, undefined, ol);
const ball = (rad, color, p, ol) => part(new THREE.IcosahedronGeometry(rad, 1), color, p, undefined, undefined, ol);

const LIGHT = new THREE.Vector3(-0.35, 0.85, 0.45).normalize();
/** Gabung banyak part jadi 1 BufferGeometry (position + color). ol>0 → outline navy (hull terbalik). */
function bake(parts) {
  const pos = [], col = [], n = new THREE.Vector3(), navy = new THREE.Color(PALETTE.navy), tmp = new THREE.Color();
  const add = (p, hull) => {
    let m = p.m;
    if (hull) {
      p.geo.computeBoundingBox();
      const s = p.geo.boundingBox.getSize(new THREE.Vector3());
      m = p.m.clone().multiply(new THREE.Matrix4().makeScale(
        (s.x + 2 * p.ol) / (s.x || 1), (s.y + 2 * p.ol) / (s.y || 1), (s.z + 2 * p.ol) / (s.z || 1)));
    }
    const src = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    src.applyMatrix4(m);
    const P = src.attributes.position, N = src.attributes.normal, base = hull ? navy : tmp.setHex(p.color);
    const vp = [], vc = [];
    for (let i = 0; i < P.count; i++) {
      vp.push(P.getX(i), P.getY(i), P.getZ(i));
      let l = 1;
      if (!hull) { n.fromBufferAttribute(N, i); l = 0.62 + 0.38 * Math.max(0, n.dot(LIGHT)); }
      vc.push(base.r * l, base.g * l, base.b * l);
    }
    if (hull) for (let t = 0; t < P.count; t += 3) for (let k = 0; k < 3; k++) {    // balik winding: hanya sisi dalam yang tampil
      let a = (t + 1) * 3 + k, b = (t + 2) * 3 + k, x = vp[a]; vp[a] = vp[b]; vp[b] = x;
      x = vc[a]; vc[a] = vc[b]; vc[b] = x;
    }
    for (let i = 0; i < vp.length; i++) { pos.push(vp[i]); col.push(vc[i]); }
    src.dispose();
  };
  for (const p of parts) { if (p.ol > 0) add(p, true); add(p, false); p.geo.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/* Ekstra tiap gedung. Lokal: asal = tengah-bawah; +X = arah jalan. */
const roofCap = (w, h, accent) => [
  box(w + 0.3, 0.22, w + 0.3, PALETTE.navy, [0, h + 0.11, 0]),
  box(w + 0.1, 0.14, w + 0.1, accent, [0, h + 0.29, 0])
];
function awning(w, y, c1, c2) {
  const out = [], n = 8, sw = (w * 0.92) / n;
  for (let i = 0; i < n; i++) out.push(box(1.2, 0.09, sw, i % 2 ? c2 : c1, [w / 2 + 0.5, y, -w * 0.46 + sw * (i + 0.5)], [0, 0, -0.38], 0.03));
  out.push(box(0.07, 0.2, w * 0.92, PALETTE.navy, [w / 2 + 1.06, y - 0.25, 0]));
  return out;
}
const SPECS = {
  shop: { w: 5.0, h: 4.6, setback: 0.3, paint: paintShop, extras: (w, h) => [...roofCap(w, h, PALETTE.blue), ...awning(w, 2.45, PALETTE.red, PALETTE.cream)] },
  ruko: { w: 4.8, h: 8.6, setback: 0.4, paint: paintRuko, extras: (w, h) => [...roofCap(w, h, PALETTE.red),
    box(1.0, 0.14, w * 0.9, PALETTE.blue, [w / 2 + 0.5, 2.2, 0], undefined, 0.03), box(0.07, 0.22, w * 0.9, PALETTE.navy, [w / 2 + 1.0, 2.1, 0])] },
  tower: { w: 3.6, h: 15, setback: 2.2, paint: paintTower, extras: (w, h) => [...roofCap(w, h, PALETTE.red),
    box(w * 0.55, 1.1, w * 0.55, PALETTE.blue, [0, h + 0.91, 0], undefined, 0.05),
    cyl(0.045, 0.045, 2.6, PALETTE.navy, [0, h + 2.76, 0]), ball(0.14, PALETTE.gold, [0, h + 4.1, 0], 0.03)] },
  apartment: { w: 5.6, h: 11, setback: 0.5, paint: paintApartment, extras: (w, h) => [...roofCap(w, h, PALETTE.gold),
    box(w * 0.4, 0.9, w * 0.4, PALETTE.gold, [-0.6, h + 0.81, 0.5], undefined, 0.05), cyl(0.45, 0.45, 0.7, PALETTE.cream, [0.8, h + 0.71, -0.7], undefined, 0.04, 10)] },
  office: { w: 4.6, h: 13, setback: 0.8, paint: paintOffice, extras: (w, h) => [...roofCap(w, h, PALETTE.blue),
    box(0.8, 0.5, 0.8, PALETTE.cream, [-0.8, h + 0.61, 0.6], undefined, 0.04), box(0.8, 0.5, 0.8, PALETTE.cream, [0.7, h + 0.61, -0.5], undefined, 0.04)] },
  slab: { w: 4.2, h: 12, setback: 1.2, paint: paintSlab, extras: (w, h) => [...roofCap(w, h, PALETTE.red),
    cyl(0.04, 0.04, 1.8, PALETTE.navy, [0.5, h + 1.2, 0]), ball(0.12, PALETTE.red, [0.5, h + 2.15, 0], 0.03)] }
};

/* Prop pinggir jalan */
function lampParts() {
  const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(0, 4.9, 0), new THREE.Vector3(0, 5.6, 0), new THREE.Vector3(0.35, 5.85, 0), new THREE.Vector3(1.35, 5.5, 0));
  return [
    box(0.38, 0.22, 0.38, PALETTE.navy, [0, 0.11, 0]),
    cyl(0.08, 0.11, 4.8, POLE, [0, 2.62, 0], undefined, 0.04),
    part(new THREE.TubeGeometry(curve, 10, 0.07, 6), POLE),
    box(0.62, 0.16, 0.34, PALETTE.navy, [1.4, 5.5, 0], undefined, 0.03),
    box(0.5, 0.07, 0.26, PALETTE.gold, [1.4, 5.39, 0])
  ];
}
const bushParts = () => [
  box(1.0, 0.4, 0.9, PALETTE.blue, [0, 0.2, 0], undefined, 0.05),
  box(0.92, 0.08, 0.82, PALETTE.navy, [0, 0.42, 0]),
  ball(0.42, GREEN, [-0.2, 0.74, 0], 0.04), ball(0.36, LIME, [0.22, 0.72, 0.12], 0.04), ball(0.3, GREEN, [0.05, 1.0, -0.05], 0.04)
];
const signParts = () => [
  cyl(0.04, 0.04, 2.4, POLE, [0, 1.2, 0]),
  part(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20), PALETTE.red, [0, 2.55, 0], [Math.PI / 2, 0, 0], undefined, 0.04),
  box(0.46, 0.1, 0.07, PALETTE.cream, [0, 2.55, 0.04])
];

/* Siluet kota jauh (haze) di ujung lintasan */
function skylineTexture(aniso) {
  const W = 1024, H = 256, [cv, g] = mkCanvas(W, H), r = mulberry32(99);
  const cols = ['#9CC6FF', '#8CB6F2', '#A8A2EC', '#B8D8FF', '#84ADE8'];
  for (let x = 0; x < W;) {
    const w = 26 + r() * 44, h = 50 + r() * 150;
    g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x, H - h, w, h);
    if (r() < 0.28) g.fillRect(x + w / 2 - 2, H - h - 34, 4, 34);
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (let wy = H - h + 8; wy < H - 6; wy += 14) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (r() < 0.55) g.fillRect(wx, wy, 4, 6);
    x += w + r() * 6;
  }
  const gr = g.createLinearGradient(0, H * 0.45, 0, H);
  gr.addColorStop(0, 'rgba(207,233,255,0)'); gr.addColorStop(1, 'rgba(207,233,255,.85)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return canvasTex(cv, aniso);
}

/* ======================= Sistem daur ulang ======================= */
export function createBuildings(options = {}) {
  const m = options.metrics || deriveMetrics(options.track || {});
  const seed = options.seed ?? 7, aniso = options.anisotropy ?? 4;
  const group = new THREE.Group(); group.name = 'buildings';
  const disposables = [];
  const propMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  disposables.push(propMat);
  const texRng = mulberry32(seed * 101 + 3);
  const protos = {};

  function buildBuilding(key) {
    const s = SPECS[key], W = Math.round(s.w * PPU), H = Math.round(s.h * PPU), [cv, g] = mkCanvas(W, H);
    s.paint(g, W, H, texRng);
    g.strokeStyle = C.navy; g.lineWidth = 12; g.strokeRect(0, 0, W, H);          // outline tegas di setiap tepi sisi
    const tex = canvasTex(cv, aniso), mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const geo = new THREE.BoxGeometry(s.w, s.h, s.w), ex = bake(s.extras(s.w, s.h));
    const body = new THREE.Mesh(geo, mat); body.position.y = s.h / 2;
    const obj = new THREE.Group(); obj.add(body, new THREE.Mesh(ex, propMat));
    disposables.push(tex, mat, geo, ex);
    return { key, obj, depth: s.w, width: s.w, setback: s.setback };
  }
  function buildProp(key, parts, depth) {
    const geo = bake(parts); disposables.push(geo);
    return { key, obj: new THREE.Group().add(new THREE.Mesh(geo, propMat)), depth, width: depth, setback: 0 };
  }
  function proto(key) {
    if (protos[key]) return protos[key];
    return (protos[key] = SPECS[key] ? buildBuilding(key)
      : key === 'lamp' ? buildProp(key, lampParts(), 0.6)
      : key === 'bush' ? buildProp(key, bushParts(), 1.1)
      : buildProp(key, signParts(), 0.7));
  }

  // Skyline statis
  const skyTex = skylineTexture(aniso), skyMat = new THREE.MeshBasicMaterial({ map: skyTex, transparent: true, fog: false, toneMapped: false, depthWrite: false });
  const skyGeo = new THREE.PlaneGeometry(170, 42.5), sky = new THREE.Mesh(skyGeo, skyMat);
  sky.position.set(0, 21.25 + m.roadY, m.farZ - 5); group.add(sky);
  disposables.push(skyTex, skyMat, skyGeo);

  const rows = [];
  function pick(row) {
    const opts = row.kinds.length > 1 ? row.kinds.filter(k => k.key !== row.lastKey) : row.kinds;
    let t = opts.reduce((a, k) => a + k.w, 0) * row.rng();
    for (const k of opts) { t -= k.w; if (t <= 0) return (row.lastKey = k.key); }
    return (row.lastKey = opts[0].key);
  }
  function spawn(row, farEdge) {
    const key = pick(row), p = proto(key), pool = row.pool[key] || (row.pool[key] = []);
    const obj = pool.pop() || p.obj.clone();
    const z = farEdge - (row.gap[0] + row.rng() * (row.gap[1] - row.gap[0])) - p.depth / 2;
    obj.position.set(row.side * row.xFor(p, row.rng), 0, z);
    obj.rotation.y = row.side < 0 ? 0 : Math.PI;      // +X lokal selalu menghadap jalan
    obj.visible = true; row.group.add(obj);
    row.active.push({ obj, key, z, depth: p.depth });
    return z - p.depth / 2;
  }
  function makeRow(cfg) {
    const row = { ...cfg, rng: mulberry32(cfg.seed), active: [], pool: {}, lastKey: null, group: new THREE.Group() };
    group.add(row.group); rows.push(row);
    let edge = m.nearZ + 3;
    while (edge > m.farZ) edge = spawn(row, edge);
  }

  const FRONT = [{ key: 'shop', w: 3 }, { key: 'ruko', w: 3 }, { key: 'apartment', w: 2 }, { key: 'office', w: 1.4 }, { key: 'slab', w: 1.2 }, { key: 'tower', w: 1.2 }];
  const BACK = [{ key: 'tower', w: 2 }, { key: 'office', w: 1.5 }, { key: 'slab', w: 1.5 }, { key: 'apartment', w: 1 }];
  for (const side of [-1, 1]) {
    const s0 = seed * 10 + (side + 1) * 7;
    makeRow({ side, seed: s0 + 1, kinds: FRONT, gap: [0, 0.4], xFor: (p, r) => m.sidewalkOuter + 0.05 + p.width / 2 + r() * p.setback });
    makeRow({ side, seed: s0 + 2, kinds: BACK, gap: [0.6, 2.6], xFor: (p, r) => m.sidewalkOuter + 5.5 + p.width / 2 + r() * 3.5 });
    makeRow({ side, seed: s0 + 3, kinds: [{ key: 'lamp', w: 1 }], gap: [11, 15], xFor: () => m.curbOuter + 0.55 });
    makeRow({ side, seed: s0 + 4, kinds: [{ key: 'bush', w: 5 }, { key: 'sign', w: 1 }], gap: [3, 11], xFor: p => p.key === 'sign' ? m.curbOuter + 1.4 : m.sidewalkOuter - 0.62 });
  }

  function update(dt, speed = 10.8) {
    const dz = speed * Math.min(dt, 0.1);
    for (const row of rows) {
      const a = row.active;
      for (const e of a) { e.z += dz; e.obj.position.z = e.z; }
      while (a.length && a[0].z - a[0].depth / 2 > m.nearZ) {            // lewat kamera → masuk pool
        const e = a.shift(); e.obj.visible = false; row.group.remove(e.obj);
        (row.pool[e.key] || (row.pool[e.key] = [])).push(e.obj);
      }
      let edge = a.length ? a[a.length - 1].z - a[a.length - 1].depth / 2 : m.nearZ;
      while (edge > m.farZ) edge = spawn(row, edge);                      // isi lagi di ujung jauh (-Z)
    }
  }
  function dispose() {
    disposables.forEach(d => d.dispose && d.dispose());
    rows.length = 0; group.removeFromParent();
  }
  return { group, update, dispose };
}
