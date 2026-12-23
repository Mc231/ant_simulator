import * as THREE from 'three/webgpu';
import { attribute, positionLocal } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Frame } from '../sim/gait';
import type { Tick } from '../sim/tick';
import { add, cross, lerp, norm, type Vec3 } from '../sim/vec';
import { micro } from './micro';
import { reliefNormal, type N } from './tsl-util';

const FAR = 45, SCALE = 0.1;
interface Leg { hip: THREE.Object3D; knee: THREE.Object3D; side: number; row: number; axis: THREE.Vector3 }
interface Body { root: THREE.Group; legs: Leg[]; from: Vec3; to: Vec3; state: string; walked: number; curl: number; flinch: number; health: number; heading: THREE.Vector3; up: THREE.Vector3 }

export interface TickView {
  group: THREE.Group;
  /** Remembers where the ticks were, once per simulation tick. */
  tick(): void;
  /** Forgets all ticks, for another game. */
  clear(): void;
  /** @param rider the player's body, for a tick on its back */
  draw(dt: number, alpha: number, time: number, eye: Vec3, rider: Frame): void;
}

/** Draws the ticks: walking, waiting with raised front legs, on their backs and dead. */
export async function createTicks(all: () => readonly Tick[]): Promise<TickView> {
  const model = (await new GLTFLoader().loadAsync('/tick.glb')).scene, group = new THREE.Group(), bodies = new Map<number, Body>();
  const p: N = positionLocal, col: N = attribute('color', 'vec4'), skin = new THREE.MeshPhysicalNodeMaterial();
  const fine: N = micro(p, 22), broad: N = micro(p, 5);
  skin.colorNode = col.rgb.mul(broad.g.sub(0.5).mul(0.55).add(1)).mul(fine.r.mul(0.25).add(0.85));
  skin.normalNode = reliefNormal(fine.r.mul(0.0011).add(broad.g.mul(0.003)));
  skin.roughnessNode = broad.g.sub(0.5).mul(0.2).add(0.42).add(fine.r.mul(0.08));
  skin.specularIntensity = 0.8;
  const hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.32, 0.24, 0.15), roughness: 0.5 });
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = (m.material as THREE.Material).name === 'hair' ? hair : skin; m.castShadow = m.receiveShadow = true; } });

  const make = (t: Tick): Body => {
    const root = new THREE.Group(), copy = model.clone(true), legs: Leg[] = [];
    root.add(copy); root.scale.setScalar(SCALE); group.add(root);
    copy.traverse((o) => {
      const m = /^hip_(\d)([LR])$/.exec(o.name);
      if (!m) return;
      const knee = o.children.find((c) => c.name.startsWith('knee'))!, out = new THREE.Vector3(knee.position.x, 0, knee.position.z).normalize();
      legs.push({ hip: o, knee, side: m[2] === 'L' ? -1 : 1, row: Number(m[1]), axis: new THREE.Vector3(-out.z, 0, out.x) });
    });
    return { root, legs, from: t.position, to: t.position, state: t.state, walked: t.id, curl: 0, flinch: 0, health: t.health, heading: new THREE.Vector3().copy(t.heading as THREE.Vector3), up: new THREE.Vector3().copy(t.up as THREE.Vector3) };
  };

  const tick = () => {
    const now = new Set<number>();
    for (const t of all()) {
      now.add(t.id);
      let b = bodies.get(t.id);
      if (!b) bodies.set(t.id, b = make(t));
      const leap = t.state !== b.state && (t.state === 'flipped' || t.state === 'attached');
      b.from = leap ? t.position : b.to; b.to = t.position; b.state = t.state;
      if (t.health < b.health) b.flinch = 1;
      b.health = t.health;
    }
    for (const [id, b] of bodies) if (!now.has(id)) { group.remove(b.root); bodies.delete(id); }
  };

  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), q = new THREE.Quaternion(), lift = new THREE.Quaternion(), yaw = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const draw = (dt: number, alpha: number, time: number, eye: Vec3, rider: Frame) => {
    for (const t of all()) {
      const b = bodies.get(t.id);
      if (!b) continue;
      const on = t.state === 'attached', at = on ? add(add(rider.position, rider.up, 0.13), rider.heading, -0.21) : lerp(b.from, b.to, alpha);
      b.root.visible = Math.hypot(at.x - eye.x, at.z - eye.z) < FAR;
      if (!b.root.visible) continue;
      const speed = on || t.state === 'dropping' || t.state === 'dead' ? 0 : Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y, b.to.z - b.from.z) * 30;
      // It rolls over instead of jumping from its feet to its back.
      const ease = 1 - Math.exp(-dt / (on ? 0.01 : 0.07)), up = on ? rider.up : t.up, heading = on ? norm(add(rider.heading, cross(rider.heading, rider.up), 0.35)) : t.heading;
      if (b.up.dot(up as THREE.Vector3) < -0.9) b.up.addScaledVector(X.crossVectors(b.up, heading as THREE.Vector3), 0.3);
      b.up.lerp(up as THREE.Vector3, ease).normalize();
      b.heading.lerp(heading as THREE.Vector3, ease);
      Z.copy(b.heading).addScaledVector(b.up, -b.heading.dot(b.up)).normalize().negate();
      X.crossVectors(b.up, Z);
      b.root.quaternion.setFromRotationMatrix(m.makeBasis(X, b.up, Z));
      const back = t.state === 'flipped', lies = b.up.y < 0;
      b.flinch = Math.max(0, b.flinch - dt * 5);
      b.root.position.copy(at as THREE.Vector3).addScaledVector(b.up, lies ? 0.055 : -b.curl * 0.055);
      b.root.position.addScaledVector(b.heading, Math.sin(b.flinch * 9) * b.flinch * 0.02);
      b.curl += ((t.state === 'dead' ? 1 : 0) - b.curl) * (1 - Math.exp(-dt / 0.25));
      b.walked += speed * dt * 11;
      const run = Math.min(1, speed / 1.2);
      for (const l of b.legs) {
        // Neighbouring legs, and opposite ones, step in turn.
        const phase = b.walked + (l.row + (l.side > 0 ? 1 : 0)) * Math.PI, kick = back ? 1 : 0;
        let swing = Math.cos(phase) * 0.24 * run * l.side, raise = Math.max(0, Math.sin(phase)) * 0.30 * run, bend = 0;
        if (t.state === 'waiting' && l.row === 0) { raise = 0.75 + Math.sin(time * 0.9 + l.side + t.id) * 0.18; swing = Math.sin(time * 0.6 + t.id + l.side) * 0.25; bend = 0.35; }
        if (kick) { const s = time * 7 + l.row * 1.9 + l.side; raise = Math.sin(s) * 0.35 + 0.1; swing = Math.cos(s * 0.8) * 0.3; bend = Math.sin(s * 1.3) * 0.5 - 0.2; }
        if (on) bend = -0.35;
        raise = raise * (1 - b.curl) + 0.25 * b.curl; swing *= 1 - b.curl; bend = bend * (1 - b.curl) - 1.25 * b.curl;
        l.hip.quaternion.copy(yaw.setFromAxisAngle(Y, swing)).multiply(lift.setFromAxisAngle(l.axis, -raise));
        l.knee.quaternion.copy(q.setFromAxisAngle(l.axis, -bend));
      }
    }
  };
  tick();
  const clear = () => { for (const b of bodies.values()) group.remove(b.root); bodies.clear(); tick(); };
  return { group, tick, clear, draw };
}

