/**
 * street-life.js
 * ------------------------------------------------------------------
 * Everything that makes the street look busy and lived-in:
 *   - adverts, posters, awnings, roof billboards and phone masts
 *   - roadside stalls with real heaps of fruit
 *   - the waterfront: sea wall, jetties, wooden boats, bus park
 *   - far hills, towers and the long bridge on the horizon
 *
 * world.js calls these while it builds. `k` is its box of tools.
 */
import * as THREE from 'three';
import { boardUV, posterUV, bannerUV, frontUV } from './ads.js';

const C = (h) => new THREE.Color(h);
const WOOD = C('#6e4c30'), WHITE = C('#ffffff'), DARK = C('#1d1c1b'), STEEL = C('#8d9093'), ROPE = C('#b09a74');
const ONES = [1, 1, 1, 1];
const FULL = [[0, 0], [1, 0], [1, 1], [0, 1]];

/* A separate list of random numbers, so changes here never move the houses. */
let seed = 7781;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const between = (a, b) => a + (b - a) * rnd();
const pick = (a) => a[Math.floor(rnd() * a.length)];

export const SHORE = 75;                 // x where the land ends
export const JETTIES = [[-27, 4], [21, 3.4]]; // z and width of each jetty
export const JETTY_END = 94;

export function streetLife(k) {
  const { b, place, prop, umbrella, quality } = k;
  const spots = []; // where people stand: { x, y, z, yaw, move, ... }
  const fruitGeo = new THREE.SphereGeometry(1, 7, 5), melonGeo = new THREE.SphereGeometry(1, 9, 6), bottleGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.24, 6);
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1);

  /** A straight pole or rope from one point to another. */
  function beam(a, c, r, col, mat = 'paint') {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...c), d = B.clone().sub(A), l = d.length();
    b.geometry(mat, beamGeo, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r, l, r)), col);
  }
  /** A flat picture you can see from both sides. p0 and p1 are [x, z]. */
  const sheet = (mat, p0, p1, y, h, uv, col = WHITE) => b.quad(mat, [p0[0], y, p0[1]], [p1[0], y, p1[1]], [p1[0], y + h, p1[1]], [p0[0], y + h, p0[1]], uv, col);

  /* ================================================================
   * Fruit, one by one
   * ================================================================ */
  const FRUIT = {
    tomato: ['#c81a0e', 0.042], pepper: ['#d83208', 0.036], orange: ['#d98310', 0.046], lime: ['#5d8f1c', 0.044], mango: ['#c9931a', 0.055],
    onion: ['#7a2440', 0.044], potato: ['#8a5a34', 0.05], garden: ['#e5dcae', 0.04],
  };
  const KINDS = Object.keys(FRUIT);

  /** A neat pyramid of fruit, w metres by d metres at the bottom. */
  function pyramid(x, y, z, w, d, kind = pick(KINDS)) {
    const [hex, r] = FRUIT[kind], gap = r * 1.9 * (quality.low ? 1.35 : 1), R = quality.low ? r * 1.3 : r, long = kind === 'pepper' || kind === 'mango' ? 1.35 : 1;
    for (let layer = 0; layer < 3; layer++) {
      const nx = Math.floor(w / gap) - layer, nz = Math.floor(d / gap) - layer;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        if (layer && i > 0 && i < nx - 1 && j > 0 && j < nz - 1 && layer < 2) continue; // hidden inside
        const c = C(hex).multiplyScalar(between(0.75, 1.25)); c.g *= between(0.85, 1.3);
        b.geometry('fruit', fruitGeo, place(x + (i - (nx - 1) / 2) * gap + between(-0.008, 0.008), y + R * 0.9 + layer * gap * 0.74, z + (j - (nz - 1) / 2) * gap + between(-0.008, 0.008), R * long, R, R, rnd() * 3), c);
      }
    }
  }
  function melons(x, y, z, n = 5) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? 0.24 : 0, s = between(0.13, 0.17); b.geometry('fruit', melonGeo, place(x + Math.cos(a) * r, y + s * (i === 0 ? 1.9 : 0.95), z + Math.sin(a) * r, s * 1.2, s, s, rnd() * 3), C(pick(['#1e4d1a', '#2b6422', '#3c7a2c']))); } }
  function plantain(x, y, z, n = 3) { for (let i = 0; i < n; i++) prop('bananas', x + between(-0.12, 0.12), y + i * 0.05, z + between(-0.1, 0.1), rnd() * 6, between(1.3, 1.6), C(pick(['#ffffff', '#ffffff', '#b8e070']))); }
  function water(x, y, z, nx = 4, nz = 3) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { b.geometry('fruit', bottleGeo, place(x + i * 0.075, y + 0.12, z + j * 0.075), C('#4f9fd6')); b.geometry('fruit', bottleGeo, place(x + i * 0.075, y + 0.26, z + j * 0.075, 0.45, 0.22, 0.45), C('#1450a8')); }
  }

  /** A roadside stall with a painted board. face: the way customers look at it, in radians. */
  const BRIGHT = [['#c8180f', '#c8180f', '#c8180f', '#f2ead6'], ['#1b57a6', '#f2c41f', '#c8281c', '#15803d'], ['#15803d', '#f2ead6'], ['#e0701a', '#1f4f8a'], ['#c8180f', '#a8120b'], ['#f2c41f', '#15803d', '#1b57a6', '#c8281c']];
  function stand(x, z, turn, { y = 0, shade = true, seller = null, buyers = 1, long = 1.9 } = {}) {
    const deep = 0.9, [w, d] = turn ? [deep, long] : [long, deep];
    b.box('paint', x, y + 0.72, z, w, 0.06, d, WOOD); b.solid(x, y, z, w, 0.8, d, 'stall');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', x + sx * (w / 2 - 0.05), y, z + sz * (d / 2 - 0.05), 0.06, 0.72, 0.06, WOOD, { skip: 'tb' });
    // painted boards round the front and sides
    const f = Math.floor(rnd() * 4), hx = w / 2 + 0.012, hz = d / 2 + 0.012, y0 = y + 0.1;
    sheet('ads', [x - hx, z + hz], [x + hx, z + hz], y0, 0.62, turn ? [[0.5, 0], [0.5, 0], [0.5, 0], [0.5, 0]] : frontUV(f)); sheet('ads', [x + hx, z - hz], [x - hx, z - hz], y0, 0.62, turn ? [[0.5, 0], [0.5, 0], [0.5, 0], [0.5, 0]] : frontUV(f));
    sheet('ads', [x + hx, z + hz], [x + hx, z - hz], y0, 0.62, turn ? frontUV(f) : [[0.5, 0], [0.5, 0], [0.5, 0], [0.5, 0]]); sheet('ads', [x - hx, z - hz], [x - hx, z + hz], y0, 0.62, turn ? frontUV(f) : [[0.5, 0], [0.5, 0], [0.5, 0], [0.5, 0]]);
    goods(x, y + 0.78, z, w, d);
    if (shade) umbrella(x, z, between(1.5, 1.75), pick(BRIGHT).map(C), null, 2.45, y);
    const along = (s, out) => (turn ? [x + out, z + s] : [x + s, z + out]);
    if (rnd() < 0.8) { const [px, pz] = along(-long * 0.3, seller === 1 ? -0.8 : 0.8); prop('basket', px, y, pz, rnd() * 6, 1.8); pyramid(px, y + 0.2, pz, 0.42, 0.36); }
    if (rnd() < 0.6) { const [px, pz] = along(long * 0.3, seller === 1 ? -0.85 : 0.85); melons(px, y, pz, 6); }
    if (seller !== null) {
      const [sx, sz] = along(between(-0.4, 0.4), seller * 0.85), look = Math.atan2(x - sx, z - sz);
      spots.push({ x: sx, y: y + 0, z: sz, yaw: look, body: 'female', seller: true });
      for (let i = 0; i < buyers; i++) { const [bx, bz] = along(between(-0.9, 0.9), -seller * between(0.95, 1.3)); spots.push({ x: bx, y, z: bz, yaw: Math.atan2(x - bx, z - bz) + between(-0.5, 0.5) }); }
    }
  }
  function goods(x, y, z, w, d) {
    const n = Math.max(2, Math.round(Math.max(w, d) / 0.5)), turned = d > w;
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n - 0.5) * (Math.max(w, d) - 0.08), [px, pz] = turned ? [x, z + u] : [x + u, z], r = rnd(), back = turned ? [0.2, 0] : [0, 0.2];
      if (r < 0.16) plantain(px, y, pz, 4);
      else if (r < 0.24) water(px - 0.12, y, pz - 0.1);
      else if (r < 0.34) melons(px, y, pz, 4);
      else { pyramid(px - back[0], y, pz - back[1], 0.4, 0.38); pyramid(px + back[0], y, pz + back[1], 0.4, 0.38); }
    }
  }

  /* ================================================================
   * Houses: adverts, awnings, roof boards, masts
   * ================================================================ */
  let masts = 0;
  const CLOTHS = [['#1d57b0', '#1d57b0'], ['#b5601f', '#8a4416'], ['#c8281c', '#f0e8d8'], ['#15703a', '#f0e8d8'], ['#2a63b8', '#2a63b8'], ['#e0a01a', '#1f1f1f']];

  /** Called once for every house with shops. F draws in the house's own space: +z is the street. */
  function house(F, w, d, H, n, step, { shops, main }) {
    const at = (x, y, z) => { const [a, c] = F.at(x, z); return [a, y, c]; }, front = d / 2;
    if (shops) for (let i = 0; i < n; i++) {
      const x = -w / 2 + step * (i + 0.5), half = step / 2 - 0.16;
      if (rnd() < 0.5) {
        // awning: cloth or old zinc on two poles, sagging in the middle
        const [c1, c2] = pick(CLOTHS), old = rnd() < 0.3, out = between(0.85, 1.1), y1 = 2.52, y2 = 2.34, N = old ? 2 : 8;
        for (let s = 0; s < N; s++) {
          const a = -half + (s / N) * half * 2, c = -half + ((s + 1) / N) * half * 2, sag = (t) => -0.07 * Math.sin(((t + half) / (half * 2)) * Math.PI * 3) ** 2, col = old ? C('#cbb9ac') : C(s % 2 ? c1 : c2);
          const mat = old ? 'zinc' : 'cloth', uv = old ? [[0, 0], [half / 2.2, 0], [half / 2.2, 0.7], [0, 0.7]] : FULL;
          b.quad(mat, at(x + a, y2 + sag(a), front + 0.15 + out), at(x + c, y2 + sag(c), front + 0.15 + out), at(x + c, y1, front + 0.15), at(x + a, y1, front + 0.15), uv, col, [0.8, 0.8, 1, 1]);
          if (!old) b.quad('cloth', at(x + a, y2 + sag(a) - 0.16, front + 0.15 + out), at(x + c, y2 + sag(c) - 0.16, front + 0.15 + out), at(x + c, y2 + sag(c), front + 0.15 + out), at(x + a, y2 + sag(a), front + 0.15 + out), FULL, col, [0.7, 0.7, 0.9, 0.9]);
        }
        for (const s of [-1, 1]) beam(at(x + s * (half - 0.05), 0.1, front + 0.1 + out), at(x + s * (half - 0.05), y2, front + 0.1 + out), 0.022, STEEL);
      }
      // posters pasted on door posts and shutters
      for (let p = 0; p < 3; p++) if (rnd() < 0.55) F.panel('ads', 'f', x + pick([-1, 1]) * (step / 2 - between(0.02, 0.5)), between(0.95, 1.5), front + 0.155 + p * 0.004, 0.42, 0.58, posterUV(Math.floor(rnd() * 16)), C('#e6e0d4'));
    }
    // posters in clusters on the side walls and between upstairs windows
    for (const side of ['l', 'r']) for (let p = 0; p < 7; p++) if (rnd() < 0.7) F.panel('ads', side, between(-d / 2 + 0.5, d / 2 - 0.5), between(0.9, 1.9), w / 2 + 0.05 + p * 0.004, 0.55, 0.76, posterUV(Math.floor(rnd() * 16)), C('#dcd5c8'));
    // one big board on a side wall that faces a junction
    if (H > 6) for (const side of ['l', 'r']) if (rnd() < 0.4) F.panel('ads', side, 0, H - 2.5, w / 2 + 0.16, Math.min(5.2, d - 1.6), 2.3, boardUV(Math.floor(rnd() * 4)));
    // hanging signs that stick out over the walkway
    if (H > 6) for (let i = 0; i < n; i++) if (rnd() < 0.42) {
      const x = -w / 2 + step * i + 0.25, y = between(3.5, 4.1), u = Math.floor(rnd() * 4), z0 = front + 1.3, z1 = z0 + 0.72, h = 2.3;
      const p0 = F.at(x, z0), p1 = F.at(x, z1); sheet('ads', p0, p1, y, h, bannerUV(u)); sheet('ads', p1, p0, y, h, bannerUV(u));
      beam(at(x, y + h + 0.03, front), at(x, y + h + 0.03, z1 + 0.05), 0.02, DARK); beam(at(x, y - 0.03, front + 1.1), at(x, y - 0.03, z1 + 0.05), 0.02, DARK);
    }
    // a billboard on the roof, on a steel frame
    if (main && rnd() < 0.5) {
      const bw = Math.min(w - 0.8, 6.4), y = H + 1.0, z = front - 0.7, h = bw / 2, x = 0;
      F.panel('ads', 'f', x, y, z + 0.06, bw, h, boardUV(Math.floor(rnd() * 4))); F.box('paint', x, y - 0.06, z, bw + 0.14, h + 0.12, 0.08, C('#4b4a47'), { grime: false });
      for (const s of [-0.4, 0, 0.4]) { beam(at(x + bw * s, H, z - 0.05), at(x + bw * s, y + h, z - 0.05), 0.045, STEEL); beam(at(x + bw * s, H, z - 1.3), at(x + bw * s, y + h * 0.7, z - 0.05), 0.03, STEEL); }
    } else if (rnd() < 0.22 && masts < 7) { masts++; const [a, c] = F.at(-w / 4, -d / 5); mast(a, H, c, between(9, 14)); }
    if (rnd() < 0.5) { const [a, c] = F.at(w / 2 - 0.8, d / 4); dish(a, H, c); }
    // washing hung out to dry on the roof
    if (rnd() < 0.5) {
      const z = between(-d / 4, d / 4), x0 = -w / 2 + 0.6, x1 = x0 + 3.6; beam(at(x0, H, z), at(x0, H + 1.7, z), 0.025, STEEL); beam(at(x1, H, z), at(x1, H + 1.7, z), 0.025, STEEL); beam(at(x0, H + 1.65, z), at(x1, H + 1.65, z), 0.008, DARK);
      for (let q = 0; q < 6; q++) { const a = x0 + 0.3 + q * 0.52, hgt = between(0.5, 0.95), col = C(pick(['#c8d4e6', '#b8342a', '#e8d9a8', '#2a4f86', '#f0ece2', '#3a7a4a'])); b.quad('paint', at(a, H + 1.64 - hgt, z + between(-0.08, 0.08)), at(a + 0.42, H + 1.64 - hgt, z + between(-0.08, 0.08)), at(a + 0.42, H + 1.64, z), at(a, H + 1.64, z), FULL, col); }
    }
  }
  function mast(x, y, z, h) {
    // three legs, rungs and crossing bars, painted red and white
    const legs = [0, 1, 2].map((i) => { const a = i * 2.094; return [Math.cos(a), Math.sin(a)]; }), N = Math.round(h / 1.5), R = (t) => 0.62 - t * 0.42;
    for (let s = 0; s < N; s++) {
      const t0 = s / N, t1 = (s + 1) / N, col = C(Math.floor(s / 2) % 2 ? '#e8e4dc' : '#b5241a');
      legs.forEach(([a, c], i) => { const [e, f] = legs[(i + 1) % 3], p = (t, q, v) => [x + q * R(t), y + t * h, z + v * R(t)]; beam(p(t0, a, c), p(t1, a, c), 0.035, col); beam(p(t0, a, c), p(t1, e, f), 0.016, col); beam(p(t1, a, c), p(t1, e, f), 0.016, col); });
    }
    for (let i = 0; i < 5; i++) { const a = i * 1.256; b.box('paint', x + Math.cos(a) * 0.5, y + h - between(0.6, 2.4), z + Math.sin(a) * 0.5, 0.22, 1.3, 0.22, C('#e4e4e0'), { grime: false }); }
    b.solid(x, y, z, 0.9, 3, 0.9);
  }
  const dishGeo = new THREE.SphereGeometry(0.5, 12, 4, 0, Math.PI * 2, 0, 0.85);
  function dish(x, y, z) { beam([x, y, z], [x, y + 0.7, z], 0.03, STEEL); b.geometry('paint', dishGeo, place(x, y + 0.55, z, 1, 0.8, 1, rnd() * 6, 2.3), C('#c9cac6')); }

  /* ================================================================
   * Along the roads
   * ================================================================ */
  function roadside() {
    // stalls at the edge of the main road, and on the cross street
    for (const s of [-1, 1]) for (const z of [-49, -43.5, -38, -17.5, -14, 17, 22.5, 34, 39.5, 46]) { if (rnd() < 0.2) continue; stand(s * 6.35, z + between(-0.6, 0.6), 1, { seller: s, buyers: 1 + Math.floor(rnd() * 2) }); }
    for (const x of [-46, -39, -25, -18, 17, 24, 38, 45]) { const s = pick([-1, 1]); stand(x + between(-0.8, 0.8), s * 5.35, 0, { seller: s, buyers: 1 + Math.floor(rnd() * 2) }); }
    // flattened cartons, paper and nylon on the road
    for (let i = 0; i < 150; i++) {
      const along = between(-58, 58), off = between(-7, 7), [x, z] = rnd() < 0.6 ? [off, along] : [along, off * 0.8], a = rnd() * 3, s = between(0.06, 0.26), q = (u, v) => [x + (Math.cos(a) * u - Math.sin(a) * v) * s, 0.024 + rnd() * 0.02, z + (Math.sin(a) * u + Math.cos(a) * v) * s];
      b.quad('paint', q(-1, 0.7), q(1, 0.7), q(1, -0.7), q(-1, -0.7), FULL, C(pick(['#8f897c', '#7d7668', '#6e5335', '#33506e', '#6f2a24', '#a09a8c', '#141414', '#1c1a18'])), ONES, [0, 1, 0]);
    }
    // people gathered outside shops and at the corners
    for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const z = between(12, 53) * pick([-1, 1]), x = s * between(8.1, 9.6), n = rnd() < 0.5 ? 2 : 1; for (let j = 0; j < n; j++) spots.push({ x: x + j * 0.35, y: 0.16, z: z + j * 0.85, yaw: n === 2 ? (j ? Math.PI : 0) + between(-0.4, 0.4) : rnd() * 6.3, move: n === 2 ? 'talk' : 'idle' }); }
    for (let i = 0; i < 14; i++) { const x = between(13, 52) * pick([-1, 1]), s = pick([-1, 1]); spots.push({ x, y: 0.16, z: s * between(6.9, 7.8), yaw: rnd() * 6.3 }); }
  }

  /* ================================================================
   * The waterfront, east of the last road
   * ================================================================ */
  function boat(into, x, z, yaw, len, wide, cols) {
    // a planked wooden hull: ribs from back to front, joined with painted boards
    const N = 9, cs = Math.cos(yaw), sn = Math.sin(yaw), W = (u, y, v) => [x + u * cs + v * sn, y, z - u * sn + v * cs], rib = [];
    for (let i = 0; i <= N; i++) { const t = (i / N) * 2 - 1, e = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6)), rise = 0.55 * Math.abs(t) ** 3; rib.push({ v: (t * len) / 2, w: (wide / 2) * e, low: -0.95 + rise * 0.5, top: -0.05 + rise }); }
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
      const a = rib[i], c = rib[i + 1];
      for (let j = 0; j < 4; j++) {
        const y = (r, q) => r.low + (r.top - r.low) * (q / 4), wd = (r, q) => r.w * (0.62 + 0.38 * Math.sqrt(q / 4)), P = [W(s * wd(a, j), y(a, j), a.v), W(s * wd(c, j), y(c, j), c.v), W(s * wd(c, j + 1), y(c, j + 1), c.v), W(s * wd(a, j + 1), y(a, j + 1), a.v)], col = C(j === 3 ? cols[0] : j === 2 ? cols[1] : '#4a3423').multiplyScalar(between(0.85, 1.08));
        into.quad('paint', ...(s > 0 ? [P[1], P[0], P[3], P[2]] : P), FULL, col);
      }
    }
    for (let i = 1; i < N; i++) { const a = rib[i], c = rib[Math.min(N, i + 1)]; into.quad('paint', W(-a.w * 0.8, -0.55, a.v), W(-c.w * 0.8, -0.55, c.v), W(c.w * 0.8, -0.55, c.v), W(a.w * 0.8, -0.55, a.v), FULL, C('#3a2a1c'), ONES, [0, 1, 0]); if (i % 2) into.box('paint', ...((q) => [q[0], -0.25, q[2]])(W(0, 0, a.v)), Math.abs(cs) * a.w * 2 + 0.2, 0.05, Math.abs(sn) * a.w * 2 + 0.2, WOOD, { grime: false }); }
  }
  /* A bigger passenger boat: hull, cabin, roof and a rail. */
  function ferry(into, x, z, yaw, cols) {
    boat(into, x, z, yaw, 13, 3.6, cols); const along = Math.abs(Math.sin(yaw)) > 0.5, S = (a, c) => (along ? [c, a] : [a, c]);
    const [sx, sz] = S(2.7, 7.4); into.box('paint', x, -0.1, z, sx, 0.9, sz, C(cols[1]), { grime: false }); into.box('paint', x, 0.8, z, sx * 0.97, 0.75, sz * 0.97, C('#1a2226'), { grime: false }); into.box('paint', x, 1.55, z, sx * 1.08, 0.14, sz * 1.06, C(cols[0]), { grime: false });
    for (let i = -3; i <= 3; i++) { const [px, pz] = S(0, i * 1.18), [qx, qz] = S(2.74, 0.12); into.box('paint', x + px, 0.8, z + pz, qx, 0.75, qz, C(cols[1]), { grime: false }); }
    for (let i = 0; i < 6; i++) { const [px, pz] = S(between(-1, 1), between(-3, 3)); into.box('paint', x + px, 1.69, z + pz, between(0.5, 0.9), between(0.3, 0.7), between(0.5, 0.9), C(pick(['#6d4a2f', '#25567d', '#8a8478', '#a8281e'])), { grime: false }); }
  }

  function waterfront(boats) {
    const X = SHORE;
    // sea wall with gaps for the jetties, and an invisible fence so nobody falls in
    const gaps = JETTIES.map(([z, w]) => [z - w / 2, z + w / 2]), cuts = [-90, ...gaps.flat(), 90];
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], e = cuts[i + 1]; b.box('concrete', X - 0.2, 0, (a + e) / 2, 0.45, 0.62, e - a, C('#b8b2a4'), { tile: 3 }); b.solid(X - 0.2, 0, (a + e) / 2, 0.45, 0.62, e - a); b.solid(X + 0.15, 0.62, (a + e) / 2, 0.1, 9, e - a, 'edge');
      b.box('concrete', X + 0.1, -1.6, (a + e) / 2, 0.3, 1.6, e - a, C('#7d776b'), { tile: 3, grime: false });
    }
    for (const [z, w] of JETTIES) {
      const len = JETTY_END - X;
      for (let x = X - 0.4; x < JETTY_END; x += 0.34) b.box('paint', x + 0.15, 0, z, 0.3, 0.07, w + between(-0.1, 0.1), C(pick(['#6e5844', '#7d6650', '#5c4938', '#86705a'])), { grime: false });
      b.box('paint', X + len / 2, -0.2, z, len, 0.2, w - 0.3, C('#2a2119'), { grime: false }); b.solid(X + len / 2, -0.2, z, len, 0.27, w);
      for (const s of [-1, 1]) { b.solid(X + len / 2, 0.07, z + s * (w / 2 + 0.05), len, 9, 0.1, 'edge'); for (let x = X + 1; x < JETTY_END; x += 3) { b.geometry('paint', beamGeo, place(x, -0.35, z + s * (w / 2), 0.13, 2.6, 0.13), C('#40332a')); if (rnd() < 0.5) tyreBuffer(x, z + s * (w / 2 + 0.14)); } }
      b.solid(JETTY_END, 0.07, z, 0.1, 9, w, 'edge');
      for (let i = 0; i < 9; i++) { const x = between(X + 2, JETTY_END - 1), s = pick([-1, 1]); cargo(x, 0.07, z + s * (w / 2 - 0.55)); }
      for (let i = 0; i < 7; i++) spots.push({ x: between(X + 1, JETTY_END - 1), y: 0.07, z: z + between(-w / 2 + 0.6, w / 2 - 0.6), yaw: rnd() * 6.3 });
    }
    function tyreBuffer(x, z) { prop('tyre', x, -0.15, z, 0, 1.1, WHITE); }
    function cargo(x, y, z) { const q = rnd(); if (q < 0.4) { prop('woodbox', x, y, z, rnd() * 6, 1.3); if (rnd() < 0.5) prop('woodbox', x, y + 0.55, z, rnd() * 6, 1.1); } else if (q < 0.6) { prop('basket', x, y, z, rnd() * 6, 2); pyramid(x, y + 0.2, z, 0.5, 0.42, 'potato'); } else if (q < 0.8) prop(pick(['drumBlue', 'drumRed']), x, y, z, rnd() * 6); else { prop('carton', x, y, z, rnd() * 6, 1.4); prop('jerrycan', x + 0.4, y, z, rnd() * 6, 1.2); } }

    // boats tied along the wall and the jetties
    const PAINT = [['#1b5fa8', '#d9b12a'], ['#b5241a', '#e9e2d0'], ['#15703a', '#e0a01a'], ['#e9e2d0', '#1b5fa8'], ['#c8641a', '#1f4f8a'], ['#2a7a86', '#b5241a']];
    for (const [jz, w] of JETTIES) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = X + 4 + i * 5.4; if (i === 1 && s > 0) ferry(boats, x + 2, jz + s * (w / 2 + 2.3), Math.PI / 2, pick(PAINT)); else if (!(i === 2 && s > 0)) { const n = i === 0 ? 2 : 1; for (let q = 0; q < n; q++) boat(boats, x + between(-0.5, 0.5), jz + s * (w / 2 + 1 + q * 1.9), Math.PI / 2 + between(-0.05, 0.05), between(6, 8.5), between(1.3, 1.7), pick(PAINT)); } }
    for (let i = 0; i < 22; i++) { const z = between(-84, 84); if (JETTIES.some(([jz]) => Math.abs(z - jz) < 10)) continue; boat(boats, X + between(1.6, 3), z, between(-0.25, 0.25), between(6, 8), between(1.3, 1.7), pick(PAINT)); }
    for (let i = 0; i < 16; i++) boat(boats, between(104, 190), between(-120, 120), rnd() * 6, between(6, 9), 1.6, pick(PAINT));
    ferry(boats, 118, -52, 0.02, PAINT[3]); ferry(boats, 142, 44, Math.PI / 2, PAINT[0]);

    // stalls under umbrellas along the wall
    for (let z = -56; z <= 56; z += 6.2) { if (Math.abs(z) < 7 || JETTIES.some(([jz]) => Math.abs(z - jz) < 4.2)) continue; stand(X - 1.9, z + between(-0.7, 0.7), 1, { seller: 1, buyers: 1 + Math.floor(rnd() * 2) }); }
    for (const z of [-60, -40, -10, 9, 36, 60]) k.palm(X - 1.2, z, between(7, 10));
    for (let i = 0; i < 16; i++) spots.push({ x: between(65.4, 72), y: 0, z: between(-56, 56), yaw: rnd() * 6.3 });
  }

  /* ================================================================
   * What you see on the horizon
   * ================================================================ */
  function horizon() {
    const W = 4096, H = 256, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
    // red = how much of the haze covers this layer. 1 is furthest.
    const layer = (haze, draw) => { const v = Math.round(haze * 255); g.fillStyle = g.strokeStyle = `rgb(${v},${v},${v})`; draw(); };
    const ridge = (base, tall, rough, s) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 4) { const a = (x / W) * Math.PI * 2; g.lineTo(x, H - base - tall * (0.5 + 0.5 * Math.sin(a * 3 + s)) * (0.6 + 0.4 * Math.sin(a * 7 + s * 2)) - rough * (Math.sin(a * 61 + s) + Math.sin(a * 137) * 0.6)); } g.lineTo(W, H); g.fill(); };
    layer(0.80, () => ridge(40, 96, 1.5, 1.2));
    layer(0.66, () => ridge(22, 52, 2.2, 3.4));
    layer(0.56, () => { for (let i = 0; i < 420; i++) { const x = rnd() * W, tall = rnd() < 0.08 ? between(38, 66) : between(6, 26), wide = between(5, 15); g.fillRect(x, H - 18 - tall, wide, tall + 20); if (rnd() < 0.3) g.fillRect(x + wide * 0.2, H - 23 - tall, wide * 0.5, 8); if (rnd() < 0.1) g.fillRect(x + 6, H - 24 - tall - 18, 1.4, 24); } });
    layer(0.44, () => { ridge(13, 9, 2.6, 0.4); for (let i = 0; i < 260; i++) { g.beginPath(); g.arc(rnd() * W, H - 15 - rnd() * 8, between(3, 9), 0, 7); g.fill(); } });
    // the long bridge over the lagoon, on the east side
    layer(0.5, () => { const x0 = W * 0.15, x1 = W * 0.33; g.fillRect(x0, H - 40, x1 - x0, 3.4); for (let x = x0; x < x1; x += 15) g.fillRect(x, H - 38, 2.6, 30); });
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { t: { value: t }, uHaze: { value: new THREE.Color() }, uLand: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D t; uniform vec3 uHaze, uLand;
        void main() { vec4 c = texture2D(t, v); gl_FragColor = vec4(mix(uLand, uHaze, c.r), c.a); 
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(400, 400, 74, 64, 1, true), mat);
    m.position.y = 34; m.renderOrder = -1; m.frustumCulled = false;
    return m;
  }

  return { rnd, house, roadside, waterfront, horizon, stand, pyramid, goods, spots, beam };
}

