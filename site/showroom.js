/* ====================================================================
   THE SHOWROOM
   row mode: one wide photo of five cars. It slides and zooms to a car
   car mode: 40 photos of one car, 9 degrees apart. Dragging turns it

   Only 21 photos are stored for each car. The other side is the same
   photo flipped, so the site loads twice as fast.
   ==================================================================== */
{
  const B = window.BUSINESS, CARS = window.CARS;
  const $ = (id) => document.getElementById(id);
  const root = $('showroom'), stage = $('stage'), scene = $('scene'), canvas = $('photo'), pen = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Things you may want to change ---------- */

  // Where each car stands in photos/room.webp, in percent: left, top, width, height
  const SPOTS = {
    saloon: [2, 51, 21, 19],
    executive: [22.7, 51, 21.5, 19],
    suv: [44, 48, 19, 21.5],
    large: [64.4, 47, 16, 23.5],
    minibus: [82.4, 44, 17.4, 26],
  };

  // The buttons under a car, and the photo each one turns to
  const VIEWS = { Corner: 36, Front: 0, Side: 30, Back: 20 };

  const SHAPE = 5 / 3; // width of room.webp divided by its height
  const TURNS = 40; // photos in one full turn

  /* ==================== The room ==================== */
  let W = 1, H = 1, small = false;
  let mode = 'row', focus = -1, open = 0; // focus -1: the whole room

  const spots = CARS.map((car) => SPOTS[car.model]);
  const naira = (n) => '₦' + n.toLocaleString('en-NG');

  // a clear button over every car
  CARS.forEach((car, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    const [x, y, w, h] = spots[i];
    Object.assign(b.style, { left: x + '%', top: y + '%', width: w + '%', height: h + '%' });
    b.setAttribute('aria-label', `See the ${car.name}`);
    b.append(Object.assign(document.createElement('span'), { textContent: `${car.name}, ${naira(car.price)} a day` }));
    b.onclick = () => { if (!swiped) show(i); };
    scene.append(b);
  });

  /** Slides and zooms the photo so the chosen car (or all of them) fills the screen. */
  function place(still) {
    const wide = Math.max(W, H * SHAPE);
    let zoom = 1, cx = 50, cy = 52;
    if (focus >= 0) {
      const [x, y, w, h] = spots[focus];
      zoom = small ? Math.max(1, (W * 0.96) / ((w / 100) * wide)) : 1.45;
      cx = x + w / 2;
      cy = y + h / 2;
    }
    const w = wide * zoom, h = w / SHAPE;
    const x = Math.min(0, Math.max(W - w, W / 2 - (cx / 100) * w));
    const y = Math.min(0, Math.max(H - h, H * (small ? 0.62 : 0.56) - (cy / 100) * h));
    scene.classList.toggle('still', !!still);
    scene.classList.toggle('zoomed', focus >= 0);
    scene.style.width = wide + 'px';
    scene.style.fontSize = wide / 100 + 'px';    // the sign grows with the photo
    scene.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
  }

  function label() {
    const car = CARS[focus], [a, b] = $('open').children;
    a.textContent = car ? car.name : 'Choose a car';
    b.textContent = car ? `${naira(car.price)} a day, see it` : `from ${naira(Math.min(...CARS.map((c) => c.price)))} a day`;
  }

  function move(by) {
    focus = focus < 0 ? (by > 0 ? 0 : CARS.length - 1) : (focus + by + CARS.length) % CARS.length;
    place();
    label();
  }

  new ResizeObserver(() => {
    W = root.clientWidth;
    H = root.clientHeight;
    small = W <= 720;
    if (small && focus < 0) focus = Math.floor(CARS.length / 2); // phones look at one car at a time
    place(true);
    label();
    draw(true);
  }).observe(root);

  // swipe the room from side to side
  let swipe = null, swiped = false;
  stage.addEventListener('pointerdown', (e) => { swipe = [e.clientX, e.clientY]; swiped = false; });
  addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1];
    swipe = null;
    swiped = Math.hypot(dx, dy) > 10;
    if (mode === 'row' && Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  });
  addEventListener('pointercancel', () => { swipe = null; });

  /* ==================== One car ==================== */
  const shelf = {};                 // photos already loaded: shelf[model][number]
  let turn = 36, goal = 36, speed = 0, drawn = '', held = null, running = false;

  const wrap = (n) => ((n % TURNS) + TURNS) % TURNS;
  const half = (n) => (n > TURNS / 2 ? TURNS - n : n); // which stored photo shows this angle

  function load(model) {
    if (shelf[model]) return;
    const photos = (shelf[model] = []);
    // first the photo we need now, then a rough full turn, then the rest
    const order = [4, 0, 10, 20, 2, 6, 8, 12, 14, 16, 18, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
    const next = () => {
      const n = order.shift();
      if (n === undefined) return;
      const img = new Image();
      img.onload = () => { photos[n] = img; draw(); next(); };
      img.onerror = next;
      img.src = `cars/${model}/${String(n).padStart(2, '0')}.webp`;
    };
    for (let i = 0; i < 4; i++) next(); // four at a time
  }

  function draw(force) {
    const { model } = CARS[open], photos = shelf[model];
    if (!photos) return;
    const n = wrap(Math.round(turn));
    // the closest photo that has arrived
    let best = null, far = 99;
    for (let k = 0; k < TURNS; k++) {
      if (!photos[half(k)]) continue;
      const d = Math.min(Math.abs(k - n), TURNS - Math.abs(k - n));
      if (d < far) { far = d; best = k; }
    }
    if (best === null) return;
    const key = model + best;
    if (key === drawn && !force) return;
    drawn = key;
    const img = photos[half(best)];
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    if (best > TURNS / 2) { pen.translate(canvas.width, 0); pen.scale(-1, 1); }
    pen.drawImage(img, 0, 0);
  }

  // glides to the wanted angle, and keeps rolling a little after a flick
  function roll() {
    if (running) return;
    running = true;
    let before = performance.now();
    const step = (t) => {
      const dt = Math.min(0.05, (t - before) / 1000);
      before = t;
      if (!held) {
        goal += speed * dt;
        speed *= Math.exp(-3.5 * dt);
        if (Math.abs(speed) < 2) speed = 0;
      }
      turn = calm ? goal : turn + (goal - turn) * (1 - Math.exp(-9 * dt));
      draw();
      if (mode === 'car' && (held || speed || Math.abs(goal - turn) > 0.02)) requestAnimationFrame(step);
      else running = false;
    };
    requestAnimationFrame(step);
  }

  canvas.addEventListener('pointerdown', (e) => {
    held = { id: e.pointerId, x: e.clientX, t: performance.now() };
    speed = 0;
    canvas.setPointerCapture(e.pointerId);
    roll();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (held?.id !== e.pointerId) return;
    const t = performance.now(), by = ((e.clientX - held.x) / canvas.clientWidth) * 26;
    goal += by;
    speed = Math.max(-40, Math.min(40, (by / Math.max(8, t - held.t)) * 600));
    Object.assign(held, { x: e.clientX, t });
    if (Math.abs(by) > 0.05) { press(null); $('hint').classList.add('gone'); }
  });
  const drop = (e) => {
    if (held?.id !== e.pointerId) return;
    if (performance.now() - held.t > 90) speed = 0;
    held = null;
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);

  function press(name) {
    for (const b of $('views').children) b.setAttribute('aria-pressed', b.textContent === name);
  }
  function look(name) {
    const by = wrap(VIEWS[name] - goal + TURNS / 2) - TURNS / 2; // the short way round
    goal += by;
    speed = 0;
    press(name);
    roll();
  }

  function show(i) {
    scrollTo({ top: 0, behavior: 'instant' });
    open = focus = i;
    mode = root.dataset.mode = 'car';
    document.body.classList.add('locked');
    place();
    label();
    load(CARS[i].model);
    drawn = '';
    turn = goal = VIEWS.Corner + (calm ? 0 : 10); // comes in with a quarter turn
    look('Corner');
    draw();
    window.showCar(i);
    $('back').focus({ preventScroll: true });
  }
  function hide() {
    if (mode === 'row') return;
    mode = root.dataset.mode = 'row';
    document.body.classList.remove('locked');
  }

  /* ==================== Buttons and keys ==================== */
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
    if (e.target.matches('input, select, textarea') || scrollY > H / 2) return;
    if (e.key === 'Escape') hide();
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    if (mode === 'row') move(by);
    else { goal += by * 2; press(null); roll(); }
  });

  // page.js uses these
  window.showroom = { open: show, close: hide };
}
