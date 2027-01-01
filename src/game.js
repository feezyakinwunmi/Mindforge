/**
 * game.js
 * ------------------------------------------------------------------
 * The heart of the game: the player, camera, driving, fighting, police,
 * jobs, shops, the house you build, and saving.
 *
 * All prices live in PRICES below, so they are easy to change.
 */
import * as THREE from 'three';
import { loadPeople, Character, randomLook, SKIN_TONES, CLOTH_COLOURS, TROUSER_COLOURS, HAIR_STYLES, TOPS, BOTTOMS, SHOES } from './people.js';
import { createWorld, PLACES, ROADS } from './world.js';
import { Vehicle, TYPES } from './vehicles.js';
import { Person, say } from './people-ai.js';
import { Traffic, seat } from './traffic.js';
import { UI, naira } from './ui.js';
import { Sound } from './audio.js';
import { loadProps, propMesh } from './props.js';
import { ITEMS, Bag, itemMesh } from './items.js';
import { PoliceCars } from './police-cars.js';
import { Post } from './post.js';
import { Crowd } from './crowd.js';

/* ================================================================
 * Numbers you can tune
 * ================================================================ */
const PRICES = {
  start: 5000,
  food: [['Rice and stew', 'Full energy, some health', 1800, 100, 25], ['Amala and ewedu', 'Most of your energy', 1400, 75, 20], ['Puff-puff and water', 'A small lift', 500, 30, 5]],
  goods: { noodles: ['Carton of noodles', 9500], drinks: ['Crate of drinks', 5200], rice: ['Bag of rice', 72000] },
  vehicles: { okada: 120000, keke: 280000, danfo: 520000, car: 650000 },
  rentKeke: 3000,
  house: [['Buy the land', 60000], ['Cast the foundation', 45000], ['Raise the walls', 65000], ['Put on the roof', 60000], ['Plaster, paint and furnish', 80000]],
  toll: 500,
  block: 1500,
  wash: 6000,
  clean: 5000,
  repair: 8000,
  busStop: 2500,
  thief: 7000,
};
const DAY_SECONDS = 1080; // one full day in the game lasts 18 minutes
const SAVE_KEY = 'ona-save-1';
const GFX_KEY = 'ona-graphics';

/* Picture quality. ratio = sharpness, ao = contact shadows, crowd = full people who are always awake (crowd.js adds many more), traffic = moving vehicles,
   small and far = metres at which small things, and then vehicles and people, are no longer drawn */
const LEVELS = {
  low: { ratio: 1.25, post: false, ao: false, shadow: 1024, crowd: 3, traffic: 5, small: 30, far: 52 },
  medium: { ratio: 1.75, post: true, ao: false, shadow: 2048, crowd: 4, traffic: 9, small: 52, far: 85 },
  high: { ratio: 2, post: true, ao: true, shadow: 2048, crowd: 5, traffic: 13, small: 66, far: 130 },
};

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const $ = (id) => document.getElementById(id);

class Game {
  /* ================================================================
   * Start-up
   * ================================================================ */
  async boot() {
    const progress = (v, t) => { $('loadBar').style.transform = `scaleX(${v})`; if (t) $('loadText').textContent = t; };
    try {
      this.quality = this.guessQuality();
      const canvas = $('game');
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      progress(0, 'This phone’s browser cannot show 3D games. Try Chrome, or update the phone’s software.');
      return;
    }
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.18;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.12, 900);
    this.ui = new UI();
    this.sound = new Sound();
    this.time = 0; this.tollAt = 12; this.heat = 0; this.people = []; this.vehicles = []; this.props = []; this.resist = 0; this.gunfire = 0;
    progress(0.15, 'Bringing out the people…');
    this.crowd = new Crowd(this);
    await Promise.all([loadPeople(), loadProps(), this.crowd.load()]);
    progress(0.5, 'Building the street…');
    await new Promise((f) => setTimeout(f, 30));
    this.world = await createWorld(this.scene, r, this.quality);
    progress(0.9, 'Almost there…');

    this.save = this.readSave();
    this.bag = new Bag(this.save.bag);
    this.post = new Post(r);
    this.world.setHome(this.save.home);
    this.ui.buildMap(this.world.builder.solids, ROADS);
    this.makePlayer();
    this.makeStreet();
    this.makeEffects();
    this.traffic = new Traffic(this, 5);
    this.police = new PoliceCars(this);

