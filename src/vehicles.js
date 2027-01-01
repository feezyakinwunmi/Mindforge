/**
 * vehicles.js
 * ------------------------------------------------------------------
 * Danfo, keke napep, saloon car and okada. Bodies are made by joining
 * cross-sections from back to front (like the ribs of a boat), which gives
 * rounded, believable shapes without downloading heavy 3D models.
 *
 * A vehicle faces +z in its own space.
 */
import * as THREE from 'three';

const C = (h) => new THREE.Color(h);
const V3 = THREE.Vector3;
const GLASS = 1, BODY = 0, TRIM = 2, LIGHT = 3, TAIL = 4, STRIPE = 5, CLOTH = 6;

/* Handling numbers: top speed (m/s), pull, turning, grip, size, seats, health */
export const TYPES = {
  danfo: { name: 'Danfo', top: 19, accel: 6.2, turn: 1.5, len: 4.7, wid: 1.86, h: 2.15, seat: [0.42, 0.52, 1.15], exit: 1.6, price: 3800000, pay: 2.2, sit: 'drive' },
  keke: { name: 'Keke napep', top: 14.5, accel: 6.5, turn: 2.3, len: 2.7, wid: 1.35, h: 1.8, seat: [0, 0.36, 0.45], exit: 1.25, price: 1650000, pay: 1, sit: 'drive' },
  car: { name: 'Saloon car', top: 27, accel: 9.5, turn: 1.75, len: 4.45, wid: 1.76, h: 1.45, seat: [0.37, 0.16, 0.12], exit: 1.45, price: 5200000, pay: 1.5, sit: 'drive' },
  police: { name: 'Police car', top: 25, accel: 10, turn: 1.9, len: 4.45, wid: 1.76, h: 1.6, seat: [0.37, 0.16, 0.12], exit: 1.45, price: 0, pay: 1, sit: 'drive' },
  taxi: { name: 'Taxi', top: 25, accel: 9, turn: 1.75, len: 4.45, wid: 1.76, h: 1.45, seat: [0.37, 0.16, 0.12], exit: 1.45, price: 4800000, pay: 1.6, sit: 'drive' },
  bus: { name: 'Big bus', top: 17, accel: 4.6, turn: 1.15, len: 7.3, wid: 2.3, h: 2.8, seat: [0.55, 0.78, 2.5], exit: 1.9, price: 9000000, pay: 3, sit: 'drive' },
  okada: { name: 'Okada', top: 23, accel: 9, turn: 2.5, len: 2.0, wid: 0.7, h: 1.1, seat: [0, 0.42, -0.12], exit: 0.9, price: 780000, pay: 0.8, sit: 'drive' },
};

class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.idx = []; }

  quad(a, b, c, d, col, rough = 0.35, metal = 0) {
    const u = new V3().subVectors(c, a), v = new V3().subVectors(d, b), n = u.cross(v).normalize(), i = this.p.length / 3;
    for (const q of [a, b, c, d]) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(col.r, col.g, col.b); this.m.push(rough, metal); }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  add(geo, mtx, col, rough = 0.6, metal = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, v = new V3(), nm = new THREE.Matrix3().getNormalMatrix(mtx), i0 = this.p.length / 3;
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mtx); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(col.r, col.g, col.b); this.m.push(rough, metal); this.idx.push(i0 + i);
    }
  }

  box(x, y, z, sx, sy, sz, col, rough, metal) { this.add(new THREE.BoxGeometry(sx, sy, sz), new THREE.Matrix4().makeTranslation(x, y, z), col, rough, metal); }

  tube(pts, r, col, rough = 0.4, metal = 0.6) {
    const path = new THREE.CatmullRomCurve3(pts.map((q) => new V3(...q)), false, 'catmullrom', 0.2);
    this.add(new THREE.TubeGeometry(path, pts.length * 3, r, 6), new THREE.Matrix4(), col, rough, metal);
  }

  /** Joins ribs. Each rib is a list of [half width, height]; both sides are mirrored. */
  loft(ribs, paint, colours) {
    const P = ribs.map((r) => r.pts.map(([x, y]) => new V3(x, y, r.z)));
    const rows = P[0].length;
    // smooth normals across the body panels
    const nrm = P.map((rib, i) => rib.map((q, j) => {
      const a = P[Math.min(i + 1, P.length - 1)][j].clone().sub(P[Math.max(i - 1, 0)][j]);
      const c = rib[Math.min(j + 1, rows - 1)].clone().sub(rib[Math.max(j - 1, 0)]);
      if (c.lengthSq() < 1e-8) c.set(0, 1, 0);
      const n = c.cross(a).normalize();
      if (j === rows - 1) n.set(0, Math.abs(n.y) || 1, n.z).normalize();
      return n;
    }));
    for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < rows - 1; j++) {
      const kind = paint(i, j);
      if (kind === null) continue;
      const [col, rough, metal] = colours[kind];
      for (const s of [1, -1]) {
        const f = (v) => new V3(v.x * s, v.y, v.z), k = this.p.length / 3;
        const cell = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], order = s > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3];
        const flatN = kind === GLASS || kind === LIGHT || kind === TAIL ? nrm[i][j].clone().add(nrm[i + 1][j + 1]).normalize() : null;
        for (const o of order) {
          const [a, b] = cell[o], q = f(P[a][b]), n = f(flatN ?? nrm[a][b]);
          this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.c.push(col.r, col.g, col.b); this.m.push(rough, metal);
        }
        this.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    }
    // close the back and the front
    for (const [rib, dir, kinds] of [[P[0], -1, ribs[0].cap], [P[P.length - 1], 1, ribs[ribs.length - 1].cap]]) {
      for (let j = 0; j < rows - 1; j++) {
        const [col, rough, metal] = colours[kinds?.[j] ?? BODY], a = rib[j], b = rib[j + 1];
        const q = [new V3(-a.x, a.y, a.z), new V3(a.x, a.y, a.z), new V3(b.x, b.y, b.z), new V3(-b.x, b.y, b.z)];
        if (dir > 0) this.quad(...q, col, rough, metal); else this.quad(q[1], q[0], q[3], q[2], col, rough, metal);
      }
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('surf', new THREE.Float32BufferAttribute(this.m, 2)); g.setIndex(this.idx);
    return g;
  }
}