/* ================================================================
 * Broken tar: a picture of cracks and loose plates, made once at the start.
 * red = crack, green = tone of each plate, blue and alpha = bumps
 * ================================================================ */
export function crackTexture(size = 512, cells = 19) {
  const r = (a, c) => { const s = Math.sin(a * 127.1 + c * 311.7) * 43758.5453; return s - Math.floor(s); };
  const height = new Float32Array(size * size), tone = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cells + 0.34 * Math.sin((y / size) * 6.283 * 3) + 0.1 * Math.sin((y / size) * 6.283 * 11), v = (y / size) * cells + 0.34 * Math.sin((x / size) * 6.283 * 2) + 0.1 * Math.sin((x / size) * 6.283 * 13), iu = Math.floor(u), iv = Math.floor(v);
    let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (((iu + i) % cells) + cells) % cells, c = (((iv + j) % cells) + cells) % cells, dx = iu + i + 0.1 + r(a, c) * 0.8 - u, dy = iv + j + 0.1 + r(c + 31, a) * 0.8 - v, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; id = r(a + 7, c + 3); } else if (d < d2) d2 = d; }
    const edge = Math.min(1, (d2 - d1 + (r(Math.floor(x / 2), Math.floor(y / 2)) - 0.5) * 0.06) / 0.1);
    height[y * size + x] = edge * edge * (3 - 2 * edge);
    tone[y * size + x] = id * 255;
  }
  const data = new Uint8Array(size * size * 4), H = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, t = (tone[i] / 255 - 0.5) * 0.5;
    data[i * 4] = (1 - height[i]) * 255; data[i * 4 + 1] = tone[i];
    data[i * 4 + 2] = Math.max(0, Math.min(255, 128 + (H(x - 1, y) - H(x + 1, y)) * 130 + t * 45)); data[i * 4 + 3] = Math.max(0, Math.min(255, 128 + (H(x, y - 1) - H(x, y + 1)) * 130 - t * 45));
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
