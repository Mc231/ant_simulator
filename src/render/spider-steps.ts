import * as THREE from 'three/webgpu';
import type { Frame, Plant } from '../sim/gait';
import type { Vec3 } from '../sim/vec';

/** Eight places on a circle round the body, every 45 degrees beginning beside the front, as in the rules. */
const CIRCLE = 2.0, FIRST = Math.PI / 8;
/** Share of a step in which a leg is in the air, how far a foot is left behind at most, shortest and longest step. */
const SWING = 0.40, TRAVEL = 0.95, QUICK = 0.27, SLOW = 0.75;
/** Order: 1L 1R 2L 2R 3L 3R 4L 4R. Neighbours never step together; behind the first pair the others follow a little later. */
const OFFSET = [0, 0.5, 0.56, 0.06, 0.12, 0.62, 0.68, 0.18];
/** Where in the cycle a walk begins: just before the first four legs step. */
const START = 0.80;
/** From here on in its swing a foot no longer changes its aim. */
const AIMED = 0.5;
const LIFT = 0.34;
const ease = (t: number) => t * t * (3 - 2 * t);

interface Step { at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; done: number; seconds: number; high: number; aimed: boolean }

/** Where the eight feet are. A standing foot stays exactly where it came down. */
export class SpiderSteps {
  /** 0 to 1 through a full cycle of steps. */
  phase = 0;
  /** Radius of the circle as a share of the usual one. */
  spread = 1;
  /** Turning speed, in radians per second; to the left is positive. */
  spin = 0;
  private readonly legs: Step[] = OFFSET.map(() => ({ at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), done: 1, seconds: 1, high: 0, aimed: false }));
  private readonly homes = OFFSET.map((_, i) => { const a = FIRST + (i >> 1) * (Math.PI / 4); return new THREE.Vector3((i & 1 ? 1 : -1) * CIRCLE * Math.sin(a), 0, CIRCLE * Math.cos(a)); });
  private readonly scaled = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly lastAhead = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private flew = false;
  /** 1 at rest, and down to 0 over the first steps. */
  private fresh = 1;

  constructor(private readonly plant: Plant, private readonly soil: (x: number, z: number) => number) {}

  /** Place of a foot at rest relative to the body: right, up, forward. */
  home(i: number): THREE.Vector3 { return this.scaled.copy(this.homes[i]).multiplyScalar(this.spread); }
  at(i: number): THREE.Vector3 { return this.legs[i].at; }
  stands(i: number): boolean { return this.legs[i].done >= 1 && !this.flew; }

  /** The ground at the place where a foot is at home, `later` seconds from now. */
  private place(i: number, at: Vec3, ahead: THREE.Vector3, later: number, out: THREE.Vector3): THREE.Vector3 {
    const h = this.home(i), a = this.spin * later, c = Math.cos(a), s = Math.sin(a), fx = ahead.x * c + ahead.z * s, fz = ahead.z * c - ahead.x * s;
    const x = at.x + this.speed.x * later - fz * h.x + fx * h.z, z = at.z + this.speed.z * later + fx * h.x + fz * h.z, y = this.soil(x, z);
    // Looked for from high above, so that a foot also finds the top of a stone.
    const frame: Frame = { position: { x, y: y + 0.9, z }, up: { x: 0, y: 1, z: 0 }, heading: { x: ahead.x, y: 0, z: ahead.z }, speed: 0 };
    return out.copy(this.plant({ x, y, z }, frame).at as THREE.Vector3);
  }

  /** @param still nobody steps now @param flying all feet are off the ground @param anew it has been put somewhere else */
  update(dt: number, at: Vec3, ahead: THREE.Vector3, still: boolean, flying: boolean, anew: boolean): void {
    const { legs, speed, last, lastAhead, v } = this;
    if (anew || this.lastAhead.lengthSq() === 0) {
      last.copy(at as THREE.Vector3); lastAhead.copy(ahead); speed.set(0, 0, 0); this.spin = 0;
      legs.forEach((l, i) => { this.place(i, at, ahead, 0, l.at); l.done = 1; });
      return;
    }
    if (dt <= 0) return;
    const k = 1 - Math.exp(-dt / 0.06);
    v.set(at.x - last.x, 0, at.z - last.z).divideScalar(dt);
    speed.lerp(v, k);
    this.spin += (Math.atan2(lastAhead.z * ahead.x - lastAhead.x * ahead.z, lastAhead.dot(ahead)) / dt - this.spin) * k;
    last.copy(at as THREE.Vector3); lastAhead.copy(ahead);
    if (flying) { this.flew = true; speed.set(0, 0, 0); return; }
    if (this.flew) {
      // Down again: every foot stands where it landed.
      this.flew = false; speed.set(0, 0, 0); this.spin = 0;
      legs.forEach((l, i) => { this.place(i, at, ahead, 0, l.at); l.done = 1; });
      return;
    }
    // How fast the ground passes under the feet decides how quick the steps are.
    const pass = Math.max(speed.length(), this.fresh > 0 ? v.length() : 0) + Math.abs(this.spin) * CIRCLE, moves = pass > 0.12 && !still, period = Math.min(SLOW, Math.max(QUICK, TRAVEL / ((1 - SWING) * Math.max(0.01, pass))));
    // From rest the first legs go at once and the first steps are quicker, so that none is left behind.
    if (!moves) this.fresh = 1; else if (this.fresh === 1) { this.phase = START; this.fresh = 0.8; }
    const old = this.phase, haste = this.fresh > 0 ? 1.7 : 1, pace = (dt / period) * haste;
    if (moves) { this.phase = (this.phase + pace) % 1; this.fresh = Math.max(0, this.fresh - pace); }
    const stance = moves ? (1 - SWING) * period * 0.5 : 0;
    legs.forEach((l, i) => {
      if (l.done >= 1) {
        let go = false;
        if (moves) { const a = (old + OFFSET[i]) % 1, b = (this.phase + OFFSET[i]) % 1; go = b < a; }
        if (!still) {
          // A foot left too far behind steps at once; at rest each comes home by itself while its neighbours stand.
          const far = v.subVectors(l.at, this.place(i, at, ahead, 0, l.to)).setY(0).length();
          if (far > 1.0) go = true;
          else if (!moves && far > 0.16 && [i ^ 1, i - 2, i + 2].every((n) => !(n in legs) || legs[n].done >= 1)) go = true;
        }
        if (!go) return;
        l.from.copy(l.at); l.done = 0; l.aimed = false; l.seconds = moves ? (SWING * period) / haste : 0.26; l.high = LIFT * (moves ? 0.75 + 0.25 * Math.min(1, pass / 4) : 0.6);
      }
      l.done = Math.min(1, l.done + dt / l.seconds);
      if (l.done < AIMED || !l.aimed) { this.place(i, at, ahead, (1 - l.done) * l.seconds + stance, l.to); l.aimed = l.done >= AIMED; }
      if (l.done >= 1) { l.at.copy(l.to); return; }
      l.at.lerpVectors(l.from, l.to, ease(l.done));
      // Up quickly, down steeply.
      l.at.y += l.high * Math.sin(Math.PI * l.done ** 0.8);
    });
  }
}
