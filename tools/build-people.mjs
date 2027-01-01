/**
 * build-people.mjs
 * ------------------------------------------------------------------
 * Builds every human in the game from two free (CC0) sources:
 *   1. MakeHuman / MPFB base body  -> realistic shape, skin layout, bones
 *   2. Quaternius Universal Animation Library -> walking, fighting, driving...
 *
 * It sews simple clothes, shoes and hair around the body, paints the skin,
 * and writes three small files the game loads:
 *   people.json (index), people.bin (numbers), skin_male.jpg / skin_female.jpg
 *
 * Usage: node tools/build-people.mjs <folder-with-source-repos>
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import sharp from 'sharp';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;

const SRC = process.argv[2];
const MH = `${SRC}/mpfb2/src/mpfb/data`;
const UAL = `${SRC}/gltf-universal-animation-library/glTF/AnimationLibrary_Godot_Standard`;
const OUT = new URL('../public/assets/', import.meta.url).pathname;
const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
fs.mkdirSync(OUT, { recursive: true });

/* ================================================================
 * 1. Read the base body
 * ================================================================ */
const baseV = [], baseT = [], groups = {};
{
  let g = null;
  for (const line of fs.readFileSync(`${MH}/3dobjs/base.obj`, 'utf8').split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') baseV.push(p.slice(1, 4).map(Number));
    else if (p[0] === 'vt') baseT.push(p.slice(1, 3).map(Number));
    else if (p[0] === 'g') g = p[1];
    else if (p[0] === 'f') {
      (groups[g] ??= []).push(p.slice(1).map((q) => q.split('/').slice(0, 2).map((n) => parseInt(n) - 1)));
    }
  }
}

/* Moves the base vertices by one MakeHuman "target" (a saved shape change). */
function applyTarget(verts, name, weight = 1) {
  const txt = zlib.gunzipSync(fs.readFileSync(`${MH}/targets/macrodetails/${name}.target.gz`)).toString();
  for (const line of txt.split('\n')) {
    if (!line || line[0] === '#') continue;
    const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
    const v = verts[i];
    v[0] += x * weight; v[1] += y * weight; v[2] += z * weight;
  }
}

/* ================================================================
 * 2. Bones and animations
 * ================================================================ */
// [our short name, MakeHuman bone, animation library bone, parent]
const SIDES = [['L', 'l'], ['R', 'r']];
const BONES = [
  ['hips', 'pelvis', 'DEF-hips', null],
  ['spine1', 'spine_01', 'DEF-spine.001', 'hips'],
  ['spine2', 'spine_02', 'DEF-spine.002', 'spine1'],
  ['spine3', 'spine_03', 'DEF-spine.003', 'spine2'],
  ['neck', 'neck_01', 'DEF-neck', 'spine3'],
  ['head', 'head', 'DEF-head', 'neck'],
];
for (const [S, s] of SIDES) {
  BONES.push(
    [`shoulder${S}`, `clavicle_${s}`, `DEF-shoulder.${S}`, 'spine3'],
    [`arm${S}`, `upperarm_${s}`, `DEF-upper_arm.${S}`, `shoulder${S}`],
    [`fore${S}`, `lowerarm_${s}`, `DEF-forearm.${S}`, `arm${S}`],
    [`hand${S}`, `hand_${s}`, `DEF-hand.${S}`, `fore${S}`],
    [`thigh${S}`, `thigh_${s}`, `DEF-thigh.${S}`, 'hips'],
    [`shin${S}`, `calf_${s}`, `DEF-shin.${S}`, `thigh${S}`],
    [`foot${S}`, `foot_${s}`, `DEF-foot.${S}`, `shin${S}`],
    [`toe${S}`, `ball_${s}`, `DEF-toe.${S}`, `foot${S}`],
  );
}
// Fingers come last, so far-away people can simply leave them out.
const BODY_BONES = BONES.length;
for (const [S, s] of SIDES) {
  for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    const lib = f === 'thumb' ? 'thumb' : `f_${f}`;
    BONES.push(
      [`${f}1${S}`, `${f}_01_${s}`, `DEF-${lib}.01.${S}`, `hand${S}`],
      [`${f}2${S}`, `${f}_02_${s}`, `DEF-${lib}.02.${S}`, `${f}1${S}`],
    );
  }
}
const boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const mhToBone = Object.fromEntries(BONES.map((b, i) => [b[1], i]));
for (const [, s] of SIDES) for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
  mhToBone[`${f}_03_${s}`] = mhToBone[`${f}_02_${s}`];
}
// The bone each bone "points at", used to line both skeletons up.
const AIM = { hips: 'spine1', spine1: 'spine2', spine2: 'spine3', spine3: 'neck', neck: 'head' };
for (const S of ['L', 'R']) Object.assign(AIM, {
  [`shoulder${S}`]: `arm${S}`, [`arm${S}`]: `fore${S}`, [`fore${S}`]: `hand${S}`, [`hand${S}`]: `middle1${S}`,
  [`thigh${S}`]: `shin${S}`, [`shin${S}`]: `foot${S}`, [`foot${S}`]: `toe${S}`,
  [`index1${S}`]: `index2${S}`, [`middle1${S}`]: `middle2${S}`, [`ring1${S}`]: `ring2${S}`,
  [`pinky1${S}`]: `pinky2${S}`, [`thumb1${S}`]: `thumb2${S}`,
});

const gltf = JSON.parse(fs.readFileSync(`${UAL}.gltf`));
const gbin = fs.readFileSync(`${UAL}.bin`);
function accessor(i) {
  const a = gltf.accessors[i], bv = gltf.bufferViews[a.bufferView];
  const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
  return new Float32Array(gbin.buffer.slice(gbin.byteOffset + off, gbin.byteOffset + off + a.count * size * 4));
}
const libNode = Object.fromEntries(gltf.nodes.map((n, i) => [n.name, i]));
const rootQ = new Q4().fromArray(gltf.nodes[libNode.root].rotation);

// World position + rotation of every library bone while standing at rest.
const libRest = BONES.map(([, , lib, parent], i) => ({
  q: new Q4().fromArray(gltf.nodes[libNode[lib]].rotation ?? [0, 0, 0, 1]),
  t: new V3().fromArray(gltf.nodes[libNode[lib]].translation ?? [0, 0, 0]),
}));
const libWorld = [];
BONES.forEach(([, , , parent], i) => {
  const { q, t } = libRest[i];
  if (!parent) libWorld[i] = { q: rootQ.clone().multiply(q), p: t.clone().applyQuaternion(rootQ) };
  else {
    const P = libWorld[boneIndex[parent]];
    libWorld[i] = { q: P.q.clone().multiply(q), p: t.clone().applyQuaternion(P.q).add(P.p) };
  }
});
const libHipHeight = libWorld[0].p.y;

