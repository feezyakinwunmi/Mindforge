const begin = () => {
  const $ = id => document.getElementById(id);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ====================================================================
     1. THE PUZZLES
     Every game is made from one number, the "seed", so codes change each
     time you play but stay the same when a saved game is opened again.
     ==================================================================== */

  const WORDS = ['MANGO', 'RIVER', 'TIGER', 'SPICE', 'CLOUD', 'LAGOS', 'BREAD', 'STORM', 'EAGLE', 'NIGHT', 'OCEAN', 'FLAME', 'HONEY', 'DRUMS', 'PEARL', 'CANOE', 'MUSIC', 'CORAL'];
  const LOADS = [['Lamps', 60], ['Fan', 75], ['Sockets', 250], ['Water pump', 370], ['Cold room', 750], ['Air conditioner', 900]];
  const TINTS = { red: '#c62d1f', green: '#2c8a4d', blue: '#2a56b8', white: '#f1efe8', yellow: '#e0a80e' };

  const makePuzzle = (seed, level) => {
    let s = seed % 2147483647 || 1;
    const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) rnd();
    const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
    const mix = list => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l; };

    const p = { seed };

    // Office door: four things each hold a digit, the ceiling gives the order
    p.digit = { scale: int(2, 9), hand: int(3, 9), wifi: int(2, 9), fan: [1, 2, 3, 4, 5, 6, 7, 9][int(0, 7)] };
    p.order = mix(['scale', 'hand', 'wifi', 'fan']);
    p.door = p.order.map(k => p.digit[k]).join('');

    // Second door: five glowing footsteps across the courtyard
    const go = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
    do {
      let x = 0, z = 0;
      p.steps = [];
      while (p.steps.length < (level === 'easy' ? 3 : 5)) {
        const d = 'UDLR'[int(0, 3)], last = p.steps[p.steps.length - 1];
        const nx = x + go[d][0], nz = z + go[d][1];
        if (nx < 0 || nx > 2 || nz < -3 || nz > 0 || (last && 'UDLR'.indexOf(last) === ('UDLR'.indexOf(d) ^ 1))) continue;
        x = nx; z = nz; p.steps.push(d);
      }
    } while (new Set(p.steps).size < (level === 'easy' ? 2 : 3));

    // Inverter: which breakers add up to the target?
    const sums = {};
    for (let m = 1; m < 64; m++) { const t = LOADS.reduce((a, l, i) => a + (m >> i & 1) * l[1], 0); (sums[t] = sums[t] || []).push(m); }
    const good = Object.keys(sums).filter(t => sums[t].length === 1 && sums[t][0] >> 4 & 1 && [3, 4].includes(LOADS.filter((l, i) => sums[t][0] >> i & 1).length));
    p.load = +good[int(0, good.length - 1)];
    p.breakers = sums[p.load][0];

    // The clock stopped at the radio frequency; the radio beeps a temperature
    const h = int(9, 10), m = h === 9 ? int(11, 58) : int(1, 58);
    p.clock = [h, m];
    p.station = (h * 100 + m) / 10;
    p.cold = int(1, 2) * 10 + int(1, 9);

    // Cabinet: count the marbles in the jars whose colours match the dials
    p.jars = Object.fromEntries(Object.keys(TINTS).map(c => [c, int(4, 9)]));
    p.dials = mix(['red', 'blue', 'yellow', 'green', 'white']).slice(0, 3);
    p.cabinet = p.dials.map(c => p.jars[c]).join('');

    // Frosted letters: the punched card fits four ways, only one is right
    const turn = c => [c[1], 5 - c[0]], id = c => c[0] * 6 + c[1];
    for (;;) {
      const holes = mix([...Array(36).keys()]).slice(0, 5).map(i => [Math.floor(i / 6), i % 6]);
      const all = [holes];
      for (let k = 1; k < 4; k++) all.push(all[k - 1].map(turn));
      if (new Set(all.flat().map(id)).size === 20) { p.holes = all.map(l => l.map(id).sort((a, b) => a - b)); break; }
    }
    const words = mix(WORDS).slice(0, 4);
    p.turnTo = int(0, 3);
    p.word = words[p.turnTo];
    p.letters = Array.from({ length: 36 }, () => 'ABCDEFGHIKLMNOPRSTUVWY'[int(0, 21)]);
    p.holes.forEach((l, k) => l.forEach((c, i) => { p.letters[c] = words[k][i]; }));

    // Number plate, read backwards on the store lock
    do p.plate = `${int(1, 9)}${int(0, 9)}${int(1, 9)}`; while (new Set(p.plate).size < 3);
    p.store = [...p.plate].reverse().join('');
    return p;
  };


  /* ====================================================================
     2. SAVED GAME
     ==================================================================== */

  const KEY = 'night-shift-escape';
  const fresh = () => ({ seed: 1 + Math.floor(Math.random() * 2e9), time: 0, extra: 0, hints: {}, bag: [], got: [], did: {}, at: [-1.95, 1.75], look: [0.3, -0.12], torch: 'on', lamps: true, on: 0, dial: 0, done: false, level: 'normal', scares: true, book: [], deaths: 0, rival: null });

  let game = fresh(), puzzle = makePuzzle(game.seed, game.level), playing = false, saved = null;
  const store = (() => { try { return localStorage; } catch (e) { return null; } })();
    /* The checkpoint is the last clue you found. While a trap is running, the
     saved game stays at the checkpoint, so reloading is no way to cheat. */
  let trap = null, check = null;
  const setCheck = () => { if (!trap) check = JSON.stringify(game); };
  const easy = () => game.level === 'easy', hard = () => game.level === 'hard';
  const deadly = () => game.scares && !easy();
  const save = () => { try { store.setItem(KEY, trap && check ? check : JSON.stringify(game)); } catch (e) { /* private window */ } };
  try { saved = JSON.parse(store.getItem(KEY)); } catch (e) { saved = null; }


  /* ====================================================================
     3. RENDERER AND SHARED LIGHT SWITCHES
     ==================================================================== */

  THREE.ColorManagement.legacyMode = false;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
  catch (error) { $('wait').textContent = 'This browser could not start 3D graphics.'; throw error; }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;
  $('stage').append(renderer.domElement);

  const canvas = renderer.domElement, scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 220);
  scene.add(camera);

  const loader = new THREE.TextureLoader();
  const picture = (name, colour = true) => {
    const t = loader.load(PICTURES[name]);
    if (colour) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  };
  const tiles = {};
  const surface = n => tiles[n] || (tiles[n] = Object.assign(picture(n), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }));

  const ZONES = ['office', 'yard', 'second', 'cold', 'store'];
  const MAPS = { in: 'office', out: 'yard', low: 'yard', s: 'second', c: 'cold', r: 'store' };
  const lightMaps = {};
  for (const n in MAPS) { if (!PICTURES['lm_' + n]) continue; lightMaps[n] = picture('lm_' + n, false); lightMaps[n].anisotropy = 2; }

  /* How bright the baked lamps are in every room */
  const glow = Object.fromEntries(ZONES.map(z => [z, { value: new THREE.Color(1, 1, 1) }]));

  /* The torch: a real moving light, on top of the baked light */
  const torch = new THREE.SpotLight('#fff1d8', 0, 15, 0.47, 0.75, 1.3);
  torch.position.set(0.12, -0.14, 0.05);
  torch.target.position.set(0, -0.05, -3);
  camera.add(torch, torch.target);

  /* Reflections */
  const pmrem = new THREE.PMREMGenerator(renderer), around = {};
  const loadAround = name => new Promise(done => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, f = new Float32Array(d.length);
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        const a = (y * c.width + x) * 4, b = ((c.height - 1 - y) * c.width + x) * 4;
        for (let k = 0; k < 3; k++) f[b + k] = (d[a + k] / 255) ** 2 * 8;
        f[b + 3] = 1;
      }
      const t = new THREE.DataTexture(f, c.width, c.height, THREE.RGBAFormat, THREE.FloatType);
      t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
      around[name] = pmrem.fromEquirectangular(t).texture; t.dispose(); done();
    };
    img.onerror = done;
    img.src = PICTURES['env' + name];
  });

  /* A material whose light comes from a light map, from the shape's own
     points ("shape"), or is one steady level ("flat", for things added here) */
  const bakedLight = (m, light, zone, level = 0.3) => {
    m.onBeforeCompile = s => {
      s.uniforms.glow = glow[zone];
      s.uniforms.lightPicture = { value: lightMaps[light] || null };
      s.uniforms.level = { value: level };
      const give = light === 'shape' ? 'attribute vec4 aLight; varying vec3 vL;' : light === 'flat' ? '' : 'attribute vec2 aLight; varying vec2 vL;';
      const take = light === 'shape' ? 'varying vec3 vL;' : light === 'flat' ? 'uniform float level;' : 'varying vec2 vL; uniform sampler2D lightPicture;';
      const read = light === 'shape' ? 'vL' : light === 'flat' ? 'vec3(level)' : 'texture2D(lightPicture, vL).rgb';
      s.vertexShader = give + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (light === 'shape' ? 'vL = aLight.rgb;' : light === 'flat' ? '' : 'vL = aLight;'));
      s.fragmentShader = 'uniform vec3 glow;' + take + '\n' + s.fragmentShader.replace('#include <lights_fragment_maps>', `
        #include <lights_fragment_maps>
        vec3 baked = ${read};
        baked = (pow(baked * baked * 2.0, vec3(0.86)) + 0.004) * glow;
        irradiance += baked * PI;
        iblIrradiance = vec3(0.0);
        radiance *= clamp(dot(baked, vec3(0.6)) + 0.012, 0.0, 1.0);`);
    };
    m.customProgramCacheKey = () => (light === 'shape' || light === 'flat' ? light : 'map');
    return m;
  };

  const made = {}, lampGlow = [];
  const material = (name, light, zone) => {
    const key = name + light + zone;
    if (made[key]) return made[key];
    const q = SCENE.mats[name];
    const m = made[key] = new THREE.MeshStandardMaterial({ roughness: q.rough, metalness: q.metal, side: THREE.DoubleSide, envMap: around[zone === 'yard' || zone === 'store' ? 'out' : 'in'] });
    m.color.setRGB(...q.col);
    if (q.tex) m.map = surface(q.tex);
    if (q.tex && q.bump) { m.bumpMap = m.map; m.bumpScale = q.bump; }
    if (q.alpha) { m.transparent = true; m.opacity = q.alpha; m.depthWrite = false; }
    if (q.emit) { m.emissive.copy(m.color); m.emissiveIntensity = q.emit; lampGlow.push([m, zone, q.emit]); }
    if (name === 'carlight' || name === 'cartail') { m.emissive.copy(m.color); m.emissiveIntensity = 0; }
    return bakedLight(m, light, zone);
  };


  /* ====================================================================
     4. THE BUILDING
     ==================================================================== */

  const LOW = -0.62, HALF = 1.35, FRONT = 3.03, COLD = -1.17;
  const [X0, X1, Z0, Z1] = SCENE.room;
  const S0 = 1.435, S1 = 3.705;
  const zone = Object.fromEntries(ZONES.map(z => [z, new THREE.Group()]));
  const always = new THREE.Group();                 // doors are seen from both sides
  Object.values(zone).forEach(g => scene.add(g));
  scene.add(always);

  const node = {}, doors = {};
  const ROOM_OF = n => n.zone || (n.inside ? 'office' : 'yard');

  const buildScene = () => {
    const raw = fflate.unzlibSync(SHAPES).buffer;

    const holders = SCENE.nodes.map(n => {
      const h = new THREE.Group();
      h.position.set(...n.p);
      h.rotation.y = n.ry;
      h.userData.name = n.name;
      node[n.name] = h;
      if (n.kind === 'door') {
        doors[n.name] = { h, shut: n.ry, wide: n.open, open: false };
        always.add(h);
      } else if (n.kind !== 'spin') zone[ROOM_OF(n)].add(h);
      return h;
    });

    SCENE.nodes.forEach((n, i) => {
      if (n.kind !== 'spin') return;
      const tilt = new THREE.Group();
      tilt.position.set(...n.hub[0]);
      tilt.rotation.x = n.hub[1];
      holders[i].position.set(0, 0, 0);
      holders[i].rotation.set(0, 0, 0);
      tilt.add(holders[i]);
      node[n.parent].add(tilt);
      node.hub = tilt;
    });

    for (const p of SCENE.parts) {
      const g = new THREE.BufferGeometry();
      const u16 = new THREE.InterleavedBuffer(new Uint16Array(raw, p.v, p.n * 10), 10);
      const u8 = new THREE.InterleavedBuffer(new Uint8Array(raw, p.v, p.n * 20), 20);
      const i8 = new Int8Array(raw, p.v, p.n * 20);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(u16, 3, 0, true));
      g.setAttribute('aLight', p.panel ? new THREE.InterleavedBufferAttribute(u16, 2, 8, true) : new THREE.InterleavedBufferAttribute(u8, 4, 16, true));
      g.setIndex(new THREE.BufferAttribute(new (p.w ? Uint32Array : Uint16Array)(raw, p.i, p.c), 1));

      // Texture positions and directions are unpacked here
      const uv = new Float32Array(p.n * 2), nn = new Float32Array(p.n * 3);
      for (let i = 0; i < p.n; i++) {
        uv[i * 2] = p.ul[0] + u16.array[i * 10 + 6] / 65535 * p.ux[0];
        uv[i * 2 + 1] = p.ul[1] + u16.array[i * 10 + 7] / 65535 * p.ux[1];
        const a = i8[i * 20 + 8] * p.ex[0], b = i8[i * 20 + 9] * p.ex[1], c = i8[i * 20 + 10] * p.ex[2], l = Math.hypot(a, b, c) || 1;
        nn[i * 3] = a / l; nn[i * 3 + 1] = b / l; nn[i * 3 + 2] = c / l;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      g.boundingSphere = new THREE.Sphere(V(0.5, 0.5, 0.5), 0.9);

      const n = p.panel ? null : SCENE.nodes[p.node];
      const room = p.panel ? MAPS[p.a] : ROOM_OF(n);
      const m = new THREE.Mesh(g, material(p.m, p.panel ? p.a : 'shape', room));
      m.position.set(...p.lo);
      m.scale.set(...p.ex);
      if (SCENE.mats[p.m].alpha) m.renderOrder = 3;
      if (p.panel) {
        m.userData.floor = /^(tiles|ifloor|sfl|cfl|rfl|platt|storet|slab\d|grass)$/.test(p.panel);
        zone[room].add(m);
      } else holders[p.node].add(m);
    }
    for (const k in node) node[k].traverse(o => { if (!o.userData.act) o.userData.act = k; });
  };


  /* ====================================================================
     5. CLUES DRAWN FOR THIS GAME
     ==================================================================== */

  const clues = new THREE.Group();        // holds everything that depends on the seed
  let uvMarks = [], inverterScreen, fanWhole, fanParts, clockHands, routerLight, radioLight;

  const draw = (w, h, fn) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  };

  const plain = (room, color, o = {}, level = 0.42) => bakedLight(new THREE.MeshStandardMaterial({ color, roughness: 0.6, side: THREE.DoubleSide, ...o }), 'flat', room, level);

  const put = (room, geometry, mat, [x, y, z], [rx, ry, rz] = [0, 0, 0], act) => {
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    if (act) m.userData.act = act;
    m.userData.made = true;
    zone[room].add(m);
    return m;
  };

  /* Invisible box that makes a small detail easy to tap */
  const tapBox = (room, w, h, d, at, act) => {
    const m = put(room, new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), at, [0, 0, 0], act);
    return m;
  };

  /* Ink that only shows under the ultraviolet torch, and only in the dark */
  const uvLight = { eye: { value: V(0, 0, 0) }, dir: { value: V(0, 0, -1) }, on: { value: 0 } };
  const ink = (map, room) => {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { map: { value: map }, eye: uvLight.eye, dir: uvLight.dir, on: uvLight.on, dark: { value: 1 } },
      vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D map; uniform vec3 eye, dir; uniform float on, dark;
        void main(){ vec3 d = w - eye; float l = length(d);
          float cone = smoothstep(0.86, 0.96, dot(d / l, dir)) * smoothstep(6.0, 1.2, l);
          gl_FragColor = vec4(vec3(0.25, 1.0, 0.72) * texture2D(map, u).a * cone * on * dark * 1.5, 1.0); }`
    });
    uvMarks.push([m, room]);
    return m;
  };

  /* Simple line pictures of the four things that hold a digit */
  const icon = (g, k, x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 0.09; g.lineCap = g.lineJoin = 'round';
    const line = pts => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
    const arc = (cx, cy, r, a = 0, b = 7) => { g.beginPath(); g.arc(cx, cy, r, a, b); g.stroke(); };
    if (k === 'scale') { line([[-0.75, -0.62], [0.75, -0.62]]); line([[0, -0.62], [0, -0.42]]); line([[-0.42, -0.42], [0.42, -0.42], [0.62, 0.75], [-0.62, 0.75], [-0.42, -0.42]]); arc(0, 0.18, 0.31); line([[0, 0.18], [0.14, 0]]); }
    if (k === 'hand') { line([[-0.42, 0.75], [-0.48, 0.2], [-0.72, -0.12], [-0.55, -0.25], [-0.32, 0.02], [-0.36, -0.62], [-0.18, -0.64], [-0.12, -0.1], [-0.06, -0.78], [0.12, -0.78], [0.14, -0.1], [0.26, -0.66], [0.42, -0.6], [0.36, 0], [0.5, -0.36], [0.64, -0.3], [0.5, 0.35], [0.36, 0.75], [-0.42, 0.75]]); }
    if (k === 'wifi') { [0.3, 0.6, 0.9].forEach(r => arc(0, 0.5, r, -2.35, -0.79)); g.beginPath(); g.arc(0, 0.5, 0.09, 0, 7); g.fill(); }
    if (k === 'fan') { arc(0, -0.15, 0.62); for (let i = 0; i < 3; i++) { g.save(); g.translate(0, -0.15); g.rotate(i * 2.094); g.beginPath(); g.ellipse(0.12, -0.32, 0.15, 0.25, 0.4, 0, 7); g.stroke(); g.restore(); } line([[0, 0.47], [0, 0.85]]); line([[-0.3, 0.85], [0.3, 0.85]]); }
    g.restore();
  };

  const paper = (g, w, h, tone = '#e9e4d6') => { g.fillStyle = tone; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2320'; };
  const MORSE = ['-----', '.----', '..---', '...--', '....-', '.....', '-....', '--...', '---..', '----.'];

  const noticeText = [
    ['NIGHT SHIFT RULES', '1. Whoever keeps stealing from the', '    AC remote: stop it.', '2. Shake out your boots first.', '    Last week it was a scorpion.', '3. Pick up what you spill. Things', '    get lost under flour sacks.', '4. When the lamps sleep, look up.', '5. He still does his rounds. Dark and', '    still, and he walks past you.'],
    ['DOOR CODE', 'It changes every night, so do not', 'write it down.', '', 'Four things in this room know one', 'number each. They will not tell you', 'who speaks first.', '', 'P.S. The fan only talks when it runs.']
  ];
  const loadText = ['LOAD SHEET', ...LOADS.map(l => `${l[0]}: ${l[1]} W`), '', 'Labels fell off the breakers.', 'Same order, left to right,', 'biggest load first.'];

  const sheet = lines => (g, w, h) => {
    paper(g, w, h);
    lines.forEach((t, i) => { g.font = `${i ? 600 : 800} ${i ? 25 : 34}px Overpass, Arial, sans-serif`; g.fillText(t, 34, 66 + i * 46); });
  };

  const drawClues = () => {
    scene.traverse(o => { if (o.userData.made) clues.userData.old = (clues.userData.old || []).concat(o); });
    (clues.userData.old || []).forEach(o => o.parent && o.parent.remove(o));
    clues.userData.old = [];
    uvMarks = [];
    const P = puzzle, flat = (w, h) => new THREE.PlaneGeometry(w, h);

    /* ---- office ---- */
    noticeText.forEach((t, i) => put('office', flat(0.21, 0.297), plain('office', '#fff', { map: draw(512, 724, sheet(t)) }), [X0 + 0.016, 1.6, 0.11 - i * 0.22], [0, Math.PI / 2, 0], 'Notices'));
    tapBox('office', 0.1, 0.2, 0.26, [X1 - 0.03, 1.48, 0.1], 'switch');

    put('office', flat(2.0, 0.5), ink(draw(1024, 256, g => {
      g.strokeStyle = g.fillStyle = '#fff';
      P.order.forEach((k, i) => icon(g, k, 140 + i * 248, 128, 80));
      g.lineWidth = 6; g.setLineDash([16, 12]); g.beginPath(); g.arc(140, 128, 116, 0, 7); g.stroke();      // who speaks first
    }), 'office'), [-2.5, 2.374, 0.3], [Math.PI / 2, 0, -Math.PI / 2], 'ceiling');

    // Glowing fingerprints on the handwashing poster
    put('office', flat(1.0, 0.27), ink(draw(1024, 276, g => {
      g.strokeStyle = '#fff'; g.lineWidth = 3;
      for (let i = 0; i < P.digit.hand; i++) {
        const x = 70 + i * 890 / 8 + Math.sin(i * 9) * 16, y = 138 + Math.sin(i * 5 + 1) * 62;
        for (let r = 5; r < 30; r += 6) { g.beginPath(); g.ellipse(x, y, r * 0.75, r, Math.sin(i * 4) * 0.5, 0.5, 5.9); g.stroke(); }
      }
    }), 'office'), [X0 + 0.022, 1.62, -0.75], [0, Math.PI / 2, 0], 'Handwashing poster');

    // Fan: each blade carries a slice of the number, the full number shows at speed
    const digitMap = draw(256, 256, g => { g.fillStyle = '#ff8a24'; g.font = '800 225px Overpass, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P.digit.fan, 128, 142); });
    const slice = (a, l) => new THREE.CircleGeometry(0.17, 40, a, l);
    const paintMat = o => plain('office', '#fff', { map: digitMap, transparent: true, opacity: o, depthWrite: false }, 0.62);
    // Fast blades melt into a grey blur, and the number stands still on it
    fanWhole = new THREE.Group();
    const blur = new THREE.Mesh(new THREE.CircleGeometry(0.198, 48), plain('office', '#17171a', { transparent: true, opacity: 0.8, depthWrite: false }, 0.5));
    const number = new THREE.Mesh(slice(0, 7), paintMat(0.95));
    number.position.z = 0.012;
    fanWhole.add(blur, number);
    fanWhole.position.z = 0.02;
    fanParts = new THREE.Group();
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(slice(1.1 + i * 2.094, 0.5), paintMat(0.95)); m.position.z = 0.02; m.rotation.z = i * 1.3; fanParts.add(m); }
    [fanWhole, fanParts].forEach(o => { o.traverse(q => { q.userData.act = 'Standing fan'; q.renderOrder = q === number ? 3 : 2; }); o.userData.made = true; });
    node.hub.add(fanWhole);
    node.fanblades.add(fanParts);

    // Router light, on the desk
    routerLight = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 10, 8), new THREE.MeshBasicMaterial({ color: '#39ff7a' }));
    routerLight.position.set(0.27, 0.8, 0.02);
    routerLight.userData = { made: true, act: 'Desk' };
    node.Desk.add(routerLight);

    /* ---- courtyard ---- */
    tapBox('yard', 0.42, 0.5, 0.2, [-0.82, 1.76, COLD + 0.1], 'coldbox');
    const shoe = draw(128, 256, g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(64, 82, 34, 58, 0.06, 0, 7); g.fill(); g.beginPath(); g.ellipse(62, 206, 25, 36, 0, 0, 7); g.fill(); g.clearRect(0, 150, 128, 12); });
    const ring = draw(128, 128, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); });
    const way = { U: [0, -1, 0], D: [0, 1, Math.PI], L: [-1, 0, Math.PI / 2], R: [1, 0, -Math.PI / 2] };
    let fx = -0.72, fz = 2.05;
    put('yard', flat(0.34, 0.34), ink(ring, 'yard'), [fx, 0.02, fz], [-Math.PI / 2, 0, 0], 'floor');
    P.steps.forEach(d => {
      const [dx, dz, a] = way[d];
      for (const side of [-1, 1]) {
        const ox = dz ? side * 0.065 : 0, oz = dx ? side * 0.065 : 0, f = side * 0.07;
        put('yard', flat(0.1, 0.24), ink(shoe, 'yard'), [fx + dx * (0.36 + f) + ox, 0.02, fz + dz * (0.36 + f) + oz], [-Math.PI / 2, 0, a], 'floor');
      }
      fx += dx * 0.72; fz += dz * 0.86;
    });

    /* ---- second room ---- */
    put('second', flat(0.42, 0.594), plain('second', '#fff', { map: draw(512, 724, (g, w, h) => {
      paper(g, w, h, '#d9d2bd');
      g.font = '800 42px Overpass, Arial'; g.fillText('SIGNALS', 40, 72);
      MORSE.forEach((m, i) => {
        g.font = '800 40px Overpass, Arial'; g.fillText(i, 50, 146 + i * 57);
        [...m].forEach((c, j) => { g.beginPath(); if (c === '.') g.arc(150 + j * 68, 132 + i * 57, 9, 0, 7); else g.rect(126 + j * 68, 125 + i * 57, 48, 14); g.fill(); });
      });
    }) }), [S0 + 0.008, 1.5, 0.55], [0, Math.PI / 2, 0], 'morse');
    put('second', flat(0.3, 0.424), plain('second', '#fff', { map: draw(512, 724, sheet(loadText)) }), [S1 - 0.008, 1.5, 1.95], [0, -Math.PI / 2, 0], 'loads');

    clockHands = new THREE.Group();
    const hand = (w, l, a) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.004).translate(0, l / 2 - 0.015, 0), plain('second', '#111')); m.rotation.z = -a; return m; };
    clockHands.add(hand(0.011, 0.085, (P.clock[0] % 12 + P.clock[1] / 60) * Math.PI / 6), hand(0.007, 0.125, P.clock[1] * Math.PI / 30));
    clockHands.position.set(0, 0, 0.03);
    clockHands.traverse(o => { o.userData = { made: true, act: 'Wall clock' }; });
    node['Wall clock'].add(clockHands);

    Object.keys(TINTS).forEach((c, i) => {
      const x = 2.70 + 0.52 - i * 0.26, y = 0.755 + (i % 2) * 0.5, z = Z1 - 0.2;
      put('second', new THREE.CylinderGeometry(0.075, 0.07, 0.2, 24, 1, true), plain('second', '#dfeef2', { transparent: true, opacity: 0.22, roughness: 0.08, depthWrite: false }), [x, y + 0.1, z], [0, 0, 0], 'Jar shelf').renderOrder = 4;
      put('second', new THREE.CylinderGeometry(0.078, 0.078, 0.022, 24), plain('second', '#6f7376', { metalness: 0.6, roughness: 0.4 }), [x, y + 0.21, z], [0, 0, 0], 'Jar shelf');
      for (let k = 0; k < P.jars[c]; k++) put('second', new THREE.SphereGeometry(0.023, 16, 12), plain('second', TINTS[c], { roughness: 0.15 }), [x + Math.cos(k * 2.4) * 0.042, y + 0.025 + Math.floor(k / 4) * 0.042, z + Math.sin(k * 2.4) * 0.042], [0, 0, 0], 'Jar shelf');
    });

    P.dials.forEach((c, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), plain('second', TINTS[c]));
      m.position.set(-0.045 + i * 0.045, 1.10, 0.45);
      m.userData = { made: true, act: 'Cabinet' };
      node.Cabinet.add(m);
    });

    inverterScreen = new THREE.Mesh(flat(0.15, 0.062), new THREE.MeshBasicMaterial({ toneMapped: false }));
    inverterScreen.position.set(0, 1.68, 0.1665);
    inverterScreen.userData = { made: true, act: 'Inverter' };
    node.Inverter.add(inverterScreen);
    radioLight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: '#300' }));
    radioLight.position.set(0.085, 0.1, 0.06);
    radioLight.userData = { made: true, act: 'Radio' };
    node.Radio.add(radioLight);

    /* ---- cold room: letters under the frost ---- */
    put('cold', flat(0.72, 0.72), plain('cold', '#fff', { roughness: 0.25, map: draw(512, 512, (g, w) => {
      const s = g.createLinearGradient(0, 0, w, w); s.addColorStop(0, '#a9c8d8'); s.addColorStop(0.5, '#d8e8ef'); s.addColorStop(1, '#9dbccc'); g.fillStyle = s; g.fillRect(0, 0, w, w);
      if (!game.did.wiped) { for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${0.08 + (i % 7) * 0.05})`; g.beginPath(); g.arc((i * 137.5) % w, (i * 71.3 + i * i * 0.013) % w, 3 + i % 13, 0, 7); g.fill(); } return; }
      g.fillStyle = '#1c4055'; g.font = '800 46px Overpass, Arial'; g.textAlign = 'center';
      P.letters.forEach((l, i) => g.fillText(l, 81 + (i % 6) * 70, 98 + Math.floor(i / 6) * 70));
    }) }, 0.6), [0, 1.32, -2.925], [0, 0, 0], 'frost');

    /* ---- outside ---- */
    const plate = draw(512, 128, g => { g.fillStyle = '#f5f3ea'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#1b3a7a'; g.lineWidth = 8; g.strokeRect(7, 7, 498, 114); g.fillStyle = '#1b3a7a'; g.font = '800 80px Overpass, Arial'; g.textAlign = 'center'; g.fillText(`NGT ${P.plate}`, 256, 96); });
    const pm = new THREE.Mesh(flat(0.41, 0.1), plain('yard', '#fff', { map: plate }, 0.4));
    pm.position.set(-2.18, 0.655, 0);
    pm.rotation.y = -Math.PI / 2;
    pm.userData = { made: true, act: 'plate' };
    node.Car.add(pm);

    /* ---- red store: twelve keys on hooks ---- */
    for (let i = 0; i < 12; i++) {
      if (game.did.carKey && i + 1 === P.digit.scale) continue;
      const x = 6.62 - 0.33 + (i % 4) * 0.22, y = 1.40 - Math.floor(i / 4) * 0.22, z = -4.015, act = 'key' + (i + 1);
      put('store', new THREE.TorusGeometry(0.018, 0.004, 8, 20), plain('store', '#a9adb0', { metalness: 0.7, roughness: 0.3 }, 0.3), [x, y + 0.03, z], [0, 0, 0], act);
      put('store', new THREE.BoxGeometry(0.012, 0.075, 0.005), plain('store', '#a9adb0', { metalness: 0.7, roughness: 0.3 }, 0.3), [x - 0.012, y - 0.025, z], [0, 0, 0.1], act);
      put('store', flat(0.05, 0.062), plain('store', '#fff', { map: draw(64, 80, g => { g.fillStyle = ['#d9b13b', '#e8e2d2', '#c96a4a'][i % 3]; g.fillRect(0, 0, 64, 80); g.fillStyle = '#231512'; g.font = '800 48px Overpass, Arial'; g.textAlign = 'center'; g.fillText(i + 1, 32, 60); }) }, 0.35), [x + 0.022, y - 0.035, z + 0.006], [0, 0, -0.08], act);
      tapBox('store', 0.17, 0.19, 0.04, [x, y - 0.01, z + 0.02], act);
    }
    drawMask();
    put('cold', new THREE.SphereGeometry(0.035, 20, 14), new THREE.MeshBasicMaterial({ color: '#39d27a' }), [-1.235, 0.5, -1.35], [0, 0, 0], 'knob');
    put('cold', new THREE.CylinderGeometry(0.05, 0.05, 0.015, 24), plain('cold', '#dfe4e6'), [-1.262, 0.5, -1.35], [0, 0, Math.PI / 2], 'knob');
    tapBox('cold', 0.12, 0.24, 0.2, [-1.21, 0.5, -1.36], 'knob');
    tapBox('store', 0.76, 0.98, 0.76, [7.64, 0.36, -2.35], 'tyres');
    showInverter();
  };

  const showInverter = () => {
    inverterScreen.material.map = draw(300, 124, (g, w, h) => {
      g.fillStyle = '#08130f'; g.fillRect(0, 0, w, h); g.fillStyle = game.did.power ? '#76f0b0' : '#ff7a5c'; g.textAlign = 'center';
      g.font = '800 40px ui-monospace, Menlo, monospace'; g.fillText(game.did.power ? 'ONLINE' : `SET ${puzzle.load}W`, w / 2, 54);
      g.font = '700 26px ui-monospace, Menlo, monospace'; g.fillText(game.did.power ? 'ALL GOOD' : 'TRIPPED', w / 2, 98);
    });
    inverterScreen.material.needsUpdate = true;
  };


  /* ====================================================================
     6. NIGHT OUTSIDE: sky, town and trees cut from the real photos
     ==================================================================== */

  const outside = new THREE.Group();
  zone.yard.add(outside);
  {
    const sky = draw(1024, 512, (g, w, h) => {
      const s = g.createLinearGradient(0, 0, 0, h);
      [[0, '#04060f'], [0.3, '#090d1e'], [0.45, '#1b1a2c'], [0.5, '#33262a'], [0.51, '#0a0a0e'], [1, '#050508']].forEach(q => s.addColorStop(...q));
      g.fillStyle = s; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + (i % 9) * 0.08})`; g.fillRect((i * 397.3) % w, (i * 61.7 + i * i * 0.37) % (h * 0.42), i % 11 ? 1 : 1.8, i % 11 ? 1 : 1.8); }
    });
    outside.add(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 24), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, toneMapped: false })));
    const moon = new THREE.Mesh(new THREE.CircleGeometry(3.4, 32), new THREE.MeshBasicMaterial({ color: '#e9eefc', toneMapped: false }));
    moon.position.set(-62, 74, 82); moon.lookAt(0, 0, 0); outside.add(moon);

    const flat = (w, d, x, y, z, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial(o)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.userData.floor = true; outside.add(m); };
    const far = surface('grass').clone(); far.repeat.set(70, 70); far.needsUpdate = true;
    flat(170, 170, 0, LOW - 0.06, 0, { map: far, color: '#15161a' });
    flat(170, 7.4, 0, LOW - 0.005, 18.4, { color: '#17151a' });
    flat(170, 2.6, 0, LOW - 0.008, 13.6, { color: '#1a1613' });
    for (let i = -15; i < 16; i++) flat(2.2, 0.13, i * 5, LOW + 0.002, 18.4, { color: '#3a3836' });

    const seen = {};
    const cut = (name, x, z, h, wide, { up = 0, flip = false, face = null, tone = '#20222f' } = {}) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * wide, h), new THREE.MeshBasicMaterial({ map: seen[name] = seen[name] || picture('bg_' + name), color: tone, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(x, LOW + up + h / 2, z);
      m.rotation.y = face === null ? Math.atan2(-x, -z) : face;
      if (flip) m.scale.x = -1;
      outside.add(m);
    };
    cut('house', -17, -6.5, 8.4, 516 / 440, { tone: '#2a2830' });
    for (let i = 0; i < 6; i++) cut('wall', -20 + i * 11.8, -16, 2.05, 641 / 110, { face: 0, flip: i % 2 > 0, tone: '#2c2e3c' });
    cut('trees', 6, -16.8, 6.4, 693 / 300, { up: 1.1, face: 0 });
    cut('trees', 21, -17.4, 5.6, 693 / 300, { up: 1.1, face: -0.3, flip: true });
    cut('trees', -13, -19, 5.2, 693 / 300, { up: 0.9, face: 0.2, flip: true });
    cut('mango', 17.5, -7, 7.8, 570 / 420);
    cut('mango', 26, 0, 7, 570 / 420);
    for (let i = 0; i < 11; i++) cut('town', -70 + i * 14.5, 42 + (i % 2) * 0.3, 3.4, 507 / 110, { up: -0.3, face: Math.PI, flip: i % 2 > 0, tone: '#23212c' });

    // Street lamps with a soft halo, and a few lit windows in the town
    const halo = draw(128, 128, g => { const s = g.createRadialGradient(64, 64, 0, 64, 64, 64); s.addColorStop(0, 'rgba(255,190,110,1)'); s.addColorStop(0.15, 'rgba(255,160,80,.5)'); s.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = s; g.fillRect(0, 0, 128, 128); });
    const grey = new THREE.MeshBasicMaterial({ color: '#0d0c10' });
    const shine = (x, y, z, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(x, y, z); m.scale.setScalar(s); m.raycast = () => {}; outside.add(m); };
    for (const x of [-13, 11]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.085, 6.6, 12), grey); pole.position.set(x, LOW + 3.3, 13);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), grey); arm.position.set(x, LOW + 6.8, 13.7); arm.rotation.x = 1.25;
      outside.add(pole, arm); shine(x, LOW + 7, 14.5, 4.5);
    }
    for (let i = 0; i < 16; i++) shine(-60 + i * 8.3, LOW + 1 + (i * 7 % 5) * 0.35, 41, 0.9 + (i % 3) * 0.4);
  }


  /* ====================================================================
     7. SOUND (made in the browser, no files)
     ==================================================================== */

  let audio = null, master, mute = false, staticGain;
  const startSound = () => {
    if (audio) { audio.resume(); return; }
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = audio.createGain(); master.gain.value = mute ? 0 : 0.5; master.connect(audio.destination);
    const noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, level) => { const s = audio.createBufferSource(), b = audio.createBiquadFilter(), g = audio.createGain(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = level; s.connect(b).connect(g).connect(master); s.start(); return g; };
    loop('lowpass', 120, 0.6, 0.16);                       // wind
    loop('bandpass', 4300, 24, 0.035);                     // crickets
    staticGain = loop('bandpass', 1900, 0.5, 0);           // radio static
    const hum = audio.createOscillator(), hg = audio.createGain(); hum.frequency.value = 50; hum.type = 'sawtooth'; hg.gain.value = 0.006; hum.connect(hg).connect(master); hum.start();
  };
  const tone = (f, t = 0.12, level = 0.2, type = 'sine', when = 0, slide = 0) => {
    if (!audio) return;
    const o = audio.createOscillator(), g = audio.createGain(), a = audio.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(f, a); if (slide) o.frequency.exponentialRampToValueAtTime(slide, a + t);
    g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(level, a + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, a + t);
    o.connect(g).connect(master); o.start(a); o.stop(a + t + 0.02);
  };
  const sound = {
    tap: () => tone(700, 0.05, 0.08, 'square'),
    take: () => { tone(520, 0.1, 0.15); tone(780, 0.16, 0.15, 'sine', 0.08); },
    no: () => { tone(170, 0.2, 0.22, 'sawtooth'); tone(130, 0.28, 0.2, 'sawtooth', 0.14); },
    open: () => { tone(90, 0.18, 0.5, 'square'); tone(1900, 0.05, 0.12, 'square', 0.1); tone(210, 0.9, 0.09, 'sawtooth', 0.25, 120); },
    step: () => tone(75 + Math.random() * 20, 0.09, 0.3, 'triangle'),
    zap: () => { tone(60, 0.5, 0.35, 'sawtooth'); tone(2400, 0.08, 0.1, 'square', 0.05); },
    alarm: () => { for (let i = 0; i < 6; i++) tone(i % 2 ? 880 : 1180, 0.22, 0.25, 'square', i * 0.24); },
    boot: v => { tone(62, 0.13, v, 'triangle'); tone(140, 0.05, v * 0.3, 'square', 0.02); },
    heart: () => { tone(52, 0.14, 0.5); tone(46, 0.16, 0.38, 'sine', 0.2); },
    hiss: () => { for (let i = 0; i < 14; i++) tone(3200 + Math.random() * 2600, 0.5, 0.03, 'sawtooth', i * 0.09); tone(80, 0.3, 0.5, 'square'); },
    cough: () => { [0, 0.24].forEach(w => { tone(210, 0.12, 0.16, 'sawtooth', w, 110); tone(900, 0.07, 0.05, 'square', w); }); },
    slam: () => { tone(70, 0.5, 0.7, 'square', 0, 32); tone(180, 0.2, 0.3, 'sawtooth'); },
    thud: () => tone(58, 0.9, 0.7, 'sine', 0, 28),
    whisper: () => { tone(2100, 0.9, 0.035, 'sawtooth', 0, 1100); tone(96, 1.4, 0.16, 'sine', 0, 60); },
    scream: () => { [760, 803, 1130, 1212].forEach(f => tone(f, 0.85, 0.16, 'sawtooth', 0, f * 1.5)); tone(50, 0.8, 0.6, 'square'); },
    engine: () => { tone(45, 2.4, 0.5, 'sawtooth', 0, 95); tone(70, 3.4, 0.35, 'sawtooth', 1.2, 210); }
  };


  /* ====================================================================
     8. WALKING
     Places you may stand are simple rectangles. A small grid is searched
     for a way round corners and through open doors.
     ==================================================================== */

  const inBox = (x, z, b) => x > b[0] && x < b[1] && z > b[2] && z < b[3];
  const isOpen = n => doors[n] && doors[n].open;

  const canStand = (x, z) => {
    const any = l => l.some(b => inBox(x, z, b));
    if (inBox(x, z, [X0 + 0.25, X1 - 0.2, Z0 + 0.25, Z1 - 0.25])) return !any([[X0, X0 + 0.78, -3, 1.0], [X1 - 1.2, X1, -2.42, -1.62], [X1 - 0.95, X1 - 0.5, -1.5, -1.0]]);
    if (isOpen('Office door') && inBox(x, z, [X1 - 0.22, -1.0, 1.72, 2.24])) return true;
    if (inBox(x, z, [-1.14, 1.14, -0.98, 2.72])) return true;
    if (isOpen('Gate left') && inBox(x, z, [-1.05, 1.05, 2.7, 3.7])) return true;
    if (isOpen('Second door') && inBox(x, z, [1.12, 1.68, 1.28, 1.82])) return true;
    if (inBox(x, z, [S0 + 0.22, S1 - 0.22, Z0 + 0.72, Z1 - 0.45])) return !any([[S0, S0 + 0.66, -1.95, -0.76], [S1 - 0.62, S1, -1.05, 0.45]]);
    if (isOpen('Cold door') && inBox(x, z, [-0.4, 0.42, -1.6, -0.95])) return true;
    if (inBox(x, z, [-0.68, 0.68, -2.62, -1.45])) return true;
    if (isOpen('Store door left') && inBox(x, z, [6.05, 7.15, -2.0, -1.2])) return true;
    if (inBox(x, z, [5.72, 7.45, -3.62, -1.85])) return true;
    if (any([[-8, 9.4, 3.3, 9.3], [4.0, 4.82, -3.4, 3.4], [4.0, 8.2, -1.35, 3.5], [-8, -4.1, -4.2, 3.5]])) return !inBox(x, z, [0.65, 5.6, 5.25, 7.45]);
    return false;
  };

  const roomAt = (x, z) => (x < X1 + 0.05 && x > X0 - 0.1 && z > Z0 && z < Z1 ? 'office' : x > S0 - 0.05 && x < S1 + 0.1 && z > Z0 && z < Z1 ? 'second' : Math.abs(x) < 1.27 && z < COLD ? 'cold' : x > 5.1 && x < 8.1 && z < -1.6 ? 'store' : 'yard');
  const floorAt = (x, z) => { const r = roomAt(x, z); return r === 'office' || r === 'second' ? 0.124 : r === 'cold' ? 0.03 : r === 'store' ? -0.1 : x > 4.95 && z < -0.6 ? -0.12 : z < 3.38 && x > -5 && x < 4.95 ? 0.012 : LOW + 0.05; };

  const CELL = 0.14, GX = -8.4, GZ = -5, GW = 130, GH = 104;
  const cellPoint = i => [GX + (i % GW + 0.5) * CELL, GZ + (Math.floor(i / GW) + 0.5) * CELL];
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.06); for (let i = 1; i <= n; i++) if (!canStand(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };

  /* Way from here to the reachable spot nearest the target */
  const findWay = (from, to) => {
    if (canStand(...to) && clear(from, to)) return [to];
    const seen = new Int32Array(GW * GH).fill(-2);
    const first = Math.floor((from[1] - GZ) / CELL) * GW + Math.floor((from[0] - GX) / CELL), queue = [first];
    let best = first, near = 1e9;
    seen[first] = -1;
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], [x, z] = cellPoint(i), d = Math.hypot(x - to[0], z - to[1]);
      if (d < near) { near = d; best = i; }
      if (d < CELL * 0.7) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const cx = i % GW + dx, cz = Math.floor(i / GW) + dz, j = cz * GW + cx;
        if (cx < 0 || cz < 0 || cx >= GW || cz >= GH || seen[j] !== -2 || !canStand(...cellPoint(j))) continue;
        seen[j] = i; queue.push(j);
      }
    }
    const way = [];
    for (let i = best; i !== first && i >= 0; i = seen[i]) way.unshift(cellPoint(i));
    const out = []; let here = from;                    // cut the corners
    while (way.length) { let k = way.length - 1; while (k > 0 && !clear(here, way[k])) k--; here = way[k]; out.push(here); way.splice(0, k + 1); }
    return out;
  };

  const joy = { x: 0, y: 0 }, me = { x: 0, z: 0, y: 1.6, moving: false, face: null, yaw: 0, pitch: 0, way: [], then: null, stride: 0 };
  const EYE = 1.56;


  /* ====================================================================
     9. MESSAGES, BAG AND CLOSE-UP CARDS
     ==================================================================== */

  let sayTimer, held = null, cardClose = null;

  /* Reading help: text size and voice are remembered between visits */
  const help = { big: false, voice: false };
  try { Object.assign(help, JSON.parse(store.getItem(KEY + '-help'))); } catch (e) { /* first visit */ }
  const setHelp = () => {
    document.documentElement.style.setProperty('--t', help.big ? 1.25 : 1);
    try { store.setItem(KEY + '-help', JSON.stringify(help)); } catch (e) { /* private window */ }
  };
  setHelp();

  const speak = text => {
    if (!help.voice || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    speechSynthesis.speak(u);
  };

  /* A line of speech: the words arrive one after another, then stay long
     enough to read slowly. Tapping the line closes it. */
  const say = (text, long) => {
    // While a card is open, the thought is written on the card itself
    if (playing && !$('veil').hidden) {
      const p = $('card').querySelector('.aside') || document.createElement('p');
      p.className = 'aside'; p.textContent = text;
      if (!p.parentNode) $('card').append(p);
      return speak(text);
    }
    const box = $('say');
    box.textContent = '';
    text.split(' ').forEach((w, i) => {
      const s = document.createElement('span');
      s.textContent = w;
      s.style.cssText = `display:inline-block;animation-delay:${i * 55}ms`;
      box.append(s, ' ');
    });
    box.hidden = false;
    speak(text);
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { box.hidden = true; }, long || 3200 + text.length * 70);
  };
  $('say').onclick = () => { $('say').hidden = true; };

  const THINGS = {
    blade: ['Blade', 'A rusty blade. Still sharp.'], batteries: ['Batteries', 'Two small batteries.'], deadUv: ['Dead torch', 'A purple torch. No batteries inside.'],
    uv: ['UV torch', 'Shows what normal light hides.'], smallKey: ['Small key', 'Too small for a door.'], weight: ['Brass weight', 'Heavy. The number has been filed off.'],
    cloth: ['Cloth', 'A dry white cloth.'], card: ['Punched card', 'Brown card with five square holes and a fish stamped in one corner.'], ice: ['Block of ice', 'There is a key frozen inside. My hands hurt.'],
    gateKey: ['Gate key', 'A cold brass key.'], mask: ['Nose cover', 'Keeps bad air out.'], carKey: ['Car key', 'Finally.']
  };

  /* Small pictures for the side bar */
  const draw_ = {
    mask: '<path d="M2 13c8 2 28 2 36 0" fill="none" stroke="#c9c2b4" stroke-width="2"/><path d="M8 15c4-7 20-7 24 0 1 9-5 17-12 17S7 24 8 15z" fill="#e9e6dc" stroke="#5a5349" stroke-width="1.5"/><path d="M10 19h20M12 24h16" stroke="#a59d8f" stroke-width="1.5"/>',
    blade: '<path d="M6 30 27 9l6 1-1 6-20 19z" fill="#9aa3a8" stroke="#3a4146" stroke-width="1.5"/><path d="m12 24 4 5M18 18l4 5M24 12l4 5" stroke="#8a4a24" stroke-width="1.5"/>',
    batteries: '<g stroke="#231512" stroke-width="1.5"><rect x="8" y="11" width="10" height="23" rx="2" fill="#d98a1f"/><rect x="11" y="7" width="4" height="4" fill="#b9bec2"/><path d="M8 25h10v7a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2z" fill="#26282c"/><rect x="22" y="11" width="10" height="23" rx="2" fill="#d98a1f"/><rect x="25" y="7" width="4" height="4" fill="#b9bec2"/><path d="M22 25h10v7a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2z" fill="#26282c"/></g>',
    deadUv: '<g stroke="#231512" stroke-width="1.5"><path d="M4 12h9v16H4z" fill="#7d8186"/><path d="M13 15h22v10H13z" fill="#6b4a9c"/></g><path d="M22 18h5v4h-5z" fill="#231512"/>',
    uv: '<path d="M13 11 1 4v32l12-7z" fill="#a98bff" opacity=".8"/><g stroke="#231512" stroke-width="1.5"><path d="M11 12h7v16h-7z" fill="#e6dcff"/><path d="M18 15h20v10H18z" fill="#5b25c9"/></g>',
    smallKey: '<g fill="none" stroke="#7b7f83" stroke-width="4"><circle cx="13" cy="20" r="6"/><path d="M19 20h15M29 20v6M34 20v5"/></g>',
    weight: '<path d="M10 16h20l4 18H6z" fill="#c8962e" stroke="#5b3f0c" stroke-width="1.5"/><path d="M15 16v-3a5 5 0 0 1 10 0v3" fill="none" stroke="#5b3f0c" stroke-width="3"/>',
    cloth: '<path d="M5 12c8-6 20 3 30-3l-2 22c-9 5-18-3-27 2z" fill="#fff" stroke="#6b625a" stroke-width="1.5"/><path d="M13 13c1 6-1 11 0 17M24 13c-1 6 2 11 0 17" fill="none" stroke="#b5aca2" stroke-width="1.5"/>',
    card: '<rect x="6" y="5" width="28" height="30" rx="2" fill="#8a5f3a" stroke="#3d2614" stroke-width="1.5"/><g fill="#f4efe6"><path d="M18 9h5v5h-5zM11 17h5v5h-5zM25 17h5v5h-5zM18 24h5v5h-5zM26 27h5v5h-5z"/></g>',
    ice: '<path d="m6 13 14-7 14 7v16l-14 7-14-7z" fill="#bfe3f2" stroke="#3f7f9c" stroke-width="1.5"/><path d="m6 13 14 7 14-7M20 20v16" fill="none" stroke="#7fb6cc" stroke-width="1.5"/><path d="M13 23h8" stroke="#b8860b" stroke-width="3"/><circle cx="23" cy="23" r="3" fill="none" stroke="#b8860b" stroke-width="2"/>',
    gateKey: '<g fill="none" stroke="#b07d12" stroke-width="5"><circle cx="12" cy="20" r="7"/><path d="M19 20h17M28 20v8M34 20v7"/></g>',
    carKey: '<rect x="4" y="11" width="18" height="18" rx="6" fill="#3b3d45" stroke="#a9adb2"/><path d="M22 17h14v4l-3 3-3-2-3 2-5-1z" fill="#a9adb2" stroke="#4d5156"/><circle cx="13" cy="17" r="2.5" fill="#d23b2a"/><circle cx="13" cy="24" r="2" fill="#8a8e94"/>'
  };

  const has = k => game.bag.includes(k);
  let newest = null;
  const give = k => {
    if (!has(k)) game.bag.push(k);
    if (!game.got.includes(k)) game.got.push(k);
    newest = k; sound.take(); drawBag(); setCheck(); save();
  };
  const drop = k => { game.bag = game.bag.filter(b => b !== k); if (held === k) held = null; drawBag(); save(); };

  /* Side bar: things you still carry first (newest on top), used ones below */
  const drawBag = () => {
    $('torch').textContent = { on: 'Torch on', off: 'Torch off', uv: 'UV light on' }[game.torch];
    $('torch').className = game.torch;
    const mine = game.got.filter(has).reverse(), old = game.got.filter(k => !has(k)).reverse();
    const note = k => (held === k ? 'In your hand' : k === 'uv' ? 'Torch button' : '');
    $('items').innerHTML =
      mine.map(k => `<button data-k="${k}" class="${k === newest ? 'new' : ''}" aria-pressed="${held === k}" aria-label="${THINGS[k][0]}"><svg viewBox="0 0 40 40" aria-hidden="true">${draw_[k]}</svg><span>${THINGS[k][0]}${note(k) ? `<small>${note(k)}</small>` : ''}</span></button>`).join('') +
      old.map(k => `<button data-k="${k}" class="used" aria-label="${THINGS[k][0]}, used"><svg viewBox="0 0 40 40" aria-hidden="true">${draw_[k]}</svg><span>${THINGS[k][0]}<small>Used</small></span></button>`).join('');
    $('side').querySelector('h2').textContent = 'Items';
  };

  $('torch').onclick = () => {
    const modes = has('uv') ? ['off', 'on', 'uv'] : ['off', 'on'];
    game.torch = modes[(modes.indexOf(game.torch) + 1) % modes.length];
    sound.tap(); drawBag();
  };

  $('items').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    sound.tap(); newest = null;
    if (!has(k)) return say(`${THINGS[k][0]}. I have already used this.`);
    if ([held, k].sort().join() === 'batteries,deadUv') {
      drop('batteries'); drop('deadUv'); give('uv'); game.torch = 'uv'; drawBag();
      return say('The purple light works! Use the torch button to switch between lights.');
    }
    if (k === 'uv') return say('UV torch. It shows what normal light hides. Switch to it with the torch button.');
    if (k === 'mask') return say(trap && trap.kind === 'gas' ? 'It is on. Breathe slowly.' : 'A nose cover, for dust. Or something worse.');
    if (k === 'cloth' && game.wet > 0) { game.wet = 0; return say('I dry my hands properly.'); }
    held = held === k ? null : k;
    drawBag();
    say(held ? `${THINGS[k][1]} Now tap where you want to use it.` : 'I put it away.');
  };

  /* A small card at the bottom centre. Tap outside it, press Escape or use
     the cross to step back. */
  const card = (title, html, setup, onClose) => {
    me.way = [];
    $('card').innerHTML = `<h2>${title}</h2><button id="leave" aria-label="Step back">\u2715</button>${html}`;
    $('veil').hidden = false;
    $('card').scrollTop = 0;
    document.body.classList.add('carding');
    document.body.classList.remove('title');
    cardClose = onClose || null;
    $('leave').onclick = closeCard;
    if (setup) setup($('card'));
    speak([title, ...[...$('card').querySelectorAll('p')].map(p => p.textContent)].join('. '));
    $('card').focus({ preventScroll: true });
  };
  const closeCard = () => { if (!playing) return; $('veil').hidden = true; document.body.classList.remove('carding'); if (cardClose) cardClose(); cardClose = null; };
  $('veil').onclick = e => { if (e.target === $('veil')) closeCard(); };

  let slips = 0;
  const wrong = text => {
    sound.no();
    if (++slips % 3 === 0) { game.extra += 30; flicker = 1.4; return text + ' Something hums angrily. 30 seconds added.'; }
    return text;
  };

  const openDoor = (names, flag, text) => { game.did[flag] = true; names.forEach(n => { doors[n].open = true; }); sound.open(); setCheck(); save(); if (text) say(text); };

  /* Three-digit style dials, used on the cabinet and the store */
  const dialCard = (title, intro, tops, answer, done) => {
    const v = tops.map(() => 0);
    card(title, `<p>${intro}</p><div class="dials">${tops.map((t, i) => `<div>${t}<button data-u="${i}" aria-label="Dial ${i + 1} up">▲</button><b id="d${i}">0</b><button data-n="${i}" aria-label="Dial ${i + 1} down">▼</button></div>`).join('')}</div><p id="out"></p><div class="row"><button class="main" id="try">Pull</button></div>`, c => {
      c.querySelectorAll('.dials button').forEach(b => { b.onclick = () => { const i = +(b.dataset.u || b.dataset.n || 0), up = b.dataset.u !== undefined; v[i] = (v[i] + (up ? 1 : 9)) % 10; $('d' + i).textContent = v[i]; sound.tap(); }; });
      $('try').onclick = () => { if (v.join('') === answer) { closeCard(); done(); } else $('out').textContent = wrong('It does not move.'); };
    });
  };


  /* ====================================================================
     10. EVERYTHING YOU CAN TOUCH
     ==================================================================== */

  const did = k => game.did[k];
  const mark = k => { game.did[k] = true; setCheck(); save(); };
  let flicker = 0, fanOn = false, fanSpeed = 0, radioAt = 88, listening = false;

  const DULL = {
    'Front door': 'Welded shut from the outside. Someone really wanted me to stay.', 'Air conditioner': 'Dead. It has not cooled anything for weeks.', 'Platform scale': 'Made for whole sacks. It does not notice anything small.',
    'Green crate': 'Seven soft yams. Nothing under them.', 'Desk chair': 'Still warm. How long was I asleep?', 'Plastic chair': 'Just a chair.',
    'Window blind': 'An old roller blind. Nothing inside.', 'Window shutter': 'Steel bars. My arm fits, I do not.', 'Back shutter': 'Bars again.', 'Second bits': 'Paint, boxes, cable. Junk.',
    morse: '', frost: ''
  };

  const show = (title, drawing, w, h) => card(title, `<canvas id="pic" class="${w === h ? 'round' : ''}"></canvas>`, () => { const c = $('pic'); c.width = w; c.height = h; drawing(c.getContext('2d'), w, h); });

  /* A pinned note as real text, so it can grow and be read aloud. Lines that
     belong together on the wall are joined into sentences here. */
  const noteLines = lines => {
    const out = [];
    lines.slice(1).forEach((l, i, all) => {
      const t = l.trim();
      if (!t) return;
      const goesOn = i > 0 && all[i - 1].trim() && !/^\d\.|^P\.S\.|W$/.test(t) && !/W$/.test(all[i - 1]);
      if (goesOn) out[out.length - 1] += ' ' + t; else out.push(t);
    });
    return out;
  };
  const note = lines => `<div class="paper"><b>${lines[0]}</b>${noteLines(lines).map(t => `<p>${t}</p>`).join('')}</div>`;

  const act = {
    /* ---------------- first room ---------------- */
    'Shelf table': () => page(1, 'Cables, crumbs and an old guard cap. A page is folded inside the cap.', 'Cables, crumbs and an old guard cap.'),
    Workbench: () => page(2, 'Screwdrivers and bolts. A page from a logbook is pinned under the vice.', 'Screwdrivers, a vice, bolts. None of it opens these locks.'),
    'Cold racks': () => page(3, 'Frozen fruit and plain ice. A stiff, frozen page sticks to the shelf.', 'Frozen mangoes, tomatoes and plain ice. One block at the front looks different.'),
    'Store things': () => page(4, 'Paint tins and fuel cans. The last page of a logbook lies between them.', 'Paint tins, tyres and fuel cans.'),
    mask: () => { if (did('mask')) return; mark('mask'); drawMask(); give('mask'); if (trap && trap.kind === 'gas') wearMask(); else say('A dusty nose cover. Why would a workshop need this?'); },
    knob: () => { if (trap && trap.kind === 'cold') { endTrap(); mark('release'); doors['Cold door'].open = true; sound.open(); return say('The knob turns. The door gives way and I can breathe again.'); } say('A green safety knob, low on the wall. For people who get shut in.'); },
    tyres: () => { if (trap && trap.kind === 'hide' && !trap.hidden) { trap.hidden = true; trap.t = 0; me.way = []; return say('I squeeze in behind the tyres and hold my breath.'); } act['Store things'](); },
    'Rubber boots': () => { if (did('blade')) return say('Empty now. No scorpion.'); mark('blade'); give('blade'); say('Ouch! There is a blade inside the left boot.'); },
    'AC remote': () => { if (did('batteries')) return say('The battery cover is gone.'); mark('batteries'); give('batteries'); say('Two batteries. Sorry, whoever wrote that note.'); },
    'Steel table': () => {
      if (did('parcel')) return say('Torn orange plastic. Nothing else inside.');
      if (held !== 'blade') return say('An orange parcel, wrapped in layers of tape. My nails will not do it.');
      mark('parcel'); drop('blade'); give('deadUv'); say('The blade snaps, but the parcel is open. Inside is a purple torch. It is dead.');
    },
    'Flour sack': () => {
      if (did('sack')) return say('Just an empty sack.');
      mark('sack'); placeThings(); give('smallKey'); say('A small key was stuck to the floor under the sack.');
    },
    'Visitor chair': () => { if (did('cloth')) return say('Only cardboard left on it.'); mark('cloth'); give('cloth'); say('A dry cloth. It might be useful somewhere cold or dirty.'); },
    Notices: () => { noticeText.forEach(t => write(t[0], noteLines(t).join('\n'))); card('Two notices', noticeText.map(note).join('')); },
    'Handwashing poster': () => { if (uvReady('office')) write('Poster under UV light', easy() ? `Glowing fingerprints. I count ${puzzle.digit.hand}.` : 'Glowing fingerprints on the hand poster.'); say(uvReady('office') ? 'Someone washed badly. Fingerprints glow all over it. I should count them.' : 'How to wash your hands. Somebody has touched this poster a lot.'); },
    ceiling: () => { if (uvReady('office')) write('Ceiling under UV light', 'Order, starting at the ring: ' + puzzle.order.map(k => ({ scale: 'scale', hand: 'hand', wifi: 'router', fan: 'fan' })[k]).join(', ') + '.'); say(uvReady('office') ? 'Four drawings in a row. One has a ring around it, so that one speaks first.' : 'Brown ceiling boards.'); },
    switch: () => { game.lamps = !game.lamps; sound.tap(); say(game.lamps ? 'Lights on.' : 'Lights off.', 1200); save(); },
    'Standing fan': () => { fanOn = !fanOn; sound.tap(); say(fanOn ? 'It rattles into life. Is that paint on the blades?' : 'It slows down. There are broken strokes of paint on the blades.'); },
    'Double sink': () => {
      if (held === 'ice') { drop('ice'); mark('melted'); give('gateKey'); return say('The warm water eats the ice. A brass key drops into the sink.'); }
      game.wet = 75;
      say('The tap still runs, and the water is warm. Now my hands are dripping.');
    },
    'Weighing scale': () => {
      const on = held === 'weight' || did('weighed'), kg = on ? puzzle.digit.scale : 0;
      if (held === 'weight') { mark('weighed'); sound.tap(); write('Brass weight on the scale', easy() ? `It weighs ${kg} kg.` : 'The green scale can read the brass weight again whenever I ask.'); }
      show('Weighing scale', (g, w) => {
        g.fillStyle = '#237a45'; g.fillRect(0, 0, w, w); g.fillStyle = '#f6f3ea'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.43, 0, 7); g.fill();
        g.fillStyle = g.strokeStyle = '#231512'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 34px Overpass, Arial';
        for (let i = 0; i < 100; i++) { const a = i / 100 * 2 * Math.PI - Math.PI / 2, r = i % 10 ? i % 5 ? 0.395 : 0.38 : 0.365; g.lineWidth = i % 10 ? 2 : 5; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * w * r, w / 2 + Math.sin(a) * w * r); g.lineTo(w / 2 + Math.cos(a) * w * 0.42, w / 2 + Math.sin(a) * w * 0.42); g.stroke(); if (i % 10 === 0) g.fillText(i / 5, w / 2 + Math.cos(a) * w * 0.31, w / 2 + Math.sin(a) * w * 0.31); }
        g.font = '600 24px Overpass, Arial'; g.fillText('kg', w / 2, w * 0.62);
        const a = kg / 20 * 2 * Math.PI - Math.PI / 2; g.strokeStyle = '#c0241a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos(a) * w * 0.36, w / 2 + Math.sin(a) * w * 0.36); g.stroke();
      }, 480, 480);
      if (!on) say('Nothing on it. The needle rests at zero.');
    },
    Desk: () => card('The desk', `<p>A laptop, a white router and three drawers. The router keeps blinking its green light, then resting.</p>
        <div class="lamp"><span id="blink"></span><span>Router light, close up</span></div><p id="out"></p>
        <div class="row"><button id="lap">Laptop</button><button id="drawer">Bottom drawer</button></div>`, () => {
      $('lap').onclick = () => { $('out').textContent = '3% battery. "Wrong password. Nice try." Then it dies.'; sound.no(); };
      $('drawer').onclick = () => {
        if (did('weight')) return ($('out').textContent = 'Empty.');
        if (!has('smallKey')) { sound.no(); return ($('out').textContent = 'Locked. It needs a very small key.'); }
        drop('smallKey'); mark('weight'); give('weight'); $('out').textContent = 'The key fits. Inside is a brass weight with its number filed off.';
      };
    }),
    Keypad: () => {
      if (did('door')) return say('The light is green.');
      let v = '';
      card('Door keypad', '<div class="lcd" id="lcd">____</div><p id="out"></p><div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 'Clear', 0, 'Enter'].map(k => `<button data-n="${k}">${k}</button>`).join('') + '</div>', c => {
        c.querySelectorAll('.pad button').forEach(b => { b.onclick = () => {
          const k = b.dataset.n; sound.tap();
          if (k === 'Clear') v = ''; else if (k === 'Enter') {
            if (v === puzzle.door) { closeCard(); return openDoor(['Office door'], 'door', 'Click. The office door swings open. Cold air comes in.'); }
            $('out').textContent = wrong('Red light.'); v = '';
          } else if (v.length < 4) v += k;
          $('lcd').textContent = v.padEnd(4, '_');
        }; });
      });
    },
    'Office door': () => (did('door') ? swing('Office door') : say('Locked. There is a keypad on the wall beside it.')),
    'Net door': () => swing('Net door'),
    'Side net door': () => swing('Side net door'),

    /* ---------------- courtyard ---------------- */
    coldbox: () => {
      if (did('coldOpen')) return say('It holds steady at minus ' + puzzle.cold + '.');
      if (!did('power')) { sound.no(); return say('Cold room control. The screen is dead. No power is reaching it.'); }
      let t = game.dial;
      card('Cold room control', '<p>A sticker says: "Door releases only at the correct temperature. Ask the workshop. Shut in by accident? Low green knob, on the wall beside the rack."</p><div class="lcd" id="lcd"></div><p id="out"></p><div class="row"><button id="dn">Colder</button><button id="up">Warmer</button><button class="main" id="set">Set</button></div>', () => {
        const put_ = () => { $('lcd').textContent = (t ? '-' : '') + t + ' °C'; }; put_();
        $('dn').onclick = () => { t = Math.min(35, t + 1); sound.tap(); put_(); };
        $('up').onclick = () => { t = Math.max(0, t - 1); sound.tap(); put_(); };
        $('set').onclick = () => { game.dial = t; if (t === puzzle.cold) { closeCard(); openDoor(['Cold door'], 'coldOpen', 'The seal breaks with a hiss and the cold room opens.'); } else $('out').textContent = wrong('Beep. Nothing happens.'); };
      });
    },
    'Cold door': () => (did('coldOpen') ? swing('Cold door') : say('A thick cold room door, held shut by the green control box.')),
    'Second door': () => {
      if (did('second')) return swing('Second door');
      let v = '';
      const arrows = { U: '▲', L: '◀', R: '▶', D: '▼' };
      card('A lock with four arrows', `<p>No numbers. It wants ${puzzle.steps.length} moves. A snowflake is scratched above the top arrow.</p><div class="lcd" id="lcd">${'·'.repeat(puzzle.steps.length)}</div><p id="out"></p><div class="pad"><span></span><button data-a="U" aria-label="Up">▲</button><span></span><button data-a="L" aria-label="Left">◀</button><button id="clr">Clear</button><button data-a="R" aria-label="Right">▶</button><span></span><button data-a="D" aria-label="Down">▼</button><span></span></div>`, c => {
        const paint = () => { $('lcd').textContent = [...v].map(k => arrows[k]).join('').padEnd(puzzle.steps.length, '·'); };
        $('clr').onclick = () => { v = ''; paint(); };
        c.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => {
          v += b.dataset.a; sound.tap(); paint();
          if (v.length < puzzle.steps.length) return;
          if (v === puzzle.steps.join('')) { closeCard(); openDoor(['Second door'], 'second', 'The shackle pops. It is pitch black inside.'); }
          else { $('out').textContent = wrong('It stays shut.'); v = ''; setTimeout(() => $('lcd') && paint(), 500); }
        }; });
      });
    },
    'Gate chain': () => gate(), 'Gate left': () => gate(), 'Gate right': () => gate(),
    floor: null,

    /* ---------------- second room ---------------- */
    Inverter: () => {
      if (did('power')) return say('Online. The room next door is getting power.');
      write('Inverter', `The screen wants a load of ${puzzle.load} W.`);
      let m = game.on;
      card('Solar inverter', `<div class="lcd small">SET LOAD TO ${puzzle.load} W</div><p>${easy() ? 'Breakers from left to right: ' + [...LOADS].reverse().map(l => `${l[0]} ${l[1]}`).join(', ') + '.' : 'Six breakers. The labels have fallen off.'} A red sticker: DRY HANDS ONLY.${game.wet > 0 && deadly() ? ' <i>It crackles when my wet fingers come close.</i>' : ''}</p><div class="pad" style="grid-template-columns:repeat(6,minmax(0,1fr))">${[0, 1, 2, 3, 4, 5].map(i => `<button data-b="${i}" aria-pressed="${!!(m >> i & 1)}" aria-label="Breaker ${i + 1}" style="padding:3px 0 0">${i + 1}</button>`).join('')}</div><p id="out"></p><div class="row"><button class="main" id="go">Restart inverter</button></div>`, c => {
        c.querySelectorAll('[data-b]').forEach(b => { b.onclick = () => { if (game.wet > 0 && deadly()) return die('shock'); m ^= 1 << b.dataset.b; b.setAttribute('aria-pressed', !!(m >> b.dataset.b & 1)); sound.tap(); game.on = m; }; });
        $('go').onclick = () => {
          // Breakers run from the biggest load to the smallest
          const total = LOADS.reduce((a, l, i) => a + (m >> (5 - i) & 1) * l[1], 0);
          if (total === puzzle.load) { mark('power'); showInverter(); sound.zap(); closeCard(); flicker = 1.2; return say('The bulb buzzes and comes on. Something outside starts humming too.'); }
          $('out').textContent = wrong(total > puzzle.load ? 'Tripped. Too much load.' : 'Tripped. Too little load.');
        };
      });
    },
    loads: () => { write('Load sheet', noteLines(loadText).join('\n')); card('Load sheet', note(loadText)); },
    morse: () => { const t = MORSE.map((m, i) => `${i}  ${[...m].map(c => (c === '.' ? '●' : '▬')).join(' ')}`).join('\n'); write('Signal chart', t); card('Signal chart', `<div class="paper" style="white-space:pre-line">${t}</div>`); },
    'Wall clock': () => {
      write('Stopped clock', easy() ? `It stopped at ${puzzle.clock[0]}:${String(puzzle.clock[1]).padStart(2, '0')}.` : 'The workshop clock has stopped. Time ended there.');
      show('Wall clock', (g, w) => {
        const c = w / 2, at = (a, r) => [c + Math.sin(a) * r * w, c - Math.cos(a) * r * w];
        g.fillStyle = '#17171a'; g.fillRect(0, 0, w, w); g.fillStyle = '#efece2'; g.beginPath(); g.arc(c, c, w * 0.46, 0, 7); g.fill(); g.strokeStyle = '#17171a'; g.lineCap = 'round';
        for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30; g.lineWidth = i % 5 ? 3 : 8; g.beginPath(); g.moveTo(...at(a, i % 5 ? 0.42 : 0.39)); g.lineTo(...at(a, 0.44)); g.stroke(); }
        const [h, m] = puzzle.clock;
        [[(h % 12 + m / 60) * Math.PI / 6, 0.23, 14], [m * Math.PI / 30, 0.40, 7]].forEach(([a, l, t]) => { g.lineWidth = t; g.beginPath(); g.moveTo(c, c); g.lineTo(...at(a, l)); g.stroke(); });
      }, 480, 480);
      say('Stopped. The hands have not moved for a long time.');
    },
    Radio: () => {
      write('Old radio', 'Scratched into the wood: "My station begins where time ended."');
      if (!did('power')) return say('An old mains radio. Scratched into the wood: "My station begins where time ended." No power.');
      listening = true;
      card('Old radio', '<p>Scratched into the wood: "My station begins where time ended."</p><div class="lcd" id="lcd"></div><input id="tune" type="range" min="88" max="108" step="0.1" aria-label="Tuning" style="width:100%;height:44px;accent-color:#e39a4e"><div class="row"><button id="lo">− 0.1</button><button id="hi">+ 0.1</button></div><div class="lamp"><span id="blink"></span><span>Signal light</span></div><p id="code"></p>', () => {
        const set = v => { radioAt = clamp(Math.round(v * 10) / 10, 88, 108); $('tune').value = radioAt; $('lcd').textContent = radioAt.toFixed(1) + ' FM'; $('code').textContent = easy() && Math.abs(radioAt - puzzle.station) < 0.05 ? [...String(puzzle.cold)].map(d => MORSE[d].replace(/\./g, '● ').replace(/-/g, '▬ ')).join('  /  ') : ''; };
        set(radioAt);
        $('tune').oninput = e => set(+e.target.value);
        $('lo').onclick = () => set(radioAt - 0.1);
        $('hi').onclick = () => set(radioAt + 0.1);
      }, () => { listening = false; });
    },
    'Jar shelf': () => { write('Jars', easy() ? Object.entries(puzzle.jars).map(j => j.join(': ')).join(', ') + '.' : 'Five jars of coloured marbles on the workshop shelf. Countable.'); show('Jars on the shelf', (g, w, h) => {
      g.fillStyle = '#3a3029'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d6a55'; g.fillRect(0, h - 40, w, 14);
      Object.keys(TINTS).forEach((c, i) => {
        const x = 24 + i * 112;
        for (let k = 0; k < puzzle.jars[c]; k++) { const px = x + 26 + (k % 3) * 22 + (Math.floor(k / 3) % 2) * 8, py = h - 60 - Math.floor(k / 3) * 28; g.fillStyle = TINTS[c]; g.beginPath(); g.arc(px, py, 14, 0, 7); g.fill(); g.strokeStyle = '#0006'; g.lineWidth = 2; g.stroke(); }
        g.strokeStyle = '#cfe3e8'; g.lineWidth = 4; g.strokeRect(x, h - 190, 92, 150); g.fillStyle = '#8d9194'; g.fillRect(x - 4, h - 204, 100, 16);
        g.fillStyle = '#e9e4d6'; g.font = '600 20px Overpass, Arial'; g.textAlign = 'center'; g.fillText(c, x + 46, h - 8);
      });
    }, 590, 260); },
    Cabinet: () => {
      if (did('card')) return say('Only old receipts now.');
      write('Steel cabinet', `Three dials, painted ${puzzle.dials.join(', ')}.`);
      dialCard('Steel cabinet', 'Three dials, each with a dot of paint above it. A thin tube runs from the door to a grey can. It smells of pepper.', puzzle.dials.map(c => `<span class="dot" style="background:${TINTS[c]}"></span><small>${c}</small>`), puzzle.cabinet, () => { if (deadly()) startTrap('gas'); mark('card'); sound.open(); give('card'); if (!trap) say('Inside: one brown card with five square holes, and a fish stamped in the corner.'); });
    },

    /* ---------------- cold room ---------------- */
    'Ice block': () => { if (roomAt(me.x, me.z) !== 'cold') return say('I have to step inside to reach it.'); if (deadly() && !did('release')) startTrap('cold'); mark('ice'); placeThings(); give('ice'); if (!trap) say('This block has a key frozen inside. I need something warm.'); },
    frost: () => {
      if (!did('wiped')) {
        if (held !== 'cloth') return say('Letters, I think, under thick frost. My fingers stick to it.');
        mark('wiped'); drop('cloth'); drawClues(); sound.take(); return say('The frost comes off. Thirty-six letters and a small fish.');
      }
      let k = easy() ? puzzle.turnTo : 0, on = false;
      const fish = '<svg viewBox="0 0 24 24"><path d="M2 12c4-7 11-7 15 0-4 7-11 7-15 0zm15 0l5-5v10z" fill="currentColor"/></svg>';
      const corner = ['left:1px;top:1px', 'right:1px;top:1px', 'right:1px;bottom:1px', 'left:1px;bottom:1px'];
      card('Letters in the ice', '<div class="grid" id="grid"></div><p id="out"></p><div class="row"><button id="hold">Hold the card against it</button><button id="rot" hidden>Turn card</button></div>', () => {
        const paint = () => {
          $('grid').innerHTML = `<i style="${corner[puzzle.turnTo]};color:#1c4055">${fish}</i>` + puzzle.letters.map((l, i) => `<span class="${on ? puzzle.holes[k].includes(i) ? 'hole' : 'shut' : ''}">${l}</span>`).join('') + (on ? `<i style="${corner[k]};transform:translate(${k === 0 || k === 3 ? 22 : -22}px,0);color:#6d4a2c">${fish}</i>` : '');
          $('out').textContent = on ? 'Dark fish: on the wall. Brown fish: on the card.' : 'Reads like nonsense.';
        };
        paint();
        $('hold').onclick = () => { if (!has('card')) { $('out').textContent = 'I have nothing that would fit over it.'; return; } on = !on; $('rot').hidden = !on; $('hold').textContent = on ? 'Take the card away' : 'Hold the card against it'; paint(); };
        $('rot').onclick = () => { k = (k + 1) % 4; sound.tap(); paint(); };
      });
    },

    /* ---------------- outside ---------------- */
    'Blue chair': () => { if (game.torch === 'uv') write('Blue chair under UV light', 'The store reads the car backwards.'); say(game.torch === 'uv' ? 'Glowing writing under the seat: "THE STORE READS THE CAR BACKWARDS."' : 'A chair, kicked over. Something is painted under the seat, but I cannot read it in this light.'); },
    plate: () => { write('My car', `Number plate: NGT ${puzzle.plate}.`); say(`Number plate: NGT ${puzzle.plate}.`); },
    Car: () => {
      if (has('carKey')) return win();
      write('Note on the car', 'My key hangs in the red store, on the number I had to weigh tonight.');
      card('My car', '<p>Locked. There is a yellow note behind the windscreen wiper:</p><div class="paper">"Moved your key to the red store so nobody drives home before the work is finished. Twelve hooks. Yours is on the number <b>you had to weigh tonight</b>. Wrong key, loud alarm."</div>');
    },
    'Store door left': () => storeLock(), 'Store door right': () => storeLock()
  };
  for (let i = 1; i <= 12; i++) act['key' + i] = () => {
    if (did('carKey')) return say('I already have the right key.');
    if (i === puzzle.digit.scale) { mark('carKey'); give('carKey'); drawClues(); return say('This is mine. Now run to the car.'); }
    sound.alarm(); flicker = 1.5; game.extra += 60; save();
    if (deadly()) startTrap('hide'); else say('An alarm screams from the wall. Wrong key! One minute added.');
  };

  const storeLock = () => { if (did('store')) return; dialCard('Red store', 'A heavy lock with three dials.' + (easy() ? ' Scratched above it: the car, backwards.' : ' The metal is scratched where people tried before.'), ['', '', ''], puzzle.store, () => openDoor(['Store door left', 'Store door right'], 'store', 'The red doors swing open. It smells of paint.')); };

  const gate = () => {
    if (did('gate')) return;
    let v = '';
    card('The gate', `<p>One chain, two locks.</p><div class="hint"><b>Brass padlock.</b> <span id="k1">${did('brass') ? 'Open.' : 'Needs a key.'}</span></div><div class="hint"><b>Letter lock.</b> <span id="k2">${did('letters') ? 'Open.' : 'Five letters.'}</span><input id="word" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false" aria-label="Five letters" ${did('letters') ? 'hidden' : ''}></div><p id="out"></p><div class="row"><button id="useKey" ${did('brass') ? 'hidden' : ''}>Try a key</button><button class="main" id="tryWord" ${did('letters') ? 'hidden' : ''}>Pull letter lock</button></div>`, () => {
      const check = () => { if (did('brass') && did('letters')) { closeCard(); placeThings(); openDoor(['Gate left', 'Gate right'], 'gate', 'The chain falls. The gate is open, and I can see my car.'); placeThings(); } };
      $('useKey').onclick = () => { if (!has('gateKey')) { $('out').textContent = has('smallKey') ? 'The small key is far too small.' : has('ice') ? 'The key is still inside the ice.' : 'I have no key for this.'; return sound.no(); } drop('gateKey'); mark('brass'); sound.open(); $('k1').textContent = 'Open.'; $('useKey').hidden = true; check(); };
      const tryWord = () => { v = $('word').value.toUpperCase().trim(); if (v === puzzle.word) { mark('letters'); sound.open(); $('k2').textContent = 'Open.'; $('word').hidden = $('tryWord').hidden = true; check(); } else $('out').textContent = wrong('It does not open.'); };
      $('tryWord').onclick = tryWord;
      $('word').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') tryWord(); };
    });
  };

  /* ---------------- notebook ---------------- */
  const write = (title, text) => {
    const old = game.book.find(b => b[0] === title);
    if (old) { old[1] = text; return; }
    game.book.push([title, text]);
    $('notes').classList.add('fresh');
  };
  $('notes').onclick = () => card('Notebook', game.book.length ? game.book.map(b => `<div class="entry"><b>${b[0]}</b>\n${b[1]}</div>`).reverse().join('') : '<p>Empty. Clues I read will be written down here.</p>');

  /* The guard's logbook: four pages that tell his story */
  const PAGES = ['',
    'Rounds at twelve, two and four. Nobody leaves before I have checked the gate. That is the job.',
    'They say the job is finished. They bought a camera for the gate. But who checks the camera?',
    'One night this door closed behind me. I knocked until morning. Nobody was doing the rounds.',
    'If you are reading this, you passed my inspection. Go home. I will lock up.'];
  const page = (n, found, dull) => {
    if (did('page' + n)) return say(dull);
    mark('page' + n); write(`Logbook, page ${n} of 4`, PAGES[n]);
    card('A page from a logbook', `<p>${found}</p><div class="paper"><p>${PAGES[n]}</p></div>`);
  };

  const swing = n => { if (trap) return say('It will not open!'); doors[n].open = !doors[n].open; tone(210, 0.6, 0.08, 'sawtooth', 0, 130); };
  const uvReady = room => game.torch === 'uv' && (room !== 'office' || !game.lamps);

  /* Put moved or taken things where the saved game says they are */
  const placeThings = () => {
    node['Ice block'].visible = !did('ice');
    node['Gate chain'].visible = !did('gate');
    node['Flour sack'].userData.slide = did('sack') ? 1 : 0;
  };

  const touch = name => {
    learn('search', 1);
    if (act[name]) return act[name]();
    if (DULL[name]) say(DULL[name]);
  };


  /* ====================================================================
     10b. THE NIGHT GUARD AND HIS TRAPS
     Each trap gives a warning, a time limit and a way to survive. Dying
     sends you back to the last clue you found.
     ==================================================================== */

  const guard = new THREE.Group();
  {
    const cloth = plain('yard', '#16161c', { roughness: 0.95 }, 0.10), skin = plain('yard', '#0a0909', { roughness: 1 }, 0.05), metal = plain('yard', '#b9bdc2', { metalness: 0.6, roughness: 0.25 }, 0.4);
    const part = (g, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); guard.add(o); return o; };
    const ball = new THREE.SphereGeometry(1, 24, 18);
    const coat = new THREE.LatheGeometry([[0.24, 0.12], [0.27, 0.3], [0.21, 0.85], [0.2, 1.05], [0.25, 1.3], [0.2, 1.46], [0.08, 1.53], [0, 1.54]].map(p => new THREE.Vector2(...p)), 28);
    part(coat, cloth, 0, 0, 0, 1, 1, 0.72);
    part(ball, skin, 0, 1.66, 0.01, 0.1, 0.13, 0.115);
    part(new THREE.CylinderGeometry(0.135, 0.115, 0.08, 28), cloth, 0, 1.77, 0);
    part(new THREE.CylinderGeometry(0.12, 0.125, 0.012, 28), metal, 0, 1.735, 0, 0.98, 1, 0.98);
    part(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 24, 1, false, -1.3, 2.6), skin, 0, 1.728, 0.05);
    for (const a of [-1, 1]) { part(ball, cloth, a * 0.23, 1.38, 0, 0.09, 0.1, 0.09); part(new THREE.CylinderGeometry(0.06, 0.05, 0.62, 14), cloth, a * 0.27, 1.07, 0.02); part(new THREE.CylinderGeometry(0.075, 0.07, 0.5, 14), skin, a * 0.09, 0.2, 0); }
    guard.arm = new THREE.Group();
    guard.arm.position.set(0.25, 1.4, 0.05);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.56, 14).translate(0, 0.28, 0), cloth);
    const knife = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.26, 0.035).translate(0, 0.7, 0), metal);
    guard.arm.add(fore, knife); guard.arm.rotation.x = 0.7; guard.arm.visible = false; guard.add(guard.arm);
    guard.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: draw(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,130,1)'); q.addColorStop(0.25, 'rgba(255,150,60,.55)'); q.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), blending: THREE.AdditiveBlending, depthWrite: false }));
    guard.lamp.position.set(-0.32, 0.72, 0.1); guard.lamp.scale.setScalar(0.6); guard.add(guard.lamp);
    guard.traverse(o => { o.raycast = () => {}; });
    guard.visible = false;
    scene.add(guard);
  }
  const showGuard = (x, z, face, lamp = true) => { guard.visible = true; guard.position.set(x, floorAt(x, z), z); guard.rotation.set(0, face, 0); guard.lamp.visible = lamp; guard.arm.visible = false; };

  let maskMesh = null, blackout = 0;
  const drawMask = () => {
    if (maskMesh && maskMesh.parent) maskMesh.parent.remove(maskMesh);
    if (did('mask')) return;
    maskMesh = put('second', new THREE.SphereGeometry(0.075, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), plain('second', '#d8d4c8'), [S1 - 0.05, 1.27, 1.25], [0, 0, Math.PI / 2], 'mask');
    maskMesh.scale.set(1.1, 0.7, 0.85);
    tapBox('second', 0.14, 0.24, 0.26, [S1 - 0.08, 1.27, 1.25], 'mask');
  };

  const LIMIT = { gas: [65, 45], cold: [60, 42], hide: [17, 12], round: [11, 11] };
  const WARN = { gas: 'Tear gas! Cover your nose', cold: 'Freezing! Find the release', hide: 'He is coming. Hide!', round: 'Footsteps. Dark and still' };

  const startTrap = kind => {
    trap = { kind, t: 0, max: LIMIT[kind][hard() ? 1 : 0], hidden: false, beat: 0, foot: 0 };
    if (kind === 'gas') { doors['Second door'].open = false; sound.hiss(); setTimeout(() => say(has('mask') ? 'Gas! The door slams. I have the nose cover, quickly!' : 'Gas! The door slams shut. I need something over my nose. Now!'), 60); if (has('mask')) setTimeout(wearMask, 1200); }
    if (kind === 'cold') { doors['Cold door'].open = false; sound.slam(); setTimeout(() => say('The door slams behind me! There must be a release in here.'), 60); }
    if (kind === 'hide') say('An alarm! Someone is running this way. I must hide behind something big.');
    if (kind === 'round') { closeCard(); me.way = []; sound.zap(); say('The lamps die. Footsteps. He looks for light and movement.'); }
  };
  const endTrap = () => { trap = null; guard.visible = false; $('danger').hidden = true; $('tip').style.visibility = ''; };
  const wearMask = () => { if (!trap || trap.kind !== 'gas') return; endTrap(); drop('mask'); mark('gasDone'); doors['Second door'].open = true; sound.open(); say('I press it to my face and breathe. The gas thins out and the door clicks open. In my hand: a brown card with five square holes.'); };

  const DEATHS = {
    gas: ['The air turned to fire', 'You never found the nose cover. It hangs in the workshop, under the orange cable.'],
    cold: ['The cold took you', 'Nobody heard you knock. The green box told you where the release is.'],
    round: ['He saw you', 'He looks for light and movement. Switch the torch off and stand still.'],
    hide: ['He found you by the keys', 'When the alarm rings, get behind the tyres.'],
    shock: ['Wet hands', 'The sticker said dry hands only. A cloth would have helped.']
  };

  const die = kind => {
    const stab = kind === 'round' || kind === 'hide';
    trap = null; playing = false; me.way = []; joy.x = joy.y = 0;
    $('danger').hidden = true; $('veil').hidden = true; $('say').hidden = true;
    document.body.classList.remove('carding');
    if (stab) {
      // He is suddenly right in front of you
      const d = V(0, 0, 0); camera.getWorldDirection(d); d.y = 0; d.normalize();
      guard.visible = true; guard.lamp.visible = false; guard.arm.visible = true;
      guard.position.set(camera.position.x + d.x * 0.78, camera.position.y - 1.62, camera.position.z + d.z * 0.78);
      guard.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
      camera.rotation.set(0.02, me.yaw, 0, 'YXZ');
      torch.intensity = 2.2; blackout = 0; lunge = 0.001; sound.scream();
    } else sound[kind === 'shock' ? 'zap' : 'thud']();
    const h = $('harm');
    setTimeout(() => { h.className = 'dead'; h.style.opacity = 1; sound.thud(); }, stab ? 850 : 250);
    setTimeout(() => {
      guard.visible = false; lunge = 0;
      $('top').hidden = $('low').hidden = $('side').hidden = $('dot').hidden = $('stick').hidden = $('hands').hidden = true;
      document.body.classList.add('title');
      $('card').innerHTML = `<h2>${DEATHS[kind][0]}</h2><p>${DEATHS[kind][1]}</p><p>You wake up again at the last clue you found. One minute was added.</p><div class="row"><button class="main" id="wake">Wake up</button></div>`;
      $('veil').hidden = false;
      speak(DEATHS[kind].join('. '));
      const back = { ...JSON.parse(check), time: game.time, extra: game.extra + 60, deaths: game.deaths + 1, hints: game.hints, wet: 0 };
      try { store.setItem(KEY, JSON.stringify(back)); } catch (e) { /* private window */ }
      $('wake').onclick = () => { load(back); enter(); say('I am still here. I know that clue already.'); };
    }, stab ? 2100 : 1500);
  };
  let lunge = 0, sight = null;

  /* Everything the guard and the traps do, frame by frame */
  const haunt = dt => {
    const harm = $('harm');
    if (game.wet > 0) game.wet -= dt;
    blackout += ((trap && trap.kind === 'round' ? 1 : 0) - blackout) * Math.min(1, dt * 4);
    if (lunge) { lunge = Math.min(1, lunge + dt * 2.6); guard.arm.rotation.x = 0.2 + lunge * 1.5; guard.position.y += dt * 0.02; return; }
    if (!playing) return;

    if (!trap) {
      harm.style.opacity = Math.max(0, harm.style.opacity - dt * 0.7);
      // Quiet sightings: he is there until you look at him for a moment
      if (game.scares && !sight) {
        const room = roomAt(me.x, me.z);
        if (did('door') && !did('seen1') && room === 'yard' && me.z < 2.7) sight = ['seen1', 0.55, 4.7];
        else if (did('gate') && !did('seen2') && me.z > 3.4) sight = ['seen2', -6.2, 11.6];
      }
      if (sight) {
        const [k, x, z] = sight;
        showGuard(x, z, Math.atan2(me.x - x, me.z - z), true);
        const d = V(0, 0, 0); camera.getWorldDirection(d);
        const l = Math.hypot(x - me.x, z - me.z), facing = (d.x * (x - me.x) + d.z * (z - me.z)) / l;
        if (facing > 0.9) sight[3] = (sight[3] || 0) + dt;
        if (sight[3] > 1.3 || l < 1.8) { guard.visible = false; sight = null; game.did[k] = true; setCheck(); sound.whisper(); say(k === 'seen1' ? 'Someone was standing behind the gate.' : 'Under the lamp. Was that a man in a cap?'); }
      }
      // His rounds: after the power comes on, and after the ice has melted
      if (deadly() && $('veil').hidden && !sight) {
        const due = did('power') && !did('round1') ? 'round1' : did('melted') && !did('round2') ? 'round2' : null;
        if (due) { game.wait = (game.wait || 0) + dt; if (game.wait > (due === 'round1' ? 16 : 9)) { game.wait = 0; startTrap('round'); trap.due = due; } }
      }
      return;
    }

    trap.t += dt; trap.beat -= dt;
    const left = clamp(1 - trap.t / trap.max, 0, 1);
    if (trap.beat <= 0) { trap.beat = 0.5 + left * 0.5; sound.heart(); }
    $('danger').hidden = false; $('tip').style.visibility = 'hidden';
    $('danger').firstElementChild.textContent = trap.hidden ? 'Do not make a sound' : WARN[trap.kind];
    $('danger').querySelector('i').style.width = left * 100 + '%';

    if (trap.kind === 'gas' || trap.kind === 'cold') {
      harm.className = trap.kind; harm.style.opacity = 0.15 + (1 - left) * 0.75;
      if (trap.kind === 'gas' && !calm) { camera.rotation.z = Math.sin(clock * 1.7) * 0.035 * (1 - left); }
      if (trap.kind === 'gas' && Math.floor(trap.t / 4) !== trap.cough) { trap.cough = Math.floor(trap.t / 4); sound.cough(); }
      if (left <= 0) die(trap.kind);
    } else if (trap.kind === 'round') {
      trap.foot -= dt; if (trap.foot <= 0) { trap.foot = 0.62; sound.boot(0.15 + 0.5 * Math.sin(Math.PI * clamp(trap.t / trap.max, 0, 1))); }
      const k = clamp((trap.t - 2.5) / 7.5, 0, 1), side = roomAt(me.x, me.z) === 'yard' && me.x < 0 ? 0.75 : -0.75;
      if (k > 0) showGuard(side, 2.7 - k * 3.5, Math.PI, true);
      guard.position.y += Math.abs(Math.sin(trap.t * 5)) * 0.02;
      if (trap.t > 4 && (game.torch !== 'off' || me.moving)) return die('round');
      if (trap.t >= trap.max) { const due = trap.due; endTrap(); mark(due); say('The steps fade. The lamps come back. He walked right past me.'); }
    } else if (trap.kind === 'hide') {
      trap.foot -= dt; if (trap.foot <= 0) { trap.foot = trap.hidden ? 0.6 : 0.34; sound.boot(0.2 + (1 - left) * 0.5); }
      if (trap.hidden) { if (trap.t > 1.5) showGuard(6.25, -1.2, Math.PI, true); if (trap.t > 6.5) { endTrap(); say('He looks at the hooks, sighs, and leaves. Now, which number did I weigh?'); } }
      else if (left <= 0) die('hide');
    }
  };


  /* ====================================================================
     11. HINTS
     The first unfinished step decides which hint you get.
     ==================================================================== */

  const STEPS = [
    [() => did('blade'), 'Read the notices on the wall. Rule 2 is worth obeying.', 'Tap the black boots on the floor beside the sink.'],
    [() => did('batteries'), 'Someone complains about a remote on the notices.', 'Tap the white remote on the back wall, below the air conditioner.'],
    [() => did('parcel'), 'Tape gives up when it meets something sharp.', 'Select the blade, then tap the orange parcel on the steel table.'],
    [() => has('uv'), 'Two things in your bag belong together.', 'Tap the batteries, then tap the dead torch.'],
    [() => did('sack'), 'Rule 3 on the notice talks about spills.', 'Tap the sack on the floor near the door.'],
    [() => did('weight'), 'A very small key opens something very small.', 'Tap the desk and open the bottom drawer.'],
    [() => did('weighed'), 'The brass weight lost its number. Something here can give it back.', 'Select the brass weight, then tap the green scale.'],
    [() => did('door'), 'Four digits: the scale, the glowing prints on the poster, the router blinks, and the fan at full speed. Turn the lamps off, use UV light and look at the ceiling for the order.', () => `The code is ${puzzle.door}.`],
    [() => did('second'), 'Someone walked across the courtyard. UV light still sees the steps. Up means towards the cold room.', () => `From the ring: ${puzzle.steps.map(k => ({ U: 'up', D: 'down', L: 'left', R: 'right' })[k]).join(', ')}.`],
    [() => did('power'), 'The load sheet on the wall lists every machine. Breaker 1 is the biggest load. Make the total match the screen.', () => `Switch on breakers ${[0, 1, 2, 3, 4, 5].filter(i => puzzle.breakers >> (5 - i) & 1).map(i => i + 1).join(', ')}.`],
    [() => did('coldOpen'), 'Tune the radio to the time on the stopped clock. Turn its long and short signals into two digits with the chart. That is a temperature.', () => `Radio ${puzzle.station.toFixed(1)}. Set the green box in the courtyard to minus ${puzzle.cold}.`],
    [() => did('card'), 'The dots on the cabinet have the same colours as the marbles.', () => `The cabinet opens with ${puzzle.cabinet}.`],
    [() => did('wiped'), 'The frosted panel in the cold room needs something dry. There was one on a chair.', 'Take the white cloth from the office chair, select it, then tap the frosted panel.'],
    [() => did('ice'), 'Not all ice in the cold room is empty.', 'Take the block at the front of the right-hand shelf.'],
    [() => did('melted'), 'Warm water is closer than you think.', 'Select the ice and tap the sink in the office.'],
    [() => did('gate'), 'Lay the punched card over the letters so that both fish share a corner. Read from the top.', () => `The word is ${puzzle.word}. The brass padlock takes the gate key.`],
    [() => did('store'), 'The blue chair outside has something to say under UV light. Then look at the back of the car.', () => `The store opens with ${puzzle.store}.`],
    [() => did('carKey'), 'The note on the car remembers something you put on the green scale.', () => `Take key number ${puzzle.digit.scale}.`],
    [() => false, 'You have the key.', 'Tap the car.']
  ];

  $('hint').onclick = () => {
    if (trap) return say({ gas: 'Look on the workshop wall, under the orange cable.', cold: 'A green knob, low on the wall next to the door.', round: 'Torch off. Do not move.', hide: 'The tyres. Get behind them.' }[trap.kind]);
    const [nudge, tell] = easy() ? [0, 0] : hard() ? [60, 180] : [30, 120];
    const i = STEPS.findIndex(s => !s[0]()), used = game.hints[i] || 0, text = k => (typeof STEPS[i][k] === 'function' ? STEPS[i][k]() : STEPS[i][k]);
    card('Hint', `<p>${easy() ? 'Hints are free on Easy.' : `A nudge adds ${nudge} seconds. The answer adds ${tell / 60} more minutes.`}</p><div id="hl">${used > 0 ? `<div class="hint">${text(1)}</div>` : ''}${used > 1 ? `<div class="hint">${text(2)}</div>` : ''}</div><div class="row"><button class="main" id="more" ${used > 1 ? 'hidden' : ''}>${used ? 'Show the answer' : 'Give me a nudge'}</button></div>`, () => {
      $('more').onclick = () => { game.hints[i] = (game.hints[i] || 0) + 1; game.extra += game.hints[i] === 1 ? nudge : tell; save(); $('hint').onclick(); };
    });
  };

  $('menu').onclick = () => card('Paused', `<p>Use the stick or tap the floor to walk, and drag to look. Tap a thing to search it, or point the dot at it and press Search. To use an item, tap it on the left, then tap the place. Keyboard: W A S D, and E to search. Your game is saved in this browser.</p><div class="row"><button id="big" aria-pressed="${help.big}">Bigger text</button><button id="voice" aria-pressed="${help.voice}">Read aloud</button></div><div class="row"><button id="snd">${mute ? 'Sound on' : 'Sound off'}</button><button id="again">Start again</button></div>`, () => {
    $('big').onclick = () => { help.big = !help.big; $('big').setAttribute('aria-pressed', help.big); setHelp(); };
    $('voice').onclick = () => { help.voice = !help.voice; $('voice').setAttribute('aria-pressed', help.voice); setHelp(); if (help.voice) speak('I will read the messages to you.'); else if (window.speechSynthesis) speechSynthesis.cancel(); };
    $('snd').onclick = () => { mute = !mute; if (master) master.gain.value = mute ? 0 : 0.5; $('snd').textContent = mute ? 'Sound on' : 'Sound off'; };
    $('again').onclick = () => { if ($('again').dataset.sure) { playing = false; $('top').hidden = $('low').hidden = $('side').hidden = true; chooseLevel(); } else { $('again').dataset.sure = 1; $('again').textContent = 'Lose progress and restart'; } };
  });


  /* ====================================================================
     12. TOUCH, MOUSE AND KEYS
     ==================================================================== */

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), keys = new Set();
  let press = null;

  const hitAt = (px, py) => {
    const r = canvas.getBoundingClientRect();
    mouse.set((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2);
    ray.setFromCamera(mouse, camera);
    const list = ray.intersectObjects([...Object.values(zone).filter(g => g.visible), always], true).filter(h => { let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true; });
    const ok = list[0];
    // A clue painted on the floor should not stop you from walking there
    return ok && ok.object.userData.act === 'floor' ? { ...ok, object: { userData: { floor: true } } } : ok;
  };

  const walkTo = (x, z, then) => { me.way = findWay([me.x, me.z], [x, z]); me.then = then || null; };

  /* The floor cursor: a soft ring where you will walk. With a mouse it also
     follows the pointer across the floor. */
  const ringMark = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb35c', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  ringMark.raycast = () => {};
  ringMark.renderOrder = 5;
  scene.add(ringMark);
  let ringGoal = 0;
  const ringAt = (x, z, strength) => { ringMark.position.set(x, floorAt(x, z) + 0.03, z); ringGoal = strength; };

  /* Turn towards something you walked up to */
  const lookAtPoint = p => { me.face = [Math.atan2(me.x - p.x, me.z - p.z), clamp(Math.atan2(p.y - me.y, Math.hypot(p.x - me.x, p.z - me.z)), -1.2, 1.2)]; };

  const useful = h => { const n = h && h.object.userData.act; return n && !h.object.userData.floor && (act[n] || DULL[n]) ? n : null; };
  const reach = h => Math.hypot(h.point.x - me.x, h.point.z - me.z);

  const press_ = h => {
    if (!h || (trap && trap.hidden)) return;
    if (h.object.userData.floor) { walkTo(h.point.x, h.point.z); const end = me.way[me.way.length - 1]; if (end) ringAt(end[0], end[1], 0.95); return; }
    const name = useful(h);
    if (!name) return;
    if (reach(h) < 1.75 || name === 'ceiling') return touch(name);
    // Too far: walk up to it, turn to it, then try again
    walkTo(h.point.x, h.point.z, () => { lookAtPoint(h.point); if (reach(h) < 1.9) touch(name); else say('I cannot reach that from here.'); });
  };

  // One finger looks and taps, another can hold the stick at the same time
  canvas.addEventListener('pointerdown', e => {
    startSound();
    if (!playing || press) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, touch: e.pointerType !== 'mouse' };
  });
  let hoverAt = 0;
  addEventListener('pointermove', e => {
    if (!press) {
      if (playing && e.pointerType === 'mouse' && e.target === canvas && performance.now() > hoverAt && !me.way.length) {
        hoverAt = performance.now() + 70;
        const h = hitAt(e.clientX, e.clientY);
        canvas.style.cursor = useful(h) ? 'pointer' : 'default';
        if (h && h.object.userData.floor && canStand(h.point.x, h.point.z)) ringAt(h.point.x, h.point.z, 0.45); else ringGoal = 0;
      }
      return;
    }
    if (e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) press.moved = true;
    if (press.moved) {
      const k = camera.fov / innerHeight * Math.PI / 180 * (press.touch ? 1.75 : 1.2);
      const dx = (e.clientX - press.lx) * k;
      me.yaw += dx; me.pitch = clamp(me.pitch + (e.clientY - press.ly) * k, -1.35, 1.42);
      me.face = null; learn('look', Math.abs(dx));
    }
    press.lx = e.clientX; press.ly = e.clientY;
  });
  addEventListener('pointercancel', e => { if (press && e.pointerId === press.id) press = null; });
  addEventListener('pointerup', e => {
    if (!press || e.pointerId !== press.id) return;
    const p = press; press = null;
    if (!p.moved && playing && $('veil').hidden) press_(hitAt(p.x, p.y));
  });

  /* The stick */
  let thumb = null;
  const stick = $('stick'), knob = stick.firstElementChild;
  const steer = e => {
    const b = stick.getBoundingClientRect(), r = b.width / 2, x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r, l = Math.max(1, Math.hypot(x, y));
    joy.x = Math.abs(x / l) < 0.12 ? 0 : x / l; joy.y = Math.abs(y / l) < 0.12 ? 0 : y / l;
    knob.style.transform = `translate(${x / l * 36}px, ${y / l * 36}px)`;
  };
  stick.addEventListener('pointerdown', e => { startSound(); thumb = e.pointerId; stick.setPointerCapture(e.pointerId); steer(e); e.preventDefault(); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === thumb) steer(e); });
  const letGo = () => { thumb = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => stick.addEventListener(n, letGo));

  /* The Search button works on whatever the dot in the middle points at */
  let aimed = null, aimAt = 0;
  const takeAim = now => {
    if (now < aimAt || !playing || !$('veil').hidden) return;
    aimAt = now + 160;
    const h = hitAt(innerWidth / 2, innerHeight / 2);
    aimed = useful(h) && (reach(h) < 2.3 || useful(h) === 'ceiling') ? h : null;
    $('dot').classList.toggle('on', !!aimed); $('use').classList.toggle('on', !!aimed);
  };
  const search = () => { if (!playing || !$('veil').hidden || (trap && trap.hidden)) return; aimAt = 0; takeAim(1); if (aimed) touch(useful(aimed)); else say('Nothing to search there. Point the dot at something close.'); };
  $('use').onclick = search;

  /* ---------------- the first minute ---------------- */
  const coarse = matchMedia('(pointer: coarse)').matches;
  const LESSON = [
    ['walk', 1.2, coarse ? 'Push the stick to walk. You can also tap the floor.' : 'Walk with W A S D, or click the floor.'],
    ['look', 0.9, coarse ? 'Drag anywhere on the picture to look around.' : 'Drag with the mouse to look around.'],
    ['search', 1, coarse ? 'Point the dot at something close and press Search, or just tap the thing.' : 'Click things to search them, or press E.']
  ];
  let lesson = -1, learned = 0;
  const teach = n => { lesson = n; learned = 0; $('tip').hidden = !LESSON[n]; if (LESSON[n]) $('tip').textContent = LESSON[n][2]; };
  const learn = (what, amount) => {
    if (lesson < 0 || !LESSON[lesson] || LESSON[lesson][0] !== what) return;
    learned += amount;
    if (learned >= LESSON[lesson][1]) { teach(lesson + 1); if (!LESSON[lesson]) { lesson = -1; try { store.setItem(KEY + '-taught', 1); } catch (e) { /* private window */ } } }
  };

  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'Escape') return closeCard(); if (e.key.toLowerCase() === 'e' && !e.repeat && $('veil').hidden) return search(); keys.add(e.key.toLowerCase()); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());


  /* ====================================================================
     13. THE NIGHT, FRAME BY FRAME
     ==================================================================== */

  const MOVES = [['w', 0, -1], ['arrowup', 0, -1], ['s', 0, 1], ['arrowdown', 0, 1], ['a', -1, 0], ['d', 1, 0]];
  let clock = 0, escape = null, wasDot = false;

  /* Blink pattern: n flashes, then a rest */
  const blinks = (t, n) => { const c = t % (n * 0.46 + 2.2); return c < n * 0.46 && c % 0.46 < 0.2; };

  /* Two digits in long and short signals. Returns true while the light is on */
  const signal = t => {
    const list = [];
    [...String(puzzle.cold)].forEach(d => { [...MORSE[d]].forEach(c => list.push([1, c === '.' ? 0.16 : 0.5], [0, 0.18])); list.push([0, 1.1]); });
    list.push([0, 2.2]);
    const total = list.reduce((a, l) => a + l[1], 0);
    let c = t % total;
    for (const [on, l] of list) { if (c < l) return !!on; c -= l; }
    return false;
  };

  const step = dt => {
    clock += dt;

    if (playing && !escape) {
      game.time += dt;
      const total = Math.floor(game.time + game.extra);
      $('clock').textContent = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

      // Keys first, otherwise follow the path from the last tap
      let mx = 0, mz = 0;
      if ($('veil').hidden) MOVES.forEach(([k, x, z]) => { if (keys.has(k)) { mx += x; mz += z; } });
      if ($('veil').hidden) { mx += joy.x; mz += joy.y; }
      if (trap && trap.hidden) { mx = mz = 0; me.way = []; }
      if (keys.has('arrowleft')) me.yaw += dt * 1.8;
      if (keys.has('arrowright')) me.yaw -= dt * 1.8;
      const pace = 2.9 * dt * (mx || mz ? clamp(Math.hypot(mx, mz), 0.35, 1) : 1);
      let gone = 0;
      if (mx || mz) {
        me.way = []; me.then = null; me.face = null;
        const l = Math.hypot(mx, mz), c = Math.cos(me.yaw), s = Math.sin(me.yaw), dx = (mx * c + mz * s) / l * pace, dz = (mz * c - mx * s) / l * pace;
        if (canStand(me.x + dx, me.z)) { me.x += dx; gone = pace; }
        if (canStand(me.x, me.z + dz)) { me.z += dz; gone = pace; }
      } else if (me.way.length) {
        const [x, z] = me.way[0], d = Math.hypot(x - me.x, z - me.z);
        if (d <= pace) { me.x = x; me.z = z; me.way.shift(); } else { me.x += (x - me.x) / d * pace; me.z += (z - me.z) / d * pace; }
        gone = pace;
      }
      if (!me.way.length && me.then) { const f = me.then; me.then = null; f(); }
      me.moving = gone > 0; learn('walk', gone);
      if (!me.way.length && ringGoal > 0.9) ringGoal = 0;
      if (me.face) {
        const turn = Math.atan2(Math.sin(me.face[0] - me.yaw), Math.cos(me.face[0] - me.yaw)), k = Math.min(1, dt * 7);
        me.yaw += turn * k; me.pitch += (me.face[1] - me.pitch) * k;
        if (Math.abs(turn) < 0.01) me.face = null;
      }
      me.stride += gone;
      if (me.stride > 0.75) { me.stride = 0; sound.step(); }

      const ground = floorAt(me.x, me.z) + (trap && trap.hidden ? 0.62 : EYE) + (calm ? 0 : Math.sin(me.stride / 0.75 * Math.PI) * 0.018);
      me.y += (ground - me.y) * Math.min(1, dt * 9);
      camera.position.set(me.x, me.y, me.z);
      camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
      game.at = [me.x, me.z]; game.look = [me.yaw, me.pitch];
    }

    ringMark.material.opacity += (ringGoal - ringMark.material.opacity) * Math.min(1, dt * 9);
    ringMark.scale.setScalar(1 + Math.sin(clock * 4) * 0.08);
    haunt(dt);

    for (const k in doors) { const d = doors[k], a = d.open ? d.wide : d.shut; d.h.rotation.y += (a - d.h.rotation.y) * (calm ? 1 : Math.min(1, dt * 3.2)); }
    const sack = node['Flour sack'], slide = sack.userData.slide || 0;
    sack.userData.home = sack.userData.home || sack.position.clone();
    sack.position.z += (sack.userData.home.z - slide * 0.55 - sack.position.z) * Math.min(1, dt * 4);

    // Only draw the rooms that can be seen from here
    const room = roomAt(camera.position.x, camera.position.z);
    const gap = { office: 'Office door', second: 'Second door', cold: 'Cold door', store: 'Store door left' };
    const ajar = r => Math.abs(doors[gap[r]].h.rotation.y - doors[gap[r]].shut) > 0.02;
    zone.yard.visible = room === 'yard' || ajar(room);
    for (const r in gap) zone[r].visible = room === r || (zone.yard.visible && ajar(r));

    // Lamps: weak bulbs that sometimes stutter
    flicker = Math.max(0, flicker - dt);
    const shaky = calm ? 1 : flicker > 0 ? (Math.sin(clock * 15) > -0.2 ? 1 : 0.2) : Math.sin(clock * 0.7) > 0.985 ? 0.35 : 1;
    const lampsUp = 1 - blackout, officeOn = game.lamps ? shaky * lampsUp : 0, powered = did('power') ? shaky * lampsUp : 0;
    glow.yard.value.setScalar(1 - blackout * 0.72);
    glow.office.value.setRGB(0.02 + officeOn, 0.024 + officeOn, 0.035 + officeOn);
    glow.second.value.setRGB(0.012 + powered, 0.013 + powered, 0.02 + powered);
    glow.cold.value.setRGB(0.03 + powered, 0.04 + powered, 0.06 + powered);
    glow.store.value.setRGB(0.9, 0.9, 0.9);
    lampGlow.forEach(([m, z, p]) => { m.emissiveIntensity = p * (z === 'office' ? officeOn : z === 'yard' ? lampsUp : powered); });

    // Torch and ultraviolet ink
    const uv = game.torch === 'uv';
    torch.color.set(uv ? '#5a22ff' : '#fff1d8');
    if (!lunge) torch.intensity = game.torch === 'off' || (trap && trap.hidden) ? 0 : uv ? 3 : 1.55;
    camera.getWorldPosition(uvLight.eye.value);
    camera.getWorldDirection(uvLight.dir.value);
    uvLight.on.value = uv ? 1 : 0;
    uvMarks.forEach(([m, r]) => { m.uniforms.dark.value = r === 'office' && game.lamps ? 0 : 1; });

    // Fan
    fanSpeed += ((fanOn ? 24 : 0) - fanSpeed) * Math.min(1, dt * 1.4);
    if (fanOn || fanSpeed > 0.05) node.fanblades.rotation.z -= dt * fanSpeed;
    const fast = clamp((fanSpeed - 13) / 8, 0, 1);
    fanWhole.visible = fast > 0; fanWhole.children[0].material.opacity = fast * 0.82; fanWhole.children[1].material.opacity = fast * 0.95; node.fanblades.visible = fast < 0.8;

    // Router and radio
    const lit = blinks(clock, puzzle.digit.wifi);
    routerLight.material.color.set(lit ? '#5cff96' : '#06200f');
    const tuned = did('power') && listening && Math.abs(radioAt - puzzle.station) < 0.05, dot = tuned && signal(clock);
    radioLight.material.color.set(dot ? '#ff5a3c' : '#2a0505');
    if (staticGain) staticGain.gain.value = listening ? (tuned ? 0.02 : 0.11) : 0;
    if (dot && !wasDot && audio) { beep = audio.createOscillator(); const g = audio.createGain(); beep.frequency.value = 640; g.gain.value = 0.2; beep.connect(g).connect(master); beep.start(); }
    if (!dot && wasDot && beep) { beep.stop(); beep = null; }
    wasDot = dot;
    const b = $('blink');
    if (b) b.style.background = listening ? (dot ? '#ff5a3c' : '#401010') : (lit ? '#2be36c' : '#123d22');

    if (escape) escape(dt);
  };
  let beep = null;


  /* ====================================================================
     14. START, FINISH AND THE DRAW LOOP
     ==================================================================== */

  const clockText = s => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;

  const win = () => {
    game.done = true; save();
    playing = false; me.way = []; $('low').hidden = $('top').hidden = $('side').hidden = $('dot').hidden = $('stick').hidden = $('hands').hidden = $('tip').hidden = true; $('say').hidden = true;
    sound.engine();
    const on = [];
    node.Car.traverse(o => { if (o.isMesh && o.material.emissive && !o.userData.made) on.push(o.material); });
    on.forEach(m => { if (m.emissive.r || m.emissive.g) m.emissiveIntensity = 6; });
    const from = camera.position.clone(), goal = V(-1.6, 0.75, 9.4), start = node.Car.position.x;
    let t = 0;
    camera.rotation.order = 'YXZ';
    escape = dt => {
      t += dt;
      const k = Math.min(1, t / 1.6), s = k * k * (3 - 2 * k), run = Math.max(0, t - 2);
      camera.position.lerpVectors(from, goal, s);
      node.Car.position.x = start + run * run * 1.9;
      camera.lookAt(node.Car.position.x * 0.8 + 0.4, 0.3, 6.4);
      if (t > 6.2) {
        escape = null;
        const total = game.time + game.extra, hints = Object.values(game.hints).reduce((a, b) => a + b, 0);
        let best = total; try { best = Math.min(total, +store.getItem(KEY + '-best') || 1e9); store.setItem(KEY + '-best', best); } catch (e) { /* private window */ }
        const rank = total < 1500 ? 'Ghost of the gate' : total < 2700 ? 'Master of locks' : total < 4200 ? 'Night watcher' : 'Survivor';
        const pages = [1, 2, 3, 4].every(n => did('page' + n)), beat = game.rival && total < game.rival;
        const code = makeCode(), local = !/^https?:/.test(location.protocol) || !!window.claude;
        const text = () => `I escaped Night shift in ${clockText(total)} on ${game.level}. Can you beat me? ${local ? 'Challenge code: ' + code : location.origin + location.pathname + '#' + code}`;
        $('card').innerHTML = `<h2>You are out</h2><p>${pages ? 'In the mirror, an old man in a cap checks the gate, lifts his hand, and turns off the lamp. His round is finished.' : 'The gate shrinks in the mirror. Somebody is standing behind it. You did not learn his whole story.'}</p>
          <div class="hint"><b>${rank}</b><br>Time: ${clockText(total)}, ${game.level}<br>Deaths: ${game.deaths}. Hints: ${hints}. Pages: ${[1, 2, 3, 4].filter(n => did('page' + n)).length} of 4<br>${game.rival ? (beat ? 'You beat your friend by ' + clockText(game.rival - total) + '!' : 'Your friend is still faster by ' + clockText(total - game.rival) + '.') : 'Best time here: ' + clockText(best)}</div>
          <a class="wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text())}">Challenge a friend on WhatsApp</a>
          <div class="row"><button id="copy">Copy challenge</button><button class="main" id="again">Play again</button></div>`;
        $('veil').hidden = false; document.body.classList.add('title');
        $('copy').onclick = () => navigator.clipboard.writeText(text()).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = code; });
        $('again').onclick = () => chooseLevel();
      }
    };
  };

  const load = g => {
    game = { ...fresh(), ...g };
    // Games saved before the side bar existed only know what is still carried
    if (!game.got.length) game.got = [...game.bag];
    if (!g.level) { game.level = 'hard'; game.scares = false; }          // games from before the levels
    trap = null; sight = null; lunge = 0; guard.visible = false; blackout = 0; $('danger').hidden = true;
    $('harm').className = ''; $('harm').style.opacity = 0; $('tip').style.visibility = '';
    puzzle = makePuzzle(game.seed, game.level);
    held = null; newest = null; fanOn = false; slips = 0; escape = null;
    node.Car.position.x = 3.1;
    for (const k in doors) doors[k].open = false;
    doors['Side net door'].open = true;
    for (const [f, l] of [['door', ['Office door']], ['second', ['Second door']], ['coldOpen', ['Cold door']], ['gate', ['Gate left', 'Gate right']], ['store', ['Store door left', 'Store door right']]]) if (game.did[f]) l.forEach(n => { doors[n].open = true; });
    for (const k in doors) doors[k].h.rotation.y = doors[k].open ? doors[k].wide : doors[k].shut;
    [me.x, me.z] = game.at; [me.yaw, me.pitch] = game.look;
    me.y = floorAt(me.x, me.z) + EYE; me.way = [];
    camera.position.set(me.x, me.y, me.z); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    drawClues(); placeThings(); drawBag();
    check = JSON.stringify(game);
  };

  const enter = () => { playing = true; startSound(); $('veil').hidden = true; document.body.classList.remove('title', 'carding'); $('top').hidden = $('low').hidden = $('side').hidden = $('dot').hidden = $('stick').hidden = $('hands').hidden = false; };
  /* A challenge code holds the seed, the level and the time to beat, so a
     friend gets exactly the same game. No database is needed. */
  const LETTER = { easy: 'e', normal: 'n', hard: 'h' };
  const makeCode = () => `c-${game.seed.toString(36)}-${LETTER[game.level]}${game.scares ? 1 : 0}-${Math.floor(game.time + game.extra).toString(36)}`;
  const readCode = text => {
    const m = /c-([0-9a-z]{1,7})-([enh])([01])-([0-9a-z]{1,5})/i.exec(text || '');
    if (!m) return null;
    const seed = parseInt(m[1], 36);
    return seed > 0 && seed < 2147483647 ? { seed, level: Object.keys(LETTER).find(k => LETTER[k] === m[2].toLowerCase()), scares: m[3] === '1', rival: parseInt(m[4], 36) } : null;
  };

  const newGame = (o = {}) => {
    load({ ...fresh(), ...o }); save(); enter(); flicker = 1;
    say('My head hurts. I fell asleep at the desk, and now the door is locked.', 9000);
    let taught = null; try { taught = store.getItem(KEY + '-taught'); } catch (e) { /* private window */ }
    if (!taught) teach(0);
  };

  /* Choosing how hard the night will be */
  const chooseLevel = o => {
    document.body.classList.add('title');
    $('card').innerHTML = `<h2>How brave are you?</h2><div id="levels">
      <button data-l="easy"><b>Easy</b>No traps. Clearer clues and free hints.</button>
      <button data-l="normal"><b>Normal</b>Traps can kill you, but you get more time.</button>
      <button data-l="hard"><b>Hard</b>Traps are fast and hints cost more.</button></div>
      <div class="row"><button id="scare" aria-pressed="true">Scares and traps on</button></div><p>Sudden sounds and a dark figure. Best with headphones.</p>`;
    $('veil').hidden = false;
    let scares = true;
    $('scare').onclick = () => { scares = !scares; $('scare').setAttribute('aria-pressed', scares); $('scare').textContent = scares ? 'Scares and traps on' : 'Scares and traps off'; };
    $('levels').onclick = e => { const b = e.target.closest('button'); if (b) newGame({ level: b.dataset.l, scares }); };
  };

  const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 80 : 66; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize);

  /* If the picture is slow for a few seconds, draw fewer pixels. This keeps
     walking smooth on cheaper phones. */
  const sharp = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.4), 1, 0.75];
  let level = 0, slow = 0;
  const watchSpeed = ms => {
    slow = clamp(slow + (ms > 38 ? 1 : ms < 26 ? -1.5 : 0), 0, 90);
    if (slow >= 90 && level < sharp.length - 1) { slow = 0; level++; renderer.setPixelRatio(sharp[level]); resize(); }
  };

  let last = performance.now(), saveAt = 0;
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    if (playing) watchSpeed(now - last);
    last = now;
    step(dt);
    takeAim(now);
    if (playing && now > saveAt) { saveAt = now + 5000; save(); }
    if (!document.hidden) renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };

  const ready = kept => Promise.all([loadAround('in'), loadAround('out'), document.fonts ? document.fonts.load('800 40px Overpass').catch(() => 0) : 0]).then(() => {
    buildScene();
    resize();
    const old = kept && kept.seed ? kept : saved && !saved.done && saved.time > 5 ? saved : null;
    load(old || fresh());
    const invite = readCode(location.hash);
    $('start').innerHTML = `<p class="brand">Mindforge</p><h2>Night shift escape</h2>${invite ? `<p>A friend escaped in <b>${clockText(invite.rival)}</b> on ${invite.level}. Same night, same codes. Your turn.</p>` : '<p>You fell asleep at your desk. When you woke up, every door was locked.</p><p>They say the old night guard left years ago. Nobody told him.</p>'}
      <div class="row">${invite ? '<button class="main" id="duel">Accept the challenge</button>' : ''}${old ? '<button class="main" id="cont">Continue</button>' : ''}<button id="new" ${old || invite ? '' : 'class="main"'}>${old || invite ? 'New game' : 'Start'}</button><button id="code">Enter a challenge code</button></div><div id="codebox" hidden style="margin-top:10px"><input id="codein" class="field" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Challenge code" placeholder="c-..."><p id="codeout"></p></div>`;
    if (old) $('cont').onclick = enter;
    if (invite) $('duel').onclick = () => newGame(invite);
    $('new').onclick = () => chooseLevel();
    $('code').onclick = () => { $('codebox').hidden = false; $('codein').focus(); };
    $('codein').oninput = () => { const c = readCode($('codein').value); $('codeout').innerHTML = c ? `<button class="main" id="duel2">Beat ${clockText(c.rival)} on ${c.level}</button>` : ''; if (c) $('duel2').onclick = () => newGame(c); };
    requestAnimationFrame(frame);
  });

  const hot = window.claude && window.claude.hot;
  if (hot) hot.snapshot(() => game);
  if (hot && hot.ready) hot.ready(d => ready(d)); else ready(hot && hot.data);
};

loadBuilding().then(begin).catch(loadingFailed);
