/** Numbers from docs/specs/mvp-forager.md. Distances in cm, times in seconds. */
export const DT = 1 / 30;
export const RUN_SECONDS = 600;
export const HALF = 100;
export const GRID = 200;
export const NEST_RADIUS = 4;
export const REACH = 1.5;

export interface Vec2 { x: number; z: number }
export interface Obstacle extends Vec2 { r: number }
export type FoodKind = 'fruit' | 'seed' | 'meat';
export interface SourceDef extends Vec2 { id: string; kind: FoodKind; units: number; raised: boolean }

export interface Layout {
  sources: SourceDef[]; obstacles: Obstacle[];
  /** Middle of the hollow where the boss lives (chapter-1 §7). */
  hollow?: Vec2;
}

/** The one hand-made level. Obstacles are the footprints that nestmates walk around. */
export const LAYOUT: Layout & { hollow: Vec2 } = {
  hollow: { x: -62, z: 62 },
  sources: [
    { id: 'F1', kind: 'fruit', x: 18, z: -24, units: 12, raised: false },
    { id: 'F2', kind: 'seed', x: -33, z: 44, units: 14, raised: false },
    { id: 'F3', kind: 'meat', x: -64, z: -48, units: 20, raised: true },
  ],
  obstacles: [
    { x: 9, z: -15, r: 2.6 }, { x: 24, z: -9, r: 4 }, { x: -13, z: 24, r: 3.4 }, { x: -26, z: 27, r: 3 }, { x: 34, z: 30, r: 6 }, { x: -20, z: -12, r: 3 },
    // The fallen branch, as a chain of discs under F3.
    ...Array.from({ length: 15 }, (_, i) => ({ x: -82 + i * 2.6, z: -57 + i * 1.3, r: 2.4 })),
  ],
};

export const cellOf = (x: number, z: number): number => {
  const c = (v: number) => Math.min(GRID - 1, Math.max(0, Math.floor(v + HALF)));
  return c(z) * GRID + c(x);
};
export const cellCentre = (cell: number): Vec2 => ({ x: (cell % GRID) - HALF + 0.5, z: Math.floor(cell / GRID) - HALF + 0.5 });