/* [name in game, name in library, loops] */
const CLIPS = [
  ['idle', 'Idle_Loop', 1], ['talk', 'Idle_Talking_Loop', 1], ['walk', 'Walk_Loop', 1],
  ['jog', 'Jog_Fwd_Loop', 1], ['sprint', 'Sprint_Loop', 1], ['jumpStart', 'Jump_Start', 0],
  ['air', 'Jump_Loop', 1], ['land', 'Jump_Land', 0], ['roll', 'Roll', 0], ['push', 'Push_Loop', 1],
  ['jab', 'Punch_Jab', 0], ['cross', 'Punch_Cross', 0], ['swing', 'Sword_Attack', 0],
  ['hitChest', 'Hit_Chest', 0], ['hitHead', 'Hit_Head', 0], ['fall', 'Death01', 0],
  ['drive', 'Driving_Loop', 1], ['sit', 'Sitting_Idle_Loop', 1], ['sitTalk', 'Sitting_Talking_Loop', 1],
  ['interact', 'Interact', 0], ['pickup', 'PickUp_Table', 0], ['fix', 'Fixing_Kneeling', 1],
  ['dance', 'Dance_Loop', 1], ['guard', 'Punch_Enter', 0], ['aim', 'Pistol_Idle_Loop', 1],
];

/* ================================================================
 * 3. Binary writer
 * ================================================================ */
const chunks = []; let offset = 0;
function write(arr) {
  const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
  const pad = (4 - (b.length % 4)) % 4;
  const at = offset;
  chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad;
  return at;
}
const index = { bones: BONES.map(([n, , , p]) => [n, p ? boneIndex[p] : -1]), bodyBones: BODY_BONES, clips: [], bodies: {} };

const FPS = 20;
for (const [name, lib, loop] of CLIPS) {
  const a = gltf.animations.find((x) => x.name === lib);
  const tracks = BONES.map(() => null); let hips = null, len = 0;
  for (const ch of a.channels) {
    const b = BONES.findIndex((x) => libNode[x[2]] === ch.target.node);
    if (b < 0) continue;
    const s = a.samplers[ch.sampler], t = accessor(s.input), v = accessor(s.output);
    len = Math.max(len, t[t.length - 1]);
    if (ch.target.path === 'rotation') tracks[b] = { t, v };
    if (ch.target.path === 'translation' && b === 0) hips = { t, v };
  }
  const n = Math.max(2, Math.round(len * FPS) + 1);
  const q = new Int16Array(n * BONES.length * 4), p = new Float32Array(n * 3);
  const A = new Q4(), B = new Q4(), va = new V3(), vb = new V3();
  const find = (t, x) => { let i = 0; while (i < t.length - 2 && t[i + 1] < x) i++; return [i, t.length < 2 ? 0 : THREE.MathUtils.clamp((x - t[i]) / (t[i + 1] - t[i]), 0, 1)]; };
  for (let f = 0; f < n; f++) {
    const time = (f / (n - 1)) * len;
    for (let b = 0; b < BONES.length; b++) {
      const tr = tracks[b];
      if (!tr) A.copy(libRest[b].q);
      else {
        const [i, k] = find(tr.t, time);
        A.fromArray(tr.v, i * 4);
        if (k > 0) A.slerp(B.fromArray(tr.v, (i + 1) * 4), k);
      }
      if (b === 0) A.premultiply(rootQ);
      A.normalize();
      A.toArray(q, (f * BONES.length + b) * 4);
      for (let c = 0; c < 4; c++) q[(f * BONES.length + b) * 4 + c] = Math.round([A.x, A.y, A.z, A.w][c] * 32767);
    }
    const [i, k] = find(hips.t, time);
    va.fromArray(hips.v, i * 3); if (k > 0) va.lerp(vb.fromArray(hips.v, (i + 1) * 3), k);
    va.applyQuaternion(rootQ).divideScalar(libHipHeight).toArray(p, f * 3);
  }
  index.clips.push({ name, loop, frames: n, length: len, q: write(q), p: write(p) });
}

/* ================================================================
 * 4. Build one body (male or female)
 * ================================================================ */
const rig = JSON.parse(fs.readFileSync(`${MH}/rigs/standard/rig.game_engine.json`));
const rigBones = rig.bones ?? rig;
const weightFile = JSON.parse(fs.readFileSync(`${MH}/rigs/standard/weights.game_engine.json`)).weights;
const vertWeights = Array.from({ length: baseV.length }, () => new Map());
for (const [bone, list] of Object.entries(weightFile)) {
  const b = mhToBone[bone]; if (b === undefined) continue;
  for (const [i, w] of list) vertWeights[i].set(b, (vertWeights[i].get(b) || 0) + w);
}

const clamp = THREE.MathUtils.clamp, smoothstep = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
// Repeatable smooth 3D noise, for cloth folds and skin variation.
function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (a, b) => L(hash(i, j + a, k + b), hash(i + 1, j + a, k + b), u);
  return L(L(c(0, 0), c(1, 0), v), L(c(0, 1), c(1, 1), v), w);
}

/* Body parts are marked so one material can colour each of them. */
const REGION = { skin: 0, top: 1, bottom: 2, shoe: 3, hair: 4, eye: 5, hat: 6 };

