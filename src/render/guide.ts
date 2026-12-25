import * as THREE from 'three/webgpu';
import { float, fract, If, Loop, mix, smoothstep, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { shift } from '../game/heading';
import type { Session } from '../game/session';
import { LINE_POINTS, LINE_STEP, postsOf, SIGN_LENGTH, SIGNS, type Post } from '../game/signs';
import { NODE_IDS, type Nest } from '../sim/nest';
import { flatten, len, norm, sub, UP, vec, type Vec3 } from '../sim/vec';
import { micro } from './micro';
import type { N } from './tsl-util';

export interface Guide {
  /** Once per picture. @param bright how strongly the line shows, 0 to 1 @param smells the same for the signs @param still nothing moves */
  update(dt: number, bright: number, smells: number, still: boolean): void;
  /** Light of the signs and of the line at a point of the world. */
  glow(seen: N, eye: N): N;
}

/** What is weaker than this is not there, and costs nothing. */
export const LEAST = 0.002;
/** So many mouths of tunnels are signed at a time; from one junction no more are in sight. */
const POSTS = 7, FAR = 16, MOVED = 0.35, WAVE = 1.3, SPEED = 2.4;
/** Radius of a tunnel, for the size of the signs round it. */
const ROUND = 0.75;
/** The line gives light so far to its sides. */
const WIDE = 0.17;
/** Strength of the arrowheads and of the band between them; the band alone must still stand out from lit soil. */
const HEAD = 0.45, BAND = 0.22;
/** Right before the eye an arrowhead is large and would wash the soil out: it has this share of its strength up to the first distance, all of it from the second. */
const CLOSE = 0.5, CLOSE_FROM = 0.4, CLOSE_TO = 1.5;

/**
 * The way through the nest as an ant smells it (nest-way §2.1, colony §4.4): a line to the goal, always there, and signs at the mouths of the tunnels
 * for whoever smells. Only a light on the walls that are there: it adds no triangles.
 * @param trail points of the line now; another list whenever it has changed
 */
export function createGuide(nest: Nest, game: () => Session, trail: () => readonly Vec3[]): Guide {
  const vectors = (n: number) => Array.from({ length: n }, () => new THREE.Vector4()), points = vectors(LINE_POINTS), at = vectors(POSTS), into = vectors(POSTS), side = vectors(POSTS);
  const line: N = uniformArray(points, 'vec4'), ats: N = uniformArray(at, 'vec4'), intos: N = uniformArray(into, 'vec4'), sides: N = uniformArray(side, 'vec4');
  const shines = uniform(0), signed = uniform(0), count = uniform(0), begin = uniform(0), flow = uniform(0);
  // The box round the line: its middle, and half its size with the light to the sides.
  const box = new THREE.Box3(), spot = new THREE.Vector3(), middle = uniform(new THREE.Vector3()), half = uniform(new THREE.Vector3());
  let posts: Post[] = [], stage = -1, from: Vec3 | null = null, last: readonly Vec3[] = [];

  const lay = (next: readonly Vec3[]) => {
    if (next === last) return;
    // The waves on the line go on where they were.
    begin.value = (begin.value + shift(last, next) * LINE_STEP) % (WAVE * 1000);
    last = next; count.value = next.length;
    box.makeEmpty();
    next.forEach((q, i) => { points[i].set(q.x, q.y, q.z, 0); box.expandByPoint(spot.set(q.x, q.y, q.z)); });
    box.getCenter(middle.value); box.getSize(half.value).multiplyScalar(0.5).addScalar(WIDE);
  };
  const sign = () => {
    const p = game().body.position;
    if (stage !== nest.digStage) { stage = nest.digStage; from = null; posts = NODE_IDS.filter((n) => nest.half(n)).flatMap((n) => postsOf(nest, n)); }
    if (from && len(sub(p, from)) < MOVED) return;
    from = p;
    const near = posts.map((s) => ({ s, d: len(sub(s.at, p)) })).sort((a, b) => a.d - b.d).slice(0, POSTS);
    near.forEach(({ s }, i) => {
      // Signs are drawn round the tunnel, beginning at its floor.
      const across = norm(flatten(Math.abs(s.into.y) > 0.9 ? vec(1, 0, 0) : UP, s.into)), code = s.signs.reduce((n, g, k) => n + (SIGNS.indexOf(g) + 1) * 5 ** k, 0);
      at[i].set(s.at.x, s.at.y, s.at.z, s.signs.length); into[i].set(s.into.x, s.into.y, s.into.z, code); side[i].set(across.x, across.y, across.z, 0);
    });
  };
  const update: Guide['update'] = (dt, bright, smells, still) => {
    if (bright > LEAST) lay(trail());
    if (smells > LEAST) sign();
    shines.value = last.length > 1 ? bright : 0; signed.value = smells;
    if (!still && Math.max(bright, smells) > LEAST) flow.value += dt;
  };

  const glow: Guide['glow'] = (seen, eye) => {
    const light: N = (vec3(0) as N).toVar(), off: N = seen.sub(middle).abs().sub(half).toVar();
    // The line: arrowheads that run ahead on a faint band. Most of the picture lies outside its box and is done with that.
    If((shines as N).greaterThan(LEAST).and(off.x.max(off.y).max(off.z).lessThan(0)), () => {
      const best: N = float(9).toVar(), s: N = float(0).toVar();
      (Loop as N)(LINE_POINTS - 1, ({ i }: N) => {
        If((i as N).toFloat().add(1).lessThan(count), () => {
          const a: N = line.element(i).xyz, ab: N = line.element((i as N).add(1)).xyz.sub(a).toVar(), q: N = seen.sub(a).toVar(), k: N = q.dot(ab).div(ab.dot(ab).max(1e-4)).clamp(0, 1).toVar(), d: N = q.sub(ab.mul(k)).length().toVar();
          If(d.lessThan(best), () => { best.assign(d); s.assign((i as N).toFloat().add(k)); });
        });
      });
      const long: N = s.mul(LINE_STEP), phase: N = fract(long.add(best.mul(1.6)).add(begin).sub((flow as N).mul(SPEED)).div(WAVE));
      const head: N = (smoothstep(0.52, 0.80, phase) as N).mul(smoothstep(1.0, 0.92, phase)).mul(smoothstep(0.135, 0.03, best)), band: N = (smoothstep(WIDE, 0.0, best) as N).pow(2).mul(BAND);
      const ends: N = (smoothstep(0.25, 1.0, long) as N).mul(smoothstep(0, 1.2, (count as N).sub(1).mul(LINE_STEP).sub(long)).mul(0.7).add(0.3));
      const close: N = (smoothstep(CLOSE_FROM, CLOSE_TO, seen.sub(eye).length()) as N).mul(1 - CLOSE).add(CLOSE);
      light.addAssign(mix(vec3(1.0, 0.34, 0.05), vec3(1.0, 0.66, 0.22), head).mul(head.mul(HEAD).mul(close).add(band)).mul(ends).mul(shines));
    });
    // The signs: rings round the tunnel, one behind the other, each with its own pattern.
    // Signs speak to whoever stands before the mouth: from the other end of the tunnel they would say the opposite.
    If((signed as N).greaterThan(LEAST), () => {
      (Loop as N)(POSTS, ({ i }: N) => {
        const o: N = ats.element(i).toVar(), w: N = intos.element(i).toVar(), q: N = seen.sub(o.xyz).toVar(), t: N = q.dot(w.xyz).toVar(), r: N = q.sub(w.xyz.mul(t)).toVar();
        If(t.greaterThan(0).and(t.lessThan(SIGN_LENGTH)).and(r.length().lessThan(1.15)).and(o.w.greaterThan(0)).and(eye.sub(o.xyz).dot(w.xyz).lessThan(1.6)), () => {
          const x: N = sides.element(i).xyz, y: N = w.xyz.cross(x), turn: N = r.dot(y).atan(r.dot(x)).toVar(), wide: N = float(SIGN_LENGTH).div(o.w).toVar(), n: N = t.div(wide).floor().toVar(), u: N = t.sub(n.mul(wide)).toVar();
          const kind: N = w.w.div(float(5).pow(n)).add(0.01).floor().mod(5).toVar();
          // Cells of about half a unit: `rows` along the tunnel and nine round it.
          const rows: N = wide.div(0.5).round().max(1), row: N = u.div(wide).mul(rows), v: N = turn.div(2 * Math.PI).mul(9).add(row.floor().mod(2).mul(0.5)), cell: N = (vec2 as N)(fract(row).sub(0.5).mul(wide.div(rows)), fract(v).sub(0.5).mul((2 * Math.PI * ROUND) / 9)).toVar(), c: N = cell.length().toVar();
          const dots: N = (smoothstep(0.17, 0.02, c) as N).pow(1.3), rings: N = (smoothstep(0.075, 0.0, c.sub(0.15).abs()) as N).pow(1.3);
          const waves: N = (smoothstep(0.095, 0.0, cell.x.sub(turn.mul(7).sin().mul(0.09)).abs()) as N).pow(1.3), arrows: N = (smoothstep(0.085, 0.0, cell.x.add(cell.y.abs().mul(0.9)).sub(0.1).abs()) as N).pow(1.3).mul(smoothstep(0.23, 0.14, cell.y.abs()));
          const shape: N = kind.lessThan(1.5).select(vec3(1.0, 0.50, 0.08).mul(dots), kind.lessThan(2.5).select(vec3(0.85, 0.88, 0.95).mul(rings), kind.lessThan(3.5).select(vec3(0.62, 0.22, 1.0).mul(waves).mul(1.25), vec3(0.16, 1.0, 0.28).mul(arrows))));
          // A soft edge between one sign and the next.
          light.addAssign(shape.mul(0.60).mul(smoothstep(0, 0.05, u)).mul(smoothstep(0, 0.05, wide.sub(u))).mul(signed));
        });
      });
    });
    // Scent clings to the crumbs of the wall, here more and there less.
    If(light.r.add(light.g).add(light.b).greaterThan(0), () => {
      const wisp: N = (micro(seen.add(vec3(0, (flow as N).mul(-0.03), 0)), 7) as N).g.mul(1.15).add((micro(seen, 24) as N).r.oneMinus().mul(0.45)).add(0.12);
      light.mulAssign(wisp.mul(smoothstep(FAR, FAR * 0.5, seen.sub(eye).length())));
    });
    return light;
  };
  return { update, glow };
}
