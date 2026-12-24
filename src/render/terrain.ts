import * as THREE from 'three/webgpu';
import { attribute, Fn, ivec2, mix, normalLocal, positionGeometry, positionPrevious, positionWorld, texture, textureLoad, uniform, varying, vec2, vec3 } from 'three/tsl';
import type { Vec3 } from '../sim/vec';
import { groundMaps, groundMaterial, heightMap, LEAF_TILE, sample, SOIL_TILE, type Ground, type HeightMap } from './ground';
import { hollowed } from './hollow';
import { noise2, smoothstep } from './noise';
import { Parts } from './parts';
import type { N } from './tsl-util';

/** Finest grid spacing, quads across each ring, number of rings. Every ring is twice as coarse as the one inside it. */
const FINE = 0.04, QUADS = 224, RINGS = 6;
/** Each ring is cut into square blocks of this many quads; only blocks in view are drawn. */
const BLOCK = 28;
/** The rings move in steps that fit the coarsest grid, so no vertex ever slides over the ground. */
const SNAP = FINE * 2 ** RINGS;
/** Large shapes and the soil/litter mix are stored on a coarse grid that also covers the view beyond the border. */
const STEP = 0.5, REACH = 160, SIDE = (2 * REACH) / STEP + 1;
/** Lowest and highest ground are kept per tile of this many units. */
const TILE = 4, TILES = (2 * REACH) / TILE;

export interface Terrain extends Ground {
  /** Moves the detailed ground along with the ant. */
  follow(x: number, z: number): void;
  /** Cuts the entrance of the nest into the ground. */
  open(a: Vec3, b: Vec3, r: number): void;
  maps: Awaited<ReturnType<typeof groundMaps>>;
}

