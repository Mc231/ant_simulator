import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, normalWorldGeometry, positionWorld, texture, vec3 } from 'three/tsl';
import type { FoodKind } from '../sim/config';
import { KINDS, PILE } from '../sim/store';
import type { Nest } from '../sim/nest';
import { nestShape } from '../sim/nest-mesh';
import type { groundMaps } from './ground';
import { micro } from './micro';
import { rng } from './noise';
import { simplified, type sceneryKit } from './scenery';
import { carried } from './sets';
import { reliefNormal, type N } from './tsl-util';

const UP = new THREE.Vector3(0, 1, 0);

/** Packed soil: the forest floor scan laid on from three sides, darker and damper than outside. */
function earth(maps: Awaited<ReturnType<typeof groundMaps>>): THREE.MeshStandardNodeMaterial {
  const p: N = positionWorld, n: N = (normalWorldGeometry as N).abs().pow(4), w: N = n.div(n.x.add(n.y).add(n.z));
  const three = (t: THREE.Texture, size: number): N => (texture(t, p.zy.div(size)) as N).rgb.mul(w.x).add((texture(t, p.xz.div(size)) as N).rgb.mul(w.y)).add((texture(t, p.xy.div(size)) as N).rgb.mul(w.z));
  const m = new THREE.MeshStandardNodeMaterial(), coarse: N = three(maps.sd, 9), fine: N = three(maps.sd, 2.6), light: N = fine.dot(vec3(0.3, 0.6, 0.1));
  const damp: N = (mx_noise_float(p.mul(0.35)) as N).mul(0.5).add(0.5), mic: N = micro(p, 20);
  // Layers of paler sandy and darker humus soil, wavy as roots and digging have left them.
  const bed: N = (p.y.mul(1.1).add((mx_noise_float(p.mul(0.5)) as N).mul(1.6)).sin() as N).mul(0.5).add(0.5), clay: N = (mx_noise_float(p.mul(1.7).add(9)) as N).smoothstep(0.15, 0.55);
  const grey: N = (mix(coarse, fine, 0.45) as N).dot(vec3(0.3, 0.6, 0.1));
  m.colorNode = mix(mix(coarse, fine, 0.45), vec3(grey), 0.45).mul(mix(vec3(1.9, 1.62, 1.30), vec3(0.75, 0.64, 0.54), damp)).mul(mix(float(0.75), float(1.35), bed)).mul(mix(vec3(1), vec3(1.35, 1.12, 0.86), clay)).mul(mic.r.mul(-0.5).add(1.2));
  m.normalNode = reliefNormal(light.mul(0.09).add(coarse.g.mul(0.4)).add(mic.g.mul(0.007)).add((micro(p, 4) as N).g.mul(0.10)).add((micro(p, 1.6) as N).g.mul(0.16)));
  m.roughnessNode = mix(float(0.95), float(0.62), damp);
  return m;
}

/** The labyrinth below the mound, with stones, roots and needles stuck in its walls. */
export function createNest(nest: Nest, soil: (x: number, z: number) => number, maps: Awaited<ReturnType<typeof groundMaps>>, kit: Awaited<ReturnType<typeof sceneryKit>>): { group: THREE.Group; showStore(units: readonly FoodKind[]): void } {
  const shape = nestShape(nest, soil), g = new THREE.BufferGeometry(), group = new THREE.Group();
  g.setAttribute('position', new THREE.BufferAttribute(shape.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3));
  g.setIndex(new THREE.BufferAttribute(shape.index, 1));
  const walls = new THREE.Mesh(g, earth(maps));
  walls.castShadow = walls.receiveShadow = true;
  group.add(walls);

  const rand = rng(77), count = shape.position.length / 3, spot = () => {
    for (;;) {
      const i = Math.floor(rand() * count), p = new THREE.Vector3().fromArray(shape.position, i * 3);
      if (p.y < nest.y0 - 1) return { p, n: new THREE.Vector3().fromArray(shape.normal, i * 3) };
    }
  };
  const strew = (geometry: THREE.BufferGeometry, material: THREE.Material, amount: number, place: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Matrix4 | null) => {
    const list: THREE.Matrix4[] = [];
    for (let i = 0; i < amount; i++) { const s = spot(), m = place(s.p, s.n); if (m) list.push(m); }
    const im = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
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
  const heaps = KINDS.map((k) => { const { geometry, material } = carried(k), im = new THREE.InstancedMesh(geometry, material, PILE); im.count = 0; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im); return im; });
  let shown = '';
  const showStore = (units: readonly FoodKind[]) => {
    const now = units.join();
    if (now === shown) return;
    shown = now;
    for (const im of heaps) im.count = 0;
    units.forEach((u, i) => { const im = heaps[KINDS.indexOf(u)]; im.setMatrixAt(im.count++, places[i]); });
    for (const im of heaps) im.instanceMatrix.needsUpdate = true;
  };
  return { group, showStore };
}
