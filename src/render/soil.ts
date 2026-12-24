import * as THREE from 'three/webgpu';
import { cameraViewMatrix, float, mix, normalMap, normalWorldGeometry, positionViewDirection, positionWorld, smoothstep, texture, texture3D, vec3, vec4 } from 'three/tsl';
import type { groundMaps } from './ground';
import { micro } from './micro';
import { rng } from './noise';
import type { N } from './tsl-util';

const SIZE = 64, CELLS = 9, STEEP = 1.6;

/**
 * Tiling 3D texture of crumbs that lie against each other. RGB: how steeply the surface rises along x, y and z, A: its height.
 * The slope comes from the texture and not from the difference between neighbouring pixels. That difference is the same for two by two pixels, so that
 * fine soil broke up into dashes and specks that crawled with every step.
 */
function build(): THREE.Data3DTexture {
  const rand = rng(23), ball = Float32Array.from({ length: CELLS ** 3 * 4 }, () => rand()), h = new Float32Array(SIZE ** 3), step = CELLS / SIZE, near = [-1, 0, 1];
  for (let z = 0, k = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k++) {
    const px = x * step, py = y * step, pz = z * step, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let first = 9, second = 9, size = 0;
    for (const i of near) for (const j of near) for (const l of near) {
      const o = ((((cz + l + CELLS) % CELLS) * CELLS + ((cy + j + CELLS) % CELLS)) * CELLS + ((cx + i + CELLS) % CELLS)) * 4;
      const far = Math.hypot(cx + i + ball[o] - px, cy + j + ball[o + 1] - py, cz + l + ball[o + 2] - pz);
      if (far < first) { second = first; first = far; size = 0.45 + 0.55 * ball[o + 3]; } else if (far < second) second = far;
    }
    // Round on top and steep at the edge, where it meets the next crumb.
    const t = Math.min(1, (second - first) / 0.75);
    h[k] = size * Math.sqrt(t * (2 - t));
  }
  const at = (x: number, y: number, z: number) => h[(((z + SIZE) % SIZE) * SIZE + ((y + SIZE) % SIZE)) * SIZE + ((x + SIZE) % SIZE)], d = new Uint8Array(SIZE ** 3 * 4);
  const pack = (v: number) => Math.round(Math.min(1, Math.max(0, v / (2 * step) / STEEP / 2 + 0.5)) * 255);
  for (let z = 0, k = 0; z < SIZE; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, k += 4) {
    d[k] = pack(at(x + 1, y, z) - at(x - 1, y, z)); d[k + 1] = pack(at(x, y + 1, z) - at(x, y - 1, z)); d[k + 2] = pack(at(x, y, z + 1) - at(x, y, z - 1)); d[k + 3] = at(x, y, z) * 255;
  }
  const t = new THREE.Data3DTexture(d, SIZE, SIZE, SIZE);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
let shared: THREE.Data3DTexture | undefined;

/** Middle height of the crumbs: what is left of them where they are smaller than a pixel. */
const MEAN = 0.5;

/** Crumbs, so many to the unit. They sink into the plain wall before they get as small as a pixel. @param wide size of a pixel on the wall @returns slope in xyz, height in w */
function crumbs(p: N, cells: number, wide: N): N {
  shared ??= build();
  const t: N = texture3D(shared, p.mul(cells / CELLS)), there: N = smoothstep(0.85, 0.22, wide.mul(cells));
  return vec4(t.xyz.sub(0.5).mul(2 * STEEP).mul(there), mix(float(MEAN), t.w, there));
}

/**
 * A normal in view space that never turns away from the eye. In the nest the only lamp is at the ant's head, so what is turned away from it would be
 * black, which no soil is: light goes from crumb to crumb.
 */
function lifted(n: N): N {
  const eye: N = positionViewDirection, faces: N = n.dot(eye), least = 0.16, kept: N = smoothstep(-0.5, 0.5, faces).mul(0.5 - least).add(least).max(faces);
  return n.add(eye.mul(kept.sub(faces))).normalize();
}

/** Packed, moist soil: the scan of the forest floor laid on from three sides, darker than outside, and crumbs of three sizes. @param fresh where it has just been dug: darker still, moist, looser, with the marks of mandibles */
export function earth(maps: Awaited<ReturnType<typeof groundMaps>>, fresh?: N): THREE.MeshStandardNodeMaterial {
  const p: N = positionWorld, n: N = (normalWorldGeometry as N).normalize().toVar(), k: N = n.abs().pow(8), w: N = k.div(k.x.add(k.y).add(k.z)).toVar(), m = new THREE.MeshStandardNodeMaterial(), f: N = fresh ? fresh.toVar() : float(0);
  const three = (t: THREE.Texture, size: number): N => (texture(t, p.zy.div(size)) as N).rgb.mul(w.x).add((texture(t, p.xz.div(size)) as N).rgb.mul(w.y)).add((texture(t, p.xy.div(size)) as N).rgb.mul(w.z));
  const wide: N = p.dFdx().length().max(p.dFdy().length()).toVar(), broad: N = micro(p, 1.1).toVar(), mid: N = micro(p.add(3.7), 3.3).toVar();

  // Three layers of crumbs, each turned another way, and in fresh soil the hollows that mandibles have left.
  const ragged: N = p.add(mid.rgb.sub(0.5).mul(0.07)).add((micro(p, 13) as N).rgb.sub(0.5).mul(0.035)).toVar();
  const big: N = crumbs(ragged, 4.2, wide).toVar(), small: N = crumbs(ragged.zxy, 11, wide).toVar(), dust: N = crumbs(ragged.yzx, 29, wide).toVar();
  // Packed by many feet in some places, loose in others.
  const loose: N = mix(smoothstep(0.35, 0.68, mid.g.mul(0.6).add(broad.g.mul(0.4))) as N, float(0.55), f).toVar();
  let slope: N = big.xyz.mul(loose.mul(0.40).add(0.12)).add(small.yzx.mul(loose.mul(0.34).add(0.20))).add(dust.zxy.mul(0.36));
  if (fresh) slope = slope.sub((crumbs(p.add(broad.b.mul(0.2)), 1.7, wide) as N).xyz.mul(f).mul(0.30));

  // The scan's own relief: the texture holds its slope along the two sides of each projection.
  const size = 5.2, bump = (uv: N): N => (texture(maps.sn, uv.div(size)) as N).xy.sub(0.5).mul(0.9);
  const bx: N = bump(p.zy), by: N = bump(p.xz), bz: N = bump(p.xy);
  slope = slope.sub(vec3(by.x.mul(w.y).add(bz.x.mul(w.z)), bx.y.mul(w.x).add(bz.y.mul(w.z)), bx.x.mul(w.x).add(by.y.mul(w.y))));
  const bent: N = n.sub(slope.sub(n.mul(slope.dot(n)))).normalize();
  m.normalNode = lifted((cameraViewMatrix as N).mul(vec4(bent, 0)).xyz.normalize());

  const coarse: N = three(maps.sd, 11), fine: N = three(maps.sd, size), scan: N = mix(coarse, fine, 0.6), grey: N = scan.dot(vec3(0.3, 0.6, 0.1));
  // Layers of paler sandy and darker humus soil, wavy as roots and digging have left them.
  const bed: N = (p.y.mul(1.1).add(broad.g.mul(4)).sin() as N).mul(0.5).add(0.5), damp: N = smoothstep(0.3, 0.7, broad.b.mul(0.4).add(mid.g.mul(0.6))).toVar();
  const tone: N = mix(vec3(1.10, 0.88, 0.68), vec3(0.66, 0.51, 0.40), damp.mul(0.6).add(bed.mul(0.4)));
  // Little light reaches the ground between crumbs, but never none.
  const depth = (c: N, dark: N | number): N => mix(float(dark), float(1.12), smoothstep(0.05, 0.60, c.w)), shade: N = depth(big, loose.mul(-0.32).add(0.90).add(f.mul(0.16))).mul(depth(small, loose.mul(-0.35).add(0.80))).mul(depth(dust, f.mul(-0.18).add(0.58))).mul(1.12);
  m.colorNode = mix(mix(scan, vec3(grey), 0.35).mul(tone), mix(scan, vec3(grey), 0.25).mul(vec3(0.72, 0.50, 0.35)), f).mul(shade);
  // Moist soil shines a little where it is pressed smooth.
  m.roughnessNode = mix(float(0.94), float(0.66), damp.mul(loose.oneMinus().mul(0.7).add(0.3)));
  return m;
}

/** The same stone or crumb as above ground, but as it lies in the nest: soil clings to it, more on some sides than on others. */
export function soiled(of: THREE.Material): THREE.MeshStandardNodeMaterial {
  const m = of.clone() as THREE.MeshStandardNodeMaterial, p: N = positionWorld, stone: N = m.colorNode, mud: N = smoothstep(0.42, 0.60, (micro(p, 9) as N).g.mul(0.7).add((micro(p, 34) as N).b.mul(0.3)));
  m.colorNode = mix(stone.mul(vec3(0.62, 0.53, 0.44)), vec3(0.078, 0.050, 0.032).mul((micro(p, 60) as N).g.mul(0.9).add(0.55)), mud.mul(0.85));
  m.normalNode = lifted(m.normalNode ?? normalMap(texture(m.normalMap!)));
  return m;
}
