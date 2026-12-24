import * as THREE from 'three/webgpu';
import { BARK } from '../game/people';
import { LOST } from '../sim/companion';
import { HALF, LAYOUT, type FoodKind, type SourceDef } from '../sim/config';
import type { Source } from '../sim/food';
import { Nest } from '../sim/nest';
import { makeStem, type Stem } from '../sim/stems';
import { norm, vec, type Vec3 } from '../sim/vec';
import { Field } from './field';
import { HOLLOW } from './hollow';
import { createNest } from './nest';
import { noise2 } from './noise';
import { BLADE, meshNamed, sceneryKit, simplified } from './scenery';
import { beetle, berry, branch, seeds, thatch } from './sets';
import { flake, strandAt } from './shapes';
import { createTerrain, type Terrain } from './terrain';

const UP = new THREE.Vector3(0, 1, 0), TAU = Math.PI * 2;
const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const source = (id: string): SourceDef => LAYOUT.sources.find((s) => s.id === id)!;

export interface GameWorld {
  /** Everything above ground, and the nest under it. */
  group: THREE.Group; below: THREE.Group; nest: Nest; showStore(units: readonly FoodKind[]): void; terrain: Terrain;
  /** Meshes the ant can climb. */
  solids: THREE.Mesh[];
  /** Blades of grass near a place, to climb on. */
  stems(x: number, z: number): Stem[];
  /** Every blade of the area, always in the same order. */
  blades(): Stem[];
  heightOf(d: SourceDef): number;
  /** Shows how much is left of the food. */
  showFood(sources: readonly Source[]): void;
  /** Brings ground and litter along with the ant. */
  update(x: number, z: number, atOnce?: boolean): void;
  /** Tells where the picture is taken from, so that what cannot be seen from there is not drawn. */
  look(eye: Vec3): void;
}

