import { describe, expect, it } from 'vitest';
import { cellOf, GRID } from './config';
import { ScentField, ScentLayer, TRAIL_THRESHOLD } from './scent';

const total = (f: ScentField) => f.cells.reduce((a, b) => a + b, 0);
const run = (f: ScentField, s: number) => { for (let i = 0; i < s * 30; i++) f.step(); };

describe('scent field', () => {
  it('caps a cell at 1', () => { const f = new ScentField(); f.add(5, 0.7); f.add(5, 0.7); expect(f.cells[5]).toBe(1); });

  it('keeps half of an isolated deposit after 60 s while it spreads', () => {
    const f = new ScentField(); f.add(cellOf(0, 0), 0.6); run(f, 60);
    expect(total(f) / 0.6).toBeGreaterThan(0.49); expect(total(f) / 0.6).toBeLessThan(0.51);
    expect(f.cells[cellOf(1, 0)]).toBeGreaterThan(0.01);
  });

  it('loses nothing over the border', () => {
    const f = new ScentField(); f.add(0, 0.6); f.add(GRID * GRID - 1, 0.6); run(f, 60);
    expect(total(f) / 1.2).toBeGreaterThan(0.49); expect(total(f) / 1.2).toBeLessThan(0.51);
  });

  it('keeps a straight trail followable for about 85 s and a diagonal one for about 60 s', () => {
    const life = (dz: number) => {
      const f = new ScentField();
      for (let i = -20; i <= 20; i++) f.add(cellOf(i + 0.5, i * dz + 0.5), 0.6);
      let s = 0;
      while (s < 200 && f.cells[cellOf(0.5, 0.5)] >= TRAIL_THRESHOLD) { run(f, 1); s++; }
      return s;
    };
    expect(life(0)).toBeGreaterThanOrEqual(80); expect(life(0)).toBeLessThanOrEqual(92);
    expect(life(1)).toBeGreaterThanOrEqual(58); expect(life(1)).toBeLessThanOrEqual(72);
  });

  it('reads smoothly between cell centres and at the border', () => {
    const f = new ScentField(); f.cells[cellOf(0.5, 0.5)] = 1; f.cells[0] = 0.4;
    expect(f.sample(0.5, 0.5)).toBeCloseTo(1); expect(f.sample(1, 0.5)).toBeCloseTo(0.5); expect(f.sample(1, 1)).toBeCloseTo(0.25);
    expect(f.sample(-150, -150)).toBeCloseTo(0.4);
  });
});

describe('laying scent', () => {
  it('lays on entering a cell and every half second in it', () => {
    const f = new ScentField(), l = new ScentLayer(0.1);
    expect(l.lay(f, 0.5, 0.5)).toBe(true);
    let n = 0; for (let i = 0; i < 30; i++) if (l.lay(f, 0.5, 0.5)) n++;
    expect(n).toBe(2);
    expect(l.lay(f, 1.5, 0.5)).toBe(true);
    l.stop();
    expect(l.lay(f, 1.5, 0.5)).toBe(true);
  });
});
