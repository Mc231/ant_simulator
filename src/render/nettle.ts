import * as THREE from 'three/webgpu';
import { mix, positionLocal, vec3 } from 'three/tsl';
import type { Session } from '../game/session';
import { LOST } from '../sim/companion';
import { Gait, type Frame, type Plant } from '../sim/gait';
import { add, cross, dot, flatten, len, lerp, norm, sub, vec, type Vec3 } from '../sim/vec';
import { createAnt } from './ant';
import { isEye, isHair, meshes, triangles } from './characters';
import { micro } from './micro';
import { noise2, rng } from './noise';
import { worn } from './old-bark';
import { simplified } from './scenery';
import { carried } from './sets';
import { reliefNormal, type N } from './tsl-util';

/** The worker's model (tools/blender/ant.py), larger and in another skin: red, a broad head, thick jaws, old wounds. */
const SCALE = 0.114, TRIANGLES = 32000, HEAD = [1.22, 1.00, 1.02] as const, JAW = [1.55, 2.0, 1.5] as const, GAPE = 0.34;
const SCARS = { gaster: [[0.55, 0.50, 0.05, 1.75, 0.075], [0.80, 0.95, 0.35, 2.15, 0.055]], mesosoma: [[-0.36, -0.80, 0.18, 0.05, 0.05]], skull: [[-0.42, -0.95, 0.06, -0.15, 0.05]] } as const;
const BRISTLES = /^(mesosoma|gaster|skull|petiole)_hair/;
/** How far off she is drawn, and how long a bite of hers takes. */
const SEEN = 50, SNAP = 0.3;
/** The camera behind the player can pass right through her, as at the entrance: then she is left out. Never in first person, where she would flicker. */
const INTO = 0.5;
/** Seconds between two tries to pull her leg free. */
const PULLS = 5.2;

/** Red shell, nearly black towards its end. */
const red = (scars: readonly (readonly number[])[] = [], dark = 0) => worn(scars, { hide: (col, broad) => mix(col.rgb.mul(vec3(1.05, 0.34, 0.20)).add(vec3(0.030, 0.003, 0.001)), vec3(0.020, 0.005, 0.004), broad.g.mul(0.5).add(dark).clamp(0, 1)), healed: vec3(0.30, 0.150, 0.095), dust: 0.34, rough: 0.42 });

export interface NettleView {
  /** The ant alone, for the light of the nest, and the place where she was stuck. */
  root: THREE.Group; place: THREE.Group;
  /** @param alpha share of the way between the last two ticks @param eye where the picture is taken from @param below whether that is in the nest @param behind whether the camera follows the player from outside */
  draw(dt: number, alpha: number, time: number, eye: Vec3, below: boolean, warming: boolean, behind: boolean): void;
}

/** A flat chip of stone, uneven and split at its edges. */
function chipOf(): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(1, 12), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const cut = Math.min(1.05 / Math.max(0.2, Math.abs(v.x * 0.8 + v.z * 0.6)), 0.95 / Math.max(0.2, Math.abs(v.z * 0.9 - v.x * 0.35)), 1.25), rough = 1 + 0.10 * noise2(v.x * 2.3 + 7, v.z * 2.3 + v.y * 1.7) + 0.035 * noise2(v.x * 9, v.z * 9 + v.y * 7);
    v.multiplyScalar(cut * rough); v.y = Math.max(-0.42, Math.min(0.40 + 0.12 * v.x + 0.13 * noise2(v.x * 3 + 3, v.z * 3), v.y));
    p.setXYZ(i, v.x * 0.34, v.y * 0.30, v.z * 0.25);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardNodeMaterial(), q: N = positionLocal, fine: N = micro(q, 40), broad: N = micro(q, 5), grain: N = micro(q, 15);
  m.colorNode = mix(vec3(0.085, 0.075, 0.062), vec3(0.235, 0.215, 0.180), broad.g.mul(0.6).add(grain.g.mul(0.4))).mul(fine.r.mul(0.35).add(0.78));
  m.normalNode = reliefNormal(broad.g.mul(0.030).add(grain.g.mul(0.012)).add(fine.r.mul(0.0022))); m.roughness = 0.88;
  return new THREE.Mesh(g, m);
}

