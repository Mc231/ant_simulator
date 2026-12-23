import { describe, expect, it } from 'vitest';
import { airWorld } from '../sim/airworld';
import { FLOOR, Boxes } from '../sim/fixtures';
import { Locomotion, STANCE } from '../sim/locomotion';
import { makeStem } from '../sim/stems';
import { vec, type Vec3 } from '../sim/vec';
import { PlayerBody } from './body';

const blade = makeStem([0, 2, 4, 6].map((y) => vec(0.7, y, 0)), vec(0, 0, 1), [0.3, 0.3, 0.3, 0.3], [0.05, 0.05, 0.05, 0.05]);
const make = (face?: () => Vec3) => { const world = { ...airWorld(() => 0), stems: () => [blade] }, walk = new Locomotion(world, vec(0, STANCE, 0), vec(1, 0, 0)); return { walk, body: new PlayerBody(walk, world, face) }; };

describe('the body of the player', () => {
  it('tells what its walk does', () => {
    const { walk, body } = make(); for (let i = 0; i < 10; i++) body.step(vec(1, 0, 0), 5);
    expect(body.speed).toBe(5); expect(body.position).toEqual(walk.position); expect(body.position.x).toBeGreaterThan(0.5); expect(body.up.y).toBeCloseTo(1); expect(body.falling).toBe(false); expect(body.stem).toBeNull();
  });
  it('turns to where the player looks, or walks head first', () => {
    const looks = make(() => vec(0, 0, 1)).body, free = make().body; for (let i = 0; i < 30; i++) { looks.step(vec(-1, 0, 0), 5); free.step(vec(-1, 0, 0), 5); }
    expect(looks.heading.z).toBeGreaterThan(0.95); expect(free.heading.x).toBeLessThan(-0.95);
  });
  it('holds on to a blade and lets go of it', () => {
    const { body } = make(); body.climb(); expect(body.stem).toBe(blade); body.release(); expect(body.stem).toBeNull(); expect(body.falling).toBe(true);
  });
  it('is put on the floor below a place, or at the place itself where there is none', () => {
    const { body } = make(); body.place(vec(3, 4, 1)); expect(body.position.x).toBeCloseTo(3); expect(body.position.y).toBeCloseTo(STANCE);
    const none = new Boxes([]), far = new PlayerBody(new Locomotion(new Boxes([FLOOR]), vec(0, STANCE, 0)), none); far.place(vec(1, 5, 0)); expect(far.position.y).toBeCloseTo(5 + STANCE);
  });
});
