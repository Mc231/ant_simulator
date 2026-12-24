import { describe, expect, it } from 'vitest';
import { feelTarget, Gait, LEGS, stepRate, stride, sweep, TRIPOD, type Footing, type Frame, type Leg, type Plant } from './gait';
import { len, rotate, sub, vec, type Vec3 } from './vec';

const HOME: Record<Leg, Vec3> = { FL: vec(-0.2, -0.155, 0.27), FR: vec(0.2, -0.155, 0.27), ML: vec(-0.3, -0.155, 0), MR: vec(0.3, -0.155, 0), HL: vec(-0.25, -0.155, -0.33), HR: vec(0.25, -0.155, -0.33) };
const frame = (z: number, speed: number, heading = vec(0, 0, -1)): Frame => ({ position: vec(0, 0.155, -z), up: vec(0, 1, 0), heading, speed });
const flat: Plant = (p) => ({ at: vec(p.x, 0, p.z), ground: 'soil' });
const DT = 1 / 60;

describe('walking', () => {
  it.each([5, 9, 3.5])('keeps standing feet still and in reach at speed %d', (v) => {
    const g = new Gait(HOME, frame(0, 0), flat); let slide = 0, reach = 0; const air = new Set<string>();
    for (let i = 1; i < 240; i++) {
      const before = { ...g.feet }, was = { ...g.lifted }, z = i * DT * v; g.update(DT, frame(z, v));
      for (const l of LEGS) { if (!was[l] && !g.lifted[l]) slide = Math.max(slide, len(sub(g.feet[l], before[l]))); reach = Math.max(reach, Math.abs(g.feet[l].z - (-z - HOME[l].z))); }
      air.add(LEGS.filter((l) => g.lifted[l]).join());
    }
    expect(slide).toBeLessThanOrEqual(0.05); // Half a stride, plus what the body covers in one frame.
    expect(reach).toBeLessThanOrEqual(stride(v) / 2 + v * DT + 0.01);
    expect([...air].sort()).toEqual(['FL,MR,HL'.split(',').join(), 'FR,ML,HR'].sort((a, b) => a.localeCompare(b)).map((s) => LEGS.filter((l) => s.includes(l)).join()).sort());
  });
  it('reaches out in the direction of travel when stepping sideways', () => {
    const g = new Gait(HOME, frame(0, 0), flat); let ahead = 0;
    for (let i = 1; i < 120; i++) { const x = i * DT * 5; g.update(DT, { position: vec(x, 0.155, 0), up: vec(0, 1, 0), heading: vec(0, 0, -1), going: vec(1, 0, 0), speed: 5 }); ahead = Math.max(ahead, g.feet.MR.x - x - HOME.MR.x); }
    expect(ahead).toBeGreaterThan(0.08); expect(ahead).toBeLessThan(0.25);
  });
  it('steps faster when it runs', () => { expect(stepRate(0)).toBe(0); expect(stepRate(9)).toBeGreaterThan(stepRate(5)); expect(stepRate(5)).toBeGreaterThan(stepRate(3.5)); });
  it('puts every foot down after stopping and then rests', () => {
    const g = new Gait(HOME, frame(0, 0), flat); for (let i = 1; i < 33; i++) g.update(DT, frame(i * DT * 5, 5));
    const f = frame(32 * DT * 5, 0); for (let i = 0; i < 120; i++) g.update(DT, f);
    expect(LEGS.every((l) => !g.lifted[l] && g.feet[l].y === 0)).toBe(true); const feet = { ...g.feet }; g.update(DT, f); expect(g.feet).toEqual(feet);
    for (const l of LEGS) expect(len(sub(g.feet[l], vec(HOME[l].x, 0, f.position.z - HOME[l].z)))).toBeLessThan(0.13);
  });
  it('steps while turning on the spot', () => {
    const g = new Gait(HOME, frame(0, 0), flat); let steps = 0;
    for (let i = 1; i < 60; i++) { g.update(DT, frame(0, 0, rotate(vec(0, 0, -1), vec(0, 1, 0), i * DT * 6))); steps += LEGS.some((l) => g.lifted[l]) ? 1 : 0; }
    expect(steps).toBeGreaterThan(30);
  });
  it('relieves a foot that a sharp turn has stretched, without sliding it', () => {
    const circle = (a: number): Frame => ({ position: vec(0.8 * Math.cos(a), 0.155, 0.8 * Math.sin(a)), up: vec(0, 1, 0), heading: vec(-Math.sin(a), 0, Math.cos(a)), speed: 5 });
    const g = new Gait(HOME, circle(0), flat); let slide = 0, reach = 0;
    for (let i = 1; i < 120; i++) {
      const before = { ...g.feet }, was = { ...g.lifted }, f = circle(i * DT * 6.28);
      g.update(DT, f); for (const l of LEGS) { if (!was[l] && !g.lifted[l]) slide = Math.max(slide, len(sub(g.feet[l], before[l]))); reach = Math.max(reach, len(sub(g.feet[l], f.position))); }
    }
    expect(slide).toBeLessThanOrEqual(0.05); expect(reach).toBeLessThan(0.75);
  });
  it('hangs its legs in a fall and stands again after being moved', () => {
    const g = new Gait(HOME, frame(0, 0), flat), high = { ...frame(0, 0), position: vec(0, 5, 0) }; g.update(DT, high, true); expect(g.feet.FL.y).toBeCloseTo(4.845); expect(g.lifted.FL).toBe(true);
    g.update(DT, frame(30, 0)); expect(g.feet.FL.y).toBe(0); expect(g.feet.FL.z).toBeCloseTo(-30.27); g.update(0, frame(30, 0)); expect(g.lifted.FL).toBe(false);
  });
  it('has three legs in each tripod', () => { expect(LEGS.filter((l) => TRIPOD[l] === 0)).toHaveLength(3); });
});

