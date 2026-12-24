import * as THREE from 'three/webgpu';
import { Gait, LEGS, type Frame, type Plant } from '../sim/gait';
import { STANCE } from '../sim/locomotion';
import type { Nestmate } from '../sim/nestmates';
import { add, cross, lerp, norm, scale, vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import { Crowd } from './crowd';
import type { Surface } from './ground';
import { flightOf, pulling, type Hands } from './longshadow';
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
  /** Puts everybody where they are now, on all six feet: nobody is drawn on the way from where they were. */
  settle(): void;
  draw(dt: number, alpha: number, eye: Vec3, time: number): void;
}

interface Walker { gait: Gait; from: Vec3; to: Vec3; headFrom: number; headTo: number; up: Vec3; seen: number; /** 0 to 1: holds a leg of the boss. */ holds: number }

/** All nestmates, posed one after the other with a single jointed ant, whose parts are then drawn for all of them together. @param all those of the present game or of the main menu, always as many @param hands who holds a leg of the boss or is thrown off, and `middle` of the boss */
export async function createSisters(ground: Surface, all: () => readonly Nestmate[], soft: (x: number, z: number) => number, hands: Hands, middle: () => Vec3): Promise<Sisters> {
  const most = all().length, puppet = await createAnt(ground), group = new THREE.Group(), parts: THREE.Mesh[] = [];
  puppet.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) parts.push(m); });
  const triangles = (m: THREE.Mesh) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  // The fine hairs only show on ants right in front of the eyes.
  const isHair = (m: THREE.Mesh) => (m.material as THREE.MeshPhysicalMaterial).color.r > 0.2 && (m.material as THREE.MeshPhysicalMaterial).color.r < 0.3;
  const used = parts.filter((m) => !isHair(m)), total = used.reduce((n, m) => n + triangles(m), 0);
  const crowd = new Crowd(used.map((m) => ({
    material: m.material as THREE.NodeMaterial,
    shapes: DETAIL.map((budget, level) => {
      const want = Math.max(level ? 60 : 200, Math.round((triangles(m) / total) * budget));
      return m.geometry.index && triangles(m) > want ? simplified(m.geometry, want) : m.geometry;
    }),
  })), most);
  group.add(...crowd.meshes);
  const food = KINDS.map((kind) => {
    const { geometry: g, material } = carried(kind), im = new THREE.InstancedMesh(simplified(g.index ? g : indexed(g), 1500), material, most);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    group.add(im);
    return im;
  });
  const head = puppet.root.getObjectByName('head')!, grip = new THREE.Matrix4().compose(new THREE.Vector3(0, -0.32, -2.55), new THREE.Quaternion(), new THREE.Vector3(10, 10, 10)), held = new THREE.Matrix4();

  const hidden = (a: Nestmate) => a.state === 'idle' || a.state === 'resting' || a.state === 'unborn' || (a.state === 'dead' && !(a.body && a.time < 600));
  const place = (x: number, z: number): Vec3 => vec(x, soft(x, z) + STANCE, z);
  const plant: Plant = (p) => ({ at: vec(p.x, soft(p.x, p.z) + 0.004, p.z), ground: 'soil' });
  const slope = (x: number, z: number): Vec3 => norm(vec(soft(x - 0.3, z) - soft(x + 0.3, z), 0.6, soft(x, z - 0.3) - soft(x, z + 0.3)));
  const facing = (h: number, up: Vec3): Vec3 => { const x = Math.cos(h), z = Math.sin(h); return norm(vec(x, -(x * up.x + z * up.z) / up.y, z)); };
  const walker = (a: Nestmate): Walker => {
    const at = vec(a.x, 0, a.z), up = slope(a.x, a.z);
    return { gait: new Gait(puppet.home, { position: place(a.x, a.z), up, heading: facing(a.heading, up), speed: 0 }, plant), from: at, to: at, headFrom: a.heading, headTo: a.heading, up, seen: 0, holds: 0 };
  };
  let walkers = all().map(walker);

  const tick = () => {
    all().forEach((a, i) => {
      const w = walkers[i], jumped = Math.hypot(a.x - w.to.x, a.z - w.to.z) > 0.6;
      w.from = jumped ? vec(a.x, 0, a.z) : w.to; w.to = vec(a.x, 0, a.z);
      w.headFrom = jumped ? a.heading : w.headTo; w.headTo = a.heading;
    });
  };

  const settle = () => { walkers = all().map((a) => ({ ...walker(a), seen: 1 })); };

  const fill = (im: THREE.InstancedMesh, count: number) => {
    im.count = count;
    if (!count) return;
    im.instanceMatrix.addUpdateRange(0, count * 16);
    im.instanceMatrix.needsUpdate = true;
  };

  const draw = (dt: number, alpha: number, eye: Vec3, time: number) => {
    const pieces = [0, 0, 0];
    crowd.begin();
    const show = (i: number, a: Nestmate, w: Walker, far: number) => {
      puppet.root.scale.setScalar(0.1 * w.seen);
      puppet.root.updateMatrixWorld(true);
      crowd.show(i, far < NEAR ? 0 : 1, (l) => used[l].matrixWorld);
      if (a.carrying) { const kind = KINDS.indexOf(a.carrying); food[kind].setMatrixAt(pieces[kind]++, held.multiplyMatrices(head.matrixWorld, grip)); }
      puppet.root.scale.setScalar(0.1);
    };
    all().forEach((a, i) => {
      const w = walkers[i];
      if (hidden(a)) { w.seen = 0; return; }
      const p = lerp(w.from, w.to, alpha), far = Math.hypot(p.x - eye.x, p.z - eye.z);
      if (far > FAR) return;
      // Grow in within a third of a second, instead of popping up beside the entrance. Behind a page time stands still, and all are there.
      w.seen = dt ? Math.min(1, w.seen + dt * 3) : 1;
      w.up = norm(lerp(w.up, slope(p.x, p.z), 1 - Math.exp(-dt / 0.1)));
      const speed = (Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z)) * 30, heading = facing(w.headFrom + (w.headTo - w.headFrom) * alpha, w.up);
      let frame: Frame = { position: place(p.x, p.z), up: w.up, heading, speed };
      const marches = a.state === 'marching', grip = marches ? hands.grip(i) : null, air = marches || a.state === 'homing' ? hands.air(i) : null;
      w.holds += ((grip ? 1 : 0) - w.holds) * (1 - Math.exp(-dt / 0.09));
      if (grip) {
        const f = pulling(p, w.up, grip, middle(), soft, STANCE, time, i), k = w.holds;
        frame = { position: lerp(frame.position, f.position, k), up: norm(lerp(frame.up, f.up, k)), heading: norm(lerp(frame.heading, f.heading, k)), speed };
      } else if (air !== null) {
        // Over once, legs spread, and down on them again.
        const turn = 2 * Math.PI * air, up = norm(add(scale(w.up, Math.cos(turn)), heading, Math.sin(turn)));
        frame = { position: add(frame.position, w.up, flightOf(air)), up, heading: norm(add(scale(heading, Math.cos(turn)), w.up, -Math.sin(turn))), speed: 0 };
        const across = cross(frame.heading, up), feet = Object.fromEntries(LEGS.map((l) => { const h = puppet.home[l]; return [l, add(add(add(frame.position, across, h.x * 0.9), up, h.y * 0.5), frame.heading, h.z)]; })) as typeof w.gait.feet;
        w.gait.update(dt, { ...frame, up: w.up, heading }, true);
        puppet.drive({ time: time + i * 1.7, frame, feet });
        show(i, a, w, far);
        return;
      }
      w.gait.update(dt, frame);
      if (a.state === 'dead') {
        // Rolls onto its side and draws its legs in.
        const k = Math.min(1, a.time / 12), roll = 2.2 * k, right = cross(heading, w.up), up = norm(add(scale(w.up, Math.cos(roll)), right, Math.sin(roll)));
        frame.up = up; frame.speed = 0;
        frame.position = add(frame.position, w.up, -0.05 * k);
        const across = cross(heading, up), feet = Object.fromEntries(LEGS.map((l) => { const h = puppet.home[l], c = 1 - 0.55 * k; return [l, add(add(add(frame.position, across, h.x * c), up, h.y * (1 - 0.3 * k)), heading, h.z * c)]; })) as typeof w.gait.feet;
        puppet.drive({ time: 0, frame, feet });
        show(i, a, w, far);
        return;
      }
      const s = a.source, l = a.piece, feel = s && a.state === 'biting' ? vec(s.x, soft(s.x, s.z) + 0.3, s.z) : l && a.state === 'fetching' ? vec(l.x, l.y, l.z) : undefined;
      puppet.drive({ time: time + i * 1.7, frame, feet: w.gait.feet, feel, bite: !!grip || a.state === 'biting' || (a.state === 'helping' && a.struck > 18) });
      show(i, a, w, far);
    });
    crowd.end();
    food.forEach((im, i) => { fill(im, pieces[i]); });
  };
  return { group, tick, settle, draw };
}

/** Gives a shape without an index a plain one, as the simplifier needs it. */
function indexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = g.clone();
  c.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return c;
}
