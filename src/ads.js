/**
 * ads.js
 * ------------------------------------------------------------------
 * One picture that holds every advert in town: billboards, posters,
 * hanging banners and stall boards. All brands and people are made up.
 *
 * To change the words, edit BOARDS, POSTERS, BANNERS or FRONTS.
 */
import * as THREE from 'three';

/* name, big words, small words, colour 1, colour 2, letters, picture */
const BOARDS = [
  ['KAKAKI', '5G', 'Talk. Stream. Blow.', '#0a3fa8', '#1aa4e6', '#ffffff', 'person'],
  ['ZUMA COLA', 'Chill am!', 'Ice cold everywhere', '#8f0d12', '#e8281e', '#fff6e2', 'bottle'],
  ['PaySharp', 'Send money', 'Sharp sharp. No story.', '#045c3c', '#12b06a', '#fdf7c8', 'phone'],
  ['MAMA’S CHOICE', 'Seasoning', 'Sweet pass yesterday', '#c75b04', '#ffb31a', '#40120a', 'pot'],
];
/* kind, title, line, paper, ink, accent */
const POSTERS = [
  ['face', 'HON. ALARA', 'For Ward 4', '#eef3ea', '#0c5a2c', '#d8201c'], ['face', 'OWAMBE NITE', 'Live band', '#f0c018', '#111111', '#b01818'],
  ['words', 'ROOM TO LET', '0800 000 0000', '#f7f3e6', '#b3170f', '#111111'], ['face', 'PASTOR DELE', '3 nights of power', '#1d2f7a', '#ffffff', '#f5c518'],
  ['words', 'LESSON TEACHER', 'Maths • English', '#fff8b8', '#123a8c', '#b3170f'], ['face', 'DJ KOKO', 'Beach jam', '#e5531b', '#fff3da', '#111111'],
  ['face', 'IYA OGE', 'Hair • Nails', '#f6d3de', '#7a1040', '#111111'], ['words', 'CAR FOR SALE', 'Buy and drive', '#ffffff', '#0b0b0b', '#d8201c'],
  ['face', 'EKO FIGHTS', 'Dambe Saturday', '#17181c', '#f2b705', '#e8281e'], ['words', 'PLUMBER', 'Call Sunday', '#dfeef5', '#0a4d80', '#0a4d80'],
  ['face', 'CHIEF BAYO', '70th birthday', '#f4ead2', '#5a2a0a', '#0c5a2c'], ['words', 'STOP!', 'Do not urinate here', '#f7f3e6', '#c5160e', '#c5160e'],
  ['face', 'LAFF DON BURST', 'Comedy show', '#7b1fa2', '#ffe14a', '#ffffff'], ['words', 'JAMB • WAEC', 'Register now', '#e6f6e6', '#0b6b2e', '#c5160e'],
  ['face', 'AJE JERSEYS', 'New arrival', '#0f6ea8', '#ffffff', '#ffe14a'], ['words', 'BORE HOLE', 'Drilling • Repairs', '#fff3da', '#1b1b1b', '#0f6ea8'],
];
const BANNERS = [['KAKAKI 5G', '#0b49b5', '#fff'], ['ZUMA COLA', '#c5160e', '#fff'], ['PaySharp', '#0a7a4c', '#fdf7c8'], ['OMI PURE WATER', '#0f86c4', '#fff']];
const FRONTS = [['FRESH TOMATO • PEPPER', '#0d5f86', '#ffe96b'], ['GOD’S TIME FRUITS', '#8a1f16', '#fff0c8'], ['MAMA NKECHI FOODS', '#11633a', '#fff'], ['COLD WATER • MINERAL', '#1a4fa0', '#fff']];

