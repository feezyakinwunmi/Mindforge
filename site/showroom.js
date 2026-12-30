/* ====================================================================
   THE 3D SHOWROOM
   row mode: the cars stand side by side in a coloured room
   car mode: one car in a bright studio. Drag to walk around it

   Measures are metres. The cars face the visitor (+z).
   ==================================================================== */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const $ = (id) => document.getElementById(id);
const { BUSINESS: B, CARS } = window;
const root = $('showroom'), stage = $('stage'), tag = $('tag');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

/* ---------- Things you may want to change ---------- */
const GAP = 2.75;                 // metres from one car to the next
const VIEWS = {                   // name: [turn, height] in degrees
  Corner: [-34, 11], Front: [0, 7], Side: [-90, 5], Back: [-180, 8], Top: [-60, 62],
};

/* ---------- Renderer ---------- */
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (error) {
  // No 3D on this device: the page below still works
  $('wait').firstElementChild.textContent = 'This device can\'t show the 3D showroom. See the cars below.';
  $('wait').lastElementChild.remove();
  throw error;
}
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.setClearColor(0, 0);
stage.append(renderer.domElement);
const canvas = renderer.domElement;

const scene = new T.Scene();
const camera = new T.PerspectiveCamera(26, 1, 0.5, 90);
const main = new T.Color(B.colour);

/* ==================== Light: two rooms that only the paint can see ==================== */
function lightRoom(bright) {
  const s = new T.Scene();
  const panel = (w, h, x, y, z, power, tint = 0xffffff) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(tint).multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0.5, 0);
    s.add(m);
  };
  // walls that are lighter above than below: this gives the bodywork its horizon line
  const shell = new T.Mesh(new T.SphereGeometry(40, 32, 24), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: {
      low: { value: bright ? new T.Color(0.62, 0.60, 0.59) : main.clone().multiplyScalar(0.10) },
      line: { value: bright ? new T.Color(0.09, 0.085, 0.085) : new T.Color(0.012, 0.004, 0.005) },
      high: { value: bright ? new T.Color(0.6, 0.6, 0.62) : main.clone().multiplyScalar(0.55) },
    },
    vertexShader: 'varying vec3 p; void main() { p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 low, line, high; varying vec3 p; void main() { vec3 c = p.y < 0. ? mix(line, low, smoothstep(0., -.35, p.y)) : mix(line, high, smoothstep(.02, .55, p.y)); gl_FragColor = vec4(c, 1.); }',
  }));
  s.add(shell);
  if (bright) {
    panel(5, 16, 0, 9, 0, 5);
    panel(14, 2.4, -12, 5, 4, 5);
    panel(14, 2.4, 12, 5, -4, 4);
    panel(10, 2, 2, 5, 14, 4);
  } else {
    for (const x of [-7, -2.4, 2.4, 7]) panel(0.55, 22, x, 7.5, 2, 26);
    panel(16, 1.2, 0, 4.2, 15, 9);
    panel(12, 1.6, -15, 4, 3, 7);
    panel(12, 1.6, 15, 4, 3, 7);
  }
  const maker = new T.PMREMGenerator(renderer);
  const map = maker.fromScene(s, 0.012).texture;
  maker.dispose();
  return map;
}
const roomLight = lightRoom(false), studioLight = lightRoom(true);
scene.environment = roomLight;

/* ==================== The room ==================== */
const room = new T.Group();
scene.add(room);
const roomParts = []; // [material, full opacity]: they fade when one car opens
const fades = (m, o = 1) => { m.transparent = true; m.opacity = o; roomParts.push([m, o]); return m; };

const picture = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const css = (c, k) => '#' + c.clone().multiplyScalar(k).getHexString();

// back wall, brighter behind the cars
const wall = new T.Mesh(new T.PlaneGeometry(64, 20), fades(new T.MeshBasicMaterial({
  toneMapped: false,
  map: picture(512, 256, (g, w, h) => {
    g.fillStyle = css(main, 0.13);
    g.fillRect(0, 0, w, h);
    const r = g.createRadialGradient(w / 2, h * 0.80, 0, w / 2, h * 0.80, w * 0.42);
    r.addColorStop(0, css(main, 1.5));
    r.addColorStop(0.45, css(main, 0.72));
    r.addColorStop(1, css(main, 0.13));
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  }),
})));
wall.position.set(0, 9.96, -6);
wall.renderOrder = -3;
room.add(wall);

