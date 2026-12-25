import type { AirWorld } from '../../src/sim/airworld';
import type { Frame } from '../../src/sim/gait';
import type { Nest } from '../../src/sim/nest';
import { add, flatten, len, norm, scale, sub, vec, type Vec3 } from '../../src/sim/vec';

const SOLE = 0.004, DROP = 0.2;
/** How far below its resting height a foot that found nothing feels for a face under the body. */
const FEEL = [0.1, 0.2, 0.3];

/**
 * Where a foot stands that wants to be at a place: a copy of `plant` in `render/surface.ts`, which is closed in there, without stones and wood.
 * `page.ts` holds it against the original.
 * @param exact height of the ground with everything that lies on it
 * @param feels a foot that finds nothing below, over an edge, bends down and feels back for the face under the body. The web version lets it hang in the air, the new scene does not
 */
export function planter(air: AirWorld, exact: (x: number, z: number) => number, nest: Nest, feels: boolean): (want: Vec3, f: Frame) => Vec3 {
  const onto = (p: Vec3, normal: Vec3): Vec3 => {
    if (Math.hypot(p.x, p.z) < 18 && nest.distance(p) < 0.15) return add(p, normal, SOLE);
    const y = exact(p.x, p.z);
    return normal.y > 0.4 && Math.abs(y - p.y) < 0.3 ? vec(p.x, y + SOLE, p.z) : add(p, normal, SOLE);
  };
  return (want, f) => {
    const from = add(f.position, f.up, 0.12), reach = sub(want, from), side = air.ray(from, norm(reach), len(reach) * 1.05);
    const hit = side ?? air.ray(add(want, f.up, 0.4), scale(f.up, -1), 0.4 + DROP);
    if (hit) return onto(hit.point, hit.normal);
    const back = flatten(sub(f.position, want), f.up);
    for (const lower of feels ? FEEL : []) { const face = air.ray(add(want, f.up, -lower), norm(back), len(back)); if (face) return onto(face.point, face.normal); }
    return want;
  };
}
