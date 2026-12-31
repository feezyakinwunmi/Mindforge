/* ==========================================================================
   THE WALK IN
   --------------------------------------------------------------------------
   24 pictures were taken along the path from the car park to the main hall.
   As the page scrolls, we draw the nearest picture and blend it into the next
   one. Growing each picture a little while it fades makes it feel like steps
   forward and not like a slide show.
   ========================================================================== */

(function () {
  const FRAMES = 24;          // how many pictures there are
  const STEP   = 0.075;       // how much one step forward enlarges the view

  const section  = document.getElementById('walk');
  const canvas   = document.getElementById('walk-canvas');
  const pen      = canvas.getContext('2d');
  const progress = document.getElementById('walk-progress');
  const words    = [...section.querySelectorAll('[data-from]')];
  const top      = document.getElementById('top');
  const still    = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let pictures = [];          // the loaded pictures, by number
  let tall     = null;        // are we showing the phone set or the wide set?
  let wanted   = 0;           // where the scroll says we are (0 to 1)
  let shown    = 0;           // where we are drawing, which follows smoothly
  let dirty    = true;        // does the canvas need a new drawing?
  let lastMove = 0;           // when the visitor last scrolled


  /* ----- Loading ------------------------------------------------------------
     First the opening picture, then every 6th, every 3rd, and then the rest.
     A slow phone can start walking before everything has arrived. */
  function load() {
    const isTall = innerHeight > innerWidth;
    if (isTall === tall) return;

    tall     = isTall;
    pictures = [];

    const set   = pictures;
    const order = [];

    [24, 6, 3, 1].forEach(gap => {
      for (let i = 0; i < FRAMES; i += gap) {
        if (!order.includes(i)) order.push(i);
      }
    });

    // Three downloads at a time keeps the order and does not choke the network
    function next() {
      if (!order.length || set !== pictures) return;

      const number  = order.shift();
      const picture = new Image();

      picture.onload  = () => { set[number] = picture; dirty = true; next(); };
      picture.onerror = next;
      picture.src     = `walk/${tall ? 'p' : 'l'}${String(number).padStart(2, '0')}.webp`;
    }

    next(); next(); next();
  }


  /* ----- Drawing ------------------------------------------------------------ */
  function resize() {
    const sharp   = Math.min(devicePixelRatio || 1, 2);
    canvas.width  = canvas.clientWidth  * sharp;
    canvas.height = canvas.clientHeight * sharp;
    dirty = true;
    load();
  }

  /* Fill the whole canvas with one picture, like background-size: cover */
  function draw(picture, grow, strength) {
    const scale  = Math.max(canvas.width / picture.width, canvas.height / picture.height) * grow;
    const width  = picture.width  * scale;
    const height = picture.height * scale;

    pen.globalAlpha = strength;
    pen.drawImage(picture, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  }

  /* The nearest loaded picture at or before this number */
  function before(number) {
    for (let i = number; i >= 0; i--) if (pictures[i]) return i;
    return -1;
  }

  /* The nearest loaded picture after this number */
  function after(number) {
    for (let i = number + 1; i < FRAMES; i++) if (pictures[i]) return i;
    return -1;
  }

  function paint() {
    const place = shown * (FRAMES - 1);
    const a     = before(Math.floor(place));
    if (a < 0) return;

    const b = after(Math.floor(place));

    draw(pictures[a], 1 + STEP * Math.min(place - a, 2), 1);

    if (b > 0) {
      const part = (place - a) / (b - a);
      // blend only in the middle of a step, so most of the time one sharp picture shows
      const fade = Math.min(1, Math.max(0, (part - 0.25) / 0.5));
      if (fade > 0) draw(pictures[b], 1, fade);
    }
  }


  /* ----- Following the scroll ----------------------------------------------- */
  function read() {
    const box = section.getBoundingClientRect();
    wanted    = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));

    progress.style.transform = `scaleX(${wanted})`;
    top.classList.toggle('solid', box.bottom < 80);

    words.forEach(line => {
      const on = wanted >= +line.dataset.from && wanted <= +line.dataset.to;
      line.classList.toggle('on', on);
    });
  }

  function loop() {
    // Once the scrolling stops, settle on one whole picture so it is never a double image
    const resting = performance.now() - lastMove > 140;
    const goal    = resting ? Math.round(wanted * (FRAMES - 1)) / (FRAMES - 1) : wanted;
    const gap     = goal - shown;

    if (Math.abs(gap) > 0.0004) {
      shown += still ? gap : gap * 0.14;
      dirty  = true;
    }

    if (dirty && scrollY < section.offsetHeight) {
      dirty = false;
      paint();
    }

    requestAnimationFrame(loop);
  }

  addEventListener('scroll', () => { lastMove = performance.now(); read(); }, { passive: true });
  addEventListener('resize', () => { resize(); read(); });

  resize();
  read();
  loop();
})();
