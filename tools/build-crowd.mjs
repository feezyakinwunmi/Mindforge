/**
 * build-crowd.mjs
 * ------------------------------------------------------------------
 * The street needs far more people than a phone can animate one by one.
 * This makes two light versions of eight ready-made outfits. Only the lists
 * of triangles are stored: the corners are shared with people.bin.
 *
 * Writes: crowd.json, crowd.bin
 * Usage:  node tools/build-crowd.mjs      (after build-people.mjs)
 */
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const DIR = new URL('../public/assets/', import.meta.url).pathname;
const index = JSON.parse(fs.readFileSync(`${DIR}people.json`));
const file = fs.readFileSync(`${DIR}people.bin`);
const bin = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);

/* body, top, bottom, hair, shoes. */
const OUTFITS = [
  ['male', 'tee', 'trousers', 'lowcut', 'sneakers'],
  ['male', 'tee', 'shorts', 'lowcut', 'slides'],
  ['male', 'longSleeve', 'trousers', 'cap', 'slides'],
  ['male', 'tee', 'trousers', 'afro', 'sneakers'],
  ['female', 'tee', 'wrapper', 'gele', 'slides'],
  ['female', 'tee', 'wrapper', 'bun', 'slides'],
  ['female', 'tee', 'trousers', 'afro', 'sneakers'],
  ['female', 'tee', 'wrapper', 'lowcut', 'slides'],
];
const KEEP = { near: 0.30, far: 0.085 };

const chunks = [], out = [];
let at = 0;
for (const [body, top, bottom, hair, shoes] of OUTFITS) {
  const parts = ['eyes', top === 'longSleeve' ? 'skinForearm' : 'skinTop', top, bottom, shoes];
  if (bottom !== 'trousers' || shoes === 'slides') parts.push('skinLegs');
  if (hair === 'cap') parts.push('lowcut', 'cap'); else parts.push(hair);

  const src = parts.map((n) => index.bodies[body].parts[n].low);
  const entry = { look: { body, top, bottom, hair, shoes }, parts };
  for (const [level, keep] of Object.entries(KEEP)) {
    const list = [];
    let base = 0;
    src.forEach((p, k) => {
      const idx = Uint32Array.from(new Uint16Array(bin, p.idx, p.tris * 3)), pos = new Float32Array(bin, p.pos, p.n * 3);
      // Heads and hands carry far more detail than cloth, so they can lose more.
      const share = parts[k].startsWith('skin') ? keep * (level === 'near' ? 1.0 : 0.66) : keep * 1.5;
      const want = Math.max(36, Math.floor(p.tris * share) * 3);
      let [less] = MeshoptSimplifier.simplify(idx, pos, 3, want, level === 'far' ? 0.5 : 0.06, level === 'far' ? ['Permissive'] : []);
      if (less.length > want * 1.5) [less] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, want, level === 'far' ? 0.5 : 0.08);
      for (const i of less) list.push(i + base);
      base += p.n;
    });
    const a = Uint16Array.from(list);
    entry[level] = { at, count: a.length };
    chunks.push(Buffer.from(a.buffer));
    at += a.byteLength;
  }
  out.push(entry);
  console.log(body, top, bottom, hair, 'near', entry.near.count / 3, 'far', entry.far.count / 3);
}
fs.writeFileSync(`${DIR}crowd.bin`, Buffer.concat(chunks));
fs.writeFileSync(`${DIR}crowd.json`, JSON.stringify(out));
console.log('crowd.bin', at, 'bytes');
