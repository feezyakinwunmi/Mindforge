/**
 * items.js
 * ------------------------------------------------------------------
 * Everything you can pick up, carry in your bag, use or sell.
 * To add a new item, add one line to ITEMS.
 *
 * weapon: damage, reach (metres), uses before it breaks (0 = never)
 * gun:    damage, reach, seconds between shots
 * use:    what happens when you use it: health and energy it gives
 * worth:  what Grace Gadgets pays you for one
 */
import * as THREE from 'three';
import { propMesh } from './props.js';

export const ITEMS = {
  bottle: { name: 'Bottle', note: 'Breaks after a few hits', weapon: { damage: 30, reach: 2.0, uses: 3 }, worth: 50 },
  plank: { name: 'Plank', note: 'Heavy, breaks in the end', weapon: { damage: 24, reach: 2.2, uses: 9 }, worth: 100 },
  bat: { name: 'Bat', note: 'Strong and never breaks', weapon: { damage: 32, reach: 2.25, uses: 0 }, worth: 4000 },
  machete: { name: 'Cutlass', note: 'People will run when they see it', weapon: { damage: 42, reach: 2.15, uses: 0, scary: true }, worth: 6000 },
  pistol: { name: 'Pistol', note: 'Needs bullets', gun: { damage: 46, reach: 34, wait: 0.36 }, worth: 45000, price: 90000 },
  bullets: { name: 'Bullets', note: 'For the pistol', worth: 250, price: 500, pack: 12 },
  water: { name: 'Pure water', note: '+15 energy', use: { en: 15, hp: 2 }, worth: 20, price: 100 },
  gala: { name: 'Sausage roll', note: '+30 energy', use: { en: 30, hp: 4 }, worth: 100, price: 400 },
  firstaid: { name: 'First aid kit', note: '+60 health', use: { en: 0, hp: 60 }, worth: 1500, price: 3500 },
  phone: { name: 'Phone', note: 'Grace Gadgets will buy it', worth: 28000 },
  chain: { name: 'Gold chain', note: 'Worth good money', worth: 65000 },
  watch: { name: 'Wristwatch', note: 'Worth some money', worth: 15000 },
};

const mat = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Builds the object you see on the ground or in your hand. */
export function itemMesh(id) {
  const box = (x, y, z, m) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
  let m;
  if (id === 'bottle') {
    const pts = [[0.001, 0], [0.033, 0], [0.034, 0.15], [0.014, 0.2], [0.013, 0.26], [0.001, 0.26]].map(([x, y]) => new THREE.Vector2(x, y));
    m = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), mat('#1f4a1c', 0.08, 0.1));
  } else if (id === 'plank') { m = box(0.07, 0.95, 0.035, mat('#8a6540', 0.9)); m.geometry.translate(0, 0.32, 0); }
  else if (id === 'bat') { m = propMesh('bat'); m.geometry = m.geometry.clone().translate(0, 0.14, 0); }
  else if (id === 'machete') { m = propMesh('machete'); m.geometry = m.geometry.clone().translate(0, 0.1, 0); }
  else if (id === 'pistol') m = propMesh('pistol');
  else if (id === 'cash') {
    m = new THREE.Group();
    for (let i = 0; i < 3; i++) { const n = box(0.16, 0.014, 0.075, mat(['#3f8f5a', '#4a9a66', '#a5743f'][i], 0.9)); n.position.set((i - 1) * 0.02, 0.01 + i * 0.015, 0); n.rotation.y = i * 0.5; n.castShadow = true; m.add(n); }
  } else if (id === 'chain') m = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 6, 24), mat('#ffb92e', 0.22, 0.9));
  else if (id === 'watch') m = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.011, 6, 16), mat('#c9ccd2', 0.25, 0.9));
  else if (id === 'phone') m = box(0.075, 0.012, 0.15, mat('#101319', 0.12, 0.3));
  else if (id === 'bullets') m = box(0.12, 0.05, 0.08, mat('#a5392a', 0.8));
  else if (id === 'firstaid') { m = box(0.3, 0.14, 0.2, mat('#f1efe8', 0.5)); const a = box(0.12, 0.145, 0.035, mat('#d12a1f')), c = box(0.035, 0.145, 0.12, mat('#d12a1f')); m.add(a, c); }
  else if (id === 'parcel') { m = propMesh('carton'); m.geometry = m.geometry.clone().translate(0, -0.18, 0); }
  else if (id === 'trash') m = propMesh('trashbag');
  else m = box(0.14, 0.05, 0.1, mat(id === 'water' ? '#a9d8ee' : '#d8902a', 0.3));
  m.castShadow = true;
  return m;
}

/* ================================================================
 * The bag
 * ================================================================ */
export class Bag {
  constructor(data) { this.data = data; }              // { id: how many }
  has(id) { return this.data[id] || 0; }
  add(id, n = 1) { this.data[id] = this.has(id) + n; }
  take(id, n = 1) { this.data[id] = Math.max(0, this.has(id) - n); if (!this.data[id]) delete this.data[id]; }
  list() { return Object.keys(ITEMS).filter((id) => this.has(id)); }
  weapons() { return this.list().filter((id) => ITEMS[id].weapon || ITEMS[id].gun); }
}
