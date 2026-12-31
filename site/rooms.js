/* ==========================================================================
   LOOK AROUND  |  the 360 rooms
   --------------------------------------------------------------------------
   Each room is one very wide picture that wraps all the way round. The
   graphics chip bends the right part of it onto the screen. Pins are normal
   buttons, placed with the same maths, so they stick to their tables.

   Angles: yaw is left and right (0 = the back wall), pitch is up and down.
   ========================================================================== */

(function () {
  const canvas  = $('room-canvas');
  const pinsBox = $('pins');
  const fade    = $('room-fade');
  const tabs    = $('room-tabs');
  const card    = $('card');
  const RAD     = Math.PI / 180;
  const still   = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let room   = 'hall';
  let yaw    = 0;             // where we look, in radians
  let pitch  = -0.06;
  let spin   = 0;             // leftover speed after a drag
  let target = null;          // a direction to turn towards, after a tap
  let pins   = [];
  let open   = null;          // the table on the card
  let seen   = false;         // is this section on the screen?
  let moved  = false;         // has the visitor looked around yet?
  let dirty  = true;

  const photos = {};          // room pictures that have been loaded


  /* --------------------------------------------------------------------------
     1. The two painters: one for the graphics chip, one spare
     -------------------------------------------------------------------------- */
  const VERTEX = `
    attribute vec2 p;
    varying vec2 v;
    void main() { v = p; gl_Position = vec4(p, 0., 1.); }`;

  const FRAGMENT = `
    precision highp float;
    varying vec2 v;
    uniform sampler2D photo;
    uniform vec2 size;          // half the width and height of the view, one step ahead of the eye
    uniform float yaw, pitch;

    void main() {
      vec3 d = normalize(vec3(v * size, 1.));

      // tilt up or down, then turn left or right
      d = vec3(d.x, d.y * cos(pitch) + d.z * sin(pitch), d.z * cos(pitch) - d.y * sin(pitch));
      d = vec3(d.x * cos(yaw) + d.z * sin(yaw), d.y, d.z * cos(yaw) - d.x * sin(yaw));

      float u = fract(.5 + atan(d.x, d.z) / 6.2831853);
      float w = .5 - asin(clamp(d.y, -1., 1.)) / 3.1415927;
      gl_FragColor = vec4(texture2D(photo, vec2(u, w)).rgb, 1.);
    }`;

  function chipPainter() {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return null;

    const program = gl.createProgram();

    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([kind, code]) => {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });

    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    // one big triangle covers the whole canvas
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    const at   = name => gl.getUniformLocation(program, name);
    const spot = { size: at('size'), yaw: at('yaw'), pitch: at('pitch') };

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const largest = gl.getParameter(gl.MAX_TEXTURE_SIZE);

    return {
      use(photo) {
        let source = photo;

        // very old phones cannot hold a 4096 wide picture, so shrink it for them
        if (photo.width > largest) {
          source        = document.createElement('canvas');
          source.width  = largest;
          source.height = largest / 2;
          source.getContext('2d').drawImage(photo, 0, 0, source.width, source.height);
        }

        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
      },

      paint(view) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(spot.size, view.x, view.y);
        gl.uniform1f(spot.yaw, yaw);
        gl.uniform1f(spot.pitch, pitch);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  /* Without a graphics chip: draw thin upright strips instead */
  function stripPainter() {
    const pen = canvas.getContext('2d');
    let photo = null;

    return {
      use(picture) { photo = picture; },

      paint(view) {
        const strip = 2;

        for (let x = 0; x < canvas.width; x += strip) {
          const side  = ((x + strip / 2) / canvas.width * 2 - 1) * view.x;
          const turn  = Math.atan(side);
          const u     = (((0.5 + (yaw + turn) / (Math.PI * 2)) % 1) + 1) % 1;
          const reach = Math.atan(view.y * Math.cos(turn)) / Math.PI;       // how much of the height we see
          const mid   = 0.5 - pitch / Math.PI;
          const next  = Math.atan(side + strip / canvas.width * 2 * view.x);  // where the following strip starts
          const wide  = Math.min((next - turn) / (Math.PI * 2) * photo.width, photo.width - u * photo.width);

          pen.drawImage(photo, u * photo.width, (mid - reach) * photo.height, Math.max(0.5, wide), reach * 2 * photo.height, x, 0, strip + 1, canvas.height);
        }
      },
    };
  }

  const painter = chipPainter() || stripPainter();


  /* --------------------------------------------------------------------------
     2. The view: how wide we see, and where a point in the room lands
     -------------------------------------------------------------------------- */
  function view() {
    const shape = canvas.clientWidth / canvas.clientHeight;
    const y     = Math.tan((shape < 1 ? 72 : 60) * RAD / 2);
    return { x: y * shape, y };
  }

  function direction(point) {
    const [ax, ay, az] = ROOMS[room].at;
    const dx = point.x - ax;
    const dy = point.y - ay;
    const dz = point.z - az;
    const flat = Math.hypot(dx, dy);

    return { yaw: Math.atan2(dx, dy), pitch: Math.atan2(dz, flat), far: flat };
  }

  function onScreen(way, sight) {
    // undo the turn, then undo the tilt
    const turn = way.yaw - yaw;
    const x    = Math.sin(turn) * Math.cos(way.pitch);
    const y0   = Math.sin(way.pitch);
    const z0   = Math.cos(turn) * Math.cos(way.pitch);
    const y    = y0 * Math.cos(pitch) - z0 * Math.sin(pitch);
    const z    = z0 * Math.cos(pitch) + y0 * Math.sin(pitch);

    if (z < 0.1) return null;

    return {
      x: (x / z / sight.x + 1) / 2 * canvas.clientWidth,
      y: (1 - y / z / sight.y) / 2 * canvas.clientHeight,
    };
  }


  /* --------------------------------------------------------------------------
     3. Pins
     -------------------------------------------------------------------------- */
  function buildPins() {
    pinsBox.replaceChildren();

    const doors = ROOMS[room].doors.map(door => {
      const button = document.createElement('button');
      button.className   = 'pin door';
      button.textContent = `${door.label} \u2192`;
      button.addEventListener('click', () => enter(door.to));
      return { button, way: direction(door), lift: 0 };
    });

    const tables = ROOMS[room].tables.map(id => {
      const table  = tableById(id);
      const button = document.createElement('button');
      button.className   = 'pin';
      button.textContent = table.id;
      button.addEventListener('click', () => show(table));
      return { button, table, way: direction({ x: table.x, y: table.y, z: 0.95 }), lift: 30 };
    });

    // near ones first: when two would overlap, the far one steps aside
    pins = [...doors, ...tables.sort((a, b) => a.way.far - b.way.far)];
    pins.forEach(pin => pinsBox.append(pin.button));
    colourPins();
  }

  function colourPins() {
    pins.filter(pin => pin.table).forEach(({ button, table }) => {
      const busy = taken(table);
      button.classList.toggle('taken', busy);
      button.classList.toggle('chosen', open === table || booking.table === table.id);
      button.setAttribute('aria-label', `${tableName(table)}, seats ${table.seats}, ${busy ? 'taken' : 'free'}`);
    });
  }

  function placePins(sight) {
    const used = [];

    pins.forEach(pin => {
      const spot = onScreen(pin.way, sight);
      let   show = false;

      if (spot) {
        const half = pin.width ? pin.width / 2 : (pin.width = pin.button.offsetWidth || 34) / 2;
        const x    = spot.x;
        const y    = spot.y - pin.lift;

        show = x > -40 && x < canvas.clientWidth + 40 && y > 20 && y < canvas.clientHeight - 20
            && !used.some(other => Math.abs(other.x - x) < other.half + half + 6 && Math.abs(other.y - y) < 38);

        if (show) {
          used.push({ x, y, half });
          pin.button.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        }
      }

      pin.button.style.visibility = show ? 'visible' : 'hidden';
    });
  }


  /* --------------------------------------------------------------------------
     4. The table card
     -------------------------------------------------------------------------- */
  function show(table) {
    const way = pins.find(pin => pin.table === table).way;

    open   = table;
    // look a little to one side, so the card does not cover the table
    target = { yaw: way.yaw + (innerWidth > 900 ? 0.22 : 0), pitch: innerWidth > 900 ? -0.12 : -0.42 };

    $('card-photo').src        = `seats/${table.id}.webp`;
    $('card-photo').alt        = `The view from ${tableName(table)}`;
    $('card-area').textContent = `${AREAS[table.area].name}, seats up to ${table.seats}`;
    $('card-name').textContent = tableName(table);
    $('card-note').textContent = AREAS[table.area].note;

    colourPins();
    paintCard();
    card.hidden = false;
  }

  function paintCard() {
    if (!open) return;

    const busy = taken(open);
    const tiny = !fits(open);
    const button = $('card-book');

    button.disabled    = busy;
    button.textContent = busy ? `Taken at ${friendly(booking.time)}`
                       : tiny ? `Book it for ${open.seats} guests`
                       : 'Book this table';
  }

  function close() {
    card.hidden = true;
    open = null;
    colourPins();
  }

  $('card-close').addEventListener('click', close);

  $('card-book').addEventListener('click', () => {
    if (!fits(open)) {
      booking.guests    = open.seats;
      $('guests').value = open.seats;
    }

    if (choose(open.id)) $('book').scrollIntoView();
  });

  addEventListener('keydown', event => { if (event.key === 'Escape' && open) close(); });
  onChange(() => { colourPins(); paintCard(); });


  /* --------------------------------------------------------------------------
     5. Moving between rooms
     -------------------------------------------------------------------------- */
  function fetchRoom(name) {
    photos[name] = photos[name] || new Promise((done, fail) => {
      const picture   = new Image();
      picture.onload  = () => done(picture);
      picture.onerror = () => { delete photos[name]; fail(); };
      picture.src     = `rooms/${name}.webp`;
    });

    return photos[name];
  }

  let visit = 0;

  async function enter(name, first) {
    const turn = ++visit;                     // if someone taps twice, only the last tap counts

    close();
    fade.classList.add('on');
    [...tabs.children].forEach(tab => tab.setAttribute('aria-pressed', tab.dataset.room === name));

    try {
      const [picture] = await Promise.all([fetchRoom(name), new Promise(done => setTimeout(done, first ? 0 : 360))]);
      if (turn !== visit) return;

      room   = name;
      yaw    = ROOMS[name].face * RAD;
      pitch  = -0.06;
      spin   = 0;
      target = null;
      painter.use(picture);
      buildPins();
      dirty = true;
      requestAnimationFrame(() => fade.classList.remove('on'));

      // quietly fetch the rooms next door, so the next step is quick
      ROOMS[name].doors.forEach(door => fetchRoom(door.to).catch(() => {}));
    } catch {
      if (turn !== visit) return;
      $('room-hint').textContent = 'This room did not load. Check your connection and tap it again.';
      fade.classList.remove('on');
      [...tabs.children].forEach(tab => tab.setAttribute('aria-pressed', tab.dataset.room === room));
    }
  }

  Object.entries(ROOMS).forEach(([name, details]) => {
    const tab = document.createElement('button');
    tab.dataset.room = name;
    tab.textContent  = details.name;
    tab.addEventListener('click', () => enter(name));
    tabs.append(tab);
  });


  /* --------------------------------------------------------------------------
     6. Dragging and keys
     -------------------------------------------------------------------------- */
  let drag = null;

  canvas.addEventListener('pointerdown', event => {
    drag   = { x: event.clientX, y: event.clientY };
    spin   = 0;
    target = null;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', event => {
    if (!drag) return;

    const perPixel = 2 * Math.atan(view().y) / canvas.clientHeight;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;

    spin   = -dx * perPixel;
    yaw   += spin;
    pitch  = Math.max(-0.7, Math.min(0.6, pitch + dy * perPixel));
    drag   = { x: event.clientX, y: event.clientY };
    moved  = true;
    dirty  = true;
  });

  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => canvas.addEventListener(name, () => { drag = null; }));

  canvas.addEventListener('keydown', event => {
    const step = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[event.key];
    if (!step) return;

    event.preventDefault();
    moved  = true;
    target = { yaw: (target ? target.yaw : yaw) + step[0], pitch: Math.max(-0.7, Math.min(0.6, (target ? target.pitch : pitch) + step[1])) };
  });


  /* --------------------------------------------------------------------------
     7. The heartbeat
     -------------------------------------------------------------------------- */
  function resize() {
    const sharp   = Math.min(devicePixelRatio || 1, 2);
    canvas.width  = canvas.clientWidth  * sharp;
    canvas.height = canvas.clientHeight * sharp;
    pins.forEach(pin => { pin.width = 0; });
    dirty = true;
  }

  function loop() {
    requestAnimationFrame(loop);
    if (!seen || !pins.length) return;

    if (target) {
      // turn the short way round
      const gap = Math.atan2(Math.sin(target.yaw - yaw), Math.cos(target.yaw - yaw));
      const ease = still ? 1 : 0.09;
      yaw   += gap * ease;
      pitch += (target.pitch - pitch) * ease;
      dirty  = true;
      if (Math.abs(gap) < 0.002 && Math.abs(target.pitch - pitch) < 0.002) target = null;
    } else if (!drag && Math.abs(spin) > 0.0002 && !still) {
      yaw  += spin;
      spin *= 0.93;
      dirty = true;
    } else if (!moved && !open && !still) {
      yaw  += 0.0006;               // a slow turn that says "you can look around"
      dirty = true;
    }

    if (dirty) {
      dirty = false;
      const sight = view();
      painter.paint(sight);
      placePins(sight);
    }
  }

  let started = false;

  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen && !started) { started = true; enter('hall', true); }
  }, { rootMargin: '120% 0px' }).observe($('inside'));

  addEventListener('resize', resize);
  resize();
  loop();
})();
