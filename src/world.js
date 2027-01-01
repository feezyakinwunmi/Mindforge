/**
 * world.js
 * ------------------------------------------------------------------
 * The neighbourhood: roads, houses, shops, market, building site, trees,
 * power lines, sky and sunlight. Everything is measured in metres.
 *
 * Map (north is up, x goes right, z goes down):
 *
 *      -60        0        60
 *   -60  +---------+---------+      NW  houses, close roofs for running
 *        |   NW    |   NE    |      NE  market, bus stop, filling station
 *     0  +---------+---------+      SW  building site and your plot of land
 *        |   SW    |   SE    |      SE  shops, police post, vehicle yard
 *    60  +---------+---------+
 */
import * as THREE from 'three';
import { Builder, Collision } from './builder.js';
import { asset } from './people.js';
import { propGeometry, propMaps } from './props.js';
import { CROWN } from './tree-crown.js';
import { adsTexture } from './ads.js';
import { streetLife, crackTexture, SHORE } from './street-life.js';

const C = (hex) => new THREE.Color(hex);
const M4 = THREE.Matrix4, V3 = THREE.Vector3;

/* The same random numbers every time, so the streets never change. */
let seed = 20270101;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const between = (a, b) => a + (b - a) * rnd();
const pick = (a) => a[Math.floor(rnd() * a.length)];

const WALLS = ['#efe3c4', '#e2c688', '#b3c9cc', '#dfb3a0', '#bccaa9', '#ece6d8', '#c9a27a', '#8fa6b8', '#dcc7a0', '#cf9478'].map(C);
const GREY = C('#b5b1a8'), DARK = C('#2a2a2b'), WOOD = C('#7b5738'), WHITE = C('#ffffff'), BLACK = C('#141414'), IRON = C('#5b4a3e');

const ONES4 = [1, 1, 1, 1];

/* Road centre lines and half widths. Traffic in game.js uses these too. */
export const ROADS = { at: [-60, 0, 60], halfX: [4, 7, 4], halfZ: [4, 6, 4] };

/* Every place the player can use. game.js reads this list. */
export const PLACES = {
  food: { name: "Iya Basira's Canteen", x: 24, z: -9.6 },
  wholesale: { name: 'Wholesale Depot', x: 52.6, z: -34 },
  stall: { name: 'Your market spot', x: 17, z: -23 },
  clothes: { name: 'Tola Styles', x: 10.2, z: 20 },
  auto: { name: 'Auto Mart', x: 31, z: 52 },
  police: { name: 'Police Post', x: 10.2, z: 41 },
  site: { name: 'Building site', x: -14, z: 41 },
  plot: { name: 'Plot of land', x: -53.5, z: 32 },
  parcels: { name: 'Swift Parcels', x: -10.2, z: -20 },
  gadgets: { name: 'Grace Gadgets', x: 9.9, z: 14.4 },
  wash: { name: 'Car wash', x: 28.4, z: 48.8 },
  clean: { name: 'Market cleaning', x: 20.2, z: -19.4 },
  route: { name: 'Danfo park', x: 10.9, z: -33.4 },
};

/* ================================================================
 * Textures drawn with code: windows, doors, signboards, leaves, goods
 * ================================================================ */
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* 4 x 2 cells, 256 px each: louvre window, barred window, shut window, wood door,
   metal door, air conditioner, poster wall, open shop. */
function drawDetails(g, glow) {
  const cell = (i, f) => { g.save(); g.translate((i % 4) * 256, Math.floor(i / 4) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); f(); g.restore(); };
  const rect = (c, ...r) => { g.fillStyle = c; g.fillRect(...r); };
  if (glow) {
    rect('#000', 0, 0, 1024, 512);
    cell(0, () => { for (let y = 26; y < 232; y += 23) { rect('#ffb45e', 26, y, 92, 15); rect('#8a5520', 138, y, 92, 15); } });
    cell(7, () => { const q = g.createRadialGradient(128, 60, 10, 128, 90, 190); q.addColorStop(0, '#ffdca0'); q.addColorStop(1, '#2a1605'); g.fillStyle = q; g.fillRect(8, 8, 240, 240); });
    return;
  }
  const frame = (c) => { rect(c, 0, 0, 256, 256); rect('#1a2126', 18, 18, 220, 220); };
  cell(0, () => {
    frame('#d8d3c6');
    for (let y = 26; y < 232; y += 23) for (const x of [26, 138]) {
      const q = g.createLinearGradient(0, y, 0, y + 20); q.addColorStop(0, '#9db4bd'); q.addColorStop(0.5, '#4c626b'); q.addColorStop(1, '#1f2b31');
      g.fillStyle = q; g.fillRect(x, y, 92, 18);
    }
    rect('#d8d3c6', 122, 10, 12, 236);
  });
  cell(1, () => {
    frame('#4a3626');
    const q = g.createLinearGradient(0, 0, 256, 256); q.addColorStop(0, '#6f8690'); q.addColorStop(0.45, '#2c3a41'); q.addColorStop(1, '#151b1f');
    g.fillStyle = q; g.fillRect(18, 18, 220, 220);
    rect('#a33', 26, 24, 80, 205); rect('#c55', 40, 24, 10, 205); rect('#822', 70, 24, 10, 205);
    for (let x = 20; x < 240; x += 24) rect('#d9d6cc', x, 14, 6, 228);
    for (const y of [60, 128, 196]) rect('#d9d6cc', 14, y, 228, 6);
  });
  cell(2, () => { frame('#6a4a2e'); for (const x of [24, 132]) { rect('#83603d', x, 24, 100, 208); for (let y = 34; y < 226; y += 14) rect('#5c4128', x + 10, y, 80, 6); } });
  cell(3, () => { rect('#5a3c22', 0, 0, 256, 256); rect('#714d2c', 14, 10, 228, 246); for (const [x, y] of [[32, 28], [140, 28], [32, 142], [140, 142]]) { rect('#4b3119', x, y, 84, 96); rect('#7d5733', x + 8, y + 8, 68, 80); } rect('#c9a94a', 222, 128, 10, 22); });
  cell(4, () => { rect('#2e4a3a', 0, 0, 256, 256); rect('#3b5f4a', 10, 8, 114, 248); rect('#3b5f4a', 132, 8, 114, 248); for (let y = 24; y < 250; y += 46) { rect('#284334', 22, y, 90, 30); rect('#284334', 144, y, 90, 30); } rect('#8a4a2a', 20, 214, 60, 30); rect('#7a4022', 170, 224, 60, 26); });
  cell(5, () => { rect('#d4d2c9', 0, 0, 256, 256); g.fillStyle = '#3a3c3d'; g.beginPath(); g.arc(96, 128, 82, 0, 7); g.fill(); g.strokeStyle = '#b9b7ae'; g.lineWidth = 4; for (let r = 14; r < 80; r += 12) { g.beginPath(); g.arc(96, 128, r, 0, 7); g.stroke(); } for (let y = 40; y < 220; y += 14) rect('#98968d', 196, y, 44, 6); rect('#8f5b3a', 0, 236, 256, 20); });
  cell(6, () => { rect('#bdb29b', 0, 0, 256, 256); for (let i = 0; i < 9; i++) { const x = (i % 3) * 84 + 6, y = Math.floor(i / 3) * 84 + 6; rect(['#c53a2c', '#e8d14a', '#2c6ab0', '#eee', '#2b8a4a'][i % 5], x, y, 72, 76); rect('#f4efe0', x + 8, y + 10, 56, 14); rect('#222', x + 12, y + 34, 48, 5); rect('#222', x + 12, y + 46, 36, 5); } rect('rgba(189,178,155,.75)', 150, 60, 70, 110); });
  cell(7, () => {
    const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#0c0a08'); q.addColorStop(1, '#2b2118'); g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 4; r++) { rect('#4a3826', 10, 52 + r * 50, 236, 6); for (let x = 14; x < 236; x += 15) rect(pick(['#b33', '#ddb64a', '#2d6a9a', '#e8e2d2', '#3c8a50', '#c8642a']), x, 52 + r * 50 - 28 - rnd() * 8, 11, 30); }
    rect('#6b4a2c', 0, 218, 256, 38); rect('#8a6540', 0, 214, 256, 8);
  });
}

/* The back wall of four kinds of shop, 256 x 256 each: provisions, clothes, phones and plastics, drinks. */
function drawShops(g) {
  const rect = (c, ...r) => { g.fillStyle = c; g.fillRect(...r); }, GOODS = ['#a82c22', '#c79a34', '#2b5f8e', '#d8d0bc', '#35764a', '#b55a28', '#5a3a6a', '#e0d9c6', '#7a1f2a'];
  for (let s = 0; s < 4; s++) {
    g.save(); g.translate(s * 256, 0); g.beginPath(); g.rect(0, 0, 256, 256); g.clip();
    const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#15100c'); q.addColorStop(1, '#33261a'); g.fillStyle = q; g.fillRect(0, 0, 256, 256);
    if (s === 1) for (let r = 0; r < 2; r++) { rect('#8d8a84', 6, 22 + r * 104, 244, 3); for (let x = 10; x < 244; x += 13 + rnd() * 6) { const c = pick(GOODS), h = 60 + rnd() * 30, w = 17; rect(c, x, 27 + r * 104, w, h); rect('rgba(0,0,0,.28)', x + w - 4, 27 + r * 104, 4, h); rect('rgba(255,255,255,.14)', x + 3, 27 + r * 104, 3, h); if (rnd() < 0.4) for (let y = 34; y < h + 20; y += 9) rect('rgba(240,225,180,.4)', x, y + r * 104, w, 2); } }
    else for (let r = 0; r < 5; r++) {
      const y = 46 + r * 40; rect('#5a4630', 4, y, 248, 4);
      for (let x = 7; x < 246;) {
        const c = pick(GOODS), kind = s === 0 ? rnd() : s === 2 ? 0.75 : 0.45, w = 7 + rnd() * 9;
        if (kind < 0.35) { const h = 16 + rnd() * 14; for (let i = 0; i < 3 && x < 246; i++) { rect(c, x, y - h, w, h); rect('rgba(255,245,220,.55)', x + 1, y - h * 0.62, w - 2, h * 0.24); rect('rgba(0,0,0,.3)', x + w - 2, y - h, 2, h); x += w + 1; } }        // packets
        else if (kind < 0.6) { const h = 24 + rnd() * 6; for (let i = 0; i < 5 && x < 246; i++) { rect(c, x, y - h * 0.68, 7, h * 0.68); rect(c, x + 2, y - h, 3, h * 0.4); rect('#e9e2cc', x, y - h * 0.48, 7, h * 0.2); x += 9; } }                       // bottles
        else { const d = 14 + rnd() * 12; g.fillStyle = c; g.beginPath(); g.ellipse(x + d / 2, y - d * 0.45, d / 2, d * 0.45, 0, 0, 7); g.fill(); rect('rgba(255,255,255,.2)', x + d * 0.25, y - d * 0.75, d * 0.2, d * 0.3); x += d + 2; }          // tins, bowls
      }
    }
    for (let k = 0; k < 7; k++) { const x = 14 + k * 36; rect(pick(GOODS), x, 2, 12, 12 + rnd() * 18); } // sachets hanging from the roof
    rect('#6b4a2c', 0, 226, 256, 30); rect('#8a6540', 0, 222, 256, 7);
    g.restore();
  }
}

