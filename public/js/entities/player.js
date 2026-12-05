/**
 * public/js/entities/player.js
 * Pemain 3D bersendi (articulated rig) — siswa laki-laki / perempuan (acuan: lembar karakter anime).
 *
 *   const player = createPlayer({ character: 'male' | 'female', laneX:[-2.35,0,2.35], lane:1, z:2.7 });
 *   scene.add(player.group);
 *   player.update(dt, speed, laneX);       // tiap frame (speed = kecepatan dunia, mis. 10.8)
 *   player.moveLeft() / moveRight() / setLane(i) / jump() / roll() / hit() / setCharacter(g) / reset()
 *   player.getState() → { lane, isJumping, isRolling, y, x, z, vx, character }   // langsung kompatibel dgn obstacles/coin/questionBox
 *   player.getHitBox(box3?)                // Box3 dunia; tinggi mengecil saat isRolling
 *   player.dispose()
 *
 * Hierarki:  group(z) ─ floor (ring/glow/bayangan)
 *                     └ root(x, y lompat) ─ cm(pusat massa: bank/yaw/roll-spin) ─ pelvis
 *                          ├ hipL/R → kneeL/R → ankleL/R(sepatu)            skirt (perempuan)
 *                          └ torso ─ neck → head ─ hair ─ ponytail[3] (perempuan)
 *                                  ├ shoulderL/R → elbowL/R → wristL/R(tangan)
 *                                  ├ pack (ransel, pegas)   └ tie / bow (pegas)
 * Arah: depan karakter = -Z (menjauhi kamera), kanan = +X.  Rotasi X positif = ayun ke depan.
 */
import * as THREE from 'three';
import { part, box, cyl, ball, bake, makePropMaterial, disposeAll, NAVY, PLAYER_Z } from '../utils/geo.js';

export const CHARACTERS = ['male', 'female'];
const STORE_KEY = 'cyber-smart-character';
const normChar = v => { v = String(v || '').toLowerCase(); return (v === 'female' || v === 'luna') ? 'female' : (v === 'male' || v === 'arka') ? 'male' : null; };
/** Urutan baca: sessionStorage 'cyberSmartCharacter' (diisi layar pre-game) → cyberSmartPlayer.character → localStorage → default. */
export function loadSavedCharacter(def = 'male') {
  try {
    const a = normChar(sessionStorage.getItem('cyberSmartCharacter'));
    if (a) return a;
    const p = JSON.parse(sessionStorage.getItem('cyberSmartPlayer') || 'null');
    const b = p && normChar(p.character || p.characterName);
    if (b) return b;
    return normChar(localStorage.getItem(STORE_KEY)) || def;
  } catch (e) { return def; }
}
export function saveCharacter(g) {
  const v = normChar(g); if (!v) return;
  try { sessionStorage.setItem('cyberSmartCharacter', v); } catch (e) { /* abaikan */ }
  try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* abaikan */ }
}

/* ---------------- konstanta ukuran & warna ---------------- */
const LU = 0.38, LL = 0.38, ANK = 0.08, HIP_Y = 0.84, CM_Y = 0.55, LAND_T = 0.16, HIT_T = 0.5;
const SKIN = 0xF2C29B, HAIR = 0x4A2616, HAIR_HI = 0x7A3B1E, SHIRT = 0xFAF7EE, UNI = 0x1A2766, UNI2 = 0x232F78;
const BLUE = 0x1677FF, GOLD = 0xFFD52A, WHITE = 0xFFFFFF, SHOE_N = 0x1A2766, PACK = 0x1B2A6B, PACK_HI = 0x3550B8, PACK2 = 0x16225A;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (c, t, l, dt) => c + (t - c) * (1 - Math.exp(-l * dt));
const ss = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const cap = (r, len, color, y, ol = 0.02) => part(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 8), color, { p: [0, y, 0], ol });
function spring(s, target, k, c, dt) { s.v += ((target - s.x) * k - s.v * c) * dt; s.x += s.v * dt; }
const mkSpring = () => ({ x: 0, v: 0 });
function smoothDamp(cur, target, vel, smooth, dt) {          // gaya Unity SmoothDamp (kritis teredam, tanpa overshoot)
  const w = 2 / smooth, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target, temp = (vel.v + w * change) * dt;
  vel.v = (vel.v - w * temp) * e;
  return target + (change + temp) * e;
}

