import { cellOf, DT, GRID, HALF } from './config';

export const HALF_LIFE = 60;
const DIFFUSION = 0.02 * DT;
const DECAY = 0.5 ** (DT / HALF_LIFE);
/** Only stops endless tiny numbers; a higher cut would eat the thin edge of every trail. */
const FLOOR = 1e-9;
export const TRAIL_THRESHOLD = 0.05;

/** Food scent on the ground, one value from 0 to 1 per square centimetre. */
export class ScentField {
  cells = new Float32Array(GRID * GRID);
  private next = new Float32Array(GRID * GRID);

  add(cell: number, amount: number): void {
    this.cells[cell] = Math.min(1, this.cells[cell] + amount);
  }

  /** Bilinear value between cell centres; the border cells extend outwards. */
  sample(x: number, z: number): number {
    const clamp = (v: number) => Math.min(GRID - 1, Math.max(0, v));
    const u = clamp(x + HALF - 0.5), v = clamp(z + HALF - 0.5);
    const i = Math.floor(u), j = Math.floor(v), i1 = Math.min(GRID - 1, i + 1), j1 = Math.min(GRID - 1, j + 1), f = u - i, g = v - j, c = this.cells;
    return (c[j * GRID + i] * (1 - f) + c[j * GRID + i1] * f) * (1 - g) + (c[j1 * GRID + i] * (1 - f) + c[j1 * GRID + i1] * f) * g;
  }

  /** One tick of spreading and fading. Nothing leaks over the border. */
  step(): void {
    // Local copies: this loop visits every cell on every tick.
    const c = this.cells, n = this.next, w = GRID, last = w - 1, spread = DIFFUSION, decay = DECAY, floor = FLOOR;
    for (let j = 0; j < w; j++) {
      const row = j * w, up = j > 0 ? row - w : row, down = j < last ? row + w : row;
      let left = c[row], v = left;
      for (let i = 0; i < w; i++) {
        const right = i < last ? c[row + i + 1] : v;
        const next = (v + spread * (left + right + c[up + i] + c[down + i] - 4 * v)) * decay;
        n[row + i] = next < floor ? 0 : next;
        left = v;
        v = right;
      }
    }
    this.cells = n;
    this.next = c;
  }
}

/** Lays scent on entering a cell and every half second while staying in it. */
export class ScentLayer {
  private cell = -1;
  private stay = 0;
  constructor(private readonly amount: number) {}

  /** @returns whether scent was laid on this tick */
  lay(field: ScentField, x: number, z: number): boolean {
    const cell = cellOf(x, z);
    this.stay += 1;
    if (cell === this.cell && this.stay < 15) return false;
    this.cell = cell;
    this.stay = 0;
    field.add(cell, this.amount);
    return true;
  }

  stop(): void { this.cell = -1; this.stay = 0; }
}
