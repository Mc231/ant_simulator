import { describe, expect, it } from 'vitest';
import type { SourceDef } from './config';
import { Food, Mandibles } from './food';

const defs: SourceDef[] = [{ id: 'A', kind: 'fruit', x: 0, z: 0, units: 2, raised: false }, { id: 'B', kind: 'seed', x: 2, z: 0, units: 5, raised: false }];
const at = (x: number, z = 0) => ({ x, y: 0, z });
const hold = { bite: true, drop: false, moving: false }, rest = { bite: false, drop: false, moving: false };
const bite = (m: Mandibles, f: Food, p = at(-1), n = 30) => { for (let i = 0; i < n; i++) m.step(f, p, hold); };

describe('biting', () => {
  it('takes one unit after exactly one second', () => {
    const f = new Food(defs), m = new Mandibles();
    bite(m, f, at(-1), 29); expect(m.carrying).toBeNull(); expect(m.prompt).toBe('biting'); expect(m.progress).toBeCloseTo(29 / 30);
    bite(m, f, at(-1), 1); expect(m.carrying).toBe('fruit'); expect(f.sources[0].left).toBe(1); expect(m.prompt).toBeNull();
  });
  it('is cancelled by letting go or moving', () => {
    const f = new Food(defs), m = new Mandibles();
    bite(m, f, at(-1), 20); m.step(f, at(-1), rest); expect(m.progress).toBe(0); expect(m.prompt).toBe('take');
    bite(m, f, at(-1), 20); m.step(f, at(-1), { ...hold, moving: true }); expect(m.progress).toBe(0);
    bite(m, f, at(-1), 29); expect(m.carrying).toBeNull(); expect(f.sources[0].left).toBe(2);
  });
  it('holds one piece at a time', () => {
    const f = new Food(defs), m = new Mandibles(); bite(m, f); bite(m, f, at(-1), 60);
    expect(f.sources[0].left).toBe(1);
  });
  it('needs a source in reach, prefers the nearest, and measures height', () => {
    const f = new Food(defs, () => 3), m = new Mandibles();
    m.step(f, at(-1), rest); expect(m.prompt).toBeNull();
    expect(f.sourceNear({ x: 1.2, y: 3, z: 0 })?.id).toBe('B');
  });
  it('ignores an empty source', () => {
    const f = new Food(defs), m = new Mandibles(); f.sources[0].left = 0;
    m.step(f, at(-1), hold); expect(m.prompt).toBeNull(); expect(f.take(f.sources[0])).toBe(false);
  });
});

describe('loose pieces', () => {
  it('drops and picks up again at once, before biting a source', () => {
    const f = new Food(defs), m = new Mandibles(); bite(m, f);
    m.step(f, at(-1), { ...rest, drop: true }); expect(m.carrying).toBeNull(); expect(f.loose).toHaveLength(1);
    m.step(f, at(-1), rest); expect(m.prompt).toBe('pickup');
    m.step(f, at(-1), hold); expect(m.carrying).toBe('fruit'); expect(f.loose).toHaveLength(0); expect(f.sources[0].left).toBe(1);
  });
  it('does not pick up while E stays held from before', () => {
    const f = new Food([]), m = new Mandibles(); m.step(f, at(0), hold); f.drop(at(0), 'meat');
    m.step(f, at(0), hold); expect(m.carrying).toBeNull();
  });
  it('chooses the nearest piece, then the oldest', () => {
    const f = new Food([]); f.drop(at(1), 'meat'); f.drop(at(-1), 'meat'); f.drop(at(0.5), 'meat');
    expect(f.pieceNear(at(0))?.id).toBe(2); f.pickUp(f.loose[2]);
    expect(f.pieceNear(at(0))?.id).toBe(0); expect(f.pieceNear(at(9))).toBeUndefined();
    const edge = new Food([]); edge.drop(at(1.5), 'meat'); expect(edge.pieceNear(at(0))?.id).toBe(0);
  });
});

it('keeps the kind of a dropped piece and forgets the oldest of more than 40', () => {
  const f = new Food([]), m = new Mandibles(); f.drop(at(0), 'meat'); m.step(f, at(0), hold); expect(m.carrying).toBe('meat'); m.reset(); expect([m.carrying, m.prompt]).toEqual([null, null]);
  for (let i = 0; i < 41; i++) f.drop(at(i), 'seed'); expect(f.loose).toHaveLength(40); expect(f.loose[0].x).toBe(1);
});
it('grows a source back 120 s after it became empty, once the player is more than 40 away', () => {
  const f = new Food(defs), s = f.sources[0]; s.left = 0; for (let i = 0; i < 3599; i++) f.step(at(41)); expect(s.left).toBe(0); f.step(at(40)); expect(s.left).toBe(0); f.step(at(40.1)); expect(s.left).toBe(2);
  f.step(at(41)); expect(s.empty).toBe(0); expect(s.left).toBe(2);
});
