/**
 * public/js/entities/character.js — TAHAP a+b (blockout proporsi + siluet badan & kaki)
 * Menggantikan buildCharacter() lama di player.js. Rig/joint/pegas TIDAK berubah.
 * Kepala/rambut/ransel/dasi/rok di sini masih PLACEHOLDER (dirombak di tahap c–f).
 *
 *   const rig = buildCharacter('male'|'female', disposables[], { faceTexture, lightComp? });
 * Depan karakter = -Z, kanan = +X (sama dengan player.js).
 */
import * as THREE from 'three';

/** Dimensi rig — dipakai juga oleh player.js (jangan diubah sepihak). */
export const RIG = { LU: 0.38, LL: 0.38, ANK: 0.08, HIP_Y: 0.84, CM_Y: 0.55 };

/** Semua angka proporsi & warna di satu tempat. Warna: [dasar, bayangan]. */
export const CHARACTER_SPEC = {
  outline: { color: 0x14142B, thick: 0.022 },          // ≈ 0,012 × tinggi 1,86
  light: { comp: 0.66, depth: 0.5 },                    // comp: kompensasi cahaya dunia (tone mapping dimatikan di material)
  colors: {
    skinF: [0xF7CFA6, 0xE5A987], skinM: [0xF2BE91, 0xD99A6E],
    shirt: [0xF4F2FF, 0xCFCDEB], sole: [0xF4F3FA, 0xCFCDEB],
    navy: [0x1E2A6E, 0x141C4D], navyD: [0x161F52, 0x0E1438],
    pack: [0x24337F, 0x141C4D], packD: [0x1A2561, 0x0E1438],
    hairF: [0x4B2A1D, 0x2E1912], hairM: [0x4B2A1B, 0x2E1912], hairHi: [0x8A4A26, 0x5E3018],
    gold: [0xE8A818, 0xB07C0C], belt: [0x1A1A22, 0x0E0E14], silver: [0xC9CED8, 0x9AA0B0],
  },
  female: { headR: 0.19, jaw: 0.2, zS: 0.97, eyeTheta: 1.79, hairTheta: 1.2, shoulderX: 0.2 },
  male: { headR: 0.205, jaw: 0.1, zS: 0.96, eyeTheta: 1.92, hairTheta: 1.25, shoulderX: 0.215 },
};

