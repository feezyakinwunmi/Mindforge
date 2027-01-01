/**
 * people.js
 * ------------------------------------------------------------------
 * Loads the human bodies made by tools/build-people.mjs and turns them
 * into animated characters. Each person is ONE mesh with ONE material,
 * which keeps the game fast on phones even in a crowded street.
 */
import * as THREE from 'three';

/* Must match the REGION list in tools/build-people.mjs */
const REGION = { skin: 0, top: 1, bottom: 2, shoe: 3, hair: 4, eye: 5, hat: 6 };

const lib = { ready: false };

/* In the one-file version of the game, pictures and numbers are packed inside the page. */
export const asset = (name) => window.ONA_ASSETS?.[name] ?? `assets/${name}`;

/* ================================================================
 * Loading
 * ================================================================ */
export async function loadPeople() {
  const tex = new THREE.TextureLoader();
  const [index, bin, male, female, cloth] = await Promise.all([
    fetch(asset('people.json')).then((r) => r.json()),
    fetch(asset('people.bin')).then((r) => r.arrayBuffer()),
    tex.loadAsync(asset('skin_male.jpg')),
    tex.loadAsync(asset('skin_female.jpg')),
    tex.loadAsync(asset('cloth_n.jpg')),
  ]);
  for (const t of [male, female]) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
  }
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
  cloth.repeat.set(2.2, 2.2);

  Object.assign(lib, { index, bin, skin: { male, female }, cloth, ready: true, geoCache: new Map() });
  lib.clips = { near: {}, far: {} };
  for (const c of index.clips) {
    lib.clips.near[c.name] = makeClip(c, index.bones.length);
    lib.clips.far[c.name] = makeClip(c, index.bodyBones);
  }
}

