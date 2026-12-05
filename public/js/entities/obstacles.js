/**
 * public/js/entities/obstacles.js
 * (acuan: Low/High/Standard Barrier, barrel.png, crate.png, cone.png)
 *
 *   const obst = createObstacles({ laneX, onHit(info){...}, onAvoid(info){...} });
 *   scene.add(obst.group);
 *   obst.spawn('lowBarrier', lane, { z });      // atau obst.spawnRandom(lane?)
 *   obst.update(dt, speed, player);             // player = {x,y,z,lane,isJumping,isRolling}
 *   obst.reset(); obst.dispose();
 *
 * Aksi menghindar (OBSTACLE_META[type].requires):
 *   lowBarrier      : jump          (tinggi 0.85, rapat ke tanah → roll tidak membantu)
 *   highBarrier     : roll          (celah bawah 1.55, balok 1.55–2.1 → jump tidak membantu)
 *   standardBarrier : jump | roll   (balok 0.95–1.27, celah bawah 0.95 > tinggi pemain saat roll 0.9)
 *   barrel/crate/cone : jump atau pindah jalur
 * Tabrakan = AABB pemain vs AABB tiap rintangan (balok + tiang terpisah, jadi pindah jalur lewat tiang tetap kena).
 * Catatan: agar standardBarrier nyaman dilompati, puncak lompat avatar disarankan ≥ 1.75.
 */
import * as THREE from 'three';
import { box, ball, cyl, part, bake, makePropMaterial, playerBox, disposeAll, NAVY, PLAYER_Z } from '../utils/geo.js';

const BLUE = 0x1677FF, BLUE2 = 0x1F6FE8, BLUE3 = 0x0B3F9E, GOLD = 0xFFD52A, CREAM = 0xFFF8E8, RED = 0xF04438, SILVER = 0xC9CED8;
const css = n => '#' + n.toString(16).padStart(6, '0');

export const OBSTACLE_META = Object.freeze({
  lowBarrier: { requires: 'jump', weight: 2 },
  highBarrier: { requires: 'roll', weight: 2 },
  standardBarrier: { requires: 'jump|roll', weight: 2 },
  barrel: { requires: 'jump|lane', weight: 1.5 },
  crate: { requires: 'jump|lane', weight: 1.5 },
  cone: { requires: 'jump|lane', weight: 1.5 }
});

/* ---------------- Tekstur kanvas ---------------- */
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, aniso = 4) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };

