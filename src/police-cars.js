/**
 * police-cars.js
 * ------------------------------------------------------------------
 * Police cars chase you along the roads. When you stop or walk, two officers
 * get out. When you drive off, they get back in and keep following.
 */
import { Vehicle } from './vehicles.js';
import { Person } from './people-ai.js';
import { ROADS } from './world.js';

const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const at = (i) => ROADS.at[i];
const nearest = (v) => ROADS.at.reduce((b, c, i) => (Math.abs(c - v) < Math.abs(ROADS.at[b] - v) ? i : b), 0);

export class PoliceCars {
  constructor(g) { this.g = g; this.cars = []; this.wait = 0; }

  get chasing() { return this.cars.some((v) => !v.leaving && Math.hypot(v.x - this.g.here.x, v.z - this.g.here.z) < 60); }

  /** How many cars come for 1, 2 and 3 stars. */
  wanted() { const n = Math.ceil(this.g.heat); return n === 0 ? 0 : n === 1 ? (this.g.player.vehicle ? 1 : 0) : n === 2 ? 1 : 2; }

  spawn() {
    const t = this.g.here; let best = null;
    for (const x of [0, 1, 2]) for (const z of [0, 1, 2]) { const d = Math.hypot(at(x) - t.x, at(z) - t.z); if (d > 40 && (!best || d < best.d) && !this.g.vehicles.some((v) => Math.hypot(v.x - at(x), v.z - at(z)) < 7)) best = { x: at(x), z: at(z), d }; }
    if (!best) return;
    const v = new Vehicle('police');
    Object.assign(v, { x: best.x, z: best.z, yaw: Math.atan2(t.x - best.x, t.z - best.z), siren: true, driver: 'police', crew: 2, stuck: 0, back: 0 });
    this.g.addVehicle(v); this.cars.push(v);
  }

  /** The next point to drive to: straight at you when close, otherwise by road. */
  aim(v) {
    const t = this.g.here, d = Math.hypot(t.x - v.x, t.z - v.z);
    const onRoad = (p) => ROADS.at.some((r, i) => Math.abs(p.x - r) < ROADS.halfX[i] + 1) ? 'x' : ROADS.at.some((r, i) => Math.abs(p.z - r) < ROADS.halfZ[i] + 1) ? 'z' : null;
    const sameStreet = ROADS.at.some((r, i) => (Math.abs(v.x - r) < ROADS.halfX[i] + 2 && Math.abs(t.x - r) < ROADS.halfX[i] + 3) || (Math.abs(v.z - r) < ROADS.halfZ[i] + 2 && Math.abs(t.z - r) < ROADS.halfZ[i] + 3));
    if (d < 15 || sameStreet) return t;
    // the junction that brings us closest to you, among the ones we can reach straight
    let best = null; const ix = nearest(v.x), iz = nearest(v.z), alongX = onRoad(v) === 'z';
    for (const i of [0, 1, 2]) { const c = alongX ? { x: at(i), z: at(iz) } : { x: at(ix), z: at(i) }; if (Math.hypot(c.x - v.x, c.z - v.z) < 5) { v.turnAt = c; continue; } const s = Math.hypot(c.x - t.x, c.z - t.z) + Math.hypot(c.x - v.x, c.z - v.z) * 0.6; if (!best || s < best.s) best = { ...c, s }; }
    if (Math.hypot(at(ix) - v.x, at(iz) - v.z) < 7) { // at a junction: every street is open
      for (const [a, b] of [[ix + 1, iz], [ix - 1, iz], [ix, iz + 1], [ix, iz - 1]]) if (a >= 0 && a < 3 && b >= 0 && b < 3) { const s = Math.hypot(at(a) - t.x, at(b) - t.z); if (!best || s < best.s2 || best.s2 === undefined) best = { x: at(a), z: at(b), s2: s }; }
    }
    return best ?? t;
  }

  update(dt) {
    const g = this.g, t = g.here, pl = g.player; this.wait -= dt;
    const active = this.cars.filter((v) => !v.leaving);
    if (active.length < this.wanted() && this.wait < 0) { this.spawn(); this.wait = 5; }
    let loud = 0;

    for (const v of [...this.cars]) {
      if (v.driver === 'player') { v.siren = false; this.cars = this.cars.filter((c) => c !== v); continue; }
      const d = Math.hypot(t.x - v.x, t.z - v.z);
      if (g.heat <= 0 && !v.leaving) { v.leaving = true; v.siren = false; v.driver = v.crew > 0 ? 'police' : null; }
      if (v.leaving) { v.speed *= 1 - Math.min(1, dt * 2); if (d > 45) { this.cars = this.cars.filter((c) => c !== v); g.dropVehicle(v); } continue; }
      loud = Math.max(loud, 1 - d / 75);

      const out = g.people.filter((n) => n.car === v && n.alive), targetSpeed = pl.vehicle ? Math.abs(pl.vehicle.speed) : 0;
      // officers return to the car when you drive away
      if (out.length && pl.vehicle && targetSpeed > 5 && d > 11) for (const n of out) if (Math.hypot(n.p.x - v.x, n.p.z - v.z) < 16) { n.dead = true; v.crew++; } else { n.mood = 'return'; }
      if (v.crew < 1) { v.speed *= 1 - Math.min(1, dt * 3); v.driver = null; continue; }

      const arrived = d < (pl.vehicle ? 12 : 14) && targetSpeed < 2.2;
      if (arrived && Math.abs(v.speed) < 3 && !pl.ko) {
        v.speed *= 1 - Math.min(1, dt * 6); v.still = (v.still ?? 0) + dt;
        if (v.still > 0.35 && g.people.filter((n) => n.kind === 'police' && n.alive).length < 4) { v.still = 0; const s = v.crew % 2 ? 1 : -1, n = new Person(g, 'police'); n.p.set(v.x + Math.cos(v.yaw) * 1.5 * s, v.y + 0.05, v.z - Math.sin(v.yaw) * 1.5 * s); n.mood = 'chase'; n.car = v; v.crew--; g.people.push(n); if (v.crew < 1) v.driver = null; }
        continue;
      }

      const q = this.aim(v), turn = wrap(Math.atan2(q.x - v.x, q.z - v.z) - v.yaw), far = Math.hypot(q.x - v.x, q.z - v.z);
      let want = 19 - Math.min(13, Math.abs(turn) * 15); if (arrived) want = 0; if (q !== t && far < 15) want = Math.min(want, 7.5); if (q === t && !pl.vehicle) want = Math.min(want, Math.max(3, d * 0.8));
      if (q === t && pl.vehicle && d < 7) want = Math.min(want, targetSpeed + 3.5); // pushes you, but does not fly through you
      if (v.back > 0) { v.back -= dt; g.moveVehicle(v, 0, 1, -Math.sign(turn) * 0.9, dt, true); } else {
        g.moveVehicle(v, v.speed < want ? 1 : 0, v.speed > want + 1.5 ? 1 : 0, Math.max(-1, Math.min(1, turn * 2.2)), dt);
        v.stuck = Math.abs(v.speed) < 1 && want > 2 ? v.stuck + dt : 0; if (v.stuck > 0.9) { v.back = 1.1; v.stuck = 0; }
      }
    }
    g.sound.sirenLoop(loud);
  }

  clear() { for (const v of this.cars) { v.leaving = true; v.siren = false; } this.g.sound.sirenLoop(0); }
}