/* One material for all vehicles: shine is stored per corner, dust is painted near the ground. */
const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.9 });
material.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surf; varying vec2 vS; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = surf; vL = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec2 vS; varying vec3 vL;
      float vh(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1, 0)), f.x), mix(vh(i + vec2(0, 1)), vh(i + 1.0), f.x), f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float dust = smoothstep(0.95, 0.15, vL.y) * (0.22 + 0.34 * vn(vL.zy * 4.0 + vL.x * 3.0)) + vn(vL.zy * 7.0 + vL.x) * 0.10;
      dust *= vS.x < 0.1 ? 0.35 : 1.0;
      float rust = smoothstep(0.66, 0.8, vn(vL.zy * 5.0 + 9.0) * 0.6 + vn(vL.zy * 17.0) * 0.4) * step(0.3, vS.x) * step(vS.x, 0.4) * smoothstep(1.3, 0.3, vL.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.22, 0.13), dust * 0.62);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.06, 0.025), rust * 0.8);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vS.x + dust * 0.35, 0.05, 1.0);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;');
};

const BLACK = C('#101010'), RUBBER = C('#151516'), STEEL = C('#8d8f92');

const wheelCache = {};
function wheelGeometry(r, w, hub) {
  const key = `${r}|${w}|${hub}`;
  if (wheelCache[key]) return wheelCache[key];
  const s = new Shape(), side = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  const prof = [[r * 0.6, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.93, w / 2], [r * 0.6, w / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  s.add(new THREE.LatheGeometry(prof, 18), side, RUBBER, 0.9);
  s.add(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 0.72, 14), side, C(hub), 0.45, 0.5);
  s.add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 0.86, 8), side, STEEL, 0.3, 0.8);
  for (let i = 0; i < 5; i++) s.add(new THREE.BoxGeometry(w * 0.78, r * 0.34, r * 0.13), new THREE.Matrix4().makeRotationX((i / 5) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(0, r * 0.38, 0)), BLACK, 0.8);
  return (wheelCache[key] = s.geometry());
}

const palette = (body, extra = {}) => ({
  [BODY]: [C(body), 0.31, 0.12], [GLASS]: [C('#10181c'), 0.06, 0.25], [TRIM]: [C('#1a1a1b'), 0.75, 0], [LIGHT]: [C('#dfe6e6'), 0.12, 0.3],
  [TAIL]: [C('#8a1512'), 0.25, 0], [STRIPE]: [C('#121212'), 0.4, 0], [CLOTH]: [C('#16181c'), 0.85, 0], ...extra,
});