const SIGNS = [
  ['IYA BASIRA', 'Food Canteen • Amala • Rice', '#b3261e', '#fff3d0'], ['WHOLESALE DEPOT', 'Drinks • Noodles • Rice', '#123f7a', '#fff'],
  ['TOLA STYLES', 'Clothes • Shoes • Caps', '#6a1b57', '#ffe3f4'], ['AUTO MART', 'Cars • Keke • Okada', '#111', '#f5c518'],
  ['POLICE POST', 'Oke-Odan Division', '#0c2b55', '#fff'], ['SWIFT PARCELS', 'We deliver today', '#0b6b4b', '#eaffef'],
  ['GRACE GADGETS', 'We buy • We sell • Repairs', '#f2b705', '#1b1b1b'], ['EKO BARBING SALON', 'Clean cut always', '#e9e4d6', '#a3201a'],
  ['POS CASH POINT', 'Withdraw • Transfer', '#117a3d', '#fff'], ['KING TAILORS', 'Native • Suit • Aso Ebi', '#3c2a70', '#ffd87a'],
  ['BLESSED PHARMACY', 'Open daily', '#e8f3ec', '#0d7a3a'], ['ALABA SPARES', 'Engine oil • Tyres • Plugs', '#c6541a', '#fff'],
  ['MAMA SADE STORES', 'Provisions • Bread • Milk', '#0f5c8c', '#ffe96b'], ['LAND FOR SALE', 'Survey • Receipt', '#ece7d8', '#a3201a'],
  ['ROYAL CHOPS', 'Suya • Shawarma • Drinks', '#1c1c1c', '#ff8d3a'], ['ISLAND FUEL', 'PMS • AGO • Gas', '#d9281c', '#fff'],
];
function drawSigns(g) {
  SIGNS.forEach(([a, b, bg, fg], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 128;
    g.fillStyle = bg; g.fillRect(x, y, 512, 128);
    g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 494, 110); g.globalAlpha = 1;
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 54px "Arial Black", Arial, sans-serif'; g.fillText(a, x + 256, y + 50, 470);
    g.font = '700 25px Arial, sans-serif'; g.fillText(b, x + 256, y + 96, 460);
    // sun fading, dust and rust runs
    for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '120,84,52' : '230,220,200'},${rnd() * 0.16})`; g.fillRect(x + rnd() * 512, y, 1 + rnd() * 9, 128); }
  });
}

function drawGoods(g, w, h) {
  g.fillStyle = '#555'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, y = rnd() * h, r = 11 + rnd() * 5;
    const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#ccc'); q.addColorStop(1, '#444');
    g.fillStyle = q; for (const dx of [-w, 0, w]) { g.beginPath(); g.arc(x + dx, y, r, 0, 7); g.fill(); }
  }
}

/* ================================================================
 * Shaders that make plain surfaces look lived-in
 * ================================================================ */
const NOISE = `
  float wh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`;

/* House walls: old paint peels in patches, rain leaves dark streaks, mud splashes the bottom. */
function wallShader(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPeel = { value: tex.peel };
    sh.uniforms.uPeelN = { value: tex.peel_n };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform sampler2D uPeel, uPeelN; float peelMix = 0.0; vec2 peelUv;${NOISE}`)
      .replace('#include <color_fragment>', `
        vec2 wall = vec2(abs(vWN.x) > 0.5 ? vW.z : vW.x, vW.y);
        float house = wn(floor(vW.xz / 11.0) * 7.3);
        peelUv = wall / 2.6;
        vec3 worn = texture2D(uPeel, peelUv).rgb;
        float old = wn(wall * 0.55 + house * 40.0) * 0.65 + wn(wall * 1.7) * 0.35;
        peelMix = smoothstep(0.62 - house * 0.22, 0.80 - house * 0.18, old + smoothstep(1.6, 0.0, vW.y) * 0.13);
        float bare = smoothstep(0.05, 0.14, max(worn.r, worn.g) - worn.b);
        vec3 painted = diffuseColor.rgb * vColor.rgb;
        vec3 chipped = mix(vec3(dot(worn, vec3(0.34))) * vColor.rgb * 1.25, worn * 0.82, bare);
        diffuseColor.rgb = mix(painted, chipped, peelMix);
        float runs = wn(vec2(wall.x * 2.6 + wn(wall * 1.3) * 1.2, vW.y * 0.35)) * 0.6 + wn(vec2(wall.x * 9.0, vW.y * 0.8 + 3.0)) * 0.4;
        float fromTop = smoothstep(0.35, 1.0, fract((vW.y + 0.05) / 3.2)), blot = wn(wall * 0.8 + 11.0);
        diffuseColor.rgb *= 1.0 - smoothstep(0.5, 0.78, runs) * fromTop * 0.42 - smoothstep(0.55, 0.9, blot) * 0.16;
        diffuseColor.rgb *= 1.16;
        float splash = smoothstep(0.9, 0.0, vW.y + (wn(wall * vec2(3.0, 5.0)) - 0.5) * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.165, 0.10), splash * 0.62);`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
        .replace('mapN.xy *= normalScale;', 'mapN = mix(mapN, texture2D(uPeelN, peelUv).xyz * 2.0 - 1.0, peelMix); mapN.xy *= normalScale;'));
  };
}

/* Open shops: a real room you can look into, with shelves that shift as you walk past. */
function roomShader(mat) {
  const glow = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vR; varying vec3 vRay;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vR = uv; vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz, n = normal, side = normalize(cross(vec3(0.0, 1.0, 0.0), n)), look = wp - cameraPosition;
        vRay = vec3(dot(look, side), look.y, -dot(look, n));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vR; varying vec3 vRay; uniform float uGlow; vec3 roomLight = vec3(0.0);`)
      .replace('#include <map_fragment>', `
        vec3 size = vec3(2.7, 2.35, 2.3), p = vec3(vR * size.xy, 0.0), d = normalize(vRay); d.z = max(d.z, 0.03);
        vec3 t = vec3(((d.x > 0.0 ? size.x : 0.0) - p.x) / d.x, ((d.y > 0.0 ? size.y : 0.0) - p.y) / d.y, size.z / d.z);
        float near = min(t.x, min(t.y, t.z)); vec3 q = p + d * near; vec3 room;
        vec2 cell = vec2(floor(vColor.r * 4.0) * 0.25, 0.0), sz = vec2(0.25, 1.0);
        if (near == t.z) room = texture2D(map, cell + sz * clamp(vec2(q.x / size.x, q.y / size.y), 0.01, 0.99)).rgb;
        else if (near == t.x) room = texture2D(map, cell + sz * clamp(vec2(q.z / size.z, q.y / size.y), 0.01, 0.99)).rgb * 0.8;
        else room = d.y > 0.0 ? vec3(0.34, 0.33, 0.30) : vec3(0.20, 0.15, 0.11);
        float bulb = 1.0 / (0.55 + dot(q - vec3(size.x * 0.5, size.y, 1.2), q - vec3(size.x * 0.5, size.y, 1.2)) * 0.55);
        diffuseColor.rgb = room * mix(0.75, 0.3, q.z / size.z);
        roomLight = room * bulb * vec3(1.0, 0.82, 0.56) * (0.30 + uGlow * 1.9);`)
      .replace('#include <color_fragment>', '') // the corner colour only says which shop it is
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += roomLight;');
  };
  return glow;
}

/* Hides what is right in front of the camera with a fine pattern of holes. */
function fadeNear(mat, starts, gone) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      float camGap = length(vViewPosition);
      if (camGap < ${starts.toFixed(2)} && smoothstep(${gone.toFixed(2)}, ${starts.toFixed(2)}, camGap) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.001) discard;
      #include <map_fragment>`);
  };
  mat.customProgramCacheKey = () => `fade${starts}`;
}

/* Leaves let sunlight through, so the shaded side of a tree glows a little. */
function leafShader(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      // Leaf cards are lit as one round crown, whichever side of the card you see.
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ''))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * 0.10 * pow(max(0.0, dot(normalize(vViewPosition), -directionalLights[0].direction)), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * 0.055;
      #endif`);
  };
}

/* ================================================================
 * Building the neighbourhood
 * ================================================================ */