/* ---------------- helper geometri ---------------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function place(geo, o = {}) {
  const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = typeof o.s === 'number' ? [o.s, o.s, o.s] : (o.s || [1, 1, 1]);
  _m.compose(new THREE.Vector3(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), new THREE.Vector3(s[0], s[1], s[2]));
  return geo.applyMatrix4(_m);
}

/** Benda putar dengan titik sambung kolom tertutup (normal mulus tanpa retakan jahitan). Profil [radius,y] URUT BAWAH→ATAS. */
function revolve(pts, seg = 18, mod) {
  const n = pts.length, pos = new Float32Array(seg * n * 3), idx = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
    for (let j = 0; j < n; j++) {
      const rr = pts[j][0] * (mod ? mod(a, j / (n - 1)) : 1), k = (i * n + j) * 3;
      pos[k] = rr * sn; pos[k + 1] = pts[j][1]; pos[k + 2] = rr * cs;
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j, b = ((i + 1) % seg) * n + j, c = b + 1, d = a + 1;
    idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Kepala: bola dengan rahang meruncing. grow>1 dipakai untuk tempelan wajah. */
function deform(geo, r, G, grow = 1) {
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (y < 0) { const k = 1 - G.jaw * Math.pow(-y, 1.5); x *= k; z *= k; }
    P.setXYZ(i, x * r * grow, y * r * grow, z * r * G.zS * grow);
  }
  return geo;
}

function merge(list) {
  const gs = list.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0; gs.forEach(g => { n += g.attributes.position.count; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

function outlineGeo(geo, k) {
  const g = geo.clone(), P = g.attributes.position, N = g.attributes.normal, t = CHARACTER_SPEC.outline.thick * k;
  for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * t, P.getY(i) + N.getY(i) * t, P.getZ(i) + N.getZ(i) * t);
  return g;
}

function gradient(base, sh, depth) {                    // gradientMap 3 tingkat BERWARNA (bayangan lavender pada kain putih)
  const b = new THREE.Color(base), s = new THREE.Color(sh);
  const r = [s.r / b.r, s.g / b.g, s.b / b.b].map(v => Math.min(1, v));
  const tiers = [r.map(v => v * depth), r.map(v => ((v + 1) / 2) * (0.5 + depth * 0.5)), [1, 1, 1]];
  const d = new Uint8Array(12);
  tiers.forEach((t, i) => { d[i * 4] = Math.round(t[0] * 255); d[i * 4 + 1] = Math.round(t[1] * 255); d[i * 4 + 2] = Math.round(t[2] * 255); d[i * 4 + 3] = 255; });
  const tex = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}

/* ---------------- builder ---------------- */
export function buildCharacter(gender, ds, opts = {}) {
  const F = gender === 'female', G = CHARACTER_SPEC[gender], C = CHARACTER_SPEC.colors;
  const { LU, LL, ANK, HIP_Y, CM_Y } = RIG;
  const comp = opts.lightComp ?? CHARACTER_SPEC.light.comp, depth = CHARACTER_SPEC.light.depth;
  const R = G.headR;

  const mats = {};
  const M = key => {
    if (mats[key]) return mats[key];
    const ck = key === 'skin' ? (F ? 'skinF' : 'skinM') : key === 'hair' ? (F ? 'hairF' : 'hairM') : key;
    const [b, s] = C[ck], gm = gradient(b, s, depth);
    const m = new THREE.MeshToonMaterial({ color: new THREE.Color(b).multiplyScalar(comp), gradientMap: gm, toneMapped: false });
    ds.push(gm, m); return (mats[key] = m);
  };
  const OUT = new THREE.MeshBasicMaterial({ color: CHARACTER_SPEC.outline.color, side: THREE.BackSide, toneMapped: false }); ds.push(OUT);

  const Lv = (pts, key, o = {}) => ({ geo: place(revolve(pts, o.seg || 18, o.mod), o), key, ol: o.ol ?? 1 });
  const Sp = (key, o = {}) => ({ geo: place(new THREE.SphereGeometry(1, o.w || 16, o.h || 12), o), key, ol: o.ol ?? 1 });
  const Cn = (key, rad, h, o = {}) => ({ geo: place(new THREE.ConeGeometry(rad, h, 7, 1), o), key, ol: o.ol ?? 1 });

  function emit(bone, parts) {                           // gabung per material + satu mesh outline (inverted hull)
    const by = {}, ol = [];
    for (const p of parts) { (by[p.key] = by[p.key] || []).push(p.geo); if (p.ol > 0) ol.push(outlineGeo(p.geo, p.ol)); }
    for (const k in by) { const g = merge(by[k]); ds.push(g); bone.add(new THREE.Mesh(g, M(k))); }
    if (ol.length) { const g = merge(ol); ds.push(g); bone.add(new THREE.Mesh(g, OUT)); }
  }
  const P = (parent, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x, y, z); if (order) g.rotation.order = order; parent.add(g); return g; };

  const cm = new THREE.Group(); cm.position.y = CM_Y; cm.rotation.order = 'YXZ';
  const pelvis = P(cm, 0, HIP_Y - CM_Y, 0, 'YXZ');

  /* ---- pinggul ---- */
  emit(pelvis, F
    ? [Lv([[0, -0.07], [0.125, -0.07], [0.15, 0], [0.148, 0.1], [0, 0.1]], 'navy', { s: [1, 1, 0.72] })]
    : [Lv([[0, -0.07], [0.145, -0.07], [0.165, 0], [0.158, 0.1], [0, 0.1]], 'navy', { s: [1, 1, 0.74] }),
      Lv([[0.158, 0.085], [0.168, 0.09], [0.168, 0.128], [0.158, 0.133]], 'belt', { s: [1, 1, 0.74], seg: 24 }),
      Sp('silver', { p: [0, 0.108, -0.127], s: [0.032, 0.024, 0.01], ol: 0.4 })]);

  /* ---- sepatu (chunky sneaker ≈ 0,75 tinggi kepala) ---- */
  const shoe = () => [
    Sp('sole', { p: [0, -0.05, -0.065], s: [0.068, 0.03, 0.158], w: 20 }),
    Sp('sole', { p: [0, -0.012, -0.06], s: [0.062, 0.055, 0.125], w: 18 }),
    Sp('sole', { p: [0, -0.037, -0.15], s: [0.058, 0.04, 0.065] }),
    Sp('navy', { p: [0, -0.02, 0.04], s: [0.062, 0.05, 0.047], ol: 0.6 }),
    Sp('navy', { p: [0.052, -0.022, -0.06], s: [0.016, 0.034, 0.075], ol: 0.3 }),
    Sp('navy', { p: [-0.052, -0.022, -0.06], s: [0.016, 0.034, 0.075], ol: 0.3 }),
    Sp('sole', { p: [0, 0.028, -0.09], s: [0.03, 0.02, 0.05], ol: 0.4 })];

  /* ---- kaki ---- */
  const leg = sx => {
    const hip = P(pelvis, sx * 0.1, 0, 0), knee = P(hip, 0, -LU, 0), ankle = P(knee, 0, -LL, 0);
    if (F) {
      emit(hip, [Lv([[0, -0.38], [0.064, -0.38], [0.072, -0.3], [0.083, -0.16], [0.088, -0.04], [0.082, 0.02], [0, 0.03]], 'skin'), Sp('skin', { s: 0.084, ol: 0.5 })]);
      emit(knee, [Sp('skin', { s: 0.064, ol: 0.5 }),
        Lv([[0, -0.38], [0.04, -0.38], [0.044, -0.34], [0.06, -0.2], [0.066, -0.08], [0.064, 0], [0, 0.01]], 'skin'),
        Lv([[0.046, -0.375], [0.05, -0.35], [0.062, -0.27], [0.07, -0.19], [0.068, -0.17]], 'shirt', { seg: 14 }),
        Lv([[0.07, -0.17], [0.077, -0.175], [0.077, -0.2], [0.07, -0.205]], 'shirt', { seg: 14, ol: 0.5 })]);
    } else {
      emit(hip, [Lv([[0, -0.38], [0.102, -0.38], [0.108, -0.2], [0.114, -0.04], [0.108, 0.03], [0, 0.04]], 'navy', { s: [1, 1, 0.92] }), Sp('navy', { s: 0.108, ol: 0.5 })]);
      emit(knee, [Sp('navy', { s: [0.102, 0.1, 0.095], ol: 0.5 }),
        Lv([[0, -0.378], [0.1, -0.378], [0.112, -0.372], [0.106, -0.35], [0.098, -0.3], [0.1, -0.15], [0.102, 0], [0, 0.01]], 'navy', { s: [1, 1, 0.95] })]);
    }
    emit(ankle, shoe());
    return { hip, knee, ankle };
  };
  const legL = leg(-1), legR = leg(1);

  /* ---- badan ---- */
  const torso = P(pelvis, 0, 0.08, 0, 'YXZ');
  emit(torso, [
    Lv(F ? [[0, -0.04], [0.128, -0.04], [0.126, 0.06], [0.14, 0.2], [0.158, 0.32], [0.165, 0.4], [0.14, 0.46], [0.07, 0.49], [0, 0.49]]
      : [[0, -0.04], [0.15, -0.04], [0.152, 0.08], [0.17, 0.22], [0.19, 0.34], [0.19, 0.41], [0.15, 0.46], [0.075, 0.49], [0, 0.49]],
    'shirt', { s: [1, 1, F ? 0.68 : 0.7], seg: 24 }),
    Lv([[0.062, 0.47], [0.086, 0.486], [0.08, 0.526], [0.066, 0.518]], 'shirt', { seg: 16, ol: 0.6 }),
    // tali ransel di dada (placeholder tahap f)
    Sp('pack', { p: [-0.125, 0.28, -0.118], s: [0.024, 0.19, 0.02], ol: 0.4 }), Sp('pack', { p: [0.125, 0.28, -0.118], s: [0.024, 0.19, 0.02], ol: 0.4 })]);

  /* ---- lengan ---- */
  const arm = sx => {
    const sh = P(torso, sx * G.shoulderX, 0.42, 0), el = P(sh, 0, -0.26, 0), wr = P(el, 0, -0.25, 0);
    emit(sh, [Sp('shirt', { s: 0.082, ol: 0.7 }),
      Lv([[0.098, -0.15], [0.096, -0.07], [0.09, 0.03], [0.07, 0.075], [0, 0.08]], 'shirt', { seg: 14 }),
      Lv([[0, -0.27], [0.046, -0.27], [0.049, -0.15], [0.054, -0.05], [0.05, 0.03], [0, 0.04]], 'skin', { seg: 14 })]);
    emit(el, [Sp('skin', { s: 0.05, ol: 0.5 }), Lv([[0, -0.25], [0.036, -0.25], [0.04, -0.2], [0.047, -0.1], [0.05, -0.02], [0, 0]], 'skin', { seg: 14 })]);
    emit(wr, [Sp('skin', { p: [0, -0.05, 0], s: [0.052, 0.06, 0.056], w: 14 }), Sp('skin', { p: [0, -0.03, -0.045], s: 0.022, ol: 0.5 })]);
    return { sh, el, wr };
  };
  const armL = arm(-1), armR = arm(1);

  /* ---- leher + kepala + tempelan wajah ---- */
  const neck = P(torso, 0, 0.49, 0);
  emit(neck, [Lv([[0.046, -0.04], [0.043, 0.02], [0.043, 0.07], [0, 0.07]], 'skin', { seg: 12, ol: 0.5 })]);
  const head = P(neck, 0, 0.05, 0, 'YXZ');
  emit(head, [
    { geo: place(deform(new THREE.SphereGeometry(1, 28, 20), R, G), { p: [0, R, 0] }), key: 'skin', ol: 1 },
    Sp('skin', { p: [-R * 0.97, R * 0.95, 0], s: [0.03, 0.045, 0.03], ol: 0.5 }), Sp('skin', { p: [R * 0.97, R * 0.95, 0], s: [0.03, 0.045, 0.03], ol: 0.5 })]);

  const faces = {};
  for (const e of ['smile', 'open', 'focus', 'ouch']) { faces[e] = opts.faceTexture(e, F); ds.push(faces[e]); }
  faces.idle = faces.smile;
  const faceMat = new THREE.MeshBasicMaterial({ map: faces.smile, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const dphi = 1.5, dth = 1.35, th0 = G.eyeTheta - 0.45 * dth;                 // mata ≈ 45% tinggi tempelan
  const faceGeo = place(deform(new THREE.SphereGeometry(1, 22, 16, Math.PI * 1.5 - dphi / 2, dphi, th0, dth), R, G, 1.007), { p: [0, R, 0] });
  ds.push(faceMat, faceGeo);
  const face = new THREE.Mesh(faceGeo, faceMat); face.renderOrder = 2; head.add(face);

  /* ---- rambut (PLACEHOLDER — tahap d) ---- */
  const hair = P(head, 0, R, 0);
  const cap = { geo: place(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, G.hairTheta), { p: [0, 0.01, 0.015], s: [R * 1.08, R * 1.06, R * 1.1] }), key: 'hair', ol: 1 };
  const pony = [];
  if (F) {
    emit(hair, [cap, Sp('hair', { p: [0, -0.03, R * 0.24], s: [R * 1.02, R * 0.95, R * 0.85] }), Sp('hairHi', { p: [-0.05, R * 0.98, -0.02], s: [0.05, 0.025, 0.05], ol: 0 })]);
    const root = P(hair, 0, R * 0.9, R * 1.02, 'YXZ'); let parent = root;
    const lens = [0.18, 0.17, 0.15], rad = [0.075, 0.066, 0.055];
    emit(root, [Lv([[0.07, -0.04], [0.082, -0.03], [0.082, 0], [0.07, 0.01]], 'gold', { seg: 12, ol: 0.5 })]);
    for (let i = 0; i < 3; i++) {
      const seg = P(parent, 0, i ? -lens[i - 1] : 0, 0, 'YXZ'), l = lens[i], r = rad[i];
      emit(seg, [Lv([[0.01, -l], [r * 0.5, -l * 0.9], [r * 0.95, -l * 0.5], [r, -0.02], [0, 0.01]], i % 2 ? 'hairHi' : 'hair', { seg: 12 }), Sp('hair', { s: r, ol: 0.6 })]);
      pony.push(seg); parent = seg;
    }
  } else {
    const parts = [cap, Sp('hair', { p: [0, -0.02, R * 0.2], s: [R * 1.04, R * 0.9, R * 0.8] }), Sp('hair', { p: [0, R * 0.75, R * 0.1], s: [R * 0.95, R * 0.5, R * 0.95] })];
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; parts.push(Cn('hair', 0.05, 0.16, { p: [Math.sin(a) * R * 0.7, R * 1.0, Math.cos(a) * R * 0.7], r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5] })); }
    emit(hair, parts);
  }

  /* ---- ransel (PLACEHOLDER — tahap f) ---- */
  const pack = P(torso, 0, 0.4, 0.12);
  emit(pack, [Sp('pack', { p: [0, -0.14, 0.1], s: [0.17, 0.22, 0.095], w: 20 }), Sp('packD', { p: [0, -0.2, 0.195], s: [0.12, 0.09, 0.035], ol: 0.6 }),
    Sp('packD', { p: [-0.17, -0.2, 0.1], s: [0.035, 0.09, 0.05], ol: 0.6 }), Sp('packD', { p: [0.17, -0.2, 0.1], s: [0.035, 0.09, 0.05], ol: 0.6 }),
    Sp('packD', { p: [0, 0.07, 0.1], s: [0.05, 0.02, 0.025], ol: 0.6 })]);

  /* ---- dasi / pita (PLACEHOLDER — tahap c) ---- */
  const tie = P(torso, 0, F ? 0.45 : 0.46, -0.088);
  emit(tie, F
    ? [Sp('navy', { s: 0.034, ol: 0.6 }), Sp('navy', { p: [-0.07, 0, 0], s: [0.065, 0.045, 0.02], r: [0, 0, 0.2], ol: 0.6 }), Sp('navy', { p: [0.07, 0, 0], s: [0.065, 0.045, 0.02], r: [0, 0, -0.2], ol: 0.6 })]
    : [Sp('navy', { s: 0.038, ol: 0.6 }), Sp('navy', { p: [0, -0.17, 0], s: [0.034, 0.16, 0.014], ol: 0.6 })]);
  if (!F) emit(torso, [Sp('gold', { p: [0.075, 0.27, -0.126], s: [0.05, 0.058, 0.01], ol: 0.4 })]);

  /* ---- rok lipit (PLACEHOLDER — tahap c) ---- */
  let skirt = null;
  if (F) {
    skirt = P(pelvis, 0, 0.03, 0);
    const pleat = (a, t) => { const c = Math.cos(14 * a); return 1 + 0.07 * (1 - t) * Math.sign(c) * Math.pow(Math.abs(c), 0.5); };
    emit(skirt, [Lv([[0.275, -0.21], [0.262, -0.19], [0.2, -0.08], [0.158, 0.04]], 'navy', { s: [1, 1, 0.9], seg: 56, mod: pleat }),
      Lv([[0.152, 0.0], [0.162, 0.01], [0.162, 0.085], [0.152, 0.09]], 'navyD', { s: [1, 1, 0.78], seg: 24, ol: 0.6 })]);
  }

  return { cm, pelvis, torso, neck, head, hair, face, faceMat, faces, pack, tie, skirt, pony,
    hipL: legL.hip, hipR: legR.hip, kneeL: legL.knee, kneeR: legR.knee, ankleL: legL.ankle, ankleR: legR.ankle,
    shL: armL.sh, shR: armR.sh, elL: armL.el, elR: armR.el, wrL: armL.wr, wrR: armR.wr };
}