/** What tells of her fight: the chip on her leg, and the soil that she has scraped up round herself. */
function placeOf(ground: (x: number, z: number) => number, foot: Vec3): THREE.Group {
  const group = new THREE.Group(), chip = chipOf(), r = rng(41), clod = carried('soil'), COUNT = 34, crumbs = new THREE.InstancedMesh(simplified(clod.geometry, 160), clod.material, COUNT), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  chip.position.set(foot.x + 0.13, foot.y + 0.060, foot.z + 0.13); chip.rotation.set(0.10, 0.75, -0.26);
  for (let i = 0; i < COUNT; i++) {
    // A low bank on three sides, open towards where she looks.
    const a = 0.2 + r() * 3.9, d = 0.62 + r() * 0.42, x = LOST.x + d * Math.cos(a), z = LOST.z + d * Math.sin(a), s = 0.35 + r() * r() * 1.0;
    crumbs.setMatrixAt(i, m.compose(new THREE.Vector3(x, ground(x, z) + 0.02 * s, z), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), new THREE.Vector3(s, s, s)));
  }
  crumbs.computeBoundingSphere();
  for (const o of [chip, crumbs]) { o.castShadow = o.receiveShadow = true; group.add(o); }
  return group;
}

/** Nettle, the fighter, as the rules move her. @param plant finds the ground for her feet @param soil height of the ground */
export async function createNettle(plant: Plant, soil: (x: number, z: number) => number, game: () => Session): Promise<NettleView> {
  const ant = await createAnt({ height: () => 0, normal: () => new THREE.Vector3(0, 1, 0) }, undefined, { file: '/ant.glb', scale: SCALE, stance: 1.55 }), all = meshes(ant.root), sum = all.filter((m) => !isHair(m)).reduce((n, m) => n + triangles(m), 0);
  const limb = red(), own: Record<string, THREE.Material> = { gaster: red(SCARS.gaster, 0.62), mesosoma: red(SCARS.mesosoma), skull: red(SCARS.skull), mandible: red([], 0.5) }, hair = new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(0.42, 0.20, 0.09), roughness: 0.55 });
  for (const m of all) {
    if (isHair(m)) { if (!BRISTLES.test(m.name)) { m.removeFromParent(); continue; } m.material = hair; m.castShadow = false; continue; }
    const want = Math.max(300, Math.round((triangles(m) / sum) * TRIANGLES));
    if (triangles(m) > want) m.geometry = simplified(m.geometry, want);
    const name = `${m.name} ${m.parent?.name ?? ''}`;
    if (!isEye(m)) m.material = own[Object.keys(own).find((k) => name.includes(k)) ?? ''] ?? limb;
  }
  const part = (n: string) => ant.root.getObjectByName(n)!, head = part('head');
  ant.root.name = 'nettle';
  head.scale.set(...HEAD);
  for (const [s, k] of [['L', 1], ['R', -1]] as const) { const jaw = part(`mandible_${s}`); jaw.scale.set(...JAW); jaw.rotateY(k * GAPE); jaw.rotateX(0.10); jaw.position.z -= 0.10; }

  const frame: Frame = { position: vec(0, 0, 0), up: vec(0, 1, 0), heading: vec(0, 0, -1), speed: 0 }, base = (): Frame => ({ position: game().nettle.who.position, up: game().nettle.who.up, heading: game().nettle.who.heading, speed: 0 });
  // Where no sun shines she needs no shadow.
  const casts = all.filter((m) => m.castShadow && m.parent), shade = (on: boolean) => { if (casts[0].castShadow !== on) for (const m of casts) m.castShadow = on; };
  let gait = new Gait(ant.home, base(), plant), who = game().nettle, shown = false, snap = 1, low = 0, struck = 0, turned = 0;
  /** Where her leg is held: behind her on the right. */
  const caught = (() => { const h = norm(vec(-0.6, 0, -0.8)), right = cross(h, vec(0, 1, 0)), p = add(add(vec(LOST.x, 0, LOST.z), h, -0.34), right, 0.42); return vec(p.x, soil(p.x, p.z), p.z); })();
  const place = placeOf(soil, caught);

  const draw: NettleView['draw'] = (dt, alpha, time, eye, below, warming, behind) => {
    const run = game(), n = run.nettle, mix2 = (a: Vec3, b: Vec3) => norm(lerp(a, b, alpha)), stuck = n.errand === 'stuck';
    place.visible = warming || (!below && Math.hypot(eye.x - LOST.x, eye.z - LOST.z) < 60);
    const at = lerp(n.before.position, n.who.position, alpha), away = len(sub(at, eye)), was = shown;
    ant.root.visible = shown = warming || (!n.away && away < SEEN && !(behind && away < INTO) && (n.inside === below || away < 9));
    if (!shown) return;
    shade(!below || warming);
    if (!was || who !== n || n.leapt) { gait = new Gait(ant.home, base(), plant); who = n; turned = 0; }
    const lame = n.errand === 'limping' || n.errand === 'down', up = mix2(n.before.up, n.who.up), heading = norm(flatten(mix2(n.before.heading, n.who.heading), up)), side = cross(heading, up);
    Object.assign(frame, { position: at, up, heading, speed: n.who.speed });
    gait.update(dt, frame, false);
    const feet = { ...gait.feet };
    if (n.struck < struck) snap = 0;
    struck = n.struck; snap = Math.min(1, snap + dt / SNAP);

    // Whom she looks at: her enemy, or whoever speaks with her.
    const guard = stuck ? run.enemy.guard : null, foe = n.foe ?? (guard?.open ? guard : null), looks = foe ? foe.position : run.dialogue.box?.person.who === 'nettle' || stuck || n.errand === 'home' ? run.body.position : undefined, near = looks && len(sub(looks, at)) < 5 ? looks : undefined;
    let want = 0;
    if (near) { const d = sub(near, at); want = Math.max(-0.85, Math.min(0.85, Math.atan2(dot(d, side), dot(d, heading)))); }
    turned += (want - turned) * (1 - Math.exp(-dt / 0.22));

    let place2 = at, tilt = up;
    low += ((stuck ? 1 : 0) - low) * (dt ? Math.min(1, dt * 1.5) : 0);
    if (stuck) low = 1;
    if (low > 0.01) {
      // Low on one side; every few seconds she pulls at the leg with all she has.
      const t = (time % PULLS) / 1.3, pull = stuck && t < 1 ? Math.sin(t * Math.PI) * (0.7 + 0.3 * Math.sin(time * 34)) : 0;
      place2 = add(add(place2, up, -0.050 * low + 0.020 * pull), heading, 0.055 * pull);
      tilt = norm(add(up, side, (0.20 - 0.06 * pull) * low));
      if (stuck) feet.HR = caught;
    }
    if (lame) {
      // The leg that was stuck is carried, and she drops on to the other side with every step.
      const step = Math.sin(gait.phase * 2 * Math.PI), go = Math.min(1, n.who.speed / 2);
      feet.HR = add(add(add(at, heading, ant.home.HR.z * 0.86), side, ant.home.HR.x * 0.80), up, -0.035 + 0.025 * step * go);
      place2 = add(place2, up, -0.014 + 0.017 * step * go); tilt = norm(add(up, side, 0.09 + 0.06 * step * go));
    }
    if (snap < 1) place2 = add(place2, heading, 0.10 * Math.sin(Math.PI * snap));
    const drawn = { ...frame, position: place2, up: tilt, heading: norm(flatten(heading, tilt)) };
    ant.drive({ time: time * 1.15 + 3, frame: drawn, feet, feel: near, bite: snap < 0.7 || (!!foe && len(sub(foe.position, at)) < 1.4) });
    head.rotateY(-turned);
    if (n.errand === 'down') head.rotateX(-0.12);
  };
  return { root: ant.root, place, draw };
}