// the floor is a dark glass sheet over an upside-down copy of the cars
const floor = new T.Mesh(new T.PlaneGeometry(64, 40), fades(new T.MeshBasicMaterial({
  toneMapped: false, depthWrite: false,
  map: picture(512, 320, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.36, 0, w / 2, h * 0.36, w * 0.42);
    r.addColorStop(0, css(main, 0.36));
    r.addColorStop(1, css(main, 0.07));
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  }),
}), 0.80));
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, 14);
floor.renderOrder = 1;
room.add(floor);

// parking lines
const chalk = fades(new T.MeshBasicMaterial({ color: '#f4e9e6', toneMapped: false, depthWrite: false }), 0.85);
const stripe = (w, d, x, z) => {
  const m = new T.Mesh(new T.PlaneGeometry(w, d), chalk);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.004, z);
  m.renderOrder = 2;
  room.add(m);
};
const mid = (CARS.length - 1) / 2;
for (let i = 0; i <= CARS.length; i++) stripe(0.09, 5.6, (i - mid - 0.5) * GAP, 0);
stripe(CARS.length * GAP + 0.09, 0.09, 0, -2.8);

// the name on the wall, to the right so the headline stays clear
const sign = new T.Mesh(new T.PlaneGeometry(8, 2), fades(new T.MeshBasicMaterial({ toneMapped: false, depthWrite: false })));
sign.position.set(3.4, 3.9, -5.9);
sign.renderOrder = -2;
room.add(sign);
const drawSign = () => {
  sign.material.map = picture(1024, 256, (g, w, h) => {
    g.font = '700 150px Archivo, "Helvetica Neue", Arial, sans-serif';
    if ('fontStretch' in g) g.fontStretch = 'expanded';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff8f86';
    g.shadowBlur = 38;
    g.fillStyle = '#fff6f3';
    g.fillText(B.name, w / 2, h / 2);
    g.shadowBlur = 0;
    g.fillText(B.name, w / 2, h / 2);
  });
  sign.material.needsUpdate = true;
  dirty = true;
};

/* ==================== The cars ==================== */
const LOOK = { // roughness, metal, colour: how each material of a car behaves
  dark: [0.55, 0, '#0c0c0d'], trim: [0.38, 0.2, '#1b1c1e'], chrome: [0.10, 1, '#d8d9dc'], alloy: [0.22, 1, '#c6c8cc'], rubber: [0.82, 0, '#121213'],
  seat: [0.7, 0, '#4a3f38'], plate: [0.5, 0, '#e8e8e4'], red: [0.12, 0, '#8c0408'], amber: [0.25, 0, '#d9661a'],
};
function materials(hex) {
  const set = { paint: new T.MeshPhysicalMaterial({ color: hex, roughness: 0.36, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.03, vertexColors: true }) };
  for (const [name, [roughness, metalness, color]] of Object.entries(LOOK)) set[name] = new T.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true });
  set.red.emissive = new T.Color('#5a0003');
  set.light = new T.MeshBasicMaterial({ color: new T.Color(3, 3.1, 3.3) });
  set.glass = new T.MeshStandardMaterial({ color: '#08090a', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.70, depthWrite: false, envMapIntensity: 1.5 });
  set.cover = new T.MeshStandardMaterial({ color: '#dfe8f2', roughness: 0.03, transparent: true, opacity: 0.18, depthWrite: false });
  for (const m of Object.values(set)) m.userData.full = m.opacity;
  return set;
}