/** Garis miring "/" dua warna + halftone bawah + garis tepi navy (palang) */
function stripeCanvas(w, h, a, b, sw) {
  const [c, g] = mkCanvas(w, h), slant = h;
  g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b;
  for (let x = -slant; x < w + slant; x += sw * 2) {
    g.beginPath(); g.moveTo(x, h); g.lineTo(x + sw, h); g.lineTo(x + sw + slant, 0); g.lineTo(x + slant, 0); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(16,27,53,.18)';
  for (let y = h * 0.6, r = 0; y < h; y += 7, r++) for (let x = (r % 2) * 3.5; x < w; x += 7) { g.beginPath(); g.arc(x, y, 1.2 + (y - h * 0.6) / h * 1.6, 0, 6.283); g.fill(); }
  g.fillStyle = css(NAVY); g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
  return c;
}
function barrelCanvas() {
  const [c, g] = mkCanvas(512, 256);
  const band = (y0, y1, col) => { g.fillStyle = col; g.fillRect(0, y0, 512, y1 - y0); };
  const hazard = (y0, y1) => {
    g.save(); g.beginPath(); g.rect(0, y0, 512, y1 - y0); g.clip();
    band(y0, y1, css(GOLD)); g.fillStyle = css(NAVY); const h = y1 - y0;
    for (let x = -h; x < 512 + h; x += 32) { g.beginPath(); g.moveTo(x, y1); g.lineTo(x + 16, y1); g.lineTo(x + 16 + h, y0); g.lineTo(x + h, y0); g.closePath(); g.fill(); }
    g.restore();
  };
  hazard(0, 50); band(50, 106, css(RED)); band(106, 184, '#D9D3E6'); band(184, 200, css(RED)); hazard(200, 256);
  g.fillStyle = 'rgba(16,27,53,.28)'; g.fillRect(0, 106, 512, 5); g.fillRect(0, 179, 512, 5);                    // bayangan antar-pita
  const hl = g.createLinearGradient(430, 0, 495, 0);                                                              // kilau vertikal
  hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,.32)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.fillRect(430, 0, 65, 256);
  g.fillStyle = css(NAVY); g.fillRect(0, 0, 512, 5); g.fillRect(0, 251, 512, 5);
  return c;
}
function crateCanvas() {
  const [c, g] = mkCanvas(256, 256);
  g.fillStyle = '#E89B2A'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#9C5A12'; g.lineWidth = 4; for (const x of [64, 128, 192]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }   // papan
  g.strokeStyle = 'rgba(122,66,10,.45)'; g.lineWidth = 1.5;
  for (let i = 0; i < 70; i++) { const x = (i * 37) % 256, y = (i * 91) % 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 14 + (i % 9)); g.stroke(); }   // serat kayu
  const bar = (len, ang) => {                                                                                     // palang kayu terang ber-outline navy
    g.save(); g.translate(128, 128); g.rotate(ang);
    g.fillStyle = css(NAVY); g.fillRect(-len / 2 - 3, -19, len + 6, 38);
    g.fillStyle = '#F4B642'; g.fillRect(-len / 2, -15, len, 30);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-len / 2, -15, len, 7);
    g.restore();
  };
  bar(340, Math.PI / 4); bar(340, -Math.PI / 4);
  for (const [x, y, w, h] of [[0, 0, 256, 30], [0, 226, 256, 30], [0, 0, 30, 256], [226, 0, 30, 256]]) {        // bingkai tepi
    g.fillStyle = css(NAVY); g.fillRect(x, y, w, h); g.fillStyle = '#F4B642'; g.fillRect(x + 4, y + 4, w - 8, h - 8);
  }
  for (const [x, y] of [[0, 0], [212, 0], [0, 212], [212, 212]]) {                                                // pelat sudut + paku
    g.fillStyle = css(NAVY); g.fillRect(x, y, 44, 44); g.fillStyle = '#6B3B10'; g.fillRect(x + 4, y + 4, 36, 36);
    g.beginPath(); g.arc(x + 22, y + 22, 8, 0, 6.283); g.fillStyle = '#C0C5CF'; g.fill(); g.lineWidth = 3; g.strokeStyle = css(NAVY); g.stroke();
  }
  g.strokeStyle = css(NAVY); g.lineWidth = 12; g.strokeRect(0, 0, 256, 256);
  return c;
}
function coneCanvas() {
  const [c, g] = mkCanvas(128, 256);                              // atas kanvas = ujung kerucut
  g.fillStyle = '#FF6A00'; g.fillRect(0, 0, 128, 256);
  g.fillStyle = '#F4EEF8'; g.fillRect(0, 256 * 0.32, 128, 256 * 0.17); g.fillRect(0, 256 * 0.64, 128, 256 * 0.17);   // 2 pita putih
  g.fillStyle = 'rgba(16,27,53,.22)'; g.fillRect(0, 256 * 0.32, 128, 4); g.fillRect(0, 256 * 0.64, 128, 4);
  const hl = g.createLinearGradient(100, 0, 125, 0);
  hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,.35)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl; g.fillRect(100, 0, 25, 256);
  return c;
}

