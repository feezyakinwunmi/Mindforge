/**
 * traffic.js
 * Cars, danfos and kekes that drive themselves. The roads form a 3 x 3 grid
 * of junctions; each vehicle follows the right-hand lane and picks a random
 * turn at every junction.
 */
import { Vehicle, CAR_COLOURS, BUS_COLOURS } from './vehicles.js';
import { Character, randomLook } from './people.js';
import { ROADS } from './world.js';

const OKADA_COLOURS = ['#a3201a', '#244a9a', '#17181c', '#1f6a3a'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const near = (i, j) => [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && a < 3 && b >= 0 && b < 3);

function lane([ai, aj], [bi, bj]) {
  const ax = ROADS.at[ai], az = ROADS.at[aj], bx = ROADS.at[bi], bz = ROADS.at[bj], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l;
  const half = dx ? ROADS.halfZ[aj] : ROADS.halfX[ai], off = half * 0.5, rx = -dz * off, rz = dx * off; // right-hand side
  return { dx, dz, s: [ax + dx * 11 + rx, az + dz * 11 + rz], e: [bx - dx * 11 + rx, bz - dz * 11 + rz] };
}

export class Traffic {
  constructor(g, count) { this.g = g; this.cars = []; this.count = count; }

  /** Starts a new vehicle at a junction that the player cannot see closely. */
  spawn() {
    const p = this.g.player.p; let a;
    for (let t = 0; t < 12; t++) { a = [Math.floor(Math.random() * 3), Math.floor(Math.random() * 3)]; if (Math.hypot(ROADS.at[a[0]] - p.x, ROADS.at[a[1]] - p.z) > 42) break; }
    const b = pick(near(...a)), L = lane(a, b);
    if (this.g.vehicles.some((v) => Math.hypot(v.x - L.s[0], v.z - L.s[1]) < 11)) return;
    const type = pick(['danfo', 'danfo', 'keke', 'keke', 'okada', 'okada', 'okada', 'taxi', 'car', 'bus']), v = new Vehicle(type, type === 'car' ? pick(CAR_COLOURS) : type === 'bus' ? pick(BUS_COLOURS) : type === 'okada' ? pick(OKADA_COLOURS) : undefined);
    v.x = L.s[0]; v.z = L.s[1]; v.yaw = Math.atan2(L.dx, L.dz); v.ai = { a, b, pts: [L.e], top: { danfo: 9, keke: 7, car: 10, okada: 10, taxi: 10, bus: 7.5 }[type] * (0.85 + Math.random() * 0.3), stuck: 0 };
    if (type === 'keke' || type === 'okada') { v.npc = new Character({ ...randomLook('male'), hair: type === 'okada' ? 'cap' : 'lowcut' }, 'low'); seat(v, v.npc); v.npc.play(v.spec.sit); v.npc.update(0.01); }
    if (type === 'okada' && this.cars.filter((c) => c.mate).length < 3 && Math.random() < 0.7) { v.mate = new Character(randomLook(), 'low'); v.body.add(v.mate.group); v.mate.group.position.set(0, 0.46, -0.52); v.mate.play('sit'); v.mate.update(0.01); } // a passenger on the back
    v.driver = 'ai'; this.g.addVehicle(v); this.cars.push(v);
  }

  plan(v) {
    const { a, b } = v.ai, opts = near(...b).filter(([i, j]) => i !== a[0] || j !== a[1]), c = pick(opts.length ? opts : near(...b));
    const L1 = lane(a, b), L2 = lane(b, c), E = L1.e, S = L2.s, k = L1.dx ? [S[0], E[1]] : [E[0], S[1]], straight = L1.dx === L2.dx && L1.dz === L2.dz;
    if (straight) v.ai.pts.push(S); else for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; v.ai.pts.push([u * u * E[0] + 2 * u * t * k[0] + t * t * S[0], u * u * E[1] + 2 * u * t * k[1] + t * t * S[1]]); }
    v.ai.pts.push(L2.e); v.ai.a = b; v.ai.b = c; v.ai.slow = straight ? 1 : 0.5;
  }

  release(v) { this.cars = this.cars.filter((c) => c !== v); v.ai = null; if (v.npc) { v.body.remove(v.npc.group); v.npc.dispose(); v.npc = null; } if (v.mate) { v.body.remove(v.mate.group); v.mate.dispose(); v.mate = null; } v.driver = null; }

  update(dt) {
    const g = this.g, pl = g.player;
    if (this.cars.length < this.count && Math.random() < dt * 1.2) this.spawn();
    for (const v of [...this.cars]) {
      const ai = v.ai; if (ai.pts.length < 2) this.plan(v);
      const [tx, tz] = ai.pts[0], dx = tx - v.x, dz = tz - v.z, d = Math.hypot(dx, dz);
      let want = ai.top; if (ai.pts.length > 2 && d < 9) want = Math.min(want, 4.5);

      // look ahead: brake for people and other vehicles
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), reach = v.spec.len / 2 + 2.2 + v.speed * 0.75; let block = false;
      const test = (x, z, r, len = 0) => { const ox = x - v.x, oz = z - v.z, f = ox * fx + oz * fz, s = Math.abs(ox * fz - oz * fx); if (f > 0 && f - len < reach && s < v.spec.wid / 2 + r) block = true; };
      if (!pl.vehicle && pl.p.y < 1.5) test(pl.p.x, pl.p.z, 0.5);
      for (const n of g.people) if (n.alive && n.p.y < 1) test(n.p.x, n.p.z, 0.25);
      for (const o of g.vehicles) if (o !== v) test(o.x, o.z, o.spec.wid / 2 - 0.15, o.spec.len / 2);
      if (block) { want = 0; ai.stuck += dt; if (ai.stuck > 2 && Math.random() < dt * 0.35) { const q = Math.hypot(pl.p.x - v.x, pl.p.z - v.z); if (q < 40) g.sound.horn(0.05 * (1 - q / 40), v.type === 'danfo' ? 0.8 : 1.1); } } else ai.stuck = 0;
      // Two vehicles can block each other for ever: after a while one leaves.
      if (ai.stuck > 14 && Math.hypot(pl.p.x - v.x, pl.p.z - v.z) > 30) { this.remove(v); continue; }

      v.speed += Math.max(-14 * dt, Math.min(3.4 * dt, want - v.speed)); if (v.speed < 0.02) v.speed = 0;
      if (d > 0.01) {
        const yaw = Math.atan2(dx, dz); let t = ((yaw - v.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; v.steer += (Math.max(-1, Math.min(1, t * 2)) - v.steer) * Math.min(1, dt * 6);
        if (v.speed > 0.1) v.yaw += t * Math.min(1, dt * (1.2 + v.speed * 0.55));
        const s = Math.min(d, v.speed * dt); v.x += (dx / d) * s; v.z += (dz / d) * s;
      }
      if (d < 0.6) ai.pts.shift();
      v.y += (g.world.collision.ground(v.x, v.z, 0.5) - v.y) * Math.min(1, dt * 8);
      if (v.speed > 5) g.runOver(v);
      if (Math.hypot(pl.p.x - v.x, pl.p.z - v.z) > 120) this.remove(v);
    }
  }

  remove(v) { this.release(v); this.g.dropVehicle(v); }
}

/** Sits a character inside a vehicle. */
export function seat(v, ch) {
  const [x, y, z] = v.seatPoint; v.body.add(ch.group); ch.group.position.set(x, y, z); ch.group.rotation.set(0, 0, 0);
  ch.group.visible = v.type === 'keke' || v.type === 'okada';
}
