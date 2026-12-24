import type { Game } from './fixtures';

/** Seconds before a measurement begins, and that it takes: in them the view turns once round. */
export const WARM = 5, MEASURED = 20;

/** Milliseconds from picture to picture, and of what somebody measures in them. */
export interface Clock { times: number[]; script: number; last: number }
/** Turns the view of the player slowly round, and notes when each picture is drawn. `keep` runs before each picture and holds the scene as it is. */
export const turning = (game: Game) => game.page.evaluate((lasts) => {
  const { view } = window.__ant as unknown as { view: { up: V; forward: V; look(...x: unknown[]): void } }, w = window as unknown as { clock: Clock; keep?: () => void }, look = view.look.bind(view); interface V { x: number; y: number; z: number }
  w.clock = { times: [], script: 0, last: performance.now() };
  // The game asks the view for the mouse first of all in every picture.
  view.look = (...x) => {
    const now = performance.now(), dt = Math.min(0.1, (now - w.clock.last) / 1000), a = (dt * 2 * Math.PI) / lasts, { up: u, forward: f } = view, c = Math.cos(a), s = Math.sin(a); w.clock.times.push(now - w.clock.last); w.clock.last = now; look(...x);
    view.forward = { x: f.x * c + (u.y * f.z - u.z * f.y) * s, y: f.y * c + (u.z * f.x - u.x * f.z) * s, z: f.z * c + (u.x * f.y - u.y * f.x) * s }; w.keep?.();
  };
}, MEASURED);

export interface Rate { fps: number; low: number; script: number; pictures: number }
/** Warms up and measures. @returns pictures a second on average and over the slowest hundredth, and milliseconds of what was noted in `script` for each */
export async function rate(game: Game): Promise<Rate> {
  const { page } = game; await page.waitForTimeout(WARM * 1000); await page.evaluate(() => { const { clock } = window as unknown as { clock: Clock }; clock.times = []; clock.script = 0; }); await page.waitForTimeout(MEASURED * 1000);
  return page.evaluate(() => { const { times, script } = (window as unknown as { clock: Clock }).clock, sum = (l: number[]) => l.reduce((a, b) => a + b, 0), slow = [...times].sort((a, b) => b - a).slice(0, Math.ceil(times.length / 100)); return { fps: (1000 * times.length) / sum(times), low: (1000 * slow.length) / sum(slow), script: script / times.length, pictures: times.length }; });
}
