/**
 * props.js
 * Loads the scanned real-world objects made by tools/build-props.mjs
 * (generators, chairs, drums, guns...) and hands out their shapes.
 * Every prop shares one picture and one material.
 */
import * as THREE from 'three';
import { asset } from './people.js';

const store = { geo: {}, material: null, crown: null };

export async function loadProps() {
  const loader = new THREE.TextureLoader();
  const [index, bin, map, normalMap] = await Promise.all([
    fetch(asset('props.json')).then((r) => r.json()),
    fetch(asset('props.bin')).then((r) => r.arrayBuffer()),
    loader.loadAsync(asset('props.jpg')),
    loader.loadAsync(asset('props_n.jpg')),
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  for (const [name, p] of Object.entries(index)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, p.pos, p.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bin, p.nor, p.n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, p.uv, p.n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, p.idx, p.tris * 3), 1));
    store.geo[name] = g;
  }
  store.maps = { map, normalMap };
  store.material = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.62, metalness: 0.05 });
}

export const propGeometry = (name) => store.geo[name];
export const propMaps = () => store.maps;

/** A single loose prop, for things you can hold or pick up. */
export function propMesh(name) {
  const m = new THREE.Mesh(store.geo[name], store.material);
  m.castShadow = true;
  return m;
}
