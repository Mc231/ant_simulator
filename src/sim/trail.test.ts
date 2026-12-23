import { describe, expect, it } from 'vitest';
import { LAYOUT, type Vec2 } from './config';
import { HomeField } from './flow';
import { restingPlace } from './rest';
import { Trail } from './trail';
import { vec } from './vec';

const home = new HomeField(LAYOUT.obstacles), make = () => new Trail(home, (p) => restingPlace(vec(p.x, 0, p.z), { home, soil: () => 0 }, []).at);
/** Walks from place to place at 5 cm a second. */
const walk = (t: Trail, way: readonly (readonly [number, number])[]) => {
  const laid: Vec2[] = [];
  for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 6); for (let k = 0; k <= n; k++) laid.push(t.step({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n })); }
  return laid;
};
const widest = (l: Vec2[]) => Math.max(...l.slice(1).map((p, i) => Math.hypot(p.x - l[i].x, p.z - l[i].z)));

describe('trail', () => {
  it('lies below the player in the open', () => { const l = walk(make(), [[60, 0], [50, 10]]); expect(l[0]).toEqual({ x: 60, z: 0 }); expect(l.at(-1)).toEqual({ x: 50, z: 10 }); });
  it('goes along the foot of the branch on the side towards the nest, without a gap', () => {
    const l = walk(make(), [[-64.7, -47.2], [-58, -44], [-50.8, -41.8], [-46, -39.5], [-40, -34]]); expect(widest(l)).toBeLessThan(0.5); expect(l.every((p) => !home.isTight(p.x, p.z))).toBe(true); expect(l.at(-1)).toEqual({ x: -40, z: -34 });
    for (const p of l.filter((q) => q.x < -47)) expect((p.x + 64) * -0.447 + (p.z + 48) * 0.894).toBeGreaterThan(2);
  });
  it('goes round a stone that the player climbs over', () => { const l = walk(make(), [[-30, -11.5], [-10, -11.5]]); expect(widest(l)).toBeLessThan(0.5); expect(l.every((p) => !home.isTight(p.x, p.z))).toBe(true); });
  it('begins anew when it was stopped, or when the player came down on the other side', () => {
    const t = make(); walk(t, [[60, 0], [50, 0]]); t.stop(); expect(t.step({ x: 20, z: 50 })).toEqual({ x: 20, z: 50 });
    const u = make(), l = walk(u, [[-64.7, -47.2], [-61, -53]]); expect(l.at(-1)).toEqual({ x: -61, z: -53 }); expect(widest(l)).toBeGreaterThan(3);
  });
});
