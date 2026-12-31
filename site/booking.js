/* ==========================================================================
   BOOKING
   --------------------------------------------------------------------------
   Keeps one shared "booking" (day, time, guests, table), draws the floor plan
   and handles the form. rooms.js listens to it, so a table chosen in the 360
   view is also chosen here, and the other way round.
   ========================================================================== */

const $ = id => document.getElementById(id);

const booking = {
  date:   '',
  time:   '',
  guests: 2,
  table:  null,
};

const listeners = [];                                   // functions to run after every change
const onChange  = run => listeners.push(run);
const changed   = () => listeners.forEach(run => run());
const tableById = id => TABLES.find(table => table.id === id);

/* "Table 7", "Booth B2", "VIP room" and so on */
function tableName(table) {
  if (table.area === 'hall')  return `Table ${table.id}`;
  if (table.area === 'booth') return `Booth ${table.id}`;
  if (['high', 'lounge', 'long', 'vip'].includes(table.area)) return AREAS[table.area].name;
  return `${AREAS[table.area].name} ${table.id}`;
}

const taken = table => isTaken(table.id, booking.date, booking.time);
const fits  = table => table.seats >= booking.guests;


/* --------------------------------------------------------------------------
   Days, times and guests
   -------------------------------------------------------------------------- */
const minutes = clock => { const [h, m] = clock.split(':').map(Number); return h * 60 + m; };
const clock   = total => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

/* 15:30 becomes 3:30pm */
function friendly(time) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
}