/** Drops of acid: a short cone that flies along the view and falls. */
export function createSpray(floor: (x: number, z: number) => number): { mesh: THREE.InstancedMesh; fire(from: Vec3, aim: Vec3): void; draw(dt: number): void } {
  const MOST = 240, EACH = 80, LIFE = 0.55;
  const material = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.95, 0.86, 0.55), roughness: 0.08, transparent: true, opacity: 0.6, emissive: new THREE.Color(0.22, 0.18, 0.08) });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), material, MOST), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), Zed = new THREE.Vector3(0, 0, 1), to = new THREE.Vector3();
  const drops = Array.from({ length: MOST }, () => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), age: LIFE, size: 0 }));
  mesh.frustumCulled = false; mesh.count = MOST; mesh.visible = false;
  let next = 0;
  const fire = (from: Vec3, aim: Vec3) => {
    for (let i = 0; i < EACH; i++) {
      const d = drops[next]; next = (next + 1) % MOST;
      const spread = () => (Math.random() + Math.random() - 1) * 0.2;
      d.at.copy(from as THREE.Vector3); d.speed.set(aim.x + spread(), aim.y + spread(), aim.z + spread()).multiplyScalar(9 + Math.random() * 9);
      d.age = -Math.random() * 0.09; d.size = 0.005 + Math.random() ** 3 * 0.014;
    }
    mesh.visible = true;
  };
  const draw = (dt: number) => {
    if (!mesh.visible) return;
    let alive = false;
    drops.forEach((d, i) => {
      d.age += dt;
      const flying = d.age > 0 && d.age < LIFE;
      if (d.age < LIFE) alive = true;
      if (flying) {
        d.speed.y -= 24 * dt; d.speed.multiplyScalar(Math.exp(-dt * 2.2));
        const ground = floor(d.at.x, d.at.z) + d.size;
        if (d.at.y > ground) d.at.addScaledVector(d.speed, dt); else { d.at.y = ground; d.speed.set(0, 0, 0); }
      }
      const s = flying ? d.size * Math.min(1, (LIFE - d.age) * 6) : 0, l = d.speed.length();
      turn.setFromUnitVectors(Zed, l > 0.1 ? to.copy(d.speed).divideScalar(l) : Y0);
      mesh.setMatrixAt(i, m.compose(d.at, turn, size.set(s, s, s * (1 + Math.min(2.5, l * 0.16)))));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = alive;
  };
  return { mesh, fire, draw };
}
const Y0 = new THREE.Vector3(0, 1, 0);