const cars = CARS.map((info, i) => {
  const group = new T.Group();
  group.position.x = (i - mid) * GAP;
  scene.add(group);
  return { info, i, group, x: group.position.x, mats: null, seen: 1, size: new T.Vector3(1.9, 1.5, 4.8) };
});

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const got = CARS.map(() => 0), SIZE = 1250000; // about how many bytes one car is
async function load(car) {
  const answer = await fetch(`cars/${car.info.model}.json`);
  if (!answer.ok) throw new Error(`${car.info.model}: ${answer.status}`);
  const reader = answer.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got[car.i] = Math.min(0.96, got[car.i] + value.length / SIZE);
    progress();
  }
  const { model, shadow } = JSON.parse(await new Blob(parts).text());
  const bytes = Uint8Array.from(atob(model), (c) => c.charCodeAt(0));
  const { scene: body } = await loader.parseAsync(bytes.buffer, '');
  const mats = materials(car.info.colours[car.info.colour ?? 0][1]);
  body.rotation.y = Math.PI; // nose towards the visitor
  body.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name;
    o.material = mats[name] ?? mats.dark;
    if (name === 'glass') o.renderOrder = 5;
    if (name === 'cover') o.renderOrder = 6;
  });
  new T.Box3().setFromObject(body).getSize(car.size);

  // its reflection in the floor
  const twin = body.clone();
  twin.traverse((o) => { if (o.isMesh) { if (o.material === mats.glass) o.material = mats.trim; if (o.material === mats.cover) o.visible = false; o.renderOrder = -1; } });
  car.twin = new T.Group();
  car.twin.add(twin);
  car.twin.scale.y = -1;

  // its shadow
  const image = new Image();
  image.src = `data:image/png;base64,${shadow}`;
  await image.decode();
  const map = new T.Texture(image);
  map.needsUpdate = true;
  car.shade = new T.Mesh(new T.PlaneGeometry(7, 3.6), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: map }, k: { value: 1 } },
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; uniform float k; varying vec2 u; void main() { gl_FragColor = vec4(0., 0., 0., pow(1. - texture2D(map, u).r, .85) * k); }',
  }));
  car.shade.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  car.shade.position.y = 0.006;
  car.shade.renderOrder = 3;

  car.box = new T.Mesh(new T.BoxGeometry(car.size.x, car.size.y * 2, car.size.z), new T.MeshBasicMaterial({ visible: false }));
  // twice as tall, so a tap on the reflection counts too
  car.box.userData.car = car;
  car.group.add(body, car.twin, car.shade, car.box);
  car.mats = mats; // from here on the car is drawn
  got[car.i] = 1;
  progress();
  dirty = true;
}
function progress() {
  const p = got.reduce((a, b) => a + b, 0) / got.length;
  $('wait').querySelector('b').style.width = p * 100 + '%';
  $('wait').classList.toggle('done', p >= 1);
}

/* ==================== Camera ==================== */
let W = 1, H = 1, small = false, dirty = true;
let mode = 'row', focus = -1, open = 0;   // focus -1: all cars in the picture
let mix = 0;                               // 0 = room, 1 = studio
const orbit = { turn: -34, up: 11, toTurn: -34, toUp: 11, speed: 0, idle: 0 };
const now = { x: 0, y: 1, wide: 15, tilt: 0 }; // what the row camera looks at, and how many metres fit across

function resize() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  small = W <= 720;
  sign.visible = !small; // no room beside the headline
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 2 : 1.75));
  renderer.setSize(W, H, false);
  if (small && focus < 0) focus = Math.round(mid);
  dirty = true;
  label();
}
new ResizeObserver(resize).observe(stage);

const smooth = (a, b, k, dt) => a + (b - a) * (calm ? 1 : 1 - Math.exp(-k * dt));
const ease = (t) => t * t * (3 - 2 * t);
const eyeA = new T.Vector3(), atA = new T.Vector3(), atB = new T.Vector3();

function aim(dt) {
  camera.aspect = W / H;

  // row camera
  const target = small ? { x: cars[focus].x, wide: 3.25 } : focus < 0 ? { x: 0, wide: Math.max(14.3, 8.6 * W / H) } : { x: cars[focus].x * 0.94, wide: 8.8 };
  now.x = smooth(now.x, target.x, 5, dt);
  now.wide = smooth(now.wide, target.wide, 4, dt);
  const fov = small ? 30 : 24;
  const reach = (wide) => wide / 2 / Math.tan(T.MathUtils.degToRad(fov) / 2) / camera.aspect;
  const far = reach(now.wide);
  eyeA.set(now.x, 1.75, far + 2.2);
  // keep the cars in the lower part of the picture, under the headline
  const tall = now.wide / camera.aspect;
  atA.set(now.x, small ? tall * 0.055 + 0.6 : tall * 0.17 + 0.35, 0);

  // one car: walk around it
  const car = cars[open], r = T.MathUtils.degToRad;
  orbit.turn = smooth(orbit.turn, orbit.toTurn, 7, dt);
  orbit.up = smooth(orbit.up, orbit.toUp, 7, dt);
  const length = car.size.z, around = small ? length * 1.18 : length * 1.95;
  const d = small ? reach(around) : Math.max(reach(around), length * 1.9);
  const mid_ = car.size.y * 0.46;
  atB.set(car.x, mid_, 0);

  const k = ease(mix);
  camera.fov = fov;
  // move on an arc round the car, never straight through it
  const turn = r(orbit.turn) * k, up = r(orbit.up);
  const flat = T.MathUtils.lerp(eyeA.z, Math.cos(up) * d, k);
  camera.position.set(
    T.MathUtils.lerp(eyeA.x, car.x, k) + Math.sin(turn) * flat,
    T.MathUtils.lerp(eyeA.y, mid_ + Math.sin(up) * d, k),
    Math.cos(turn) * flat,
  );
  camera.lookAt(atA.lerp(atB, k));
  // leave space for the panel: left on computers, below on phones
  const sx = small ? 0 : -(Math.min(W, 1240) * 0.15) * k, sy = small ? H * 0.245 * k : H * 0.02 * k;
  camera.setViewOffset(W, H, sx, sy, W, H);
  camera.updateProjectionMatrix();
}

