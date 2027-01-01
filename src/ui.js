/**
 * ui.js
 * The screen layer: bars, money, map, buttons, shop sheets, messages,
 * and the touch / keyboard controls.
 */
import { JETTIES } from './street-life.js';
export const naira = (n) => '₦' + Math.round(n).toLocaleString('en-NG');
const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.stick = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.keys = {};
    this.pressed = {};   // buttons tapped since the last frame
    this.held = {};      // buttons being held down
    this.sheetOpen = false;
    this.bindTouch();
    this.bindKeys();
  }

  /* ---------------- controls ---------------- */
  bindTouch() {
    const zone = $('touch'), base = $('stick'), knob = $('knob');
    let moveId = null, lookId = null, ox = 0, oy = 0, lx = 0, ly = 0;

    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; if (e.button === 0) this.pressed.attack = true; return; }
      if (!this.driving && e.clientX < innerWidth * 0.48 && moveId === null && e.clientY > innerHeight * 0.3) {
        moveId = e.pointerId; ox = e.clientX; oy = e.clientY;
        base.style.left = `${ox}px`; base.style.top = `${oy}px`; base.classList.add('on');
      } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
      zone.setPointerCapture?.(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === moveId) {
        let dx = (e.clientX - ox) / 52, dy = (e.clientY - oy) / 52; const l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        this.stick.x = dx; this.stick.y = dy; knob.style.transform = `translate(${dx * 38}px, ${dy * 38}px)`;
      } else if (e.pointerId === lookId || (e.pointerType === 'mouse' && document.pointerLockElement)) {
        const mx = document.pointerLockElement ? e.movementX : e.clientX - lx, my = document.pointerLockElement ? e.movementY : e.clientY - ly;
        this.look.x += mx; this.look.y += my; lx = e.clientX; ly = e.clientY;
      }
    });
    const end = (e) => {
      if (e.pointerId === moveId) { moveId = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); }
      if (e.pointerId === lookId) lookId = null;
    };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    addEventListener('contextmenu', (e) => e.preventDefault());

    for (const b of document.querySelectorAll('[data-btn]')) {
      const k = b.dataset.btn;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pressed[k] = true; this.held[k] = true; b.classList.add('down'); b.setPointerCapture?.(e.pointerId); });
      const up = () => { this.held[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
  }

  bindKeys() {
    const map = { KeyE: 'use', Space: 'jump', KeyF: 'attack', KeyQ: 'block', KeyH: 'horn', KeyR: 'swap', KeyB: 'bag', KeyJ: 'work', ShiftLeft: 'run', ShiftRight: 'run' };
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; this.keys[e.code] = true; const k = map[e.code]; if (k) { if (!e.repeat) this.pressed[k] = true; this.held[k] = true; } if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; const k = map[e.code]; if (k) this.held[k] = false; });
    addEventListener('blur', () => { this.keys = {}; this.held = {}; });
  }

  /* Direction the player wants to go: x right, y down the screen. */
  move() {
    const k = this.keys;
    const x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0) + this.stick.x;
    const y = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + this.stick.y;
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }

  /** Swaps the joystick for arrow buttons while you are in a vehicle. */
  drive(on) {
    this.driving = on; this.stick.x = this.stick.y = 0; this.held = {};
    document.body.classList.toggle('driving', on);
    this.show('walkBtns', !on); this.show('driveBtns', on); this.show('steerBtns', on); this.show('speed', on);
  }

  take(k) { const v = this.pressed[k]; this.pressed[k] = false; return !!v; }
  endFrame() { this.pressed = {}; this.look.x = this.look.y = 0; }

  /* ---------------- status ---------------- */
  set(id, text) { const e = $(id); if (e.textContent !== text) e.textContent = text; }
  bar(id, v) { $(id).style.transform = `scaleX(${Math.max(0, Math.min(1, v / 100))})`; }
  show(id, on) { $(id).classList.toggle('hide', !on); }
  stars(n) { const e = $('stars'); if (e.dataset.n !== String(n)) { e.dataset.n = n; e.innerHTML = n ? '<i>★</i>'.repeat(n) + '<i class="off">★</i>'.repeat(3 - n) : ''; } }

  prompt(text) { const b = $('use'); b.classList.toggle('hide', !text); if (text && b.firstElementChild.textContent !== text) b.firstElementChild.textContent = text; }

  toast(text, kind = '') {
    const box = $('toasts'), t = document.createElement('div');
    t.className = `toast ${kind}`; t.textContent = text; box.prepend(t);
    while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3600);
  }

  flash() { const f = $('hurt'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  async fade(text, mid) {
    const f = $('fade'); f.firstElementChild.textContent = text; f.classList.add('on');
    await new Promise((r) => setTimeout(r, 700)); mid(); await new Promise((r) => setTimeout(r, 1000)); f.classList.remove('on');
  }

  /**
   * A sheet that slides up with choices.
   * options: [{ label, note, price, off, go() }]  go() may return true to keep it open.
   */
  sheet(title, text, options, { closable = true } = {}) {
    const s = $('sheet'); this.sheetOpen = true; s.classList.remove('hide');
    $('sheetTitle').textContent = title; $('sheetText').textContent = text; $('sheetClose').classList.toggle('hide', !closable);
    const list = $('sheetList'); list.innerHTML = '';
    for (const o of options) {
      const b = document.createElement('button'); b.className = 'opt'; b.disabled = !!o.off;
      const l = document.createElement('span'); l.innerHTML = '<b></b><small></small>'; l.firstChild.textContent = o.label; l.lastChild.textContent = o.note ?? '';
      const p = document.createElement('em'); p.textContent = o.price ?? ''; b.append(l, p);
      b.addEventListener('click', () => { if (!o.go()) this.close(); }); list.append(b);
    }
    $('sheetClose').onclick = () => this.close();
  }
  close() { this.sheetOpen = false; $('sheet').classList.add('hide'); }

  /* ---------------- little map ---------------- */
  buildMap(solids, roads) {
    const S = 4, W = 200; this.mapScale = S; this.mapHalf = W / 2;
    const c = (this.mapPic = document.createElement('canvas')); c.width = c.height = W * S; const g = c.getContext('2d'), X = (v) => (v + W / 2) * S;
    g.fillStyle = '#6d5c47'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#34363a';
    roads.at.forEach((r, i) => { g.fillRect(X(r - roads.halfX[i]), X(-64), roads.halfX[i] * 2 * S, 128 * S); g.fillRect(X(-64), X(r - roads.halfZ[i]), 128 * S, roads.halfZ[i] * 2 * S); });
    g.fillRect(X(63), X(-62), 9 * S, 124 * S); g.fillStyle = '#1f5566'; g.fillRect(X(75), 0, 400, c.height); g.fillStyle = '#a58a68'; for (const [z, w] of JETTIES) g.fillRect(X(75), X(z - w / 2), 19 * S, w * S);
    for (const s of solids) if (s.tag === 'house') { g.fillStyle = '#b9ab92'; g.fillRect(X(s.x0), X(s.z0), (s.x1 - s.x0) * S, (s.z1 - s.z0) * S); }
  }
  drawMap(px, pz, yaw, marks) {
    const c = $('map'), g = c.getContext('2d'), R = c.width / 2, z = 1.05;
    g.save(); g.clearRect(0, 0, c.width, c.height); g.beginPath(); g.arc(R, R, R - 2, 0, 7); g.clip(); g.fillStyle = px > 0 ? '#1f5566' : '#5d4e3c'; g.fillRect(0, 0, c.width, c.height);
    g.translate(R, R); g.rotate(yaw); g.scale(z, z);
    g.drawImage(this.mapPic, -(px + this.mapHalf) * this.mapScale, -(pz + this.mapHalf) * this.mapScale);
    for (const m of marks) {
      let dx = (m.x - px) * this.mapScale, dz = (m.z - pz) * this.mapScale; const l = Math.hypot(dx, dz), max = (R - 9) / z;
      if (l > max) { if (!m.far) continue; dx *= max / l; dz *= max / l; }
      g.fillStyle = m.c; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.arc(dx, dz, m.r ?? 5, 0, 7); g.fill(); g.stroke();
    }
    g.restore();
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(R, R - 9); g.lineTo(R + 6, R + 7); g.lineTo(R, R + 3); g.lineTo(R - 6, R + 7); g.closePath(); g.stroke(); g.fill();
  }
}
