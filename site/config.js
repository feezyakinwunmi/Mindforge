/* ==========================================================================
   THE NATIVE, EPE  |  everything you may want to change lives in this file
   --------------------------------------------------------------------------
   Words, opening hours, contacts, rooms, tables and seats.
   The other files only read from here, so you rarely need to touch them.
   ========================================================================== */


/* --------------------------------------------------------------------------
   1. CONTACT DETAILS  (taken from thenativeepe.com)
   -------------------------------------------------------------------------- */
const CONTACT = {
  phone:     '+234 906 192 0840',
  phoneLink: 'tel:+2349061920840',
  email:     'reservations@thenativeepe.com',
  address:   '17 Epe/Ijebu Ode Expressway, Odoragunshin, Epe, Lagos State',
  map:       'https://maps.google.com/maps?cid=4891585665380999891',
  menu:      'https://thenativeepe.com/menu',
};


/* --------------------------------------------------------------------------
   2. OPENING HOURS
   0 = Sunday, 1 = Monday ... 6 = Saturday.  Times use the 24-hour clock.
   A day that is missing here is a closed day and cannot be booked.
   -------------------------------------------------------------------------- */
const HOURS = {
  3: { open: '15:00', close: '22:00' },
  4: { open: '15:00', close: '22:00' },
  5: { open: '15:00', close: '23:30' },
  6: { open: '15:00', close: '23:30' },
  0: { open: '14:00', close: '23:30' },
};

/* The last booking is this many minutes before closing time */
const LAST_BOOKING_BEFORE_CLOSE = 90;


/* --------------------------------------------------------------------------
   3. AREAS
   -------------------------------------------------------------------------- */
const AREAS = {
  hall:    { name: 'Main hall',      note: 'Round table with cane chairs, facing the stage.' },
  booth:   { name: 'Window booth',   note: 'Leather booth by the window, with a screen on each side.' },
  high:    { name: 'High table',     note: 'Tall marble table for a group, with the whole room in view.' },
  lounge:  { name: 'Lounge',         note: 'Deep sofas beside the garden mural, close to the stage.' },
  terrace: { name: 'Terrace',        note: 'Garden sofas under the leaves and lanterns.' },
  garden:  { name: 'Garden',         note: 'Open air, under the sky, in front of the terrace.' },
  long:    { name: 'The long table', note: 'One table for a group, beside the green wall.' },
  vip:     { name: 'VIP room',       note: 'A private room with its own glass wall onto the stage.' },
};


/* --------------------------------------------------------------------------
   4. TABLES
   x and y are metres on the real floor: x runs along the front of the
   building, y goes from the car park towards the back. They place each table
   on the floor plan and inside the 360 rooms.
   -------------------------------------------------------------------------- */