/* ==================== One picture ==================== */
function draw() {
  const k = ease(mix), away = 1 - T.MathUtils.clamp(k * 1.9, 0, 1), light = T.MathUtils.clamp(k * 2 - 0.7, 0, 1);
  room.visible = light < 1;
  for (const [m, o] of roomParts) m.opacity = o * (1 - light);
  const bright = k > 0.55;
  scene.environment = bright ? studioLight : roomLight;
  scene.environmentIntensity = bright ? 0.55 + 0.45 * k : 1.05 - 0.45 * k;
  renderer.toneMappingExposure = bright ? 0.95 : 1.12;
  for (const car of cars) {
    if (!car.mats) continue;
    const seen = car.i === open ? 1 : away;
    car.group.visible = seen > 0.01;
    car.twin.visible = light < 0.5 && Math.abs(car.x - now.x) < now.wide * 0.8;
    if (seen !== car.seen) {
      car.seen = seen;
      for (const m of Object.values(car.mats)) {
        const see = m.userData.full < 1 || seen < 1;
        if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
        m.opacity = m.userData.full * seen;
      }
    }
    car.shade.material.uniforms.k.value = seen * (bright ? 0.72 : 1);
  }
  renderer.render(scene, camera);
}

let before = 0, onScreen = true;
new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(root);
function step(dt) {
  const goal = mode === 'car' ? 1 : 0;
  if (mix !== goal) mix = calm ? goal : T.MathUtils.clamp(mix + Math.sign(goal - mix) * dt / 1.15, 0, 1);
  if (mode === 'car' && !held) {
    orbit.toTurn += orbit.speed * dt;
    orbit.speed *= Math.exp(-3.2 * dt);
    orbit.idle += dt;
    if (orbit.idle > 5 && !calm) orbit.toTurn += 9 * dt * Math.min(1, orbit.idle - 5); // slowly turns by itself
  }
  const a = [now.x, now.wide, orbit.turn, orbit.up, mix].join();
  aim(dt);
  const moving = a !== [now.x, now.wide, orbit.turn, orbit.up, mix].join() || mix !== goal;
  if (moving || dirty) { dirty = false; draw(); placeTag(); }
}
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - before) / 1000);
  before = t;
  if (onScreen && !document.hidden && !paused) step(dt);
}
let paused = false;

/* ==================== Hands ==================== */
const ray = new T.Raycaster(), spot = new T.Vector2();
const under = (e) => {
  const b = canvas.getBoundingClientRect();
  spot.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
  ray.setFromCamera(spot, camera);
  return ray.intersectObjects(cars.filter((c) => c.box).map((c) => c.box))[0]?.object.userData.car;
};
let held = null, hot = null;
canvas.addEventListener('pointerdown', (e) => {
  if (held) return;
  held = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), far: 0 };
  orbit.speed = 0;
  if (mode === 'car') canvas.setPointerCapture(e.pointerId);
});
addEventListener('pointermove', (e) => {
  if (held?.id === e.pointerId) {
    const dx = e.clientX - held.lx, dy = e.clientY - held.ly, t = performance.now();
    held.far = Math.max(held.far, Math.hypot(e.clientX - held.x, e.clientY - held.y));
    if (mode === 'car') {
      const k = 250 / Math.min(W, 900);
      orbit.toTurn -= dx * k;
      orbit.toUp = T.MathUtils.clamp(orbit.toUp + dy * k * 0.7, 2, 72);
      orbit.speed = T.MathUtils.clamp((-dx * k * 1000) / Math.max(8, t - held.t) * 0.5, -220, 220);
      orbit.idle = 0;
      if (held.far > 6) press(null);
    }
    Object.assign(held, { lx: e.clientX, ly: e.clientY, t });
  } else if (mode === 'row' && !touch && e.target === canvas) {
    const car = under(e);
    canvas.style.cursor = car ? 'pointer' : '';
    if (car !== hot) { hot = car; dirty = true; }
  }
});
addEventListener('pointerup', (e) => {
  if (held?.id !== e.pointerId) return;
  const h = held;
  held = null;
  if (performance.now() - h.t > 90) orbit.speed = 0;
  if (mode !== 'row') return;
  const dx = e.clientX - h.x;
  if (h.far < 9) { const car = under(e); if (car) show(car.i); }
  else if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(e.clientY - h.y)) move(dx < 0 ? 1 : -1);
});
addEventListener('pointercancel', () => (held = null));