/* A date as 2026-12-31, in the visitor's own time zone */
function dateKey(day) {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

/* All the start times for a day, every 30 minutes. Today skips the past. */
function timesFor(day) {
  const hours = HOURS[day.getDay()];
  if (!hours) return [];

  const now    = new Date();
  const today  = dateKey(day) === dateKey(now);
  const soon   = now.getHours() * 60 + now.getMinutes() + 30;
  const result = [];

  for (let t = minutes(hours.open); t <= minutes(hours.close) - LAST_BOOKING_BEFORE_CLOSE; t += 30) {
    if (!today || t >= soon) result.push(clock(t));
  }

  return result;
}

/* The next three weeks, open days only */
function fillDays() {
  const today = new Date();

  for (let i = 0; i < 21; i++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    if (!timesFor(day).length) continue;

    const label = day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    $('day').add(new Option(label, dateKey(day)));
  }

  booking.date = $('day').value;
}

function fillTimes() {
  const [y, m, d] = booking.date.split('-').map(Number);
  const list      = timesFor(new Date(y, m - 1, d));

  $('time').replaceChildren(...list.map(time => new Option(friendly(time), time)));

  // keep the chosen time when the new day has it, or else suggest 7pm
  booking.time     = list.includes(booking.time) ? booking.time : list.includes('19:00') ? '19:00' : list[0];
  $('time').value  = booking.time;
}

function fillGuests() {
  const most = Math.max(...TABLES.map(table => table.seats));
  for (let i = 1; i <= most; i++) $('guests').add(new Option(i === 1 ? '1 guest' : `${i} guests`, i));
  $('guests').value = booking.guests;
}


/* --------------------------------------------------------------------------
   The floor plan
   The drawing uses metres. SVG counts downwards, so y is turned round and
   the car park ends up at the bottom.
   -------------------------------------------------------------------------- */
const up = y => 17.4 - y;

function rectangle(kind, x1, x2, y1, y2) {
  return `<rect class="${kind}" x="${x1}" y="${up(y2)}" width="${x2 - x1}" height="${y2 - y1}" rx=".12"/>`;
}

function label(text, x, y) {
  return `<text class="plan-label" x="${x}" y="${up(y)}">${text}</text>`;
}

/* The chairs, as small dots around a table */
function seats(table) {
  const wide = { high: 1.45, lounge: 1.5, long: 1.75, vip: 1.9 }[table.area] || 0.82;
  const deep = { high: 0.8, lounge: 1.15, long: 0.85, vip: 1.35 }[table.area] || 0.82;
  let dots   = '';

  for (let i = 0; i < table.seats; i++) {
    const angle = (i / table.seats) * Math.PI * 2 + (table.seats % 2 ? Math.PI / 2 : Math.PI / table.seats);
    dots += `<circle class="seat" cx="${table.x + wide * Math.cos(angle)}" cy="${up(table.y) + deep * Math.sin(angle)}" r=".2"/>`;
  }

  return dots;
}

function tableShape(table) {
  const x = table.x;
  const y = up(table.y);

  const top = {
    high:   `<rect class="top-shape" x="${x - 1.15}" y="${y - .45}" width="2.3" height=".9" rx=".1"/>`,
    lounge: `<rect class="top-shape" x="${x - 1.1}" y="${y - .7}" width="2.2" height="1.4" rx=".3"/>`,
    long:   `<rect class="top-shape" x="${x - 1.5}" y="${y - .5}" width="3"   height="1"   rx=".1"/>`,
    vip:    `<rect class="top-shape" x="${x - 1.4}" y="${y - .9}" width="2.8" height="1.8" rx=".3"/>`,
    hall:   `<circle class="top-shape" cx="${x}" cy="${y}" r=".62"/>`,
  }[table.area] || `<rect class="top-shape" x="${x - .6}" y="${y - .55}" width="1.2" height="1.1" rx=".18"/>`;

  return `<g class="t" data-id="${table.id}" role="button" tabindex="0"><circle class="touch" cx="${x}" cy="${y}" r="1.12"/>${seats(table)}${top}<text x="${x}" y="${y + .03}">${table.id}</text></g>`;
}

function drawPlan() {
  $('plan').innerHTML = `
    <svg viewBox="-6.4 0 25.6 26.4" role="group" aria-label="Floor plan of The Native">

      ${rectangle('ground-shape', -6.4, 19.2, -9, 17.4)}
      ${rectangle('stone-shape', -5.6, 18.4, -7.6, 0)}
      ${rectangle('stone-shape', -5.6, 0, 0, 4)}
      ${rectangle('room-shape', 0, 18, 0, 11)}
      ${rectangle('room-shape', .6, 7, 11, 16.6)}
      ${rectangle('stage-shape', 7.2, 12.9, 9.75, 14.2)}
      ${rectangle('stage-shape', 16.1, 16.7, 2.0, 5.8)}

      <line class="glass-line" x1="1.2" x2="6.7" y1="${up(11)}" y2="${up(11)}"/>
      <line class="glass-line" x1=".3"  x2="17.7" y1="${up(0)}" y2="${up(0)}"/>
      <line class="glass-line" x1="0"   x2="0"   y1="${up(.5)}" y2="${up(3.5)}"/>

      ${label('Stage', 10.05, 11.8)}
      ${label('Bar', 17.35, 3.7)}
      ${label('Terrace', -3, -2)}
      ${label('Garden', -1, -6.2)}
      ${label('Car park', 6.4, -8.5)}

      ${TABLES.map(tableShape).join('')}
    </svg>`;

  // on a phone the plan is wider than the screen, so start on the main hall
  $('plan').scrollLeft = ($('plan').scrollWidth - $('plan').clientWidth) * 0.6;

  $('plan').querySelectorAll('.t').forEach(shape => {
    const pick = () => choose(shape.dataset.id);

    shape.addEventListener('click', pick);
    shape.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); }
    });
  });
}


/* --------------------------------------------------------------------------
   Choosing a table
   -------------------------------------------------------------------------- */
function choose(id) {
  const table = tableById(id);

  $('plan').querySelectorAll('.glow').forEach(shape => shape.classList.remove('glow'));

  if (taken(table)) {
    $('error').textContent = `${tableName(table)} is taken at ${friendly(booking.time)}. Try another table or time.`;
    return false;
  }

  if (!fits(table)) {
    $('error').textContent = `${tableName(table)} seats ${table.seats}. Choose a bigger table for ${booking.guests} guests.`;
    return false;
  }

  booking.table = id;
  $('error').textContent = '';
  changed();
  return true;
}

