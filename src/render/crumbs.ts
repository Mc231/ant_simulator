import * as THREE from 'three/webgpu';
import { attribute, float, uv } from 'three/tsl';
import { gradient, type Nest } from '../sim/nest';
import { add, dot, scale, vec, type Vec3 } from '../sim/vec';
import { simplified } from './scenery';
import { carried } from './sets';
import type { N } from './tsl-util';

export interface Crumbs {
  group: THREE.Group;
  /** Crumbs that break off a wall. @param out away from the wall @param dust clouds that rise with them */
  burst(at: Vec3, out: Vec3, count: number, dust: number): void;
  draw(dt: number, eye: Vec3): void;
}

const MOST = 220, CLOUDS = 24, FALL = 26, LASTS = 2.6, DRIFTS = 1.6;
const spread = () => Math.random() + Math.random() - 1;

/** Crumbs and a little dust in the nest, for whoever digs. They only belong to the picture. */
export function createCrumbs(nest: Nest): Crumbs {
  const group = new THREE.Group(), clod = carried('soil'), stones = new THREE.InstancedMesh(simplified(clod.geometry, 60), clod.material, MOST);
  // Soft flecks that turn to the eye. Each fades by a value of its own.
  const haze = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 1 }), fades = new THREE.InstancedBufferAttribute(new Float32Array(CLOUDS), 1), quad = new THREE.PlaneGeometry(1, 1);
  haze.color.setRGB(0.30, 0.21, 0.13);
  haze.opacityNode = (float(1) as N).sub((uv() as N).sub(0.5).length().mul(2)).clamp(0, 1).pow(1.6).mul(attribute('fade', 'float') as N);
  quad.setAttribute('fade', fades);
  const clouds = new THREE.InstancedMesh(quad, haze, CLOUDS);
  for (const m of [stones, clouds]) { m.frustumCulled = false; group.add(m); }
  const bits = Array.from({ length: MOST }, () => ({ at: vec(0, -40, 0), speed: vec(0, 0, 0), age: LASTS, size: 0, spin: 0, lies: false }));
  const puffs = Array.from({ length: CLOUDS }, () => ({ at: vec(0, -40, 0), speed: vec(0, 0, 0), age: DRIFTS, size: 0 }));
  /** `sent`: the graphics card has everything as it is now. */
  let bit = 0, puff = 0, sent = false;

  const burst: Crumbs['burst'] = (at, out, count, dust) => {
    for (let i = 0; i < count; i++) Object.assign(bits[bit++ % MOST], { at: add(add(at, out, 0.04), vec(spread(), spread(), spread()), 0.12), speed: add(scale(out, 0.8 + Math.random() * 1.6), vec(spread(), spread(), spread()), 1.3), age: -Math.random() * 0.12, size: 0.09 + 0.42 * Math.random() ** 3, spin: Math.random() * 9, lies: false });
    for (let i = 0; i < dust; i++) Object.assign(puffs[puff++ % CLOUDS], { at: add(add(at, out, 0.15), vec(spread(), spread(), spread()), 0.2), speed: add(scale(out, 0.35), vec(spread(), spread() - 0.3, spread()), 0.25), age: -Math.random() * 0.15, size: 0.35 + Math.random() * 0.45 });
    stones.visible = true; clouds.visible ||= dust > 0; sent = false;
  };

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(), place = new THREE.Vector3(), look = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), to = new THREE.Vector3();
  const distance = (p: Vec3) => nest.distance(p);
  const draw: Crumbs['draw'] = (dt, eye) => {
    // In a pause nothing moves.
    if (!dt && sent) return;
    sent = true;
    if (stones.visible) {
      let alive = false;
      bits.forEach((b, i) => {
        b.age += dt;
        const shown = b.age > 0 && b.age < LASTS;
        if (b.age < LASTS) alive = true;
        if (shown && !b.lies && dt) {
          b.speed.y -= FALL * dt;
          const next = add(b.at, b.speed, dt), depth = distance(next) + b.size * 0.08;
          if (depth > 0) {
            // It slides down a wall and stays on the floor.
            const wall = scale(gradient(distance, next, 0.05), -1);
            b.at = add(next, wall, depth);
            b.speed = scale(add(b.speed, wall, -Math.min(0, dot(b.speed, wall))), 0.8);
            b.lies = wall.y > 0.6;
          } else b.at = next;
          b.spin += dt * 9;
        }
        const s = shown ? b.size * Math.min(1, (LASTS - b.age) * 3) : 0;
        stones.setMatrixAt(i, m.compose(place.copy(b.at as THREE.Vector3), q.setFromEuler(e.set(b.spin, i * 2.4, b.spin * 0.6)), size.setScalar(s)));
      });
      stones.instanceMatrix.needsUpdate = true; stones.visible = alive;
    }
    if (!clouds.visible) return;
    let alive = false;
    puffs.forEach((p, i) => {
      p.age += dt;
      const k = p.age / DRIFTS;
      if (k < 1) alive = true;
      if (p.age > 0 && k < 1) p.at = add(p.at, p.speed, dt * (1 - k));
      fades.setX(i, p.age > 0 && k < 1 ? 0.36 * Math.min(1, k * 8) * (1 - k) ** 1.5 : 0);
      q.setFromRotationMatrix(look.lookAt(to.copy(eye as THREE.Vector3), place.copy(p.at as THREE.Vector3), up));
      clouds.setMatrixAt(i, m.compose(place, q, size.setScalar(k < 1 ? p.size * (0.7 + 1.3 * Math.max(0, k)) : 0)));
    });
    clouds.instanceMatrix.needsUpdate = fades.needsUpdate = true; clouds.visible = alive;
  };
  return { group, burst, draw };
}