/** The hand-made forest floor of the game: nest, food, stones and branch where the rules expect them. */
export async function createWorld(): Promise<GameWorld> {
  const F1 = source('F1'), F2 = source('F2'), F3 = source('F3');
  const [terrain, kit, log] = await Promise.all([createTerrain([[F3.x, F3.z, 24], [F1.x, F1.z, 4], [F2.x, F2.z, 4]]), sceneryKit(), branch()]);
  const group = new THREE.Group(), solids: THREE.Mesh[] = [];
  group.add(terrain.mesh);
  let y0 = 0;
  for (let i = 0; i < 16; i++) y0 += terrain.height(1.2 * Math.cos((i / 16) * TAU), 1.2 * Math.sin((i / 16) * TAU)) / 16;
  const nest = new Nest(y0), way = nest.tunnels[0], { group: below, showStore, fromAbove } = createNest(nest, terrain.height, terrain.maps, kit);
  terrain.open(way.points[1], way.points[5], way.radius[3] - 0.03);
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], climb: boolean) => {
    const o = new THREE.Mesh(geometry, material);
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    if (climb) solids.push(o);
    return o;
  };

  // Stones fill the round footprints that nestmates walk around.
  kit.st.geometry.computeBoundingBox();
  const size = kit.st.geometry.boundingBox!.getSize(new THREE.Vector3()), wide = Math.max(size.x, size.z) / 2;
  const stones = LAYOUT.obstacles.slice(0, 6);
  stones.forEach((o, i) => {
    const m = put(kit.st.geometry, kit.bigMat, true), s = (o.r / wide) * 1.02;
    m.scale.set(s, s * (0.85 + 0.12 * (i % 3)), s);
    m.quaternion.copy(euler(0.06 * (i % 2), i * 2.1, 0.05 * ((i + 1) % 2)));
    m.position.set(o.x, terrain.height(o.x, o.z) - o.r * 0.16, o.z);
  });

  // The fallen branch lies along its chain of footprints and rises highest where the beetle is.
  log.mesh.rotation.y += Math.PI / 4;
  log.mesh.position.set(0, 0, 0);
  log.mesh.updateMatrixWorld(true);
  const mid = new THREE.Box3().setFromObject(log.mesh).getCenter(new THREE.Vector3()), ray = new THREE.Raycaster(), DOWN = UP.clone().negate();
  log.mesh.position.set(F3.x - mid.x, 0, F3.z - mid.z);
  const top = (x: number, z: number): THREE.Intersection | undefined => { log.mesh.updateMatrixWorld(true); ray.set(new THREE.Vector3(x, 90, z), DOWN); return ray.intersectObject(log.mesh, false)[0]; };
  // It rests on the ground in the middle, so that the ant can climb it there.
  // Slide it sideways until its ridge runs below F3.
  let best = -Infinity, slide = 0;
  for (let k = -5; k <= 5; k += 0.1) { const h = top(F3.x - k * 0.447, F3.z + k * 0.894); if (h && h.point.y > best) { best = h.point.y; slide = k; } }
  log.mesh.position.x += slide * 0.447; log.mesh.position.z -= slide * 0.894;
  log.mesh.position.y = terrain.height(F3.x, F3.z) + 1.45 - (top(F3.x, F3.z)?.point.y ?? 0);
  group.add(log.mesh); solids.push(log.mesh);
  const perch = top(F3.x, F3.z)!;
  const heightOf = (d: SourceDef) => (d.id === 'F3' ? perch.point.y : terrain.height(d.x, d.z)) + 0.3;

  // A dead root on the far side, as a landmark.
  const root = meshNamed(kit.branches, 'dry_branches_medium_01_b'), r = put(root.geometry, root.material, true);
  r.scale.setScalar(58); r.quaternion.copy(euler(0.05, 0.9, 0.1)); r.position.set(62, terrain.height(62, 16) + 1.2, 16);
  for (const [id, x, z, s, yaw] of [['b', 14, 8, 15, 0.5], ['d', -17, 6, 20, 1.9], ['b', 27, -31, 14, 4], ['d', -44, 34, 18, 0.4], ['b', -40, -30, 17, 2.7]] as const) {
    const b = meshNamed(kit.bark, `bark_debris_01_${id}`), m = put(b.geometry, b.material, true);
    m.scale.setScalar(s); m.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(UP, terrain.normal(x, z, 1)).multiply(euler(0, yaw, 0.08))); m.position.set(x, terrain.height(x, z) - 0.05, z);
  }

  // Food.
  // The bitten side faces the nest, where the ants come from.
  const berryAt = (eaten: number) => {
    const b = berry(terrain, F1.x, F1.z, eaten), pivot = new THREE.Group();
    b.position.x -= F1.x; b.position.z -= F1.z;
    pivot.add(b); pivot.position.set(F1.x, 0, F1.z); pivot.rotation.y = Math.atan2(-F1.x, -F1.z) - 0.245;
    return pivot;
  };
  const shell = await beetle(perch.point.clone(), perch.face!.normal.clone().transformDirection(log.mesh.matrixWorld), 2.0);
  let fruit = berryAt(0), shown = -1;
  const heap = seeds(terrain, F2.x, F2.z, F2.units);
  group.add(fruit, heap, shell, thatch(terrain, 0, 0, 0.95, { ...BARK, r: 0.75 }));
  const showFood = (sources: readonly Source[]) => {
    const [a, b, c] = ['F1', 'F2', 'F3'].map((id) => sources.find((s) => s.id === id)!);
    if (a.left !== shown) {
      group.remove(fruit);
      fruit.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); });
      shown = a.left;
      fruit = berryAt(shown === a.units ? 0 : 0.08 + 0.72 * (1 - shown / a.units));
      group.add(fruit);
    }
    heap.count = b.left;
    // The beetle is hollowed out: it sinks and dulls as its inside is carried away.
    shell.scale.set(0.1, 0.1 * (0.55 + 0.45 * (c.left / c.units)), 0.1);
  };

  // Low plants, one instanced mesh per kind.
  const spots: Record<string, [number, number, number, number][]> = {
    a: [[-14, -17, 70, 0.4], [40, -20, 80, 1], [-52, 10, 85, 2], [10, 52, 75, 3], [-80, -30, 90, 5], [70, 60, 90, 1], [-20, 74, 80, 2]],
    b: [[30, -36, 80, 2.1], [-30, -60, 85, 0.3], [50, 8, 75, 4], [-80, 80, 85, 1.5], [20, 80, 80, 2.2], [84, -40, 90, 3]],
    c: [[-2, -44, 75, 4], [-46, -14, 80, 5], [22, 34, 70, 2.5], [-16, 34, 65, 5], [76, -6, 80, 1], [-86, 20, 85, 0]],
    d: [[17, 6, 45, 1], [-24, -30, 60, 2], [44, 44, 70, 3], [-40, 62, 70, 4], [8, -72, 75, 0.7], [-74, -66, 80, 2]],
    e: [[-19, -3, 50, 3], [34, 14, 60, 0.9], [-8, 20, 45, 2], [58, -56, 80, 1.1], [-56, -30, 60, 3.4], [-48, 80, 80, 0.2]],
  };
  for (const [id, list] of Object.entries(spots)) {
    const im = new THREE.InstancedMesh(kit.weedOf(id), kit.weedMat, list.length);
    list.forEach(([x, z, s, yaw], i) => im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.height(x, z), z), euler(0, yaw, 0), new THREE.Vector3(s, s, s))));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im);
  }

  // Loose litter keeps clear of the nest, the food and everything solid.
  const taken = [...stones.map((o) => ({ x: o.x, z: o.z, r: o.r * 0.9 })), { x: 0, z: 0, r: 3.6 }, { x: F1.x, z: F1.z, r: 0.8 }, { x: F2.x, z: F2.z, r: 1 }, ...LAYOUT.obstacles.slice(6).map((o) => ({ x: o.x, z: o.z, r: 1.6 })), { x: HOLLOW.x, z: HOLLOW.z, r: HOLLOW.bare }];
  const free = (x: number, z: number, margin = 0) => taken.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + margin);
  // The place where Nettle is stuck is trampled bare. Blades of grass do not mind it, or the tall ones of quest S2 would be others.
  const bare = (x: number, z: number, margin = 0) => free(x, z, margin) && Math.hypot(x - LOST.x, z - LOST.z) > 2.3 + margin;
  const at = (x: number, z: number, sink: number, scale: THREE.Vector3, q: THREE.Quaternion) => new THREE.Matrix4().compose(new THREE.Vector3(x, terrain.height(x, z) - sink, z), q, scale);
  const lie = (x: number, z: number, yaw: number, amount: number) => new THREE.Quaternion().setFromUnitVectors(UP, UP.clone().lerp(terrain.normal(x, z), amount).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  const tumble = (rand: () => number) => euler(rand() * 6, rand() * 6, rand() * 6);
  const chunk = (rand: () => number, x: number, z: number, s: number) => (bare(x, z) ? at(x, z, s * 0.005, new THREE.Vector3(s, s * (0.75 + rand() * 0.8), s * (0.75 + rand() * 0.7)), tumble(rand)) : null);
  const one = (geometry: THREE.BufferGeometry, material: THREE.Material) => [{ geometry, material }];

  const fields = [
    new Field({ meshes: one(simplified(kit.st.geometry, 110), kit.crumbMat), cell: 1.6, across: 13, count: 64, place: (rand, x, z) => { const a = x + rand() * 1.6, b = z + rand() * 1.6; return chunk(rand, a, b, (0.12 + 0.75 * rand() ** 4) * (1 - 0.6 * terrain.leafiness(a, b))); } }, 1),
    new Field({ meshes: one(simplified(kit.st.geometry, 350), kit.chipMat), cell: 5, across: 9, count: 6, place: (rand, x, z) => chunk(rand, x + rand() * 5, z + rand() * 5, 0.8 + 1.5 * rand() ** 2) }, 2),
    new Field({ meshes: one(simplified(kit.st.geometry, 1400), kit.chipMat), cell: 9, across: 7, count: 1, place: (rand, x, z) => (rand() < 0.55 ? chunk(rand, x + rand() * 9, z + rand() * 9, 2 + 5 * rand() ** 2) : null) }, 3),
    new Field({
      meshes: [1, 2, 3, 4].map((k) => ({ geometry: flake(k), material: kit.flakeMat })), cell: 4, across: 9, count: 1,
      place: (rand, x, z) => { const a = x + rand() * 4, b = z + rand() * 4, s = 0.2 + 0.95 * rand() ** 2.2; return bare(a, b) ? at(a, b, -0.01 - s * 0.02, new THREE.Vector3(s, s * (rand() < 0.35 ? -1 : 1), s), lie(a, b, rand() * TAU, 0.8).multiply(euler((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5))) : null; },
    }, 4),
    new Field({
      meshes: kit.kinds.map((geometry) => ({ geometry, material: kit.mossMat })), cell: 5, across: 11, count: 3,
      place: (rand, x, z) => {
        const a = x + rand() * 5, b = z + rand() * 5, bed = noise2(a * 0.11 + 50, b * 0.11 + 20);
        if (bed < 0.56 || noise2(a * 0.7, b * 0.7) < 0.3 || !bare(a, b, 1.2) || Math.hypot(a, b) < 9) return null;
        const s = (45 + rand() * 50) * Math.min(1, 0.55 + (bed - 0.56) * 4);
        return at(a, b, 0.15, new THREE.Vector3(s, s, s), lie(a, b, rand() * TAU, 0.6));
      },
    }, 5),
    new Field({
      meshes: one(kit.needle, kit.needleMat), cell: 6, across: 11, count: 8,
      place: (rand, x, z) => {
        const a = x + rand() * 6, b = z + rand() * 6, yaw = rand() * TAU, L = 2.2 + rand() * 2.8, d = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
        if (!bare(a, b, 0.2) || !bare(a + d.x * L, b + d.z * L, 0.2) || !bare(a + d.x * L * 0.5, b + d.z * L * 0.5, 0.2)) return null;
        const p0 = new THREE.Vector3(a, terrain.height(a, b), b), p1 = p0.clone().addScaledVector(d, L);
        p1.y = terrain.height(p1.x, p1.z);
        let lift = 0;
        for (let t = 0.2; t < 1; t += 0.2) lift = Math.max(lift, terrain.height(a + d.x * L * t, b + d.z * L * t) - (p0.y + (p1.y - p0.y) * t));
        p0.y += Math.min(lift, 0.5) * rand() + 0.03;
        return new THREE.Matrix4().compose(p0, new THREE.Quaternion().setFromUnitVectors(UP, p1.sub(p0).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, rand() * TAU)), new THREE.Vector3(L * 0.75 + 0.8, L, L));
      },
    }, 6),
    new Field({
      meshes: one(kit.blade, kit.grassMat), cell: 8, across: 11, count: 9,
      place: (() => {
        // All blades of a cell stand together in one tuft.
        let cx = 0, cz = 0, grows = false;
        return (rand, x, z, _, n) => {
          if (n === 0) { cx = x + 1.5 + rand() * 5; cz = z + 1.5 + rand() * 5; grows = rand() < 0.5 && free(cx, cz, 2) && Math.hypot(cx, cz) > 9; }
          if (!grows) return null;
          const a = cx + (rand() - 0.5) * 2.6, b = cz + (rand() - 0.5) * 2.6, h = 6 + rand() * 11;
          return at(a, b, 0.2, new THREE.Vector3(h * 1.4, h, h * (0.5 + rand())), euler((rand() - 0.5) * 0.4, rand() * TAU, (rand() - 0.5) * 0.4));
        };
      })(),
    }, 7),
  ];
  for (const f of fields) group.add(...f.meshes);

  // The same blades as things to climb, worked out when an ant first comes near them.
  const TUFT = 8, grass = fields[fields.length - 1], tufts = new Map<string, Stem[]>(), ROWS = 16;
  const bladeOf = (m: THREE.Matrix4): Stem => {
    const s = new THREE.Vector3().setFromMatrixScale(m), us = Array.from({ length: ROWS + 1 }, (_, i) => i / ROWS);
    return makeStem(us.map((u) => { const p = strandAt(BLADE.bend, u).applyMatrix4(m); return vec(p.x, p.y, p.z); }), norm(vec(m.elements[0], m.elements[1], m.elements[2])), us.map((u) => BLADE.width * BLADE.taper(u) * s.x), us.map((u) => BLADE.thick * BLADE.taper(u) * s.z));
  };
  const tuft = (i: number, j: number): Stem[] => {
    const key = `${i},${j}`;
    let t = tufts.get(key);
    if (!t) tufts.set(key, t = grass.pieces(i, j)[0].filter((m) => m !== null).map(bladeOf));
    return t;
  };
  const blades = (): Stem[] => {
    const all: Stem[] = [], n = Math.ceil(HALF / TUFT);
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) all.push(...tuft(i, j));
    return all;
  };
  const stems = (x: number, z: number): Stem[] => {
    const found: Stem[] = [];
    for (let j = Math.floor((z - 1) / TUFT); j <= Math.floor((z + 1) / TUFT); j++) for (let i = Math.floor((x - 1) / TUFT); i <= Math.floor((x + 1) / TUFT); i++) {
      found.push(...tuft(i, j));
    }
    return found;
  };

  let turn = 0;
  const update = (x: number, z: number, atOnce = false) => {
    terrain.follow(x, z);
    if (atOnce) { for (const f of fields) f.update(x, z, Infinity); return; }
    // A few cells per frame, one kind at a time, so that walking never stutters.
    for (let i = 0; i < fields.length; i++) if (fields[(turn + i) % fields.length].update(x, z, 3)) { turn = (turn + i + 1) % fields.length; break; }
  };
  const look = (eye: Vec3) => { fromAbove(eye.y > terrain.height(eye.x, eye.z)); };
  return { group, below, showStore, nest, terrain, solids, stems, blades, heightOf, showFood, update, look };
}