async function buildBody(kind, targets) {
  const raw = baseV.map((v) => v.slice());
  for (const [t, w] of targets) applyTarget(raw, t, w);

  // MakeHuman works in decimetres; the game works in metres with feet on y = 0.
  const bodyIds = new Set(groups.body.flat().map((c) => c[0]));
  let minY = Infinity; for (const i of bodyIds) minY = Math.min(minY, raw[i][1]);
  const P = raw.map(([x, y, z]) => new V3(x * 0.1, (y - minY) * 0.1, z * 0.1));

  /* ---- joints ---- */
  const cube = {};
  for (const [g, faces] of Object.entries(groups)) if (g.startsWith('joint-')) {
    const ids = new Set(faces.flat().map((c) => c[0])), c = new V3();
    for (const i of ids) c.add(P[i]);
    cube[g] = c.divideScalar(ids.size);
  }
  const jointPos = (j) => j.strategy === 'CUBE' ? cube[j.cube_name].clone()
    : j.strategy === 'VERTEX' ? P[j.vertex_index].clone()
      : j.vertex_indices.reduce((c, i) => c.add(P[i]), new V3()).divideScalar(j.vertex_indices.length);
  const J = BONES.map(([, mh]) => jointPos(rigBones[mh].head));
  const joint = (n) => J[boneIndex[n]];

  /* ---- line our skeleton up with the animation library ---- */
  const bindQ = BONES.map(([name], i) => {
    const aim = AIM[name];
    if (!aim) {
      const par = BONES[i][3];
      if (/2[LR]$/.test(name)) return null; // finger tips copy their parent below
      return libWorld[i].q.clone();
    }
    const a = libWorld[boneIndex[aim]].p.clone().sub(libWorld[i].p).normalize();
    const b = joint(aim).clone().sub(J[i]).normalize();
    return new Q4().setFromUnitVectors(a, b).multiply(libWorld[i].q);
  });
  BONES.forEach(([name, , , parent], i) => {
    if (bindQ[i]) return;
    const pi = boneIndex[parent];
    const delta = bindQ[pi].clone().multiply(libWorld[pi].q.clone().invert());
    bindQ[i] = delta.multiply(libWorld[i].q);
  });
  const offsets = BONES.map(([, , , parent], i) => parent
    ? J[i].clone().sub(J[boneIndex[parent]]).applyQuaternion(bindQ[boneIndex[parent]].clone().invert())
    : J[i].clone());
  const inverse = new Float32Array(BONES.length * 16);
  BONES.forEach((_, i) => new THREE.Matrix4().compose(J[i], bindQ[i], new V3(1, 1, 1)).invert().toArray(inverse, i * 16));

  /* ---- let the cloth hang: smooth the clothing shell so it stops hugging the body ---- */
  {
    const near = new Map();
    for (const f of groups['helper-tights']) f.forEach(([i], k) => {
      for (const o of [f[(k + 1) % f.length][0], f[(k + f.length - 1) % f.length][0]]) (near.get(i) ?? near.set(i, new Set()).get(i)).add(o);
    });
    const before = new Map([...near.keys()].map((i) => [i, P[i].clone()]));
    for (let pass = 0; pass < (kind === 'male' ? 16 : 5); pass++) {
      const next = new Map();
      for (const [i, set] of near) { const c = new V3(); for (const o of set) c.add(P[o]); next.set(i, c.divideScalar(set.size)); }
      for (const [i, c] of next) P[i].lerp(c, 0.5);
    }
    // Smoothing shrinks a shape; push it back out so the skin never shows through.
    for (const [i, b] of before) { const d = P[i].distanceTo(b); P[i].lerp(b, 0.25); P[i].extra = Math.min(0.012, d * 0.6); }
  }

  /* ---- smooth normals for everything ---- */
  const N = P.map(() => new V3()); const e1 = new V3(), e2 = new V3();
  for (const g of ['body', 'helper-tights', 'helper-skirt']) for (const f of groups[g]) {
    const [a, b, c, d] = f.map((q) => q[0]);
    e1.subVectors(P[c], P[a]); e2.subVectors(P[d ?? b], P[b]); if (d === undefined) e2.subVectors(P[b], P[a]);
    const n = d === undefined ? e2.cross(e1).negate().negate() : e1.cross(e2);
    for (const q of f) N[q[0]].add(n);
  }
  N.forEach((n) => n.normalize());

  /* ---- soft contact shadows (ambient occlusion) from the real shape ---- */
  const tri = []; for (const f of groups.body) for (let i = 2; i < f.length; i++) tri.push(f[0][0], f[i - 1][0], f[i][0]);
  const flat = new Float32Array(P.length * 3); P.forEach((p, i) => p.toArray(flat, i * 3));
  const occGeo = new THREE.BufferGeometry();
  occGeo.setAttribute('position', new THREE.BufferAttribute(flat, 3)); occGeo.setIndex(tri);
  const bvh = new MeshBVH(occGeo); const ray = new THREE.Ray();
  const dirs = Array.from({ length: 40 }, (_, i) => {
    const y = 1 - (i + 0.5) / 20, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return new V3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
  const ao = (p, n) => {
    let hit = 0, tot = 0;
    for (const d of dirs) {
      const w = d.dot(n); if (w <= 0.05) continue; tot += w;
      ray.origin.copy(p).addScaledVector(n, 0.004); ray.direction.copy(d);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (h && h.distance < 0.25) hit += w * (1 - h.distance / 0.25);
    }
    return 1 - 0.75 * hit / tot;
  };
  const AO = new Float32Array(P.length).fill(1);
  for (const i of bodyIds) AO[i] = ao(P[i], N[i]);

  /* ---- landmarks used to cut clothes and paint the face ---- */
  const eyeC = { L: new V3(), R: new V3() }, eyeR = {};
  for (const [S, s] of SIDES) {
    const ids = [...new Set(groups[`helper-${s}-eye`].flat().map((c) => c[0]))];
    const box = new THREE.Box3().setFromPoints(ids.map((i) => P[i]));
    box.getCenter(eyeC[S]); eyeR[S] = (box.max.y - box.min.y) / 2;
  }
  const eyeY = eyeC.L.y, hipY = joint('hips').y, neckY = joint('neck').y, kneeY = joint('shinL').y, ankleY = joint('footL').y;
  const headC = new V3(0, eyeY + 0.03, joint('head').z + 0.015);
  const faceZ = eyeC.L.z;

  /* ---- a "soup" vertex carries everything needed to cut and merge ---- */
  const weightsOf = (i) => {
    let list = [...vertWeights[i]].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = list.reduce((q, w) => q + w[1], 0) || 1;
    return list.map(([b, w]) => [b, w / s]);
  };
  const along = (i, a, b) => { // how far a vertex is along a limb: 0 at joint a, 1 at joint b
    const d = joint(b).clone().sub(joint(a)); return P[i].clone().sub(joint(a)).dot(d) / d.lengthSq();
  };
  const armShare = (i) => { let s = 0; for (const [b, w] of vertWeights[i]) if (/^(arm|fore|hand|index|middle|ring|pinky|thumb)/.test(BONES[b][0])) s += w; return s; };
  const armT = (i) => { const S = P[i].x > 0 ? 'L' : 'R'; const t = along(i, `arm${S}`, `fore${S}`); return t < 1 ? t : 1 + along(i, `fore${S}`, `hand${S}`); };

  // Cloth texture size is measured in real metres, so patterns are never stretched.
  const metres = {};
  for (const g of ['helper-tights', 'helper-skirt']) {
    let real = 0, flatLen = 0;
    for (const f of groups[g]) for (let i = 0; i < f.length; i++) {
      const [a, ta] = f[i], [b, tb] = f[(i + 1) % f.length];
      real += P[a].distanceTo(P[b]); flatLen += Math.hypot(baseT[ta][0] - baseT[tb][0], baseT[ta][1] - baseT[tb][1]);
    }
    metres[g] = real / flatLen;
  }

  function part(group, { region, keep, push = () => 0, shade = () => 1, alpha = () => 1, uvScale = metres[group] ?? 1, faces = groups[group] }) {
    const mk = ([i, t]) => {
      const d = push(i); const p = P[i].clone().addScaledVector(N[i], d.isVector3 ? 0 : d); if (d.isVector3) p.add(d);
      return { p, uv: [baseT[t][0] * uvScale, baseT[t][1] * uvScale], w: weightsOf(i), s: shade(i), a: alpha(i), k: keep ? keep(i) : 1, r: region };
    };
    const out = [];
    for (const f of faces) {
      const v = f.map(mk);
      for (let i = 2; i < v.length; i++) clip([v[0], v[i - 1], v[i]], out);
    }
    return out;
  }
  // Cuts a triangle along keep = 0, so sleeves and hems get a clean edge.
  function clip(t, out) {
    if (t.every((v) => v.k > 0)) { out.push(...t); return; }
    if (t.every((v) => v.k <= 0)) return;
    const poly = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3];
      if (a.k > 0) poly.push(a);
      if ((a.k > 0) !== (b.k > 0)) poly.push(mix(a, b, a.k / (a.k - b.k)));
    }
    for (let i = 2; i < poly.length; i++) out.push(poly[0], poly[i - 1], poly[i]);
  }
  function mix(a, b, t) {
    const m = new Map(); for (const [k, w] of a.w) m.set(k, w * (1 - t)); for (const [k, w] of b.w) m.set(k, (m.get(k) || 0) + w * t);
    const w = [...m].sort((x, y) => y[1] - x[1]).slice(0, 4), s = w.reduce((q, x) => q + x[1], 0);
    return { p: a.p.clone().lerp(b.p, t), uv: [lerp(a.uv[0], b.uv[0], t), lerp(a.uv[1], b.uv[1], t)], w: w.map(([k, x]) => [k, x / s]), s: lerp(a.s, b.s, t), a: lerp(a.a, b.a, t), k: 1, r: a.r };
  }

  const female = kind === 'female';
  const folds = (i, amount) => (noise3(P[i].x * 16 + 5, P[i].y * 11, P[i].z * 16) - 0.5) * amount;
  const clothShade = (i) => 0.8 + 0.2 * clamp(AO[i] ?? 1, 0, 1);

  /* ---------------- SKIN ---------------- */
  const sleeveEnd = 0.66; // how far down the upper arm a T-shirt sleeve reaches
  const collarY = neckY + 0.012;
  const skinTop = part('body', {
    region: REGION.skin, shade: (i) => AO[i],
    keep: (i) => armShare(i) > 0.5 ? (armT(i) - (sleeveEnd - 0.14)) : P[i].y - (collarY - 0.075),
  });
  const skinLegs = part('body', { region: REGION.skin, shade: (i) => AO[i], keep: (i) => armShare(i) > 0.5 ? -1 : (kneeY + 0.09) - P[i].y });
  const skinForearm = part('body', { region: REGION.skin, shade: (i) => AO[i], keep: (i) => armShare(i) > 0.5 ? armT(i) - 1.72 : P[i].y - (collarY - 0.075) });

  /* ---------------- EYES ---------------- */
  const eyes = [];
  for (const [S] of SIDES) {
    const g = new THREE.SphereGeometry(eyeR[S] * 0.985, 14, 10).toNonIndexed(), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const d = new V3().fromBufferAttribute(a, i);
      const n = d.clone().normalize();
      if (n.z < -0.2) n.z = -0.2;
      eyes.push({ p: d.add(eyeC[S]), uv: [n.x * 0.5 + 0.5, n.y * 0.5 + 0.5], w: [[boneIndex.head, 1]], s: 1, a: n.z, k: 1, r: REGION.eye });
    }
  }

  /* ---------------- TOPS ---------------- */
  const hem = (drop) => (i) => P[i].y - (hipY - drop);
  const both = (...fs) => (i) => Math.min(...fs.map((f) => f(i)));
  const collarCut = (i) => armShare(i) > 0.5 ? 1 : (collarY + 0.006 - (P[i].z - joint('neck').z > 0 ? 0.03 * smoothstep(P[i].z - joint('neck').z, 0, 0.09) : 0)) - P[i].y;
  const legless = (i) => 1;
  const topPush = (loose) => (i) => {
    if (armShare(i) > 0.5) return 0.007 + P[i].extra + loose * 0.016 * smoothstep(armT(i), 0.1, 0.7) + folds(i, 0.010);
    const low = smoothstep(P[i].y, neckY - 0.1, hipY - 0.05);
    return 0.006 + P[i].extra + loose * lerp(0.003, 0.016, low) + folds(i, 0.014) * (0.35 + low);
  };
  // A shirt is two pieces: a fitted upper part, and a loose lower part that
  // hangs straight down instead of following the legs.
  const split = hipY + 0.07;
  const mid = new V3(0, 0, joint('spine1').z);
  const BINS = 48, bin = (p) => Math.floor(((Math.atan2(p.z - mid.z, p.x) / Math.PI / 2 + 1) % 1) * BINS) % BINS;
  const radius = (p) => Math.hypot(p.x, p.z - mid.z);
  // Measures how wide a ring of cloth is in every direction at the joining height.
  function ring(list) {
    const r = new Float32Array(BINS);
    for (const p of list) if (Math.abs(p.y - split) < 0.035) r[bin(p)] = Math.max(r[bin(p)], radius(p));
    for (let k = 0; k < BINS * 2; k++) { const i = k % BINS; if (!r[i]) r[i] = r[(i + BINS - 1) % BINS]; }
    return r.map((_, i) => (r[(i + BINS - 1) % BINS] + r[i] * 2 + r[(i + 1) % BINS]) / 4);
  }
  const upper = (loose, cuff) => part('helper-tights', {
    region: REGION.top, push: topPush(loose), shade: clothShade,
    keep: both((i) => armShare(i) > 0.5 ? cuff - armT(i) : P[i].y - split, collarCut),
  });
  const skirtIds = [...new Set(groups['helper-skirt'].flat().map((c) => c[0]))];
  const skirtRing = ring(skirtIds.map((i) => P[i]));
  function shirtTail(top, drop, flare) {
    const want = ring(top.map((v) => v.p));
    return part('helper-skirt', {
      region: REGION.top, shade: () => 0.97,
      keep: both((i) => split + 0.006 - P[i].y, hem(drop)),
      push: (i) => {
        const b = bin(P[i]), out = new V3(P[i].x, 0, P[i].z - mid.z).normalize(), t = smoothstep(split - P[i].y, 0, 0.16);
        return out.multiplyScalar(want[b] - skirtRing[b] + 0.001 + flare * t + folds(i, 0.016) * t);
      },
    });
  }
  const shirt = (loose, cuff, drop, flare) => { const u = upper(loose, cuff); return [...u, ...shirtTail(u, drop, flare)]; };
  const tee = shirt(1, sleeveEnd, 0.125, 0.012);
  const longSleeve = shirt(1.25, 1.86, 0.14, 0.014);

  /* ---------------- BOTTOMS ---------------- */
  const legPush = (loose) => (i) => {
    const t = smoothstep(hipY - P[i].y, 0.05, 0.55);
    return 0.006 + P[i].extra + loose * 0.017 * t + folds(i, 0.014) * (0.4 + t);
  };
  const noArms = (i) => armShare(i) > 0.3 ? -1 : 1;
  // Trousers and skirts start just under the shirt, so they never poke through it.
  const waist = (i) => (hipY - 0.07) - P[i].y;
  const trousers = part('helper-tights', { region: REGION.bottom, push: legPush(1), shade: clothShade, keep: both(noArms, waist, (i) => P[i].y - (ankleY - 0.035)) });
  const shorts = part('helper-tights', { region: REGION.bottom, push: legPush(1.5), shade: clothShade, keep: both(noArms, waist, (i) => P[i].y - (kneeY - 0.01)) });
  const wrapper = part('helper-skirt', { region: REGION.bottom, push: (i) => 0.006 + folds(i, 0.02), shade: () => 0.95, keep: both(waist, (i) => P[i].y - (ankleY + 0.06)) });

  /* ---------------- SHOES ---------------- */
  // Shoes are shaped from slices measured along each foot, which gives a
  // clean rounded shoe instead of showing every toe.
  const sneakers = [], slides = [];
  for (const [S, sd] of SIDES) {
    const sign = S === 'L' ? 1 : -1, foot = boneIndex[`foot${S}`], toe = boneIndex[`toe${S}`];
    const ids = [...bodyIds].filter((i) => P[i].x * sign > 0 && P[i].y < ankleY + 0.005 && armShare(i) < 0.3);
    const z0 = Math.min(...ids.map((i) => P[i].z)), z1 = Math.max(...ids.map((i) => P[i].z)), ballZ = joint(`toe${S}`).z;
    const SL = 13, RING = 12;
    const slice = (t) => {
      const z = lerp(z0, z1, t), near = ids.filter((i) => Math.abs(P[i].z - z) < 0.016);
      const low = near.filter((i) => P[i].y < 0.05);
      const xs = (low.length ? low : near).map((i) => P[i].x);
      return { z, a: Math.min(...xs), b: Math.max(...xs), h: Math.max(...near.map((i) => P[i].y)) };
    };
    const cuts = Array.from({ length: SL }, (_, k) => slice(0.02 + 0.96 * k / (SL - 1)));
    const weight = (z) => { const t = smoothstep(z, ballZ - 0.015, ballZ + 0.03); return t <= 0 ? [[foot, 1]] : t >= 1 ? [[toe, 1]] : [[foot, 1 - t], [toe, t]]; };
    const loft = (rows, list, closed, cap) => {
      for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < rows[i].length - (closed ? 0 : 1); k++) {
        const k2 = (k + 1) % rows[i].length, [a, b, c, d] = [rows[i][k], rows[i][k2], rows[i + 1][k], rows[i + 1][k2]];
        list.push(a, c, b, b, c, d);
      }
      if (cap) for (const [row, flip] of [[rows[0], 0], [rows[rows.length - 1], 1]]) for (let k = 1; k < row.length - 1; k++) list.push(row[0], ...(flip ? [row[k + 1], row[k]] : [row[k], row[k + 1]]));
    };
    const ringAt = (c, grow, lift, sole) => Array.from({ length: RING }, (_, k) => {
      const a = (k / RING) * Math.PI * 2, cx = (c.a + c.b) / 2, w = (c.b - c.a) / 2 + grow, top = Math.max(0.045, c.h + lift), cs = Math.cos(a), sn = Math.sin(a);
      const x = cx + Math.sign(cs) * Math.pow(Math.abs(cs), 0.7) * w, y = sn < 0 ? -0.004 : sn * top;
      return { p: new V3(x, y, c.z), uv: [k * 0.3, c.z * 8], w: weight(c.z), s: y < 0.02 ? 2 : 0.9, a: 1, k: 1, r: REGION.shoe };
    });
    const rows = cuts.map((c, k) => ringAt(k === 0 || k === SL - 1 ? { ...c, h: c.h * 0.8 } : c, k === 0 || k === SL - 1 ? 0.0 : 0.009, 0.009));
    const nose = ringAt({ ...cuts[SL - 1], z: z1 + 0.014, h: cuts[SL - 1].h * 0.45 }, -0.014, 0.0), heel = ringAt({ ...cuts[0], z: z0 - 0.009, h: cuts[0].h * 0.62 }, -0.008, 0);
    loft([heel, ...rows, nose], sneakers, true, true);

    // Slides: flat sole + one strap across the front of the foot.
    const mk = (x, y, z, sh) => ({ p: new V3(x, y, z), uv: [x * 8, z * 8], w: weight(z), s: sh, a: 1, k: 1, r: REGION.shoe });
    const solid = cuts.map((c, k) => { const g = k === 0 || k === SL - 1 ? -0.006 : 0.007; return [mk(c.a - g, 0.007, c.z, 1), mk(c.b + g, 0.007, c.z, 1), mk(c.b + g, -0.012, c.z, 0.7), mk(c.a - g, -0.012, c.z, 0.7)]; });
    loft(solid, slides, true, true);
    const strap = [0.56, 0.62, 0.69, 0.75].map((t) => { const c = slice(t); return Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * Math.PI, cs = Math.cos(a); return mk((c.a + c.b) / 2 + Math.sign(cs) * Math.pow(Math.abs(cs), 0.6) * ((c.b - c.a) / 2 + 0.008), 0.004 + Math.sin(a) * (c.h + 0.006), c.z, 0.9); }); });
    loft(strap, slides, false, false);
  }

  /* ---------------- HAIR AND HATS ---------------- */
  // The hairline: high on the forehead, above the ears, low at the neck.
  const hairline = (p) => {
    const z = p.z - headC.z, front = faceZ - headC.z;
    const side = Math.abs(p.x);
    const f = smoothstep(z, 0.02, front * 0.95);
    const b = smoothstep(-z, -0.012, 0.05);
    let y = lerp(eyeY + 0.016, eyeY + 0.066, f);
    y = lerp(y, eyeY - 0.062, b);
    return y + (f > 0.5 ? 0.012 * smoothstep(side, 0.03, 0.06) * 0 : 0);
  };
  const scalp = (i) => {
    const p = P[i]; if (!vertWeights[i].has(boneIndex.head) && p.y < neckY + 0.04) return -1;
    if (p.y < eyeY - 0.1) return -1;
    return p.y - hairline(p) - (isEar[i] ? 0.03 : 0);
  };
  const earMask = await sharp(`${MH}/textures/mpfb_ears.jpg`).grayscale().raw().toBuffer();
  const isEar = new Uint8Array(P.length);
  for (const f of groups.body) for (const [i, t] of f) {
    const [u, v] = baseT[t]; if (earMask[Math.min(2047, Math.round((1 - v) * 2047)) * 2048 + Math.round(u * 2047)] > 40) isEar[i] = 1;
  }
  const headFaces = groups.body.filter((f) => f.some((c) => scalp(c[0]) > -0.02));
  const out = (i) => P[i].clone().sub(headC).normalize();
  const hairShell = (thick, lump, fade = 0.012) => part('body', {
    region: REGION.hair, faces: headFaces, uvScale: 9, keep: (i) => scalp(i) + 0.006,
    alpha: (i) => clamp((scalp(i) + 0.006) / fade, 0, 1), shade: (i) => 0.75 + 0.25 * AO[i],
    push: (i) => {
      const s = smoothstep(scalp(i), -0.004, 0.035), d = out(i);
      return N[i].clone().lerp(d, 0.6).normalize().multiplyScalar(0.0025 + s * thick * (1 + lump * (noise3(P[i].x * 60, P[i].y * 60, P[i].z * 60) - 0.5)));
    },
  });
  const lowcut = hairShell(0.004, 0.2, 0.009);
  const afro = hairShell(0.05, 0.5);
  // Dreadlocks: small ropes that start on the scalp and fall down.
  const dreads = hairShell(0.008, 0.6);
  {
    const ids = [...new Set(headFaces.flat().map((c) => c[0]))].filter((i) => scalp(i) > 0.012);
    for (let k = 0; k < 46; k++) {
      const i = ids[Math.floor(hash(k, 3, 9) * ids.length)], d = out(i), len = lerp(0.07, 0.13, hash(k, 1, 2));
      const pts = []; const p = P[i].clone(); const vel = d.clone().multiplyScalar(0.014); vel.y = Math.min(vel.y, 0.006);
      for (let s = 0; s <= 4; s++) {
        pts.push(p.clone()); p.add(vel.clone().setLength(len / 4)); vel.y -= 0.012; vel.x *= 0.72; vel.z *= 0.72; vel.x += d.x * 0.002;
        const q = p.clone().sub(headC); if (q.length() < 0.112) p.copy(headC).add(q.setLength(0.112));
      }
      tube(dreads, pts, 0.0075, REGION.hair, boneIndex.head);
    }
  }
  const bunHair = hairShell(0.007, 0.8);
  ball(bunHair, new V3(0, headC.y + 0.105, headC.z - 0.055), 0.05, REGION.hair, boneIndex.head);
  const braids = hairShell(0.006, 0.7);
  for (let k = 0; k < 26; k++) {
    const a = lerp(1.2, Math.PI * 2 - 1.2, k / 25) + Math.PI / 2, r = 0.088;
    const x = Math.cos(a) * r * 0.9, z = Math.sin(a) * r;
    const top = new V3(x, headC.y + 0.035, headC.z + z);
    const pts = [0, 1, 2, 3, 4].map((s) => new V3(top.x * (1 + s * 0.05), top.y - s * 0.055, top.z - s * 0.006 + (s > 2 ? -0.004 * s : 0)));
    tube(braids, pts, 0.0085, REGION.hair, boneIndex.head);
  }
  const capCut = (i) => P[i].y - (eyeY + 0.047 - 0.02 * smoothstep(-(P[i].z - headC.z), -0.02, 0.06)) - (isEar[i] ? 1 : 0);
  const cap = part('body', { region: REGION.hat, faces: headFaces, uvScale: 5, keep: capCut, push: (i) => out(i).multiplyScalar(0.016), shade: () => 1 });
  { // the brim
    const y = eyeY + 0.05, z0 = headC.z + 0.06, R = 0.083;
    for (let s = 0; s < 12; s++) {
      const a = (s / 12) * Math.PI, b = ((s + 1) / 12) * Math.PI;
      const at = (ang, o) => ({ p: new V3(Math.cos(ang) * (R + 0.004 * o), y - 0.014 * o + 0.007 * Math.sin(ang) * (1 - o), z0 + Math.sin(ang) * (0.035 + 0.085 * o)), uv: [ang, o], w: [[boneIndex.head, 1]], s: 0.9, a: 1, k: 1, r: REGION.hat });
      cap.push(at(a, 0), at(b, 1), at(a, 1), at(a, 0), at(b, 0), at(b, 1));
    }
  }
  const gele = part('body', { region: REGION.hat, faces: headFaces, uvScale: 6, keep: (i) => scalp(i) - 0.004, shade: (i) => 0.75 + 0.35 * Math.abs(Math.sin(P[i].y * 130 + P[i].x * 40)), push: (i) => { const d = out(i); return d.multiplyScalar(0.014 + 0.075 * smoothstep(P[i].y, eyeY + 0.06, eyeY + 0.14) * (1 + 0.25 * Math.sin(P[i].x * 70 + P[i].y * 50))); } });

  function tube(list, pts, r, region, bone) {
    const SEG = 5, ring = pts.map((p, i) => {
      const t = (pts[i + 1] ?? p).clone().sub(pts[i - 1] ?? p).normalize();
      const u = new V3(0, 0, 1).cross(t).normalize(); if (u.lengthSq() < 0.1) u.set(1, 0, 0); const v = t.clone().cross(u);
      const rr = r * (i === pts.length - 1 ? 0.55 : 1);
      return Array.from({ length: SEG }, (_, k) => { const a = k / SEG * Math.PI * 2; return { p: p.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(v, Math.sin(a) * rr), uv: [k * 0.4, i * 1.2], w: [[bone, 1]], s: 0.75 + 0.2 * (i % 2), a: 1, k: 1, r: region }; });
    });
    for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < SEG; k++) {
      const a = ring[i][k], b = ring[i][(k + 1) % SEG], c = ring[i + 1][k], d = ring[i + 1][(k + 1) % SEG];
      list.push(a, b, c, b, d, c);
    }
  }
  function ball(list, c, r, region, bone) {
    const g = new THREE.SphereGeometry(r, 12, 9).toNonIndexed(), a = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < a.count; i++) { const d = new V3().fromBufferAttribute(a, i); d.multiplyScalar(1 + 0.12 * (noise3(d.x * 70, d.y * 70, d.z * 70) - 0.5)); list.push({ p: d.add(c), uv: [u.getX(i) * 4, u.getY(i) * 4], w: [[bone, 1]], s: 0.9, a: 1, k: 1, r: region }); }
  }

  /* ---- turn the triangle soups into compact indexed meshes, near and far ---- */
  const PARTS = { skinTop, skinForearm, skinLegs, eyes, tee, longSleeve, trousers, shorts, wrapper, sneakers, slides, lowcut, afro, dreads, bun: bunHair, braids, cap, gele };
  const LOW = { skinTop: 0.16, skinForearm: 0.14, skinLegs: 0.16, eyes: 0.3, tee: 0.3, longSleeve: 0.25, trousers: 0.25, shorts: 0.35, wrapper: 0.4, sneakers: 0.4, slides: 0.5, lowcut: 0.35, afro: 0.35, dreads: 0.5, bun: 0.4, braids: 0.7, cap: 0.4, gele: 0.4 };
  const HIGH = { skinTop: 0.8, skinForearm: 0.8, skinLegs: 0.5 };
  const parts = {};
  for (const [name, soup] of Object.entries(PARTS)) {
    const m = weld(soup);
    parts[name] = { high: store(reduce(m, HIGH[name] ?? 1)), low: store(reduce(m, LOW[name])) };
  }

  /* ================================================================
   * Paint the skin. Every texel knows which 3D point it belongs to, so
   * brows, lips, stubble and palms are painted by position on the face.
   * ================================================================ */
  const SZ = 1024, img = new Float32Array(SZ * SZ * 3).fill(-1);
  const mask = async (n) => sharp(`${MH}/textures/mpfb_${n}.jpg`).resize(SZ, SZ).grayscale().raw().toBuffer();
  const [lips, lids, nails, toes] = await Promise.all(['lips', 'eyelids', 'fingernails', 'toenails'].map(mask));
  const palm = {}; for (const S of ['L', 'R']) {
    const a = joint(`index1${S}`).clone().sub(joint(`pinky1${S}`)), b = joint(`middle1${S}`).clone().sub(joint(`hand${S}`));
    palm[S] = a.cross(b).normalize().multiplyScalar(S === 'L' ? 1 : -1);
  }
  const mouthP = new V3(); { let n = 0; for (const f of groups.body) for (const [i, t] of f) { const [u, v] = baseT[t]; if (lips[Math.round((1 - v) * (SZ - 1)) * SZ + Math.round(u * (SZ - 1))] > 128) { mouthP.add(P[i]); n++; } } mouthP.divideScalar(n); }

  function paint(p, n, u, v, aoV) {
    const o = Math.round(v * (SZ - 1)) * SZ + Math.round(u * (SZ - 1));
    // base colour with gentle blotches and tiny pores
    let r = 0.80, g = 0.80, b = 0.80;
    const m = noise3(p.x * 22, p.y * 22, p.z * 22) * 0.6 + noise3(p.x * 70, p.y * 70, p.z * 70) * 0.4;
    const pores = hash(u * 999, v * 999, 1) - 0.5;
    const k = 1 + (m - 0.5) * 0.22 + pores * 0.07; r *= k; g *= k * (1 - (m - 0.5) * 0.06); b *= k * (1 - (m - 0.5) * 0.08);
    const tint = (cr, cg, cb, t) => { r = lerp(r, cr, t); g = lerp(g, cg, t); b = lerp(b, cb, t); };
    const cheek = Math.exp(-((Math.abs(p.x) - 0.045) ** 2 / 0.0006 + (p.y - (eyeY - 0.045)) ** 2 / 0.0005)) * (p.z > headC.z ? 1 : 0);
    tint(r * 1.13, g * 1.0, b * 0.97, cheek * 0.7);
    // nose and forehead catch light; eye sockets are darker
    for (const S of ['L', 'R']) {
      const dx = p.x - eyeC[S].x, dy = p.y - eyeC[S].y;
      if (p.z > headC.z + 0.03) {
        const sock = Math.exp(-(dx * dx / 0.00045 + dy * dy / 0.00022));
        tint(r * 0.68, g * 0.62, b * 0.62, sock * 0.55);
        // eyebrow: a soft arch with small hair strokes
        const side = S === 'L' ? 1 : -1, t = (dx * side + 0.024) / 0.052;
        if (t > 0 && t < 1) {
          const arch = (female ? 0.0235 : 0.0205) + 0.0055 * Math.sin(t * 2.3) - 0.003 * t;
          const wide = (female ? 0.0032 : 0.0048) * (1 - t * 0.62) * smoothstep(t, 0, 0.12);
          const d = Math.abs(dy - arch) / wide;
          const strokes = 0.72 + 0.28 * Math.sin((p.x * side * 2600 - p.y * 1500));
          tint(0.10, 0.085, 0.08, clamp((1.25 - d) * 1.3, 0, 1) * strokes * 0.92);
        }
        // upper lash line
        const rr = Math.hypot(dx, dy * 1.5) / eyeR[S];
        tint(0.16, 0.12, 0.12, clamp(1 - Math.abs(rr - 0.98) * 6, 0, 1) * (dy > -0.002 ? 0.75 : 0.35));
      }
    }
    tint(r * 0.72, g * 0.66, b * 0.66, lids[o] / 255 * 0.3);
    // lips: darker outer edge, pinker lower lip
    const L = lips[o] / 255; const lower = p.y < mouthP.y ? 1 : 0;
    tint(female ? 0.82 : 0.74, female ? 0.42 : lerp(0.50, 0.54, lower), female ? 0.46 : 0.54, L * (female ? 0.85 : 0.6));
    if (!female) {
      // light beard shadow round the mouth and jaw
      const jaw = smoothstep(mouthP.y + 0.018 - p.y, 0, 0.015) * smoothstep(p.y, neckY + 0.052, neckY + 0.085) * smoothstep(p.z, headC.z - 0.005, headC.z + 0.03);
      const moustache = Math.exp(-((p.y - mouthP.y - 0.0155) ** 2 / 0.00002 + p.x * p.x / 0.0006)) * (p.z > headC.z + 0.05 ? 1 : 0);
      const grain = 0.6 + 0.4 * hash(u * 1300, v * 1300, 4);
      tint(0.17, 0.15, 0.145, clamp(jaw * 0.42 + moustache * 0.6, 0, 0.75) * grain * (1 - L));
    }
    // scalp shadow under short hair
    if (p.y > eyeY - 0.06) tint(0.30, 0.27, 0.265, smoothstep(p.y - hairline(p), 0.0, 0.016) * (p.y > neckY + 0.05 ? 0.6 : 0));
    // palms, soles and nails are lighter
    const S = p.x > 0 ? 'L' : 'R', pal = smoothstep(n.dot(palm[S]), 0.15, 0.7) * (P2hand(p, S) ? 1 : 0);
    tint(1.0, 0.86, 0.78, pal * 0.6);
    tint(1.0, 0.86, 0.78, p.y < 0.02 && n.y < -0.5 ? 0.6 : 0);
    tint(1.0, 0.84, 0.80, Math.max(nails[o], toes[o]) / 255 * 0.55);
    return [r, g, b];
  }
  function P2hand(p, S) { return p.distanceTo(joint(`hand${S}`)) < 0.2 && p.distanceTo(joint(`fore${S}`)) > joint(`hand${S}`).distanceTo(joint(`fore${S}`)) * 0.97; }

  for (const f of groups.body) for (let q = 2; q < f.length; q++) {
    const c = [f[0], f[q - 1], f[q]], uv = c.map(([, t]) => [baseT[t][0] * (SZ - 1), (1 - baseT[t][1]) * (SZ - 1)]);
    const [A, B, C] = uv, area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (!area) continue;
    for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])) - 1); y <= Math.min(SZ - 1, Math.ceil(Math.max(A[1], B[1], C[1])) + 1); y++)
      for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])) - 1); x <= Math.min(SZ - 1, Math.ceil(Math.max(A[0], B[0], C[0])) + 1); x++) {
        let wb = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / area, wc = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / area, wa = 1 - wb - wc;
        const inside = wa >= -0.01 && wb >= -0.01 && wc >= -0.01;
        const slack = 2 / Math.sqrt(Math.abs(area));
        if (!inside && (wa < -slack || wb < -slack || wc < -slack || img[(y * SZ + x) * 3] >= 0)) continue;
        const pos = new V3().addScaledVector(P[c[0][0]], wa).addScaledVector(P[c[1][0]], wb).addScaledVector(P[c[2][0]], wc);
        const nor = new V3().addScaledVector(N[c[0][0]], wa).addScaledVector(N[c[1][0]], wb).addScaledVector(N[c[2][0]], wc).normalize();
        img.set(paint(pos, nor, x / (SZ - 1), y / (SZ - 1)), (y * SZ + x) * 3);
      }
  }
  const px = Buffer.alloc(SZ * SZ * 3);
  for (let i = 0; i < img.length; i++) px[i] = clamp((img[i] < 0 ? 0.78 : img[i]) * 255, 0, 255);
  await sharp(px, { raw: { width: SZ, height: SZ, channels: 3 } }).jpeg({ quality: 84, mozjpeg: true }).toFile(`${OUT}skin_${kind}.jpg`);

  let top = 0; for (const i of bodyIds) top = Math.max(top, P[i].y);
  index.bodies[kind] = {
    height: top, hip: J[0].y, offsets: write(new Float32Array(offsets.flatMap((v) => v.toArray()))), inverse: write(inverse),
    rest: write(new Float32Array(libRest.flatMap((r, i) => (i ? r.q : rootQ.clone().multiply(r.q)).toArray()))), parts,
  };
  console.log(kind, 'height', top.toFixed(2), Object.entries(parts).map(([n, p]) => `${n}:${p.high.tris}/${p.low.tris}`).join(' '));
}

