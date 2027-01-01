/**
 * people-ai.js
 * ------------------------------------------------------------------
 * The crowd. Each person has a simple mind made of a few moods:
 * walking, chatting, selling, running away, fighting, lying down.
 */
import * as THREE from 'three';
import { Character, randomLook } from './people.js';
import { itemMesh } from './items.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* Walkways: one loop round each of the four blocks, plus the market. */
export const LOOPS = [[-55.2, -8.7, -55.3, -7.4], [8.7, 55.2, -55.3, -7.4], [-55.2, -8.7, 7.4, 55.3], [8.7, 55.2, 7.4, 55.3]]
  .map(([x0, x1, z0, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);

const LINES = {
  greet: ['How far now?', 'My brother, wetin dey?', 'Good day o.', 'You don chop?', 'God dey.', 'Traffic choke today.', 'NEPA don take light again.', 'E go better.', 'Abeg I dey rush.', 'You too much!', 'Price of rice don go up o.'],
  scared: ['Ye!', 'Abeg o!', 'Thief! Thief!', 'Somebody help!', 'Jesus!', 'Run o!'],
  angry: ['You dey craze?', 'I go show you today!', 'Come here!', 'Who send you?'],
  agbero: ['Oga, drop something for the boys!', 'Your money for this junction!', 'Chairman, do your boys well.'],
  jacked: ['My motor! My motor o!', 'Wetin I do you?!', 'Armed robber!'],
};
export const say = (k) => pick(LINES[k]);

export const POLICE_LOOK = { body: 'male', skin: '#5f3820', hair: 'cap', hatColour: '#14161d', top: 'tee', topColour: '#171a24', topPattern: 0, bottom: 'trousers', bottomColour: '#14161d', bottomPattern: 0, accent: '#888', shoes: 'sneakers', shoeColour: '#0d0d0f', size: 1.02, width: 1.06 };
const AGBERO_LOOK = () => ({ ...randomLook('male'), top: 'tee', topColour: pick(['#7c1f1c', '#1d5a3a', '#e9e6df']), hair: pick(['dreads', 'cap', 'lowcut']), size: 1.03, width: 1.12, bottom: pick(['trousers', 'shorts']) });

export class Person {
  constructor(g, kind = 'civil', wear = null) {
    this.g = g;
    this.kind = kind;
    const look = wear ? wear : kind === 'police' ? POLICE_LOOK : kind === 'agbero' ? AGBERO_LOOK() : randomLook();
    this.ch = new Character(look, 'low');
    g.scene.add(this.ch.group);
    this.p = this.ch.group.position;
    this.yaw = rand(0, 6);
    this.mood = 'walk';
    this.hp = this.maxHp = kind === 'agbero' ? 95 : kind === 'police' ? 110 : 60;
    this.timer = rand(0, 3);
    this.speed = 0;
    this.brave = Math.random();
    this.phase = Math.random() * 10;
    this.home = null;
    if (kind === 'police') {
      // every officer carries a baton; it is swapped for a pistol when they shoot
      this.baton = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.62, 7).translate(0, 0.24, 0), new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.4 }));
      this.hold(this.baton);
    }
  }

  hold(m) { m.position.set(0, 0.085, 0.03); m.rotation.set(Math.PI / 2, 0, 0); this.ch.bones.handR.add(m); }

  get alive() { return this.mood !== 'down'; }

  /** Puts a walking person somewhere on a walkway. */
  toWalkway(near, min, max) {
    for (let tries = 0; tries < 24; tries++) {
      const loop = pick(LOOPS), i = Math.floor(Math.random() * 4), a = loop[i], b = loop[(i + 1) % 4], t = Math.random();
      const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - near.x, z - near.z);
      if (d < min || d > max) continue;
      this.loop = loop; this.dir = Math.random() < 0.5 ? 1 : 3; this.corner = this.dir === 1 ? (i + 1) % 4 : i;
      this.off = rand(-0.55, 0.55);
      this.p.set(x, 0.16, z); this.mood = 'walk'; this.hp = this.maxHp; this.timer = rand(4, 20); this.pace = rand(1.15, 1.65);
      return true;
    }
    return false;
  }

  bubble(text) { this.g.bubble(this, text); }

  face(x, z, dt, rate = 9) {
    const want = Math.atan2(x - this.p.x, z - this.p.z);
    let d = ((want - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    this.yaw += d * Math.min(1, dt * rate);
    return Math.abs(d);
  }

  go(x, z, speed, dt) {
    this.face(x, z, dt);
    this.speed += (speed - this.speed) * Math.min(1, dt * 6);
    this.p.x += Math.sin(this.yaw) * this.speed * dt;
    this.p.z += Math.cos(this.yaw) * this.speed * dt;
  }

  /** Someone hit this person. */
  hurt(dmg, from, hard) {
    if (!this.alive) return;
    this.hp -= dmg;
    this.face(from.x, from.z, 1, 1);
    this.p.x -= Math.sin(this.yaw) * (hard ? 0.5 : 0.18); this.p.z -= Math.cos(this.yaw) * (hard ? 0.5 : 0.18);
    if (this.hp <= 0) return this.down();
    this.stun = 0.42;
    this.ch.play(Math.random() < 0.5 ? 'hitHead' : 'hitChest', { restart: true, fade: 0.06, speed: 1.3 });
    if (this.kind === 'civil' && this.mood !== 'fight') {
      if (this.brave > 0.72 && this.ch.look.body === 'male') { this.mood = 'fight'; this.bubble(say('angry')); } else this.scare(from, 9);
    } else if (this.kind !== 'civil') this.mood = this.kind === 'police' ? 'chase' : 'fight';
    if (this.thief) this.mood = 'flee';
  }

  down() {
    this.mood = 'down'; this.timer = 11; this.speed = 0;
    this.ch.play('fall', { restart: true, fade: 0.1, speed: 1.25 });
    this.g.onDown(this);
  }

  scare(from, time = 7) {
    if (this.thief || this.kind !== 'civil' || !this.alive || this.mood === 'fight' || this.mood === 'sell') return;
    if (this.mood !== 'flee' && Math.random() < 0.35) this.bubble(say('scared'));
    this.mood = 'flee'; this.timer = time; this.fx = from.x; this.fz = from.z;
  }

  update(dt) {
    const g = this.g, pl = g.player, d = Math.hypot(pl.p.x - this.p.x, pl.p.z - this.p.z);
    this.dist = d; this.timer -= dt;
    let clip = 'idle', rate = 1;

    if (this.stun > 0) { this.stun -= dt; clip = null; }
    else if (this.mood === 'down') {
      clip = null;
      if (this.timer < 0) { if (this.kind === 'civil' || this.kind === 'police') { this.gone = true; } else { this.mood = 'rest'; this.timer = 45; this.hp = this.maxHp; this.ch.play('sit'); } }
    } else if (this.mood === 'walk') {
      const c = this.loop[this.corner], n = this.loop[(this.corner + this.dir) % 4], tx = c[0] + this.off, tz = c[1] + this.off;
      if (Math.hypot(tx - this.p.x, tz - this.p.z) < 1.1) this.corner = (this.corner + this.dir) % 4;
      this.go(tx, tz, this.pace, dt); clip = 'walk'; rate = this.pace / 1.35;
      if (this.timer < 0) { this.mood = 'chat'; this.timer = rand(3, 9); }
    } else if (this.mood === 'chat') {
      this.speed = 0; clip = this.brave > 0.5 ? 'talk' : 'idle'; if (d < 2.2) this.face(pl.p.x, pl.p.z, dt, 4);
      if (this.timer < 0) { this.mood = 'walk'; this.timer = rand(8, 30); }
    } else if (this.mood === 'sell') {
      clip = this.brave > 0.5 ? 'talk' : 'idle'; if (d < 3.5) this.face(pl.p.x, pl.p.z, dt, 4);
    } else if (this.mood === 'rest') {
      clip = 'idle'; if (this.timer < 0) this.mood = 'post';
    } else if (this.mood === 'flee') {
      const a = Math.atan2(this.p.x - this.fx, this.p.z - this.fz) + Math.sin(this.phase) * 0.6;
      this.go(this.p.x + Math.sin(a) * 5, this.p.z + Math.cos(a) * 5, 4.9, dt); clip = 'sprint'; rate = 0.85;
      if (this.timer < 0) { if (this.loop) { this.mood = 'walk'; this.timer = 12; this.corner = this.loop.reduce((b, c, i) => (Math.hypot(c[0] - this.p.x, c[1] - this.p.z) < Math.hypot(this.loop[b][0] - this.p.x, this.loop[b][1] - this.p.z) ? i : b), 0); } else this.gone = true; }
    } else if (this.mood === 'post') {
      // An area boy standing at his corner, watching who passes.
      const back = Math.hypot(this.home.x - this.p.x, this.home.z - this.p.z);
      if (back > 1.5) { this.go(this.home.x, this.home.z, 1.5, dt); clip = 'walk'; } else { this.speed = 0; clip = this.brave > 0.5 ? 'talk' : 'idle'; if (d < 9) this.face(pl.p.x, pl.p.z, dt, 3); }
      if (this.lead && d < 5.5 && !pl.vehicle && g.time > g.tollAt && g.save.rep < 12 && !g.ui.sheetOpen && pl.p.y < 1) { this.mood = 'ask'; this.timer = 9; this.bubble(say('agbero')); g.askToll(this); }
    } else if (this.mood === 'ask') {
      if (d > 1.7) { this.go(pl.p.x, pl.p.z, 2.6, dt); clip = 'walk'; rate = 1.7; } else { this.face(pl.p.x, pl.p.z, dt); clip = 'talk'; this.speed = 0; }
      if (this.timer < 0 || d > 14) { g.tollAt = g.time + 70; if (d < 14 && Math.random() < 0.6) { this.bubble(say('angry')); g.angerBoys(); } else this.mood = 'post'; }
    } else if (this.mood === 'return') {
      // officers run back to their car when you drive off
      const c = this.car; if (!c || c.leaving) this.mood = 'giveup'; else { this.go(c.x, c.z, 5.2, dt); clip = 'sprint'; rate = 0.85; if (Math.hypot(c.x - this.p.x, c.z - this.p.z) < 2.3) { c.crew++; c.driver = 'police'; this.dead = true; } if (!pl.vehicle && d < 16) this.mood = 'chase'; }
    } else if (this.mood === 'giveup') {
      this.speed = 0; clip = 'talk'; if (!pl.vehicle && g.heat > 0 && d < 24) this.mood = 'chase'; else if (d > 34) this.gone = true;
    } else if (this.mood === 'fight' || this.mood === 'chase') {
      clip = this.chase(dt, d); rate = clip === 'sprint' ? 0.9 : 1;
      if (this.mood === 'fight' && (d > 32 || pl.ko)) this.mood = this.home ? 'post' : 'walk', this.loop ?? this.toWalkway(pl.p, 20, 60);
    }

    if (clip) this.ch.play(clip, { speed: rate, fade: 0.2 });

    // stay out of walls and stand on whatever is below
    if (this.mood !== 'down' && this.mood !== 'sell') { const q = { x: this.p.x, z: this.p.z }; const hit = g.world.collision.push(q, 0.28, this.p.y, 1.7, 0.45); this.p.x = q.x; this.p.z = q.z; if (hit && this.mood === 'flee') this.phase += dt * 9; }
    const gy = g.world.collision.ground(this.p.x, this.p.z, this.p.y + 0.46); this.p.y += (gy - this.p.y) * Math.min(1, dt * (gy < this.p.y - 0.5 ? 5 : 14));
    this.ch.group.rotation.y = this.yaw;

    // People far away are animated less often to save battery.
    this.acc = (this.acc || 0) + dt; const every = d > 38 ? 0.1 : d > 20 ? 0.045 : 0;
    if (this.acc >= every) { this.ch.update(this.acc); this.acc = 0; }
    this.ch.mesh.castShadow = d < 24;
  }

  /** Running after the player, then hitting, shooting or arresting. */
  chase(dt, d) {
    const g = this.g, pl = g.player, police = this.kind === 'police', level = Math.abs(pl.p.y - this.p.y) < 1.4;
    const wheels = pl.vehicle ? Math.abs(pl.vehicle.speed) : 0;

    // in the middle of a punch or a baton swing
    if (this.busy > 0) {
      this.busy -= dt; this.face(pl.p.x, pl.p.z, dt);
      if (!this.struck && this.busy < 0.42) { this.struck = true; if (d < (police ? 2.0 : 1.75) && level) g.hitPlayer(police ? 10 : this.kind === 'agbero' ? 9 : 7, this); }
      return null;
    }

    // Nobody can outrun a moving keke: after a few seconds they stop, out of breath.
    if (police && wheels > 3.5) { this.breath = (this.breath ?? 4) - dt; if (this.breath < 0 && d > 6) { this.breath = 4; this.mood = this.car ? 'return' : 'giveup'; if (d < 25) this.bubble('Stop that vehicle!'); return 'idle'; } } else this.breath = Math.min(4, (this.breath ?? 4) + dt);

    // at three stars, or when you have fired a gun, officers shoot from a distance
    const armed = police && (g.gunfire > 0 || (g.heat > 2 && (g.resist > 0 || wheels > 2 || pl.speed > 3)));
    if (armed && d > 3.5 && d < 24 && !pl.ko) {
      if (!this.gun) { this.baton.visible = false; this.gun = itemMesh('pistol'); g.gunInHand(this.ch, this.gun); }
      this.shootT = (this.shootT ?? rand(0.6, 1.4)) - dt;
      const a = Math.atan2(pl.p.x - this.p.x, pl.p.z - this.p.z), clear = g.world.collision.ray(this.p.x, this.p.y + 1.4, this.p.z, Math.sin(a), (pl.p.y - this.p.y) / d, Math.cos(a), d) >= d - 0.6;
      if (clear && d < 17) { this.speed = 0; this.face(pl.p.x, pl.p.z, dt); if (this.shootT < 0) { this.shootT = rand(1.0, 2.1); g.policeShot(this, d); } return 'aim'; }
    } else if (this.gun && d <= 3.5) { this.gun.removeFromParent(); this.gun = null; this.baton.visible = true; }

    // Blocked by a stall or a wall? Walk round it for a moment, then try again.
    this.wasT = (this.wasT ?? 0.5) - dt;
    if (this.wasT < 0) {
      const moved = Math.hypot(this.p.x - (this.wasX ?? -99), this.p.z - (this.wasZ ?? -99));
      if (moved < 0.55 && d > 2.2) { this.roundT = rand(0.7, 1.8); this.roundSide = this.roundSide ? -this.roundSide : Math.random() < 0.5 ? 1 : -1; }
      this.wasT = 0.5; this.wasX = this.p.x; this.wasZ = this.p.z;
    }
    if (this.roundT > 0 && d > 1.6) {
      this.roundT -= dt;
      const a = Math.atan2(pl.p.x - this.p.x, pl.p.z - this.p.z) + this.roundSide * 1.75;
      this.go(this.p.x + Math.sin(a) * 3, this.p.z + Math.cos(a) * 3, 4.6, dt);
      return 'sprint';
    }

    if (d > (police ? 1.5 : 1.35)) { this.go(pl.p.x, pl.p.z, d > 4 ? (police ? 5.3 : 5.0) : 2.9, dt); return this.speed > 3.4 ? 'sprint' : 'jog'; }
    this.speed = 0; this.face(pl.p.x, pl.p.z, dt);

    // You only get arrested if you are not fighting back.
    if (police && g.resist <= 0) { if (level) g.grab(this, dt); return 'guard'; }
    this.cool = (this.cool ?? 0.4) - dt;
    if (this.cool < 0 && !pl.ko && !pl.vehicle) { this.cool = rand(0.5, 1.3); this.busy = police ? 0.85 : 0.75; this.struck = false; this.ch.play(police ? 'swing' : Math.random() < 0.5 ? 'jab' : 'cross', { restart: true, fade: 0.08, speed: police ? 1.5 : 1.15 }); g.sound.whoosh(); return null; }
    return 'guard';
  }

  remove() { this.g.scene.remove(this.ch.group); this.ch.dispose(); }
}