/* ---------------- Sistem rintangan ---------------- */
export function createObstacles(o = {}) {
  const laneX = o.laneX || [-2.35, 0, 2.35], zFar = o.zFar ?? -36, zRemove = o.zRemove ?? 6;
  const laneW = Math.abs(laneX[1] - laneX[0]);
  const weights = { ...Object.fromEntries(Object.entries(OBSTACLE_META).map(([k, v]) => [k, v.weight])), ...(o.weights || {}) };
  const group = new THREE.Group(); group.name = 'obstacles';
  const disposables = [];
  const keep = x => (disposables.push(x), x);
  const propMat = keep(makePropMaterial());
  const textures = {};
  const texMat = (key, canvasFn) => {
    if (!textures[key]) { const t = keep(tex(canvasFn())); textures[key] = keep(new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); }
    return textures[key];
  };
  const hazardMat = () => texMat('hazard', () => stripeCanvas(512, 128, css(GOLD), css(NAVY), 44));
  const candyMat = () => texMat('candy', () => stripeCanvas(512, 112, css(CREAM), css(RED), 46));
  const beam = (w, h, d, y, mat) => {
    const geo = keep(new THREE.BoxGeometry(w, h, d)), m = new THREE.Mesh(geo, mat); m.position.set(0, y, 0); return m;
  };
  const beaconGeo = keep(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const beaconMat = keep(new THREE.MeshBasicMaterial({ color: 0xFF8A1F, toneMapped: false }));

  const finish = (parts, extra = [], boxes = [], depth = 0.6) => {
    const geo = keep(bake(parts)), obj = new THREE.Group();
    obj.add(new THREE.Mesh(geo, propMat)); extra.forEach(m => obj.add(m));
    return { obj, boxes, depth };
  };

  const BUILD = {
    lowBarrier() {
      const P = [], lx = 0.82;
      for (const s of [-1, 1]) {
        P.push(box(0.36, 0.5, 0.52, BLUE, { p: [s * lx, 0.25, 0], ol: 0.035 }));
        P.push(box(0.28, 0.38, 0.44, BLUE2, { p: [s * lx, 0.69, 0], ol: 0.035 }));
        P.push(box(0.4, 0.1, 0.56, GOLD, { p: [s * lx, 0.05, 0], ol: 0.03 }));
        P.push(box(0.3, 0.2, 0.06, GOLD, { p: [s * lx, 0.22, 0.29], ol: 0.025 }));
        P.push(ball(0.045, SILVER, { p: [s * lx, 0.22, 0.335], ol: 0.015 }, 0));
      }
      P.push(box(1.46, 0.05, 0.5, 0xF59E0B, { p: [0, 0.1, 0], ol: 0.025 }));
      P.push(box(1.5, 0.58, 0.48, 0, { p: [0, 0.4, 0], ol: 0.035, hullOnly: true }));
      return finish(P, [beam(1.46, 0.58, 0.46, 0.4, hazardMat())], [{ min: [-1.0, 0, -0.28], max: [1.0, 0.85, 0.28] }], 0.6);
    },
    highBarrier() {
      const P = [], beacons = [];
      for (const s of [-1, 1]) {
        P.push(box(0.36, 2.5, 0.44, BLUE, { p: [s * 0.9, 1.4, 0], ol: 0.04 }));
        P.push(box(0.66, 0.3, 0.62, BLUE2, { p: [s * 0.9, 0.15, 0], ol: 0.04 }));
        P.push(box(0.46, 0.2, 0.07, GOLD, { p: [s * 0.9, 0.14, 0.34], ol: 0.025 }));
        P.push(box(0.13, 0.8, 0.05, GOLD, { p: [s * 0.9, 1.85, 0.24], ol: 0.02 }));
        P.push(box(0.12, 0.4, 0.05, BLUE3, { p: [s * 0.9, 0.95, 0.24] }));
        P.push(cyl(0.15, 0.18, 0.1, NAVY, { p: [s * 0.9, 2.7, 0] }, 12));
        const b = new THREE.Mesh(beaconGeo, beaconMat); b.position.set(s * 0.9, 2.74, 0); beacons.push(b);       // lampu suar
      }
      P.push(box(1.52, 0.57, 0.5, 0, { p: [0, 1.83, 0], ol: 0.03, hullOnly: true }));
      return finish(P, [beam(1.5, 0.55, 0.48, 1.83, hazardMat()), ...beacons], [
        { min: [-0.95, 1.55, -0.3], max: [0.95, 2.1, 0.3] },
        { min: [-1.1, 0, -0.28], max: [-0.7, 2.8, 0.28] }, { min: [0.7, 0, -0.28], max: [1.1, 2.8, 0.28] }], 0.7);
    },
    standardBarrier() {
      const P = [];
      for (const s of [-1, 1]) {
        P.push(box(0.3, 1.3, 0.4, BLUE, { p: [s * 0.88, 0.75, 0], ol: 0.035 }));
        P.push(box(0.58, 0.28, 0.58, BLUE2, { p: [s * 0.88, 0.14, 0], ol: 0.035 }));
        P.push(box(0.4, 0.2, 0.07, GOLD, { p: [s * 0.88, 0.14, 0.32], ol: 0.025 }));
        P.push(box(0.36, 0.2, 0.46, GOLD, { p: [s * 0.88, 1.5, 0], ol: 0.03 }));                                 // tutup kuning
        P.push(box(0.26, 0.6, 0.05, CREAM, { p: [s * 0.88, 1.0, 0.22], ol: 0.02 }));                             // pelat krem
        P.push(ball(0.045, 0x4A5163, { p: [s * 0.88, 1.18, 0.26], ol: 0.015 }, 0));
        P.push(ball(0.045, 0x4A5163, { p: [s * 0.88, 0.82, 0.26], ol: 0.015 }, 0));
      }
      P.push(box(1.5, 0.33, 0.46, 0, { p: [0, 1.11, 0], ol: 0.03, hullOnly: true }));
      return finish(P, [beam(1.46, 0.32, 0.42, 1.11, candyMat())], [
        { min: [-0.95, 0.95, -0.26], max: [0.95, 1.27, 0.26] },
        { min: [-1.05, 0, -0.3], max: [-0.71, 1.6, 0.3] }, { min: [0.71, 0, -0.3], max: [1.05, 1.6, 0.3] }], 0.6);
    },
    barrel() {
      const P = [], H = 1.05, r = 0.45;
      P.push(cyl(r, r, H, 0, { p: [0, H / 2, 0], ol: 0.035, hullOnly: true }, 24));
      P.push(cyl(0.43, 0.43, 0.06, 0x6B7280, { p: [0, H - 0.03, 0] }, 24));                                       // tutup
      P.push(cyl(0.37, 0.37, 0.02, 0x3F4656, { p: [0, H + 0.005, 0] }, 24));
      P.push(part(new THREE.TorusGeometry(0.43, 0.04, 6, 24), 0x9AA3B2, { p: [0, H, 0], r: [Math.PI / 2, 0, 0], flat: true }));
      for (const y of [0.84, 0.3, 0.21]) P.push(part(new THREE.TorusGeometry(r + 0.005, 0.028, 6, 24), 0x3B4258, { p: [0, y, 0], r: [Math.PI / 2, 0, 0], flat: true }));   // cincin rusuk
      const sideGeo = keep(new THREE.CylinderGeometry(r, r, H, 24, 1, true)), side = new THREE.Mesh(sideGeo, texMat('barrel', barrelCanvas));
      side.position.y = H / 2;
      return finish(P, [side], [{ min: [-0.46, 0, -0.46], max: [0.46, H, 0.46] }], 0.9);
    },
    crate() {
      const geo = keep(new THREE.BoxGeometry(1.05, 1.0, 1.05)), m = new THREE.Mesh(geo, texMat('crate', crateCanvas)); m.position.y = 0.5;
      const obj = new THREE.Group(); obj.add(m);
      return { obj, boxes: [{ min: [-0.53, 0, -0.53], max: [0.53, 1.0, 0.53] }], depth: 1.05 };
    },
    cone() {
      const P = [];
      P.push(box(0.95, 0.12, 0.95, 0x2B2F3A, { p: [0, 0.06, 0], ol: 0.035 }));                                    // alas hitam tebal
      P.push(box(0.8, 0.03, 0.8, 0x3A3F4C, { p: [0, 0.13, 0] }));
      P.push(cyl(0.06, 0.38, 0.95, 0, { p: [0, 0.575, 0], ol: 0.03, hullOnly: true }, 20));
      P.push(part(new THREE.TorusGeometry(0.06, 0.02, 6, 14), 0x9A3A00, { p: [0, 1.05, 0], r: [Math.PI / 2, 0, 0], flat: true }));
      P.push(cyl(0.05, 0.05, 0.02, NAVY, { p: [0, 1.05, 0] }, 12));                                               // lubang kecil di puncak
      const bodyGeo = keep(new THREE.CylinderGeometry(0.07, 0.38, 0.95, 20, 1, true)), body = new THREE.Mesh(bodyGeo, texMat('cone', coneCanvas));
      body.position.y = 0.575;
      return finish(P, [body], [{ min: [-0.45, 0, -0.45], max: [0.45, 1.05, 0.45] }], 0.95);
    }
  };

  const protos = {}, pools = {}, active = [];
  const proto = type => protos[type] || (protos[type] = BUILD[type]());
  const acquire = type => { const pl = pools[type] || (pools[type] = []); return pl.pop() || proto(type).obj.clone(); };
  const pBox = new THREE.Box3(), wBox = new THREE.Box3();
  let t = 0;

  function spawn(type, lane, opt = {}) {
    const p = proto(type), obj = acquire(type), x = laneX[lane], z = opt.z ?? zFar;
    obj.visible = true; obj.position.set(x, 0, z); group.add(obj);
    const e = { type, lane, obj, boxes: p.boxes, depth: p.depth, x, z, hit: false, t: 0, near: false, passed: false };
    active.push(e);
    return e;
  }
  function spawnRandom(lane = null, opt = {}) {
    const keys = Object.keys(weights);
    let r = keys.reduce((a, k) => a + weights[k], 0) * Math.random(), type = keys[0];
    for (const k of keys) { r -= weights[k]; if (r <= 0) { type = k; break; } }
    return spawn(type, lane ?? Math.floor(Math.random() * laneX.length), opt);
  }
  const info = e => ({ type: e.type, lane: e.lane, requires: OBSTACLE_META[e.type].requires, x: e.x, z: e.z });
  function release(i) {
    const e = active[i]; e.obj.visible = false; group.remove(e.obj);
    (pools[e.type] || (pools[e.type] = [])).push(e.obj); active.splice(i, 1);
  }

  function update(dt, speed = 10.8, player = {}) {
    t += dt;
    const dz = speed * dt, pz = player.z ?? PLAYER_Z;
    playerBox(player, pBox, { laneX });
    const px = (pBox.min.x + pBox.max.x) / 2;
    beaconMat.color.setRGB(1, 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * 7)), 0.04 + 0.08 * (0.5 + 0.5 * Math.sin(t * 7)));   // lampu suar berdenyut
    for (let i = active.length - 1; i >= 0; i--) {
      const e = active[i]; e.z += dz; e.obj.position.z = e.z;
      if (e.hit) {                                                  // kena: collider mati, berkedip lalu hilang
        e.t += dt; e.obj.visible = ((e.t * 18) | 0) % 2 === 0;
        if (e.t > 0.5) release(i);
        continue;
      }
      if (Math.abs(e.z - pz) < 1.8 && Math.abs(px - e.x) < laneW * 0.55) e.near = true;
      for (const b of e.boxes) {
        wBox.min.set(e.x + b.min[0], b.min[1], e.z + b.min[2]); wBox.max.set(e.x + b.max[0], b.max[1], e.z + b.max[2]);
        if (pBox.intersectsBox(wBox)) { e.hit = true; e.t = 0; if (o.onHit) o.onHit(info(e)); break; }
      }
      if (!e.hit && !e.passed && e.z - e.depth / 2 > pz + 0.45) {  // lewat tanpa tabrakan di jalur pemain
        e.passed = true; if (e.near && o.onAvoid) o.onAvoid(info(e));
      }
      if (e.z - e.depth / 2 > zRemove) release(i);
    }
  }
  function reset() { for (let i = active.length - 1; i >= 0; i--) release(i); }
  function dispose() { reset(); disposeAll(disposables); group.removeFromParent(); }
  return { group, spawn, spawnRandom, update, reset, dispose, count: () => active.length, meta: OBSTACLE_META };
}
