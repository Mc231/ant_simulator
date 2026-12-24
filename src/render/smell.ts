import * as THREE from 'three/webgpu';
import { Fn, getViewPosition, If, interleavedGradientNoise, Loop, mix, screenCoordinate, screenUV, smoothstep, texture, uniform, vec3, vec4 } from 'three/tsl';
import { cellCentre, GRID, HALF } from '../sim/config';
import type { Session } from '../game/session';
import type { Nest } from '../sim/nest';
import type { Vec3 } from '../sim/vec';
import { createGuide, LEAST } from './guide';
import { micro } from './micro';
import type { N } from './tsl-util';

/** The mist is so thick over the ground, and is looked through up to this distance; farther away only the ground glows. */
const THICK = 0.34, NEAR = 0.7, FAR = 14, STEPS = 10;
/** Waves in it run from the nest to the food: their length and speed in cm. */
const WAVE = 7, SPEED = 5;

export interface Smell {
  /** What shines now, 0 to 1: the grey picture of whoever smells, the line and the signs in the nest, the trails above it. */
  readonly shown: { grey: number; line: number; signs: number; trails: number };
  /** The line is left out, to see or measure the difference. */
  lineless: boolean;
  /** Once per picture. @param on how strongly the player smells, 0 to 1 @param line how strongly the line in the nest shows @param cells the scent now @param still nothing moves @param inside whether the player is in the nest */
  update(dt: number, on: number, line: number, cells: Float32Array, still: boolean, inside: boolean): void;
  /** The picture with the line through the nest, and as the ant smells it: grey, with mist over the trails. Costs nothing above ground while the ant does not smell. */
  over(picture: N, depth: N, camera: THREE.Camera): N;
}

/** Scent vision: the trails above ground, and the way through the nest below it. @param heightOf the ground that ants walk on */
export function createSmell(heightOf: (x: number, z: number) => number, nest: Nest | undefined, game: () => Session, line: () => readonly Vec3[]): Smell {
  const guide = nest && createGuide(nest, game, line);
  // Red: scent, green: height of the ground, one value per square unit.
  const data = new Float32Array(GRID * GRID * 2), map = new THREE.DataTexture(data, GRID, GRID, THREE.RGFormat, THREE.FloatType), any = uniform(0), strength = uniform(0), above = uniform(0), flow = uniform(0);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  for (let c = 0; c < GRID * GRID; c++) { const p = cellCentre(c); data[c * 2 + 1] = heightOf(p.x, p.z); }
  map.needsUpdate = true;
  let wait = 0;

  const over: Smell['over'] = (picture, depth, camera) => {
    // These two must be of the camera that sees the forest: `cameraWorldMatrix` and its like mean, here, the camera of the
    // plane that the finished picture is drawn on (fault B-08).
    const toWorld: N = uniform(camera.matrixWorld), unproject: N = uniform(camera.projectionMatrixInverse);
    const at = (p: N): N => (texture(map, p.xz.div(HALF * 2).add(0.5)) as N).level(0);
    return (Fn as N)(() => {
      const shown: N = picture.toVar();
      If((any as N).greaterThan(LEAST), () => {
        const seen: N = (toWorld as N).mul(vec4((getViewPosition as N)(screenUV, (depth.sample(screenUV) as N).r, unproject), 1)).xyz.toVar(), eye: N = (toWorld as N).mul(vec4(0, 0, 0, 1)).xyz.toVar();
        const lit: N = vec3(0).toVar(), trails = () => {
          const way: N = seen.sub(eye).toVar(), far: N = way.length().toVar();
          const inside: N = seen.x.abs().max(seen.z.abs()).lessThan(HALF).select(1, 0);
          // On the ground: a bright line along the middle of the trail, fainter to its sides, however old it is.
          const here: N = at(seen).toVar(), c: N = here.r, over: N = seen.y.sub(here.g);
          const side = (x: number, z: number): N => at(seen.add(vec3(x, 0, z))).r;
          const ridge: N = c.div(side(1.6, 0).max(side(-1.6, 0)).max(side(0, 1.6).max(side(0, -1.6))).max(c).max(1e-4));
          const old = (v: N): N => smoothstep(0.02, 0.6, v) as N;
          const flat: N = old(c).mul(ridge.pow(4).mul(0.86).add(0.14)).mul((smoothstep(0.05, 0.7, over) as N).oneMinus()).mul(smoothstep(-1.2, -0.6, over));
          const glow: N = flat.mul(0.34).mul(smoothstep(0.5, 1.8, far)).toVar();
          // Over it: what lies on the way from the eye, up to whatever ends it.
          const end: N = far.min(FAR), spread = (FAR / NEAR) ** (1 / STEPS), dither: N = interleavedGradientNoise(screenCoordinate), ray: N = way.div(far.max(1e-4)), t: N = (dither.mul(spread - 1).add(1) as N).mul(NEAR).toVar(), mist: N = vec3(0).x.toVar();
          (Loop as N)(STEPS, () => {
            If(t.lessThan(end), () => {
              const p: N = eye.add(ray.mul(t)), s: N = at(p), up: N = p.y.sub(s.g);
              const wisp: N = (micro(p.add(vec3(0, (flow as N).mul(-0.10), 0)), 5) as N).g.mul(1.5).add(0.25);
              mist.addAssign(old(s.r).pow(2).mul(up.div(THICK).max(0).negate().exp()).mul(smoothstep(-1.2, -0.6, up)).mul(wisp).mul(t.mul(spread - 1).min(1.2)));
            });
            t.mulAssign(spread);
          });
          glow.addAssign(mist.mul(0.15).min(0.36));
          const wave: N = seen.xz.length().sub((flow as N).mul(SPEED)).mul((2 * Math.PI) / WAVE).sin().mul(0.5).add(0.5).pow(2);
          lit.addAssign(mix(vec3(1.0, 0.30, 0.04), vec3(1.0, 0.62, 0.18), glow.mul(1.4).clamp(0, 1)).mul(glow).mul(wave.mul(0.75).add(0.6)).mul(inside).mul(above));
        };
        If((above as N).greaterThan(LEAST), trails);
        if (guide) lit.addAssign(guide.glow(seen, eye));
        const grey: N = shown.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
        shown.assign(vec4(mix(shown.rgb, mix(vec3(grey), shown.rgb, 0.12).mul(vec3(0.46, 0.54, 0.62)), strength).add(lit), 1));
      });
      return shown;
    })();
  };
  const shown = { grey: 0, line: 0, signs: 0, trails: 0 }, smell: Smell = { shown, lineless: false, update(dt, on, bright, cells, still, inside) {
    const below = !!guide && inside;
    Object.assign(shown, { grey: on, line: guide && !smell.lineless ? bright : 0, signs: below ? on : 0, trails: below ? 0 : on });
    strength.value = shown.grey; above.value = shown.trails; any.value = Math.max(on, shown.line);
    if (any.value > LEAST && !still) flow.value += dt;
    guide?.update(dt, shown.line, shown.signs, still);
    if (shown.trails <= LEAST) { wait = 0; return; }
    // Scent spreads slowly: ten times a second are enough.
    if ((wait -= dt) > 0) return;
    wait = 0.1;
    for (let c = 0; c < cells.length; c++) data[c * 2] = cells[c];
    map.needsUpdate = true;
  }, over };
  return smell;
}