/* ---------------- saloon car ---------------- */
function carShape(colour) {
  const s = new Shape();
  // columns: z, sill, belt line, roof line, half width low / belt / roof
  const R = [[-2.2, 0.36, 0.9, 0.98, 0.72, 0.74, 0.66], [-2.05, 0.28, 0.95, 1.02, 0.83, 0.82, 0.72], [-1.35, 0.24, 0.96, 1.06, 0.87, 0.85, 0.72], [-0.95, 0.24, 0.96, 1.36, 0.88, 0.86, 0.60],
    [-0.35, 0.24, 0.95, 1.45, 0.88, 0.86, 0.60], [0.25, 0.24, 0.94, 1.43, 0.88, 0.86, 0.60], [0.55, 0.24, 0.93, 1.34, 0.88, 0.86, 0.61], [1.12, 0.24, 0.92, 0.97, 0.87, 0.85, 0.74],
    [1.75, 0.26, 0.83, 0.88, 0.85, 0.82, 0.70], [2.1, 0.30, 0.72, 0.77, 0.80, 0.78, 0.64], [2.25, 0.36, 0.60, 0.66, 0.68, 0.70, 0.58]];
  s.loft(R.map(([z, a, b, t, wl, wb, wr], i) => ({ z, pts: [[wl * 0.9, a], [wl, a + 0.12], [wl + 0.015, (a + b) / 2], [wb, b], [wr + 0.03, t - 0.05], [wr * 0.8, t], [0, t + 0.02]], cap: i === 0 ? [TRIM, BODY, TAIL, BODY, BODY, BODY] : [TRIM, TRIM, LIGHT, BODY, BODY, BODY] })),
    (i, j) => {
      if (j === 0) return TRIM;
      if (j === 3 && i >= 2 && i <= 6) return GLASS;                       // side windows
      if ((i === 2 || i === 6) && j >= 4) return GLASS;                    // windscreens
      if (i === 9 && j === 2) return LIGHT; if (i === 0 && j === 2) return TAIL;
      return BODY;
    }, palette(colour));
  for (const z of [-0.95, -0.28, 0.6]) for (const k of [-1, 1]) s.tube([[k * 0.865, 0.95, z + 0.02], [k * 0.635, 1.36, z * 0.9 + 0.02]], 0.026, C(colour), 0.35, 0);
  s.box(0, 0.36, 2.2, 1.45, 0.16, 0.16, C('#1b1b1c'), 0.7); s.box(0, 0.4, -2.18, 1.45, 0.18, 0.14, C('#1b1b1c'), 0.7);
  s.box(0, 0.56, 2.262, 0.52, 0.13, 0.02, C('#e6e2d2'), 0.6); s.box(0, 0.66, -2.235, 0.52, 0.13, 0.02, C('#e6e2d2'), 0.6);
  for (const k of [-1, 1]) { s.box(k * 0.96, 0.98, 0.72, 0.18, 0.12, 0.08, C(colour)); s.box(k * 0.885, 0.78, 0.0, 0.02, 0.025, 0.16, STEEL, 0.3, 0.7); s.box(k * 0.885, 0.78, -0.75, 0.02, 0.025, 0.16, STEEL, 0.3, 0.7); }
  // door gaps, door handles, window trim, grille and wipers
  const gap = C('#0c0c0d'), chrome = C('#a9adb2');
  for (const k of [-1, 1]) {
    for (const z of [0.78, -0.16, -1.02]) s.box(k * 0.881, 0.66, z, 0.012, 0.56, 0.016, gap, 0.9);
    s.box(k * 0.875, 0.955, -0.15, 0.03, 0.022, 1.9, chrome, 0.2, 0.8);
    s.box(k * 0.887, 0.5, -0.1, 0.02, 0.05, 2.3, gap, 0.7);
  }
  for (let i = 0; i < 4; i++) s.box(0, 0.64 + i * 0.035, 2.235 - i * 0.012, 0.74, 0.012, 0.03, chrome, 0.25, 0.8);
  s.box(0, 0.7, 2.215, 0.8, 0.16, 0.02, gap, 0.8);
  for (const k of [-0.3, 0.25]) s.box(k, 0.965, 1.06, 0.42, 0.014, 0.02, gap, 0.8);
  return { shape: s, wheels: [[0.76, 0.31, 1.38, 1], [-0.76, 0.31, 1.38, 1], [0.76, 0.31, -1.32, 0], [-0.76, 0.31, -1.32, 0]], wr: 0.31, ww: 0.2, hub: '#9a9c9e' };
}

/* ---------------- police car: the saloon with a blue band and a light bar ---------------- */
function policeShape() {
  const made = carShape('#e9ebee'), s = made.shape, blue = C('#123a8c');
  for (const k of [-1, 1]) { s.box(k * 0.884, 0.76, -0.1, 0.02, 0.17, 3.0, blue, 0.35); s.box(k * 0.889, 0.5, 0.0, 0.02, 0.09, 2.6, C('#d9a514'), 0.4); }
  s.box(0, 1.5, -0.1, 1.08, 0.05, 0.26, BLACK, 0.5);
  return made;
}

/* ---------------- Lagos taxi: yellow saloon with two black bands ---------------- */
function taxiShape() {
  const made = carShape('#dba20f'), s = made.shape;
  for (const k of [-1, 1]) for (const [y, h] of [[0.79, 0.055], [0.67, 0.055]]) s.box(k * 0.884, y, -0.1, 0.018, h, 3.1, BLACK, 0.4);
  s.box(0, 1.53, -0.05, 0.42, 0.13, 0.16, C('#f2ead2'), 0.4); s.box(0, 1.47, -0.05, 0.5, 0.03, 0.2, BLACK, 0.5);
  return made;
}