/** @param flat places (x, z, radius) kept free of hills */
export async function createTerrain(flat: [number, number, number][]): Promise<Terrain> {
  const [maps, sh, lh] = await Promise.all([groundMaps(), heightMap('/assets/textures/forest_ground_04/Displacement.jpg'), heightMap('/assets/textures/mud_forest/Displacement.jpg')]);

  const coarse = new Float32Array(SIDE * SIDE * 4);
  for (let j = 0, i4 = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, i4 += 4) {
    const x = i * STEP - REACH, z = j * STEP - REACH;
    let hills = smoothstep(9, 26, Math.hypot(x, z));
    for (const [fx, fz, r] of flat) hills *= smoothstep(r * 0.7, r * 1.4, Math.hypot(x - fx, z - fz));
    // Dense litter banks up at the border of the area and closes the view.
    const rim = smoothstep(88, 116, Math.max(Math.abs(x), Math.abs(z)));
    coarse[i4] = hollowed(x, z, (noise2(x * 0.09, z * 0.09) - 0.5) * 2.0 + (noise2(x * 0.035 + 9, z * 0.035) - 0.42) * 8 * hills + rim * (9 + 6 * noise2(x * 0.06, z * 0.06 + 40)));
    coarse[i4 + 1] = Math.max(smoothstep(0.42, 0.62, noise2(x * 0.13 + 7, z * 0.13 + 3) * 0.7 + noise2(x * 0.6, z * 0.6) * 0.3), rim);
  }
  const cell = (x: number, z: number, k: 0 | 1): number => {
    const u = Math.min(SIDE - 1.001, Math.max(0, (x + REACH) / STEP)), v = Math.min(SIDE - 1.001, Math.max(0, (z + REACH) / STEP));
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a: number, b: number) => coarse[(b * SIDE + a) * 4 + k];
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const leafiness = (x: number, z: number) => cell(x, z, 1);
  /** The nest: a low mound. The entrance is cut out by `open`. */
  const nest = (r: number) => 0.9 * Math.exp(-((r / 2.4) ** 2));
  const height = (x: number, z: number): number => {
    const k = leafiness(x, z);
    return (sample(sh, x / SOIL_TILE, -z / SOIL_TILE) - 0.5) * 1.05 * (1 - k) + (sample(lh, x / LEAF_TILE, -z / LEAF_TILE) - 0.5) * 0.9 * k + cell(x, z, 0) + nest(Math.hypot(x, z));
  };
  const normal = (x: number, z: number, e = 0.06) =>
    new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();

  // The same height once more, for the graphics card.
  const relief = (m: HeightMap) => {
    const d = new Uint8Array(m.w * m.h);
    for (let i = 0; i < d.length; i++) d[i] = m.d[i * 4];
    const t = new THREE.DataTexture(d, m.w, m.h, THREE.RedFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  const soilT = relief(sh), leafT = relief(lh), coarseT = new THREE.DataTexture(coarse, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType);
  coarseT.needsUpdate = true;
  const cellN = (p: N): N => {
    const q: N = p.add(REACH).div(STEP).clamp(0, SIDE - 1.001), i: N = q.floor(), f: N = q.sub(i), at = (dx: number, dy: number): N => (textureLoad as N)(coarseT, ivec2(i.add(vec2(dx, dy)) as N)).xy;
    return mix(mix(at(0, 0), at(1, 0), f.x), mix(at(0, 1), at(1, 1), f.x), f.y);
  };
  const half = 0.5 / 1024;
  const heightN = (p: N): N => {
    const c: N = cellN(p).toVar(), r: N = p.length();
    const soil: N = (texture(soilT, p.div(SOIL_TILE).add(half)) as N).level(0).r.sub(0.5).mul(1.05), leaf: N = (texture(leafT, p.div(LEAF_TILE).add(half)) as N).level(0).r.sub(0.5).mul(0.9);
    return mix(soil, leaf, c.y).add(c.x).add(r.div(2.4).pow(2).negate().exp().mul(0.9));
  };

  const centre = uniform(new THREE.Vector2()), seam: N = attribute('seam', 'vec3');
  const at: N = (positionGeometry as N).xz.add(centre);
  const material = groundMaterial(maps, varying(cellN(at).y));
  material.positionNode = (Fn as N)((_: N, builder: N) => {
    const p: N = at.toVar(), e: N = seam.z;
    const x0: N = heightN(p.sub(vec2(e, 0))).toVar(), x1: N = heightN(p.add(vec2(e, 0))).toVar(), z0: N = heightN(p.sub(vec2(0, e))).toVar(), z1: N = heightN(p.add(vec2(0, e))).toVar();
    // On the outer edge of a ring every second vertex sits exactly on the line its coarser neighbour draws.
    const y: N = seam.x.greaterThan(0.5).select(x0.add(x1).mul(0.5), seam.y.greaterThan(0.5).select(z0.add(z1).mul(0.5), heightN(p)));
    (normalLocal as N).assign(vec3(x0.sub(x1), e.mul(2), z0.sub(z1)).normalize());
    const where: N = vec3(p.x, y, p.y).toVar();
    if (builder.needsPreviousData()) (positionPrevious as N).assign(where);
    return where;
  })();

  const pos: number[] = [], uvs: number[] = [], seams: number[] = [], index: number[] = [], starts: number[] = [];
  /** Middle and half width of every block, relative to the centre of the rings. */
  const blocks: { x: number; z: number; half: number }[] = [];
  for (let ring = 0; ring < RINGS; ring++) {
    const s = FINE * 2 ** ring, w = QUADS + 1, base = pos.length / 3, q = QUADS / 4;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const x = (i - QUADS / 2) * s, z = (j - QUADS / 2) * s;
      pos.push(x, 0, z); uvs.push(x, -z);
      const edgeZ = j === 0 || j === QUADS, edgeX = i === 0 || i === QUADS, last = ring === RINGS - 1;
      seams.push(!last && edgeZ && i % 2 ? 1 : 0, !last && edgeX && j % 2 ? 1 : 0, s);
    }
    for (let bj = 0; bj < QUADS; bj += BLOCK) for (let bi = 0; bi < QUADS; bi += BLOCK) {
      if (ring > 0 && bi >= q && bi < 3 * q && bj >= q && bj < 3 * q) continue;
      starts.push(index.length);
      blocks.push({ x: (bi + BLOCK / 2 - QUADS / 2) * s, z: (bj + BLOCK / 2 - QUADS / 2) * s, half: (BLOCK / 2) * s });
      for (let j = bj; j < bj + BLOCK; j++) for (let i = bi; i < bi + BLOCK; i++) {
        const a = base + j * w + i, b = a + w;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  starts.push(index.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('seam', new THREE.Float32BufferAttribute(seams, 3));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  const parts = new Parts(mesh, starts, 'indices', QUADS / BLOCK);
  parts.hidden = new Uint8Array(blocks.length);
  /** Blocks that the entrance cuts through. Only they are drawn with a hole, because leaving out pixels makes the graphics card slower. */
  let cut: { parts: Parts; x: number; z: number; r: number } | undefined;

  // Lowest and highest ground per tile, with the relief of the scans (at most 0.525 either way) on top.
  const low = new Float32Array(TILES * TILES).fill(Infinity), high = new Float32Array(TILES * TILES).fill(-Infinity), PER = TILE / STEP;
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const h = coarse[(j * SIDE + i) * 4];
    // Points on a border count for the tiles on both sides.
    for (const v of new Set([Math.floor((j - 1) / PER), Math.floor(j / PER)])) for (const u of new Set([Math.floor((i - 1) / PER), Math.floor(i / PER)])) {
      if (u < 0 || v < 0 || u >= TILES || v >= TILES) continue;
      const t = v * TILES + u;
      low[t] = Math.min(low[t], h - 0.53); high[t] = Math.max(high[t], h + 0.53 + (Math.hypot(i * STEP - REACH, j * STEP - REACH) < 12 ? 0.9 : 0));
    }
  }
  const tile = (v: number) => Math.min(TILES - 1, Math.max(0, Math.floor((v + REACH) / TILE)));
  /** The vertices are moved by the graphics card, so the spheres round the blocks are moved here. */
  const bound = () => {
    const { x: cx, y: cz } = centre.value;
    blocks.forEach(({ x, z, half }, k) => {
      const mx = cx + x, mz = cz + z;
      let lo = Infinity, hi = -Infinity;
      for (let v = tile(mz - half); v <= tile(mz + half); v++) for (let u = tile(mx - half); u <= tile(mx + half); u++) { lo = Math.min(lo, low[v * TILES + u]); hi = Math.max(hi, high[v * TILES + u]); }
      parts.spheres.set([mx, (lo + hi) / 2, mz, Math.hypot(half, half, (hi - lo) / 2)], k * 4);
      if (cut) { const away = Math.max(Math.abs(cut.x - mx), Math.abs(cut.z - mz)) > half + cut.r; parts.hidden![k] = away ? 0 : 1; cut.parts.hidden![k] = away ? 1 : 0; }
    });
    cut?.parts.spheres.set(parts.spheres);
  };
  bound();
  const follow = (x: number, z: number) => {
    const { x: ox, y: oz } = centre.value;
    centre.value.set(Math.round(x / SNAP) * SNAP, Math.round(z / SNAP) * SNAP);
    if (centre.value.x !== ox || centre.value.y !== oz) bound();
  };
  const open = (a: Vec3, b: Vec3, r: number) => {
    // Leave out what lies inside the upper end of the entrance tunnel, a slanting tube from a to b.
    const p: N = positionWorld, t: N = p.y.sub(a.y).div(b.y - a.y), c: N = mix(vec2(a.x, a.z), vec2(b.x, b.z), t);
    const holed = material.clone(), rim = new THREE.Mesh(mesh.geometry, holed), reach = Math.hypot(b.x - a.x, b.z - a.z) * 1.2 + r;
    holed.maskNode = p.xz.sub(c).length().greaterThan(r).or(t.greaterThan(1.2)) as N;
    rim.castShadow = rim.receiveShadow = true;
    cut = { parts: new Parts(rim, starts, 'indices', QUADS / BLOCK), x: a.x, z: a.z, r: reach };
    cut.parts.hidden = new Uint8Array(blocks.length);
    mesh.add(rim);
    bound();
  };
  return { mesh, maps, height, normal, leafiness, follow, open };
}
