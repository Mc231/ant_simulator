import * as THREE from 'three/webgpu';
import { attribute, float, mix, normalMap, positionWorld, texture, vec2, vec3 } from 'three/tsl';
import { micro } from './micro';
import { noise2, smoothstep } from './noise';
import { closeGrain, grained } from './soil';
import { loadTexture, reliefNormal, type N } from './tsl-util';

/** The scans cover 2-3 m; they are shrunk so that their pebbles become soil crumbs at ant scale. */
export const SOIL_TILE = 22;
export const LEAF_TILE = 26;
const HALF = 90;

export interface HeightMap { w: number; h: number; d: Uint8ClampedArray }

export async function heightMap(url: string): Promise<HeightMap> {
  const img = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: 1024, resizeHeight: 1024 });
  const c = new OffscreenCanvas(1024, 1024).getContext('2d', { willReadFrequently: true })!;
  c.drawImage(img, 0, 0);
  return { w: 1024, h: 1024, d: c.getImageData(0, 0, 1024, 1024).data };
}

export function sample(m: HeightMap, u: number, v: number): number {
  const x = (u - Math.floor(u)) * m.w, y = (1 - (v - Math.floor(v))) * m.h;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const at = (i: number, j: number) => m.d[(((j + m.h) % m.h) * m.w + (i % m.w)) * 4] / 255;
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

export interface Surface { height(x: number, z: number): number; normal(x: number, z: number, e?: number): THREE.Vector3 }
export interface Ground extends Surface { mesh: THREE.Mesh; leafiness(x: number, z: number): number }

type GroundMaps = Record<'sd' | 'sn' | 'sa' | 'ld' | 'ln' | 'la', THREE.Texture>;

export async function groundMaps(): Promise<GroundMaps> {
  const dir = (id: string, map: string) => `/assets/textures/${id}/${map}.jpg`;
  const [sd, sn, sa, ld, ln, la] = await Promise.all([
    loadTexture(dir('forest_ground_04', 'Diffuse'), true), loadTexture(dir('forest_ground_04', 'nor_gl')), loadTexture(dir('forest_ground_04', 'arm')),
    loadTexture(dir('mud_forest', 'Diffuse'), true), loadTexture(dir('mud_forest', 'nor_gl')), loadTexture(dir('mud_forest', 'arm')),
  ]);
  return { sd, sn, sa, ld, ln, la };
}

/** Soil and leaf litter, blended by `k` (0 soil, 1 litter), with grain finer than the scans. */
export function groundMaterial({ sd, sn, sa, ld, ln, la }: GroundMaps, k: N): THREE.MeshStandardNodeMaterial {
  const p: N = vec2((positionWorld as N).x, (positionWorld as N).z.negate());
  const uvS = p.div(SOIL_TILE), uvL = p.div(LEAF_TILE);
  // A second, much finer copy of the soil scan supplies grain when the lens is a few centimetres away.
  const uvF = vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))).div(3.1);
  const fine: N = texture(sd, uvF), armS: N = texture(sa, uvS), armL: N = texture(la, uvL);
  const grain = fine.rgb.dot(vec3(0.3, 0.6, 0.1)).div(0.09).clamp(0.35, 2.0);
  const albedo: N = mix((texture(sd, uvS) as N).rgb.mul(0.85), (texture(ld, uvL) as N).rgb.mul(1.25), k);
  const mic: N = micro(positionWorld, 22);
  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = albedo.mul(mix(float(1), grain, 0.55)).mul(mic.r.mul(-0.55).add(1.22));
  const nm: N = mix((texture(sn, uvS) as N).rgb, (texture(ln, uvL) as N).rgb, k);
  const nf: N = (texture(sn, uvF) as N).rgb;
  m.normalNode = normalMap(vec3(nm.xy.add(nf.xy.sub(0.5).mul(0.9)), nm.z), vec2(1.1, 1.1)) as N;
  // Grains of 0.2-0.6 mm, finer than any scan.
  const grains: N = mic.r.oneMinus().mul(0.010).add(mic.b.mul(0.007)).add(mic.g.mul(0.018));
  const close: N = closeGrain(positionWorld);
  m.colorNode = (m.colorNode as N).mul(close.w);
  m.normalNode = grained(reliefNormal(grains, m.normalNode as N), close);
  const arm: N = mix(armS, armL, k);
  m.aoNode = arm.r;
  m.roughnessNode = arm.g.mul(0.95).clamp(0.45, 1);
  m.metalnessNode = float(0);
  return m;
}

/** @param nest centre of the nest entrance: a low mound with a shaft in the middle */
export async function createGround(nest?: [number, number]): Promise<Ground> {
  const [{ sd, sn, sa, ld, ln, la }, sh, lh] = await Promise.all([groundMaps(), heightMap('/assets/textures/forest_ground_04/Displacement.jpg'), heightMap('/assets/textures/mud_forest/Displacement.jpg')]);

  const leafiness = (x: number, z: number) =>
    smoothstep(0.42, 0.62, noise2(x * 0.13 + 7, z * 0.13 + 3) * 0.7 + noise2(x * 0.6, z * 0.6) * 0.3);
  const height = (x: number, z: number): number => {
    const k = leafiness(x, z);
    const soil = (sample(sh, x / SOIL_TILE, -z / SOIL_TILE) - 0.5) * 1.05;
    const leaf = (sample(lh, x / LEAF_TILE, -z / LEAF_TILE) - 0.5) * 0.9;
    const far = smoothstep(14, 70, Math.hypot(x, z));
    const swell = (noise2(x * 0.09, z * 0.09) - 0.5) * 2.2 + (noise2(x * 0.03 + 9, z * 0.03) - 0.4) * 16 * far;
    let mound = 0;
    if (nest) { const r = Math.hypot(x - nest[0], z - nest[1]); mound = 0.9 * Math.exp(-((r / 2.4) ** 2)) - 3.2 * smoothstep(0.62, 0.30, r); }
    return soil * (1 - k) + leaf * k + swell + mound;
  };
  const normal = (x: number, z: number, e = 0.06) =>
    new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();

  // Vertices are packed tightly near the centre and spread out towards the edge.
  const n = 560, pos = new Float32Array((n + 1) ** 2 * 3), nor = new Float32Array((n + 1) ** 2 * 3), blend = new Float32Array((n + 1) ** 2);
  const warp = (i: number) => { const u = (i / n) * 2 - 1; return HALF * (0.13 * u + 0.87 * Math.sign(u) * Math.abs(u) ** 3.2); };
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) {
    const x = warp(i), z = warp(j);
    pos.set([x, height(x, z), z], k * 3);
    blend[k] = leafiness(x, z);
  }
  const index = new Uint32Array(n * n * 6);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + n + 1;
    index.set([a, b, a + 1, b, b + 1, a + 1], k); k += 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('blend', new THREE.BufferAttribute(blend, 1));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: (n + 1) ** 2 * 2 }, (_, i) => pos[(i >> 1) * 3 + (i & 1) * 2] * (i & 1 ? -1 : 1)), 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();

  const m = groundMaterial({ sd, sn, sa, ld, ln, la }, attribute('blend', 'float'));
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = mesh.castShadow = true;
  return { mesh, height, normal, leafiness };
}
