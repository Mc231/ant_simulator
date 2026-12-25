import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, float, Fn, positionLocal, uniform } from 'three/tsl';
import type { Plant } from '../sim/gait';
import type { Vec3 } from '../sim/vec';
import { createCoat } from './spider-coat';
import { SpiderSteps } from './spider-steps';
import type { N } from './tsl-util';

export type SpiderState = 'sleeping' | 'stalking' | 'held' | 'leaping' | 'lifting' | 'striking' | 'shaking' | 'dead';
export interface SpiderPose {
  state: SpiderState;
  /** Seconds in this state. */
  time: number;
  /** On the ground. */
  position: Vec3;
  /** Height over the ground during a leap. */
  height: number;
  heading: Vec3; speed: number;
  /** 0 to 600. */
  health: number;
  /** Acid in the face. */
  blind: boolean;
  /** Asleep, but somebody comes: 0 to 1, how far it has risen on its legs, and by what angle that one stands beside its front, to the right. */
  stirs?: number; beside?: number;
  /** Which legs somebody holds, numbered as for `grip`. */
  grips?: readonly boolean[];
}
export interface Spider {
  root: THREE.Object3D;
  draw(dt: number, pose: SpiderPose): void;
  /** It flinches away from this place in the world. */
  hit(at: Vec3): void;
  /** Where jaws take hold of a leg, numbered as in the rules: round it to the right, beginning in front. */
  grip(leg: number): Vec3;
  /** For tests and measurements: where the tips of the feet are drawn, whether each stands, and how much is drawn. */
  feet(): { at: THREE.Vector3; stands: boolean }[];
  triangles(): { skin: number; hair: number };
}

/** Joints of the standing body relative to the point of the rules: right, up, forward. The front body turns about `CHEST`. */
const CHEST = [0, 0.5, 0.32], STALK = [0, 0.53, -0.16], JAW = [0.128, 0.575, 0.955], FANG = 0.465, PALP = [0.215, 0.43, 0.95];
const HIP = [[0.29, 0.40, 0.76], [0.36, 0.37, 0.55], [0.36, 0.37, 0.33], [0.29, 0.40, 0.12]];
/** Where the hips point at rest, in degrees from the front, and how far the plane of each leg leans outwards. */
const FAN = [30, 66, 108, 146], LEAN = [0.10, 0, 0.12, 0.50];
/**
 * How whoever holds a leg pulls it, for each pair, beginning in front. `far`: the foot from the middle, as a share of the place where it stands. `turn`: by how many
 * degrees it is dragged from the front towards the side; the front legs would otherwise end beside the eyes of whoever stands before it, out of the picture.
 * `lean`: how far the arch of the leg is pressed over, in radians, 0 upright; the knee goes `bow` degrees from the front, away from the next leg.
 */
const PULLED = { far: [1.25, 1.34, 1.38, 1.30], turn: [14, 5, 11, 0], lean: [1.22, 0.69, 0.32, 0.50], bow: [90, 180, 90, 90] };
/** Length of the hip joint and of the three parts of a palp. */
const COXA = 0.26, PALPS = [0.36, 0.37, 0.32];
const BREATH = 4.6, FULL = 600;

/** Everything about the body that a state decides; each value glides to what the present state wants. */
interface Stance {
  lift: number; push: number; pitch: number; roll: number; yaw: number;
  /** Hind body against the front body: up and down, sideways. */
  hind: number; wag: number;
  /** Jaws apart and forwards, fangs out, palps up; 0 to 1. */
  jaw: number; fang: number; palp: number;
  /** Radius of the circle of feet, as a share of the one in the rules. */
  spread: number;
  /** Legs folded under the body, as in a dead spider. */
  curl: number;
}
const REST: Stance = { lift: 0.06, push: 0, pitch: 0.02, roll: 0, yaw: 0, hind: 0, wag: 0, jaw: 0, fang: 0, palp: 0, spread: 1, curl: 0 };
const KEYS = Object.keys(REST) as (keyof Stance)[];

