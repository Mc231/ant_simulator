import * as THREE from 'three/webgpu';
import { mix, positionWorld, vec3 } from 'three/tsl';
import { Brood } from '../sim/brood';
import type { FoodKind } from '../sim/config';
import { KINDS, PILE, Store } from '../sim/store';
import type { Nest } from '../sim/nest';
import { nestShape } from '../sim/nest-mesh';
import { add, vec, type Vec3 } from '../sim/vec';
import { createDug, freshness } from './dug';
import type { groundMaps } from './ground';
import { micro } from './micro';
import { rng } from './noise';
import { carve, split, type Parts } from './parts';
import { simplified, type sceneryKit } from './scenery';
import { carried } from './sets';
import { strand } from './shapes';
import { earth, grit, soiled } from './soil';
import type { N } from './tsl-util';

export interface NestView {
  group: THREE.Group;
  showStore(units: readonly FoodKind[]): void;
  /** Before every picture: shows room D as it is dug now. @param above whether the eye is above ground. From there only what lies in sight of the entrance is drawn. */
  fromAbove(above: boolean): void;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Swept round Orsa and Tilly: nothing at all within the first distance, only small things up to the second. And round each of the young. */
const ORSA = [2.0, 2.9], TILLY = [0.75, 1.5], YOUNG = [0.42, 1.1];
/** How high above the floor it is swept, and from which size on a stone is in the way. */
const SWEPT = 1.5, SMALL = 0.12;

/** How far away grit is drawn. */
const GRIT = 5.5;

/** Tells whether something that fills a ball would lie where somebody of the nest lives. */
function homes(nest: Nest): (centre: THREE.Vector3, radius: number) => boolean {
  const spots = [{ at: nest.floor('Q', 0, 0), clear: ORSA }, { at: nest.floor('N', 0, 0), clear: TILLY }, ...new Brood(nest, new Store()).places.map((at) => ({ at, clear: YOUNG }))];
  return (c, r) => spots.some(({ at, clear }) => Math.abs(c.y - at.y) < SWEPT && Math.hypot(c.x - at.x, c.z - at.z) - r < clear[r > SMALL ? 1 : 0]);
}

/** The labyrinth below the mound, with stones, roots and needles stuck in its walls. */
export function createNest(nest: Nest, soil: (x: number, z: number) => number, maps: Awaited<ReturnType<typeof groundMaps>>, kit: Awaited<ReturnType<typeof sceneryKit>>): NestView {
  const shape = nestShape(nest, soil, 'rest'), g = new THREE.BufferGeometry(), group = new THREE.Group();
  g.setAttribute('position', new THREE.BufferAttribute(shape.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3));
  g.setIndex(new THREE.BufferAttribute(shape.index, 1));
  const walls = new THREE.Mesh(g, earth(maps));
  walls.castShadow = walls.receiveShadow = true;
  group.add(walls);
  const lived = homes(nest), dug = createDug(nest, soil, earth(maps, freshness(nest)), grit(maps, true), kit, lived);
  group.add(dug.group);
  const parts: Parts[] = [carve(walls, 2)], ball = new THREE.Vector3();

  const rand = rng(77), count = shape.position.length / 3, spot = () => {
    for (;;) {
      const i = Math.floor(rand() * count), p = new THREE.Vector3().fromArray(shape.position, i * 3);
      if (p.y < nest.y0 - 1) return { p, n: new THREE.Vector3().fromArray(shape.normal, i * 3) };
    }
  };
  /** @param sweeps whether the homes stay free of it */
  const strew = (geometry: THREE.BufferGeometry, material: THREE.Material, amount: number, place: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Matrix4 | null, sweeps = true) => {
    const list: THREE.Matrix4[] = [];
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    for (let i = 0; i < amount; i++) { const s = spot(), m = place(s.p, s.n); if (m && !(sweeps && lived(ball.copy(center).applyMatrix4(m), radius * m.getMaxScaleOnAxis()))) list.push(m); }
    const im = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    const cut = split(im, 2);
    parts.push(cut);
    group.add(im);
    return cut;
  };
  const turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
  strew(simplified(kit.st.geometry, 110), soiled(kit.crumbMat), 9000, (p, n) => { const s = 0.12 + 0.6 * rand() ** 4; return new THREE.Matrix4().compose(p.addScaledVector(n, 0.004 * s), turn(), new THREE.Vector3(s, s * (0.8 + rand() * 0.7), s)); });
  strew(simplified(kit.st.geometry, 350), soiled(kit.chipMat), 1500, (p, n) => { const s = 0.8 + 4.2 * rand() ** 3; return new THREE.Matrix4().compose(p.addScaledVector(n, -0.004 * s), turn(), new THREE.Vector3(s, s, s)); });
  // Grit: real crumbs of soil, since a flat pattern of crumbs lies down where one looks along the ground. Only near the eye are they larger than a pixel.
  strew(simplified(carried('soil').geometry, 40), grit(maps), 42000, (p, n) => { const s = 0.09 + 0.27 * rand() ** 3; return new THREE.Matrix4().compose(p.addScaledVector(n, 0.02 * s), turn(), new THREE.Vector3(s, s * (0.7 + rand() * 0.6), s)); }, false).reach = GRIT;
  /** Turns a strand, which bends towards its own z, so that it bends within the wall. */
  const lying = (along: THREE.Vector3, n: THREE.Vector3) => { const z = new THREE.Vector3().crossVectors(n, along).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, z), along, z)); };
  // Thin roots of the wall itself, bent and nearly flat against it. Pine needles there looked like scratches on the picture: too thin, too straight, too red.
  const root = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  root.colorNode = mix(vec3(0.16, 0.10, 0.06), vec3(0.34, 0.25, 0.16), (micro((positionWorld as N).mul(vec3(1, 0.3, 1)), 12) as N).g);
  const vein = strand(0.0125, 0.0115, 0.42, 7, 14, (t) => (1 - 0.75 * t) * (1 + 0.16 * Math.sin(t * 31)));
  strew(vein, root, 760, (p, n) => {
    const side = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize(), L = 0.5 + rand() * 1.1;
    const far = p.clone().addScaledVector(side, L), d = nest.distance(far);
    // Leave out what would stand free across a bend.
    if (d < -0.12 || d > 0.25) return null;
    return new THREE.Matrix4().compose(p.addScaledVector(n, 0.012), lying(side, n), new THREE.Vector3(1 + rand() * 0.9, L, L));
  });
  // Thin roots that hang from the roof.
  strew(kit.needle, root, 1400, (p, n) => {
    if (n.y > -0.75) return null;
    const L = 0.25 + 0.9 * rand() ** 2, d = new THREE.Vector3((rand() - 0.5) * 0.9, -1, (rand() - 0.5) * 0.9).normalize();
    return new THREE.Matrix4().compose(p.addScaledVector(n, -0.05), new THREE.Quaternion().setFromUnitVectors(UP, d), new THREE.Vector3(1 + rand() * 1.6, L, 1 + rand() * 1.6));
  });

  // The food pile: fixed places in a heap on the floor of the store, filled from the middle.
  const heart = nest.at('S'), places = Array.from({ length: PILE }, (_, i) => {
    const layer = i < 34 ? 0 : i < 52 ? 1 : 2, k = i - [0, 34, 52][layer], r = 0.25 * Math.sqrt(k + 0.3) * 1.05, a = k * 2.39996 + layer;
    const x = heart.x - 0.8 + r * Math.cos(a), z = heart.z - 0.4 + r * Math.sin(a);
    let y = heart.y;
    while (nest.distance({ x, y, z }) < 0) y -= 0.02;
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.10 + layer * 0.17, z), turn(), new THREE.Vector3(1, 1, 1));
  });
  const heapSphere = new THREE.Sphere().setFromPoints(places.map((m) => new THREE.Vector3().setFromMatrixPosition(m)));
  heapSphere.radius += 0.3;
  const heaps = KINDS.map((k) => { const { geometry, material } = carried(k), im = new THREE.InstancedMesh(geometry, material, PILE); im.count = 0; im.castShadow = im.receiveShadow = true; im.boundingSphere = heapSphere; group.add(im); return im; });
  let shown = '';
  const showStore = (units: readonly FoodKind[]) => {
    const now = units.join();
    if (now === shown) return;
    shown = now;
    for (const im of heaps) im.count = 0;
    units.forEach((u, i) => { const im = heaps[KINDS.indexOf(u)]; im.setMatrixAt(im.count++, places[i]); });
    for (const im of heaps) im.instanceMatrix.needsUpdate = true;
  };

  const lit = inSight(nest, soil);
  // The margin covers what lies between the sampled lines of sight.
  const hiddenAt = (x: number, y: number, z: number, r: number) => !lit.some((p) => Math.hypot(p.x - x, p.y - y, p.z - z) < r + 1.4);
  const buried = parts.map(({ spheres: s }) => Uint8Array.from({ length: s.length / 4 }, (_, i) => (hiddenAt(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3]) ? 1 : 0)));
  const heapsBuried = hiddenAt(heapSphere.center.x, heapSphere.center.y, heapSphere.center.z, heapSphere.radius);
  const fromAbove = (above: boolean) => {
    parts.forEach((p, i) => { p.hidden = above ? buried[i] : null; });
    for (const im of heaps) im.visible = !(above && heapsBuried);
    // No line of sight leads from the entrance to room D.
    dug.show(); dug.group.visible = !above;
  };
  return { group, showStore, fromAbove };
}

/** Points on the walls and in the air of the nest that can be seen through the entrance from anywhere above ground. */
function inSight(nest: Nest, soil: (x: number, z: number) => number): Vec3[] {
  const seen = new Map<string, Vec3>(), RAYS = 400, REACH = 14;
  for (let z = -1.2; z <= 1.2; z += 0.3) for (let x = -1.2; x <= 1.2; x += 0.3) {
    const from = vec(x, soil(x, z), z);
    if (nest.distance(from) > 0.1) continue;
    for (let i = 0; i < RAYS; i++) {
      // Evenly spread over the lower half of the directions.
      const y = -(i + 0.5) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = vec(r * Math.cos(a), y, r * Math.sin(a));
      for (let t = 0; t < REACH;) {
        const p = add(from, d, t), wall = nest.distance(p);
        // One point per small cube is enough.
        seen.set(`${Math.round(p.x * 3)},${Math.round(p.y * 3)},${Math.round(p.z * 3)}`, p);
        if (wall > 0.1) break;
        t += Math.max(0.25, -wall * 0.8);
      }
    }
  }
  return [...seen.values()];
}
