/**
 * builder.js
 * ------------------------------------------------------------------
 * A small "bricklayer": world.js asks it for walls, roofs, pipes and so on,
 * and it packs everything that shares a material into a few big meshes.
 * It also keeps the list of solid shapes that the player can hit, stand on
 * and climb.
 */
import * as THREE from 'three';

const CHUNK = 40; // metres per chunk; chunks outside the camera view are skipped
const FINE = { fruit: 14 }; // very small things use smaller chunks, so they can be hidden sooner

export class Builder {
  constructor() {
    this.buckets = new Map();
    this.solids = [];
    this.small = [];
    this.grid = new Map();
  }

  bucket(mat, x, z) {
    const size = FINE[mat] ?? CHUNK, key = `${mat}|${Math.floor(x / size)}|${Math.floor(z / size)}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { mat, pos: [], nor: [], uv: [], col: [], idx: [] }));
    return b;
  }

  /** One flat four-corner face. Corners go anticlockwise seen from outside. */
  quad(mat, a, b, c, d, uvs, colour = WHITE, shades = ONES, facing = null) {
    const k = this.bucket(mat, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    const n = facing ?? normal(a, b, c); // leaves pass their own direction for soft, round shading
    const i = k.pos.length / 3;
    [a, b, c, d].forEach((p, q) => {
      k.pos.push(...p);
      k.nor.push(...n);
      k.uv.push(...uvs[q]);
      const s = shades[q];
      k.col.push(colour.r * s, colour.g * s, colour.b * s);
    });
    k.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /**
   * A box. `tile` = metres covered by one repeat of the texture.
   * Lower walls are darkened a little, like real dust and splash marks.
   */
  box(mat, cx, y0, cz, sx, sy, sz, colour = WHITE, { tile = 3, skip = '', grime = y0 < 0.3, flip = false } = {}) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
    const t = 1 / tile, lo = grime ? 0.56 : 0.9;
    const side = [lo, lo, 1, 1];
    const wall = (u0, u1) => {
      const uv = [[u0 * t, y0 * t], [u1 * t, y0 * t], [u1 * t, y1 * t], [u0 * t, y1 * t]];
      return flip ? uv.map(([u, v]) => [v, u]) : uv;
    };
    if (!skip.includes('s')) this.quad(mat, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], wall(x0, x1), colour, side);
    if (!skip.includes('n')) this.quad(mat, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], wall(-x1, -x0), colour, side);
    if (!skip.includes('e')) this.quad(mat, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], wall(-z1, -z0), colour, side);
    if (!skip.includes('w')) this.quad(mat, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], wall(z0, z1), colour, side);
    const flat = [[x0 * t, z1 * t], [x1 * t, z1 * t], [x1 * t, z0 * t], [x0 * t, z0 * t]];
    if (!skip.includes('t')) this.quad(mat, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], flat, colour);
    if (!skip.includes('b') && y0 > 0.05) this.quad(mat, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], flat, colour, [0.5, 0.5, 0.5, 0.5]);
  }

  /** Adds any three.js geometry (used for tanks, tyres, poles, trees). */
  geometry(mat, geo, matrix, colour = WHITE, shade = null) {
    const g = geo.index ? geo : geo.clone();
    const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const k = this.bucket(mat, matrix.elements[12], matrix.elements[14]);
    const base = k.pos.length / 3, a = g.attributes;
    for (let i = 0; i < a.position.count; i++) {
      p.fromBufferAttribute(a.position, i);
      const s = shade ? shade(p) : 1;
      p.applyMatrix4(matrix);
      n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize();
      k.pos.push(p.x, p.y, p.z);
      k.nor.push(n.x, n.y, n.z);
      k.uv.push(a.uv.getX(i), a.uv.getY(i));
      k.col.push(colour.r * s, colour.g * s, colour.b * s);
    }
    if (g.index) for (const i of g.index.array) k.idx.push(base + i);
    else for (let i = 0; i < a.position.count; i++) k.idx.push(base + i);
  }

  /* ---------------- things you can bump into or stand on ---------------- */

  /** A solid block. */
  solid(cx, y0, cz, sx, sy, sz, tag = '') {
    return this.addSolid({ x0: cx - sx / 2, x1: cx + sx / 2, z0: cz - sz / 2, z1: cz + sz / 2, y0, h0: y0 + sy, h1: y0 + sy, axis: 'x', tag });
  }

  /** A solid slope: the top goes from h0 to h1 along an axis ('x' or 'z'). */
  slope(x0, x1, z0, z1, y0, h0, h1, axis, tag = 'slope') {
    return this.addSolid({ x0, x1, z0, z1, y0, h0, h1, axis, tag });
  }

  addSolid(s) {
    this.solids.push(s);
    for (let i = Math.floor(s.x0 / CELL); i <= Math.floor(s.x1 / CELL); i++) {
      for (let j = Math.floor(s.z0 / CELL); j <= Math.floor(s.z1 / CELL); j++) {
        const k = i * 4096 + j;
        (this.grid.get(k) ?? this.grid.set(k, []).get(k)).push(s);
      }
    }
    return s;
  }

  removeSolid(s) {
    for (const list of this.grid.values()) {
      const i = list.indexOf(s);
      if (i >= 0) list.splice(i, 1);
    }
  }

  /** Hides small objects that are too far away to notice. */
  cull(x, z, far) {
    for (const m of this.small) {
      const c = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      const d = Math.hypot(c.center.x - x, c.center.z - z) - c.radius;
      m.visible = d < (m.userData.fine ? far * 0.42 : far);
      m.castShadow = d < (m.userData.fine ? 5 : far * 0.21);
    }
  }

  /** Turns all collected faces into meshes. */
  finish(materials, parent) {
    for (const b of this.buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(b.nor, (v) => Math.round(v * 127)), 3, true));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(b.col, (v) => Math.min(255, v * 255)), 3, true));
      g.setIndex(b.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      const m = new THREE.Mesh(g, materials[b.mat]);
      m.castShadow = !materials[b.mat].userData.noShadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.userData.fine = !!FINE[b.mat];
      if (b.mat === 'props' || b.mat === 'goods' || FINE[b.mat]) this.small.push(m); // small things are hidden when far away
      parent.add(m);
    }
    this.buckets.clear();
  }
}

/* ================================================================
 * Collision questions the game asks every frame
 * ================================================================ */
const CELL = 8;
const WHITE = new THREE.Color(1, 1, 1);
const ONES = [1, 1, 1, 1];

function normal(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}

export function topOf(s, x, z) {
  if (s.h0 === s.h1) return s.h0;
  const t = s.axis === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0);
  return s.h0 + (s.h1 - s.h0) * Math.min(1, Math.max(0, t));
}

export class Collision {
  constructor(builder) {
    this.b = builder;
    this.list = [];
  }

  near(x, z, r = 1) {
    const out = this.list;
    out.length = 0;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const cell = this.b.grid.get(i * 4096 + j);
        if (cell) for (const s of cell) if (!out.includes(s)) out.push(s);
      }
    }
    return out;
  }

  /** Highest surface under the feet that is not above `maxY`. */
  ground(x, z, maxY, r = 0.18) {
    let y = 0;
    for (const s of this.near(x, z)) {
      if (x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r) continue;
      const t = topOf(s, x, z);
      if (t <= maxY && t > y) y = t;
    }
    return y;
  }

  /**
   * Pushes a round body out of every wall it touches.
   * Returns the last solid it touched, so the player can climb it.
   */
  push(p, r, feet, height, step = 0.42) {
    let hit = null;
    for (const s of this.near(p.x, p.z, r + 0.5)) {
      const cx = Math.min(s.x1, Math.max(s.x0, p.x)), cz = Math.min(s.z1, Math.max(s.z0, p.z));
      const top = topOf(s, cx, cz);
      if (feet + step >= top || feet + height <= s.y0) continue;
      let dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x += (dx / d) * (r - d);
        p.z += (dz / d) * (r - d);
        hit = { s, nx: dx / d, nz: dz / d, top };
      } else {
        // The body is inside the block: leave through the closest side.
        const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z];
        const k = e.indexOf(Math.min(...e));
        if (k === 0) p.x = s.x0 - r;
        if (k === 1) p.x = s.x1 + r;
        if (k === 2) p.z = s.z0 - r;
        if (k === 3) p.z = s.z1 + r;
        hit = { s, nx: k === 0 ? -1 : k === 1 ? 1 : 0, nz: k === 2 ? -1 : k === 3 ? 1 : 0, top };
      }
    }
    return hit;
  }

  /** How far a straight line can go before hitting something (for the camera). */
  ray(ox, oy, oz, dx, dy, dz, max) {
    let best = max;
    const steps = Math.ceil(max / 2);
    const seen = new Set();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * max;
      for (const s of this.near(ox + dx * t, oz + dz * t, 1)) {
        if (seen.has(s) || s.tag === 'edge') continue; // the camera can see past the water fence
        seen.add(s);
        const top = Math.max(s.h0, s.h1) - (s.h0 !== s.h1 ? Math.abs(s.h0 - s.h1) * 0.5 : 0);
        let t0 = 0, t1 = best;
        for (const [o, d, lo, hi] of [[ox, dx, s.x0, s.x1], [oy, dy, s.y0, top], [oz, dz, s.z0, s.z1]]) {
          if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { t0 = 1; t1 = 0; } continue; }
          let a = (lo - o) / d, b = (hi - o) / d;
          if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a);
          t1 = Math.min(t1, b);
        }
        if (t0 <= t1 && t0 < best && t0 > 0) best = t0;
      }
    }
    return best;
  }
}
