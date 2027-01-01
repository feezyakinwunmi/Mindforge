/**
 * crowd.js
 * ------------------------------------------------------------------
 * The background crowd. A phone can only animate a few full people, so:
 *
 *   - everybody far from you is an "extra". All extras who wear the same
 *     outfit are drawn in one go, and their moves come from a picture that
 *     holds every bone of every animation frame.
 *   - when you come close, the extra turns into a full Person (people-ai.js)
 *     in the same clothes, who can talk, run, fight and drop money.
 *   - when you walk away, they turn back into an extra.
 */
import * as THREE from 'three';
import { Character, randomLook, crowdMaterial, crowdDepth, crowdParts, asset } from './people.js';
import { Person, LOOPS, say } from './people-ai.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* Animation: [frames kept, seconds the whole move takes] */
const MOVES = { idle: [20, 2.5], talk: [26, 2.92], walk: [24, 1.33], sprint: [14, 0.67], drive: [1, 1], sit: [1, 1] };
const ROOM = 72;          // the most extras one outfit can show at a time
const CLOSE = 12;         // metres: nearer than this they become full people
const LET_GO = 17;        // metres: further than this they become extras again
const FAR_BODY = 21;      // metres: after this the lightest body is used

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const frustum = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(), 1.1), view = new THREE.Matrix4();