describe('feet that come down', () => {
  /** Walks for some seconds, and notes every foot whose swing ends. */
  const walk = (fps: number, v: number) => {
    const at = (t: number): Frame => frame(v * t, v);
    const g = new Gait(HOME, at(0), flat); let given = 0, twice = 0, wrong = 0, missed = 0, cycles = 0;
    for (let i = 1; i <= 4 * fps; i++) {
      const was = { ...g.lifted }, phase = g.phase; g.update(1 / fps, at(i / fps)); const legs = g.touched.map((t) => t.leg);
      given += legs.length; twice += legs.length - new Set(legs).size; cycles += (g.phase - phase + 1) % 1;
      for (const t of g.touched) if (!g.lifted[t.leg] && g.feet[t.leg] !== t.at) wrong++;
      for (const l of LEGS) if (was[l] && !g.lifted[l] && !legs.includes(l)) missed++;
    }
    return { given, twice, wrong, missed, cycles };
  };
  it.each([[20, 3.5], [20, 5], [60, 5], [60, 9], [144, 5], [144, 9]])('are each given once at %d frames per second and speed %d', (fps, v) => {
    const r = walk(fps, v); expect(r).toMatchObject({ twice: 0, wrong: 0, missed: 0 }); expect(Math.abs(r.given - 6 * r.cycles)).toBeLessThanOrEqual(6);
  });
  it('include those that a sharp turn has pulled along', () => { const g = new Gait(HOME, frame(0, 0), flat), legs: Leg[] = []; for (let i = 0; i < 6; i++) { g.update(DT, frame(0.5, 0)); legs.push(...g.touched.map((t) => t.leg)); } expect(legs.length).toBeGreaterThanOrEqual(3); expect(new Set(legs).size).toBe(legs.length); expect(legs.every((l) => !g.lifted[l])).toBe(true); });
  it('leave out a group that a long frame has skipped', () => { const g = new Gait(HOME, frame(0, 0), flat); g.update(1 / 60, frame(0.1, 9)); g.update(0.1, frame(0.3, 9)); expect(g.touched).toHaveLength(3); expect(new Set(g.touched.map((t) => TRIPOD[t.leg])).size).toBe(1); });
  it.each<Footing>(['soil', 'wood', 'grass'])('tell that they stand on %s', (ground) => { const g = new Gait(HOME, frame(0, 0), (p) => ({ at: p, ground })), seen: Footing[] = []; for (let i = 1; i < 60; i++) { g.update(DT, frame(i * DT * 5, 5)); seen.push(...g.touched.map((t) => t.ground)); } expect(seen.length).toBeGreaterThan(20); expect(new Set(seen)).toEqual(new Set([ground])); });
  it('are none in a fall, after it, or after being put somewhere else, and none while standing', () => {
    const g = new Gait(HOME, frame(0, 0), flat); for (let i = 1; g.touched.length === 0; i++) g.update(DT, frame(i * DT * 5, 5));
    g.update(DT, { ...frame(1, 0), position: vec(0, 5, -1) }, true); expect(g.touched).toHaveLength(0); g.update(DT, frame(1, 0)); expect(g.touched).toHaveLength(0); g.update(DT, frame(40, 5)); expect(g.touched).toHaveLength(0);
    for (let i = 0; i < 60; i++) g.update(DT, frame(40, 0)); g.update(DT, frame(40, 0)); expect(g.touched).toHaveLength(0);
  });
});

describe('antennae', () => {
  it('are never still for half a second', () => {
    for (const s of [-1, 1] as const) for (let t = 0; t < 120; t += 0.25) { let moved = 0; for (let k = 0; k < 30; k++) { const a = sweep(t + k / 60, s), b = sweep(t + (k + 1) / 60, s); moved += Math.abs(a.across - b.across) + Math.abs(a.lift - b.lift); } expect(moved).toBeGreaterThan(0.15); }
  });
  it('point at the nearest food within 5 units, or at the hinted source', () => {
    const s = (x: number, left = 1) => ({ ...vec(x, 0, 0), left }), a = s(4), b = s(3), far = s(40), empty = s(1, 0), o = vec(0, 0, 0);
    expect(feelTarget(o, [a, b, far, empty])).toBe(b); expect(feelTarget(o, [far])).toBeUndefined(); expect(feelTarget(o, [a, far], far)).toBe(far); expect(feelTarget(o, [a], empty)).toBe(a);
  });
});
