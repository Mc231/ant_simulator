import * as THREE from 'three/webgpu';
import { Gait, LEGS, type Frame } from '../sim/gait';
import { STANCE } from '../sim/locomotion';
import type { Nestmate } from '../sim/nestmates';
import { add, cross, lerp, norm, scale, vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import type { Surface } from './ground';
import { simplified } from './scenery';
import { KINDS } from '../sim/store';
import { carried } from './sets';

/** Ants nearer than this get the finer model; beyond `FAR` they are not drawn. */
const NEAR = 5, FAR = 60;
/** Triangles per ant in the finer and the coarser model. */
const DETAIL = [42000, 7000];

export interface Sisters {
  group: THREE.Group;
  /** Remembers where the ants were, once per simulation tick. */
  tick(): void;
  draw(dt: number, alpha: number, eye: Vec3, time: number): void;
}

interface Walker { gait: Gait; from: Vec3; to: Vec3; headFrom: number; headTo: number; up: Vec3; seen: number }

/** All nestmates, posed one after the other with a single jointed ant and drawn as instances of its parts. */
export async function createSisters(ground: Surface, ants: readonly Nestmate[], soft: (x: number, z: number) => number): Promise<Sisters> {
  const puppet = await createAnt(ground), group = new THREE.Group(), parts: THREE.Mesh[] = [];
  puppet.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) parts.push(m); });
  const triangles = (m: THREE.Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  // The fine hairs only show on ants right in front of the eyes.
  const isHair = (m: THREE.Mesh) => (m.material as THREE.MeshPhysicalMaterial).color.r > 0.2 && (m.material as THREE.MeshPhysicalMaterial).color.r < 0.3;
  const levels = DETAIL.map((budget, level) => {
    const used = parts.filter((m) => !isHair(m)), all = used.reduce((n, m) => n + triangles(m), 0);
    return used.map((m) => {
      const want = Math.max(level ? 60 : 200, Math.round((triangles(m) / all) * budget)), g = m.geometry.index && triangles(m) > want ? simplified(m.geometry, want) : m.geometry;
      const im = new THREE.InstancedMesh(g, m.material, ants.length);
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(im);
      return { im, part: m };
    });
  });
  const food = KINDS.map((kind) => {
    const { geometry: g, material } = carried(kind), im = new THREE.InstancedMesh(simplified(g.index ? g : indexed(g), 1500), material, ants.length);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    group.add(im);
    return im;
  });
  const head = puppet.root.getObjectByName('head')!, grip = new THREE.Matrix4().compose(new THREE.Vector3(0, -0.32, -2.55), new THREE.Quaternion(), new THREE.Vector3(10, 10, 10)), held = new THREE.Matrix4();

  const hidden = (a: Nestmate) => a.state === 'idle' || a.state === 'resting' || (a.state === 'dead' && !(a.body && a.time < 600));
  const place = (x: number, z: number): Vec3 => vec(x, soft(x, z) + STANCE, z);
  const plant = (p: Vec3): Vec3 => vec(p.x, soft(p.x, p.z) + 0.004, p.z);
  const slope = (x: number, z: number): Vec3 => norm(vec(soft(x - 0.3, z) - soft(x + 0.3, z), 0.6, soft(x, z - 0.3) - soft(x, z + 0.3)));
  const facing = (h: number, up: Vec3): Vec3 => { const x = Math.cos(h), z = Math.sin(h); return norm(vec(x, -(x * up.x + z * up.z) / up.y, z)); };
  const walkers: Walker[] = ants.map((a) => {
    const at = vec(a.x, 0, a.z), up = slope(a.x, a.z);
    return { gait: new Gait(puppet.home, { position: place(a.x, a.z), up, heading: facing(a.heading, up), speed: 0 }, plant), from: at, to: at, headFrom: a.heading, headTo: a.heading, up, seen: 0 };
  });

  const tick = () => {
    ants.forEach((a, i) => {
      const w = walkers[i], jumped = Math.hypot(a.x - w.to.x, a.z - w.to.z) > 0.6;
      w.from = jumped ? vec(a.x, 0, a.z) : w.to; w.to = vec(a.x, 0, a.z);
      w.headFrom = jumped ? a.heading : w.headTo; w.headTo = a.heading;
    });
  };

  const draw = (dt: number, alpha: number, eye: Vec3, time: number) => {
    const n = [0, 0];
    const pieces = [0, 0, 0];
    const show = (a: Nestmate, w: Walker, far: number) => {
      puppet.root.scale.setScalar(0.1 * w.seen);
      puppet.root.updateMatrixWorld(true);
      const level = far < NEAR ? 0 : 1, k = n[level]++;
      for (const { im, part } of levels[level]) im.setMatrixAt(k, part.matrixWorld);
      if (a.carrying) { const kind = KINDS.indexOf(a.carrying); food[kind].setMatrixAt(pieces[kind]++, held.multiplyMatrices(head.matrixWorld, grip)); }
      puppet.root.scale.setScalar(0.1);
    };
    ants.forEach((a, i) => {
      const w = walkers[i];
      if (hidden(a)) { w.seen = 0; return; }
      const p = lerp(w.from, w.to, alpha), far = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (far > FAR) return;
      // Grow in within a third of a second, instead of popping up beside the entrance.
      w.seen = Math.min(1, w.seen + dt * 3);
      w.up = norm(lerp(w.up, slope(p.x, p.z), 1 - Math.exp(-dt / 0.1)));
      const speed = (Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z)) * 30, heading = facing(w.headFrom + (w.headTo - w.headFrom) * alpha, w.up);
      const frame: Frame = { position: place(p.x, p.z), up: w.up, heading, speed };
      w.gait.update(dt, frame);
      if (a.state === 'dead') {
        // Rolls onto its side and draws its legs in.
        const k = Math.min(1, a.time / 12), roll = 2.2 * k, right = cross(heading, w.up), up = norm(add(scale(w.up, Math.cos(roll)), right, Math.sin(roll)));
        frame.up = up; frame.speed = 0;
        frame.position = add(frame.position, w.up, -0.05 * k);
        const across = cross(heading, up), feet = Object.fromEntries(LEGS.map((l) => { const h = puppet.home[l], c = 1 - 0.55 * k; return [l, add(add(add(frame.position, across, h.x * c), up, h.y * (1 - 0.3 * k)), heading, h.z * c)]; })) as typeof w.gait.feet;
        puppet.drive({ time: 0, frame, feet });
        show(a, w, far);
        return;
      }
      const s = a.source, feel = s && a.state === 'biting' ? vec(s.x, soft(s.x, s.z) + 0.3, s.z) : undefined;
      puppet.drive({ time: time + i * 1.7, frame, feet: w.gait.feet, feel, bite: a.state === 'biting' || (a.state === 'helping' && a.struck > 18) });
      show(a, w, far);
    });
    levels.forEach((l, i) => { for (const { im } of l) { im.count = n[i]; im.instanceMatrix.needsUpdate = true; } });
    food.forEach((im, i) => { im.count = pieces[i]; im.instanceMatrix.needsUpdate = true; });
  };
  return { group, tick, draw };
}

/** Gives a shape without an index a plain one, as the simplifier needs it. */
function indexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.clone();
  c.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return c;
}