const TABLES = [

  /* Main hall: 8 round tables, 3 chairs each. 1 to 4 by the windows, 5 to 8 by the stage */
  { id: '1', area: 'hall', seats: 3, x: 2.70,  y: 3.75 },
  { id: '2', area: 'hall', seats: 3, x: 5.70,  y: 3.75 },
  { id: '3', area: 'hall', seats: 3, x: 8.70,  y: 3.75 },
  { id: '4', area: 'hall', seats: 3, x: 11.70, y: 3.75 },
  { id: '5', area: 'hall', seats: 3, x: 3.05,  y: 7.45 },
  { id: '6', area: 'hall', seats: 3, x: 6.05,  y: 7.45, stage: true },
  { id: '7', area: 'hall', seats: 3, x: 9.05,  y: 7.45, stage: true },
  { id: '8', area: 'hall', seats: 3, x: 12.05, y: 7.45, stage: true },

  /* Booths under the front windows */
  { id: 'B1', area: 'booth', seats: 4, x: 4.5,  y: 0.8 },
  { id: 'B2', area: 'booth', seats: 4, x: 7.5,  y: 0.8 },
  { id: 'B3', area: 'booth', seats: 4, x: 10.5, y: 0.8 },
  { id: 'B4', area: 'booth', seats: 4, x: 13.5, y: 0.8 },

  /* The tall marble table in front of the VIP room */
  { id: 'H1', area: 'high', seats: 8, x: 3.8, y: 9.75 },

  /* Lounge */
  { id: 'L1', area: 'lounge', seats: 8, x: 15.6, y: 9.2, stage: true },

  /* Terrace, under the leaves */
  { id: 'T1', area: 'terrace', seats: 4, x: 1.90,  y: -1.75 },
  { id: 'T2', area: 'terrace', seats: 4, x: 4.85,  y: -1.75 },
  { id: 'T3', area: 'terrace', seats: 4, x: 7.80,  y: -1.75 },
  { id: 'T4', area: 'terrace', seats: 4, x: 10.75, y: -1.75 },
  { id: 'T5', area: 'terrace', seats: 4, x: 13.70, y: -1.75 },
  { id: 'T6', area: 'terrace', seats: 4, x: 16.65, y: -1.75 },

  /* Garden, open air */
  { id: 'G1', area: 'garden', seats: 4, x: 3.2,  y: -6.1 },
  { id: 'G2', area: 'garden', seats: 4, x: 8.2,  y: -6.1 },
  { id: 'G3', area: 'garden', seats: 4, x: 13.2, y: -6.1 },

  /* One long table for a group, and the private room */
  { id: 'LT',  area: 'long', seats: 8,  x: -3.0, y: 1.6 },
  { id: 'VIP', area: 'vip',  seats: 10, x: 3.9,  y: 14.0 },
];


/* --------------------------------------------------------------------------
   5. 360 ROOMS
   at     : where the visitor stands [x, y, eye height]
   face   : the direction they look first, in degrees (0 = towards the back
            wall, 90 = towards the bar, 180 = towards the car park)
   tables : which tables can be tapped from here
   doors  : arrows that lead to another room, and where they float
   -------------------------------------------------------------------------- */
const ROOMS = {
  hall: {
    name: 'Main hall', at: [4.3, 5.6, 1.6], face: 62,
    tables: ['1','2','3','4','5','6','7','8','H1','B1','B2','B3','B4'],
    doors: [
      { to: 'terrace', label: 'Terrace',         x: 0,    y: 1.7,  z: 1.5 },
      { to: 'stage',   label: 'Lounge and bar',  x: 15.6, y: 7.2,  z: 1.9 },
      { to: 'vip',     label: 'VIP room',        x: 4.0,  y: 11.1, z: 1.7 },
    ],
  },
  stage: {
    name: 'Lounge and bar', at: [13.9, 6.75, 1.6], face: 20,
    tables: ['3','4','7','8','B4','L1'],
    doors: [{ to: 'hall', label: 'Main hall', x: 4.3, y: 5.6, z: 1.7 }],
  },
  terrace: {
    name: 'Terrace', at: [-0.55, -2.75, 1.6], face: 62,
    tables: ['T1','T2','T3','G1','LT'],
    doors: [
      { to: 'hall',   label: 'Go inside', x: 0,   y: 1.7,   z: 1.5 },
      { to: 'garden', label: 'Garden',    x: 9.3, y: -4.0,  z: 1.6 },
    ],
  },
  garden: {
    name: 'Garden', at: [9.3, -3.75, 1.6], face: 208,
    tables: ['T2','T3','T4','T5','G1','G2','G3'],
    doors: [{ to: 'terrace', label: 'Terrace', x: -0.55, y: -3.4, z: 1.6 }],
  },
  vip: {
    name: 'VIP room', at: [4.0, 12.95, 1.5], face: 0,
    tables: ['VIP'],
    doors: [{ to: 'hall', label: 'Main hall', x: 4.0, y: 11.1, z: 1.4 }],
  },
};


/* --------------------------------------------------------------------------
   6. WHICH TABLES ARE TAKEN
   This demo makes up a steady pattern, so the same table on the same evening
   always gives the same answer. On the real website, replace the inside of
   this function with a call to the booking system.
   -------------------------------------------------------------------------- */
function isTaken(tableId, date, time) {
  const text = tableId + date + time.slice(0, 2);
  let sum = 7;

  for (const letter of text) {
    sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  }

  return sum % 100 < 30;
}