/* ---------------- tekstur wajah (ekspresi) ---------------- */
function faceTexture(expr, female) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), N = '#101B35', E = '#3A1F12';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const eye = (cx, cy, ry = 13.5) => {
    g.fillStyle = N; g.beginPath(); g.ellipse(cx, cy, 10.5, ry, 0, 0, 6.283); g.fill();
    g.fillStyle = E; g.beginPath(); g.ellipse(cx, cy + 1, 8.5, ry - 2, 0, 0, 6.283); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - 3, cy - ry * 0.3, 3.2, 0, 6.283); g.fill();
    g.beginPath(); g.arc(cx + 3, cy + ry * 0.3, 1.6, 0, 6.283); g.fill();
    if (female) { g.strokeStyle = N; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + (cx < 64 ? -9 : 9), cy - ry + 3); g.lineTo(cx + (cx < 64 ? -14 : 14), cy - ry - 1); g.stroke(); }
  };
  const brow = (x1, y1, x2, y2) => { g.strokeStyle = '#2B1608'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  g.fillStyle = 'rgba(255,120,120,.28)'; g.beginPath(); g.ellipse(26, 78, 9, 5, 0, 0, 6.283); g.ellipse(102, 78, 9, 5, 0, 0, 6.283); g.fill();   // pipi merona
  g.strokeStyle = N; g.lineWidth = 4;
  if (expr === 'ouch') {
    for (const cx of [40, 88]) { g.beginPath(); g.moveTo(cx - 9, 48); g.lineTo(cx + (cx < 64 ? 7 : -7), 58); g.lineTo(cx - 9, 68); g.stroke(); }
    brow(26, 34, 52, 40); brow(102, 34, 76, 40);
    g.beginPath(); g.moveTo(48, 100); for (let i = 0; i < 4; i++) g.lineTo(48 + (i + 1) * 8, 100 + (i % 2 ? 4 : -4)); g.stroke();
  } else if (expr === 'focus') {
    eye(40, 60, 9); eye(88, 60, 9); brow(24, 36, 52, 46); brow(104, 36, 76, 46);
    g.beginPath(); g.moveTo(52, 96); g.quadraticCurveTo(66, 102, 80, 92); g.stroke();
  } else if (expr === 'open') {
    eye(40, 58); eye(88, 58); brow(26, 30, 52, 32); brow(102, 30, 76, 32);
    g.fillStyle = '#7A1F2A'; g.beginPath(); g.ellipse(64, 98, 15, 13, 0, 0, 6.283); g.fill(); g.stroke();
    g.fillStyle = '#FF7A8A'; g.beginPath(); g.ellipse(64, 105, 9, 5, 0, 0, 6.283); g.fill();
  } else {   // smile / idle
    eye(40, 58); eye(88, 58); brow(26, 34, 52, 33); brow(102, 34, 76, 33);
    g.beginPath(); g.moveTo(46, 92); g.quadraticCurveTo(64, 110, 82, 92); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ---------------- builder karakter ---------------- */
function buildCharacter(gender, propMat, ds) {
  const F = gender === 'female';
  const M = parts => { const g = bake(parts); ds.push(g); return new THREE.Mesh(g, propMat); };
  const P = (parent, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x, y, z); if (order) g.rotation.order = order; parent.add(g); return g; };

  const cm = new THREE.Group(); cm.position.y = CM_Y; cm.rotation.order = 'YXZ';
  const pelvis = P(cm, 0, HIP_Y - CM_Y, 0, 'YXZ');
  pelvis.add(M(F
    ? [box(0.27, 0.14, 0.19, SKIN, { p: [0, 0.02, 0] }), cyl(0.175, 0.17, 0.06, UNI, { p: [0, 0.1, 0], s: [1, 1, 0.72], ol: 0.018 }, 14)]
    : [box(0.3, 0.17, 0.2, UNI, { p: [0, 0.02, 0], ol: 0.02 }), cyl(0.19, 0.19, 0.05, 0x2B2420, { p: [0, 0.11, 0], s: [1, 1, 0.72] }, 14), box(0.06, 0.045, 0.02, GOLD, { p: [0, 0.11, -0.14] })]));

  // kaki: hip → knee → ankle
  const leg = sx => {
    const hip = P(pelvis, sx * 0.1, 0, 0);
    hip.add(M(F ? [cap(0.088, LU, SKIN, -LU / 2)] : [cap(0.105, LU, UNI, -LU / 2, 0.022)]));
    const knee = P(hip, 0, -LU, 0);
    knee.add(M(F
      ? [cap(0.068, LL, SKIN, -LL / 2), cap(0.077, LL * 0.72, WHITE, -LL + LL * 0.36), cyl(0.082, 0.082, 0.03, 0xE8ECF8, { p: [0, -LL * 0.28, 0] }, 10)]
      : [cap(0.088, LL, UNI, -LL / 2, 0.022), cyl(0.092, 0.092, 0.03, 0x16205A, { p: [0, -LL + 0.03, 0] }, 10)]));
    const ankle = P(knee, 0, -LL, 0);
    ankle.add(M([box(0.125, 0.075, 0.27, WHITE, { p: [0, -0.04, -0.06], ol: 0.02 }), box(0.13, 0.03, 0.285, SHOE_N, { p: [0, -0.07, -0.06], ol: 0.015 }),
      box(0.132, 0.035, 0.1, SHOE_N, { p: [0, -0.035, -0.02] }), ball(0.05, WHITE, { p: [0, -0.04, -0.19], s: [1.1, 0.7, 0.9], ol: 0.015 })]));
    return { hip, knee, ankle };
  };
  const legL = leg(-1), legR = leg(1);

  // badan
  const torso = P(pelvis, 0, 0.08, 0, 'YXZ');
  const tp = [cyl(0.19, 0.165, 0.46, SHIRT, { p: [0, 0.23, 0], s: [1, 1, 0.7], ol: 0.02 }, 14), cyl(0.075, 0.09, 0.035, SHIRT, { p: [0, 0.475, 0], ol: 0.012 }, 10),
    box(0.04, 0.36, 0.03, UNI, { p: [-0.13, 0.28, -0.105], ol: 0.01 }), box(0.04, 0.36, 0.03, UNI, { p: [0.13, 0.28, -0.105], ol: 0.01 })];   // tali ransel
  if (!F) tp.push(box(0.1, 0.115, 0.02, GOLD, { p: [0.05, 0.27, -0.14], ol: 0.012 }), box(0.06, 0.075, 0.025, BLUE, { p: [0.05, 0.27, -0.15] }));   // badge saku
  torso.add(M(tp));

  // lengan: shoulder → elbow → wrist
  const arm = sx => {
    const sh = P(torso, sx * 0.215, 0.42, 0);
    sh.add(M([cap(0.063, 0.27, SKIN, -0.135), cyl(0.083, 0.079, 0.15, SHIRT, { p: [0, -0.065, 0], ol: 0.018 }, 10), ball(0.075, SHIRT, { ol: 0.015 })]));
    const el = P(sh, 0, -0.26, 0); el.add(M([cap(0.053, 0.25, SKIN, -0.125)]));
    const wr = P(el, 0, -0.25, 0); wr.add(M([ball(0.062, SKIN, { p: [0, -0.045, 0], ol: 0.02 })]));
    return { sh, el, wr };
  };
  const armL = arm(-1), armR = arm(1);

  // leher + kepala + wajah + rambut
  const neck = P(torso, 0, 0.49, 0); neck.add(M([cyl(0.05, 0.055, 0.08, SKIN, { p: [0, 0.02, 0] }, 8)]));
  const head = P(neck, 0, 0.05, 0, 'YXZ');
  head.add(M([ball(0.2, SKIN, { p: [0, 0.2, 0], s: [1, 1, 0.98], ol: 0.025 }, 2), ball(0.045, SKIN, { p: [-0.2, 0.19, 0], ol: 0.012 }), ball(0.045, SKIN, { p: [0.2, 0.19, 0], ol: 0.012 })]));
  const faces = {}; for (const e of ['smile', 'open', 'focus', 'ouch']) { faces[e] = faceTexture(e, F); ds.push(faces[e]); }
  faces.idle = faces.smile;
  const faceMat = new THREE.MeshBasicMaterial({ map: faces.smile, transparent: true, depthWrite: false, toneMapped: false });
  const faceGeo = new THREE.PlaneGeometry(0.31, 0.31); ds.push(faceMat, faceGeo);
  const face = new THREE.Mesh(faceGeo, faceMat); face.position.set(0, 0.18, -0.203); face.rotation.y = Math.PI; head.add(face);   // sisi depan bidang menghadap -Z

  const hair = P(head, 0, 0.2, 0);                                    // pivot rambut di pusat kepala
  const pony = [];
  if (F) {
    hair.add(M([ball(0.222, HAIR, { p: [0, 0.05, 0.055], s: [1.03, 0.92, 1.03], ol: 0.02 }, 2),
      ball(0.1, HAIR, { p: [-0.19, -0.01, 0.02], s: [0.6, 1.2, 0.9], ol: 0.016 }), ball(0.1, HAIR, { p: [0.19, -0.01, 0.02], s: [0.6, 1.2, 0.9], ol: 0.016 }),
      ball(0.09, HAIR, { p: [-0.11, 0.16, -0.14], ol: 0.015 }), ball(0.1, HAIR, { p: [0, 0.18, -0.16], ol: 0.015 }), ball(0.09, HAIR, { p: [0.1, 0.16, -0.14], ol: 0.015 }),
      part(new THREE.CapsuleGeometry(0.035, 0.12, 3, 6), HAIR, { p: [0.15, 0.07, -0.17], r: [0, 0, 0.4], ol: 0.012 }),
      ball(0.05, HAIR_HI, { p: [-0.05, 0.29, -0.03] }), ball(0.045, HAIR_HI, { p: [0.08, 0.27, -0.06] }), ball(0.04, GOLD, { p: [0, 0.18, 0.2], ol: 0.012 })]));
    const root = P(hair, 0, 0.17, 0.2, 'YXZ'); let parent = root;
    const lens = [0.18, 0.17, 0.15], rad = [0.075, 0.066, 0.055];
    for (let i = 0; i < 3; i++) {
      const seg = P(parent, 0, i ? -lens[i - 1] : 0, 0, 'YXZ');
      seg.add(M([cyl(rad[i], i === 2 ? 0.02 : rad[i] * 0.8, lens[i], i % 2 ? HAIR_HI : HAIR, { p: [0, -lens[i] / 2, 0], ol: 0.016 }, 8), ball(rad[i], HAIR, { ol: 0.012 })]));
      pony.push(seg); parent = seg;
    }
  } else {
    const H = (r, x, y, z, c = HAIR) => ball(r, c, { p: [x, y, z], ol: 0.018 });
    hair.add(M([ball(0.222, HAIR, { p: [0, 0.05, 0.05], s: [1.02, 0.9, 1.02], ol: 0.02 }, 2), H(0.17, 0, -0.04, 0.12),
      H(0.09, -0.12, 0.16, -0.14), H(0.1, 0, 0.18, -0.16), H(0.09, 0.12, 0.16, -0.14),
      H(0.09, -0.17, 0.17, -0.02), H(0.09, 0.17, 0.17, -0.02), H(0.1, 0, 0.25, 0), H(0.08, 0.09, 0.23, -0.09), H(0.08, -0.1, 0.22, 0.07),
      ball(0.055, HAIR_HI, { p: [0.05, 0.3, -0.02] }), ball(0.05, HAIR_HI, { p: [-0.1, 0.27, -0.06] }), ball(0.05, HAIR_HI, { p: [0.14, 0.2, -0.1] })]));
  }

  // ransel (pegas) + dasi / pita (pegas)
  const pack = P(torso, 0, 0.4, 0.12);
  const pk = [box(0.34, 0.44, 0.17, PACK, { p: [0, -0.14, 0.095], ol: 0.022 }), box(0.3, 0.05, 0.17, PACK_HI, { p: [0, 0.07, 0.095] }), box(0.1, 0.04, 0.03, PACK_HI, { p: [0, 0.1, 0.1] }),
    box(0.26, 0.2, 0.06, PACK2, { p: [0, -0.22, 0.2], ol: 0.018 }), box(0.07, 0.22, 0.1, PACK2, { p: [-0.2, -0.2, 0.1], ol: 0.015 }), box(0.07, 0.22, 0.1, PACK2, { p: [0.2, -0.2, 0.1], ol: 0.015 })];
  if (!F) pk.push(box(0.05, 0.2, 0.02, 0x0E1430, { p: [-0.08, -0.1, 0.2] }), box(0.05, 0.2, 0.02, 0x0E1430, { p: [0.08, -0.1, 0.2] }), box(0.035, 0.03, 0.025, 0xC9CED8, { p: [-0.08, -0.17, 0.21] }), box(0.035, 0.03, 0.025, 0xC9CED8, { p: [0.08, -0.17, 0.21] }));
  pack.add(M(pk));
  const tie = P(torso, 0, F ? 0.45 : 0.46, -0.145);
  tie.add(M(F
    ? [ball(0.035, UNI, { ol: 0.01 }), ball(0.055, UNI, { p: [-0.07, 0, 0], s: [1.2, 0.8, 0.5], ol: 0.01 }), ball(0.055, UNI, { p: [0.07, 0, 0], s: [1.2, 0.8, 0.5], ol: 0.01 }),
      box(0.04, 0.1, 0.015, UNI, { p: [-0.035, -0.08, 0], r: [0, 0, 0.2] }), box(0.04, 0.1, 0.015, UNI, { p: [0.035, -0.08, 0], r: [0, 0, -0.2] })]
    : [ball(0.04, UNI, { ol: 0.01 }), box(0.065, 0.28, 0.022, UNI, { p: [0, -0.17, -0.005], ol: 0.012 }), box(0.07, 0.06, 0.024, UNI, { p: [0, -0.33, -0.005] })]));

  let skirt = null;
  if (F) {
    skirt = P(pelvis, 0, 0.03, 0);
    skirt.add(M([part(new THREE.CylinderGeometry(0.165, 0.29, 0.3, 16, 1, true), UNI, { p: [0, -0.13, 0], s: [1, 1, 0.9], tint: t => ((t >> 1) % 2 ? UNI : UNI2) }),   // lipit bergantian
      cyl(0.165, 0.29, 0.3, 0, { p: [0, -0.13, 0], s: [1, 1, 0.9], ol: 0.02, hullOnly: true }, 16)]));
  }
  return { cm, pelvis, torso, neck, head, hair, face, faceMat, faces, pack, tie, skirt, pony,
    hipL: legL.hip, hipR: legR.hip, kneeL: legL.knee, kneeR: legR.knee, ankleL: legL.ankle, ankleR: legR.ankle,
    shL: armL.sh, shR: armR.sh, elL: armL.el, elR: armR.el, wrL: armL.wr, wrR: armR.wr };
}

/* ---------------- pose (kunci sendi) ---------------- */
const J_KEYS = ['thL', 'thR', 'thLz', 'thRz', 'knL', 'knR', 'anL', 'anR', 'shL', 'shR', 'shLz', 'shRz', 'elL', 'elR', 'wrL', 'wrR',
  'pelY', 'pelPitch', 'pelYaw', 'pelRoll', 'toPitch', 'toYaw', 'toRoll', 'hdPitch', 'hdYaw', 'hdRoll'];
const POSE_LAND = { thL: 0.9, thR: 0.8, knL: -1.5, knR: -1.4, anL: 0.1, anR: 0.1, shL: 0.5, shR: 0.5, elL: 0.7, elR: 0.7, shLz: -0.4, shRz: 0.4, toPitch: -0.45, hdPitch: 0.25, pelY: 0.6, pelPitch: 0.08 };
const POSE_TUCK = { thL: 1.9, thR: 1.9, knL: -2.3, knR: -2.3, anL: 0.5, anR: 0.5, shL: 1.25, shR: 1.25, elL: 1.9, elR: 1.9, shLz: 0.15, shRz: -0.15, wrL: 0.5, wrR: 0.5, toPitch: -0.95, hdPitch: -0.35, pelY: 0.55, pelPitch: 0, toYaw: 0, hdYaw: 0 };
const POSE_AIR = { thL: 0, thR: 0, knL: 0, knR: 0, anL: 0, anR: 0, shL: 0, shR: 0, elL: 0, elR: 0, shLz: 0, shRz: 0, wrL: -0.1, wrR: -0.1, toPitch: 0, toYaw: 0, hdPitch: 0, pelY: HIP_Y, pelPitch: 0 };
const K0 = { lTh: 0.3, lKn: -0.5, tTh: -0.5, tKn: -0.15, afSh: 1.6, afEl: 0.7, abSh: -0.9, abEl: 0.4, spread: 0.15, toP: -0.18, hdP: 0.1, pelY: 0.78 };   // lepas landas
const K1 = { lTh: 1.45, lKn: -1.15, tTh: -0.55, tKn: -1.35, afSh: 2.5, afEl: 0.5, abSh: 0.3, abEl: 0.6, spread: 0.7, toP: -0.12, hdP: 0.2, pelY: 0.84 };         // puncak
const K2 = { lTh: 0.55, lKn: -0.25, tTh: 0.15, tKn: -0.45, afSh: 0.9, afEl: 0.5, abSh: 0.5, abEl: 0.5, spread: 0.8, toP: -0.25, hdP: 0.1, pelY: 0.82 };           // siap mendarat
function airPose(u, lead) {
  const [a, b, t] = u < 0.5 ? [K0, K1, ss(u / 0.5)] : [K1, K2, ss((u - 0.5) / 0.5)];
  const g = k => a[k] + (b[k] - a[k]) * t, P = POSE_AIR;
  const ld = lead > 0 ? 'R' : 'L', tr = lead > 0 ? 'L' : 'R', af = lead > 0 ? 'L' : 'R', ab = lead > 0 ? 'R' : 'L';   // tangan depan = lawan kaki depan
  P['th' + ld] = g('lTh'); P['kn' + ld] = g('lKn'); P['th' + tr] = g('tTh'); P['kn' + tr] = g('tKn');
  P['an' + ld] = -(P['th' + ld] + P['kn' + ld]) * 0.5; P['an' + tr] = -(P['th' + tr] + P['kn' + tr]) * 0.5;
  P['sh' + af] = g('afSh'); P['el' + af] = g('afEl'); P['sh' + ab] = g('abSh'); P['el' + ab] = g('abEl');
  const sp = g('spread'); P.shLz = -sp * 0.6; P.shRz = sp * 0.6;
  P.toPitch = g('toP'); P.toYaw = lead * 0.14; P.hdPitch = g('hdP'); P.pelY = g('pelY');
}

/* ---------------- penanda lantai ---------------- */
function buildFloor(ds) {
  const g = new THREE.Group();
  const mk = (geo, mat, y) => { ds.push(geo, mat); const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); return m; };
  const glow = mk(new THREE.CircleGeometry(0.78, 32), new THREE.MeshBasicMaterial({ color: 0xFFD52E, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), -0.07);
  const ring = mk(new THREE.RingGeometry(0.62, 0.78, 40), new THREE.MeshBasicMaterial({ color: 0x36D9FF, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }), -0.06);
  const blob = mk(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }), -0.055);
  return { group: g, glow, ring, blob };
}

