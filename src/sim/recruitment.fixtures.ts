import { expect } from 'vitest';
import { DT, type Layout, type SourceDef } from './config';
import { HomeField } from './flow';
import { Food } from './food';
import { Colony } from './nestmates';
import { Rng } from './rng';
import { ScentField, ScentLayer } from './scent';

/** The player walks home once, carrying (3.5 units/s) and laying scent; then 180 s pass. */
function deliveries(layout: Layout, home: HomeField, source: SourceDef, seed: number): number {
  const scent = new ScentField(), colony = new Colony(home, scent, new Food(layout.sources), new Rng(seed), undefined, { searching: 10, idle: 30 }), layer = new ScentLayer(0.6);
  const p = { x: source.x, z: source.z };
  const tick = () => { colony.step(); scent.step(); };
  for (let i = 0; i < 5000 && Math.hypot(p.x, p.z) > 4; i++) { const d = home.direction(p); p.x += d.x * 3.5 * DT; p.z += d.z * 3.5 * DT; layer.lay(scent, p.x, p.z); tick(); }
  const before = colony.deliveries;
  for (let i = 0; i < 180 / DT; i++) tick();
  return colony.deliveries - before;
}

/** One player trail must bring at least 5 nestmate deliveries, for each of 20 seeds. */
export function expectRecruitment(layout: Layout, source: SourceDef): void {
  const home = new HomeField(layout.obstacles), d = Array.from({ length: 20 }, (_, i) => deliveries(layout, home, source, i + 1));
  expect(Math.min(...d), d.join(' ')).toBeGreaterThanOrEqual(5);
}