/* ---------------- big bus: flat front, tall windows, loaded roof ---------------- */
function busShape(colour = '#1c3f9c') {
  const s = new Shape(), body = C(colour);
  const R = [[-3.62, 0.5, 1.45, 2.5, 1.02, 1.06, 0.94], [-3.5, 0.42, 1.46, 2.66, 1.12, 1.13, 1.0], [-2.5, 0.4, 1.46, 2.72, 1.14, 1.14, 1.02], [-1.4, 0.4, 1.46, 2.74, 1.14, 1.14, 1.02], [-0.3, 0.4, 1.46, 2.74, 1.14, 1.14, 1.02],
    [0.8, 0.4, 1.46, 2.74, 1.14, 1.14, 1.02], [1.9, 0.4, 1.46, 2.73, 1.14, 1.14, 1.02], [2.9, 0.4, 1.44, 2.70, 1.14, 1.13, 1.0], [3.42, 0.42, 1.36, 2.52, 1.11, 1.1, 0.94], [3.62, 0.5, 1.22, 1.32, 1.02, 1.02, 0.96]];
  s.loft(R.map(([z, a, b, t, wl, wb, wr], i) => ({ z, pts: [[wl * 0.94, a], [wl, a + 0.14], [wl + 0.01, a + (b - a) * 0.5], [wl + 0.01, a + (b - a) * 0.66], [wb, b], [wr + 0.08, t - 0.2], [wr, t - 0.06], [wr * 0.7, t], [0, t + 0.03]], cap: i === 0 ? [TRIM, BODY, STRIPE, TAIL, GLASS, BODY, BODY, BODY] : [TRIM, LIGHT, STRIPE, BODY, BODY, BODY, BODY, BODY] })),
    (i, j) => { if (j === 0) return TRIM; if (j === 2) return STRIPE; if (j === 4 && i >= 1 && i <= 7) return GLASS; if (i === 8 && j >= 4) return GLASS; if (i === 8 && j === 1) return LIGHT; return BODY; }, { ...palette(colour), [STRIPE]: [C('#e9e4d4'), 0.4, 0] });
  for (const z of [-3.46, -2.5, -1.4, -0.3, 0.8, 1.9, 2.86]) for (const k of [-1, 1]) s.box(k * 1.11, 1.96, z, 0.05, 1.06, 0.1, body, 0.35);
  for (const k of [-1, 1]) { s.box(k * 1.12, 1.48, -0.3, 0.05, 0.05, 6.3, BLACK, 0.5); s.box(k * 1.1, 2.48, -0.3, 0.05, 0.06, 6.3, body, 0.4); s.box(k * 1.3, 1.9, 3.3, 0.16, 0.36, 0.08, BLACK); s.box(k * 1.155, 0.95, 2.3, 0.02, 1.1, 0.03, BLACK); s.box(k * 1.155, 0.95, 1.5, 0.02, 1.1, 0.03, BLACK); }
  s.box(0, 2.02, 3.545, 0.05, 1.0, 0.05, body, 0.4); s.box(0, 0.52, 3.64, 2.0, 0.22, 0.16, BLACK, 0.7); s.box(0, 0.52, -3.62, 2.0, 0.22, 0.14, BLACK, 0.7);
  for (let i = 0; i < 4; i++) s.box(0, 0.86 + i * 0.07, 3.63, 1.1, 0.025, 0.03, STEEL, 0.3, 0.7);
  for (const k of [-1, 1]) s.box(k * 0.86, 2.92, -0.8, 0.04, 0.05, 4.4, STEEL, 0.4, 0.6); for (const z of [-3, -1.9, -0.8, 0.3, 1.4]) s.box(0, 2.85, z, 1.76, 0.05, 0.05, STEEL, 0.4, 0.6);
  for (const [x, z, w, h, d, c] of [[-0.3, -2.3, 1.1, 0.42, 0.9, '#7a5535'], [0.35, -1.2, 0.8, 0.5, 0.9, '#a8281e'], [-0.3, -0.2, 0.9, 0.34, 0.8, '#d8cfb8'], [0.3, 0.8, 0.9, 0.44, 0.7, '#2f6b3a']]) s.box(x, 2.9 + h / 2, z, w, h, d, C(c), 0.9);
  return { shape: s, wheels: [[0.98, 0.43, 2.1, 1], [-0.98, 0.43, 2.1, 1], [0.98, 0.43, -2.1, 0], [-0.98, 0.43, -2.1, 0]], wr: 0.43, ww: 0.27, hub: '#c4c0b2' };
}