export class Crowd {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.sets = [];
    this.fullLimit = 9;
  }

  async load() {
    const [index, bin] = await Promise.all([
      fetch(asset('crowd.json')).then((r) => r.json()),
      fetch(asset('crowd.bin')).then((r) => r.arrayBuffer()),
    ]);
    this.index = index;
    this.bin = bin;
  }

  /* ================================================================
   * Setting up
   * ================================================================ */

  /** Writes the bones of every frame of every move into one picture per body type. */
  bake(body) {
    const ch = new Character({ ...randomLook(body), size: 1, width: 1 }, 'low');
    const bones = ch.skeleton.bones.length, frames = Object.values(MOVES).reduce((s, [n]) => s + n, 0);
    const data = new Float32Array(bones * 4 * frames * 4), m = new THREE.Matrix4();
    let row = 0;
    this.rows = {};
    for (const [name, [n]] of Object.entries(MOVES)) {
      this.rows[name] = row;
      const clip = ch.play(name, { fade: 0, restart: true }).getClip();
      for (const [other, action] of Object.entries(ch.actions)) if (other !== name) action.stop();
      for (let f = 0; f < n; f++) {
        ch.mixer.setTime(0);
        ch.current.time = (f / n) * clip.duration;
        ch.update(0);
        ch.group.updateMatrixWorld(true);
        ch.skeleton.bones.forEach((bone, b) => {
          m.multiplyMatrices(bone.matrixWorld, ch.skeleton.boneInverses[b]).toArray(data, (row * bones * 4 + b * 4) * 4);
        });
        row++;
      }
    }
    ch.dispose();
    const t = new THREE.DataTexture(data, bones * 4, frames, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
  }

  build(shadows) {
    const poses = { male: this.bake('male'), female: this.bake('female') };
    this.index.forEach((o) => {
      const base = crowdParts(o.look.body, o.parts), mat = crowdMaterial(o.look.body, poses[o.look.body]), depth = crowdDepth(poses[o.look.body]);
      const levels = ['near', 'far'].map((level) => {
        const g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'extra']) g.setAttribute(k, base.attributes[k]);
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.bin, o[level].at, o[level].count), 1));
        const tint = {};
        for (const k of ['iSkin', 'iTop', 'iBottom', 'iAccent']) {
          tint[k] = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
          tint[k].setUsage(THREE.DynamicDrawUsage);
          g.setAttribute(k, tint[k]);
        }
        const mesh = new THREE.InstancedMesh(g, mat, ROOM);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.customDepthMaterial = depth;
        mesh.castShadow = shadows;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.g.scene.add(mesh);
        return { mesh, tint };
      });
      const light = new THREE.BufferGeometry(); // the same light body, for full people on weaker phones
      for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'extra']) light.setAttribute(k, base.attributes[k]);
      light.setIndex(levels[0].mesh.geometry.index);
      light.boundingSphere = base.boundingSphere;
      this.sets.push({ look: o.look, levels, light });
    });
  }

  /** A random person who wears one of the ready-made outfits. */
  dress(wanted = null) {
    let set = Math.floor(Math.random() * this.index.length);
    if (wanted) { const fits = this.index.map((o, i) => i).filter((i) => this.index[i].look.body === wanted); set = pick(fits); }
    const o = this.index[set].look, look = { ...randomLook(o.body), ...o };
    look.bottomPattern = o.bottom === 'wrapper' ? 1 : 0;
    const colour = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
    return { set, look, skin: colour(look.skin, 1.62), top: colour(look.topColour), bottom: colour(look.bottomColour), accent: colour(look.accent) };
  }

  /** Someone who stays in one place. move: idle, talk, sit or drive (on a bike). */
  stand(x, y, z, yaw, move = Math.random() < 0.5 ? 'idle' : 'talk', extra = {}) {
    const e = { ...this.dress(extra.body), x, y, z, yaw, move, phase: Math.random(), walker: false, full: null, away: 0, ...extra };
    if (extra.vest) { e.look.topColour = extra.vest; e.look.accent = '#d8dccf'; e.look.topPattern = 4; e.top.set(extra.vest); e.accent.set('#d8dccf'); }
    this.list.push(e);
    return e;
  }

  /** Someone who walks round and round a block. */
  walker() {
    const loop = pick(LOOPS), i = Math.floor(Math.random() * 4), a = loop[i], b = loop[(i + 1) % 4], t = Math.random(), dir = Math.random() < 0.5 ? 1 : 3;
    this.list.push({
      ...this.dress(), walker: true, loop, dir, corner: dir === 1 ? (i + 1) % 4 : i, off: rand(-0.6, 0.6), pace: rand(1.05, 1.6),
      x: a[0] + (b[0] - a[0]) * t, y: 0.16, z: a[1] + (b[1] - a[1]) * t, yaw: 0, move: 'walk', phase: Math.random(), full: null, away: 0, fear: 0,
    });
  }

  /** People who hear trouble start running. */
  panic(x, z, reach = 30) {
    for (const e of this.list) if (e.walker && Math.hypot(e.x - x, e.z - z) < reach) e.fear = rand(5, 10);
  }

  /* ================================================================
   * Every frame
   * ================================================================ */
  update(dt) {
    const g = this.g, here = g.here, cam = g.camera;
    let full = this.list.reduce((s, e) => s + (e.full ? 1 : 0), 0), changed = false;

    for (const e of this.list) {
      if (e.full) { this.watch(e, here); continue; }
      if (e.away > 0) { e.away -= dt; if (e.away <= 0 && Math.hypot(e.x - here.x, e.z - here.z) < 45) e.away = 5; continue; }

      if (e.walker) {
        e.fear -= dt;
        const speed = e.fear > 0 ? 4.4 : e.pace, c = e.loop[e.corner], n = e.loop[(e.corner + e.dir) % 4], dx = c[0] + e.off - e.x, dz = c[1] + e.off - e.z, l = Math.hypot(dx, dz);
        if (l < 1) e.corner = (e.corner + e.dir) % 4;
        else { e.x += (dx / l) * speed * dt; e.z += (dz / l) * speed * dt; const want = Math.atan2(dx, dz), turn = ((want - e.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; e.yaw += turn * Math.min(1, dt * 7); }
        e.move = e.fear > 0 ? 'sprint' : 'walk';
      }
      const on = e.bike; // a rider waiting on a parked okada
      if (on && (on.driver || Math.hypot(on.x - e.x, on.z - e.z) > 1)) { this.thrownOff(e); continue; }

      const d = Math.hypot(e.x - here.x, e.z - here.z);
      if (d < CLOSE && !changed && full < this.fullLimit && e.move !== 'drive' && e.move !== 'sit') { this.wake(e); changed = true; full++; }
    }
    this.fill(cam);
  }

  /** Turns an extra into a full person. */
  wake(e) {
    const n = (e.full = new Person(this.g, 'civil', { ...e.look }));
    n.p.set(e.x, e.y, e.z); n.yaw = e.yaw; n.extra = true;
    if (e.walker) Object.assign(n, { loop: e.loop, dir: e.dir, corner: e.corner, off: e.off, pace: e.pace, mood: e.fear > 0 ? 'flee' : 'walk', timer: e.fear > 0 ? e.fear : rand(6, 20), fx: this.g.here.x, fz: this.g.here.z });
    else Object.assign(n, { mood: 'sell', stay: true, brave: e.move === 'talk' ? 0.6 + Math.random() * 0.1 : 0.2 });
    if (this.g.quality.level !== 'high') n.ch.mesh.geometry = this.sets[e.set].light;
    n.dist = CLOSE;
    n.ch.play(e.walker ? 'walk' : e.move, { fade: 0 });
    n.ch.mixer.update(e.phase * 1.3);
    n.update(0.001);
    this.g.people.push(n);
  }

  /** Decides when a full person can go back to being an extra. */
  watch(e, here) {
    const n = e.full, calm = n.mood === 'walk' || n.mood === 'chat' || n.mood === 'sell';
    if (n.dead || n.gone || n.mood === 'down') { e.full = null; e.away = 60; n.stay = false; if (!n.dead) n.gone = true; return; }
    if (!calm && !e.walker) { n.stay = false; n.extra = false; e.full = null; e.away = 60; return; } // they left their spot
    if (!calm || Math.hypot(n.p.x - here.x, n.p.z - here.z) < LET_GO) return;
    if (e.walker) Object.assign(e, { x: n.p.x, z: n.p.z, corner: n.corner, yaw: n.yaw, fear: 0 });
    e.full = null;
    n.dead = true;
  }

  /** You took the bike somebody was sitting on. */
  thrownOff(e) {
    const g = this.g, n = new Person(g, 'civil', { ...e.look });
    n.p.set(e.x + Math.cos(e.yaw) * 1.1, 0.1, e.z - Math.sin(e.yaw) * 1.1);
    Object.assign(n, { mood: 'flee', timer: 9, fx: g.here.x, fz: g.here.z });
    g.people.push(n);
    n.bubble(say('jacked'));
    e.away = 1e9;
  }

  /** Hands the visible extras to the graphics chip. */
  fill(cam) {
    frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const s of this.sets) for (const l of s.levels) l.n = 0;
    const t = this.g.time, cx = cam.position.x, cz = cam.position.z;
    for (const e of this.list) {
      if (e.full || e.away > 0) continue;
      const d = Math.hypot(e.x - cx, e.z - cz);
      if (d > this.reach) continue;
      ball.center.set(e.x, e.y + 0.95, e.z);
      if (d > 6 && !frustum.intersectsSphere(ball)) continue;
      const L = this.sets[e.set].levels[d > FAR_BODY * this.detail ? 1 : 0];
      if (L.n >= ROOM) continue;
      const i = L.n++, [frames, length] = MOVES[e.move], rate = e.move === 'walk' ? e.pace / 1.35 : 1, k = e.look;
      const frame = this.rows[e.move] + Math.floor(((t * rate) / length + e.phase) % 1 * frames);
      L.mesh.setMatrixAt(i, M.compose(P.set(e.x, e.y, e.z), Q.setFromAxisAngle(UP, e.yaw), S.set(k.size * k.width, k.size, k.size * k.width)));
      L.tint.iSkin.setXYZW(i, e.skin.r, e.skin.g, e.skin.b, frame);
      L.tint.iTop.setXYZW(i, e.top.r, e.top.g, e.top.b, k.topPattern ?? 0);
      L.tint.iBottom.setXYZW(i, e.bottom.r, e.bottom.g, e.bottom.b, k.bottomPattern ?? 0);
      L.tint.iAccent.setXYZW(i, e.accent.r, e.accent.g, e.accent.b, 0);
    }
    for (const s of this.sets) for (const { mesh, tint, n } of s.levels.map((l) => ({ ...l }))) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (!n) continue;
      mesh.instanceMatrix.needsUpdate = true;
      for (const a of Object.values(tint)) a.needsUpdate = true;
    }
  }

  /** How many extras to keep, set from the picture quality. */
  setLevel(level) {
    const L = { low: { walkers: 16, keep: 0.5, reach: 48, detail: 0.5, full: 5 }, medium: { walkers: 34, keep: 0.85, reach: 75, detail: 0.8, full: 8 }, high: { walkers: 50, keep: 1, reach: 100, detail: 1, full: 10 } }[level];
    this.reach = L.reach; this.detail = L.detail; this.fullLimit = L.full;
    const now = this.list.filter((e) => e.walker);
    for (let i = now.length; i < L.walkers; i++) this.walker();
    now.slice(L.walkers).forEach((e) => { if (e.full) e.full.dead = true; this.list.splice(this.list.indexOf(e), 1); });
    this.list.forEach((e, i) => { if (!e.walker && !e.bike) e.away = (i * 0.618) % 1 < L.keep ? (e.away > 1e8 ? 0 : e.away) : 2e9; });
  }
}