const { sin, cos, PI, min, max, abs, exp, sqrt } = Math;
const clamp = (x: number) => min(1, max(0, x)), smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Restless but repeatable, about -1 to 1. */
const jitter = (t: number, k: number) => (sin(t * 7.3 + k * 2.1) + sin(t * 11.9 + k * 4.7) + sin(t * 17.3 + k * 1.3)) / 2.2;

/** Longshadow. @param plant finds the ground for the feet @param soil height of the ground */
export async function createSpider(plant: Plant, soil: (x: number, z: number) => number): Promise<Spider> {
  const coat = await createCoat(), steps = new SpiderSteps(plant, soil), root = coat.group;
  root.name = 'spider';
  const now: Stance = { ...REST }, want: Stance = { ...REST };
  /** Feet that are not on the ground: how much, and where in the axes of the standing body. */
  const free = new Float32Array(8), freeWant = new Float32Array(8), air = Array.from({ length: 8 }, () => new THREE.Vector3(0, 0.3, 1)), airWant = air.map((a) => a.clone());
  const feet = Array.from({ length: 8 }, () => new THREE.Vector3());
  /** How far each leg is pulled down by whoever holds it. */
  const down = new Float32Array(8), downWant = new Float32Array(8);
  let clock = 0, blind = 0, started = false, flying = false, rise = 0, lastHeight = 0, ground = 0, slopeX = 0, slopeZ = 0;
  // Knocks: springs that a blow or a landing sets swinging. Sideways, up and down, forwards.
  const knock = new THREE.Vector3(), knocked = new THREE.Vector3(), before = new THREE.Vector3();

  // Working values, used anew in every frame.
  const frame = new THREE.Matrix4(), chest = new THREE.Matrix4(), hind = new THREE.Matrix4(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), up = new THREE.Vector3(), upBody = new THREE.Vector3(), right = new THREE.Vector3(), ahead = new THREE.Vector3(), base = new THREE.Vector3();
  const put = (o: THREE.Vector3, [x, y, z]: readonly number[], side = 1) => o.set(x * side, y, -z);
  /** A part that begins in a and points to b; its back is turned to `back`. */
  const aim = (name: string, a: THREE.Vector3, b: THREE.Vector3, back: THREE.Vector3) => {
    Z.subVectors(a, b).normalize(); X.crossVectors(back, Z).normalize(); Y.crossVectors(Z, X);
    coat.part(name).makeBasis(X, Y, Z).setPosition(a);
  };

  const D = new THREE.Vector3(), P = new THREE.Vector3(), c1 = new THREE.Vector3(), toe = new THREE.Vector3(), heel = new THREE.Vector3(), ankle = new THREE.Vector3(), knee = new THREE.Vector3(), shin = new THREE.Vector3(), hip = new THREE.Vector3(), foot = new THREE.Vector3();
  /** The angle by which two equal joints bend so that three links span a distance. */
  const bent = (a: number, b: number, c: number, span: number): number => {
    let lo = 0, hi = 2.05;
    for (let i = 0; i < 22; i++) { const x = (lo + hi) / 2; if (Math.hypot(a + b * cos(x) + c * cos(2 * x), b * sin(x) + c * sin(2 * x)) > span) lo = x; else hi = x; }
    return (lo + hi) / 2;
  };
  const chain = (from: THREE.Vector3, to: THREE.Vector3, pole: THREE.Vector3, a: number, b: number, c: number, one1: THREE.Vector3, two: THREE.Vector3) => {
    D.subVectors(to, from); const span = min(D.length(), (a + b + c) * 0.999); D.normalize();
    P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    const x = bent(a, b, c, span), s = Math.atan2(b * sin(x) + c * sin(2 * x), a + b * cos(x) + c * cos(2 * x));
    one1.copy(from).addScaledVector(D, a * cos(s)).addScaledVector(P, a * sin(s));
    two.copy(one1).addScaledVector(D, b * cos(s - x)).addScaledVector(P, b * sin(s - x));
  };

  const leg = (i: number) => {
    const row = i >> 1, side = i & 1 ? 1 : -1, s = side > 0 ? 'R' : 'L', [femur, patella, tibia, metatarsus, tarsus] = coat.legs[row], a = (FAN[row] * PI) / 180, whole = femur + patella + tibia + metatarsus + tarsus;
    put(hip, [HIP[row][0], HIP[row][1] - CHEST[1], HIP[row][2] - CHEST[2]], side).applyMatrix4(chest);
    foot.copy(feet[i]);
    // The hip joint turns only a part of the way towards the foot.
    v.subVectors(foot, hip); v.addScaledVector(upBody, -v.dot(upBody)).normalize();
    c1.copy(v).multiplyScalar(0.8).addScaledVector(right, side * sin(a)).addScaledVector(ahead, cos(a)).addScaledVector(upBody, -0.18).normalize().multiplyScalar(COXA).add(hip);
    D.subVectors(foot, c1);
    const far = D.length(), stretch = far / whole;
    if (stretch > 0.985) { D.multiplyScalar(0.985 / stretch); foot.copy(c1).add(D); }
    D.normalize();
    const lean = LEAN[row];
    const pole = base.copy(upBody).multiplyScalar(cos(lean)).addScaledVector(right, side * sin(lean)), folded = now.curl, pulled = down[i];
    if (pulled > 0.001) {
      const over = PULLED.lean[row], bow = (PULLED.bow[row] * PI) / 180, k = pulled * sin(over);
      pole.multiplyScalar(1 - pulled).addScaledVector(upBody, pulled * cos(over)).addScaledVector(right, side * k * sin(bow)).addScaledVector(ahead, k * cos(bow)).normalize();
    }
    // A dead leg folds sideways round the body, and its end rolls in instead of lying flat.
    if (folded > 0.001) pole.multiplyScalar(1 - 1.35 * folded).addScaledVector(right, side * sin(a) * folded).addScaledVector(ahead, cos(a) * folded).normalize();
    P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    // The more a leg is drawn in, the steeper its lower end stands.
    const k = smooth(0.30, 0.97, stretch), steep = (1.42 - 1.25 * k) * (1 - folded) + 1.25 * folded, flat = steep * (0.42 + 1.35 * folded);
    toe.copy(foot).addScaledVector(D, -tarsus * cos(flat)).addScaledVector(P, tarsus * sin(flat));
    ankle.copy(toe).addScaledVector(D, -metatarsus * cos(steep)).addScaledVector(P, metatarsus * sin(steep));
    const back = heel.copy(pole);
    chain(c1, ankle, back, femur, patella, tibia, knee, shin);
    aim(`coxa${row}${s}`, hip, c1, back); aim(`femur${row}${s}`, c1, knee, back); aim(`patella${row}${s}`, knee, shin, back); aim(`tibia${row}${s}`, shin, ankle, back);
    aim(`heel${row}${s}`, ankle, toe, back); aim(`foot${row}${s}`, toe, foot, back);
  };

  const face = (t: number) => {
    for (const side of [-1, 1]) {
      const s = side > 0 ? 'R' : 'L', at = put(hip, [JAW[0], JAW[1] - CHEST[1], JAW[2] - CHEST[2]], side).applyMatrix4(chest), jaw = now.jaw, chew = 0.03 * sin(t * 1.7 + side);
      v.copy(at).addScaledVector(upBody, -1).addScaledVector(ahead, 0.16 + 0.10 * jaw + chew).addScaledVector(right, side * (0.05 + 0.24 * jaw));
      aim(`jaw${s}`, at, v, ahead);
      // The fang turns in the plane of its jaw, from folded across to hanging down.
      const J = coat.part(`jaw${s}`), a = side * (-1.95 + 1.90 * now.fang);
      X.set(side * cos(a), 0, side * sin(a)); Z.set(-sin(a), 0, cos(a)); Y.crossVectors(Z, X);
      // Local axes of the jaw: right, back of the jaw, towards its root.
      m.makeBasis(new THREE.Vector3().crossVectors(X, Z), X, Z).setPosition(0, -0.02, -FANG);
      coat.part(`fang${s}`).multiplyMatrices(J, m);

      put(hip, [PALP[0], PALP[1] - CHEST[1], PALP[2] - CHEST[2]], side).applyMatrix4(chest);
      // They tap the ground in turn, are raised in a threat, and wipe acid from the eyes.
      const tap = max(0, sin(t * 5.2 + side * 1.6)) * smooth(-0.2, 0.5, sin(t * 0.8)) * (1 - now.palp) * (1 - blind), wipe = t * 13 + side * 1.1;
      put(foot, [0.36 + 0.24 * now.palp, 0.135 + 0.72 * now.palp + 0.12 * tap, 1.42 + 0.02 * now.palp + 0.05 * tap], side);
      foot.lerp(put(v, [0.13 + 0.05 * cos(wipe), 0.72 + 0.13 * sin(wipe), 1.17 + 0.05 * cos(wipe)], side), blind);
      foot.y -= CHEST[1]; foot.z += CHEST[2]; foot.applyMatrix4(chest);
      D.subVectors(foot, hip); const span = min(D.length(), 1.0); D.normalize(); foot.copy(hip).addScaledVector(D, span);
      P.copy(upBody).addScaledVector(right, side * 0.5); P.addScaledVector(D, -P.dot(D)).normalize();
      const steep = 1.1 - 0.7 * smooth(0.5, 1, span);
      ankle.copy(foot).addScaledVector(D, -PALPS[2] * cos(steep)).addScaledVector(P, PALPS[2] * sin(steep));
      base.copy(P);
      D.subVectors(ankle, hip); const d = min(D.length(), (PALPS[0] + PALPS[1]) * 0.995), c = min(1, max(-1, (PALPS[0] ** 2 + d * d - PALPS[1] ** 2) / (2 * PALPS[0] * d))); D.normalize();
      P.copy(base).addScaledVector(D, -base.dot(D)).normalize();
      knee.copy(hip).addScaledVector(D, PALPS[0] * c).addScaledVector(P, PALPS[0] * sqrt(1 - c * c));
      aim(`palp0${s}`, hip, knee, base); aim(`palp1${s}`, knee, ankle, base); aim(`palp2${s}`, ankle, foot, base);
    }
  };

  /** What the present state wants of the body. Returns how quickly the body follows, in seconds. */
  const pose = (p: SpiderPose, t: number): number => {
    Object.assign(want, REST); freeWant.fill(0); downWant.fill(0);
    const weak = 1 - clamp(p.health / FULL), low = clamp(p.speed / 4);
    want.lift -= 0.07 * weak * weak;
    const lift = (i: number, share: number, x: number, y: number, z: number) => { freeWant[i] = share; airWant[i].set(x * (i & 1 ? 1 : -1), y, -z); };
    switch (p.state) {
      case 'sleeping': {
        // Folded up; the nearer somebody comes, the higher it stands, and it turns its eyes there.
        const k = p.stirs ?? 0, turns = max(-0.65, min(0.65, p.beside ?? 0));
        Object.assign(want, { lift: -0.16 + 0.64 * k, pitch: -0.05 + 0.17 * k, hind: 0.06 - 0.20 * k, spread: 0.57 + 0.27 * k, jaw: 0.5 * k, fang: 0.35 * k, palp: 0.35 * k, yaw: -turns * k });
        return 0.7;
      }
      case 'stalking': {
        // Body low between the knees; it sways a little from side to side with the steps.
        const w = steps.phase * PI * 2;
        want.lift += 0.03 * low * cos(w * 2) + 0.02 * low; want.roll = 0.030 * low * sin(w); want.yaw = 0.035 * low * cos(w); want.pitch = 0.03 - 0.03 * low; want.wag = -0.05 * low * cos(w) - 0.10 * steps.spin;
        want.hind = 0.03; want.jaw = 0.12;
        return 0.13;
      }
      case 'held': {
        // Fits of struggling, with short rests in which it only strains.
        const fit = 0.35 + 0.65 * smooth(-0.35, 0.35, sin(t * 2.9 + 0.8));
        // It is dragged down flat between its legs, which are pulled out straight by whoever holds them.
        Object.assign(want, { lift: -0.25 + 0.06 * fit * jitter(t, 1), roll: 0.16 * fit * jitter(t, 2), yaw: 0.15 * fit * jitter(t, 3), pitch: 0.05 + 0.13 * fit * jitter(t, 4), push: 0.10 * fit * jitter(t, 5), wag: 0.25 * fit * jitter(t, 6), hind: 0.05 + 0.10 * fit * jitter(t, 7), jaw: 0.55 + 0.45 * fit * jitter(t, 8), fang: 0.55 + 0.45 * sin(t * 5), palp: 0.4 });
        for (let i = 0; i < 8; i++) {
          const r = steps.home(i), row = i >> 1, tug = max(0, sin(t * 4.3 + i * 2.4)) ** 6 * fit;
          // A held leg lies out straight and low and is torn at without coming free; one that nobody holds claws at the air.
          if (p.grips?.[i & 1 ? row : 7 - row] ?? true) {
            const far = PULLED.far[row] - 0.14 * tug, a = (PULLED.turn[row] * PI) / 180, x = abs(r.x), c = cos(a) * far, s = sin(a) * far;
            lift(i, 1, x * c + r.z * s, 0.03 + 0.10 * tug, r.z * c - x * s); downWant[i] = 1;
          } else lift(i, 0.9, abs(r.x) * 1.05, 0.95 + 0.35 * sin(t * 7 + i * 1.7), r.z * 1.05);
        }
        return 0.045;
      }
      case 'leaping': {
        if (!flying) {
          // It sinks, draws the legs in, and trembles just before it goes.
          const k = smooth(0, 0.75, t), last = smooth(0.85, 1.2, t);
          Object.assign(want, { lift: 0.06 - 0.20 * k, push: -0.16 * k - 0.05 * last, pitch: 0.10 * k + 0.05 * last, spread: 1 - 0.13 * k, hind: 0.06, jaw: 0.3 * k, fang: 0.4 * last, roll: 0.012 * last * sin(t * 70), yaw: 0.012 * last * sin(t * 83) });
          return 0.10;
        }
        const falls = smooth(0.5, -4, rise);
        Object.assign(want, { lift: 0.05, pitch: max(-0.42, min(0.55, rise * 0.05)), hind: -0.10, jaw: 0.9, fang: 0.9, palp: 0.7 });
        for (let i = 0; i < 8; i++) {
          const row = i >> 1, [x, y, z] = [[1.05, 0.75, 1.95], [1.75, 0.70, 0.95], [1.65, 0.05, -1.05], [0.95, -0.15, -2.05]][row], h = steps.home(i);
          lift(i, 1, x + (abs(h.x) * 1.05 - x) * falls, y + (0.02 - y) * falls, z + (h.z * 1.05 - z) * falls);
        }
        return 0.07;
      }
      case 'lifting': {
        // Up in a third of a second, then it stands and sways, and draws back a last time before it comes down.
        const k = smooth(0, 0.34, t), last = smooth(0.70, 0.9, t), sway = sin(t * 9);
        Object.assign(want, { lift: 0.10 * k, push: -0.24 * k - 0.12 * last, pitch: 0.52 * k + 0.08 * last, roll: 0.03 * k * sway, hind: -0.40 * k, jaw: k, fang: k, palp: k });
        for (const s of [0, 1]) { lift(s, k, 0.92 + 0.10 * sway * (s ? 1 : -1), 2.45 + 0.10 * last, 1.55 - 0.45 * last); lift(2 + s, k, 1.95, 1.45, 1.35 - 0.25 * last); }
        return 0.075;
      }
      case 'striking': {
        const down = smooth(0, 0.11, t), back = smooth(0.20, 0.42, t), k = down * (1 - back);
        Object.assign(want, { lift: -0.06 * k, push: 0.70 * k, pitch: -0.16 * k, hind: 0.10 * k, jaw: 1 - down * 0.7, fang: 1 - smooth(0.08, 0.16, t), palp: 1 - down });
        for (const s of [0, 1]) { lift(s, 1 - back, 0.55, 2.3 * (1 - down) + 0.03, 1.5 + 1.75 * down); lift(2 + s, 1 - down, 1.8, 1.2 * (1 - down) + 0.05, 1.5); }
        return 0.032;
      }
      case 'shaking': {
        const k = smooth(0, 0.08, t) * (1 - smooth(0.62, 0.8, t)), w = t * 2 * PI * 7.5;
        Object.assign(want, { lift: 0.20 * k + 0.05, yaw: 0.40 * k * sin(w), roll: 0.34 * k * cos(w), pitch: 0.06 * k * sin(w * 0.5), wag: -0.42 * k * sin(w - 0.7), hind: 0.10 * k * cos(w), jaw: 0.6 * k, fang: 0.6 * k, palp: 0.6 * k });
        for (let i = 0; i < 8; i++) { const h = steps.home(i); lift(i, k * max(0, sin(w * 0.5 + i * 1.9)) ** 2, abs(h.x) * 1.06, 0.32, h.z * 1.06); }
        return 0.030;
      }
      case 'dead': {
        // The legs give way, then the pressure leaves them: they fold, and it rolls over.
        const sag = smooth(0, 0.35, t), roll = smooth(0.45, 1.25, t), curl = smooth(0.35, 2.0, t), twitch = max(0, 1 - t / 4) * max(0, sin(t * 5.1)) ** 8;
        Object.assign(want, { lift: -0.13 * sag + 0.27 * roll + 0.22 * sin(PI * clamp((t - 0.45) / 0.8)), pitch: 0.04 * sag, roll: 2.62 * roll + 0.04 * twitch, hind: 0.10 * sag - 0.12 * roll, wag: 0.12 * roll, jaw: 0.35, fang: 0.7 * roll, palp: 0.1, curl: curl - 0.10 * twitch, spread: 1 });
        return 0.07;
      }
    }
  };

  const target = new THREE.Vector3();
  const draw: Spider['draw'] = (dt, p) => {
    clock += dt;
    const at = p.position, jump = !started || before.distanceTo(at as THREE.Vector3) > 3 + 40 * dt;
    ahead.set(p.heading.x, 0, p.heading.z).normalize();
    // The ground under it, taken over the width of the body, so that it does not nod at every crumb.
    const over = (x: number, z: number) => soil(at.x + x, at.z + z), n = over(ahead.x * 1.1, ahead.z * 1.1), s = over(-ahead.x * 1.3, -ahead.z * 1.3), r = over(-ahead.z * 1.2, ahead.x * 1.2), l = over(ahead.z * 1.2, -ahead.x * 1.2);
    const keep = jump ? 0 : exp(-dt / 0.10), level = (n + s + r + l + 2 * over(0, 0)) / 6;
    ground = level + (ground - level) * keep; slopeZ = (n - s) / 2.4 + (slopeZ - (n - s) / 2.4) * keep; slopeX = (r - l) / 2.4 + (slopeX - (r - l) / 2.4) * keep;

    if (jump) { rise = 0; lastHeight = p.height; }
    if (dt > 0) rise += ((p.height - lastHeight) / dt - rise) * (1 - exp(-dt / 0.03));
    lastHeight = p.height;
    const wasFlying = flying;
    flying = p.height > 0.02 || (flying && p.height > 0.001);
    if (wasFlying && !flying) knocked.y -= 3.4;
    blind += ((p.blind && p.state !== 'dead' ? 1 : 0) - blind) * (1 - exp(-dt / 0.12)); coat.clouded.value = blind;

    const tau = pose(p, p.time), follow = jump ? 1 : 1 - exp(-dt / tau);
    if (blind > 0.01) { want.pitch -= 0.13 * blind; want.yaw += 0.10 * blind * jitter(clock * 0.8, 9); want.push -= 0.10 * blind; }
    for (const k of KEYS) now[k] += (want[k] - now[k]) * follow;
    for (let i = 0; i < 8; i++) { free[i] += (freeWant[i] - free[i]) * follow; air[i].lerp(airWant[i], free[i] < 0.02 ? 1 : follow); down[i] += (downWant[i] - down[i]) * follow; }

    // Springs, in small steps so that a slow frame does not make them overshoot.
    for (let left = min(dt, 0.1); left > 0; left -= 0.01) { const h = min(left, 0.01); knocked.addScaledVector(knock, -330 * h).multiplyScalar(exp(-17 * h)); knock.addScaledVector(knocked, h); }

    // Frame of the standing body: on the ground, along the slope.
    up.set(0, 1, 0);
    right.set(-ahead.z, 0, ahead.x);
    const tilt = 0.75;
    Y.set(0, 1, 0).addScaledVector(ahead, -slopeZ * tilt).addScaledVector(right, -slopeX * tilt).normalize();
    X.copy(right).addScaledVector(Y, -right.dot(Y)).normalize(); Z.crossVectors(X, Y);
    frame.makeBasis(X, Y, Z).setPosition(at.x, ground + p.height, at.z);

    steps.spread = now.spread;
    steps.update(dt, at, ahead, p.state === 'dead' || p.state === 'striking', flying, jump);

    const side = right.dot(knock), front = ahead.dot(knock);
    e.set(now.pitch - front * 0.7, now.yaw - side * 0.5, now.roll - side * 1.1, 'YXZ');
    put(v, [CHEST[0] + side * 0.8, CHEST[1] + now.lift + knock.y, CHEST[2] + now.push + front]);
    chest.compose(v, q.setFromEuler(e), one).premultiply(frame);
    // Sleeping, it breathes slowly and deep; in the fight fast, and faster the weaker it is.
    const asleep = p.state === 'sleeping', rate = asleep ? 1 / BREATH : 0.9 + 0.9 * (1 - clamp(p.health / FULL)), breath = p.state === 'dead' ? -0.03 * smooth(0, 3, p.time) : (asleep ? 0.022 : 0.010) * sin(clock * 2 * PI * rate);
    e.set(now.hind + (asleep ? 0.012 * sin(clock * 2 * PI * rate) : 0) + knock.y * 0.5, now.wag + side * 0.8, 0, 'YXZ');
    hind.compose(put(v, [STALK[0], STALK[1] - CHEST[1], STALK[2] - CHEST[2]]), q.setFromEuler(e), target.set(1 + breath, 1 + breath * 1.3, 1 + breath * 0.4)).premultiply(chest);
    coat.part('chest').copy(chest); coat.part('hind').copy(hind);
    upBody.setFromMatrixColumn(chest, 1); right.setFromMatrixColumn(chest, 0); ahead.setFromMatrixColumn(chest, 2).negate();

    for (let i = 0; i < 8; i++) {
      feet[i].copy(steps.at(i));
      if (free[i] > 0.001) feet[i].lerp(target.copy(air[i]).applyMatrix4(frame), free[i]);
      if (now.curl > 0.001) {
        // Folded over the breastplate, the tips together.
        const row = i >> 1, s = i & 1 ? 1 : -1;
        feet[i].lerp(put(target, [0.06 + 0.07 * (row % 2), -0.66 - 0.05 * row, [0.52, 0.30, 0.02, -0.20][row]], s).applyMatrix4(chest), smooth(0, 1, now.curl));
      }
      leg(i);
    }
    face(clock);
    before.copy(at as THREE.Vector3); started = true;
    coat.show(v.set(at.x, ground + p.height + 0.6, at.z), viewer.distanceTo(v));
  };
  /** The camera of the last pass, for the number of hairs. */
  const viewer = new THREE.Vector3(0, 1e4, 0);
  for (const o of root.children) o.onBeforeRender = (_r, _s, camera) => { if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) viewer.setFromMatrixPosition(camera.matrixWorld); };

  const hit: Spider['hit'] = (at) => {
    v.set(before.x - at.x, 0, before.z - at.z).normalize();
    knocked.addScaledVector(v, 5.0); knocked.y -= 1.6;
  };
  const held = new THREE.Vector3();
  const grip: Spider['grip'] = (i) => {
    const right = i < 4, row = right ? i : 7 - i;
    held.set(0, 0, -0.2 * coat.legs[row][4]).applyMatrix4(coat.part(`foot${row}${right ? 'R' : 'L'}`));
    return { x: held.x, y: held.y, z: held.z };
  };
  return { root, draw, hit, grip, triangles: coat.triangles, feet: () => Array.from({ length: 8 }, (_, i) => ({ at: new THREE.Vector3(0, 0, -coat.legs[i >> 1][4]).applyMatrix4(coat.part(`foot${i >> 1}${i & 1 ? 'R' : 'L'}`)), stands: steps.stands(i) && free[i] < 0.01 && now.curl < 0.01 })) };
}

