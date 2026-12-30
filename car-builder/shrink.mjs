// Makes the car files small: fewer triangles where nobody can tell, then packed.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplifyPrimitive, dedup, prune, meshopt, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import fs from 'fs';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const tris = (d) => d.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
fs.mkdirSync('../site/cars', { recursive: true });
for (const name of ['saloon', 'executive', 'suv', 'large', 'minibus']) {
  const d = await io.read(`../out/${name}-full.glb`); const a = tris(d);
  await d.transform(weld());
  // paint, seals and glass keep their exact edges, so door lines stay clean. Everything else can lose more
  for (const m of d.getRoot().listMeshes()) for (const prim of m.listPrimitives()) {
    const body = prim.getMaterial().getName() === 'paint';
    const edge = ['paint', 'dark', 'glass', 'red', 'trim'].includes(prim.getMaterial().getName());
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: body ? 0.5 : edge ? 0.25 : 0.12, error: body ? 0.00003 : edge ? 0.00012 : 0.0005, lockBorder: edge });
  }
  await d.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeColor: 8 }));
  const bin = await io.writeBinary(d); fs.writeFileSync(`../out/${name}.glb`, bin);
  const shadow = fs.readFileSync(`../out/${name}-shadow.png`).toString('base64');
  fs.writeFileSync(`../site/cars/${name}.json`, JSON.stringify({ shadow, model: Buffer.from(bin).toString('base64') }));
  console.log(name, a, '->', tris(d), (bin.length / 1024).toFixed(0) + ' KB', d.getRoot().listNodes().length);
}