/* =================================================================== */
export function createPlayer(options = {}) {
  const o = { character: 'male', laneX: [-2.35, 0, 2.35], lane: 1, z: PLAYER_Z, jumpHeight: 1.75, jumpDuration: 0.85, rollDuration: 0.75,
    standHeight: 1.7, rollHeight: 0.9, onJump: null, onRoll: null, onLand: null, onLane: null, ...options };
  const group = new THREE.Group(); group.name = 'player'; group.position.z = o.z;
  const root = new THREE.Group(); group.add(root);
  const sharedDs = [], charDs = [];
  const propMat = makePropMaterial(); sharedDs.push(propMat);
  const floor = buildFloor(sharedDs); group.add(floor.group);

  let rig = null, character = CHARACTERS.includes(o.character) ? o.character : 'male';
  const J = {}, T = {};
  const SP = { packP: mkSpring(), packR: mkSpring(), tieP: mkSpring(), tieR: mkSpring(), skP: mkSpring(), skR: mkSpring(), skF: mkSpring(), hairP: mkSpring(), bank: mkSpring(), yaw: mkSpring(), pony: [0, 1, 2].map(() => ({ p: mkSpring(), y: mkSpring() })) };
  const S = { lane: o.lane, x: o.laneX[o.lane], vel: { v: 0 }, vx: 0, vy: 0, prevBodyY: HIP_Y, phase: 0, time: 0, air: false, airT: 0, lead: 1, cut: false, jumpY: 0, landT: 0,
    rolling: false, rollT: 0, rollAng: 0, queue: null, hitT: 0, blinkT: 0, expr: 'smile' };

  function resetJoints() {
    J_KEYS.forEach(k => { J[k] = 0; T[k] = 0; }); J.pelY = T.pelY = HIP_Y;
    Object.values(SP).forEach(s => { if (s.x !== undefined) { s.x = 0; s.v = 0; } });
    SP.pony.forEach(p => { p.p.x = p.p.v = p.y.x = p.y.v = 0; });
  }
  function setCharacter(g) {
    if (!CHARACTERS.includes(g)) return character;
    if (rig) { root.remove(rig.cm); disposeAll(charDs); charDs.length = 0; }
    character = g; rig = buildCharacter(g, propMat, charDs); root.add(rig.cm);
    resetJoints(); S.expr = 'smile'; S.prevBodyY = HIP_Y; applyPose(0.016, 0, true);
    return character;
  }

  /* ----- aksi ----- */
  function setLane(i, immediate = false) {
    const n = clamp(Math.round(i), 0, o.laneX.length - 1);
    if (n !== S.lane) { S.lane = n; if (o.onLane) o.onLane(n); }
    if (immediate) { S.x = o.laneX[n]; S.vel.v = 0; }
  }
  const moveLeft = () => setLane(S.lane - 1), moveRight = () => setLane(S.lane + 1);
  function jump() {
    if (S.rolling) { S.queue = { a: 'jump', t: 0.3 }; return false; }     // input ditahan sampai roll selesai
    if (S.air) return false;
    S.air = true; S.airT = 0; S.cut = false; S.lead = -S.lead; S.landT = 0; if (o.onJump) o.onJump();
    return true;
  }
  function startRoll() { S.rolling = true; S.rollT = 0; S.rollAng = 0; S.landT = 0; if (o.onRoll) o.onRoll(); }
  function roll() {
    if (S.rolling) return false;
    if (S.air) { S.cut = true; S.queue = { a: 'roll', t: 0.6 }; return true; }   // roll di udara = jatuh cepat lalu berguling
    startRoll(); return true;
  }
  function hit(blinkMs = 1250) { S.hitT = HIT_T; S.blinkT = blinkMs / 1000; }
  function endAir(land) {
    S.air = false; S.jumpY = 0;
    if (land) { S.landT = LAND_T; if (o.onLand) o.onLand(); }
    if (S.queue && S.queue.a === 'roll') startRoll();
    S.queue = null;
  }

  /* ----- solver pose ----- */
  function blend(P, w) { if (w <= 0) return; for (const k in P) T[k] += (P[k] - T[k]) * w; }
  function poseRun(ph, sf, w) {
    const L = (idle, run) => idle + (run - idle) * w;
    const stride = 0.7 + 0.3 * Math.min(sf, 1.3);
    const sL = Math.sin(ph), sR = -sL, cL = Math.cos(ph + 0.35), cR = -cL;
    const knee = c => -(0.6 + 0.85 * Math.pow(Math.max(0, c), 1.5));          // lutut menekuk saat ayun ke depan
    T.thL = L(0, 0.12 + 0.8 * stride * sL); T.thR = L(0, 0.12 + 0.8 * stride * sR);
    T.knL = L(-0.05, knee(cL)); T.knR = L(-0.05, knee(cR));
    T.anL = -(T.thL + T.knL) * 0.65; T.anR = -(T.thR + T.knR) * 0.65;
    const aL = 0.1 - 0.8 * stride * sL, aR = 0.1 - 0.8 * stride * sR;          // lengan berlawanan dengan kaki sisi yang sama
    T.shL = L(0.05, aL); T.shR = L(0.05, aR); T.elL = L(0.25, 1.2 + 0.3 * aL); T.elR = L(0.25, 1.2 + 0.3 * aR); T.wrL = T.wrR = L(0, -0.15);
    T.toPitch = L(-0.02, -0.16 - 0.06 * Math.min(sf, 1.3)); T.toYaw = w * 0.16 * stride * sL; T.toRoll = w * 0.04 * sL;   // torso memutar berlawanan pinggul
    T.pelPitch = L(0, 0.06); T.pelYaw = -w * 0.1 * sL; T.pelRoll = w * 0.05 * sL;                                         // hip sway
    T.hdPitch = 0.1 - (T.toPitch + T.pelPitch) * 0.9; T.hdYaw = -T.toYaw * 0.8; T.hdRoll = -T.toRoll - T.pelRoll * 0.5;
    T.pelY = L(HIP_Y, HIP_Y - 0.075 - 0.05 * Math.cos(2 * ph));                // bounce pinggul 2x per siklus
  }

  function applyPose(dt, speed, instant = false) {
    const sf = speed / 10.8, w = clamp(speed / 2.5, 0, 1);
    if (w > 0) S.phase += dt * Math.PI * 2 * (1.4 + 1.2 * clamp(sf, 0, 1.4));
    J_KEYS.forEach(k => { T[k] = 0; });
    poseRun(S.phase, sf, w);
    if (S.landT > 0 && !S.air) blend(POSE_LAND, ss(S.landT / LAND_T));
    if (S.air) { airPose(S.cut ? Math.max(S.airT / o.jumpDuration, 0.8) : clamp(S.airT / o.jumpDuration, 0, 1), S.lead); blend(POSE_AIR, 1); }
    const tuckW = S.rolling ? ss(Math.min(S.rollT / 0.1, (o.rollDuration - S.rollT) / 0.14)) : 0;
    blend(POSE_TUCK, tuckW);
    const lat = clamp(S.vx / 12, -1, 1), out = Math.abs(lat);                  // pindah jalur: langkah menyamping + lengan terbuka
    T.thLz += lat * 0.22; T.thRz += lat * 0.22; T.shLz -= out * 0.35; T.shRz += out * 0.35; T.toRoll -= lat * 0.1;
    if (S.hitT > 0) {                                                          // reaksi tabrakan
      const hw = S.hitT / HIT_T;
      T.toPitch += 0.45 * hw; T.hdPitch += 0.25 * hw; T.shL -= 0.7 * hw; T.shR -= 0.7 * hw; T.hdYaw += Math.sin(S.time * 40) * 0.2 * hw;
    }
    for (const k of J_KEYS) J[k] = instant ? T[k] : damp(J[k], T[k], k === 'pelY' ? 30 : (k.startsWith('to') || k.startsWith('hd') || k.startsWith('pel')) ? 22 : 36, dt);

    // grounding: telapak tidak menembus lantai (pinggul naik bila kaki lebih panjang dari tinggi pinggul)
    let pelY = J.pelY;
    if (!S.air && !S.rolling) {
      const rL = (LU * Math.cos(J.thL) + LL * Math.cos(J.thL + J.knL)) * Math.cos(J.thLz), rR = (LU * Math.cos(J.thR) + LL * Math.cos(J.thR + J.knR)) * Math.cos(J.thRz);
      pelY = Math.max(pelY, ANK + Math.max(rL, rR));
    }
    const R = rig;
    R.pelvis.position.y = pelY - CM_Y; R.pelvis.rotation.set(J.pelPitch, J.pelYaw, J.pelRoll);
    R.torso.rotation.set(J.toPitch, J.toYaw, J.toRoll); R.head.rotation.set(J.hdPitch, J.hdYaw, J.hdRoll);
    R.hipL.rotation.set(J.thL, 0, J.thLz); R.hipR.rotation.set(J.thR, 0, J.thRz);
    R.kneeL.rotation.x = J.knL; R.kneeR.rotation.x = J.knR; R.ankleL.rotation.x = J.anL; R.ankleR.rotation.x = J.anR;
    R.shL.rotation.set(J.shL, 0, J.shLz); R.shR.rotation.set(J.shR, 0, J.shRz);
    R.elL.rotation.x = J.elL; R.elR.rotation.x = J.elR; R.wrL.rotation.x = J.wrL; R.wrR.rotation.x = J.wrR;
    return pelY;
  }

  function secondary(dt, sf, pelY) {
    const R = rig, vy = S.vy, vx = S.vx, sfc = clamp(sf, 0, 1.3), jumpK = clamp(S.jumpY / o.jumpHeight, 0, 1);
    spring(SP.packP, clamp(vy * 0.03, -0.3, 0.3) - 0.04 * sfc, 110, 8, dt); spring(SP.packR, clamp(vx * 0.03, -0.3, 0.3), 110, 8, dt);
    R.pack.rotation.set(SP.packP.x, 0, SP.packR.x);
    spring(SP.tieP, 0.1 + clamp(-vy * 0.015, -0.1, 0.35), 90, 7, dt); spring(SP.tieR, clamp(-vx * 0.04, -0.4, 0.4), 90, 7, dt);
    R.tie.rotation.set(Math.max(0, SP.tieP.x), 0, SP.tieR.x);
    spring(SP.hairP, clamp(vy * 0.012, -0.12, 0.12), 80, 7, dt); R.hair.rotation.x = SP.hairP.x;
    if (R.skirt) {
      spring(SP.skP, -(J.thL + J.thR) * 0.1, 70, 7, dt); spring(SP.skR, clamp(vx * 0.02, -0.3, 0.3), 70, 7, dt);
      spring(SP.skF, 0.1 * clamp(vy / 5, 0, 1) + 0.12 * (S.landT / LAND_T) + 0.05 * jumpK, 80, 8, dt);   // rok mengembang saat melompat/mendarat
      R.skirt.rotation.set(SP.skP.x, 0, SP.skR.x); R.skirt.scale.set(1 + SP.skF.x, 1, 1 + SP.skF.x);
    }
    R.pony.forEach((seg, i) => {                                               // follow-through kuncir kuda
      const sp = SP.pony[i], rest = i === 0 ? -(0.45 + 0.65 * sfc) : (0.12 + 0.1 * sfc);
      spring(sp.p, rest + vy * 0.045 * (i + 1) * 0.6, [70, 55, 45][i], [6, 5, 4.5][i], dt);
      spring(sp.y, -vx * 0.05 * (i + 1) * 0.5 + (i === 0 ? Math.sin(S.phase) * 0.08 * sfc : 0), [60, 48, 40][i], [5.5, 4.5, 4][i], dt);
      seg.rotation.set(sp.p.x, sp.y.x, 0);
    });
  }

  function update(dt, speed = 10.8, laneX) {
    if (!rig) return;
    dt = clamp(dt, 0.0001, 0.05); if (laneX) o.laneX = laneX;
    S.time += dt;
    // pindah jalur: kritis teredam + bank/yaw berpegas (sedikit overshoot lalu pulih)
    const px = S.x; S.x = smoothDamp(S.x, o.laneX[S.lane], S.vel, 0.11, dt); S.vx = (S.x - px) / dt;
    spring(SP.bank, -clamp(S.vx * 0.045, -0.45, 0.45), 140, 14, dt); spring(SP.yaw, -clamp(S.vx * 0.025, -0.3, 0.3), 120, 13, dt);
    // timer
    if (S.hitT > 0) S.hitT = Math.max(0, S.hitT - dt);
    if (S.blinkT > 0) S.blinkT = Math.max(0, S.blinkT - dt);
    if (S.landT > 0 && !S.air) S.landT = Math.max(0, S.landT - dt);
    if (S.queue) { S.queue.t -= dt; if (S.queue.t <= 0 && !S.cut) S.queue = null; }
    if (S.air) {
      S.airT += dt;
      if (S.cut) { S.jumpY = Math.max(0, S.jumpY - 16 * dt); if (S.jumpY <= 0) endAir(false); }
      else { const u = S.airT / o.jumpDuration; if (u >= 1) endAir(true); else S.jumpY = o.jumpHeight * 4 * u * (1 - u); }
    }
    if (S.rolling) {
      S.rollT += dt; const u = S.rollT / o.rollDuration, e = clamp(u / 0.88, 0, 1);
      S.rollAng = -Math.PI * 2 * (e < 0.5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2);   // salto ke depan (ease in-out)
      if (u >= 1) { S.rolling = false; S.rollAng = 0; S.landT = 0.1; const q = S.queue; S.queue = null; if (q && q.a === 'jump') jump(); }
    }
    const pelY = applyPose(dt, speed);
    // transform global
    root.position.set(S.x, S.jumpY, 0);
    rig.cm.rotation.set(S.rollAng, SP.yaw.x, SP.bank.x);
    floor.group.position.x = S.x;
    // kecepatan vertikal badan → sumber follow-through
    const bodyY = S.jumpY + pelY, vyRaw = (bodyY - S.prevBodyY) / dt; S.prevBodyY = bodyY; S.vy += (clamp(vyRaw, -9, 9) - S.vy) * Math.min(1, dt * 20);
    secondary(dt, speed / 10.8, pelY);
    // ekspresi wajah
    const want = S.hitT > 0 ? 'ouch' : S.rolling ? 'focus' : S.air ? 'open' : 'smile';
    if (want !== S.expr) { S.expr = want; rig.faceMat.map = rig.faces[want]; }
    root.visible = !(S.blinkT > 0) || ((S.time * 12) | 0) % 2 === 0;
    // penanda lantai tetap di jalur
    const h = clamp(S.jumpY / o.jumpHeight, 0, 1);
    floor.glow.material.opacity = S.air ? 0.38 : 0.2; floor.ring.scale.setScalar(1 + h * 0.25); floor.ring.material.opacity = 0.55 + Math.sin(S.time * 8) * 0.15;
    floor.blob.scale.setScalar(1 - h * 0.45); floor.blob.material.opacity = 0.38 * (1 - h * 0.6);
  }

  function getState() { return { lane: S.lane, isJumping: S.air, isRolling: S.rolling, y: S.jumpY, x: S.x, z: o.z, vx: S.vx, character }; }
  function getHitBox(out = new THREE.Box3()) {
    out.min.set(S.x - 0.38, S.jumpY, o.z - 0.4);
    out.max.set(S.x + 0.38, S.jumpY + (S.rolling ? o.rollHeight : o.standHeight), o.z + 0.4);   // mengecil saat roll
    return out;
  }
  function reset() {
    Object.assign(S, { lane: o.lane, vel: { v: 0 }, vx: 0, vy: 0, phase: 0, air: false, airT: 0, cut: false, jumpY: 0, landT: 0, rolling: false, rollT: 0, rollAng: 0, queue: null, hitT: 0, blinkT: 0, expr: 'smile', prevBodyY: HIP_Y });
    S.x = o.laneX[o.lane]; resetJoints();
    rig.faceMat.map = rig.faces.smile; root.visible = true; applyPose(0.016, 0, true);
    root.position.set(S.x, 0, 0); floor.group.position.x = S.x; rig.cm.rotation.set(0, 0, 0);
  }
  function dispose() { disposeAll(charDs); disposeAll(sharedDs); group.removeFromParent(); rig = null; }

  setCharacter(character); reset();
  return { group, setCharacter, get character() { return character; }, moveLeft, moveRight, jump, roll, setLane, hit, update, getHitBox, getState, reset, dispose };
}