/* Turns the compact animation numbers back into a three.js clip. */
function makeClip(c, boneCount) {
  const total = lib.index.bones.length;
  const q = new Int16Array(lib.bin, c.q, c.frames * total * 4);
  const p = new Float32Array(lib.bin, c.p, c.frames * 3);
  const times = Float32Array.from({ length: c.frames }, (_, i) => (i / (c.frames - 1)) * c.length);
  const tracks = [];

  for (let b = 0; b < boneCount; b++) {
    const values = new Float32Array(c.frames * 4);
    for (let f = 0; f < c.frames; f++) {
      for (let k = 0; k < 4; k++) values[f * 4 + k] = q[(f * total + b) * 4 + k] / 32767;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${lib.index.bones[b][0]}.quaternion`, times, values));
  }
  // Hip movement is stored for a body of hip height 1, and the "hipScale"
  // parent object stretches it to the real height of each person.
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, p.slice()));
  const clip = new THREE.AnimationClip(c.name, c.length, tracks);
  clip.loops = !!c.loop;
  return clip;
}

/* ================================================================
 * Geometry: join the chosen clothes into one mesh
 * ================================================================ */
function buildGeometry(body, partNames, detail) {
  const key = `${body}|${detail}|${partNames.join()}`;
  if (lib.geoCache.has(key)) return lib.geoCache.get(key);

  const parts = partNames.map((n) => lib.index.bodies[body].parts[n][detail]);
  const n = parts.reduce((s, p) => s + p.n, 0);
  const ni = parts.reduce((s, p) => s + p.tris * 3, 0);

  const pos = new Float32Array(n * 3);
  const nor = new Int8Array(n * 4);
  const uv = new Float32Array(n * 2);
  const si = new Uint8Array(n * 4);
  const sw = new Uint8Array(n * 4);
  const ex = new Uint8Array(n * 4);
  const idx = new Uint16Array(ni);
  let v = 0, i = 0;

  for (const p of parts) {
    pos.set(new Float32Array(lib.bin, p.pos, p.n * 3), v * 3);
    nor.set(new Int8Array(lib.bin, p.nor, p.n * 4), v * 4);
    uv.set(new Float32Array(lib.bin, p.uv, p.n * 2), v * 2);
    si.set(new Uint8Array(lib.bin, p.si, p.n * 4), v * 4);
    sw.set(new Uint8Array(lib.bin, p.sw, p.n * 4), v * 4);
    ex.set(new Uint8Array(lib.bin, p.ex, p.n * 4), v * 4);
    const src = new Uint16Array(lib.bin, p.idx, p.tris * 3);
    for (let k = 0; k < src.length; k++) idx[i + k] = src[k] + v;
    v += p.n;
    i += src.length;
  }

  // Far-away people have no finger bones, so fingers follow the hand.
  if (detail === 'low') {
    const { bones, bodyBones } = lib.index;
    for (let k = 0; k < si.length; k++) while (si[k] >= bodyBones) si[k] = bones[si[k]][1];
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setAttribute('extra', new THREE.BufferAttribute(ex, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);
  lib.geoCache.set(key, g);
  return g;
}

/* ================================================================
 * Material: one shader paints skin, cloth, hair, eyes and shoes
 * ================================================================ */

/* "EKO" in cracked yellow ink, for the back of a shirt. */
let print = null;
function printTexture() {
  if (print) return print;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 256; c.height = 170;
  g.textAlign = 'center'; g.fillStyle = '#f0b21c';
  g.font = '900 88px "Arial Black", Impact, Arial, sans-serif'; g.fillText('EKO', 128, 92, 200);
  g.font = '700 22px Arial, sans-serif'; g.fillText('NO DEY CARRY LAST', 128, 130, 200);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.7})`; g.fillRect(Math.random() * 256, Math.random() * 170, 1 + Math.random() * 7, 1); }
  print = new THREE.CanvasTexture(c);
  print.colorSpace = THREE.SRGBColorSpace;
  print.anisotropy = 4;
  return print;
}

function makeMaterial(body) {
  const mat = new THREE.MeshStandardMaterial({
    roughness: 0.8,
    side: THREE.DoubleSide,
    normalMap: lib.cloth,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });
  mat.uniformsRef = {
    uSkin: { value: lib.skin[body] },
    uTint: { value: Array.from({ length: 7 }, () => new THREE.Color(1, 1, 1)) },
    uTint2: { value: new THREE.Color(1, 1, 1) },
    uPattern: { value: new THREE.Vector2(0, 0) }, // x: top pattern, y: bottom pattern
    uPrint: { value: printTexture() }, uPrintOn: { value: 0 }, // words on the back of the shirt
  };

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.uniformsRef);

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 extra;
        varying vec3 vExtra;
        varying vec2 vPUv;
        varying vec3 vRest;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vExtra = vec3(extra.x, extra.y / 127.0, extra.z / 255.0);
        vPUv = uv; vRest = vec3(position.xy, normal.z);`);

    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vExtra;
        varying vec2 vPUv;
        uniform sampler2D uSkin;
        uniform vec3 uTint[7];
        uniform vec3 uTint2;
        uniform vec2 uPattern;
        uniform sampler2D uPrint; uniform float uPrintOn; varying vec3 vRest;
        float pHash(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }

        // Cloth patterns: 1 = Ankara circles, 2 = stripes, 3 = check, 4 = reflective work vest
        vec3 clothPattern(vec3 a, vec3 b, float kind, vec2 uv) {
          if (kind < 0.5) return a;
          if (kind < 1.5) {
            vec2 c = uv * 10.0; c.x += 0.5 * mod(floor(c.y), 2.0);
            vec2 f = fract(c) - 0.5; float r = length(f), an = atan(f.y, f.x);
            float petal = step(r, 0.30 + 0.11 * cos(an * 8.0));
            float ring = step(0.13, r) * step(r, 0.19);
            vec3 col = mix(a, b, petal);
            col = mix(col, vec3(0.93, 0.86, 0.66), ring);
            return mix(col, a * 0.35, step(r, 0.06) + step(0.47, r) * 0.6);
          }
          if (kind < 2.5) return mix(a, b, step(0.5, fract(uv.y * 15.0)));
          if (kind < 3.5) {
            vec2 s = step(0.5, fract(uv * 14.0));
            return mix(a, b, (s.x + s.y) * 0.5);
          }
          return mix(a, vec3(0.85, 0.87, 0.82), step(0.78, fract(uv.y * 5.0)));
        }`)
      .replace('#include <map_fragment>', `
        float region = floor(vExtra.x + 0.5);
        float shade = vExtra.y;
        float partRough = 0.86;
        float foldStrength = 1.0;
        vec3 col = vec3(1.0);
        if (region < 0.5) {
          col = texture2D(uSkin, vPUv).rgb * uTint[0];
          partRough = 0.52; foldStrength = 0.0;
          shade = mix(0.42, 1.0, smoothstep(0.25, 1.0, shade));
        } else if (region < 1.5) {
          col = clothPattern(uTint[1], uTint2, uPattern.x, vPUv);
          if (uPrintOn > 0.5 && vRest.z < 0.0) {
            vec2 w = vec2(0.5 - vRest.x / 0.30, (vRest.y - 1.19) / 0.20);
            if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) { vec4 ink = texture2D(uPrint, w); col = mix(col, ink.rgb, ink.a * 0.94); }
          }
        } else if (region < 2.5) {
          col = clothPattern(uTint[2], uTint2, uPattern.y, vPUv);
          col *= 0.93 + 0.14 * pHash(vPUv * 600.0);
        } else if (region < 3.5) {
          col = uTint[3]; if (shade > 1.5) { col = vec3(0.62); shade = 1.0; }
          partRough = 0.6; foldStrength = 0.35;
        } else if (region < 4.5) {
          float n = pHash(vPUv * 420.0) * 0.6 + pHash(vPUv * 150.0) * 0.4;
          if (vExtra.z < n * 0.98) discard;
          col = uTint[4] * (0.55 + 0.9 * n);
          partRough = 0.78; foldStrength = 0.6;
        } else if (region < 5.5) {
          vec2 d = vPUv * 2.0 - 1.0; float r = length(d);
          vec3 white = vec3(0.74, 0.69, 0.63) * (1.0 - 0.35 * smoothstep(0.55, 1.0, r));
          vec3 iris = mix(vec3(0.075, 0.035, 0.018), vec3(0.022, 0.012, 0.008), smoothstep(0.3, 0.46, r));
          col = mix(iris, white, smoothstep(0.43, 0.49, r)) * (1.0 - 0.97 * (1.0 - smoothstep(0.17, 0.21, r)));
          col *= 1.0 - 0.45 * smoothstep(0.1, 0.75, d.y);
          partRough = 0.12; foldStrength = 0.0;
        } else {
          col = uTint[6]; foldStrength = 0.5;
        }
        diffuseColor.rgb = col * min(shade, 1.35);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = partRough;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
        .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * foldStrength;'));
  };
  mat.customProgramCacheKey = () => 'person';
  return mat;
}

/* ================================================================
 * The background crowd (crowd.js) uses the same bodies and the same paint,
 * but reads its colours and its bones from lists instead of one by one.
 * ================================================================ */

/** All clothes of one outfit joined into one shape. */
export const crowdParts = (body, parts) => buildGeometry(body, parts, 'low');

/* Moves the corners of the body with the bones stored in the "pose" picture. */
const CROWD_BONES = `
  attribute vec4 skinIndex, skinWeight, iSkin;
  uniform sampler2D uPose;
  mat4 crowdBone(float b) {
    int x = int(b) * 4, y = int(iSkin.w + 0.5);
    return mat4(texelFetch(uPose, ivec2(x, y), 0), texelFetch(uPose, ivec2(x + 1, y), 0), texelFetch(uPose, ivec2(x + 2, y), 0), texelFetch(uPose, ivec2(x + 3, y), 0));
  }
  mat4 crowdPose() {
    return crowdBone(skinIndex.x) * skinWeight.x + crowdBone(skinIndex.y) * skinWeight.y + crowdBone(skinIndex.z) * skinWeight.z + crowdBone(skinIndex.w) * skinWeight.w;
  }`;

export function crowdMaterial(body, pose) {
  const mat = makeMaterial(body), paint = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh) => {
    paint(sh);
    sh.uniforms.uPose = { value: pose };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${CROWD_BONES}
        attribute vec4 iTop, iBottom, iAccent;
        varying vec3 vT0, vT1, vT2, vT5; varying vec2 vPat;`)
      .replace('#include <beginnormal_vertex>', `mat4 pose = crowdPose();
        #include <beginnormal_vertex>
        objectNormal = mat3(pose) * objectNormal;
        vT0 = iSkin.rgb; vT1 = iTop.rgb; vT2 = iBottom.rgb; vT5 = iAccent.rgb; vPat = vec2(iTop.w, iBottom.w);`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (pose * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec3 uTint[7];', 'varying vec3 vT0, vT1, vT2, vT5; varying vec2 vPat;')
      .replace('uniform vec3 uTint2;', '').replace('uniform vec2 uPattern;', '')
      .replace(/uTint\[0\]/g, 'vT0').replace(/uTint\[1\]/g, 'vT1').replace(/uTint\[2\]/g, 'vT2')
      .replace(/uTint\[3\]/g, 'vec3(0.03)').replace(/uTint\[4\]/g, 'vec3(0.008)').replace(/uTint\[6\]/g, 'vT5')
      .replace(/uTint2/g, 'vT5').replace(/uPattern/g, 'vPat');
  };
  mat.customProgramCacheKey = () => 'crowd';
  return mat;
}

