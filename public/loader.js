/* ====================================================================
   LOADER
   Downloads the building, its pictures and its light maps, and shows how
   far it is. When everything is here, game.js starts the game.
   ==================================================================== */

/* Every picture the game uses. "lm_..." are light maps, "bg_..." are the
   things you see far away, "env..." are for reflections. */
const PICTURES = {
  steelwhite: 'assets/pictures/steelwhite.jpg',
  steelbrown: 'assets/pictures/steelbrown.jpg',
  side: 'assets/pictures/side.jpg',
  cargo: 'assets/pictures/cargo.jpg',
  coldwall: 'assets/pictures/coldwall.jpg',
  box: 'assets/pictures/box.jpg',
  floor: 'assets/pictures/floor.jpg',
  stones: 'assets/pictures/stones.jpg',
  concrete: 'assets/pictures/concrete.jpg',
  plinth: 'assets/pictures/plinth.jpg',
  grass: 'assets/pictures/grass.jpg',
  wallpaper: 'assets/pictures/wallpaper.jpg',
  ceiling: 'assets/pictures/ceiling.jpg',
  grain: 'assets/pictures/grain.jpg',
  poster: 'assets/pictures/poster.jpg',
  dial: 'assets/pictures/dial.jpg',
  solarlow: 'assets/pictures/solarlow.jpg',
  lm_in: 'assets/pictures/lm_in.webp',
  lm_s: 'assets/pictures/lm_s.webp',
  lm_c: 'assets/pictures/lm_c.webp',
  lm_r: 'assets/pictures/lm_r.webp',
  lm_out: 'assets/pictures/lm_out.webp',
  lm_low: 'assets/pictures/lm_low.webp',
  bg_house: 'assets/pictures/bg_house.webp',
  bg_trees: 'assets/pictures/bg_trees.webp',
  bg_wall: 'assets/pictures/bg_wall.webp',
  bg_mango: 'assets/pictures/bg_mango.webp',
  bg_town: 'assets/pictures/bg_town.webp',
  envin: 'assets/pictures/envin.jpg',
  envout: 'assets/pictures/envout.jpg'
};

/* Filled in by loadBuilding() */
let SCENE = null;     // names, places and materials of every object
let SHAPES = null;    // the 3D shapes themselves, compressed

/* Rough size of the whole download in bytes, for the percentage */
const TOTAL = 7987072;
let received = 0;

const showProgress = () => {
  const line = document.getElementById('wait');
  if (line) line.textContent = `Loading the building… ${Math.min(99, Math.round(received / TOTAL * 100))}%`;
};

/* Download one file and count the bytes as they arrive */
const download = async path => {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);

  const type = answer.headers.get('content-type') || '';
  if (!answer.body || !answer.body.getReader) return answer.blob();

  const reader = answer.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    received += value.length;
    showProgress();
  }
  return new Blob(parts, { type });
};

/* On a weak network, try each file three times before giving up */
const downloadSafely = async path => {
  for (let tries = 1; ; tries++) {
    try {
      return await download(path);
    } catch (problem) {
      if (tries === 3) throw problem;
      await new Promise(done => setTimeout(done, tries * 1000));
    }
  }
};

const loadBuilding = async () => {
  const [scene, shapes] = await Promise.all([
    downloadSafely('assets/data/building.json'),
    downloadSafely('assets/data/building.bin'),
    ...Object.keys(PICTURES).map(async name => {
      PICTURES[name] = URL.createObjectURL(await downloadSafely(PICTURES[name]));
    })
  ]);
  SCENE = JSON.parse(await new Response(scene).text());
  SHAPES = new Uint8Array(await new Response(shapes).arrayBuffer());
};

/* A message card with one button that reloads the page */
const stopCard = (title, text) => {
  document.getElementById('start').innerHTML = `<h2>${title}</h2><p>${text}</p><div class="row"><button class="main" id="retry">Try again</button></div>`;
  document.getElementById('retry').onclick = () => location.reload();
};

/* Can this browser draw 3D at all? */
const has3D = () => {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch (problem) {
    return false;
  }
};

const no3D = () => stopCard('This browser cannot show 3D', 'Open the game in Chrome or Safari, and update your browser if it is old.');

const loadingFailed = problem => {
  console.error(problem);
  if (SHAPES) stopCard('The game could not start', `Try again, or send us this message: ${String(problem.message || problem).slice(0, 160)}`);
  else stopCard('The building did not load', 'Check your network, then try again.');
};
