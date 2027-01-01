/**
 * build-props.mjs
 * ------------------------------------------------------------------
 * Takes scanned real-world objects (Poly Haven, CC0), cuts them down to a
 * size a phone can draw, and packs all their photos into ONE picture, so
 * hundreds of props cost the phone a single material.
 *
 * Writes: props.json, props.bin, props.jpg (colour), props_n.jpg (bumps)
 * Usage:  node tools/build-props.mjs <folder-with-source-repos>
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const SRC = process.argv[2];
const OUT = new URL('../public/assets/', import.meta.url).pathname;

/* name: [collection, model, triangles to keep, picture size, parts to use (all when empty)] */
const PROPS = {
  generator: ['industrial-and-infrastructure', 'portable_generator', 1500, 512],
  aircon: ['industrial-and-infrastructure', 'exterior_aircon_unit', 230, 512, ['exterior_aircon_unit_rusted']],
  barrier: ['industrial-and-infrastructure', 'concrete_road_barrier', 180, 256],
  utility: ['industrial-and-infrastructure', 'utility_box_02', 220, 512],
  chair: ['furniture', 'plastic_monobloc_chair_01', 330, 256],
  bench: ['furniture', 'painted_wooden_bench', 220, 256],
  drumBlue: ['containers-and-storage', 'barrel_03', 180, 512],
  drumRed: ['containers-and-storage', 'Barrel_01', 180, 512],
  jerrycan: ['containers-and-storage', 'plastic_jerrycan', 220, 256],
  cement: ['containers-and-storage', 'cement_bag', 160, 512],
  trashbag: ['containers-and-storage', 'trashbag', 200, 256],
  carton: ['containers-and-storage', 'cardboard_box_01', 180, 512],
  basket: ['containers-and-storage', 'wicker_basket_01', 700, 256],
  woodbox: ['containers-and-storage', 'wooden_crate_01', 220, 256],
  gas: ['containers-and-storage', 'small_lpg_tank', 220, 256],
  tyre: ['vehicles-and-transport', 'old_tyre', 230, 256],
  bananas: ['food-and-kitchen', 'bananas', 220, 256, ['bananas_bunch']],
  pot: ['food-and-kitchen', 'pot_enamel_01', 200, 256],
  onion: ['food-and-kitchen', 'yellow_onion', 50, 256],
  pistol: ['weapons', 'service_pistol', 1400, 512, ['service_pistol_pistol_a', 'service_pistol_slide_a', 'service_pistol_hammer_a', 'service_pistol_trigger_a']],
  machete: ['weapons', 'machete', 420, 256],
  bat: ['leisure', 'baseball_bat', 320, 256],
  trunk: ['nature-2', 'island_tree_02', 330, 256, ['island_tree_02_LOD0'], 0],
};

const ATLAS = 2048;
const layers = [], layersN = [];
const taken = new Set();
/* Finds a free square in the shared picture. */
function slot(size) {
  const k = size / 256;
  for (let y = 0; y + k <= 8; y += k) for (let x = 0; x + k <= 8; x += k) {
    let free = true;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (taken.has(`${x + i},${y + j}`)) free = false;
    if (!free) continue;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) taken.add(`${x + i},${y + j}`);
    return [x * 256, y * 256];
  }
  throw new Error('The shared picture is full');
}

const chunks = []; let offset = 0;
const write = (arr) => {
  const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4, at = offset;
  chunks.push(b, Buffer.alloc(pad)); offset += b.length + pad; return at;
};
const index = {};
function simpleBasket(sx, sy, size) {
  const p = [], n = [], t = [], id = [], a = [0.16, 0.12], b = [0.2, 0.155], h = 0.13;
  const face = (q, nn) => { const k = p.length / 3; q.forEach((v, i) => { p.push(...v); n.push(...nn); const u = [[0.06, 0.1], [0.6, 0.1], [0.6, 0.45], [0.06, 0.45]][i]; t.push((sx + u[0] * size) / ATLAS, 1 - (sy + u[1] * size) / ATLAS); }); id.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const s of [1, -1]) {
    face([[-a[0] * s, 0, a[1] * s], [a[0] * s, 0, a[1] * s], [b[0] * s, h, b[1] * s], [-b[0] * s, h, b[1] * s]], [0, 0.2, s]);
    face([[a[0] * s, 0, a[1] * s], [a[0] * s, 0, -a[1] * s], [b[0] * s, h, -b[1] * s], [b[0] * s, h, b[1] * s]], [s, 0.2, 0]);
  }
  face([[-b[0], h * 0.7, b[1]], [b[0], h * 0.7, b[1]], [b[0], h * 0.7, -b[1]], [-b[0], h * 0.7, -b[1]]], [0, 1, 0]);
  return { n: p.length / 3, tris: id.length / 3, pos: write(new Float32Array(p)), nor: write(new Float32Array(n)), uv: write(new Float32Array(t)), idx: write(new Uint16Array(id)) };
}