function placeTag() {
  const on = mode === 'row' && hot?.mats && !touch;
  tag.classList.toggle('on', !!on);
  if (!on) return;
  tag.textContent = `${hot.info.name}, see it in 3D`;
  const p = new T.Vector3(hot.x, hot.size.y + 0.22, 0).project(camera);
  tag.style.transform = `translate(${Math.round((p.x + 1) / 2 * W - tag.offsetWidth / 2)}px, ${Math.round((1 - p.y) / 2 * H - 40)}px)`;
}

/* ==================== Buttons ==================== */
const naira = (n) => '₦' + n.toLocaleString('en-NG');
function label() {
  const c = focus < 0 ? null : cars[focus].info, [a, b] = $('open').children;
  a.textContent = c ? c.name : 'Choose a car';
  b.textContent = c ? `${naira(c.price)} a day, see it in 3D` : `from ${naira(Math.min(...CARS.map((x) => x.price)))} a day`;
}
function move(by) {
  focus = focus < 0 ? (by > 0 ? 0 : CARS.length - 1) : (focus + by + CARS.length) % CARS.length;
  hot = null;
  dirty = true;
  label();
}
function press(name) {
  for (const b of $('views').children) b.setAttribute('aria-pressed', b.textContent === name);
}
function look(name, jump) {
  const [turn, up] = VIEWS[name];
  // turn the short way round
  orbit.toTurn = jump ? turn : orbit.toTurn + ((((turn - orbit.toTurn) % 360) + 540) % 360) - 180;
  orbit.toUp = up;
  if (jump) { orbit.turn = turn + 34; orbit.up = 6; }
  orbit.speed = orbit.idle = 0;
  press(name);
}
function show(i) {
  if (!cars[i].mats) return;
  scrollTo({ top: 0, behavior: 'instant' });
  open = focus = i;
  mode = root.dataset.mode = 'car';
  document.body.classList.add('locked');
  hot = null;
  look('Corner', true);
  window.showCar(i);
  label();
  $('back').focus({ preventScroll: true });
}
function hide() {
  if (mode === 'row') return;
  mode = root.dataset.mode = 'row';
  const whole = Math.round(orbit.turn / 360) * 360; // forget full turns, so the way back is short
  orbit.turn -= whole;
  orbit.toTurn = orbit.turn;
  document.body.classList.remove('locked');
  dirty = true;
}
for (const name of Object.keys(VIEWS)) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
  b.onclick = () => look(name);
  $('views').append(b);
}
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('open').onclick = () => (focus < 0 ? move(1) : show(focus));
$('back').onclick = () => { hide(); $('open').focus({ preventScroll: true }); };
addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || !onScreen) return;
  if (e.key === 'Escape') hide();
  const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (by && mode === 'row') move(by);
  if (by && mode === 'car') { orbit.toTurn += by * 20; orbit.idle = 0; press(null); }
});

/* page.js uses these */
window.showroom = {
  open: show,
  close: hide,
  paint(i, hex) {
    const from = cars[i].mats.paint.color, a = from.clone(), b = new T.Color(hex), start = performance.now();
    const turn = () => {
      const k = calm ? 1 : Math.min(1, (performance.now() - start) / 450);
      from.lerpColors(a, b, ease(k));
      dirty = true;
      if (k < 1) requestAnimationFrame(turn);
    };
    turn();
  },
  /* for testing: stop the clock and move it by hand */
  test: { pause: () => (paused = true), step, cars, now, orbit, get mode() { return mode; }, get open() { return open; }, get focus() { return focus; } },
};

/* ==================== Start ==================== */
resize();
stage.classList.add('live');
drawSign();
document.fonts?.load('700 150px Archivo').then(drawSign, () => {});
requestAnimationFrame(loop);
Promise.allSettled(cars.map(load)).then((all) => {
  const bad = all.filter((r) => r.status === 'rejected');
  bad.forEach((r) => console.error(r.reason));
  if (!bad.length) return;
  $('wait').classList.remove('done');
  $('wait').firstElementChild.textContent = 'Some cars did not load. Refresh to try again.';
  $('wait').lastElementChild.remove();
});