/* Joins identical corners of a triangle soup. */
function weld(soup) {
  const map = new Map(), verts = [], idx = [];
  for (const v of soup) {
    const key = [v.p.x, v.p.y, v.p.z].map((n) => n.toFixed(5)).join() + '|' + v.uv.map((n) => n.toFixed(4)).join();
    let i = map.get(key); if (i === undefined) { i = verts.length; map.set(key, i); verts.push(v); } idx.push(i);
  }
  // Smooth normals across corners that share a position (even over texture seams).
  const acc = new Map(), k = (v) => [v.p.x, v.p.y, v.p.z].map((n) => n.toFixed(5)).join(), a = new V3(), b = new V3();
  for (let i = 0; i < idx.length; i += 3) {
    const [x, y, z] = [verts[idx[i]], verts[idx[i + 1]], verts[idx[i + 2]]];
    const n = a.subVectors(y.p, x.p).cross(b.subVectors(z.p, x.p)).clone();
    for (const v of [x, y, z]) { const q = k(v); acc.has(q) ? acc.get(q).add(n) : acc.set(q, n.clone()); }
  }
  for (const v of verts) v.n = acc.get(k(v)).clone().normalize();
  return { verts, idx: new Uint32Array(idx) };
}
/* Removes triangles for the far-away version while keeping the shape. */
function reduce({ verts, idx }, ratio) {
  if (ratio >= 1 || idx.length < 90) return { verts, idx };
  const pos = new Float32Array(verts.flatMap((v) => v.p.toArray()));
  const att = new Float32Array(verts.flatMap((v) => [v.n.x, v.n.y, v.n.z, v.uv[0], v.uv[1]]));
  const [res] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, att, 5, [0.3, 0.3, 0.3, 0.5, 0.5], null, Math.floor(idx.length * ratio / 3) * 3, 0.06, []);
  const map = new Map(), nv = [], ni = new Uint32Array(res.length);
  res.forEach((i, k) => { let j = map.get(i); if (j === undefined) { j = nv.length; map.set(i, j); nv.push(verts[i]); } ni[k] = j; });
  return { verts: nv, idx: ni };
}
function store({ verts, idx }) {
  const n = verts.length, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ex = new Uint8Array(n * 4);
  verts.forEach((v, i) => {
    v.p.toArray(pos, i * 3); [v.n.x, v.n.y, v.n.z].forEach((c, k) => (nor[i * 4 + k] = Math.round(c * 127))); uv.set(v.uv, i * 2);
    let sum = 0; v.w.forEach(([b, w], k) => { si[i * 4 + k] = b; const q = Math.round(w * 255); sw[i * 4 + k] = q; sum += q; }); sw[i * 4] += 255 - sum;
    ex.set([v.r, clamp(v.s * 127, 0, 255), clamp(v.a, 0, 1) * 255, 0], i * 4);
  });
  return { n, tris: idx.length / 3, pos: write(pos), nor: write(nor), uv: write(uv), si: write(si), sw: write(sw), ex: write(ex), idx: write(new Uint16Array(idx)) };
}

await buildBody('male', [['african-male-young', 1], ['universal-male-young-averagemuscle-averageweight', 1]]);
await buildBody('female', [['african-female-young', 1], ['universal-female-young-averagemuscle-averageweight', 1]]);

fs.writeFileSync(`${OUT}people.bin`, Buffer.concat(chunks));
fs.writeFileSync(`${OUT}people.json`, JSON.stringify(index));
console.log('people.bin', (offset / 1024 / 1024).toFixed(2), 'MB');