// Big pictures are placed first so the small ones fill the gaps.
for (const [name, [repo, model, tris, size, only, prim]] of Object.entries(PROPS).sort((a, b) => b[1][3] - a[1][3])) {
  const dir = `${SRC}/polyhaven-models-${repo}/${model}/1k`;
  const file = fs.readdirSync(dir).find((f) => f.endsWith('.gltf'));
  const g = JSON.parse(fs.readFileSync(`${dir}/${file}`));
  const bin = fs.readFileSync(path.join(dir, g.buffers[0].uri));
  const read = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], s = T.BYTES_PER_ELEMENT * n;
    const o = (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || s, out = new T(a.count * n);
    for (let k = 0; k < a.count; k++) out.set(new T(bin.buffer.slice(bin.byteOffset + o + k * st, bin.byteOffset + o + k * st + s)), k * n);
    return out;
  };

  const pos = [], nor = [], uv = [], idx = []; let material = null, origin = null;
  for (const node of g.nodes) {
    if (node.mesh === undefined || (only && !only.includes(node.name))) continue;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])));
    origin ??= only ? new THREE.Vector3(...(node.translation ?? [0, 0, 0])) : new THREE.Vector3();
    const nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3();
    g.meshes[node.mesh].primitives.forEach((p, pi) => {
      if (prim !== undefined && pi !== prim) return;
      if (g.materials[p.material].alphaMode === 'BLEND') return;
      material ??= g.materials[p.material];
      const base = pos.length / 3, P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), U = read(p.attributes.TEXCOORD_0);
      for (let i = 0; i < P.length / 3; i++) {
        v.fromArray(P, i * 3).applyMatrix4(m).sub(origin); pos.push(v.x, v.y, v.z);
        v.fromArray(N, i * 3).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        uv.push(U[i * 2], U[i * 2 + 1]);
      }
      for (const i of read(p.indices)) idx.push(i + base);
    });
  }

  const P = new Float32Array(pos), att = new Float32Array(pos.length / 3 * 5);
  for (let i = 0; i < pos.length / 3; i++) att.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  const [res] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), P, 3, att, 5, [0.15, 0.15, 0.15, 0.6, 0.6], null, tris * 3, 0.6, []);

  // put the photo in the shared picture, already darkened in its creases
  const [sx, sy] = slot(size), tex = (i) => path.join(dir, g.images[g.textures[i].source].uri), pbr = material.pbrMetallicRoughness;
  let colour = sharp(tex(pbr.baseColorTexture.index)).resize(size, size).removeAlpha();
  if (pbr.metallicRoughnessTexture) {
    const ao = await sharp(tex(pbr.metallicRoughnessTexture.index)).resize(size, size).extractChannel(0).linear(0.8, 51).toColourspace('srgb').png().toBuffer();
    colour = colour.composite([{ input: ao, blend: 'multiply' }]);
  }
  layers.push({ input: await colour.png().toBuffer(), left: sx, top: sy });
  if (material.normalTexture) layersN.push({ input: await sharp(tex(material.normalTexture.index)).resize(size / 2, size / 2).removeAlpha().png().toBuffer(), left: sx / 2, top: sy / 2 });


  // The woven basket has thousands of strands. A plain tapered box wearing the
  // photo of the weave looks the same from a metre away and costs 20 triangles.
  if (name === 'basket') {
    index.basket = simpleBasket(sx, sy, size);
    continue;
  }

  const map = new Map(), V = [], I = new Uint16Array(res.length);
  res.forEach((i, k) => { let j = map.get(i); if (j === undefined) { j = V.length; map.set(i, j); V.push(i); } I[k] = j; });
  const e = 1.5 / size, op = new Float32Array(V.length * 3), on = new Float32Array(V.length * 3), ou = new Float32Array(V.length * 2);
  V.forEach((i, k) => {
    op.set(pos.slice(i * 3, i * 3 + 3), k * 3); on.set(nor.slice(i * 3, i * 3 + 3), k * 3);
    const u = Math.min(1 - e, Math.max(e, uv[i * 2] - Math.floor(uv[i * 2] - 1e-6))), w = Math.min(1 - e, Math.max(e, uv[i * 2 + 1] - Math.floor(uv[i * 2 + 1] - 1e-6)));
    ou.set([(sx + u * size) / ATLAS, 1 - (sy + w * size) / ATLAS], k * 2);
  });
  index[name] = { n: V.length, tris: I.length / 3, pos: write(op), nor: write(on), uv: write(ou), idx: write(I) };
  console.log(name, idx.length / 3, '->', I.length / 3);
}

await sharp({ create: { width: ATLAS, height: ATLAS, channels: 3, background: '#777' } }).composite(layers).jpeg({ quality: 80, mozjpeg: true }).toFile(`${OUT}props.jpg`);
await sharp({ create: { width: ATLAS / 2, height: ATLAS / 2, channels: 3, background: { r: 128, g: 128, b: 255 } } }).composite(layersN).jpeg({ quality: 82, mozjpeg: true }).toFile(`${OUT}props_n.jpg`);
fs.writeFileSync(`${OUT}props.bin`, Buffer.concat(chunks));
fs.writeFileSync(`${OUT}props.json`, JSON.stringify(index));