export function drawAds(g) {
  const fill = (c, ...r) => { g.fillStyle = c; g.fillRect(...r); };
  const words = (t, x, y, size, colour, max, weight = 900, align = 'center') => { g.fillStyle = colour; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`; g.fillText(t, x, y, max); };
  /* A printed portrait: shoulders, neck, face with light from the left. */
  const bust = (x, y, s, cloth, skin = ['#8a5a3a', '#3a2014']) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    fill(cloth, -1, -1, 0, 0);
    g.fillStyle = cloth; g.beginPath(); g.moveTo(-52, 60); g.quadraticCurveTo(-50, 14, -16, 8); g.lineTo(16, 8); g.quadraticCurveTo(50, 14, 52, 60); g.fill();
    const q = g.createLinearGradient(-24, 0, 26, 0); q.addColorStop(0, skin[0]); q.addColorStop(1, skin[1]);
    g.fillStyle = q; g.fillRect(-10, -12, 20, 26); g.beginPath(); g.ellipse(0, -30, 20, 26, 0, 0, 7); g.fill();
    g.fillStyle = '#0e0a08'; g.beginPath(); g.ellipse(0, -44, 20.5, 15, 0, Math.PI, 0); g.fill(); g.fillRect(-20.5, -45, 41, 4);
    for (const k of [-8, 8]) { fill('#f0e6d8', k - 4, -32, 8, 4); fill('#120a06', k - 1.5, -32.5, 4, 5); fill('#120a06', k - 5, -38, 10, 2); }
    fill('#f5ece0', -7, -16, 14, 3.5); fill(skin[1], -3, -25, 6, 4);
    g.restore();
  };

  /* ---- four billboards, 512 x 256 each ---- */
  BOARDS.forEach(([name, big, small, c1, c2, ink, pic], i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
    g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip();
    const q = g.createLinearGradient(x, y, x + 512, y + 256); q.addColorStop(0, c1); q.addColorStop(1, c2); g.fillStyle = q; g.fillRect(x, y, 512, 256);
    g.globalAlpha = 0.16; g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + 430, y + 140, 50 + k * 42, 0, 7); g.fill(); } g.globalAlpha = 1;
    if (pic === 'person') bust(x + 420, y + 170, 1.75, '#f2b705');
    if (pic === 'bottle') for (const [dx, t] of [[372, -0.14], [442, 0.1]]) { g.save(); g.translate(x + dx, y + 150); g.rotate(t); fill('#2a0705', -22, -46, 44, 130); fill('#2a0705', -9, -92, 18, 50); fill('#e9e2d0', -10, -100, 20, 12); fill('#f7efdc', -22, -12, 44, 40); fill('#c5160e', -22, 0, 44, 14); g.globalAlpha = 0.35; fill('#fff', -16, -40, 6, 118); g.restore(); }
    if (pic === 'phone') { g.save(); g.translate(x + 424, y + 134); g.rotate(0.14); fill('#0c0c0e', -54, -104, 108, 212); fill('#f4fbf6', -47, -92, 94, 184); fill('#12b06a', -47, -92, 94, 44); fill('#0c0c0e', -32, -26, 64, 12); fill('#c9d6ce', -32, 2, 64, 8); fill('#c9d6ce', -32, 20, 44, 8); fill('#f5c518', -32, 48, 64, 24); g.restore(); }
    if (pic === 'pot') { g.fillStyle = '#5a1a0a'; g.beginPath(); g.ellipse(x + 415, y + 176, 84, 62, 0, 0, 7); g.fill(); g.fillStyle = '#d8331c'; g.beginPath(); g.ellipse(x + 415, y + 138, 80, 24, 0, 0, 7); g.fill(); for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? '#2f8a34' : '#ffd25a'; g.beginPath(); g.arc(x + 360 + k * 14, y + 136 + (k % 3) * 6 - 6, 7, 0, 7); g.fill(); } }
    words(name, x + 24, y + 54, 46, ink, 320, 900, 'left'); words(big, x + 24, y + 128, big.length < 4 ? 104 : 56, ink, 310, 900, 'left'); words(small, x + 24, y + 206, 25, ink, 310, 700, 'left');
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + k * 128, y); g.lineTo(x + k * 128, y + 256); g.stroke(); } // joins between the sheets
    g.restore();
  });

  /* ---- sixteen posters, 128 x 176 each ---- */
  POSTERS.forEach(([kind, title, line, paper, ink, accent], i) => {
    const x = (i % 8) * 128, y = 512 + Math.floor(i / 8) * 176;
    g.save(); g.beginPath(); g.rect(x, y, 128, 176); g.clip();
    fill(paper, x, y, 128, 176);
    if (kind === 'face') { fill(accent, x, y + 40, 128, 84); bust(x + 64, y + 118, 0.98, ink === '#ffffff' ? '#e8e2d2' : ink, i % 3 ? ['#8a5a3a', '#3a2014'] : ['#6a412a', '#26140c']); fill(paper, x, y + 124, 128, 52); words(title, x + 64, y + 21, 22, ink, 118); words(line, x + 64, y + 148, 17, ink, 116, 700); } else { fill(ink, x + 6, y + 6, 116, 4); fill(ink, x + 6, y + 166, 116, 4); title.split(' ').forEach((w, k, all) => words(w, x + 64, y + 84 + (k - (all.length - 1) / 2) * 34 - 12, 30, ink, 116)); words(line, x + 64, y + 146, 15, accent, 114, 700); }
    g.restore();
  });

  /* ---- hanging banners and stall boards, 256 x 64 each ---- */
  BANNERS.forEach(([t, bg, ink], i) => { const x = i * 256; fill(bg, x, 864, 256, 64); fill(ink, x + 5, 869, 5, 54); fill(ink, x + 246, 869, 5, 54); words(t, x + 128, 898, 36, ink, 220); });
  FRONTS.forEach(([t, bg, ink], i) => { const x = i * 256; fill(bg, x, 928, 256, 96); words(t, x + 128, 976, 27, ink, 236); });

  /* sun, rain and dust on everything */
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${Math.random() < 0.55 ? '92,64,40' : '235,228,210'},${Math.random() * 0.13})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 1 + Math.random() * 5, 8 + Math.random() * 70); }
}

const cell = (x, y, w, h) => { const e = 1.5; return [[(x + e) / 1024, 1 - (y + h - e) / 1024], [(x + w - e) / 1024, 1 - (y + h - e) / 1024], [(x + w - e) / 1024, 1 - (y + e) / 1024], [(x + e) / 1024, 1 - (y + e) / 1024]]; };
export const boardUV = (i) => cell((i % 2) * 512, Math.floor(i / 2) * 256, 512, 256);
export const posterUV = (i) => cell((i % 8) * 128, 512 + Math.floor(i / 8) * 176, 128, 176);
export const bannerUV = (i) => { const c = cell(i * 256, 864, 256, 64); return [c[1], c[2], c[3], c[0]]; }; // turned, to hang from top to bottom
export const frontUV = (i) => cell(i * 256, 928, 256, 96);

export function adsTexture(size) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = size;
  g.scale(size / 1024, size / 1024);
  drawAds(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
