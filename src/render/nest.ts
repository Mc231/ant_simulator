import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, normalWorldGeometry, positionWorld, texture, vec3 } from 'three/tsl';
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
import { reliefNormal, type N } from './tsl-util';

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

/** Tells whether something that fills a ball would lie where somebody of the nest lives. */
function homes(nest: Nest): (centre: THREE.Vector3, radius: number) => boolean {
  const spots = [{ at: nest.floor('Q', 0, 0), clear: ORSA }, { at: nest.floor('N', 0, 0), clear: TILLY }, ...new Brood(nest, new Store()).places.map((at) => ({ at, clear: YOUNG }))];
  return (c, r) => spots.some(({ at, clear }) => Math.abs(c.y - at.y) < SWEPT && Math.hypot(c.x - at.x, c.z - at.z) - r < clear[r > SMALL ? 1 : 0]);
}

/** Packed soil: the forest floor scan laid on from three sides, darker and damper than outside. @param fresh where it has just been dug: darker still, moist, full of crumbs and the marks of mandibles */
function earth(maps: Awaited<ReturnType<typeof groundMaps>>, fresh?: N): THREE.MeshStandardNodeMaterial {
  const p: N = positionWorld, n: N = (normalWorldGeometry as N).abs().pow(4), w: N = n.div(n.x.add(n.y).add(n.z));
  const three = (t: THREE.Texture, size: number): N => (texture(t, p.zy.div(size)) as N).rgb.mul(w.x).add((texture(t, p.xz.div(size)) as N).rgb.mul(w.y)).add((texture(t, p.xy.div(size)) as N).rgb.mul(w.z));
  const m = new THREE.MeshStandardNodeMaterial(), coarse: N = three(maps.sd, 9), fine: N = three(maps.sd, 2.6), light: N = fine.dot(vec3(0.3, 0.6, 0.1));
  const damp: N = (mx_noise_float(p.mul(0.35)) as N).mul(0.5).add(0.5), mic: N = micro(p, 20);
  // Layers of paler sandy and darker humus soil, wavy as roots and digging have left them.
  const bed: N = (p.y.mul(1.1).add((mx_noise_float(p.mul(0.5)) as N).mul(1.6)).sin() as N).mul(0.5).add(0.5), clay: N = (mx_noise_float(p.mul(1.7).add(9)) as N).smoothstep(0.15, 0.55);
  const grey: N = (mix(coarse, fine, 0.45) as N).dot(vec3(0.3, 0.6, 0.1));
  m.colorNode = mix(mix(coarse, fine, 0.45), vec3(grey), 0.45).mul(mix(vec3(1.9, 1.62, 1.30), vec3(0.75, 0.64, 0.54), damp)).mul(mix(float(0.75), float(1.35), bed)).mul(mix(vec3(1), vec3(1.35, 1.12, 0.86), clay)).mul(mic.r.mul(-0.5).add(1.2));
  const relief: N = light.mul(0.09).add(coarse.g.mul(0.4)).add(mic.g.mul(0.007)).add((micro(p, 4) as N).g.mul(0.10)).add((micro(p, 1.6) as N).g.mul(0.16));
  m.normalNode = reliefNormal(relief); m.roughnessNode = mix(float(0.95), float(0.62), damp);
  if (fresh) {
    // Bites are hollows side by side with ridges between them; round crumbs of three sizes cling to everything.
    const f: N = (fresh as N).toVar(), q: N = p.add((mx_noise_float(p.mul(1.1)) as N).mul(0.35)), bites: N = (micro(q, 2.3) as N).r.pow(1.5).toVar();
    const dome = (cells: number): N => (micro(q.add(cells), cells) as N).r.oneMinus().clamp(0, 1).pow(1.4), big: N = dome(7).toVar(), small: N = dome(16).toVar(), dust: N = dome(38).toVar(), dry: N = (micro(p, 2.6) as N).g.toVar();
    const soil: N = mix(vec3(0.062, 0.038, 0.022), vec3(0.215, 0.140, 0.082), big.mul(0.45).add(small.mul(0.40)).add(dust.mul(0.25)).mul(dry.mul(0.9).add(0.45)).clamp(0, 1)).mul(bites.mul(0.55).add(0.62));
    m.colorNode = mix(m.colorNode as N, soil.mul(1.25), f.mul(0.88));
    m.normalNode = reliefNormal(relief.mul(f.mul(-0.7).add(1)).add(bites.mul(0.20).add(big.mul(0.055)).add(small.mul(0.034)).add(dust.mul(0.012)).mul(f)));
    m.roughnessNode = mix(m.roughnessNode as N, float(0.92), f);
  }
  return m;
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
  const lived = homes(nest), dug = createDug(nest, soil, earth(maps, freshness(nest)), kit, lived);
  group.add(dug.group);
  const parts: Parts[] = [carve(walls, 2)], ball = new THREE.Vector3();

  const rand = rng(77), count = shape.position.length / 3, spot = () => {
    for (;;) {
      const i = Math.floor(rand() * count), p = new THREE.Vector3().fromArray(shape.position, i * 3);
      if (p.y < nest.y0 - 1) return { p, n: new THREE.Vector3().fromArray(shape.normal, i * 3) };
    }
  };
  const strew = (geometry: THREE.BufferGeometry, material: THREE.Material, amount: number, place: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Matrix4 | null) => {
    const list: THREE.Matrix4[] = [];
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    for (let i = 0; i < amount; i++) { const s = spot(), m = place(s.p, s.n); if (m && !lived(ball.copy(center).applyMatrix4(m), radius * m.getMaxScaleOnAxis())) list.push(m); }
    const im = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    parts.push(split(im, 2));
    group.add(im);
  };
  const turn = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
  strew(simplified(kit.st.geometry, 110), kit.crumbMat.clone(), 9000, (p, n) => { const s = 0.12 + 0.6 * rand() ** 4; return new THREE.Matrix4().compose(p.addScaledVector(n, 0.004 * s), turn(), new THREE.Vector3(s, s * (0.8 + rand() * 0.7), s)); });
  strew(simplified(kit.st.geometry, 350), kit.chipMat.clone(), 1500, (p, n) => { const s = 0.8 + 4.2 * rand() ** 3; return new THREE.Matrix4().compose(p.addScaledVector(n, -0.004 * s), turn(), new THREE.Vector3(s, s, s)); });
  // Pine needles pressed into the walls, nearly flat against them.
  strew(kit.needle, kit.needleMat.clone(), 900, (p, n) => {
    const side = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(n).normalize(), L = 0.5 + rand() * 1.1;
    const far = p.clone().addScaledVector(side, L), d = nest.distance(far);
    // Leave out what would stand free across a bend.
    if (d < -0.12 || d > 0.25) return null;
    return new THREE.Matrix4().compose(p.addScaledVector(n, 0.012), new THREE.Quaternion().setFromUnitVectors(UP, side), new THREE.Vector3(1.1, L, 1.1));
  });
  // Thin roots that hang from the roof.
  const root = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 });
  root.colorNode = mix(vec3(0.16, 0.10, 0.06), vec3(0.34, 0.25, 0.16), (micro((positionWorld as N).mul(vec3(1, 0.3, 1)), 12) as N).g);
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