    addEventListener('resize', () => this.resize());
    this.setLevel(this.quality.level);
    addEventListener('pagehide', () => this.writeSave());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.writeSave(); });
    $('menu').onclick = () => this.openMenu();
    $('bag').onclick = () => this.openBag();
    $('work').onclick = () => this.openWork();

    this.openCreator();
    r.compile(this.scene, this.camera);
    $('load').classList.add('hide');
    this.last = performance.now();
    r.setAnimationLoop((t) => this.frame(t));
  }

  /* Picks a starting quality. After that the game watches its own speed and adjusts. */
  guessQuality() {
    let saved = null; try { saved = localStorage.getItem(GFX_KEY); } catch { /* not available */ }
    const q = new URLSearchParams(location.search).get('q') ?? saved, phone = matchMedia('(pointer: coarse)').matches;
    const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
    const level = LEVELS[q] ? q : weak ? 'low' : phone ? 'medium' : 'high';
    return { level, auto: !LEVELS[q], low: level === 'low', shadows: true, crowd: LEVELS[level].crowd };
  }

  /** Switches picture quality while the game is running. */
  setLevel(name) {
    const L = LEVELS[name], gl = this.renderer, can = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
    this.quality.level = name; this.quality.crowd = L.crowd; this.traffic.count = L.traffic; this.crowd.setLevel(name);
    this.ratio = Math.min(devicePixelRatio || 1, L.ratio);
    this.usePost = L.post && can; this.post.useAO = L.ao && can;
    this.world.skyMat.uniforms.uPost.value = this.usePost ? 1 : 0;
    const sh = this.world.sun.shadow; if (sh.mapSize.x !== L.shadow) { sh.mapSize.setScalar(L.shadow); sh.map?.dispose(); sh.map = null; }
    this.world.sun.castShadow = true;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    if (this.usePost) this.post.resize(Math.round(w * this.ratio), Math.round(h * this.ratio)); else this.post.dispose();
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 68 : 56;
    this.camera.updateProjectionMatrix();
  }

  /** Where the player really is, on foot or driving. */
  get here() { return this.player.vehicle ?? this.player.p; }

  /* ================================================================
   * Saving
   * ================================================================ */
  readSave() {
    const fresh = { money: PRICES.start, hp: 100, en: 100, day: 1, hour: 16.6, home: 0, stock: { noodles: 0, drinks: 0, rice: 0 }, rep: 0, owned: [], bag: { bottle: 1 }, stash: { money: 0, items: {} }, look: null, x: 8.7, z: 4.5 };
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s ? { ...fresh, ...s } : fresh; } catch { return fresh; }
  }
  writeSave() {
    if (!this.playing) return;
    const p = this.player.vehicle ?? this.player.p;
    Object.assign(this.save, { x: p.x, z: p.z, look: this.player.look });
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch { /* private browsing: the game still works, it just forgets */ }
  }

  /* ================================================================
   * The player
   * ================================================================ */
  makePlayer() {
    const look = this.save.look ?? { ...randomLook('male'), hair: 'lowcut', top: 'tee', topColour: '#7c1216', topPattern: 0, print: true, bottom: 'trousers', bottomColour: '#2b3a52', bottomPattern: 0, shoes: 'slides', shoeColour: '#17181b', skin: SKIN_TONES[2], size: 1, width: 1 };
    const ch = new Character(look, 'high');
    this.scene.add(ch.group);
    this.player = { ch, look, p: new THREE.Vector3(), yaw: Math.PI, vy: 0, ground: true, speed: 0, vehicle: null, weapon: null, busy: 0, stun: 0, combo: 0, air: 0, ko: false, carry: null };
    this.player.p.set(this.save.x, 0.2, this.save.z);
    this.cam = { yaw: Math.PI, pitch: 0.16, dist: 3.6, d: 3.6, shake: 0 };
  }

  /* ================================================================
   * Character maker
   * ================================================================ */
  openCreator() {
    this.playing = false;
    $('create').classList.remove('hide');
    const p = this.player, redraw = () => { p.ch.setLook(p.look); this.drawRows(redraw); };
    p.p.set(8.6, 0.16, 5.5); p.yaw = 0;
    $('random').onclick = () => { p.look = { ...randomLook(p.look.body), size: p.look.size, width: p.look.width }; this.sound.click(); redraw(); };
    $('play').onclick = () => this.start();
    $('play').textContent = this.save.look ? 'Continue' : 'Enter the street';
    redraw();
  }

  drawRows(redraw) {
    const L = this.player.look, rows = $('rows'), keep = rows.scrollTop;
    rows.innerHTML = '';
    const row = (name, items) => {
      const el = document.createElement('div'); el.className = 'row';
      el.innerHTML = '<span></span><div class="picks"></div>'; el.firstChild.textContent = name;
      for (const it of items) {
        const b = document.createElement('button'); b.textContent = it.colour ? '' : it.label; b.setAttribute('aria-label', it.label);
        if (it.colour) { b.className = 'dot'; b.style.background = it.colour; } if (it.on) b.classList.add('sel');
        b.onclick = () => { it.set(); this.sound.click(); redraw(); }; el.lastChild.append(b);
      }
      rows.append(el);
      el.querySelector('.sel')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    };
    const list = (key, options, names = {}) => options.map((v) => ({ label: names[v] ?? v, on: L[key] === v, set: () => (L[key] = v) }));
    const dots = (key, colours) => colours.map((c, i) => ({ label: `Colour ${i + 1}`, colour: c, on: L[key] === c, set: () => (L[key] = c) }));
    row('Body', ['male', 'female'].map((b) => ({ label: b === 'male' ? 'Man' : 'Woman', on: L.body === b, set: () => { if (L.body !== b) this.player.look = Object.assign(L, { ...randomLook(b), size: 1, width: 1, skin: L.skin }); } })));
    row('Skin', dots('skin', SKIN_TONES));
    row('Hair', list('hair', HAIR_STYLES[L.body], { lowcut: 'Low cut', afro: 'Afro', dreads: 'Dreads', bald: 'Bald', cap: 'Cap', bun: 'Bun', braids: 'Braids', gele: 'Gele' }));
    row('Build', [['Slim', 0.93], ['Normal', 1], ['Big', 1.13]].map(([label, v]) => ({ label, on: L.width === v, set: () => (L.width = v) })));
    row('Top', list('top', TOPS, { tee: 'T-shirt', longSleeve: 'Long sleeve' }));
    row('Top colour', dots('topColour', CLOTH_COLOURS));
    row('Pattern', list('topPattern', [0, 1, 2, 3], { 0: 'Plain', 1: 'Ankara', 2: 'Stripes', 3: 'Check' }));
    row('Back print', [['None', false], ['EKO', true]].map(([label, v]) => ({ label, on: !!L.print === v, set: () => (L.print = v) })));
    if (L.topPattern || L.bottomPattern) row('2nd colour', dots('accent', CLOTH_COLOURS));
    row('Bottom', BOTTOMS[L.body].map((v) => ({ label: { trousers: 'Trousers', shorts: 'Shorts', wrapper: 'Wrapper' }[v], on: L.bottom === v, set: () => { L.bottom = v; L.bottomPattern = v === 'wrapper' ? 1 : 0; } })));
    row('Colour', dots('bottomColour', L.bottom === 'wrapper' ? CLOTH_COLOURS : TROUSER_COLOURS));
    row('Shoes', list('shoes', SHOES, { sneakers: 'Sneakers', slides: 'Slides' }));
    if (L.hair === 'cap' || L.hair === 'gele') row('Head', dots('hatColour', CLOTH_COLOURS));
    rows.scrollTop = keep;
  }

  start() {
    const first = !this.save.look;
    this.sound.start();
    this.playing = true;
    document.body.classList.add('playing');
    $('create').classList.add('hide'); $('hud').classList.remove('hide');
    const p = this.player;
    p.p.set(this.save.x, 0.2, this.save.z); p.yaw = Math.PI; this.cam.yaw = Math.PI; this.cam.pitch = 0.14;
    this.world.collision.push(p.p, 0.4, 0.2, 1.7);
    if (this.changing) { this.changing = false; } else this.spawnOwned();
    this.scatterLoot();
    this.writeSave();
    if (first) {
      this.ui.toast('Left side of the screen moves you. Right side looks around.');
      setTimeout(() => this.ui.toast('You have ₦5,000. Tap Work at the top to find something to do.'), 3600);
    }
  }

  /* ================================================================
   * Filling the street
   * ================================================================ */
  makeStreet() {
    for (let i = 0; i < this.quality.crowd; i++) { const n = new Person(this); if (n.toWalkway(this.player.p, 5, 60)) this.people.push(n); else n.remove(); }
    // traders who stay behind their stalls
    for (const [x, z, yaw] of [[17, -44, Math.PI], [23.3, -39, 0], [29.6, -33, Math.PI / 2], [24, -13.4, 0], [33.5, -13.4, 0], [22.6, -27.5, 0]]) {
      const n = new Person(this); n.mood = 'sell'; n.stay = true; n.yaw = yaw; n.p.set(x, 0, z - 0.8); this.people.push(n);
    }
    // area boys at the bus stop
    [[9.2, -21.5, true], [10.4, -23.2, false]].forEach(([x, z, lead]) => { const n = new Person(this, 'agbero'); n.mood = 'post'; n.stay = true; n.lead = lead; n.home = { x, z }; n.p.set(x, 0.16, z); this.people.push(n); });

    const park = (type, x, z, yaw, colour) => { const v = new Vehicle(type, colour); Object.assign(v, { x, z, yaw }); this.addVehicle(v); return v; };
    park('danfo', 12.4, -30, Math.PI); park('danfo', 12.6, -36.5, Math.PI + 0.06); park('okada', 9.2, 12, 2.2, '#244a72'); park('okada', -8.4, -14, -1.9); park('keke', -8.2, 23, 0.1); park('car', -51.5, 22, 0, '#3f5a46');
    park('keke', 27, 49.5, Math.PI); park('car', 36.5, 49.5, Math.PI - 0.15, '#e9e7df'); park('okada', 34, 48.8, 2.8);

    /* ---- okada riders waiting for passengers at the junctions ---- */
    this.crowd.build(!this.quality.low);
    const VEST = ['#b8c81a', '#c9d220', '#e07a1a'];
    const okadas = (x, z, dx, dz, yaw, n) => { for (let i = 0; i < n; i++) { const v = park('okada', x + dx * i, z + dz * i, yaw + (Math.random() - 0.5) * 0.3, pick(['#a3201a', '#244a9a', '#17181c', '#1f6a3a'])); if (i % 4 !== 3) { const [sx, sy, sz] = v.seatPoint, s = Math.sin(v.yaw), c = Math.cos(v.yaw); this.crowd.stand(v.x + sx * c + sz * s, sy, v.z - sx * s + sz * c, v.yaw, 'drive', { bike: v, body: 'male', vest: pick(VEST) }); } } };
    okadas(9.6, -5, 1.05, 0, 0.1, 6); okadas(-9.8, 5, -1.05, 0, Math.PI, 6); okadas(5.9, 10.4, 0, 1.05, -1.6, 4); okadas(-5.9, -10.6, 0, -1.05, 1.6, 4); okadas(66.2, -9, 0, -1.05, 1.5, 7); okadas(66.2, 10, 0, 1.05, 1.5, 6);
    /* ---- the bus park by the lagoon, and cars left along the streets ---- */
    for (const [z, c] of [[-50, '#1c3f9c'], [-41, '#c4511a'], [-15.5, '#1c3f9c'], [30.5, '#1d6a4a'], [39.5, '#1c3f9c'], [48.5, '#a11d18']]) park('bus', 69.2 + Math.random() * 0.5, z, z % 2 ? 0 : Math.PI, c);
    for (const [x, z, y] of [[66.4, -47, 0], [66.3, 34, 0.05], [66.5, 53, 0]]) park('danfo', x, z, y);
    for (const [x, z, y, t] of [[-5.9, -28, 0, 'taxi'], [-5.9, 29, 0, 'car'], [5.9, 29, Math.PI, 'taxi'], [5.9, -25, Math.PI, 'danfo'], [-32, 4.9, 1.57, 'car'], [31, -4.9, -1.57, 'taxi'], [-13, -4.9, -1.57, 'keke'], [13.5, 4.9, 1.57, 'keke'], [57, -20, Math.PI, 'taxi'], [-57, -33, 0, 'car']]) park(t, x, z, y, t === 'car' ? pick(['#b9bcc0', '#1b1c1f', '#7a1a1a', '#244a72']) : undefined);
    for (const s of this.world.life.spots) if (!this.world.builder.solids.some((q) => q.tag !== 'edge' && q.tag !== 'kerb' && q.y0 < s.y + 1 && q.h1 > s.y + 0.3 && s.x > q.x0 - 0.1 && s.x < q.x1 + 0.1 && s.z > q.z0 - 0.1 && s.z < q.z1 + 0.1)) { const { x, y, z, yaw, move, ...more } = s; this.crowd.stand(x, this.world.collision.ground(x, z, y + 0.3), z, yaw, move, more); }

    // people who give out work
    for (const [x, z, yaw] of [[-13.2, 37.2, 2.6], [-8.3, -24.2, 1.6], [28.4, 47.6, 0], [20.2, -18.2, 2.2], [11.9, -33.4, -1.4], [9.7, 15.6, -1.6]]) { const n = new Person(this); n.mood = 'sell'; n.stay = true; n.boss = true; n.yaw = yaw; n.p.set(x, this.world.collision.ground(x, z, 1), z); this.people.push(n); }
  }

  addVehicle(v) { this.vehicles.push(v); this.scene.add(v.group); v.sync(0.016); }
  dropVehicle(v) { this.vehicles = this.vehicles.filter((o) => o !== v); this.scene.remove(v.group); }

  spawnOwned() {
    const spot = this.save.home >= 1 ? [-54.5, 27, 0] : [8.5, 9, Math.PI];
    this.save.owned.forEach((type, i) => { const v = new Vehicle(type, type === 'car' ? '#244a72' : undefined); Object.assign(v, { x: spot[0], z: spot[1] + i * 5.2, yaw: spot[2], mine: true }); this.addVehicle(v); });
  }

  makeEffects() {
    // glowing marker that shows where to go
    const g = new THREE.CylinderGeometry(0.9, 0.9, 2.2, 20, 1, true);
    this.marker = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float h; uniform float t; void main() { float a = pow(1.0 - h, 2.0) * (0.6 + 0.15 * sin(t * 4.0)); gl_FragColor = vec4(0.95, 0.62, 0.05, a * 0.75); }',
    }));
    this.marker.visible = false;
    this.scene.add(this.marker);

    // a small twinkle over things you can pick up
    const c = document.createElement('canvas'); c.width = c.height = 64; const cg = c.getContext('2d'), q = cg.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,225,140,1)'); q.addColorStop(0.25, 'rgba(255,200,90,.45)'); q.addColorStop(1, 'rgba(255,190,80,0)'); cg.fillStyle = q; cg.fillRect(0, 0, 64, 64);
    this.glintMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });

    // soft round shadows that hold people and vehicles to the ground, even in the shade
    const sc = document.createElement('canvas'); sc.width = sc.height = 64; const sg = sc.getContext('2d'), sq = sg.createRadialGradient(32, 32, 4, 32, 32, 32); sq.addColorStop(0, 'rgba(0,0,0,.62)'); sq.addColorStop(0.5, 'rgba(0,0,0,.28)'); sq.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = sq; sg.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }), 64);
    this.blobs.frustumCulled = false; this.scene.add(this.blobs);

    // bullet streak and muzzle flash
    this.streak = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.4, 1.4), transparent: true, opacity: 0.8 })); this.streak.visible = false;
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glintMat.map, color: new THREE.Color(4, 3, 1.6), blending: THREE.AdditiveBlending, depthWrite: false })); this.flash.scale.setScalar(0.55); this.flash.visible = false;
    this.scene.add(this.streak, this.flash);

    // dust, glass and smoke
    const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dg = dc.getContext('2d'), dq = dg.createRadialGradient(16, 16, 0, 16, 16, 16); dq.addColorStop(0, 'rgba(255,255,255,1)'); dq.addColorStop(0.35, 'rgba(255,255,255,.7)'); dq.addColorStop(1, 'rgba(255,255,255,0)'); dg.fillStyle = dq; dg.fillRect(0, 0, 32, 32); const softDot = new THREE.CanvasTexture(dc);
    const N = (this.pN = 90), geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3).fill(-50); this.pCol = new Float32Array(N * 3); this.pV = Array.from({ length: N }, () => [0, 0, 0, 0, 0]); this.pi = 0;
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.24, map: softDot, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false })); this.points.frustumCulled = false; this.scene.add(this.points);
  }
  puff(x, y, z, n, colour, force = 1.5, fall = 5) {
    const c = new THREE.Color(colour);
    for (let k = 0; k < n; k++) { const i = (this.pi = (this.pi + 1) % this.pN); this.pPos.set([x, y, z], i * 3); c.toArray(this.pCol, i * 3); this.pV[i] = [(Math.random() - 0.5) * force * 2, Math.random() * force * 1.4, (Math.random() - 0.5) * force * 2, 0.35 + Math.random() * 0.5, fall]; }
  }
  updateEffects(dt) {
    this.shotT = (this.shotT ?? 0) - dt; if (this.shotT < 0) this.streak.visible = this.flash.visible = false;
    this.glintMat.opacity = 0.55 + Math.sin(this.time * 4) * 0.3;
    // ground shadows
    const M = (this.blobM ??= new THREE.Matrix4()), Q = (this.blobQ ??= new THREE.Quaternion()), P = (this.blobP ??= new THREE.Vector3()), S = (this.blobS ??= new THREE.Vector3()), UP = (this.up ??= new THREE.Vector3(0, 1, 0)); let k = 0;
    const put = (x, y, z, w, l, yaw) => { if (k < 64) this.blobs.setMatrixAt(k++, M.compose(P.set(x, y + 0.02, z), Q.setFromAxisAngle(UP, yaw), S.set(w, 1, l))); };
    if (!this.player.vehicle && this.player.ground) put(this.player.p.x, this.player.p.y, this.player.p.z, 1, 1, 0);
    for (const n of this.people) if ((n.dist ?? 0) < 32) put(n.p.x, n.p.y, n.p.z, n.mood === 'down' ? 1.7 : 1, n.mood === 'down' ? 1.7 : 1, 0);
    for (const v of this.vehicles) if (Math.hypot(v.x - this.here.x, v.z - this.here.z) < 40) put(v.x, v.y, v.z, v.spec.wid * 1.55, v.spec.len * 1.22, v.yaw);
    this.blobs.count = k; this.blobs.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.pN; i++) { const v = this.pV[i]; if (v[3] <= 0) continue; v[3] -= dt; v[1] -= v[4] * dt; for (let k = 0; k < 3; k++) this.pPos[i * 3 + k] += v[k] * dt; if (v[3] <= 0) this.pPos[i * 3 + 1] = -50; }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  /* ================================================================
   * Objects you can hold
   * ================================================================ */
  /** Puts an item on the ground. n is how many, or how much money. */
  dropItem(id, x, z, n = 1, y = null) {
    const m = itemMesh(id), gy = y ?? this.world.collision.ground(x, z, 30);
    m.position.set(x, gy + 0.03, z); m.rotation.y = Math.random() * 6;
    if (ITEMS[id]?.weapon) { m.rotation.x = Math.PI / 2; m.rotation.z = m.rotation.y; m.rotation.y = 0; }
    if (id === 'pistol' || id === 'chain' || id === 'watch') m.rotation.x = Math.PI / 2;
    const glint = new THREE.Sprite(this.glintMat); glint.scale.setScalar(0.5); glint.position.copy(m.position); glint.position.y += 0.12;
    this.scene.add(m, glint); this.props.push({ id, m, glint, n });
  }
  removeDrop(o) { this.scene.remove(o.m, o.glint); this.props = this.props.filter((q) => q !== o); }

  /** Hides useful things round the neighbourhood every morning, many of them on roofs. */
  scatterLoot() {
    for (const o of [...this.props]) this.removeDrop(o);
    const roofs = this.world.roofs.filter((r) => Math.abs(r.cx) < 58 && Math.abs(r.cz) < 58), roof = (id, n) => { const r = pick(roofs); this.dropItem(id, r.cx + (Math.random() - 0.5) * (r.w - 3), r.cz + (Math.random() - 0.5) * (r.d - 3), n, r.H); };
    for (let i = 0; i < 5; i++) roof('cash', 500 * (2 + Math.floor(Math.random() * 7)));
    roof('chain'); roof('firstaid'); roof('watch'); if (Math.random() < 0.5) roof('bullets', 12);
    this.dropItem('bat', -20.8, 42.6, 1, 6.4); this.dropItem('machete', -33, -37.3);
    if (!this.bag.has('pistol') && !this.save.stash.items.pistol) this.dropItem('pistol', -12.4, 49.6, 1, 6.4);
    for (const [id, x, z] of [['bottle', 9.9, -18.5], ['bottle', 21, -11.3], ['bottle', 34.6, -11.3], ['plank', -11.3, 38.4], ['plank', 11.8, -27], ['water', 9.5, -25.8], ['gala', -9.6, 10.5]]) this.dropItem(id, x, z);
    for (let i = 0; i < 4; i++) { const k = pick([-1, 1]), a = Math.random() * 84 - 42, [x, z] = pick([[k * 8.8, a], [k * 55.2, a], [a, k * 7.5]]); this.dropItem('cash', x, z, 100 * (2 + Math.floor(Math.random() * 9))); }
  }

  /* ---- what is in your hand ---- */
  arm(id) {
    const p = this.player; this.disarm(); if (!id || p.carry) return;
    const m = itemMesh(id), it = ITEMS[id]; if (it.gun) this.gunInHand(p.ch, m); else { p.ch.bones.handR.add(m); m.position.set(0, 0.085, 0.03); m.rotation.set(Math.PI / 2, 0, 0); }
    p.weapon = { id, m, uses: it.weapon?.uses ?? 0 };
  }
  gunInHand(ch, m) { ch.bones.handR.add(m); m.position.set(-0.012, 0.045, 0.0); m.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZYX'); }
  disarm() { const w = this.player.weapon; if (w) { w.m.removeFromParent(); this.player.weapon = null; } }
  swapWeapon() { const list = [null, ...this.bag.weapons()], i = list.indexOf(this.player.weapon?.id ?? null); this.arm(list[(i + 1) % list.length]); this.sound.click(); }

  /** Something carried on the head, the way it is done at home. */
  carry(kind) {
    const p = this.player; p.carry?.removeFromParent(); p.carry = null; if (!kind) return; this.disarm();
    let m; if (kind === 'block') { m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.22), new THREE.MeshStandardMaterial({ map: this.world.tex.concrete, roughness: 1 })); m.castShadow = true; } else m = itemMesh(kind);
    p.ch.bones.head.add(m); m.position.set(0, kind === 'parcel' ? 0.3 : 0.245, 0.02); p.carry = m;
  }

  /* ================================================================
   * Main loop
   * ================================================================ */
  frame(now) {
    const raw = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    this.tuneSpeed(raw);
    const dt = Math.min(0.05, raw);
    this.time += dt;
    if (this.playing) this.play(dt); else this.preview(dt);
    this.world.setTime(this.save.hour, this.player.vehicle ?? this.player.p);
    this.updateEffects(dt);
    if ((this.cullT = (this.cullT ?? 0) - dt) < 0) { this.cullT = 0.4; this.trim(); }
    this.draw();
    this.ui.endFrame();
  }

  /** Skips what is too far away to notice, and shadows nobody can see. */
  trim() {
    const L = LEVELS[this.quality.level], { x, z } = this.camera.position;
    this.world.builder.cull(x, z, L.small);
    for (const v of this.vehicles) { const d = Math.hypot(v.x - x, v.z - z); v.group.visible = d < L.far; v.shade(d < L.far * 0.2 + 4); }
    for (const n of this.people) { const d = Math.hypot(n.p.x - x, n.p.z - z); n.ch.group.visible = d < L.far; n.ch.mesh.castShadow = d < L.far * 0.16; }
  }

  draw() { if (this.usePost) this.post.render(this.scene, this.camera, this.time); else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); } }

  /* Keeps the game smooth: trims the picture when the phone struggles, and adds sharpness back when it is coping well. */
  tuneSpeed(raw) {
    this.ft = (this.ft ?? 0.02) * 0.95 + raw * 0.05; this.tuneT = (this.tuneT ?? 4) - raw;
    if (this.tuneT > 0 || document.hidden || !this.quality.auto) return; this.tuneT = 2.5;
    const best = Math.min(devicePixelRatio || 1, 2.1);
    if (this.ft > 0.034) {
      this.good = 0; this.cap = this.ratio - 0.1;
      if (this.post.useAO) { this.post.useAO = false; this.resize(); }
      else if (this.ratio > 1.3) { this.ratio = Math.max(1.25, this.ratio - 0.25); this.resize(); }
      else if (this.quality.level !== 'low') this.setLevel('low');
      else if (this.ratio > 0.85) { this.ratio = Math.max(0.8, this.ratio - 0.2); this.resize(); }
      else if (this.world.sun.castShadow) this.world.sun.castShadow = false;
    } else if (this.ft < 0.0185 && this.quality.level !== 'low') {
      this.good = (this.good ?? 0) + 1; if (this.good >= 3 && this.ratio < Math.min(best, this.cap ?? 9)) { this.good = 0; this.ratio = Math.min(best, this.ratio + 0.2); this.resize(); }
    }
  }

  preview(dt) {
    // behind the character maker: a slow look at your character
    const p = this.player, port = innerWidth < innerHeight; p.ch.play('idle'); p.ch.group.position.copy(p.p); p.ch.group.rotation.y = p.yaw + Math.sin(this.time * 0.35) * 0.55; p.ch.update(dt);
    const d = port ? 3.6 : 3.1; this.camera.position.set(p.p.x + 0.35, 1.45, p.p.z + d);
    this.camera.lookAt(p.p.x + (port ? 0 : 1.15), port ? 0.62 : 1.05, p.p.z);
    for (const n of this.people) { n.dist = 30; if (n.mood !== 'ask' && n.kind === 'civil') n.update(dt); }
    for (const v of this.vehicles) v.sync(dt);
    this.crowd.update(dt);
  }

  play(dt) {
    const s = this.save, p = this.player, ui = this.ui;
    s.hour += (dt * 24) / DAY_SECONDS; if (s.hour >= 24) { s.hour -= 24; s.day++; this.ui.toast(`Day ${s.day}`); this.scatterLoot(); }
    this.resist -= dt; this.gunfire -= dt; if (ui.take('bag')) this.openBag(); if (ui.take('work')) this.openWork(); if (ui.take('swap') && !p.vehicle) this.swapWeapon();
    const look = ui.look; this.cam.yaw -= look.x * 0.0052; this.cam.pitch = clamp(this.cam.pitch + look.y * 0.004, -0.5, 1.15); if (look.x || look.y) this.lookedAt = this.time;

    if (p.vehicle) this.drive(dt); else this.walk(dt);
    // While driving, the body sits inside the vehicle; otherwise it stands where the player is.
    if (!p.vehicle) p.ch.group.position.copy(p.p);
    this.updatePeople(dt);
    this.crowd.update(dt);
    this.traffic.update(dt);
    this.police.update(dt);
    for (const v of this.vehicles) v.sync(dt);
    this.updateJob(dt);
    this.updateLaw(dt);
    this.updateDrops();
    this.updateThief(dt);
    this.updateBody(dt);
    this.findUse();
    this.updateCamera(dt);
    this.updateHud();
    if ((this.saveT = (this.saveT ?? 8) - dt) < 0) { this.saveT = 8; this.writeSave(); }
  }

  /* ================================================================
   * Walking, running, jumping and climbing
   * ================================================================ */
  walk(dt) {
    const p = this.player, ui = this.ui, c = this.world.collision, m = ui.sheetOpen ? { x: 0, y: 0 } : ui.move(), push = Math.hypot(m.x, m.y);
    const ch = p.ch; p.busy -= dt; p.stun -= dt; p.safe = (p.safe ?? 0) - dt;
    if (p.hitIn > 0 && (p.hitIn -= dt) <= 0) this.strike(p.target);

    if (p.climb) return this.climbing(dt);
    if (p.ko) { ch.update(dt); return; }
    if (p.act) { // busy with a piece of work
      p.act.t -= dt; p.speed = 0; ch.play(p.act.anim, { fade: 0.2, speed: p.act.rate ?? 1 }); ch.group.rotation.y = p.yaw; ch.update(dt);
      if (p.act.fx && Math.random() < dt * 9) this.puff(p.p.x + Math.sin(p.yaw) * 0.7, p.p.y + 0.7, p.p.z + Math.cos(p.yaw) * 0.7, 1, p.act.fx, 0.8, 1);
      if (p.act.t <= 0) { const done = p.act.done; p.act = null; p.speed = 0; done(); } return;
    }
    p.aimT = (p.aimT ?? 0) - dt; p.coolT = (p.coolT ?? 0) - dt;

    const f = [Math.sin(this.cam.yaw), Math.cos(this.cam.yaw)], dx = -f[0] * m.y - f[1] * m.x, dz = -f[1] * m.y + f[0] * m.x;
    const wantsRun = ui.held.run && this.save.en > 2 && !p.carry, block = ui.held.block && !p.carry;
    let top = push < 0.12 ? 0 : push < 0.6 ? 1.7 : p.carry ? 2.3 : 3.7; if (wantsRun && push > 0.3) top = 6.7; if (block) top = Math.min(top, 1.4); if (p.aimT > 0) top = Math.min(top, 2.4);
    if (p.busy > 0 || p.stun > 0) top *= p.stun > 0 ? 0.1 : 0.35;
    p.speed += (top - p.speed) * Math.min(1, dt * (p.ground ? 9 : 2.5));

    if (p.aimT > 0) p.yaw += wrap(p.aimYaw - p.yaw) * Math.min(1, dt * 16);
    if (push > 0.12 && p.stun <= 0 && p.aimT <= 0) { const want = Math.atan2(dx, dz); p.yaw += wrap(want - p.yaw) * Math.min(1, dt * (p.ground ? 12 : 4)); }
    const going = p.aimT > 0 && push > 0.12 ? Math.atan2(dx, dz) : p.yaw, sx = Math.sin(going) * p.speed, sz = Math.cos(going) * p.speed; p.p.x += sx * dt; p.p.z += sz * dt;

    // walls
    const hit = c.push(p.p, 0.3, p.p.y, 1.7, p.ground ? 0.45 : 0.3);
    for (const v of this.vehicles) this.pushFromVehicle(p.p, 0.32, v, p.p.y);
    p.p.x = clamp(p.p.x, -82, 93.5); p.p.z = clamp(p.p.z, -82, 82);

    // jump, or climb when a wall is right in front
    const facing = hit && push > 0.2 && hit.nx * Math.sin(p.yaw) + hit.nz * Math.cos(p.yaw) < -0.45, rise = facing ? hit.top - p.p.y : 0;
    const canClimb = facing && hit.s.tag !== 'pole' && hit.s.tag !== 'tree' && rise > 0.45 && rise < (p.ground ? 3.05 : 2.5) && !p.carry;
    if (ui.take('jump') && p.stun <= 0) {
      if (canClimb) return this.startClimb(hit, rise);
      if (p.ground && !p.carry) { p.vy = p.speed > 5 ? 6.3 : 5.6; p.ground = false; p.jumped = true; ch.play('jumpStart', { restart: true, fade: 0.08, speed: 1.7 }); this.save.en -= 1; }
    } else if (!p.ground && canClimb && p.vy < 3 && rise < 2.2) return this.startClimb(hit, rise);

    // gravity and landing
    const gy = c.ground(p.p.x, p.p.z, p.p.y + (p.ground ? 0.46 : 0.12), 0.16);
    if (p.ground) {
      if (gy < p.p.y - 0.5) { p.ground = false; p.vy = 0; p.jumped = false; } else p.p.y += (gy - p.p.y) * Math.min(1, dt * 16);
    } else {
      p.vy -= 16.5 * dt; p.p.y += p.vy * dt; p.air += dt;
      if (p.p.y <= gy && p.vy < 0) this.land(gy);
    }
    if (p.ground) p.air = 0;

    if (p.ground && p.busy <= 0 && p.stun <= 0 && !p.carry && !ui.sheetOpen) { if (p.weapon && ITEMS[p.weapon.id].gun) { if (ui.take('attack') || ui.held.attack) this.shoot(); } else if (ui.take('attack')) this.attack(); }

    // choose the animation
    if (p.stun > 0 || p.busy > 0) { /* a punch, hit or roll is already playing */ }
    else if (!p.ground) { if (p.air > 0.22) ch.play('air', { fade: 0.2 }); }
    else if (p.aimT > 0 && p.speed < 0.4) ch.play('aim', { fade: 0.08 });
    else if (block && p.speed < 1.5) ch.play('guard', { fade: 0.12 });
    else if (p.speed < 0.25) ch.play('idle', { fade: 0.25 });
    else if (p.speed < 2.5) ch.play('walk', { fade: 0.2, speed: clamp(p.speed / 1.35, 0.6, 1.6) });
    else if (p.speed < 5) ch.play('jog', { fade: 0.2, speed: p.speed / 3.5 });
    else ch.play('sprint', { fade: 0.2, speed: p.speed / 6.2 });
    p.blocking = block;

    if (p.ground && p.speed > 1) { p.stepT = (p.stepT ?? 0) - dt * p.speed; if (p.stepT < 0) { p.stepT = p.speed > 5 ? 2.1 : p.speed > 2.5 ? 1.3 : 0.75; this.sound.step(p.p.y > 0.1); if (p.speed > 5 && p.p.y < 0.05) this.puff(p.p.x, 0.05, p.p.z, 2, '#a98a66', 0.5, 0.5); } }
    ch.group.rotation.y = p.yaw;
    ch.update(dt);

    if (wantsRun && p.speed > 4.5) this.save.en -= dt * 1.5;
  }

  land(gy) {
    const p = this.player, v = -p.vy; p.p.y = gy; p.vy = 0; p.ground = true;
    this.sound.step(true); this.puff(p.p.x, gy + 0.05, p.p.z, v > 9 ? 8 : 3, '#a98a66', 0.9, 2);
    if (v > 11.5) { // a long drop: roll if running, otherwise it hurts more
      const roll = p.speed > 3; this.damage((v - 11) * (roll ? 2.6 : 6)); if (p.ko) return;
      p.ch.play(roll ? 'roll' : 'land', { restart: true, fade: 0.08, speed: roll ? 1.35 : 1 }); p.busy = roll ? 0.75 : 0.7; this.cam.shake = 0.25;
    } else if (v > 6.5 && p.speed < 2) { p.ch.play('land', { restart: true, fade: 0.08, speed: 1.6 }); p.busy = 0.28; }
  }

  startClimb(hit, rise) {
    const p = this.player; p.yaw = Math.atan2(-hit.nx, -hit.nz);
    p.climb = { t: 0, up: 0.16 + rise * 0.24, y0: p.p.y, y1: hit.top, x0: p.p.x, z0: p.p.z, x1: p.p.x - hit.nx * 0.62, z1: p.p.z - hit.nz * 0.62 };
    p.ground = false; p.vy = 0; p.speed = 0; this.save.en -= 2; p.ch.play('push', { fade: 0.12, speed: 1.6 }); this.sound.step(false);
  }
  climbing(dt) {
    const p = this.player, c = p.climb; c.t += dt; const a = clamp(c.t / c.up, 0, 1), b = clamp((c.t - c.up * 0.85) / 0.26, 0, 1);
    p.p.y = lerp(c.y0, c.y1, a * a * (3 - 2 * a)); p.p.x = lerp(c.x0, c.x1, b); p.p.z = lerp(c.z0, c.z1, b);
    if (a >= 0.9 && p.ch.currentName === 'push') p.ch.play('jumpStart', { restart: true, fade: 0.1, speed: 2 });
    p.ch.group.rotation.y = p.yaw; p.ch.update(dt);
    if (b >= 1) { p.climb = null; p.ground = true; p.p.y = c.y1; p.busy = 0; this.sound.step(true); }
  }

  /* Keeps a person outside a vehicle, which can be turned at any angle. */
  pushFromVehicle(pos, r, v, feet) {
    const dx = pos.x - v.x, dz = pos.z - v.z; if (dx * dx + dz * dz > 14 || feet > v.y + v.spec.h) return false;
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw); let f = dx * s + dz * c, q = dx * c - dz * s; const hl = v.spec.len / 2 + r, hw = v.spec.wid / 2 + r;
    if (Math.abs(f) > hl || Math.abs(q) > hw) return false;
    if (hl - Math.abs(f) < hw - Math.abs(q)) f = Math.sign(f) * hl; else q = Math.sign(q || 1) * hw;
    pos.x = v.x + f * s + q * c; pos.z = v.z + f * c - q * s; return true;
  }

  /* ================================================================
   * Fighting
   * ================================================================ */
  attack() {
    const p = this.player, w = p.weapon; let best = null, bd = 2.6;
    for (const n of this.people) { if (!n.alive || Math.abs(n.p.y - p.p.y) > 1.3) continue; const d = n.p.distanceTo(p.p); if (d < bd) { const off = Math.abs(wrap(Math.atan2(n.p.x - p.p.x, n.p.z - p.p.z) - p.yaw)); if (off < 1.5) { bd = d; best = n; } } }
    if (best) { p.yaw = Math.atan2(best.p.x - p.p.x, best.p.z - p.p.z); if (bd > 1.25) { p.p.x += Math.sin(p.yaw) * Math.min(0.55, bd - 1.1); p.p.z += Math.cos(p.yaw) * Math.min(0.55, bd - 1.1); } }
    p.combo = (p.combo + 1) % 3; const clip = w ? 'swing' : p.combo === 2 ? 'cross' : 'jab';
    p.ch.play(clip, { restart: true, fade: 0.06, speed: w ? 1.7 : 1.35 }); p.busy = w ? 0.62 : clip === 'cross' ? 0.56 : 0.42; this.save.en -= 1; this.sound.whoosh();
    p.hitIn = w ? 0.27 : 0.17; p.target = best;
  }
  strike(n) {
    const p = this.player, w = p.weapon; if (!n || !n.alive || p.ko || n.p.distanceTo(p.p) > (w ? ITEMS[w.id].weapon?.reach ?? 1.9 : 1.75)) return;
    const it = w && ITEMS[w.id].weapon, dmg = it ? it.damage : p.combo === 2 ? 19 : 12;
    this.sound.punch(); this.cam.shake = w ? 0.16 : 0.09; this.puff(n.p.x, n.p.y + 1.45, n.p.z, 5, '#c9a983', 1.1, 3); this.foe = n; this.foeT = 5;
    if (w?.uses > 0 && --w.uses === 0) { if (w.id === 'bottle') { this.sound.glass(); this.puff(n.p.x, n.p.y + 1.5, n.p.z, 14, '#5f8f5a', 2.2, 9); } this.ui.toast(`The ${ITEMS[w.id].name.toLowerCase()} broke`); this.bag.take(w.id); this.disarm(); }
    const was = n.kind; n.hurt(dmg, p.p, !!w || p.combo === 2);
    if (was === 'agbero') this.angerBoys(); else if (!n.thief) this.crime(was === 'police' ? 0.9 : 0.5);
    if (was === 'police') this.fightBack();
    for (const o of this.people) if (o !== n && o.p.distanceTo(p.p) < 11) o.scare(p.p);
  }
  /** Once you hit an officer, they stop trying to arrest you and fight. */
  fightBack() { if (this.resist <= 0) this.ui.toast('You are fighting the police. They will not hold back.', 'bad'); this.resist = 14; this.calm = 0; }

  shoot() {
    const p = this.player, g = ITEMS[p.weapon.id].gun; if (p.coolT > 0) return;
    if (!this.bag.has('bullets')) { p.coolT = 0.4; this.sound.click(); if (this.time - (this.emptyT ?? -9) > 3) { this.emptyT = this.time; this.ui.toast('No bullets. Grace Gadgets sells them.', 'bad'); } return; }
    p.coolT = g.wait; this.bag.take('bullets'); const t = this.gunTarget(g.reach), yaw = t ? Math.atan2(t.x - p.p.x, t.z - p.p.z) : this.cam.yaw;
    p.aimYaw = yaw; p.yaw = yaw; p.aimT = 1.3; p.ch.play('aim', { fade: 0.05 }); this.cam.shake = 0.07;
    const from = [p.p.x + Math.sin(yaw) * 0.65, p.p.y + 1.42, p.p.z + Math.cos(yaw) * 0.65], dist = t ? Math.hypot(t.x - from[0], t.z - from[2]) : g.reach, dy = t ? (t.y - from[1]) / dist : -this.cam.pitch * 0.5;
    const free = this.world.collision.ray(...from, Math.sin(yaw), dy, Math.cos(yaw), dist); this.tracer(from, [from[0] + Math.sin(yaw) * free, from[1] + dy * free, from[2] + Math.cos(yaw) * free]); this.sound.shot();
    this.gunfire = 20; for (const n of this.people) if (n.dist < 26) n.scare(p.p, 12);
    if (t && free >= dist - 0.6) {
      if (t.n) { this.foe = t.n; this.foeT = 5; this.puff(t.x, t.y, t.z, 6, '#7a2a20', 1.3, 6); const was = t.n.kind; t.n.hurt(g.damage, p.p, true); if (was === 'agbero') this.angerBoys(); if (was === 'police') this.fightBack(); this.crime(was === 'police' ? 1.2 : 1.1); }
      else { t.v.health -= 16; this.puff(t.x, t.y, t.z, 8, '#ffd9a0', 2, 8); if (t.v.health <= 0 && t.v.driver === 'police') this.ui.toast('Their engine has died', 'good'); this.fightBack(); this.crime(1); }
    } else this.crime(0.6);
  }
  /** The person or police car closest to the middle of your view. */
  gunTarget(reach) {
    const p = this.player, c = this.world.collision; let best = null;
    const test = (x, y, z, extra, wide) => { const d = Math.hypot(x - p.p.x, z - p.p.z); if (d > reach || d < 0.4) return; const a = Math.abs(wrap(Math.atan2(x - p.p.x, z - p.p.z) - this.cam.yaw)); if (a > Math.max(0.28, wide / d)) return; const score = a * 2 + d / reach; if (best && score >= best.score) return; const fy = p.p.y + 1.42, ux = (x - p.p.x) / d, uz = (z - p.p.z) / d; if (c.ray(p.p.x, fy, p.p.z, ux, (y - fy) / d, uz, d) < d - 0.7) return; best = { x, y, z, score, ...extra }; };
    for (const n of this.people) if (n.alive && n.mood !== 'sell') test(n.p.x, n.p.y + 1.25, n.p.z, { n }, 0.8);
    for (const v of this.police.cars) if (!v.leaving && v.health > 0) test(v.x, v.y + 0.9, v.z, { v }, 1.6);
    return best;
  }
  tracer(a, b) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b); this.streak.position.copy(A).lerp(B, 0.5); this.streak.lookAt(B); this.streak.scale.z = Math.max(0.1, A.distanceTo(B)); this.streak.visible = true; this.flash.position.copy(A); this.flash.material.rotation = Math.random() * 6; this.flash.visible = true; this.shotT = 0.055; }
  policeShot(n, d) {
    const p = this.player, v = p.vehicle, yaw = n.yaw, from = [n.p.x + Math.sin(yaw) * 0.6, n.p.y + 1.42, n.p.z + Math.cos(yaw) * 0.6], hit = Math.random() < clamp(0.72 - d * 0.03 - (p.speed > 4 || v ? 0.22 : 0), 0.12, 0.8), off = hit ? 0 : 0.8;
    this.tracer(from, [this.here.x + (Math.random() - 0.5) * off * 2, p.p.y + 1.2 + off * 0.4, this.here.z + (Math.random() - 0.5) * off * 2]); this.sound.shot(Math.min(1, d / 30));
    if (!hit) return; if (v) { v.health -= 6; this.puff(v.x, 1, v.z, 5, '#ffd9a0', 1.5, 7); this.damage(2); } else { this.cam.shake = 0.1; this.damage(8); this.puff(p.p.x, p.p.y + 1.3, p.p.z, 4, '#7a2a20', 1, 6); }
  }

  angerBoys() { for (const n of this.people) if (n.kind === 'agbero' && n.alive && n.mood !== 'rest') n.mood = 'fight'; this.ask = null; }

  hitPlayer(dmg, from) {
    const p = this.player; if (p.ko || p.vehicle) return;
    const front = Math.cos(wrap(Math.atan2(from.p.x - p.p.x, from.p.z - p.p.z) - p.yaw)) > 0; const blocked = p.blocking && front; if (blocked) dmg *= 0.2;
    this.sound.punch(); this.cam.shake = 0.14; this.foe = from; this.foeT = 5;
    if (!blocked) { p.stun = 0.3; p.ch.play(Math.random() < 0.5 ? 'hitHead' : 'hitChest', { restart: true, fade: 0.05, speed: 1.5 }); this.ui.flash(); }
    this.damage(dmg);
  }
  damage(n) { const s = this.save; s.hp -= n; this.hurtAt = this.time; if (n > 3) this.ui.flash(); if (s.hp <= 0) this.faint('You passed out'); }

  faint(text) {
    const p = this.player, s = this.save; if (p.ko) return; p.ko = true; s.hp = 0; if (p.vehicle) this.leaveVehicle(true);
    p.ch.play('fall', { restart: true, fade: 0.1, speed: 1.2 }); this.endJob(); const held = this.heat > 0, bill = held ? Math.round(s.money * 0.3) : Math.min(s.money, Math.round(s.money * 0.1 + 1000)); p.act = null;
    setTimeout(() => this.ui.fade(held ? `You woke up at the station. They kept ${naira(bill)} and your weapons.` : `${text}. The clinic charged you ${naira(bill)}.`, () => { if (held) this.loseWeapons(); s.money -= bill; s.hp = 70; s.en = Math.max(s.en, 60); s.hour = (s.hour + 3) % 24; this.forget(); if (held) this.respawn(PLACES.police.x - 1.5, PLACES.police.z); else this.respawn(-9, -9); }), 1500);
  }
  loseWeapons() { this.disarm(); for (const id of [...this.bag.weapons(), 'bullets']) delete this.bag.data[id]; }
  respawn(x, z) { const p = this.player; p.ko = false; p.climb = null; p.stun = p.busy = 0; p.ground = true; p.vy = p.speed = 0; p.p.set(x, 0.2, z); p.ch.play('idle', { restart: true }); this.disarm(); for (const n of this.people) if (n.mood === 'fight') n.mood = n.home ? 'post' : 'flee'; this.writeSave(); }

  onDown(n) {
    this.sound.burst(160, 0.3, 0.4); this.puff(n.p.x, n.p.y + 0.1, n.p.z, 8, '#a98a66', 1, 1.5);
    const drop = (id, k = 1) => this.dropItem(id, n.p.x + (Math.random() - 0.5) * 1.4, n.p.z + (Math.random() - 0.5) * 1.4, k, n.p.y);
    if (n.kind === 'agbero') { this.save.rep += 2; drop('cash', 600 + Math.floor(Math.random() * 15) * 100); if (Math.random() < 0.3) drop(pick(['bottle', 'watch'])); if (!this.people.some((o) => o.kind === 'agbero' && o.mood === 'fight')) this.ui.toast('The boys respect you more now', 'good'); this.tollAt = this.time + 150; }
    if (n.kind === 'police') { this.crime(0.6); drop('bullets', 6); if (n.gun || Math.random() < 0.35) drop('pistol'); n.gun?.removeFromParent(); }
    if (n.kind === 'civil' && !n.thief) { drop('cash', 200 + Math.floor(Math.random() * 12) * 100); if (Math.random() < 0.18) drop(pick(['phone', 'watch'])); }
    if (n.thief) this.thiefCaught();
  }

  /* ================================================================
   * Picking things up
   * ================================================================ */
  updateDrops() {
    const p = this.player; if (p.vehicle || p.ko) return;
    // money is picked up just by walking over it
    for (const o of [...this.props]) if (o.id === 'cash' && Math.hypot(o.m.position.x - p.p.x, o.m.position.z - p.p.z) < 1.05 && Math.abs(o.m.position.y - p.p.y) < 1.2) { this.removeDrop(o); this.earn(o.n, 'Picked up'); }
  }
  pickUp(o) {
    const p = this.player, it = ITEMS[o.id]; this.removeDrop(o); this.bag.add(o.id, o.n); p.ch.play('pickup', { restart: true, speed: 2 }); p.busy = 0.4;
    this.ui.toast(o.id === 'bullets' ? `${o.n} bullets, now in your bag` : `${it.name}, now in your bag`, 'good'); if ((it.weapon || it.gun) && !p.weapon) this.arm(o.id);
  }

  openBag() {
    const s = this.save, p = this.player, atHome = s.home >= 4 && Math.hypot(PLACES.plot.hx - this.here.x, PLACES.plot.hz - this.here.z) < 12, out = [];
    for (const id of this.bag.list()) {
      const it = ITEMS[id], n = this.bag.has(id), held = p.weapon?.id === id, label = n > 1 ? `${it.name} × ${n}` : it.name;
      if (it.use) out.push({ label, note: it.note, price: 'Use', go: () => { this.bag.take(id); s.en = Math.min(100, s.en + it.use.en); s.hp = Math.min(100, s.hp + it.use.hp); this.sound.coin(); this.openBag(); return true; } });
      else if (it.weapon || it.gun) out.push({ label, note: it.note, price: held ? 'Put away' : 'Hold', go: () => { if (held) this.disarm(); else this.arm(id); } });
      else out.push({ label, note: `${it.note}. Sells for ${naira(it.worth)}`, price: '', off: false, go: () => true });
    }
    for (const [k, [label]] of Object.entries(PRICES.goods)) if (s.stock[k]) out.push({ label: `${label} × ${s.stock[k]}`, note: 'Sell it at your market spot', go: () => true });
    if (atHome) out.push({ label: 'Keep things in the house', note: `Inside: ${naira(s.stash.money)}. Police cannot take it.`, price: 'Open', go: () => { this.openStash(); return true; } });
    this.ui.sheet('Your bag', `${naira(s.money)} in your pocket.${out.length ? '' : ' Your bag is empty. Look for things on the streets and on roofs.'}`, out);
  }
  openStash() {
    const s = this.save, st = s.stash, out = [
      { label: 'Keep all your money here', price: naira(s.money), off: !s.money, go: () => { st.money += s.money; s.money = 0; this.openStash(); return true; } },
      { label: 'Take all the money', price: naira(st.money), off: !st.money, go: () => { s.money += st.money; st.money = 0; this.openStash(); return true; } }];
    for (const id of this.bag.list()) out.push({ label: `Keep: ${ITEMS[id].name} × ${this.bag.has(id)}`, price: 'Put in', go: () => { if (this.player.weapon?.id === id) this.disarm(); st.items[id] = (st.items[id] || 0) + this.bag.has(id); delete this.bag.data[id]; this.openStash(); return true; } });
    for (const id of Object.keys(st.items)) out.push({ label: `Take: ${ITEMS[id].name} × ${st.items[id]}`, price: 'Take', go: () => { this.bag.add(id, st.items[id]); delete st.items[id]; this.openStash(); return true; } });
    this.ui.sheet('In your house', 'Safe from police and thieves.', out); this.writeSave();
  }
  shopGadgets() {
    const s = this.save, again = () => { this.shopGadgets(); return true; }, out = [];
    for (const id of this.bag.list()) if (ITEMS[id].worth && id !== 'bullets') out.push({ label: `Sell: ${ITEMS[id].name}`, note: `You have ${this.bag.has(id)}`, price: naira(ITEMS[id].worth), go: () => { this.bag.take(id); if (this.player.weapon?.id === id && !this.bag.has(id)) this.disarm(); this.earn(ITEMS[id].worth, 'Sold'); return again(); } });
    for (const [id, it] of Object.entries(ITEMS)) if (it.price) out.push({ label: `Buy: ${it.pack ? `${it.pack} ` : ''}${it.name}`, note: it.note, price: naira(it.price * (it.pack ?? 1)), off: s.money < it.price * (it.pack ?? 1), go: () => { if (this.pay(it.price * (it.pack ?? 1))) this.bag.add(id, it.pack ?? 1); return again(); } });
    this.ui.sheet('Grace Gadgets', `“I buy, I sell. No questions.” You have ${naira(s.money)}`, out);
  }

  /* ================================================================
   * Police
   * ================================================================ */
  crime(level) { const seen = this.people.some((n) => n.alive && n.dist < 20 && n !== this.foe); if (!seen && level < 1) return; const before = Math.ceil(this.heat); this.heat = Math.min(3, Math.max(this.heat, 0.2) + level); this.calm = 0; this.coming = 16; this.crowd.panic(this.here.x, this.here.z); if (Math.ceil(this.heat) > before) { this.ui.toast('Somebody called the police', 'bad'); this.sound.siren(); } }

  updateLaw(dt) {
    const p = this.player; if (this.heat <= 0) { p.held = 0; return; }
    const cops = this.people.filter((n) => n.kind === 'police'), alive = cops.filter((n) => n.alive), want = Math.ceil(this.heat) + (this.resist > 0 ? 1 : 0);
    this.copT = (this.copT ?? 0) - dt; p.held = Math.max(0, (p.held ?? 0) - dt * 0.5);
    // officers on foot come only when you are on foot; cars come for you on wheels
    if (!p.vehicle && alive.length < want && this.copT < 0) { const n = new Person(this, 'police'); if (n.toWalkway(p.p, 24, 48)) { n.mood = 'chase'; this.people.push(n); this.copT = this.resist > 0 ? 6 : 9; } else n.remove(); }

    // stay out of sight and the stars go away; small offences are forgotten sooner
    const sees = (n) => { if (n.mood === 'giveup' || !(n.dist < 46)) return false; if (n.dist < 9) return true; n.lookT = (n.lookT ?? 0) - dt; if (n.lookT < 0) { n.lookT = 0.5; const h = this.here, d = n.dist; n.seen = this.world.collision.ray(n.p.x, n.p.y + 1.6, n.p.z, (h.x - n.p.x) / d, (p.p.y - n.p.y) / d, (h.z - n.p.z) / d, d) > d - 1; } return n.seen; };
    const near = alive.some(sees) || this.police.cars.some((v) => !v.leaving && Math.hypot(v.x - this.here.x, v.z - this.here.z) < 32);
    // after a call they always come to look; only once they have lost you do the stars start to fade
    this.coming = near ? 0 : (this.coming ?? 0) - dt;
    this.calm = near ? Math.max(0, (this.calm ?? 0) - dt * 0.6) : this.coming > 0 ? 0 : (this.calm ?? 0) + dt;
    if (this.calm > (this.heat <= 1 ? 4 : 7)) { this.heat -= dt * 0.3; if (this.heat <= 0.02) this.forget('You lost the police'); }
  }
  forget(text) { this.heat = 0; this.resist = 0; this.calm = 0; this.coming = 0; this.clearPolice(); this.police.clear(); if (text) this.ui.toast(text, 'good'); }

  /** An officer has a hand on you. Stay still too long and you are caught. */
  grab(cop, dt) {
    const p = this.player; if (p.safe > 0 || p.ko) return; if (p.vehicle && Math.abs(p.vehicle.speed) > 1.2) { p.held = 0; return; }
    p.held = (p.held ?? 0) + dt * (p.vehicle ? 0.9 : p.speed > 3 ? 0.7 : 1.5); if (p.held > 1.1) { p.held = 0; this.caught(cop); }
  }
  clearPolice() { for (const n of this.people) if (n.kind === 'police') { if (n.dist > 18 || this.player.ko) { n.remove(); n.dead = true; } else if (n.alive) { n.mood = 'giveup'; n.gone = false; } } this.people = this.people.filter((n) => !n.dead); }

  caught(cop) {
    const p = this.player, s = this.save; if (this.ui.sheetOpen || p.ko || (p.vehicle && Math.abs(p.vehicle.speed) > 2) || p.safe > 0) return;
    if (p.vehicle) this.leaveVehicle(true); p.speed = 0; const n = Math.ceil(this.heat), bribe = 4000 * n * n;
    this.ui.sheet('Police have caught you', '“Oga, follow us to the station.”', [
      { label: 'Settle them', note: 'They let you go', price: naira(bribe), off: s.money < bribe, go: () => { s.money -= bribe; this.forget(); this.ui.toast('They let you go. Behave yourself.'); } },
      { label: 'Go to the station', note: 'Lose a day, 30% of your cash and your weapons', go: () => { this.endJob(); this.ui.fade('You spent the night at the station.', () => { s.money = Math.round(s.money * 0.7); s.day++; s.hour = 9; this.loseWeapons(); this.forget(); this.respawn(PLACES.police.x - 1.5, PLACES.police.z); }); } },
      { label: 'Fight them', note: 'They will use batons, then guns', go: () => { p.safe = 1; this.fightBack(); this.heat = Math.min(3, this.heat + 0.5); } },
      { label: 'Break free and run', note: 'They will call more men', go: () => { this.heat = Math.min(3, this.heat + 0.8); p.safe = 3.5; cop.stun = 1.6; cop.ch.play('hitChest', { restart: true }); } },
    ], { closable: false });
  }

  /* ================================================================
   * Driving
   * ================================================================ */
  enterVehicle(v) {
    const p = this.player; if (v.driver === 'ai') {
      // hijack: the driver is pulled out
      this.traffic.release(v); const side = v.spec.wid / 2 + 0.9, n = new Person(this, 'civil'); n.p.set(v.x + Math.cos(v.yaw) * side, 0.1, v.z - Math.sin(v.yaw) * side);
      if (n.ch.look.body === 'male' && n.brave > 0.6) { n.mood = 'fight'; n.cool = 1.5; } else { n.mood = 'flee'; n.fx = p.p.x; n.fz = p.p.z; n.timer = 9; }
      this.people.push(n); n.bubble(say('jacked')); const before = this.heat; this.crime(1); v.theft = this.heat - before; v.takenAt = this.time; for (const o of this.people) if (o !== n && o.dist < 12) o.scare(p.p);
    } else if (!v.mine && !v.work && !v.theft) { const before = this.heat; this.crime(v.type === 'police' ? 1.2 : 0.6); v.theft = this.heat - before; v.takenAt = this.time; }
    v.taken = true; v.driver = 'player'; p.vehicle = v; p.stun = p.busy = 0; p.act = null; p.held = 0; this.disarm(); if (p.carry) { p.carry.visible = false; }
    seat(v, p.ch); p.ch.play(v.spec.sit, { fade: 0.05 }); this.ui.drive(true); this.cam.yaw = v.yaw; this.cam.pitch = 0.2; this.sound.crash(0);
  }
  leaveVehicle(force) {
    const p = this.player, v = p.vehicle; if (!force && Math.abs(v.speed) > 6) { this.ui.toast('Slow down first'); return; }
    v.body.remove(p.ch.group); this.scene.add(p.ch.group); p.ch.group.visible = true; p.ch.group.rotation.set(0, v.yaw, 0);
    const e = v.spec.exit, spot = [1, -1].map((k) => ({ x: v.x + Math.cos(v.yaw) * e * k, z: v.z - Math.sin(v.yaw) * e * k })).find((q) => { const t = { ...q }; this.world.collision.push(t, 0.3, v.y + 0.1, 1.7); return Math.hypot(t.x - q.x, t.z - q.z) < 0.2; }) ?? { x: v.x + Math.cos(v.yaw) * e, z: v.z - Math.sin(v.yaw) * e };
    p.p.set(spot.x, v.y + 0.1, spot.z); p.yaw = v.yaw; p.vehicle = null; p.ground = true; p.speed = 0; v.driver = null; if (p.carry) p.carry.visible = true; if (v.rider) this.endJob('Your passenger got tired of waiting');
    p.ch.play('idle', { restart: true }); this.ui.drive(false); this.sound.engine(false, 0, v.type);
    // Give a stolen vehicle back and the police lose interest, fast if you never went far.
    if (v.theft > 0 && this.heat > 0) {
      const quick = this.time - v.takenAt < 30; this.heat = Math.max(0, this.heat - v.theft * (quick ? 1 : 0.7)); v.theft = 0; this.calm = 4; this.coming = 0;
      if (this.heat < 0.3) this.forget('You left the vehicle. The police let it go.'); else this.ui.toast('You left the vehicle. The police are less interested.', 'good');
    }
  }

  drive(dt) {
    const p = this.player, v = p.vehicle, t = v.spec, ui = this.ui, m = ui.sheetOpen ? { x: 0, y: 0 } : ui.move();
    const keyY = -m.y, gas = ui.held.gas ? 1 : Math.max(0, ui.stick.y ? 0 : keyY), brake = ui.held.brake || (!ui.stick.y && keyY < -0.1) || ui.held.jump ? 1 : 0;
    const broken = v.health <= 0;
    this.moveVehicle(v, gas, brake, -m.x, dt);

    this.runOver(v); if (ui.take('horn')) { this.sound.horn(0.07, v.type === 'danfo' ? 0.8 : v.type === 'keke' ? 1.3 : 1.1); for (const n of this.people) if (n.dist < 9 && n.mood === 'walk') { n.off *= -1; } }
    this.sound.engine(!broken, v.speed, v.type); p.p.set(v.x, v.y, v.z); p.ch.group.position.set(...v.seatPoint); p.ch.update(dt);
    ui.set('speed', `${Math.round(Math.abs(v.speed) * 3.6)} km/h`);
  }

  /**
   * Moves any driven vehicle: yours and the police. gas, brake: 0 or 1. steer: -1 right, 1 left.
   * Handles speed, turning, sliding, walls and crashes.
   */
  moveVehicle(v, gas, brake, steer, dt) {
    const t = v.spec, mine = v === this.player.vehicle, broken = v.health <= 0;
    if (gas && !broken) v.speed += t.accel * (1 - Math.max(0, v.speed) / t.top) * (v.speed < 0 ? 2.2 : 1) * dt;
    if (brake) v.speed += (v.speed > 0.4 ? -15 : broken ? 0 : -t.accel * 0.6 * (1 - Math.min(1, -v.speed / 5))) * dt;
    if (!gas && !brake) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 2.4 * dt);
    v.steer += (steer - v.steer) * Math.min(1, dt * (steer ? 5 : 9));
    const grip = clamp(Math.abs(v.speed) / 4.5, 0, 1) * (1 - clamp(Math.abs(v.speed) / t.top, 0, 1) * 0.58); v.yaw += v.steer * t.turn * grip * Math.sign(v.speed || 1) * dt;

    // sideways slip gives the back a little slide in fast turns
    v.side += (v.steer * Math.abs(v.speed) * 0.085 - v.side) * Math.min(1, dt * 3.5);
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw); v.x += (s * v.speed - c * v.side) * dt; v.z += (c * v.speed + s * v.side) * dt;

    // walls, checked with two or three circles along the vehicle
    const r = t.wid / 2, ends = t.len / 2 - r; let bump = 0;
    for (const k of t.len > 3 ? [-1, 0, 1] : [-1, 1]) {
      const q = { x: v.x + s * ends * k, z: v.z + c * ends * k }, before = { ...q }, hit = this.world.collision.push(q, r, v.y, 1.2, 0.34);
      if (hit) { v.x += q.x - before.x; v.z += q.z - before.z; bump = Math.max(bump, Math.abs(hit.nx * s + hit.nz * c) * Math.abs(v.speed)); }
    }
    for (const o of this.vehicles) {
      if (o === v) continue; const e = Math.sign(v.speed || 1), q = { x: v.x + s * ends * e, z: v.z + c * ends * e }, b = { ...q };
      if (!this.pushFromVehicle(q, r * 0.9, o, v.y)) continue;
      v.x += q.x - b.x; v.z += q.z - b.z; const closing = Math.abs(v.speed - (o.speed || 0) * Math.cos(o.yaw - v.yaw)); bump = Math.max(bump, closing * 0.8);
      if (o.driver !== 'ai') { o.x -= (q.x - b.x) * 0.5; o.z -= (q.z - b.z) * 0.5; }
      if (o === this.player.vehicle && closing > 4 && this.time - (o.hitAt ?? -9) > 0.5) { o.hitAt = this.time; o.health -= closing * 1.1; this.cam.shake = 0.25; this.sound.crash(closing); }
    }
    v.x = clamp(v.x, -80, 80); v.z = clamp(v.z, -80, 80);

    if (bump > 1.2) {
      if (this.time - (v.hitAt ?? -9) > 0.35) {
        v.hitAt = this.time; const d = Math.hypot(v.x - this.here.x, v.z - this.here.z); if (d < 30) { this.sound.crash(bump * (1 - d / 30)); this.puff(v.x + s * t.len / 2, 0.6, v.z + c * t.len / 2, 7, '#cfc2a8', 1.6, 6); }
        if (mine) this.cam.shake = Math.min(0.5, bump * 0.03);
        if (bump > 6) { v.health -= bump * (mine ? 1.6 : 0.5); if (mine) { this.damage(Math.max(0, bump - 9) * (v.type === 'okada' ? 2.4 : 0.8)); if (v.health <= 0) this.ui.toast('The engine has died', 'bad'); } }
      }
      v.speed *= 1 - Math.min(0.9, bump * 0.09 * (bump > 3 ? 1 : 0.35));
    }
    const gy = this.world.collision.ground(v.x, v.z, v.y + 0.4, 0); v.y += (gy - v.y) * Math.min(1, dt * 10);
    if (v.health < 35 && Math.random() < dt * 14) this.puff(v.x + s * t.len * 0.4, 1, v.z + c * t.len * 0.4, 1, '#3a3a3a', 0.7, -1.2);
    if (Math.abs(v.speed) > 8 && Math.random() < dt * 9) this.puff(v.x - s * t.len / 2, 0.1, v.z - c * t.len / 2, 1, '#a08462', 0.6, 0.2);
    if (!mine) this.runOver(v);
  }

  /* A moving vehicle knocks people over. */
  runOver(v) {
    const sp = Math.abs(v.speed); if (sp < 3.5) return; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), mine = v === this.player.vehicle;
    const touches = (q) => { const dx = q.x - v.x, dz = q.z - v.z; return Math.abs(dx * s + dz * c) < v.spec.len / 2 + 0.25 && Math.abs(dx * c - dz * s) < v.spec.wid / 2 + 0.2; };
    for (const n of this.people) if (n.alive && n.p.y < v.y + 1 && touches(n.p)) { if (mine) { n.hurt(sp * 7, { x: v.x, z: v.z }, true); this.sound.crash(3); v.speed *= 0.8; this.foe = null; this.crime(n.kind === 'police' ? 1.2 : 0.8); } else n.scare({ x: v.x, z: v.z }, 2); }
    const p = this.player; if (!mine && !p.vehicle && !p.ko && p.p.y < v.y + 1 && touches(p.p) && this.time - (this.knock ?? -9) > 1.5) { this.knock = this.time; this.damage(sp * 3); p.stun = 0.6; p.ch.play?.('hitChest', { restart: true }); this.sound.crash(4); v.speed = 0; }
  }

  /* ================================================================
   * The crowd
   * ================================================================ */
  updatePeople(dt) {
    const p = this.player.p; for (const n of this.people) n.update(dt);
    for (const n of this.people) {
      const far = n.dist > 68; if (n.gone && n.dist > 9) n.dead = true;
      if (far && !n.stay && !n.extra) { if (n.kind === 'civil' && !n.gone && this.count() <= this.quality.crowd) n.toWalkway(p, 34, 62); else n.dead = true; }
    }
    if (this.people.some((n) => n.dead)) { this.people.forEach((n) => n.dead && n.remove()); this.people = this.people.filter((n) => !n.dead); }
    if (this.count() < this.quality.crowd && Math.random() < dt) { const n = new Person(this); if (n.toWalkway(p, 34, 62)) this.people.push(n); else n.remove(); }
  }
  count() { return this.people.reduce((s, n) => s + (n.kind === 'civil' && !n.stay && !n.extra ? 1 : 0), 0); }

  bubble(n, text) { const b = $('bubble'); b.textContent = text; b.classList.remove('hide'); this.bub = { n, t: 2.8 }; }

  /* ================================================================
   * Hunger, tiredness, healing
   * ================================================================ */
  updateBody(dt) {
    const s = this.save; s.en = clamp(s.en - dt * 0.07, 0, 100);
    if (this.time - (this.hurtAt ?? -99) > 9 && s.en > 15) s.hp = Math.min(100, s.hp + dt * 1.6);
    if (s.en <= 0) { s.hp -= dt * 0.35; if (!this.hungry) { this.hungry = true; this.ui.toast('You are weak. Find food or sleep.', 'bad'); } if (s.hp <= 0) this.faint('You fainted from hunger'); } else if (s.en > 8) this.hungry = false;
  }

  /* ================================================================
   * Money
   * ================================================================ */
  earn(n, why) { this.save.money += n; this.sound.coin(); this.ui.toast(`+${naira(n)}  ${why}`, 'good'); }
  pay(n) { if (this.save.money < n) { this.ui.toast('Your money no reach', 'bad'); return false; } this.save.money -= n; this.sound.coin(); return true; }

  /* ================================================================
   * Jobs
   * ================================================================ */
  setGoal(text, target) { this.goal = text ? { text, target } : null; this.ui.show('goal', !!text); if (text) this.ui.set('goal', text); }
  endJob(msg) { const j = this.job; if (!j) return; if (j.rider) { j.rider.ch.group.visible = true; j.rider.remove(); } if (this.player.vehicle) this.player.vehicle.rider = null; for (const v of this.vehicles) v.rider = null; if (j.wait) { j.wait.stay = false; j.wait.gone = true; j.wait.dead = true; } this.job = null; this.player.act = null; this.carry(null); this.setGoal(null); j.end?.(); if (j.kind === 'route') { j.v.ownerBack = this.time + 15; if (this.player.vehicle === j.v) this.leaveVehicle(true); } if (msg) this.ui.toast(msg, 'bad'); }

  /* A list of all the work in the neighbourhood. Tap one and the map leads you there. */
  openWork() {
    const s = this.save, j = this.job, go = (k, note, price) => ({ label: note[0], note: `${PLACES[k].name}. ${note[1]}`, price, go: () => { this.endJob(); this.pin = PLACES[k]; this.ui.toast(`Follow the blue dot to ${PLACES[k].name}`); } });
    const out = j ? [{ label: 'Stop the work you are doing', go: () => this.endJob() }] : [];
    out.push(go('site', ['Carry blocks', 'Hard work, paid for each block'], `${naira(PRICES.block)} each`), go('wash', ['Wash a car', 'Four sides, quick money'], naira(PRICES.wash)), go('clean', ['Clean the market', 'Pick up six bags of rubbish'], naira(PRICES.clean)),
      go('parcels', ['Deliver parcels', 'Beat the clock, some go to roofs'], 'up to ₦6,000'), go('gadgets', ['Repair generators', 'Go to a house and fix it'], naira(PRICES.repair)), go('route', ['Drive a danfo', 'They give you the bus. Stop at every bus stop'], `${naira(PRICES.busStop)} a stop`),
      go('auto', ['Carry passengers', s.owned.length ? 'Use your own vehicle' : 'Rent a keke here first'], 'per trip'), go('wholesale', ['Buy and sell', 'Buy goods cheap, sell at your market spot'], 'your profit'));
    this.ui.sheet('Find work', 'Pick one. People who give work are waiting there.', out);
  }

  /**
   * Any job made of steps. Each step: where to stand, what the button says,
   * which animation to play and for how long.
   */
  startTask(name, steps, pay, end) { this.endJob(); this.job = { kind: 'task', name, steps, i: 0, pay, end }; this.nextStep(); }
  nextStep() { const j = this.job, st = j.steps[j.i]; if (!st) { const pay = j.pay; this.endJob(); this.earn(pay, `${j.name}: paid`); this.save.rep += 0.3; return; } this.setGoal(`${st.text}${j.steps.length > 1 ? ` (${j.i + 1}/${j.steps.length})` : ''}`, st); }
  doStep() {
    const j = this.job, st = j.steps[j.i], p = this.player; p.yaw = st.face ? Math.atan2(st.face[0] - p.p.x, st.face[1] - p.p.z) : p.yaw;
    p.act = { t: st.time, anim: st.anim, rate: st.rate, fx: st.fx, done: () => { if (this.job !== j) return; st.done?.(); this.save.en -= 1; this.sound.click(); j.i++; this.nextStep(); } };
  }

  startWash() {
    const v = new Vehicle('car', pick(['#7a1a1a', '#244a72', '#e9e7df', '#3f5a46'])); Object.assign(v, { x: 40.4, z: 50.4, yaw: Math.PI, work: true, locked: true }); this.addVehicle(v); const at = [[38.9, 50.4], [40.4, 47.5], [41.9, 50.4], [40.4, 53.3]];
    this.startTask('Car wash', at.map(([x, z]) => ({ x, z, y: 0, face: [40.4, 50.4], text: 'Wash every side of the car', label: 'Scrub', anim: 'fix', time: 2.4, rate: 1.4, fx: '#dff1ff' })), PRICES.wash, () => { v.locked = false; v.ownerBack = this.time + 20; });
  }
  startClean() {
    const bags = []; for (let i = 0; i < 60 && bags.length < 6; i++) { const q = { x: 13 + Math.random() * 27, z: -48 + Math.random() * 30 }, t = { ...q }; this.world.collision.push(t, 0.6, 0, 1.7); if (Math.hypot(t.x - q.x, t.z - q.z) > 0.01 || bags.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 5)) continue; const m = itemMesh('trash'); m.position.set(q.x, 0, q.z); m.rotation.y = i; this.scene.add(m); bags.push({ ...q, m }); }
    this.startTask('Market cleaning', bags.map((b) => ({ x: b.x, z: b.z, y: 0, text: 'Pick up the rubbish', label: 'Pick up', anim: 'pickup', time: 0.7, rate: 1.2, face: [b.x, b.z], done: () => this.scene.remove(b.m) })), PRICES.clean, () => bags.forEach((b) => this.scene.remove(b.m)));
  }
  startRepair() {
    let q; for (let i = 0; i < 40; i++) { const k = pick([-1, 1]), a = Math.random() * 84 - 42; q = pick([[k * 9.9, a], [k * 54.9, a], [a, k * 54.9]]); const t = { x: q[0], z: q[1] }; this.world.collision.push(t, 0.7, 0.16, 1.7); if (Math.abs(a) > 12 && Math.hypot(t.x - q[0], t.z - q[1]) < 0.05 && Math.hypot(q[0] - this.player.p.x, q[1] - this.player.p.z) > 30) break; }
    const [x, z] = q, y = this.world.collision.ground(x, z, 0.5), m = propMesh('generator'); m.position.set(x, y, z); this.scene.add(m); this.broken = { x, y, z };
    const step = (text, label, time, anim = 'fix') => ({ x: x + 0.95, z, y, face: [x, z], text, label, anim, time, fx: '#6b6b6b' });
    this.startTask('Generator repair', [step('Find the bad generator', 'Open it', 1.6), step('Fix the generator', 'Clean the plug', 2.2), step('Fix the generator', 'Change the oil', 2.2), { ...step('Fix the generator', 'Pull the starter', 1.2, 'push'), done: () => this.sound.burst(120, 1.2, 0.6) }], PRICES.repair, () => { this.broken = null; setTimeout(() => this.scene.remove(m), 12000); });
  }
  startRoute() {
    this.endJob(); const v = new Vehicle('danfo'); Object.assign(v, { x: 4.6, z: -33, yaw: Math.PI, work: true }); for (const o of [...this.vehicles]) if (o.ai && Math.hypot(o.x - v.x, o.z - v.z) < 8) this.traffic.remove(o); this.addVehicle(v);
    const stops = [[3.5, -48], [30, -62], [57.5, -30], [62, 28], [30, 58], [3.5, 30], [-2.9, 2.9]]; this.job = { kind: 'route', v, stops, i: 0, left: 60 }; this.setGoal('Enter the danfo', { x: v.x, z: v.z, y: 0 });
  }

  /* Now and then a thief runs off with someone's phone. Catch him for a reward. */
  updateThief(dt) {
    const p = this.player; this.thiefT = (this.thiefT ?? 75) - dt; const th = this.thief;
    if (!th) {
      if (this.thiefT > 0 || this.job || p.vehicle || this.heat > 0 || p.p.y > 1 || this.ui.sheetOpen) return; this.thiefT = 130 + Math.random() * 120;
      const n = new Person(this); if (n.ch.look.body !== 'male' || !n.toWalkway(p.p, 8, 26)) { n.remove(); this.thiefT = 0.4; return; }
      n.thief = true; n.mood = 'flee'; n.timer = 60; n.fx = p.p.x; n.fz = p.p.z; n.maxHp = n.hp = 45; this.people.push(n); this.thief = { n, left: 40 }; n.bubble('Thief! Catch am! My phone!'); this.sound.tone(700, 0.3, 0.05); this.setGoal('Catch the thief!', { x: n.p.x, z: n.p.z, y: 0 }); return;
    }
    th.left -= dt; th.n.fx = p.p.x; th.n.fz = p.p.z; if (this.goal) { this.goal.target.x = th.n.p.x; this.goal.target.z = th.n.p.z; this.goal.target.y = th.n.p.y; this.ui.set('goal', `Catch the thief! ${Math.ceil(th.left)}s`); }
    if (!p.vehicle && th.n.dist < 1.15 && th.n.alive) { th.n.down(); return; }
    if (th.left <= 0 || th.n.dist > 62) { th.n.thief = false; th.n.gone = true; this.thief = null; this.setGoal(null); this.ui.toast('The thief got away'); }
  }
  thiefCaught() { if (!this.thief) return; this.thief.n.thief = false; this.thief = null; this.setGoal(null); this.save.rep += 2; this.earn(PRICES.thief, 'Reward for catching the thief'); this.ui.toast('People are clapping for you', 'good'); }

  startBlocks() { this.endJob(); this.job = { kind: 'blocks', step: 0, done: 0 }; this.setGoal('Pick a block from the pile', { ...PLACES.blocks, y: 0 }); }
  startParcel() {
    this.endJob(); this.carry('parcel'); const p = this.player.p, roof = Math.random() < 0.3; let t;
    if (roof) { const r = pick(this.world.roofs.filter((h) => h.stair && Math.abs(h.cx) < 56 && Math.abs(h.cz) < 56)); t = { x: r.cx, z: r.cz, y: r.H, roof: true }; }
    else for (let i = 0; i < 20; i++) { const k = pick([-1, 1]), a = (Math.random() * 84 - 42), q = pick([[k * 8.7, a], [k * 55.2, a], [a, k * 7.3], [a, k * 55.3]]); t = { x: q[0], z: q[1], y: 0.16 }; if (Math.abs(a) > 11 && Math.hypot(t.x - p.x, t.z - p.z) > 42) break; }
    const d = Math.hypot(t.x - p.x, t.z - p.z); this.job = { kind: 'parcel', t, pay: Math.round((1600 + d * 32 + (roof ? 2200 : 0)) / 100) * 100, left: 35 + d * 0.75 + (roof ? 25 : 0) }; this.setGoal('Deliver the parcel', t);
  }
  callPassenger() {
    const p = this.player.p; for (let i = 0; i < 20; i++) { const k = pick([-1, 1]), a = Math.random() * 90 - 45, q = pick([[k * 8.3, a], [k * 55.6, a], [a, k * 6.9], [a, k * 55.7]]), d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < 22 || d > 80 || Math.abs(a) < 11) continue;
      const n = new Person(this); n.mood = 'sell'; n.stay = true; n.brave = 0.9; n.p.set(q[0], 0.16, q[1]); this.people.push(n); this.job = { kind: 'ride', step: 0, wait: n, t: { x: q[0], z: q[1], y: 0 } }; this.setGoal('Pick up the passenger', this.job.t); return; }
  }

  updateJob(dt) {
    const j = this.job, p = this.player, v = p.vehicle;
    for (const o of [...this.vehicles]) if (o.ownerBack && this.time > o.ownerBack && o !== v && Math.hypot(o.x - p.p.x, o.z - p.p.z) > 18) this.dropVehicle(o);
    if (!j) { if (this.riding && v && !v.work && v.type !== 'police' && this.time > (this.nextRide ?? 0)) this.callPassenger(); return; }
    const t = this.goal?.target, d = t ? Math.hypot(t.x - p.p.x, t.z - p.p.z) : 99, level = t ? Math.abs((t.y ?? 0) - p.p.y) < 1.6 : false;
    if (j.kind === 'task') {
      if (this.broken && Math.random() < dt * 5) this.puff(this.broken.x, this.broken.y + 0.6, this.broken.z, 1, '#4a4a4a', 0.5, -1);
    } else if (j.kind === 'route') {
      j.left -= dt; const inside = v === j.v; if (!inside && j.i > 0 && d > 30) { this.endJob('You left the danfo'); return; }
      if (inside && !j.on) { j.on = true; j.left = 60; } if (j.on) { const q = j.stops[j.i]; this.goal.target = { x: q[0], z: q[1], y: 0 }; this.ui.set('goal', `Bus stop ${j.i + 1} of ${j.stops.length}: ${Math.max(0, Math.ceil(j.left))}s`); }
      if (inside && d < 6.5 && Math.abs(v.speed) < 1.6) { j.i++; j.left = 50; this.earn(PRICES.busStop, pick(['“Owa o!” They paid.', 'Passengers paid', 'Full load. Paid.'])); if (j.i >= j.stops.length) { this.endJob(); this.ui.toast('Route finished. Well done, driver!', 'good'); this.save.rep += 1; } }
      else if (j.on && j.left <= 0) this.endJob('Too slow. The owner took the bus back.');
    } else if (j.kind === 'blocks') {
      if (j.step === 1 && d < 1.9 && level) { this.carry(null); j.done++; j.step = 0; this.earn(PRICES.block, `Block ${j.done} delivered`); this.save.en -= 1.5; this.setGoal('Pick another block', { ...PLACES.blocks, y: 0 }); }
      if (Math.hypot(PLACES.site.x - p.p.x, PLACES.site.z - p.p.z) > 42) this.endJob('You left the site');
    } else if (j.kind === 'parcel') {
      j.left -= dt; this.ui.set('goal', `Deliver${j.t.roof ? ' to the roof' : ''}: ${Math.max(0, Math.ceil(j.left))}s, ${naira(j.pay)}`);
      if (d < (v ? 4.5 : 2) && level) { const pay = j.pay; this.endJob(); this.earn(pay, 'Parcel delivered'); this.save.rep += 0.3; } else if (j.left <= 0) this.endJob('Too late. They cancelled the order.');
    } else if (j.kind === 'ride') {
      if (j.step === 0) {
        if (!j.wait.alive || j.wait.mood === 'flee') { j.wait.stay = false; j.wait = null; this.endJob('Your passenger ran away'); this.nextRide = this.time + 6; return; }
        if (v && d < 5 && Math.abs(v.speed) < 1.5) {
          const n = j.wait; this.people = this.people.filter((o) => o !== n); j.wait = null; j.rider = n; v.rider = n; v.body.add(n.ch.group); const back = { keke: [0, 0.36, -0.72], okada: [0, 0.46, -0.52] }[v.type]; if (back) n.ch.group.position.set(...back); else n.ch.group.visible = false; n.ch.group.rotation.set(0, 0, 0); n.ch.play('sit', { fade: 0.05 }); n.ch.update(0.02);
          const from = { x: v.x, z: v.z }; let q, dist = 0; for (let i = 0; i < 30 && dist < 60; i++) { const k = pick([-1, 1]), a = Math.random() * 90 - 45; if (Math.abs(a) < 11) continue; q = pick([[k * 5.6, a], [k * 58, a], [a, k * 4.5], [a, k * 58]]); dist = Math.hypot(q[0] - from.x, q[1] - from.z); }
          j.step = 1; j.pay = Math.round(((700 + dist * 20) * v.spec.pay + 300) / 100) * 100; j.start = this.time; this.setGoal(`Drop them off, ${naira(j.pay)}`, { x: q[0], z: q[1], y: 0 }); this.ui.toast(pick(['“Driver, abeg drive well o.”', '“Oga, I dey rush.”', '“Na the next junction.”']));
        }
      } else { j.rider.ch.update(dt); if (v && d < 5.5 && Math.abs(v.speed) < 1.5) { const pay = j.pay, fast = this.time - j.start < 28; this.endJob(); this.earn(pay + (fast ? 300 : 0), fast ? 'Fare, plus a tip' : 'Fare'); this.nextRide = this.time + 2; } }
    }
  }

  /* ================================================================
   * What is near you? One yellow button does everything.
   * ================================================================ */
  findUse() {
    const p = this.player, ui = this.ui; let best = null, bd = 99; const near = (x, z, r, text, go, y = null, bias = 0) => { const d = Math.hypot(x - p.p.x, z - p.p.z) + bias; if (d < r && d < bd && (y === null || Math.abs(y - p.p.y) < 1.7)) { bd = d; best = { text, go }; } };
    if (ui.sheetOpen || p.ko || p.climb) { ui.prompt(null); ui.take('use'); return; }
    if (p.vehicle) { if (Math.abs(p.vehicle.speed) < 6) best = { text: 'Get out', go: () => this.leaveVehicle() }; if (!this.job && !this.riding && Math.abs(p.vehicle.speed) < 1 && this.time % 8 < 4) best = { text: 'Carry passengers', go: () => { this.riding = true; this.nextRide = 0; } }; }
    else if (p.act) { ui.prompt(null); ui.take('use'); return; }
    else {
      if (this.ask?.n.mood === 'ask' && this.ask.n.dist < 4) { best = { text: 'Answer him', go: () => this.answerToll() }; bd = -1; }
      const P = PLACES;
      if (this.job?.kind === 'task') { const st = this.job.steps[this.job.i]; near(st.x, st.z, 1.5, st.label, () => this.doStep(), st.y, -3); }
      else {
        near(P.wash.x, P.wash.z, 2.2, 'Work: wash a car', () => this.startWash(), 0); near(P.clean.x, P.clean.z, 2.2, 'Work: clean the market', () => this.startClean(), 0); near(P.route.x, P.route.z, 2.2, 'Work: drive a danfo', () => this.startRoute(), 0);
      }
      near(P.gadgets.x, P.gadgets.z, 2.6, 'Grace Gadgets', () => this.gadgetsDoor(), 0);
      near(P.food.x, P.food.z, 2.6, 'Buy food', () => this.shopFood(), 0); near(P.wholesale.x, P.wholesale.z, 2.6, 'Wholesale depot', () => this.shopGoods(), 0); near(P.stall.x, P.stall.z, 2.2, 'Sell at your spot', () => this.sell(), 0);
      near(P.clothes.x, P.clothes.z, 3, 'Change clothes', () => this.shopClothes(), 0); near(P.auto.x, P.auto.z, 3.2, 'Auto Mart', () => this.shopAuto(), 0); near(P.parcels.x, P.parcels.z, 2.8, this.job?.kind === 'parcel' ? 'Cancel delivery' : 'Deliver a parcel', () => (this.job?.kind === 'parcel' ? this.endJob() : this.startParcel()), 0);
      near(P.police.x, P.police.z, 2.6, 'Police Post', () => this.policePost(), 0); near(P.site.x, P.site.z - 4, 3, this.job?.kind === 'blocks' ? 'Stop work' : 'Work here: carry blocks', () => (this.job?.kind === 'blocks' ? this.endJob() : this.startBlocks()), 0, this.job?.kind === 'blocks' && p.carry ? 9 : 0);
      if (this.job?.kind === 'blocks' && this.job.step === 0) near(P.blocks.x, P.blocks.z, 2.6, 'Lift a block', () => { this.carry('block'); this.job.step = 1; this.setGoal('Carry it to the building', { x: P.site.x, z: P.site.z - 1.2, y: 0 }); p.ch.play('pickup', { restart: true, speed: 1.6 }); p.busy = 0.5; });
      near(P.plot.x, P.plot.z, 4, this.save.home === 0 ? 'Land for sale' : this.save.home < 5 ? 'Your building' : 'Your house', () => this.plot(), 0); near(9.6, -28.6, 1.7, 'Rest on the bench', () => this.rest());
      if (this.save.home >= 4) near(P.plot.hx + 2.4, P.plot.hz + 3, 2.2, 'Sleep', () => this.sleep());
      if (!p.carry) for (const o of this.props) if (o.id !== 'cash') near(o.m.position.x, o.m.position.z, 1.6, `Pick up ${ITEMS[o.id].name.toLowerCase()}`, () => this.pickUp(o), o.m.position.y, -0.4);
      for (const v of this.vehicles) { const r = v.spec.len / 2 + 1.1; if (!v.locked && !(v.driver === 'police') && Math.abs(v.speed) < 3.2 && p.p.y < v.y + 1.5) near(v.x, v.z, r, `${v.driver === 'ai' ? 'Hijack' : v.mine ? 'Enter your' : 'Enter'} ${v.spec.name.toLowerCase()}`, () => this.enterVehicle(v), null, r - 2); }
      for (const n of this.people) if (n.alive && n.kind === 'civil' && ['walk', 'chat', 'sell'].includes(n.mood) && n.dist < 1.7) near(n.p.x, n.p.z, 1.7, 'Greet', () => { n.mood = n.mood === 'sell' ? 'sell' : 'chat'; n.timer = 4; n.bubble(say('greet')); this.save.rep += 0.05; }, n.p.y, 1.0);
    }
    ui.prompt(best?.text); if (ui.take('use') && best) { this.sound.click(); best.go(); }
  }

  gadgetsDoor() { this.ui.sheet('Grace Gadgets', 'Grace looks up from a broken phone.', [{ label: 'Buy and sell', note: 'Phones, chains, first aid, bullets', go: () => { this.shopGadgets(); return true; } }, { label: 'Work: repair a generator', note: 'She sends you to a customer', price: naira(PRICES.repair), go: () => this.startRepair() }]); }

  askToll(n) { this.ask = { n }; this.ui.toast('An area boy wants money. Answer him or keep moving.'); }
  answerToll() {
    const n = this.ask.n, s = this.save, calm = () => { for (const o of this.people) if (o.kind === 'agbero' && o.alive) o.mood = 'post'; this.tollAt = this.time + 150; this.ask = null; };
    this.ui.sheet('Area boy', '“Chairman, anything for the boys?”', [
      { label: 'Give him something', price: naira(PRICES.toll), off: s.money < PRICES.toll, go: () => { this.pay(PRICES.toll); calm(); this.bubble(n, 'Correct man! Safe journey.'); } },
      { label: 'Talk your way out', note: 'Works better when people respect you', go: () => { if (Math.random() < 0.4 + s.rep * 0.05) { calm(); this.bubble(n, 'No wahala, my guy. Pass.'); s.rep += 0.5; } else { this.bubble(n, 'You dey whine me? Oya!'); this.angerBoys(); } } },
      { label: 'Refuse', note: 'Get ready to fight or run', go: () => { this.bubble(n, say('angry')); this.angerBoys(); } },
    ], { closable: false });
  }

  /* ================================================================
   * Shops
   * ================================================================ */
  shopFood() { const s = this.save; this.ui.sheet("Iya Basira's Canteen", `You have ${naira(s.money)}`, PRICES.food.map(([label, note, price, en, hp]) => ({ label, note, price: naira(price), off: s.money < price, go: () => { if (this.pay(price)) { s.en = Math.min(100, s.en + en); s.hp = Math.min(100, s.hp + hp); this.ui.toast('E sweet die!', 'good'); } } }))); }

  priceToday(key) { const h = Math.sin(this.save.day * 12.9 + key.length * 78.2) * 43758.5; return 0.92 + (h - Math.floor(h)) * 0.2; }
  shopGoods() {
    const s = this.save; this.ui.sheet('Wholesale Depot', `You have ${naira(s.money)}. Prices change every day. Sell what you buy at your market spot.`, Object.entries(PRICES.goods).map(([k, [label, base]]) => { const price = Math.round((base * this.priceToday(k)) / 50) * 50; return { label, note: `You have ${s.stock[k]}`, price: naira(price), off: s.money < price, go: () => { if (this.pay(price)) { s.stock[k]++; this.shopGoods(); } return true; } }; }));
  }
  sell() {
    const s = this.save, have = Object.keys(PRICES.goods).filter((k) => s.stock[k] > 0);
    if (!have.length) { this.ui.toast('You have nothing to sell. Buy goods at the Wholesale Depot.'); return; }
    this.ui.sheet('Your market spot', 'A buyer is pricing your goods. Hold out for more, or take a quick sale.', have.flatMap((k) => { const [label, base] = PRICES.goods[k], quick = Math.round((base * 1.12) / 50) * 50, high = Math.round((base * 1.34) / 50) * 50; return [
      { label: `${label}: quick sale`, note: `You have ${s.stock[k]}`, price: naira(quick), go: () => { s.stock[k]--; this.earn(quick, 'Sold'); s.hour += 0.25; this.sell(); return true; } },
      { label: `${label}: ask for more`, note: '55% chance they agree. Takes an hour if they walk away.', price: naira(high), go: () => { if (Math.random() < 0.55) { s.stock[k]--; this.earn(high, 'Good sale'); s.hour += 0.4; } else { this.ui.toast('“Too costly!” They walked away.', 'bad'); s.hour += 1; } if (s.hour >= 24) { s.hour -= 24; s.day++; } this.sell(); return true; } },
    ]; }));
    if (!Object.values(s.stock).some(Boolean)) this.ui.close();
  }

  shopAuto() {
    const s = this.save, out = [{ label: 'Rent a keke for the day', note: 'Carry passengers and keep the fares', price: naira(PRICES.rentKeke), off: s.money < PRICES.rentKeke, go: () => { if (this.pay(PRICES.rentKeke)) { this.deliverVehicle('keke'); this.riding = true; this.ui.toast('Your keke is outside. Enter it to find passengers.', 'good'); } } }];
    for (const [type, price] of Object.entries(PRICES.vehicles)) out.push({ label: `Buy: ${TYPES[type].name}`, note: s.owned.includes(type) ? 'You own one. Collect it here.' : { okada: 'Fast through traffic', keke: 'Good daily fares', danfo: 'Biggest fares', car: 'Fastest on the road' }[type], price: s.owned.includes(type) ? 'Collect' : naira(price), off: !s.owned.includes(type) && s.money < price, go: () => { if (s.owned.includes(type)) { this.deliverVehicle(type); return; } if (this.pay(price)) { s.owned.push(type); this.deliverVehicle(type); this.ui.toast(`The ${TYPES[type].name.toLowerCase()} is yours!`, 'good'); this.writeSave(); } } });
    this.ui.sheet('Auto Mart', `You have ${naira(s.money)}`, out);
  }
  deliverVehicle(type) { for (const o of [...this.vehicles]) if (o.mine && o.type === type && o !== this.player.vehicle) this.dropVehicle(o); const v = new Vehicle(type, type === 'car' ? '#244a72' : undefined); Object.assign(v, { x: 31.5, z: 52.3, yaw: Math.PI / 2, mine: true }); for (const o of this.vehicles) if (!o.mine && Math.hypot(o.x - v.x, o.z - v.z) < 4) { v.x += 5; } this.addVehicle(v); }

  shopClothes() { this.writeSave(); const p = this.player, back = { x: p.p.x, z: p.p.z }; if (!this.pay(1500)) return; this.ui.toast('₦1,500 for a new look'); this.changing = true; document.body.classList.remove('playing'); $('hud').classList.add('hide'); this.openCreator(); this.save.x = back.x; this.save.z = back.z; }

  policePost() { const s = this.save, fine = 2500 * Math.max(1, Math.ceil(this.heat)); this.ui.sheet('Police Post', this.heat > 0 ? 'You are wanted. Clear your name here.' : '“Any problem?” The officer looks you over.', [{ label: 'Pay your fine', note: 'Clears your stars', price: naira(fine), off: this.heat <= 0 || s.money < fine, go: () => { if (this.pay(fine)) { this.forget('Your name is clear'); } } }, { label: 'Leave', go: () => {} }]); }

  /* ================================================================
   * Your house
   * ================================================================ */
  plot() {
    const s = this.save, next = PRICES.house[s.home]; const opts = [];
    if (next) opts.push({ label: next[0], note: `Step ${s.home + 1} of 5`, price: naira(next[1]), off: s.money < next[1], go: () => { if (this.pay(next[1])) this.ui.fade(['The land is yours. Congratulations, landlord!', 'The bricklayers worked all day.', 'The walls are up.', 'Your house has a roof. You can sleep here now.', 'Your house is finished. Welcome home!'][s.home], () => { s.home++; s.hour = Math.min(23, s.hour + 2); this.world.setHome(s.home); this.world.collision.push(this.player.p, 0.35, 0, 1.7); this.writeSave(); }); } });
    if (s.home >= 4) opts.push({ label: 'Sleep till morning', note: 'Full health and energy, and the game saves', go: () => this.sleep() });
    this.ui.sheet(s.home === 0 ? 'Plot of land' : s.home < 5 ? 'Your building' : 'Your house', next ? `You have ${naira(s.money)}. Build one step at a time.` : 'Everything here is yours.', opts);
  }
  sleep() { const s = this.save; this.ui.fade('You slept well.', () => { if (s.hour > 6.5) s.day++; s.hour = 6.9; s.hp = 100; s.en = 100; this.forget(); this.writeSave(); }); }
  rest() { const s = this.save; this.ui.fade('You rested for three hours.', () => { s.hour += 3; if (s.hour >= 24) { s.hour -= 24; s.day++; } s.en = Math.min(100, s.en + 35); s.hp = Math.min(100, s.hp + 15); }); }

  openGraphics() {
    const set = (level, auto) => () => { this.quality.auto = auto; this.cap = null; this.setLevel(level); try { if (auto) localStorage.removeItem(GFX_KEY); else localStorage.setItem(GFX_KEY, level); } catch { /* not saved */ } this.ui.toast('Graphics changed'); }, now = (l) => (!this.quality.auto && this.quality.level === l ? 'On' : '');
    this.ui.sheet('Graphics', 'If the game feels slow, choose a lower one.', [{ label: 'Automatic', note: 'Best picture your phone can keep smooth', price: this.quality.auto ? 'On' : '', go: set('medium', true) }, { label: 'Low', note: 'For older phones', price: now('low'), go: set('low', false) }, { label: 'Medium', note: 'Sharper, with glow and film colours', price: now('medium'), go: set('medium', false) }, { label: 'High', note: 'Sharpest, with contact shadows', price: now('high'), go: set('high', false) }]);
  }

  openMenu() {
    const s = this.save, g = Object.entries(PRICES.goods).filter(([k]) => s.stock[k]).map(([k, [l]]) => `${s.stock[k]} × ${l}`).join(', ');
    const goto = (k) => ({ label: PLACES[k].name, note: { site: 'Carry blocks for cash', parcels: 'Deliver parcels against the clock', auto: 'Rent or buy vehicles', wholesale: 'Buy goods to resell', stall: 'Sell your goods', plot: s.home ? 'Keep building' : 'Buy land, build a house', food: 'Eat', clothes: 'Change your look', gadgets: 'Sell what you find, buy bullets and first aid', police: 'Pay a fine to clear your stars' }[k], price: 'Show', go: () => { this.endJob(); this.pin = PLACES[k]; this.ui.toast(`${PLACES[k].name} is marked in blue on your map`); } });
    this.ui.sheet('Where to?', `Respect ${Math.round(s.rep)}. House step ${s.home} of 5.${g ? `\nYou are holding ${g}.` : ''}`, [...['plot', 'food', 'auto', 'gadgets', 'stall', 'clothes', 'wholesale', 'police'].map(goto), ...(this.riding ? [{ label: 'Stop carrying passengers', go: () => { this.riding = false; if (this.job?.kind === 'ride') this.endJob(); } }] : []),
      { label: 'Graphics', note: this.quality.auto ? 'Automatic: fits itself to your phone' : `Fixed on ${this.quality.level}`, price: 'Change', go: () => { this.openGraphics(); return true; } },
      { label: this.sound.muted ? 'Turn sound on' : 'Turn sound off', go: () => { this.sound.toggle(); } },
      { label: 'Start life again', note: 'Deletes your saved game', go: () => { this.ui.sheet('Start again?', 'Your money, house and vehicles will be gone.', [{ label: 'Yes, start again', go: () => { this.playing = false; try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing saved */ } location.reload(); } }, { label: 'No, keep my life', go: () => {} }]); return true; } }]);
  }

  /* ================================================================
   * Camera and screen
   * ================================================================ */
  updateCamera(dt) {
    const p = this.player, c = this.cam, v = p.vehicle, port = innerWidth < innerHeight;
    if (v && this.time - (this.lookedAt ?? -9) > 1.1) { const back = v.speed < -1 ? v.yaw + Math.PI * 0 : v.yaw; c.yaw += wrap(back - c.yaw) * Math.min(1, dt * 4.6); c.pitch += (0.2 - c.pitch) * dt * 2; }
    const want = v ? { danfo: 7.6, keke: 5.4, car: 6.4, taxi: 6.4, bus: 9.6, police: 6.4, okada: 4.6 }[v.type] + Math.abs(v.speed) * 0.05 + (port ? 1.3 : 0) : port ? 3.9 : 3.3, h = v ? (v.type === 'bus' ? 2.4 : v.type === 'danfo' ? 1.9 : 1.35) : 1.5;
    const f = [Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)], side = v ? 0 : 0.34, tx = p.p.x - Math.cos(c.yaw) * side, tz = p.p.z + Math.sin(c.yaw) * side;
    this.camY = this.camY === undefined || Math.abs(this.camY - p.p.y) > 5 ? p.p.y : this.camY + (p.p.y - this.camY) * Math.min(1, dt * 12); const ty = this.camY + h;
    let free = this.world.collision.ray(tx, ty, tz, -f[0], -f[1], -f[2], want + 0.25) - 0.25;
    // never let the camera end up inside a danfo that stopped behind you
    if (!v) for (const o of this.vehicles) {
      if (Math.hypot(o.x - tx, o.z - tz) > want + 4) continue; const sn = Math.sin(o.yaw), cn = Math.cos(o.yaw);
      for (let t = 0.3; t < Math.min(free, want); t += 0.25) { const px = tx - f[0] * t - o.x, py = ty - f[1] * t - o.y, pz = tz - f[2] * t - o.z; if (Math.abs(px * sn + pz * cn) < o.spec.len / 2 + 0.15 && Math.abs(px * cn - pz * sn) < o.spec.wid / 2 + 0.15 && py < o.spec.h + 0.1) { free = Math.max(0.3, t - 0.3); break; } }
    }
    c.d = free < c.d ? Math.max(0.5, free) : c.d + (Math.min(want, free) - c.d) * Math.min(1, dt * 5);
    let x = tx - f[0] * c.d, y = ty - f[1] * c.d, z = tz - f[2] * c.d; y = Math.max(y, 0.25); c.shake = Math.max(0, c.shake - dt * 0.9); const k = c.shake; x += (Math.random() - 0.5) * k; y += (Math.random() - 0.5) * k;
    this.camera.position.set(x, y, z); this.camera.lookAt(x + f[0], y + f[1] + (0.05 * (y === 0.25)), z + f[2]); if (!v) p.ch.group.visible = c.d > 0.75;
  }

  updateHud() {
    const s = this.save, ui = this.ui, p = this.player; ui.set('money', naira(s.money)); const h = Math.floor(s.hour), m = Math.floor((s.hour - h) * 6) * 10; ui.set('clock', `Day ${s.day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    const w = p.weapon, gun = w && ITEMS[w.id].gun; ui.show('swap', !p.vehicle && this.bag.weapons().length > 0); ui.set('swap', w ? (gun ? `${ITEMS[w.id].name} ${this.bag.has('bullets')}` : ITEMS[w.id].name) : 'Fists');
    const fight = document.querySelector('[data-btn=attack]'), word = gun ? 'Shoot' : w ? 'Swing' : 'Fight'; if (fight.textContent !== word) fight.textContent = word;
    ui.show('aim', !!gun && !p.vehicle); if (gun && (this.lockT = (this.lockT ?? 0) + 1) % 6 === 0) { const t = this.gunTarget(ITEMS[w.id].gun.reach), e = $('aim'); e.classList.toggle('lock', !!t); if (t) { const q = new THREE.Vector3(t.x, t.y, t.z).project(this.camera); e.style.left = `${(q.x * 0.5 + 0.5) * 100}%`; e.style.top = `${(-q.y * 0.5 + 0.5) * 100}%`; } else { e.style.left = e.style.top = '50%'; } }
    ui.bar('hp', s.hp); ui.bar('en', s.en); ui.stars(Math.ceil(this.heat));
    this.foeT = (this.foeT ?? 0) - 1 / 60; const foe = this.foeT > 0 && this.foe?.alive ? this.foe : null; ui.show('foe', !!foe); if (foe) { $('foe').firstElementChild.textContent = { agbero: 'Agbero', police: 'Police', civil: 'Passer-by' }[foe.kind]; ui.bar('foeHp', (foe.hp / foe.maxHp) * 100); }

    const t = this.goal?.target; this.marker.visible = !!t && Math.hypot(t.x - p.p.x, t.z - p.p.z) > 2.2; if (t) { this.marker.position.set(t.x, (t.y ?? 0) + 1.1, t.z); this.marker.material.uniforms.t.value = this.time; }
    if (this.pin && Math.hypot(this.pin.x - p.p.x, this.pin.z - p.p.z) < 4) this.pin = null;
    if ((this.mapT = (this.mapT ?? 0) + 1) % 3 === 0) {
      const marks = Object.entries(PLACES).filter(([k]) => k !== 'blocks').map(([, q]) => ({ x: q.x, z: q.z, c: '#e8ad17', r: 5 }));
      for (const v of this.vehicles) if (v.mine && v !== p.vehicle) marks.push({ x: v.x, z: v.z, c: '#6fd06a', r: 5, far: true }); for (const v of this.police.cars) if (!v.leaving) marks.push({ x: v.x, z: v.z, c: '#3b7bff', r: 7, far: true }); for (const o of this.props) if (o.id !== 'bottle' && o.id !== 'plank') marks.push({ x: o.m.position.x, z: o.m.position.z, c: '#9be37a', r: 3 }); for (const n of this.people) if (n.alive && (n.kind === 'police' || n.mood === 'fight')) marks.push({ x: n.p.x, z: n.p.z, c: n.kind === 'police' ? '#4c8dff' : '#e5432d', r: 5 });
      if (this.pin) marks.push({ x: this.pin.x, z: this.pin.z, c: '#57b6ff', r: 8, far: true }); if (t) marks.push({ x: t.x, z: t.z, c: '#ffffff', r: 8, far: true }); ui.drawMap(p.p.x, p.p.z, this.cam.yaw + Math.PI, marks);
    }

    if (this.bub) { this.bub.t -= 1 / 60; const n = this.bub.n, e = $('bubble'), q = new THREE.Vector3(n.p.x, n.p.y + 1.95, n.p.z).project(this.camera); const on = this.bub.t > 0 && q.z < 1 && n.dist < 22; e.classList.toggle('hide', !on); if (on) e.style.transform = `translate(${clamp((q.x * 0.5 + 0.5) * innerWidth, 8, innerWidth - 200)}px, ${clamp((-q.y * 0.5 + 0.5) * innerHeight - 34, 8, innerHeight)}px)`; if (this.bub.t <= 0) this.bub = null; }
  }
}

const game = new Game();
window.game = game; // handy for testing from the browser console
game.boot().catch((e) => { console.error(e); $('loadText').textContent = 'Something went wrong while loading. Please refresh the page.'; });