/** The same movement for the shadow picture. */
export function crowdDepth(pose) {
  const mat = new THREE.MeshDepthMaterial();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPose = { value: pose };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${CROWD_BONES}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (crowdPose() * vec4(transformed, 1.0)).xyz;');
  };
  return mat;
}

/* ================================================================
 * The choices a player (or the crowd maker) can pick from
 * ================================================================ */
export const SKIN_TONES = ['#8a5a3c', '#744729', '#5f3820', '#4b2a18', '#3a2014', '#a8714b'];
export const CLOTH_COLOURS = ['#e9e6df', '#1b1c20', '#7c1f1c', '#1d3f78', '#1d5a3a', '#c8912a', '#6a6d70', '#4a2e63', '#b9531f', '#7fa6bd', '#3b2a1e', '#c7b28d'];
export const TROUSER_COLOURS = ['#2b3a52', '#17181b', '#54493a', '#8a7a5c', '#3c4038', '#5b6e86', '#d9d4c6', '#4a1f20'];
export const HAIR_STYLES = { male: ['lowcut', 'afro', 'dreads', 'bald', 'cap'], female: ['bun', 'braids', 'afro', 'lowcut', 'gele'] };
export const TOPS = ['tee', 'longSleeve'];
export const BOTTOMS = { male: ['trousers', 'shorts'], female: ['wrapper', 'trousers', 'shorts'] };
export const SHOES = ['sneakers', 'slides'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* Makes a believable random person for the street. */
export function randomLook(body = Math.random() < 0.56 ? 'male' : 'female') {
  const female = body === 'female';
  const bottom = female ? pick(['wrapper', 'wrapper', 'trousers']) : pick(['trousers', 'trousers', 'trousers', 'shorts']);
  const ankara = female ? Math.random() < 0.6 : Math.random() < 0.15;
  return {
    body,
    skin: pick(SKIN_TONES.slice(0, 5)),
    hair: pick(HAIR_STYLES[body]),
    top: female ? 'tee' : pick(['tee', 'tee', 'longSleeve']),
    topColour: pick(CLOTH_COLOURS),
    topPattern: ankara ? 1 : pick([0, 0, 0, 2, 3]),
    bottom,
    bottomColour: bottom === 'wrapper' ? pick(CLOTH_COLOURS) : pick(TROUSER_COLOURS),
    bottomPattern: bottom === 'wrapper' ? 1 : 0,
    accent: pick(CLOTH_COLOURS),
    shoes: pick(SHOES),
    shoeColour: pick(['#17181b', '#5a3620', '#e9e6df', '#7c1f1c']),
    hatColour: pick(CLOTH_COLOURS),
    size: 0.94 + Math.random() * 0.1,
    width: 0.94 + Math.random() * 0.16,
  };
}

/* ================================================================
 * Character
 * ================================================================ */
export class Character {
  /**
   * @param look   colours and clothes, see randomLook()
   * @param detail 'high' for the player, 'low' for the crowd
   */
  constructor(look, detail = 'low') {
    this.detail = detail;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.group.add(this.inner);
    this.current = null;
    this.setLook(look);
  }

  setLook(look) {
    this.look = look;
    const info = lib.index.bodies[look.body];

    // Build the skeleton again only when the body type changes.
    if (this.bodyType !== look.body) {
      this.bodyType = look.body;
      this.inner.clear();
      const count = this.detail === 'high' ? lib.index.bones.length : lib.index.bodyBones;
      const offsets = new Float32Array(lib.bin, info.offsets, lib.index.bones.length * 3);
      const rest = new Float32Array(lib.bin, info.rest, lib.index.bones.length * 4);
      const inv = new Float32Array(lib.bin, info.inverse, lib.index.bones.length * 16);

      this.bones = {};
      const list = [];
      const inverses = [];
      for (let b = 0; b < count; b++) {
        const [name, parent] = lib.index.bones[b];
        const bone = new THREE.Bone();
        bone.name = name;
        bone.position.fromArray(offsets, b * 3);
        bone.quaternion.fromArray(rest, b * 4);
        inverses.push(new THREE.Matrix4().fromArray(inv, b * 16));
        if (parent >= 0) list[parent].add(bone);
        list.push(bone);
        this.bones[name] = bone;
      }
      this.skeleton = new THREE.Skeleton(list, inverses);
      this.hipHeight = info.hip;
      this.material = makeMaterial(look.body);
      this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.material);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      this.inner.add(list[0], this.mesh);
      this.mixer = new THREE.AnimationMixer(this.inner);
      this.actions = {};
      this.current = null;
    }

    const coversLegs = look.bottom === 'trousers';
    const parts = ['eyes', look.top === 'longSleeve' ? 'skinForearm' : 'skinTop', look.top, look.bottom, look.shoes];
    if (!coversLegs || look.shoes === 'slides') parts.push('skinLegs');
    if (look.hair === 'cap') parts.push('lowcut', 'cap');
    else if (look.hair !== 'bald') parts.push(look.hair);

    this.mesh.geometry = buildGeometry(look.body, parts, this.detail);
    if (!this.bound) this.mesh.bind(this.skeleton, new THREE.Matrix4());

    const u = this.material.uniformsRef;
    const set = (region, colour) => u.uTint.value[REGION[region]].set(colour);
    set('skin', look.skin);
    // The skin photo is painted around 80% grey, so brighten the tone to match.
    u.uTint.value[0].multiplyScalar(1.62);
    set('top', look.topColour);
    set('bottom', look.bottomColour);
    set('shoe', look.shoeColour);
    set('hair', look.hairColour ?? '#14100e');
    set('hat', look.hatColour ?? '#1b1c20');
    u.uTint2.value.set(look.accent ?? '#c8912a');
    u.uPattern.value.set(look.topPattern ?? 0, look.bottomPattern ?? 0);
    u.uPrintOn.value = look.print ? 1 : 0;
    this.inner.scale.set(look.size * look.width, look.size, look.size * look.width);
  }

  /** Starts an animation. One-shot moves call onDone when they finish. */
  play(name, { fade = 0.18, speed = 1, restart = false, hold = false, onDone = null } = {}) {
    const clip = lib.clips[this.detail === 'high' ? 'near' : 'far'][name];
    let action = this.actions[name];
    if (!action) action = this.actions[name] = this.mixer.clipAction(clip);

    if (this.current === action && !restart) {
      action.timeScale = speed;
      return action;
    }
    action.reset();
    action.setLoop(clip.loops ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.timeScale = speed;
    action.enabled = true;
    action.setEffectiveWeight(1);
    if (this.current && this.current !== action) this.current.crossFadeTo(action, fade, false);
    action.play();
    this.current = action;
    this.currentName = name;
    this.onDone = onDone;
    this.hold = hold;
    return action;
  }

  update(dt) {
    this.mixer.update(dt);
    // Hip animation is stored for a 1-metre hip height: stretch it here.
    const hips = this.bones.hips;
    hips.position.multiplyScalar(this.hipHeight);

    const a = this.current;
    if (a && a.loop === THREE.LoopOnce && a.time >= a.getClip().duration - 0.02 && this.onDone) {
      const fn = this.onDone;
      this.onDone = null;
      fn();
    }
  }

  dispose() {
    this.material.dispose();
    this.skeleton.dispose();
  }
}