/* ---------------- words painted on vehicles ----------------
 * One small picture with a line for each vehicle; the parts are
 * [line, x, y, z, width, height, side: f(ront) b(ack) l(eft) r(ight)] */
const WORDS = [['NO CONDITION IS PERMANENT', '#141414', '#f4d35a'], ['OJOTA • CMS • EPE', '#f1ecdc', '#8f1510'], ['OKADA RIDE', '#f0c21c', '#111111'], ['LSD 274 KJA', '#eeeade', '#14408c'], ['EKO EXPRESS', null, '#ffffff'], ['TAXI', '#f2ead2', '#111111'], ['GOD DEY', null, '#111111'], ['AGEGE • OBALENDE', '#111111', '#ffd23a']];
const DECALS = {
  danfo: [[0, 0, 1.0, -2.37, 1.3, 0.2, 'b'], [1, 0, 2.17, 1.72, 1.1, 0.2, 'f'], [3, 0, 0.68, 2.36, 0.5, 0.13, 'f'], [3, 0, 0.68, -2.375, 0.5, 0.13, 'b'], [6, 0.945, 0.98, -0.9, 0.9, 0.17, 'r'], [6, -0.945, 0.98, -0.9, 0.9, 0.17, 'l']],
  bus: [[4, 1.165, 1.27, -0.9, 2.6, 0.26, 'r'], [4, -1.165, 1.27, -0.9, 2.6, 0.26, 'l'], [7, 0, 2.47, 3.6, 1.5, 0.22, 'f'], [3, 0, 0.72, 3.67, 0.55, 0.15, 'f'], [4, 0, 1.24, -3.7, 1.5, 0.24, 'b'], [3, 0, 0.72, -3.7, 0.55, 0.15, 'b']],
  okada: [[2, 0, 0.7, -0.885, 0.3, 0.13, 'b']], keke: [[6, 0, 1.1, -1.285, 0.7, 0.16, 'b'], [3, 0, 0.5, -1.305, 0.4, 0.12, 'b']],
  taxi: [[5, 0, 1.53, 0.035, 0.38, 0.11, 'f'], [5, 0, 1.53, -0.135, 0.38, 0.11, 'b'], [3, 0, 0.56, 2.276, 0.5, 0.13, 'f'], [3, 0, 0.66, -2.25, 0.5, 0.13, 'b']],
  car: [[3, 0, 0.56, 2.276, 0.5, 0.13, 'f'], [3, 0, 0.66, -2.25, 0.5, 0.13, 'b']],
};
const decalGeo = {};
let decalMat = null;
function decals(type) {
  if (!DECALS[type]) return null;
  if (!decalMat) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 512;
    WORDS.forEach(([t, bg, ink], i) => { if (bg) { g.fillStyle = bg; g.fillRect(0, i * 64, 512, 64); } g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 44px "Arial Black", Arial, sans-serif'; g.fillText(t, 256, i * 64 + 34, 490); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    decalMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  }
  if (!decalGeo[type]) {
    const p = [], n = [], uv = [], idx = [];
    for (const [line, x, y, z, w, h, side] of DECALS[type]) {
      const dir = { f: [1, 0, 0, 1], b: [-1, 0, 0, -1], r: [0, -1, 1, 0], l: [0, 1, -1, 0] }[side], i = p.length / 3, v1 = 1 - line / 8 - 0.004, v0 = 1 - (line + 1) / 8 + 0.004;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + (dir[0] * a * w) / 2, y + (c * h) / 2, z + (dir[1] * a * w) / 2); n.push(dir[2], 0, dir[3]); uv.push(a > 0 ? 0.99 : 0.01, c > 0 ? v1 : v0); }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const g = (decalGeo[type] = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  }
  return new THREE.Mesh(decalGeo[type], decalMat);
}

/* ---------------- danfo: yellow bus with two black stripes ---------------- */
function danfoShape(colour = '#e2a512') {
  const s = new Shape();
  const R = [[-2.3, 0.42, 1.12, 1.9, 0.80, 0.84, 0.70], [-2.2, 0.34, 1.14, 2.05, 0.90, 0.91, 0.78], [-1.5, 0.32, 1.14, 2.11, 0.92, 0.92, 0.80], [-0.75, 0.32, 1.14, 2.13, 0.92, 0.92, 0.80], [0.05, 0.32, 1.14, 2.13, 0.92, 0.92, 0.80],
    [0.8, 0.32, 1.14, 2.12, 0.92, 0.92, 0.80], [1.5, 0.32, 1.13, 2.05, 0.92, 0.91, 0.78], [1.98, 0.34, 1.10, 1.52, 0.90, 0.89, 0.80], [2.2, 0.38, 1.02, 1.16, 0.86, 0.85, 0.78], [2.34, 0.46, 0.88, 0.98, 0.76, 0.76, 0.70]];
  s.loft(R.map(([z, a, b, t, wl, wb, wr], i) => ({ z, pts: [[wl * 0.92, a], [wl, a + 0.13], [wl + 0.01, a + (b - a) * 0.42], [wl + 0.012, a + (b - a) * 0.58], [wb, b], [wr + 0.075, t - 0.16], [wr, t - 0.05], [wr * 0.7, t], [0, t + 0.03]], cap: i === 0 ? [TRIM, BODY, STRIPE, TAIL, GLASS, BODY, BODY, BODY] : [TRIM, TRIM, LIGHT, LIGHT, BODY, BODY, BODY, BODY] })),
    (i, j) => {
      if (j === 0) return TRIM; if (j === 2) return STRIPE;
      if (j === 4 && i >= 1 && i <= 6) return GLASS;
      if (i === 6 && j >= 4) return GLASS; if (i === 7 && j >= 4) return BODY;
      if (j === 3 && i >= 1 && i <= 7) return i % 9 === 99 ? STRIPE : BODY;
      if (i === 8 && (j === 1 || j === 3)) return LIGHT; return BODY;
    }, palette(colour));
  for (const z of [-2.18, -1.5, -0.75, 0.05, 0.8, 1.48]) for (const k of [-1, 1]) s.box(k * 0.905, 1.55, z, 0.05, 0.86, 0.1, C(colour), 0.35);
  for (const k of [-1, 1]) { s.box(k * 0.905, 1.16, -0.35, 0.05, 0.05, 3.7, BLACK, 0.5); s.box(k * 0.94, 0.62, 0.05, 0.02, 0.9, 0.025, BLACK); s.box(k * 0.94, 0.62, 0.8, 0.02, 0.9, 0.025, BLACK); s.box(k * 1.04, 1.32, 1.72, 0.14, 0.26, 0.06, BLACK); }
  s.box(0, 0.44, 2.3, 1.6, 0.17, 0.16, BLACK, 0.7); s.box(0, 0.44, -2.3, 1.6, 0.17, 0.14, BLACK, 0.7);
  s.box(0, 0.68, 2.345, 0.52, 0.13, 0.02, C('#e6e2d2')); s.box(0, 2.24, -0.4, 1.35, 0.03, 2.6, STEEL, 0.5, 0.5);
  for (const z of [-1.5, -0.5, 0.6]) s.box(0, 2.19, z, 1.3, 0.1, 0.04, STEEL, 0.5, 0.5);
  s.box(0.2, 2.38, -0.9, 0.9, 0.26, 0.8, C('#6d4a2f'), 0.9); s.box(-0.25, 2.34, 0.0, 0.6, 0.2, 0.6, C('#25567d'), 0.9);
  return { shape: s, wheels: [[0.8, 0.33, 1.42, 1], [-0.8, 0.33, 1.42, 1], [0.8, 0.33, -1.42, 0], [-0.8, 0.33, -1.42, 0]], wr: 0.33, ww: 0.22, hub: '#b8b4a6' };
}

/* ---------------- keke napep: three wheels, cloth roof, open sides ---------------- */
function kekeShape(colour = '#e3b012') {
  const s = new Shape(), col = palette(colour);
  // nose and floor
  s.loft([[-1.28, 0.34, 0.66, 0.60], [-1.2, 0.28, 0.82, 0.66], [-0.35, 0.28, 0.86, 0.67], [-0.3, 0.28, 0.42, 0.67], [0.55, 0.28, 0.42, 0.62], [0.62, 0.28, 0.98, 0.58], [0.95, 0.30, 0.98, 0.42], [1.2, 0.40, 0.84, 0.24], [1.28, 0.50, 0.72, 0.12]].map(([z, a, t, w], i) => ({ z, pts: [[w * 0.9, a], [w, a + 0.08], [w, a + (t - a) * 0.6], [w * 0.94, t - 0.03], [0, t]], cap: i === 0 ? [TRIM, BODY, TAIL, BODY] : [BODY, LIGHT, LIGHT, BODY] })),
    (i, j) => (j === 0 ? TRIM : j === 1 && (i === 1 || i === 2) ? STRIPE : BODY), col);
  // cloth roof and back
  s.loft([[-1.26, 0.84, 1.52, 0.60], [-1.16, 0.84, 1.74, 0.64], [-0.4, 1.42, 1.82, 0.66], [0.45, 1.5, 1.81, 0.62], [0.78, 1.5, 1.72, 0.55]].map(([z, a, t, w], i) => ({ z, pts: [[w, a], [w, a + (t - a) * 0.6], [w * 0.9, t - 0.05], [0, t]], cap: i === 0 ? [CLOTH, CLOTH, CLOTH] : [CLOTH, BODY, CLOTH] })), (i, j) => (j === 1 && i > 1 ? BODY : CLOTH), col);
  for (const k of [-1, 1]) { s.tube([[k * 0.56, 0.95, 0.66], [k * 0.55, 1.35, 0.72], [k * 0.53, 1.6, 0.74]], 0.024, BLACK); s.tube([[k * 0.65, 0.8, -0.38], [k * 0.65, 1.48, -0.38]], 0.022, BLACK); s.box(k * 0.72, 1.22, 0.74, 0.16, 0.11, 0.04, BLACK, 0.3); }
  s.quad(new V3(-0.53, 0.98, 0.69), new V3(0.53, 0.98, 0.69), new V3(0.51, 1.55, 0.77), new V3(-0.51, 1.55, 0.77), C('#3a4a50'), 0.06, 0.2);
  s.box(0, 0.58, -0.68, 1.16, 0.16, 0.5, C('#5a1d1d'), 0.8); s.box(0, 0.9, -0.96, 1.16, 0.5, 0.12, C('#5a1d1d'), 0.8);
  s.box(0, 0.58, 0.14, 0.5, 0.12, 0.42, C('#1c1c1e'), 0.8); s.tube([[-0.34, 1.0, 0.52], [0, 0.95, 0.6], [0.34, 1.0, 0.52]], 0.018, BLACK); s.box(0, 0.5, 1.36, 0.22, 0.05, 0.34, BLACK, 0.7);
  return { shape: s, wheels: [[0, 0.24, 1.12, 1], [0.56, 0.24, -0.8, 0], [-0.56, 0.24, -0.8, 0]], wr: 0.24, ww: 0.13, hub: '#c8c4b8' };
}

/* ---------------- okada ---------------- */
function okadaShape(colour = '#a3201a') {
  const s = new Shape(), M = (x, y, z, rx = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new V3(sx, sy, sz));
  const ball = new THREE.SphereGeometry(1, 14, 10);
  s.add(ball, M(0, 0.79, 0.24, 0.14, 0.15, 0.125, 0.27), C(colour), 0.22, 0.1);               // tank
  s.add(ball, M(0, 0.77, -0.32, -0.06, 0.135, 0.065, 0.46), C('#141416'), 0.75);               // seat
  s.add(ball, M(0, 0.66, -0.62, 0.3, 0.09, 0.10, 0.25), C(colour), 0.25);
  s.box(0, 0.44, 0.1, 0.2, 0.26, 0.28, C('#57595c'), 0.45, 0.7); for (let i = 0; i < 5; i++) s.box(0, 0.5 + i * 0.03, 0.18, 0.24, 0.01, 0.2, STEEL, 0.4, 0.7);
  for (const k of [-1, 1]) {
    s.tube([[k * 0.085, 0.3, 0.66], [k * 0.085, 0.62, 0.53], [k * 0.08, 0.92, 0.42]], 0.021, STEEL); s.tube([[k * 0.1, 0.3, -0.62], [k * 0.1, 0.42, -0.15], [k * 0.09, 0.66, 0.34]], 0.019, BLACK, 0.5, 0.3);
    s.tube([[k * 0.1, 0.3, -0.62], [k * 0.11, 0.68, -0.5]], 0.024, STEEL); s.tube([[0, 0.95, 0.38], [k * 0.2, 1.03, 0.32], [k * 0.36, 0.99, 0.2]], 0.014, STEEL); s.box(k * 0.36, 0.99, 0.19, 0.11, 0.035, 0.035, BLACK, 0.8);
    s.tube([[k * 0.2, 1.02, 0.34], [k * 0.28, 1.2, 0.36]], 0.007, BLACK); s.add(ball, M(k * 0.29, 1.22, 0.36, 0, 0.06, 0.045, 0.012), BLACK, 0.2, 0.3); s.box(k * 0.17, 0.3, 0.02, 0.14, 0.03, 0.05, BLACK);
  }
  s.tube([[0.12, 0.4, 0.2], [0.14, 0.24, 0.0], [0.14, 0.27, -0.4], [0.15, 0.36, -0.82]], 0.034, STEEL, 0.25, 0.85);
  s.add(ball, M(0, 0.9, 0.55, 0, 0.1, 0.1, 0.08), C('#dfe6e6'), 0.1, 0.3); s.box(0, 0.76, -0.84, 0.13, 0.07, 0.05, C('#8a1512')); s.box(0, 0.62, 0.68, 0.11, 0.02, 0.36, C(colour), 0.3);
  return { shape: s, wheels: [[0, 0.3, 0.66, 1], [0, 0.3, -0.62, 0]], wr: 0.3, ww: 0.1, hub: '#3a3a3c' };
}

const MAKE = { taxi: taxiShape, bus: busShape, police: policeShape, car: carShape, danfo: danfoShape, keke: kekeShape, okada: okadaShape };
const cache = {};

/* A parked vehicle is drawn as one piece, wheels included, so a full car park stays cheap. */
function parkedShape(made) {
  const s = new Shape(), add = (g, mtx) => { const a = g.attributes, v = new V3(), i0 = s.p.length / 3; for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(mtx); s.p.push(v.x, v.y, v.z); s.n.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); s.c.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); s.m.push(a.surf.getX(i), a.surf.getY(i)); } for (const i of g.index.array) s.idx.push(i0 + i); };
  add(made.geo, new THREE.Matrix4());
  for (const [x, y, z] of made.wheels) add(wheelGeometry(made.wr, made.ww, made.hub), new THREE.Matrix4().makeTranslation(x, y, z));
  return s.geometry();
}