export async function createWorld(scene, renderer, quality) {
  const loader = new THREE.TextureLoader();
  const load = async (name, srgb = true) => {
    const t = await loader.loadAsync(asset(`${name}.jpg`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = quality.low ? 2 : 6;
    return t;
  };
  const names = ['asphalt', 'dirt', 'plaster', 'peel', 'concrete', 'zinc', 'shutter'];
  const tex = {};
  await Promise.all(names.flatMap((n) => [
    load(n).then((t) => (tex[n] = t)),
    load(`${n}_n`, false).then((t) => (tex[`${n}_n`] = t)),
  ]));
  const [skyDay, skyDusk] = await Promise.all([load('sky_day'), load('sky_dusk')]);
  for (const t of [skyDay, skyDusk]) t.wrapT = THREE.ClampToEdgeWrapping;
  const leaves = await loader.loadAsync(asset('leaves.webp'));
  leaves.colorSpace = THREE.SRGBColorSpace;
  leaves.anisotropy = 4;

  /* ---------------- materials ---------------- */
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
  const details = canvas(1024, 512, (g) => drawDetails(g, false));
  const glow = canvas(1024, 512, (g) => drawDetails(g, true));
  const mats = {
    plaster: std({ map: tex.plaster, normalMap: tex.plaster_n, normalScale: new THREE.Vector2(1.6, 1.6) }),
    concrete: std({ map: tex.concrete, normalMap: tex.concrete_n }),
    zinc: std({ map: tex.zinc, normalMap: tex.zinc_n, roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide, normalScale: new THREE.Vector2(1.5, 1.5) }),
    shutter: std({ map: tex.shutter, normalMap: tex.shutter_n, roughness: 0.6, metalness: 0.1 }),
    dirt: std({ map: tex.dirt, normalMap: tex.dirt_n }),
    paint: std({ roughness: 0.62, side: THREE.DoubleSide }),
    detail: std({ map: details, emissiveMap: glow, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 }),
    sign: std({ map: canvas(1024, 1024, drawSigns), roughness: 0.55 }),
    leaf: std({ map: leaves, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }),
    props: std({ ...propMaps(), roughness: 0.62, metalness: 0.05 }),
    shop: std({ map: canvas(1024, 256, drawShops), roughness: 0.9 }),
    goods: std({ map: canvas(256, 256, drawGoods), roughness: 0.4 }),
    cloth: std({ roughness: 0.75, side: THREE.DoubleSide }),
    ads: std({ map: adsTexture(quality.low ? 1024 : 2048), roughness: 0.6 }),
    fruit: std({ roughness: 0.38 }),
    lamp: new THREE.MeshBasicMaterial({ color: '#555' }),
  };
  wallShader(mats.plaster, tex);
  const shopGlow = roomShader(mats.shop);
  // things that come between you and the camera melt away: [starts, gone] in metres
  fadeNear(mats.cloth, 3.6, 1.5); fadeNear(mats.paint, 1.3, 0.5); fadeNear(mats.ads, 2.2, 0.9);
  leafShader(mats.leaf);
  mats.leaf.userData.noShadow = quality.low;
  mats.paint.userData.noShadow = quality.low; // rails, poles and boards: many shapes, thin shadows
  for (const k of ['detail', 'sign', 'lamp', 'shop', 'ads']) mats[k].userData.noShadow = true;

  const b = new Builder();
  const root = new THREE.Group();
  scene.add(root);

  /* ---------------- helpers that work in "house space" ----------------
   * A house faces +z in its own space. `o` turns it in quarter turns. */
  const TURN = [(x, z) => [x, z], (x, z) => [z, -x], (x, z) => [-x, -z], (x, z) => [-z, x]];
  function frame(cx, cz, o) {
    const t = TURN[o];
    const at = (x, z) => { const [a, c] = t(x, z); return [a + cx, c + cz]; };
    const dims = (w, d) => (o % 2 ? [d, w] : [w, d]);
    return {
      at,
      box(mat, x, y, z, w, h, d, col, opt) { const [a, c] = at(x, z), [sx, sz] = dims(w, d); b.box(mat, a, y, c, sx, h, sz, col, opt); },
      solid(x, y, z, w, h, d, tag) { const [a, c] = at(x, z), [sx, sz] = dims(w, d); return b.solid(a, y, c, sx, h, sz, tag); },
      /* flat picture on the wall: cell from an atlas, `side` = f(ront) b(ack) l(eft) r(ight) */
      panel(mat, side, u, y, off, w, h, uv, col) {
        const q = { f: [[u - w / 2, off], [u + w / 2, off]], b: [[u + w / 2, -off], [u - w / 2, -off]], r: [[off, u + w / 2], [off, u - w / 2]], l: [[-off, u - w / 2], [-off, u + w / 2]] }[side];
        const [p0, p1] = q.map(([x, z]) => at(x, z));
        b.quad(mat, [p0[0], y, p0[1]], [p1[0], y, p1[1]], [p1[0], y + h, p1[1]], [p0[0], y + h, p0[1]], uv, col);
      },
      slope(x0, x1, z0, z1, y0, h0, h1, axis) { // slope rises from the low to the high end of axis
        const [a, c] = at(x0, z0), [d, e] = at(x1, z1);
        const turned = axis === 'x' ? at(1, 0).map((v, i) => v - at(0, 0)[i]) : at(0, 1).map((v, i) => v - at(0, 0)[i]);
        const ax = Math.abs(turned[0]) > 0.5 ? 'x' : 'z', sign = turned[0] + turned[1];
        b.slope(Math.min(a, d), Math.max(a, d), Math.min(c, e), Math.max(c, e), y0, sign > 0 ? h0 : h1, sign > 0 ? h1 : h0, ax);
      },
    };
  }
  const atlas = (i) => { const u = (i % 4) / 4, v = 1 - (Math.floor(i / 4) + 1) / 2, e = 0.002; return [[u + e, v + e], [u + 0.25 - e, v + e], [u + 0.25 - e, v + 0.5 - e], [u + e, v + 0.5 - e]]; };
  const signUV = (i) => { const u = (i % 2) / 2, v = 1 - (Math.floor(i / 2) + 1) / 8; return [[u, v], [u + 0.5, v], [u + 0.5, v + 0.125], [u, v + 0.125]]; };
  const square = (w, h, t) => [[0, 0], [w / t, 0], [w / t, h / t], [0, h / t]];

  const cyl = (r0, r1, h, seg = 10) => new THREE.CylinderGeometry(r0, r1, h, seg, 1);
  const GEO = {
    tank: cyl(0.62, 0.66, 1.25, 14), drum: cyl(0.29, 0.29, 0.88, 12), pole: cyl(0.09, 0.15, 8.4, 8), tyre: new THREE.TorusGeometry(0.24, 0.1, 7, 14),
    heap: new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), post: cyl(0.035, 0.035, 1, 6), rod: cyl(0.022, 0.022, 1, 5),
  };
  const place = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0) => new M4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new V3(sx, sy, sz));

  /* A scanned object, standing on y. */
  const prop = (name, x, y, z, ry = 0, scale = 1, colour = WHITE, rx = 0) => b.geometry('props', propGeometry(name), place(x, y, z, ...(Array.isArray(scale) ? scale : [scale, scale, scale]), ry, rx), colour);

  /* A window with a real frame, sill and rain hood, so it has depth and shadow. */
  function windowAt(F, side, u, y, off, w, h, kind, col) {
    F.panel('detail', side, u, y, off - 0.015, w, h, atlas(kind));
    const s = side === 'f' || side === 'r' ? 1 : -1, fb = side === 'f' || side === 'b';
    const bar = (du, dy, bw, bh, out, mat = 'paint', c = col, lift = 0) => (fb
      ? F.box(mat, u + du, y + dy, s * (off + out / 2 - 0.02 + lift), bw, bh, out, c, { grime: false, tile: 2 })
      : F.box(mat, s * (off + out / 2 - 0.02 + lift), y + dy, u + du, out, bh, bw, c, { grime: false, tile: 2 }));
    bar(-w / 2, 0, 0.07, h, 0.08); bar(w / 2, 0, 0.07, h, 0.08); bar(0, h - 0.03, w, 0.07, 0.08);
    bar(0, -0.1, w + 0.22, 0.1, 0.17, 'concrete', GREY); bar(0, h + 0.1, w + 0.34, 0.07, 0.34, 'concrete', GREY);
  }
  const FRAMES = ['#d8d3c6', '#4a3626', '#8a8f92', '#e9e6df', '#35506a'].map(C);

  /* ---------------- outside stairs up to a roof ---------------- */
  function stairs(F, w, d, floors, fh) {
    const run = Math.min(w - 2.4, 5), x0 = -run / 2, x1 = run / 2, W = 1.15, back = -d / 2;
    for (let k = 0; k < floors; k++) {
      const lane = back - W / 2 - (k % 2) * W, up = k % 2 === 0, y = k * fh;
      const N = 11;
      for (let s = 0; s < N; s++) {
        const t = (s + 0.5) / N, x = up ? x0 + run * t : x1 - run * t, top = y + fh * (s + 1) / N;
        F.box('concrete', x, Math.max(y, top - 0.46), lane, run / N + 0.01, Math.min(0.46, top - y), W, GREY, { tile: 2.4, grime: false });
      }
      F.slope(x0, x1, lane - W / 2, lane + W / 2, y, up ? y : y + fh, up ? y + fh : y, 'x');
      const lx = up ? x1 + 0.6 : x0 - 0.6;
      F.box('concrete', lx, y + fh - 0.2, back - W, 1.2, 0.2, W * 2, GREY, { tile: 2.4 });
      F.solid(lx, y + fh - 0.2, back - W, 1.2, 0.2, W * 2);
      // handrails round the landing stop you walking off the end
      const rx = lx + (up ? 0.56 : -0.56);
      F.box('paint', rx, y + fh + 0.84, back - W, 0.07, 0.07, W * 2, IRON); F.solid(rx, y + fh, back - W, 0.1, 0.95, W * 2);
      F.box('paint', lx, y + fh + 0.84, back - W * 2 + 0.04, 1.2, 0.07, 0.07, IRON); F.solid(lx, y + fh, back - W * 2 + 0.04, 1.2, 0.95, 0.1);
      for (const q of [0.05, W, W * 2 - 0.05]) F.box('paint', rx, y + fh, back - q, 0.05, 0.85, 0.05, IRON, { skip: 'tb' });
      F.box('concrete', lx + (up ? 0.5 : -0.5), 0, back - W * 2 + 0.1, 0.2, y + fh - 0.2, 0.2, GREY, { skip: 'tb' });
    }
  }

  /* ---------------- a concrete house with shops and balcony ---------------- */
  const roofs = [];
  let generators = 0; // detailed model, so only a few
  function house(cx, cz, w, d, o, { floors = 2, shops = true, signs = null, wall = pick(WALLS), stair = true, rear = true } = {}) {
    const F = frame(cx, cz, o), fh = 3.2, H = floors * fh;
    F.box('plaster', 0, 0, 0, w, H, d, wall, { tile: 5, skip: 't' });
    F.box('concrete', 0, H - 0.02, 0, w, 0.03, d, GREY, { tile: 4, grime: false });
    F.box('plaster', 0, 0, 0, w + 0.06, 0.55, d + 0.06, wall.clone().multiplyScalar(0.5), { tile: 4 });
    F.solid(0, 0, 0, w, H, d, 'house');
    roofs.push({ cx, cz, w: o % 2 ? d : w, d: o % 2 ? w : d, H, stair });

    const frameCol = pick(FRAMES);

    // ground floor
    const n = Math.max(1, Math.floor((w - 0.6) / 3.1)), step = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + step * (i + 0.5);
      if (shops) {
        const open = signs?.[i] != null || rnd() < 0.4, sw = step - 0.6;
        if (open) F.panel('shop', 'f', x, 0.06, d / 2 + 0.035, sw, 2.35, [[0, 0], [1, 0], [1, 1], [0, 1]], C('#000').setScalar(({ 2: 0.3, 6: 0.55, 1: 0.8 }[signs?.[i]] ?? pick([0.05, 0.05, 0.3, 0.55, 0.8]))));
        else {
          // closed shop: a rolled-down shutter under its steel box, some with graffiti
          const tint = C(pick(['#dfe6e8', '#a9bfc6', '#86a594', '#cfc7b4', '#93a9bf', '#b98670']));
          F.panel('shutter', 'f', x, 0.03, d / 2 + 0.03, sw, 2.2, square(sw, 2.2, 2.4), tint);
          F.box('shutter', x, 2.13, d / 2 + 0.11, sw, 0.28, 0.24, tint, { tile: 2.4, grime: false });
          F.box('paint', x, 0.03, d / 2 + 0.05, sw, 0.07, 0.05, DARK, { grime: false });
        }
        // door posts and a worn step in front
        const brand = C(pick(['#0f6b70', '#1a4590', '#a3281c', '#c58a1a', '#256b3a', '#7a2f5a'])), painted = life.rnd() < 0.6;
        for (const k of [-1, 1]) F.box('plaster', x + k * (sw / 2 + 0.06), 0, d / 2 + 0.07, 0.16, 2.47, 0.14, painted ? brand : wall, { tile: 4, skip: 'tb' });
        F.box('concrete', x, 0, d / 2 + 0.2, sw, 0.09, 0.42, GREY, { tile: 2, grime: false });
        if (open && rnd() < 0.75) { const side = rnd() < 0.5 ? -1 : 1, [qx, qz] = F.at(x + side * (sw / 2 - 0.3), d / 2 + 0.42); const what = pick(['drumBlue', 'woodbox', 'carton', 'gas', 'chair', 'cement', 'jerrycan', 'basket']); prop(what, qx, 0.1, qz, rnd() * 6, what === 'chair' ? 0.95 : 1); if (what === 'carton') prop('carton', qx + 0.03, 0.44, qz, rnd() * 6, 0.9); }
        const sign = signs?.[i] ?? pick([6, 7, 8, 9, 10, 11, 12, 14]);
        F.panel('sign', 'f', x, 2.5, d / 2 + 0.12, step - 0.35, 0.72, signUV(sign));
        F.box('paint', x, 2.47, d / 2 + 0.05, step - 0.3, 0.78, 0.12, DARK, { grime: false, skip: 'n' });
      } else {
        if (i === Math.floor(n / 2)) F.panel('detail', 'f', x, 0.05, d / 2 + 0.035, 1.1, 2.15, atlas(4));
        else windowAt(F, 'f', x, 1, d / 2 + 0.03, 1.35, 1.25, pick([0, 1]), frameCol);
      }
    }

    // upper floors: balcony in front, windows all round
    for (let f = 1; f < floors; f++) {
      const y = f * fh, bd = 1.25, rail = pick([0, 1]);
      F.box('concrete', 0, y - 0.18, d / 2 + bd / 2, w, 0.18, bd, GREY, { tile: 3 });
      F.solid(0, y - 0.18, d / 2 + bd / 2, w, 0.18, bd);
      if (rail) {
        F.box('plaster', 0, y, d / 2 + bd - 0.07, w, 0.85, 0.12, wall, { tile: 4 });
      } else {
        for (let x = -w / 2 + 0.1; x < w / 2; x += 0.34) F.box('paint', x, y, d / 2 + bd - 0.06, 0.05, 0.85, 0.05, C('#d8d2c2'), { skip: 'tb' });
        F.box('paint', 0, y + 0.85, d / 2 + bd - 0.06, w, 0.08, 0.1, C('#d8d2c2'));
      }
      F.solid(0, y, d / 2 + bd - 0.07, w, 0.9, 0.12);
      for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) F.box('plaster', x, f === 1 ? 0 : y - fh, d / 2 + bd - 0.16, 0.26, fh - 0.18 + (f === 1 ? 0 : 0), 0.26, wall, { tile: 4, skip: 'tb' });
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + step * (i + 0.5);
        if (i === 0) F.panel('detail', 'f', x, y, d / 2 + 0.03, 0.95, 2.1, atlas(3));
        else windowAt(F, 'f', x, y + 0.95, d / 2 + 0.03, 1.4, 1.25, pick([0, 0, 1, 2]), frameCol);
        if (i > 0 && rnd() < 0.3) { const [qx, qz] = F.at(x - step * 0.42, d / 2 + 0.5); prop('chair', qx, y, qz, rnd() * 6, 0.95); }
      }
    }
    for (let f = 0; f < floors; f++) {
      for (const side of ['l', 'r']) for (const u of [-d / 4, d / 4]) if (rnd() < 0.72) {
        windowAt(F, side, u, f * fh + 1, w / 2 + 0.03, 1.15, 1.15, pick([0, 1, 2]), frameCol);
      }
      if (rear) for (let i = 0; i < n; i++) if (!stair || rnd() < 0.4) windowAt(F, 'b', -w / 2 + step * (i + 0.5), f * fh + 1, d / 2 + 0.03, 1.1, 1.1, pick([0, 1, 2]), frameCol);
      if (rnd() < 0.6) { const [qx, qz] = F.at(w / 2 + 0.2, pick([-0.1, 0.1])); prop('aircon', qx, f * fh + 1.5, qz, (o + 1) * Math.PI / 2, 1.05); }
    }

    // roof: low wall, tank, bits and pieces
    const ph = 0.42, pt = 0.16; // low enough to step over while running
    F.box('plaster', 0, H, d / 2 - pt / 2, w, ph, pt, wall, { tile: 4 }); F.solid(0, H, d / 2 - pt / 2, w, ph, pt);
    for (const s of [-1, 1]) { F.box('plaster', s * (w / 2 - pt / 2), H, 0, pt, ph, d - pt * 2, wall, { tile: 4 }); F.solid(s * (w / 2 - pt / 2), H, 0, pt, ph, d - pt * 2); }
    if (!stair) { F.box('plaster', 0, H, -d / 2 + pt / 2, w, ph, pt, wall, { tile: 4 }); F.solid(0, H, -d / 2 + pt / 2, w, ph, pt); }
    else stairs(F, w, d, floors, fh);
    if (rnd() < 0.75) {
      const [tx, tz] = F.at(w / 2 - 1.5, between(-d / 4, d / 4));
      b.box('concrete', tx, H, tz, 1.3, 0.75, 1.3, GREY, { tile: 2, grime: false });
      b.geometry('paint', GEO.tank, place(tx, H + 1.37, tz), BLACK); b.geometry('paint', GEO.drum, place(tx, H + 2.03, tz, 0.9, 0.12, 0.9), BLACK);
      b.solid(tx, H, tz, 1.3, 2, 1.3);
    }
    for (let i = 0; i < 2; i++) if (rnd() < 0.5) { const [x, z] = F.at(between(-w / 2 + 1, w / 2 - 2.5), between(-d / 2 + 1, d / 2 - 1)); for (const [dx, dz] of [[0, 0], [0.1, 0.12]]) b.geometry('paint', GEO.rod, place(x + dx, H + 0.55, z + dz, 1, 1.1, 1), IRON); }
    life.house(F, w, d, H, n, step, { shops, main: Math.abs(cx) < 20 || Math.abs(cz) < 20 || cx > 40 });
    return F;
  }

  /* ---------------- a bungalow with rusty zinc roof ---------------- */
  function bungalow(cx, cz, w, d, o, { wall = pick(WALLS), sign = null, h = 2.75 } = {}) {
    const F = frame(cx, cz, o), rise = d * 0.17, ov = 0.45, frameCol = pick(FRAMES);
    F.box('plaster', 0, 0, 0, w, h, d, wall, { tile: 5, skip: 't' });
    F.solid(0, 0, 0, w, h - 0.05, d, 'house');
    const P = (x, y, z) => { const [a, c] = F.at(x, z); return [a, y, c]; };
    const X = w / 2 + ov, Z = d / 2 + ov, e = h - ov * 0.34, top = h + rise, tint = C(pick(['#ffffff', '#d8cfc8', '#b9a89c', '#fff0e6']));
    const uv = (l) => [[0, 0], [2 * X / 2.2, 0], [2 * X / 2.2, l / 2.2], [0, l / 2.2]];
    b.quad('zinc', P(-X, e, Z), P(X, e, Z), P(X, top, 0), P(-X, top, 0), uv(Z), tint);
    b.quad('zinc', P(X, e, -Z), P(-X, e, -Z), P(-X, top, 0), P(X, top, 0), uv(Z), tint);
    for (const s of [-1, 1]) { const q = [P(s * w / 2, h, s * d / 2), P(s * w / 2, h, -s * d / 2), P(s * w / 2, top - 0.03, 0), P(s * w / 2, top - 0.03, 0)]; b.quad('plaster', ...q, [[0, 0], [d / 5, 0], [d / 10, rise / 5], [d / 10, rise / 5]], wall); }
    F.slope(-X, X, 0, Z, h - 0.1, top, e, 'z'); F.slope(-X, X, -Z, 0, h - 0.1, e, top, 'z');
    const n = Math.max(2, Math.round(w / 3)), door = Math.floor(n / 2);
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); if (i === door) F.panel('detail', 'f', x, 0.03, d / 2 + 0.03, 1, 2.05, atlas(pick([3, 4]))); else windowAt(F, 'f', x, 0.95, d / 2 + 0.03, 1.2, 1.1, pick([0, 1, 2]), frameCol); }
    for (const s of ['l', 'r']) windowAt(F, s, 0, 0.95, w / 2 + 0.03, 1.1, 1.1, pick([1, 2]), frameCol);
    { const [gx, gz] = F.at(-w / 2 + 0.8, d / 2 + 0.55); if (generators++ < 4) { prop('generator', gx, 0, gz, rnd() * 6); b.solid(gx, 0, gz, 0.7, 0.58, 0.6); } else prop('chair', gx, 0, gz, rnd() * 6); }
    if (sign != null) { F.panel('sign', 'f', 0, h - 0.55, d / 2 + 0.55, 3.4, 0.85, signUV(sign)); }
  }

  /* ---------------- small street things ---------------- */
  function umbrella(x, z, r, c1, c2, y = 2.35, floor = 0) {
    // c1 can also be a list of colours that go round the umbrella
    y += floor;
    b.geometry('paint', GEO.post, place(x, floor + (y - floor) / 2, z, 1, y - floor, 1), C('#cfcabb'));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = ((i + 1) / 8) * Math.PI * 2, q = (t, rr, yy) => [x + Math.cos(t) * rr, yy, z + Math.sin(t) * rr], col = Array.isArray(c1) ? c1[i % c1.length] : i % 2 ? c1 : c2;
      b.quad('cloth', q(c, r, y - 0.28), q(a, r, y - 0.28), q(a, r * 0.5, y + 0.06), q(c, r * 0.5, y + 0.06), square(1, 1, 1), col, [0.9, 0.9, 1, 1]);
      b.quad('cloth', q(c, r * 0.5, y + 0.06), q(a, r * 0.5, y + 0.06), [x, y + 0.24, z], [x, y + 0.24, z], square(1, 1, 1), col);
      b.quad('cloth', q(c, r, y - 0.42), q(a, r, y - 0.42), q(a, r, y - 0.28), q(c, r, y - 0.28), square(1, 1, 1), col, [0.8, 0.8, 0.9, 0.9]);
    }
  }
  const FRUIT = ['#ff4a36', '#ff6a2e', '#6fc04a', '#ffc933', '#ff9a40', '#c98a55', '#d84658', '#fff0c8'].map((h) => C(h).multiplyScalar(1.25));
  function stall(x, z, turn = 0) {
    const [w, d] = turn ? [0.95, 2] : [2, 0.95];
    b.box('paint', x, 0.66, z, w, 0.08, d, WOOD); b.solid(x, 0, z, w, 0.78, d, 'stall');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('paint', x + sx * (w / 2 - 0.06), 0, z + sz * (d / 2 - 0.06), 0.07, 0.66, 0.07, WOOD, { skip: 'tb' });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const u = -0.74 + i * 0.49, v = -0.21 + j * 0.42, [px, pz] = turn ? [x + v, z + u] : [x + u, z + v];
      const kind = rnd();
      if (kind < 0.2) prop('bananas', px, 0.79, pz, rnd() * 6, 1.25);
      else if (kind < 0.36) { for (let q = 0; q < 7; q++) prop('onion', px + Math.cos(q * 1.05) * (q ? 0.1 : 0), 0.75 + (q ? 0 : 0.07), pz + Math.sin(q * 1.05) * (q ? 0.1 : 0), q, 1.35); }
      else { prop('basket', px, 0.74, pz, rnd() < 0.5 ? 0 : Math.PI / 2, 0.92); b.geometry('goods', GEO.heap, place(px, 0.83, pz, 0.15, 0.13 + rnd() * 0.06, 0.13, rnd() * 6), pick(FRUIT)); }
    }
    umbrella(x, z, 1.55, ...pick([['#c8281c', '#f2ead6'], ['#1f5fa8', '#f2c41f'], ['#15803d', '#f2ead6'], ['#e07a1a', '#1f4f8a'], ['#7a2a6a', '#f2ead6']]).map(C));
    for (let i = 0; i < 2; i++) { const px = x + between(-1.6, 1.6), pz = z + (turn ? between(-1, 1) : 0.95); if (rnd() < 0.5) { prop('basket', px, 0, pz, rnd() * 6, 1.9); b.geometry('goods', GEO.heap, place(px, 0.16, pz, 0.3, 0.26, 0.24, rnd() * 6), pick(FRUIT)); } else prop(pick(['woodbox', 'carton', 'jerrycan', 'chair']), px, 0, pz, rnd() * 6); }
  }
  function shack(x, z, w, d, o, sign) {
    const F = frame(x, z, o), P = (a, y, c) => { const [p, q] = F.at(a, c); return [p, y, q]; };
    F.box('zinc', 0, 0, -d / 2, w, 2.3, 0.06, C('#c9c2ba'), { tile: 2.2 }); F.solid(0, 0, -d / 2, w, 2.3, 0.12);
    for (const s of [-1, 1]) { F.box('zinc', s * w / 2, 0, -d / 4, 0.06, 2.3, d / 2, C('#b9aca2'), { tile: 2.2 }); F.solid(s * w / 2, 0, -d / 4, 0.12, 2.3, d / 2); F.box('paint', s * (w / 2 - 0.05), 0, d / 2, 0.1, 2.5, 0.1, WOOD); }
    b.quad('zinc', P(-w / 2 - 0.3, 2.45, d / 2 + 0.5), P(w / 2 + 0.3, 2.45, d / 2 + 0.5), P(w / 2 + 0.3, 2.9, -d / 2 - 0.3), P(-w / 2 - 0.3, 2.9, -d / 2 - 0.3), square(w + 0.6, d + 0.8, 2.2), C('#e0d6cc'));
    F.slope(-w / 2 - 0.3, w / 2 + 0.3, -d / 2 - 0.3, d / 2 + 0.5, 2.3, 2.9, 2.45, 'z');
    F.box('paint', 0, 0.75, 0.2, w * 0.7, 0.07, 0.6, WOOD); F.box('paint', 0, 0, 0.2, w * 0.62, 0.75, 0.06, WOOD); F.solid(0, 0, 0.2, w * 0.7, 0.82, 0.6);
    for (let i = 0; i < 5; i++) { const [px, pz] = F.at(-w * 0.28 + i * w * 0.14, 0.2); prop('pot', px, 0.82, pz, rnd() * 6, 1.5); }
    if (sign != null) { F.panel('sign', 'f', 0, 2.1, d / 2 + 0.46, Math.min(w, 3.6), 0.8, signUV(sign)); }
  }
  function palm(x, z, h = between(6, 9)) {
    const lean = between(-0.7, 0.7), lz = between(-0.5, 0.5), N = 6; let prev = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, r = 0.2 - 0.07 * t + (i === 0 ? 0.08 : 0), c = [x + lean * t * t, h * t, z + lz * t * t];
      const ring = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]; });
      if (prev) for (let k = 0; k < 7; k++) { const m = (k + 1) % 7; b.quad('concrete', prev[m], prev[k], ring[k], ring[m], square(0.3, h / N, 1.3), C('#9a8a72'), [0.7, 0.7, 1, 1]); }
      prev = ring;
    }
    const top = [x + lean, h, z + lz];
    for (let k = 0; k < 17; k++) {
      // young leaves stand up in the middle, old leaves hang down outside
      const age = k / 17, a = k * 2.4 + rnd() * 0.3, L = between(2.5, 3.3), up = 1.15 - age * 1.25, W = 0.95, sx = -Math.sin(a) * W, sz = Math.cos(a) * W;
      const pt = (t) => { const r = L * t * (1 - 0.22 * t * (1 + age)); return [top[0] + Math.cos(a) * r, top[1] + up * r * 0.95 - (0.35 + age * 0.55) * r * r * 0.42, top[2] + Math.sin(a) * r]; };
      for (let s = 0; s < 4; s++) { const p = pt(s / 4), q = pt((s + 1) / 4), v0 = 0.5 * (s / 4), v1 = 0.5 * ((s + 1) / 4), c = C('#ffffff').multiplyScalar(1.05 - age * 0.35);
        for (const k2 of [-1, 1]) b.quad('leaf', ...(k2 < 0 ? [[p[0] - sx, p[1] - 0.2, p[2] - sz], p, q, [q[0] - sx, q[1] - 0.2, q[2] - sz]] : [p, [p[0] + sx, p[1] - 0.2, p[2] + sz], [q[0] + sx, q[1] - 0.2, q[2] + sz], q]), k2 < 0 ? [[0, v0], [0.25, v0], [0.25, v1], [0, v1]] : [[0.25, v0], [0.5, v0], [0.5, v1], [0.25, v1]], c); }
    }
    b.solid(x, 0, z, 0.36, h, 0.36, 'tree');
  }
  function tree(x, z, h = between(4.5, 6.5)) {
    // The trunk and the places where leaves grow both come from a scanned tree.
    const k = h / 3.1, turn = rnd() * 6, cs = Math.cos(turn), sn = Math.sin(turn);
    prop('trunk', x, 0, z, turn, k); b.solid(x, 0, z, 0.5, h * 0.5, 0.5, 'tree');
    const mid = [x + (0.1 * cs + 0.9 * sn) * k, 2.3 * k, z + (-0.1 * sn + 0.9 * cs) * k];
    for (const [lx, ly, lz, size] of CROWN) {
      const px = x + (lx * cs + lz * sn) * k, py = ly * k, pz = z + (-lx * sn + lz * cs) * k, s = size * k * 1.55;
      const out = new V3(px - mid[0], (py - mid[1]) * 1.2 + 0.4, pz - mid[2]).normalize(), shade = 0.62 + 0.5 * Math.min(1, Math.max(0, (py / k - 1.2) / 2));
      for (let c = 0; c < 2; c++) {
        const m = new M4().compose(new V3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(between(-0.5, 0.5), turn + c * 1.57 + rnd(), between(-0.7, 0.7))), new V3(s, s, s)), u = rnd() < 0.5 ? 0 : 0.5;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => new V3(p, q, 0).applyMatrix4(m).toArray());
        b.quad('leaf', ...corners, [[u, 0.5], [u + 0.5, 0.5], [u + 0.5, 1], [u, 1]], C('#ffffff').multiplyScalar(1.35 * shade), ONES4, out.toArray());
      }
    }
  }
  /* Grass and weeds at the foot of walls and in the corners of yards. */
  function grass(x, z, s = between(0.4, 0.8)) {
    const a = rnd() * 3; for (let k = 0; k < 2; k++) { const dx = Math.cos(a + k * 1.5) * s * 0.5, dz = Math.sin(a + k * 1.5) * s * 0.5; b.quad('leaf', [x - dx, 0, z - dz], [x + dx, 0, z + dz], [x + dx, s * 0.55, z + dz], [x - dx, s * 0.55, z - dz], [[0.5, 0], [1, 0], [1, 0.27], [0.5, 0.27]], C(pick(['#fff2b8', '#e9e0a0', '#ffe9b0'])).multiplyScalar(between(0.9, 1.3)), [0.8, 0.8, 1, 1], [0, 1, 0]); }
  }
  const tyres = (x, z, n = 4) => { for (let i = 0; i < n; i++) prop('tyre', x + between(-0.04, 0.04), 0.09 + i * 0.165, z + between(-0.04, 0.04), 0, 1.08, WHITE, Math.PI / 2); b.solid(x, 0, z, 0.66, n * 0.19, 0.66); };
  const drum = (x, z) => { prop(pick(['drumBlue', 'drumRed', 'drumBlue']), x, 0, z, rnd() * 6); b.solid(x, 0, z, 0.56, 0.9, 0.56); };
  function blocks(x, z, nx, ny, nz) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) if (j < ny - 1 || rnd() < 0.7) b.box('concrete', x + i * 0.47, j * 0.23, z + k * 0.24, 0.45, 0.22, 0.225, C(pick(['#c9c5ba', '#b5b1a6', '#d4d0c6'])), { tile: 1.7, grime: false });
    b.solid(x + (nx - 1) * 0.235, 0, z + (nz - 1) * 0.12, nx * 0.47, ny * 0.23, nz * 0.24);
  }

  const life = streetLife({ b, place, prop, umbrella, quality, palm: (...a) => palm(...a) });

  /* ================================================================
   * Rows of buildings along the roads
   * ================================================================ */
  function row(x0, z0, len, o, { alongX = false, special = {}, floorsFrom = [1, 2, 2, 3], stair = true, depth = 8.6 } = {}) {
    // Splits one side of a block into houses with narrow alleys between them.
    const n = Math.round(len / 10.6), lot = len / n; let last = null;
    for (let i = 0; i < n; i++) {
      const gap = i % 2 ? 1.3 : 1.9, w = lot - gap, c = lot * (i + 0.5);
      const cx = alongX ? x0 + c : x0, cz = alongX ? z0 : z0 + c, s = special[i];
      if (s === 'skip') { last = null; continue; }
      let floors = s?.floors ?? pick(floorsFrom);
      if (floors === 1 && !s) { bungalow(cx, cz, w, depth, o); last = null; continue; }
      if (floors === 1) floors = 2;
      house(cx, cz, w, depth, o, { floors, signs: s?.signs, wall: s?.wall ? C(s.wall) : pick(WALLS), stair, shops: s?.shops ?? true });
      // A plank bridge joins roofs of different height, so you can run across.
      if (last && last.floors !== floors) {
        const lowFirst = last.floors < floors, a = Math.min(last.floors, floors) * 3.2, bH = Math.max(last.floors, floors) * 3.2 + 0.42;
        const edge = (alongX ? x0 : z0) + lot * i, lo = edge - 3.9, hi = edge + 3.9, s0 = lowFirst ? lo : edge - 1, s1 = lowFirst ? edge + 1 : hi;
        plank(alongX ? 'x' : 'z', s0, s1, alongX ? z0 + 1.2 : x0 + 1.2, lowFirst ? a : bH, lowFirst ? bH : a);
      }
      last = { floors };
    }
  }
  function plank(axis, s0, s1, side, h0, h1) {
    const w = 0.55, q = (s, v, y) => (axis === 'x' ? [s, y, side + v] : [side + v, y, s]);
    for (const k of [-1, 1]) {
      const o = k * 0.3, c = [q(s0, o + w / 2, h0 + 0.04), q(s1, o + w / 2, h1 + 0.04), q(s1, o - w / 2, h1 + 0.04), q(s0, o - w / 2, h0 + 0.04)];
      b.quad('paint', ...(axis === 'x' ? c : c.reverse()), square(1, 1, 1), C('#8a6a46')); b.quad('paint', ...c.map(([x, y, z]) => [x, y - 0.06, z]).reverse(), square(1, 1, 1), C('#5a4630'));
    }
    if (axis === 'x') b.slope(s0, s1, side - 0.6, side + 0.6, Math.min(h0, h1) - 0.2, h0 + 0.05, h1 + 0.05, 'x');
    else b.slope(side - 0.6, side + 0.6, s0, s1, Math.min(h0, h1) - 0.2, h0 + 0.05, h1 + 0.05, 'z');
  }

  /* ---- NW: tight residential streets, best for roof running ---- */
  row(-14.6, -53, 44, 1, { special: { 2: { floors: 2, signs: [5, 5, 12], wall: '#9fb9bd' } }, floorsFrom: [2, 3, 2] });
  row(-49, -53, 44, 3, { floorsFrom: [2, 2, 3] });
  row(-43, -48.5, 22.5, 2, { alongX: true, floorsFrom: [2, 3] });
  row(-43, -13.5, 22.5, 0, { alongX: true, floorsFrom: [2, 2] });
  bungalow(-31, -31, 11, 7, 0); tree(-22.5, -30); tree(-40, -36); palm(-41, -26); drum(-25, -25); tyres(-37, -24, 3); blocks(-26, -37, 3, 3, 2);

  /* ---- SE: shops, police post, vehicle yard ---- */
  row(14.6, 9, 44, 3, { special: { 0: { floors: 2, signs: [6, 6, 10] }, 1: { floors: 2, signs: [2, 2, 7], wall: '#d5a08c' }, 2: { floors: 3, signs: [8, 11, 14] }, 3: { floors: 2, signs: [4, 4, 4], wall: '#8fa6b8' } } });
  PLACES.clothes.z = 9 + 16.5; PLACES.police.z = 9 + 38.5;
  row(49, 9, 44, 1, {});
  row(20.5, 13.5, 22.5, 2, { alongX: true, floorsFrom: [2, 3] });
  // vehicle yard facing south
  { const F = frame(31.5, 44, 0); F.box('plaster', 0, 0, -3, 12, 3, 4, C('#d9b868'), { tile: 5 }); F.solid(0, 0, -3, 12, 3, 4, 'house'); F.panel('shop', 'f', -3, 0.05, -0.97, 2.6, 2.3, [[0, 0], [1, 0], [1, 1], [0, 1]]); F.panel('detail', 'f', 3, 0.05, -0.97, 2.6, 2.3, atlas(4)); F.panel('sign', 'f', 0, 2.2, -0.9, 5, 1, signUV(3)); tyres(25, 45, 5); tyres(25.8, 44.3, 3); drum(38, 44.4); drum(38.7, 44.8); PLACES.auto.x = 31.5; PLACES.auto.z = 46.5; }
  tree(42, 33); palm(23, 32); bungalow(33, 30, 10, 7, 0);

  /* ---- NE: market, bus stop, canteen, filling station ---- */
  row(49, -53, 44, 1, { special: { 1: { floors: 2, signs: [1, 1, 1], wall: '#ece6d8' } } });
  PLACES.wholesale.x = 54.2; PLACES.wholesale.z = -53 + 16.5;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) if (!(i === 1 && j === 2)) stall(17 + i * 6.3 + between(-0.4, 0.4), -45 + j * 5.6 + between(-0.4, 0.4), (i + j) % 2);
  b.box('paint', 23.3, 0.66, -33.8, 2, 0.08, 0.95, WOOD); b.solid(23.3, 0, -33.8, 2, 0.75, 0.95); umbrella(23.3, -33.8, 1.6, C('#f2c41f'), C('#15803d')); PLACES.stall.x = 23.3; PLACES.stall.z = -32.5;
  shack(24, -12.2, 6, 3.4, 0, 0); PLACES.food.x = 24; PLACES.food.z = -9.2;
  for (const x of [20.6, 27.6]) { b.box('paint', x, 0.38, -9.6, 0.34, 0.06, 1.8, WOOD); b.box('paint', x, 0, -9.6, 0.1, 0.38, 1.5, WOOD); b.solid(x, 0, -9.6, 0.34, 0.44, 1.8); }
  shack(33.5, -12.4, 4.2, 3, 0, 14); shack(13.5, -50.5, 4.2, 3, 1, 6);
  { // filling station: flat canopy you can climb onto from the office roof
    const cx = 31, cz = -51.5; b.box('paint', cx, 4.1, cz, 13, 0.55, 6.5, C('#d9281c')); b.box('paint', cx, 4.22, cz, 13.06, 0.18, 6.56, C('#f5f1e6')); b.solid(cx, 4.1, cz, 13, 0.55, 6.5);
    for (const s of [-4.4, 4.4]) { b.box('paint', cx + s, 0, cz, 0.35, 4.1, 0.35, C('#e9e5da'), { skip: 'tb' }); b.solid(cx + s, 0, cz, 0.35, 4.1, 0.35); b.box('paint', cx + s + 1, 0.15, cz, 0.55, 1.5, 0.9, C('#d9281c')); b.box('paint', cx + s + 1, 1.0, cz, 0.58, 0.4, 0.7, BLACK); b.solid(cx + s + 1, 0, cz, 0.55, 1.7, 0.9); b.box('concrete', cx + s + 0.5, 0, cz, 2.2, 0.15, 1.5, GREY); }
    b.quad('sign', [cx - 2.2, 4.1, cz - 3.3].map((v, i) => (i === 0 ? cx + 2.2 : v)), [cx - 2.2, 4.1, cz - 3.3], [cx - 2.2, 4.65, cz - 3.3], [cx + 2.2, 4.65, cz - 3.3], signUV(15));
  }
  palm(11.5, -14); palm(41, -46); tree(12, -42); tree(41.5, -22, 6.5);
  // bus stop shelter on the main road
  { const F = frame(9.4, -27, 3); F.box('zinc', 0, 2.5, 0, 6, 0.06, 1.7, WHITE, { tile: 2 }); F.solid(0, 2.45, 0, 6, 0.12, 1.7); for (const x of [-2.8, 2.8]) { F.box('paint', x, 0, -0.7, 0.1, 2.5, 0.1, C('#e0b31c')); F.solid(x, 0, -0.7, 0.1, 2.5, 0.1); } F.box('paint', 0, 0.42, -0.55, 5, 0.07, 0.4, WOOD); F.solid(0, 0, -0.55, 5, 0.48, 0.4); }

  /* ---- SW: building site and your land ---- */
  row(-14.6, 9, 22, 1, { special: { 0: { floors: 3 } } });
  row(-49, 9, 11, 3, {}); row(-49, 42, 11, 3, {});
  row(-43, 13.5, 22.5, 2, { alongX: true });
  row(-43, 48.5, 22.5, 0, { alongX: true });
  { // the unfinished building: open floors, columns and a ramp, good for climbing
    const cx = -16, cz = 45, W = 12, D = 13;
    for (let f = 1; f <= 2; f++) { b.box('concrete', cx, f * 3.2 - 0.22, cz, W, 0.22, D, GREY, { tile: 4 }); b.solid(cx, f * 3.2 - 0.22, cz, W, 0.22, D); }
    for (let f = 0; f < 3; f++) for (const x of [-5.7, 0, 5.7]) for (const z of [-6.2, 0, 6.2]) { const h = f === 2 ? 1.1 : 2.98; b.box('concrete', cx + x, f * 3.2, cz + z, 0.3, h, 0.3, GREY, { tile: 2, skip: 'tb' }); b.solid(cx + x, f * 3.2, cz + z, 0.3, h, 0.3); if (f === 2) for (const q of [-0.09, 0.09]) b.geometry('paint', GEO.rod, place(cx + x + q, 7.9, cz + z + q, 1, 1.3, 1), IRON); }
    plank('z', cz - 10.6, cz - 6.2, cx + 3, 0, 3.2);
    { const s0 = cz + 5, s1 = cz - 5.2; plank('z', s1, s0, cx - 4, 6.4, 3.2); }
    for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) if (i + j < 11) b.box('concrete', cx - 5.7 + i * 0.47, 3.2 + j * 0.23, cz - 6.2, 0.45, 0.22, 0.2, C('#c4c0b5'), { tile: 1.7, grime: false }); b.solid(cx - 3.6, 3.2, cz - 6.2, 4.3, 1.5, 0.22);
    b.geometry('dirt', GEO.heap, place(-25.5, 0, 40, 2.2, 1.25, 2), C('#f2e3c4')); b.solid(-25.5, 0, 40, 2.6, 0.7, 2.4);
    blocks(-26.5, 44, 5, 4, 3); blocks(-26.5, 46.5, 4, 5, 2); drum(-24, 50); drum(-24.6, 50.4, '#1f4f8a');
    PLACES.site.x = -16; PLACES.site.z = 41.5; PLACES.blocks = { name: 'Block pile', x: -25.3, z: 43 };
  }
  PLACES.parcels.x = -9.2; PLACES.parcels.z = -53 + 27.5;
  PLACES.plot = { name: 'Plot of land', x: -54.6, z: 31, hx: -47, hz: 31 };

  /* ---- outer ring, so the neighbourhood feels like part of a city ---- */
  for (const [x, o] of [[-71.3, 1]]) row(x, -64, 128, o, { depth: 8.6, floorsFrom: [1, 2, 2, 3] });
  for (const [z, o] of [[-71.3, 0], [71.3, 2]]) row(-64, z, 128, o, { alongX: true, floorsFrom: [1, 2, 2, 3] });
  for (const s of [-1, 1]) for (let i = -9; i <= 9; i++) {
    for (const [x, z] of [[s * between(86, 98), i * 10.5], [i * 10.5, s * between(86, 98)], [s * between(106, 128), i * 14], [i * 14, s * between(106, 128)]]) {
      const w = between(7, 11), d = between(7, 11), f = pick([1, 2, 2, 3, 4]);
      if (Math.abs(x) < 80 && Math.abs(z) < 80) continue;
      if (x + w / 2 > SHORE - 4) continue; // the lagoon starts here
      if (f === 1) { bungalow(x, z, w, d, pick([0, 1, 2, 3])); continue; }
      b.box('plaster', x, 0, z, w, f * 3.1, d, pick(WALLS), { tile: 5 });
      for (let k = 0; k < f; k++) for (const u of [-w / 4, w / 4]) { const zz = z - Math.sign(z || 1) * (d / 2 + 0.03); if (z < 0) b.quad('detail', [x + u - 0.6, k * 3.1 + 1, zz], [x + u + 0.6, k * 3.1 + 1, zz], [x + u + 0.6, k * 3.1 + 2.1, zz], [x + u - 0.6, k * 3.1 + 2.1, zz], atlas(0)); else b.quad('detail', [x + u + 0.6, k * 3.1 + 1, zz], [x + u - 0.6, k * 3.1 + 1, zz], [x + u - 0.6, k * 3.1 + 2.1, zz], [x + u + 0.6, k * 3.1 + 2.1, zz], atlas(1)); }
    }
  }
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, r = between(84, 135); if (Math.cos(a) * r < SHORE - 5) (rnd() < 0.6 ? palm : tree)(Math.cos(a) * r, Math.sin(a) * r, between(8, 13)); }

  /* ================================================================
   * Kerbs, drains, road paint, power lines, lamps
   * ================================================================ */
  const lampSpots = [];
  const kerb = (x0, x1, z0, z1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    b.box('concrete', cx, 0, cz, w, 0.16, d, C('#c8c2b4'), { tile: 3.2, grime: false }); b.solid(cx, 0, cz, w, 0.16, d, 'kerb');
  };
  for (const s of [-1, 1]) for (const [a, e] of [[-55, -7.5], [7.5, 55]]) {
    kerb(s * 8.6 - 0.95, s * 8.6 + 0.95, a, e);                       // main road walkway
    b.box('paint', s * 7.25, 0.005, (a + e) / 2, 0.42, 0.02, e - a, C('#15130f'), { grime: false }); // open drain
    for (let z = a; z < e; z += 7) b.box('concrete', s * 7.25, 0.02, z + 1, 0.5, 0.1, 2, GREY, { tile: 2, grime: false });
    kerb(a + 1.4, e - 1, s * 7.3 - 0.8, s * 7.3 + 0.8);
  }
  const paintLine = (x, z, w, d, c = '#cfcabb') => b.quad('paint', [x - w / 2, 0.022, z + d / 2], [x + w / 2, 0.022, z + d / 2], [x + w / 2, 0.022, z - d / 2], [x - w / 2, 0.022, z - d / 2], square(1, 1, 1), C(c).multiplyScalar(0.72));
  for (let z = -52; z < 54; z += 5.5) if (Math.abs(z) > 10) { paintLine(0, z, 0.16, 2.6, '#d8b84a'); }
  for (let x = -52; x < 54; x += 5.5) if (Math.abs(x) > 11) paintLine(x, 0, 2.6, 0.14);
  for (let x = -6; x <= 6; x += 1.2) for (const z of [-8.4, 8.4]) paintLine(x, z, 0.55, 2.4);

  const wires = [];
  const line = (a, c, sag) => { let p = a; for (let i = 1; i <= 8; i++) { const t = i / 8, q = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]; wires.push(...p, ...q); p = q; } };
  const poles = (pts, arm) => pts.forEach(([x, z], i) => {
    b.geometry('concrete', GEO.pole, place(x, 4.2, z), C('#b9b2a4')); b.solid(x, 0, z, 0.3, 8, 0.3, 'pole');
    const A = (k) => (arm === 'x' ? [x + k, 7.9, z] : [x, 7.9, z + k]);
    b.box('paint', x, 7.85, z, arm === 'x' ? 1.7 : 0.1, 0.1, arm === 'x' ? 0.1 : 1.7, WOOD);
    const n = pts[i + 1]; if (n) for (const k of [-0.75, -0.25, 0.3, 0.75]) { const e = arm === 'x' ? [n[0] + k, 7.9, n[1]] : [n[0], 7.9, n[1] + k]; line(A(k), e, 0.55 + rnd() * 0.7); }
    for (let k = 0; k < 3; k++) { const r = roofs.filter((h) => Math.hypot(h.cx - x, h.cz - z) < 17); if (r.length) { const h = pick(r); line([x, 7.3, z], [h.cx + between(-3, 3), h.H + 0.2, h.cz + between(-3, 3)], 0.5); } }
    if (i % 2 === 0) { const side = arm === 'x' ? [x > 0 ? -1.5 : 1.5, 0] : [0, z > 0 ? -1.5 : 1.5]; b.box('paint', x + side[0] / 2, 6.6, z + side[1] / 2, Math.abs(side[0]) + 0.08, 0.07, Math.abs(side[1]) + 0.08, DARK); b.box('lamp', x + side[0], 6.5, z + side[1], 0.55, 0.1, 0.3); lampSpots.push([x + side[0] * 1.3, z + side[1] * 1.3]); }
  });
  poles([-53, -32, -11, 12, 33, 54].map((z) => [9.3, z]), 'x'); poles([-53, -30, -10, 11, 32, 53].map((z) => [-9.3, z]), 'x');
  poles([-50, -30, -12, 14, 34, 52].map((x) => [x, 7.8]), 'z'); poles([-54, -28, 0, 28, 54].map((z) => [64.6, z]), 'x'); poles([-54, -28, 0, 28, 54].map((z) => [-64.6, z]), 'x');
  poles([-52, -26, 2, 28, 52].map((x) => [x, -64.6]), 'z'); poles([-52, -26, 2, 28, 52].map((x) => [x, 64.6]), 'z');
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  root.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: '#16130f', transparent: true, opacity: 0.85 })));

  // rubbish and clutter along the streets
  for (let i = 0; i < 90; i++) { const along = between(-54, 54), s = pick([-1, 1]), [x, z] = rnd() < 0.5 ? [s * between(9.7, 10), along] : [along, s * between(55.5, 56)]; if (Math.abs(along) < 9) continue; b.box('paint', x, 0.16 * (Math.abs(x) < 11 ? 1 : 0), z, between(0.08, 0.3), between(0.03, 0.14), between(0.08, 0.25), C(pick(['#d9d4c6', '#1b1b1c', '#3a6ea5', '#8a5a34', '#c33', '#d8b84a'])), { grime: false }); }

  // bigger things people leave outside: rubbish bags, chairs, generators, boxes, barriers
  const scatter = (name, x, z, solid = 0, h = 0.5) => { const y = b.solids.some((q) => q.tag === 'kerb' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) ? 0.16 : 0; prop(name, x, y, z, rnd() * 6); if (solid) b.solid(x, y, z, solid, h, solid); };
  for (let i = 0; i < 64; i++) {
    const a = between(-53, 53), s = pick([-1, 1]), [x, z] = pick([[s * 9.75, a], [s * 55.9, a], [a, s * 8.35], [a, s * 55.9]]); if (Math.abs(a) < 11 || b.solids.some((q) => q.tag !== 'kerb' && x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.5 && z < q.z1 + 0.5 && q.y0 < 1)) continue;
    const what = pick(['trashbag', 'trashbag', 'chair', 'woodbox', 'carton', 'jerrycan', 'tyre', 'bench', 'gas', 'cement']);
    if (what === 'tyre') tyres(x, z, pick([2, 3, 4])); else scatter(what, x, z, ['bench', 'woodbox'].includes(what) ? 0.6 : 0, 0.55); if (what === 'trashbag') scatter('trashbag', x + 0.4, z + 0.3);
  }
  for (const [x, z, t] of [[-63.3, -6, 0.1], [-63.2, 6, 0.1], [63.3, -6, 0], [63.2, 7, 0.1], [-7, -63.2, 1.6], [7.5, -63.3, 1.6], [-7, 63.3, 1.6], [7, 63.2, 1.5], [-26, 52.6, 0.4]]) { prop('barrier', x, 0, z, t, 1.1); b.solid(x, 0, z, 1.2, 0.85, 1.2); }
  for (const [x, z, t] of [[9.9, -12.6, 1.57], [-10, 12.2, -1.57], [-55.4, -12, 1.57], [55.3, 12.4, -1.57]]) { prop('utility', x, 0.1, z, t, 1.25); b.solid(x, 0, z, 0.6, 1.4, 1.1); }
  for (const [x, z] of [[21.9, -12.6], [25.8, -12.9], [20, -9.2], [28.4, -9.8], [22.4, -7.9]]) prop('chair', x, 0, z, rnd() * 6);
  for (let i = 0; i < 9; i++) prop('cement', -22.5 + (i % 3) * 0.55, Math.floor(i / 3) * 0.17, 47.5, 0.02 * i, 1);
  b.solid(-21.9, 0, 47.5, 1.7, 0.5, 0.75);

  // grass wherever soil meets a wall, and loose tufts in the yards
  for (const q of [...b.solids]) if (q.tag === 'house' && Math.abs(q.x0) < 78 && Math.abs(q.z0) < 78) for (let i = 0; i < 5; i++) { const e = pick([0, 1, 2, 3]), t = rnd(); const [x, z] = e === 0 ? [q.x0 - 0.2, q.z0 + (q.z1 - q.z0) * t] : e === 1 ? [q.x1 + 0.2, q.z0 + (q.z1 - q.z0) * t] : e === 2 ? [q.x0 + (q.x1 - q.x0) * t, q.z0 - 0.2] : [q.x0 + (q.x1 - q.x0) * t, q.z1 + 0.2]; if (Math.abs(x) < 11) continue; grass(x, z); if (rnd() < 0.5) grass(x + between(-0.5, 0.5), z + between(-0.5, 0.5)); }
  for (let i = 0; i < 150; i++) { const x = between(-56, 56), z = between(-56, 56); if (Math.abs(x) < 10.5 || Math.abs(z) < 9 || b.solids.some((q) => x > q.x0 - 0.3 && x < q.x1 + 0.3 && z > q.z0 - 0.3 && z < q.z1 + 0.3)) continue; grass(x, z); grass(x + 0.3, z + 0.2); }

  life.roadside();
  const boats = new Builder(), boatGroup = new THREE.Group();
  life.waterfront(boats);
  boats.finish(mats, boatGroup);
  root.add(boatGroup);

  b.finish(mats, root);

  /* ================================================================
   * Ground: one surface that blends dirt, cracked tar and puddles
   * ================================================================ */
  const MASK = 256; // metres covered by the mask picture
  const mask = canvas(1024, 1024, (g) => {
    const s = 1024 / MASK, X = (v) => (v + MASK / 2) * s;
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#f00'; g.filter = 'blur(1.6px)';
    ROADS.at.forEach((c, i) => { const hx = ROADS.halfX[i], hz = ROADS.halfZ[i]; g.fillRect(X(c - hx), X(-60 - 4), hx * 2 * s, 128 * s); g.fillRect(X(-64), X(c - hz), 128 * s, hz * 2 * s); });
    g.fillRect(X(20), X(-56), 22 * s, 11 * s); g.fillRect(X(63), X(-62), 9 * s, 124 * s);
    g.globalCompositeOperation = 'lighter'; g.filter = 'blur(2.4px)'; g.fillStyle = '#0f0';
    for (let i = 0; i < 85; i++) { const r = ROADS.at[i % 3], a = between(-58, 58), o = between(-1, 1) * (i % 3 === 1 ? 6 : 4.5), [x, z] = i % 2 ? [r + o, a] : [a, r + o]; g.save(); g.translate(X(x), X(z)); g.rotate(rnd() * 3); g.beginPath(); g.ellipse(0, 0, between(2, 8), between(1.5, 4), 0, 0, 7); g.fill(); g.restore(); }
  });
  mask.colorSpace = THREE.NoColorSpace;
  const cracks = crackTexture(quality.low ? 256 : 512);
  // where the tar has broken: big tired areas, and potholes in the middle of them
  const damage = canvas(1024, 1024, (g) => {
    const s = 1024 / MASK, X = (v) => (v + MASK / 2) * s;
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.globalCompositeOperation = 'lighter';
    const spot = (x, z, r, c) => { const q = g.createRadialGradient(X(x), X(z), 0, X(x), X(z), r * s); q.addColorStop(0, c); q.addColorStop(0.55, c); q.addColorStop(1, '#000'); g.fillStyle = q; g.beginPath(); g.arc(X(x), X(z), r * s, 0, 7); g.fill(); };
    for (let i = 0; i < 130; i++) { const r = ROADS.at[i % 3], a = between(-62, 62), o = between(-1, 1) * (i % 3 === 1 ? 7 : 4.5), [x, z] = i % 2 ? [r + o, a] : [a, r + o]; spot(x, z, between(3, 7), '#a00000'); for (let q = 0; q < 3; q++) if (rnd() < 0.6) spot(x + between(-1.6, 1.6), z + between(-1.6, 1.6), between(0.7, 1.7), '#30c000'); }
    for (let i = 0; i < 26; i++) { const x = between(64, 74), z = between(-58, 58); spot(x, z, between(2, 6), '#a00000'); if (i % 2) spot(x, z, between(0.7, 1.6), '#30c000'); }
  });
  damage.colorSpace = THREE.NoColorSpace; damage.flipY = false; mask.flipY = false;
  const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uMask: { value: mask }, uDirt: { value: tex.dirt }, uDirtN: { value: tex.dirt_n }, uTar: { value: tex.asphalt }, uTarN: { value: tex.asphalt_n }, uCrack: { value: cracks }, uDamage: { value: damage } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vW; uniform sampler2D uMask, uDirt, uDirtN, uTar, uTarN, uCrack, uDamage;' + NOISE)
      .replace('#include <map_fragment>', `
        vec3 m = texture2D(uMask, vW / ${MASK.toFixed(1)} + 0.5).rgb;
        vec3 big = texture2D(uDirt, vW / 31.0).rgb;
        vec3 d = texture2D(uDirt, vW / 3.6).rgb;
        float rough = d.g * 1.5 + big.g - 1.2;
        float road = smoothstep(0.42, 0.62, m.r + rough * 0.55);
        float pud = smoothstep(0.34, 0.5, m.g + rough * 0.35) ;
        d = mix(vec3(dot(d, vec3(0.33))), d, 0.72) * (0.55 + big.g * 0.72) * vec3(0.92, 0.86, 0.80);
        vec3 t = texture2D(uTar, vW / 5.0).rgb * (0.62 + big.g * 0.5) * vec3(0.95, 0.98, 1.04);
        // cracks, loose plates and potholes
        vec3 hurt = texture2D(uDamage, vW / 256.0 + 0.5).rgb;
        vec4 crack = texture2D(uCrack, vW / 5.6);
        float broken = smoothstep(0.22, 0.52, hurt.r + rough * 0.45 + (wn(vW * 0.9) - 0.5) * 0.35) * road;
        float hole = smoothstep(0.42, 0.62, hurt.g + (crack.g - 0.5) * 0.35 + rough * 0.25) * road;
        float line = crack.r * mix(smoothstep(0.72, 1.0, big.g + 0.45) * 0.35, 1.0, broken);
        t *= mix(1.0, 0.86 + crack.g * 0.3, broken);
        t = mix(t, vec3(0.030, 0.027, 0.025), line * 0.78 * road);
        t = mix(t, mix(vec3(0.075, 0.068, 0.062), d * 0.5, 0.25) * (0.75 + crack.g * 0.5), hole);
        t *= 1.0 - smoothstep(0.3, 0.42, hurt.g + (crack.g - 0.5) * 0.35 + rough * 0.25) * (1.0 - hole) * 0.35; // dark rim
        t = mix(t, d * 0.8, smoothstep(0.98, 0.6, m.r) * 0.5 + clamp(rough, 0.0, 1.0) * 0.28);
        vec3 col = mix(d, t, road);
        col = mix(col, col * vec3(0.34, 0.30, 0.27), pud);
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.97, 0.82, road), 0.06, smoothstep(0.5, 1.0, pud));')
      .replace('#include <normal_fragment_maps>', `
        vec3 gn = mix(texture2D(uDirtN, vW / 3.6).xyz, texture2D(uTarN, vW / 5.0).xyz, road) * 2.0 - 1.0;
        gn.xy *= 1.1;
        gn.xy += (crack.ba * 2.0 - 1.0) * max(broken, hole) * 1.5;
        gn.xy *= 1.0 - pud;
        normal = normalize((viewMatrix * vec4(gn.x, gn.z, -gn.y, 0.0)).xyz);`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SHORE + 260, 520, 8, 8), groundMat);
  ground.position.x = (SHORE - 260) / 2;
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  /* ================================================================
   * The lagoon: small waves made from two moving layers, and the sky in it
   * ================================================================ */
  const waterTime = { value: 0 };
  const waterMat = new THREE.MeshStandardMaterial({ color: '#16353c', roughness: 0.16, metalness: 0, envMapIntensity: 1.15 });
  waterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = waterTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uT;${NOISE}
        float wave(vec2 p) { return wn(p * 0.55 + vec2(uT * 0.35, uT * 0.12)) + wn(p * 1.3 - vec2(uT * 0.28, uT * 0.5)) * 0.55 + wn(p * 3.4 + vec2(uT * 0.8, -uT * 0.4)) * 0.22; }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.075, 0.085, 0.060), diffuseColor.rgb, smoothstep(75.0, 88.0, vW.x));')
      .replace('#include <normal_fragment_maps>', `
        float far = length(vW - cameraPosition), e = 0.12 + far * 0.004, h0 = wave(vW.xz);
        vec2 sl = vec2(wave(vW.xz + vec2(e, 0.0)) - h0, wave(vW.xz + vec2(0.0, e)) - h0) / e * 0.24 / (1.0 + far * 0.012);
        normal = normalize((viewMatrix * vec4(-sl.x, 1.0, -sl.y, 0.0)).xyz);`);
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(360, 760), waterMat);
  water.rotation.x = -Math.PI / 2; water.position.set(SHORE + 180, -0.72, 0); water.receiveShadow = true;
  root.add(water);
  const horizon = life.horizon();
  root.add(horizon);

  /* ================================================================
   * Sky, sun and time of day
   * ================================================================ */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uDay: { value: skyDay }, uDusk: { value: skyDusk }, uMix: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Color() }, uNight: { value: 0 }, uPost: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vD; uniform sampler2D uDay, uDusk; uniform float uMix, uNight, uPost; uniform vec3 uTint, uHaze;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vD);
        float v = 1.0 - acos(clamp(d.y, -0.05, 1.0)) / 1.5708 * 0.94;
        vec2 uv = vec2(atan(d.z, d.x) / 6.28318 + 0.5, v);
        vec3 c = mix(texture2D(uDay, uv).rgb, texture2D(uDusk, uv).rgb, uMix) * uTint;
        vec2 sp = vec2(uv.x * 620.0, uv.y * 200.0), g = floor(sp);
        c += step(0.988, h(g)) * uNight * h(g + 3.0) * smoothstep(0.1, 0.5, d.y) * smoothstep(0.16, 0.04, length(fract(sp) - 0.5));
        c = mix(c, c * 1.06 / (1.06 - 0.58 * min(c, vec3(1.0))), uPost); // brighter when the picture is finished by post.js
        c = mix(c, uHaze, 1.0 - smoothstep(-0.02, 0.17, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  skyMat.toneMapped = false;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#bcd3ee', '#8a6a48', 1);
  const sun = new THREE.DirectionalLight('#fff', 3);
  sun.castShadow = quality.shadows;
  sun.shadow.mapSize.setScalar(quality.low ? 1024 : 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  const R = quality.low ? 26 : 34;
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 160 });
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.FogExp2('#ccc', 0.0044);

  // reflections for puddles, windscreens and metal
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), skyMat);
  const envFloor = new THREE.Mesh(new THREE.CircleGeometry(49, 24), new THREE.MeshBasicMaterial({ color: '#5e4c3a' }));
  envFloor.rotation.x = -Math.PI / 2; envFloor.position.y = -2;
  envScene.add(envSky, envFloor);
  let env = null, envHour = -99;

  // soft pools of light under the street lamps
  const poolTex = canvas(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,190,110,.9)'); q.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), poolMat, lampSpots.length);
  lampSpots.forEach(([x, z], i) => pools.setMatrixAt(i, new M4().makeTranslation(x, 0.19, z)));
  pools.frustumCulled = false;
  root.add(pools);

  /* Colours through the day: [hour, sun colour, sun power, sky light, haze, sky picture mix, sky tint, night] */
  const KEYS = [
    [0, '#9db4ea', 1.7, 2.3, '#141b2b', 1, '#141f38', 1], [5.4, '#9db4ea', 1.5, 2.1, '#1c2436', 1, '#1c2744', 0.9],
    [6.6, '#ffb071', 2.0, 0.75, '#d9ad88', 1, '#ffd9bb', 0], [8.5, '#ffe6c4', 4.1, 0.72, '#a9bccb', 0.1, '#ffffff', 0],
    [12.5, '#fff4e2', 4.6, 0.8, '#a6bccf', 0, '#ffffff', 0], [16.4, '#ffe7c0', 4.5, 0.66, '#a9b6bf', 0.04, '#fffaf2', 0],
    [17.8, '#ffb870', 3.7, 0.6, '#cfa684', 0.7, '#ffe0bd', 0], [18.7, '#ff7e3c', 1.5, 0.5, '#a8654a', 1, '#e08a62', 0.1],
    [19.6, '#9db4ea', 1.5, 2.0, '#23263a', 1, '#232c50', 0.8], [24, '#9db4ea', 1.7, 2.3, '#141b2b', 1, '#141f38', 1],
  ].map((k) => [k[0], C(k[1]), k[2], k[3], C(k[4]), k[5], C(k[6]), k[7]]);
  const tmp = new THREE.Color(), dir = new V3();

  function setTime(hour, focus) {
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
    const a = KEYS[i], c = KEYS[i + 1], t = (hour - a[0]) / (c[0] - a[0]), L = (k) => a[k] + (c[k] - a[k]) * t;
    sun.color.copy(a[1]).lerp(c[1], t); sun.intensity = L(2); hemi.intensity = L(3) * 1.5;
    scene.fog.color.copy(tmp.copy(a[4]).lerp(c[4], t));
    horizon.material.uniforms.uHaze.value.copy(scene.fog.color); horizon.material.uniforms.uLand.value.copy(sun.color).multiplyScalar(0.035 * L(2)).multiply(tmp.set('#8fb0b8')); horizon.position.x = focus.x * 0.6; horizon.position.z = focus.z * 0.6;
    waterTime.value = performance.now() / 1000 % 3600; boatGroup.position.y = -0.04 + Math.sin(waterTime.value * 0.9) * 0.05;
    const u = skyMat.uniforms; u.uHaze.value.copy(scene.fog.color); u.uMix.value = L(5); u.uTint.value.copy(a[6]).lerp(c[6], t); u.uNight.value = L(7);
    hemi.color.set('#bcd3ee').lerp(tmp.set('#e9c7a6'), L(5) * (1 - L(7))); if (L(7) > 0.3) hemi.color.set('#6f86b8');

    const night = hour < 6 || hour > 19.2;
    const ang = night ? 1.0 : THREE.MathUtils.mapLinear(hour, 6, 19.2, 0.12, Math.PI - 0.12);
    dir.set(Math.cos(ang) * 0.8, Math.max(0.16, Math.sin(ang)), 0.42).normalize();
    // Move the shadow area in whole-texel steps so shadow edges do not shimmer.
    const texel = (R * 2) / sun.shadow.mapSize.x, sx = Math.round(focus.x / texel / 8) * texel * 8, sz = Math.round(focus.z / texel / 8) * texel * 8;
    sun.target.position.set(sx, 0, sz); sun.position.copy(sun.target.position).addScaledVector(dir, 80);
    sky.position.set(focus.x, 0, focus.z);

    const lamps = THREE.MathUtils.smoothstep(L(7), 0.05, 0.6);
    mats.detail.emissiveIntensity = lamps * 1.3; shopGlow.value = lamps; poolMat.opacity = lamps * 0.5; mats.lamp.color.set('#555').lerp(tmp.set('#ffdca8'), lamps); pools.visible = lamps > 0.02;
    if (Math.abs(hour - envHour) > 0.7) { envHour = hour; env?.dispose(); const was = skyMat.uniforms.uPost.value; skyMat.uniforms.uPost.value = 0; env = pm.fromScene(envScene, 0, 0.1, 100); skyMat.uniforms.uPost.value = was; scene.environment = env.texture; }
    scene.environmentIntensity = 0.55 * (1 - L(7) * 0.5);
  }

  const world = { life, builder: b, collision: new Collision(b), mats, root, setTime, sun, tex, frame, atlas, signUV, place, GEO, roofs, skyMat, home: null };

  /* ================================================================
   * Your own house, built one stage at a time
   * ================================================================ */
  world.setHome = (stage) => {
    if (world.home) { root.remove(world.home.group); world.home.group.traverse((m) => m.geometry?.dispose()); world.home.solids.forEach((s) => b.removeSolid(s)); }
    const group = new THREE.Group(), from = b.solids.length, { hx, hz } = PLACES.plot, F = frame(hx, hz, 3), w = 11, d = 8.5, wall = C(stage >= 5 ? '#e9dfc4' : '#c4c0b5');
    const P = (x, y, z) => { const [a, c] = F.at(x, z); return [a, y, c]; };
    if (stage === 0) { F.box('paint', 0, 0, 6, 0.1, 2, 0.1, WOOD); F.panel('sign', 'f', 0, 1.3, 6.08, 3, 0.85, signUV(13)); F.panel('sign', 'b', 0, 1.3, -5.92, 3, 0.85, signUV(13)); }
    if (stage >= 1) { for (const x of [-6.6, 6.6]) for (const z of [-5.6, 6.2]) { F.box('concrete', x, 0, z, 0.25, 0.9, 0.25, GREY, { tile: 1 }); } }
    if (stage >= 1 && stage < 5) { const [x, z] = F.at(4.6, 5.6); b.geometry('dirt', GEO.heap, place(x, 0, z, 1.5, 0.9, 1.3), C('#f2e3c4')); const [bx, bz] = F.at(-5, 5.4); blocks(bx, bz, 4, 3 + stage, 3); }
    if (stage >= 2) { F.box('concrete', 0, 0, 0, w, 0.35, d, GREY, { tile: 3 }); F.solid(0, 0, 0, w, 0.35, d); }
    if (stage >= 3) {
      const mat = stage >= 5 ? 'plaster' : 'concrete', h = 2.9, y = 0.35, opt = { tile: stage >= 5 ? 5 : 1.9 };
      const piece = (x, z, sx, sz, y0 = y, hh = h) => { F.box(mat, x, y0, z, sx, hh, sz, wall, opt); F.solid(x, y0, z, sx, hh, sz); };
      piece(0, -d / 2 + 0.12, w, 0.24); piece(-w / 2 + 0.12, 0, 0.24, d); piece(w / 2 - 0.12, 0, 0.24, d);
      // front wall with a doorway and two window openings
      piece(-4.5, d / 2 - 0.12, 2, 0.24); piece(-1.45, d / 2 - 0.12, 1.5, 0.24); piece(1.45, d / 2 - 0.12, 1.5, 0.24); piece(4.5, d / 2 - 0.12, 2, 0.24);
      for (const x of [-2.85, 2.85]) { piece(x, d / 2 - 0.12, 1.3, 0.24, y, 0.95); piece(x, d / 2 - 0.12, 1.3, 0.24, y + 2.15, 0.75); } piece(0, d / 2 - 0.12, 1.4, 0.24, y + 2.2, 0.7);
      piece(-1.6, -1.2, 0.2, 5.6);
      if (stage >= 4) {
        const X = w / 2 + 0.5, Z = d / 2 + 0.6, e = 3.1, t = 4.9, uv = [[0, 0], [2 * X / 2.2, 0], [2 * X / 2.2, Z / 2.2], [0, Z / 2.2]], tint = C(stage >= 5 ? '#ff9a78' : '#f4ece2');
        b.quad('zinc', P(-X, e, Z), P(X, e, Z), P(X, t, 0), P(-X, t, 0), uv, tint); b.quad('zinc', P(X, e, -Z), P(-X, e, -Z), P(-X, t, 0), P(X, t, 0), uv, tint);
        for (const s of [-1, 1]) b.quad(mat, P(s * w / 2, 3.25, s * d / 2), P(s * w / 2, 3.25, -s * d / 2), P(s * w / 2, t - 0.05, 0), P(s * w / 2, t - 0.05, 0), [[0, 0], [2, 0], [1, 0.4], [1, 0.4]], wall);
        F.slope(-X, X, 0, Z, 3.0, t, e, 'z'); F.slope(-X, X, -Z, 0, 3.0, e, t, 'z');
      }
      if (stage >= 5) {
        for (const x of [-2.85, 2.85]) F.panel('detail', 'f', x, y + 0.95, d / 2 - 0.1, 1.3, 1.2, atlas(0));
        F.box('paint', 3, y, -2.4, 2, 0.35, 2.6, WOOD); F.box('paint', 3, y + 0.35, -2.4, 1.9, 0.22, 2.5, C('#b8c7d6')); F.box('paint', 3, y + 0.57, -3.3, 1.5, 0.14, 0.5, C('#f2efe6'));
        F.box('paint', -4, y, 1.4, 0.8, 0.45, 2, C('#6a2a2a')); F.box('paint', -4.4, y + 0.45, 1.4, 0.2, 0.5, 2, C('#5a2222'));
        F.box('paint', -4.8, 0, 5.3, 0.9, 0.7, 0.6, C('#c33')); F.solid(-4.8, 0, 5.3, 0.9, 0.7, 0.6);
      }
    }
    b.finish(mats, group); root.add(group); world.home = { group, solids: b.solids.slice(from), stage };
  };
  return world;
}
