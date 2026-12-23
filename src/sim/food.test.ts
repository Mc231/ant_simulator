import { describe, expect, it } from 'vitest';
import { Food, Mandibles } from './food';

const defs = [{ id: 'A', x: 0, z: 0, units: 2, raised: false }, { id: 'B', x: 2, z: 0, units: 5, raised: false }];
const at = (x: number, z = 0) => ({ x, y: 0, z });
const hold = { bite: true, drop: false, moving: false }, rest = { bite: false, drop: false, moving: false };
const bite = (m: Mandibles, f: Food, p = at(-1), n = 30) => { for (let i = 0; i < n; i++) m.step(f, p, hold); };

describe('biting', () => {
  it('takes one unit after exactly one second', () => {
    const f = new Food(defs), m = new Mandibles();
    bite(m, f, at(-1), 29); expect(m.carrying).toBe(false); expect(m.prompt).toBe('biting'); expect(m.progress).toBeCloseTo(29 / 30);
    bite(m, f, at(-1), 1); expect(m.carrying).toBe(true); expect(f.sources[0].left).toBe(1); expect(m.prompt).toBeNull();
  });
  it('is cancelled by letting go or moving', () => {
    const f = new Food(defs), m = new Mandibles();
    bite(m, f, at(-1), 20); m.step(f, at(-1), rest); expect(m.progress).toBe(0); expect(m.prompt).toBe('take');
    bite(m, f, at(-1), 20); m.step(f, at(-1), { ...hold, moving: true }); expect(m.progress).toBe(0);
    bite(m, f, at(-1), 29); expect(m.carrying).toBe(false); expect(f.sources[0].left).toBe(2);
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
    m.step(f, at(-1), { ...rest, drop: true }); expect(m.carrying).toBe(false); expect(f.loose).toHaveLength(1);
    m.step(f, at(-1), rest); expect(m.prompt).toBe('pickup');
    m.step(f, at(-1), hold); expect(m.carrying).toBe(true); expect(f.loose).toHaveLength(0); expect(f.sources[0].left).toBe(1);
  });
  it('does not pick up while E stays held from before', () => {
    const f = new Food([]), m = new Mandibles(); m.step(f, at(0), hold); f.drop(at(0));
    m.step(f, at(0), hold); expect(m.carrying).toBe(false);
  });
  it('chooses the nearest piece, then the oldest', () => {
    const f = new Food([]); f.drop(at(1)); f.drop(at(-1)); f.drop(at(0.5));
    expect(f.pieceNear(at(0))?.id).toBe(2); f.pickUp(f.loose[2]);
    expect(f.pieceNear(at(0))?.id).toBe(0); expect(f.pieceNear(at(9))).toBeUndefined();
    const edge = new Food([]); edge.drop(at(1.5)); expect(edge.pieceNear(at(0))?.id).toBe(0);
  });
});