export interface LandingShadow {
  mesh: THREE.Object3D;
  /** @param at where it will come down, or null @param nearness 0 when it crouches, 1 when it lands */
  draw(dt: number, at: Vec3 | null, nearness: number): void;
}

/** The shadow on the ground where a leap will land: as wide as the harm it does (half dark at 2.0), and darker the nearer the spider is. */
export function createLandingShadow(soil: (x: number, z: number) => number): LandingShadow {
  const RADIUS = 2.7, RINGS = 34, SEGMENTS = 72, corners: number[] = [], index: number[] = [];
  for (let r = 0; r <= RINGS; r++) for (let s = 0; s <= SEGMENTS; s++) {
    const a = (s / SEGMENTS) * 2 * PI;
    corners.push(cos(a) * (r / RINGS), 0, sin(a) * (r / RINGS));
    if (r < RINGS && s < SEGMENTS) { const i = r * (SEGMENTS + 1) + s, j = i + SEGMENTS + 1; index.push(i, i + 1, j, j, i + 1, j + 1); }
  }
  const g = new THREE.BufferGeometry(), places = new THREE.Float32BufferAttribute(corners, 3);
  g.setAttribute('position', places); g.setAttribute('flat', new THREE.Float32BufferAttribute(corners, 3)); g.setIndex(index);
  const strength = uniform(0), size = uniform(1), m = new THREE.MeshBasicNodeMaterial({ color: 0x050403, transparent: true, depthWrite: false }), f: N = attribute('flat', 'vec3');
  // Drawn a little nearer to the eye than the ground, so that it also falls on the crumbs and leaves that lie there.
  m.positionNode = (Fn as N)(() => { const p: N = positionLocal; return p.add((cameraPosition as N).sub(p).normalize().mul(0.16)); })();
  const away: N = f.xz.length().div(size as N);
  m.opacityNode = (float(1) as N).sub(away.smoothstep(0.55, 1.0)).mul(strength as N);
  const mesh = new THREE.Mesh(g, m);
  mesh.visible = false; mesh.renderOrder = 5;
  let seen = 0, x0 = NaN, z0 = NaN;
  const draw: LandingShadow['draw'] = (dt, at, nearness) => {
    seen += ((at ? 1 : 0) - seen) * (1 - exp(-dt / (at ? 0.12 : 0.05)));
    mesh.visible = seen > 0.01;
    if (at && (at.x !== x0 || at.z !== z0)) {
      x0 = at.x; z0 = at.z;
      for (let i = 0; i < places.count; i++) { const x = x0 + corners[i * 3] * RADIUS, z = z0 + corners[i * 3 + 2] * RADIUS; places.setXYZ(i, x, soil(x, z) + 0.02, z); }
      places.needsUpdate = true; g.computeBoundingSphere();
    }
    strength.value = seen * (0.80 + 0.14 * nearness); size.value = 1 - 0.06 * nearness;
  };
  return { mesh, draw };
}
