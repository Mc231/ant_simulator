import { expect, it } from 'vitest';
import { FrameStats } from './fps';
const feed = (f: FrameStats, n: number, s: number) => { for (let i = 0; i < n; i++) f.add(s); };
const warm = () => { const f = new FrameStats(); feed(f, 5, 1); return f; };
it('needs 300 samples after the warm-up', () => { const f = warm(); feed(f, 299, 0.01); expect(f.result()).toBeNull(); f.add(0.01); expect(f.result()?.avgFps).toBeCloseTo(100); });
it('rounds the slowest 1% up: 301 samples use 4', () => { const f = warm(); feed(f, 297, 0.01); feed(f, 4, 0.1); expect(f.result()?.low1Fps).toBeCloseTo(10); const g = warm(); feed(g, 298, 0.01); feed(g, 3, 0.1); expect(g.result()?.low1Fps).toBeCloseTo(4 / 0.31); });
it('skips one second after a pause', () => { const f = warm(); feed(f, 300, 0.01); f.resumed(); feed(f, 2, 0.5); expect(f.result()?.low1Fps).toBeCloseTo(100); f.add(0.5); expect(f.result()?.low1Fps).toBeLessThan(10); });