/* Repaint the plan, the count and the chosen table */
onChange(() => {
  const chosen = booking.table && tableById(booking.table);

  // a new day, time or group size can make the chosen table impossible
  if (chosen && (taken(chosen) || !fits(chosen))) {
    booking.table = null;
    $('error').textContent = `${tableName(chosen)} is not free for that choice. Please pick another.`;
    return changed();
  }

  $('plan').querySelectorAll('.t').forEach(shape => {
    const table = tableById(shape.dataset.id);
    const state = taken(table) ? 'taken' : fits(table) ? 'free' : 'little';

    shape.classList.toggle('taken',  state === 'taken');
    shape.classList.toggle('little', state === 'little');
    shape.classList.toggle('chosen', table.id === booking.table);
    shape.setAttribute('aria-label', `${tableName(table)}, seats ${table.seats}, ${{ taken: 'taken', free: 'free', little: 'too small for your group' }[state]}`);
    shape.setAttribute('aria-pressed', table.id === booking.table);
  });

  const free = TABLES.filter(table => !taken(table) && fits(table)).length;
  $('count').textContent = free
    ? `${free} ${free === 1 ? 'table' : 'tables'} free for ${booking.guests} at ${friendly(booking.time)}`
    : `Nothing free for ${booking.guests} at ${friendly(booking.time)}. Try another time.`;

  $('chosen').innerHTML = chosen
    ? `<img src="seats/${chosen.id}.webp" alt="The view from ${tableName(chosen)}" width="800" height="520">
       <div><strong>${tableName(chosen)}</strong><span>${AREAS[chosen.area].name}, seats up to ${chosen.seats}</span></div>`
    : '<p class="empty">Tap a table on the plan. You will see the view from that seat here.</p>';
});


/* --------------------------------------------------------------------------
   The form
   -------------------------------------------------------------------------- */
$('day').addEventListener('change',    () => { booking.date   = $('day').value; fillTimes(); $('error').textContent = ''; changed(); });
$('time').addEventListener('change',   () => { booking.time   = $('time').value; $('error').textContent = ''; changed(); });
$('guests').addEventListener('change', () => { booking.guests = +$('guests').value; $('error').textContent = ''; changed(); });

$('details').addEventListener('submit', event => {
  event.preventDefault();

  const name   = $('name').value.trim();
  const digits = $('phone').value.replace(/\D/g, '');

  if (!booking.table)     { $('error').textContent = 'Tap a table on the plan first.'; return; }
  if (!name)              { $('error').textContent = 'Please add your name.'; $('name').focus(); return; }
  if (digits.length < 10) { $('error').textContent = 'Please add a phone number we can reach you on.'; $('phone').focus(); return; }

  const table = tableById(booking.table);
  const day   = $('day').selectedOptions[0].text;

  /* On the live website, send the booking to The Native here. */
  $('error').textContent     = '';
  $('done-text').textContent = `${name}, ${tableName(table)} for ${booking.guests} ${booking.guests === 1 ? 'guest' : 'guests'} on ${day} at ${friendly(booking.time)}.`;
  $('details').hidden        = true;
  $('done').hidden           = false;
  $('done').focus({ preventScroll: true });
  $('done').scrollIntoView({ block: 'nearest' });
});

$('again').addEventListener('click', () => {
  $('done').hidden    = true;
  $('details').hidden = false;
});

/* "Show tables near the stage" in the live band section */
$('near-stage').addEventListener('click', () => {
  $('book').scrollIntoView();
  TABLES.filter(table => table.stage).forEach(table => {
    $('plan').querySelector(`[data-id="${table.id}"]`).classList.add('glow');
  });
});


/* --------------------------------------------------------------------------
   Contact details and opening hours, from config.js
   -------------------------------------------------------------------------- */
function fillContacts() {
  $('address').textContent    = CONTACT.address;
  $('map-link').href          = CONTACT.map;
  $('menu-link').href         = CONTACT.menu;
  $('phone-link').href        = CONTACT.phoneLink;
  $('phone-link').textContent = CONTACT.phone;
  $('email-link').href        = `mailto:${CONTACT.email}`;
  $('email-link').textContent = CONTACT.email;

  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  $('hours').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(day => {
    const hours = HOURS[day];
    return `<dt>${names[day]}</dt><dd>${hours ? `${friendly(hours.open)} to ${friendly(hours.close)}` : 'Closed'}</dd>`;
  }).join('');
}


fillContacts();
fillDays();
fillTimes();
fillGuests();
drawPlan();
changed();