export const BUS_COLOURS = ['#1c3f9c', '#1c3f9c', '#c4511a', '#1d6a4a', '#a11d18'];
export const CAR_COLOURS = ['#b9bcc0', '#1b1c1f', '#7a1a1a', '#244a72', '#e9e7df', '#3f5a46', '#8a7a5a'];

/**
 * A vehicle in the world. Movement is done by game.js;
 * this class owns the model, wheels, lean and bounce.
 */
export class Vehicle {
  constructor(type, colour) {
    this.type = type;
    this.spec = TYPES[type];
    const key = type + (colour ?? '');
    const made = (cache[key] ??= (() => { const d = MAKE[type](colour); return { ...d, geo: d.shape.geometry() }; })());

    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const mesh = new THREE.Mesh(made.geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.body.add(mesh);
    this.moving = [mesh];
    this.parked = new THREE.Mesh((made.still ??= parkedShape(made)), material);
    this.parked.castShadow = this.parked.receiveShadow = true;
    this.parked.visible = false;
    this.body.add(this.parked);
    const words = decals(type); if (words) this.body.add(words);

    this.wheels = made.wheels.map(([x, y, z, front]) => {
      const pivot = new THREE.Group(), w = new THREE.Mesh(wheelGeometry(made.wr, made.ww, made.hub), material);
      w.castShadow = true;
      pivot.position.set(x, y, z);
      pivot.add(w);
      (type === 'okada' ? this.body : this.group).add(pivot);
      this.moving.push(pivot);
      return { pivot, w, front };
    });
    this.wr = made.wr;

    if (type === 'police') {
      const lamp = (x, colour) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: colour })); m.position.set(x, 1.58, -0.1); this.body.add(m); return m; };
      this.lamps = [lamp(0.28, '#ff2a1a'), lamp(-0.28, '#1a50ff')];
    }

    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.speed = 0; this.steer = 0; this.side = 0; this.health = 100; this.spin = 0;
    this.driver = null; this.riders = [];
  }

  get seatPoint() { return this.spec.seat; }

  shade(on) { if (on !== this.shaded) { this.shaded = on; this.group.traverse((m) => { if (m.isMesh && m.material === material) m.castShadow = on; }); } }

  /** Puts the model where the numbers say it is. */
  sync(dt) {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.yaw;
    const still = !this.driver && this.speed === 0 && Math.abs(this.steer) < 0.05;
    if (still !== this.parked.visible) { this.parked.visible = still; for (const m of this.moving) m.visible = !still; }
    this.spin += (this.speed * dt) / this.wr;
    for (const { pivot, w, front } of this.wheels) { w.rotation.x = this.spin; if (front) pivot.rotation.y = this.steer * 0.55; }

    const sp = Math.min(1, Math.abs(this.speed) / 12), lean = this.type === 'okada' ? -this.steer * sp * 0.55 : this.steer * sp * 0.06;
    this.body.rotation.z += (lean + Math.sin(this.spin * 0.7) * 0.006 * sp - this.body.rotation.z) * Math.min(1, dt * 8);
    const pitch = ((this.lastSpeed ?? this.speed) - this.speed) / Math.max(dt, 0.001) * 0.0035;
    this.body.rotation.x += (THREE.MathUtils.clamp(pitch, -0.05, 0.05) - this.body.rotation.x) * Math.min(1, dt * 6);
    this.body.position.y = Math.sin(this.spin * 1.3) * 0.008 * sp + (this.driver ? Math.sin(performance.now() * 0.06) * 0.0025 : 0);
    if (this.type === 'okada' && !this.driver) this.body.rotation.z = 0.14;
    this.lastSpeed = this.speed;
    if (this.lamps) {
      // red and blue take turns; brighter than white so they glow in the finished picture
      const on = this.siren ? Math.floor(performance.now() / 130) % 4 : -1;
      this.lamps[0].material.color.setRGB(on < 2 && on >= 0 ? 7 : 0.25, 0.03, 0.02);
      this.lamps[1].material.color.setRGB(0.02, on >= 2 ? 0.5 : 0.03, on >= 2 ? 8 : 0.3);
    }
  }
}
