/**
 * build-textures.mjs
 * ------------------------------------------------------------------
 * Takes the original CC0 photo textures (Poly Haven / ambientCG) and
 * shrinks them into small JPGs a phone can load quickly.
 *
 * Usage: node tools/build-textures.mjs <folder-with-source-repos>
 */
import sharp from 'sharp';
import fs from 'node:fs';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const SRC = process.argv[2];
const OUT = new URL('../public/assets/', import.meta.url).pathname;

fs.mkdirSync(OUT, { recursive: true });

/* name -> [colour photo, normal map, output size] */
const ph = (repo, name) => [
  `${repo}/${name}/1k/${name}_diff_1k.jpg`,
  `${repo}/${name}/1k/${name}_nor_gl_1k.jpg`,
];
const acg = (name) => [
  `ambientcg-materials-asphalt/${name}/1K-JPG/${name}_1K-JPG_Color.jpg`,
  `ambientcg-materials-asphalt/${name}/1K-JPG/${name}_1K-JPG_NormalGL.jpg`,
];

const MATERIALS = {
  asphalt: [...acg('Asphalt013'), 1024],
  dirt: [...ph('polyhaven-textures-ground-and-terrain', 'dirt_floor'), 1024],
  plaster: [...ph('polyhaven-textures-concrete-2', 'grey_plaster_03'), 768],
  concrete: [...ph('polyhaven-textures-concrete-2', 'dirty_concrete'), 768],
  zinc: [...ph('ph-metal', 'rusty_corrugated_iron'), 768],
  shutter: [...ph('ph-metal', 'painted_metal_shutter'), 512],
};

for (const [name, [colour, normal, size]] of Object.entries(MATERIALS)) {
  let img = sharp(`${SRC}/${colour}`).resize(size, size);

  // Wall plaster is tinted in the game (yellow, blue, pink houses...),
  // so its own colour is removed and it is brightened to near white.
  // (Done in two passes because sharp always runs "normalise" last.)
  if (name === 'plaster' || name === 'shutter') {
    const flat = await img.grayscale().normalise({ lower: 2, upper: 98 }).toColourspace('srgb').png().toBuffer();
    img = name === 'plaster' ? sharp(flat).linear(0.34, 160) : sharp(flat).linear(0.55, 100);
  }

  await img.jpeg({ quality: 74, mozjpeg: true }).toFile(`${OUT}${name}.jpg`);
  await sharp(`${SRC}/${normal}`)
    .resize(size / 2, size / 2)
    .jpeg({ quality: 78, mozjpeg: true })
    .toFile(`${OUT}${name}_n.jpg`);
}

/* ---- Peeling paint: mixed into house walls where the paint is old ---- */
const PEEL = 'ambientcg-materials-painted-plaster/PaintedPlaster015/1K-JPG/PaintedPlaster015_1K-JPG';
await sharp(`${SRC}/${PEEL}_Color.jpg`).resize(768, 768).jpeg({ quality: 76, mozjpeg: true }).toFile(`${OUT}peel.jpg`);
await sharp(`${SRC}/${PEEL}_NormalGL.jpg`).resize(512, 512).jpeg({ quality: 78, mozjpeg: true }).toFile(`${OUT}peel_n.jpg`);

/* ---- Skies: HDR photo -> normal JPG, only the half above the horizon ---- */
async function sky(file, out, exposure) {
  const buf = fs.readFileSync(`${SRC}/${file}`);
  const hdr = new HDRLoader().setDataType(THREE.FloatType)
    .parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const { width: w, height: h, data } = hdr;
  const half = Math.round(h * 0.53);
  const px = Buffer.alloc(w * half * 3);

  for (let i = 0; i < w * half; i++) {
    for (let c = 0; c < 3; c++) {
      const v = data[i * 4 + c] * exposure;
      const mapped = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
      px[i * 3 + c] = Math.min(255, Math.max(0, Math.pow(Math.min(1, mapped), 1 / 2.2) * 255));
    }
  }
  await sharp(px, { raw: { width: w, height: half, channels: 3 } })
    .resize(2048, 543, { fit: 'fill' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(`${OUT}${out}.jpg`);
}
const S = 'polyhaven-hdris-pure-skies';
await sky(`${S}/kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_2k.hdr`, 'sky_day', 0.75);
await sky(`${S}/quarry_01_puresky/quarry_01_puresky_2k.hdr`, 'sky_dusk', 0.75);

/* ---- Cloth: soft wrinkles + fine weave, generated here ---- */
const N = 512;
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const grid = (f) => Array.from({ length: f * f }, rnd);
const layers = [3, 5, 9, 17].map((f) => [f, grid(f)]);
const smooth = (t) => t * t * (3 - 2 * t);
function noise([f, g], x, y) {
  const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y);
  const u = smooth(X - i), v = smooth(Y - j);
  const at = (a, b) => g[((b % f) + f) % f * f + ((a % f) + f) % f];
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}
const height = new Float32Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = x / N, v = y / N;
  // "Ridged" noise gives fold lines instead of round bumps.
  const warp = noise(layers[0], u, v) * 0.35;
  const r1 = 1 - Math.abs(noise(layers[1], u + warp, v) * 2 - 1);
  const r2 = 1 - Math.abs(noise(layers[2], u, v + warp) * 2 - 1);
  height[y * N + x] = r1 * r1 * 1.0 + r2 * r2 * 0.35 + noise(layers[3], u, v) * 0.12;
}
const nrm = Buffer.alloc(N * N * 3);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const h = (a, b) => height[((b + N) % N) * N + ((a + N) % N)];
  const dx = (h(x - 1, y) - h(x + 1, y)) * 3.2, dy = (h(x, y + 1) - h(x, y - 1)) * 3.2;
  const weave = ((x + y) & 1 ? 0.05 : -0.05);
  const l = Math.hypot(dx + weave, dy, 1);
  const o = (y * N + x) * 3;
  nrm[o] = ((dx + weave) / l * 0.5 + 0.5) * 255;
  nrm[o + 1] = (dy / l * 0.5 + 0.5) * 255;
  nrm[o + 2] = (1 / l * 0.5 + 0.5) * 255;
}
await sharp(nrm, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 85 }).toFile(`${OUT}cloth_n.jpg`);
console.log('textures ready');
