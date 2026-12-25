import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';
import { mound } from '../../src/render/surface';
import { Nest } from '../../src/sim/nest';
import { Rng } from '../../src/sim/rng';
import { Bytes } from './bytes';
import { groundFile, RINGS } from './ground';
import type * as InPage from './page';
import { readRig, type Rig } from './rig';
import { HeightTable } from './table';
import { record } from './walks';
import { wallsFile } from './walls';

/** The grid of `createClimbWorld`: half the side of its area (`HALF + 2` in `render/play.ts`), distance of its knots, and how much of it is kept. */
const AREA = 102, CELL = 0.22, KEPT = 20;
/** The grid of the feet, in hundredths. */
const REACH = 1600, FINE = 4;
/** The copies of closed code may differ from the original by so much: numbers of 32 bits in the drawing code. */
const SAME = 1e-4;

const numbers = (text: string): Float32Array => { const b = Buffer.from(text, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

/** The running game in a Chrome without a window. */
async function open(url: string): Promise<{ page: Page; close(): Promise<void> }> {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
    page.on('pageerror', (e) => { console.error('The page reports:', e.message); });
    await page.goto(`${url}/?play&scale=0.3&taps=4`);
    await page.waitForFunction(() => '__ant' in window, null, { timeout: 90_000 });
    // The rules stand still, and nothing more is drawn.
    await page.evaluate(() => { const { stage, timer } = (window as unknown as { __ant: { stage: { renderer: { setAnimationLoop(f: null): unknown } }; timer: { getDelta(): number } } }).__ant; timer.getDelta = () => 0; void stage.renderer.setAnimationLoop(null); });
    return { page, close: () => browser.close() };
  } catch (e) { await browser.close(); throw e; }
}

type Calls = typeof InPage;
/** Calls a function of `page.ts` in the page. As text, because Vite would turn the import into one of its own for Node. */
const ask = <K extends keyof Calls>(page: Page, name: K, ...given: Parameters<Calls[K]>): Promise<Awaited<ReturnType<Calls[K]>>> =>
  page.evaluate(`import('/tools/unreal-export/page.ts').then((m) => m.${name}(...${JSON.stringify(given)}))`);

/** A list of rows as JSON, one row per line. */
const lines = (v: unknown, deep = 0): string => {
  if (Array.isArray(v) && v.some((x) => typeof x === 'object')) return `[\n${v.map((x) => lines(x, deep + 1)).join(',\n')}\n]`;
  if (v && typeof v === 'object' && !Array.isArray(v) && deep < 2) return `{\n${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${lines(x, deep + 1)}`).join(',\n')}\n}`;
  return JSON.stringify(v);
};

/** Makes every file of `unreal/Data` (docs/specs/unreal-scene.md §3). Nothing is written before all of it has been looked at. */
export async function exportAll(root: string, url: string): Promise<void> {
  const files = new Map<string, Uint8Array | string>(), say = (s: string) => { console.log(s); };
  const rig: Rig = readRig(readFileSync(join(root, 'public/ant.glb')));
  const { page, close } = await open(url);
  try {
    // --- What only the page knows.
    const first = Math.floor((AREA - KEPT) / CELL), side = Math.ceil((AREA + KEPT) / CELL) - first + 1, { y0, tube } = await ask(page, 'entrance');
    const soft = new HeightTable(first * CELL - AREA, first * CELL - AREA, CELL, side, numbers(await ask(page, 'soft', first, side, CELL, AREA)));
    const exact = new HeightTable(-REACH / 100, -REACH / 100, FINE / 100, (2 * REACH) / FINE + 1, numbers(await ask(page, 'exact', REACH, FINE)));
    files.set('soft.bin', soft.file(y0)); files.set('exact.bin', exact.file(y0));
    const r = new Rng(3), xz: number[] = [];
    while (xz.length < 400_000) { const x = 28 * (r.next() - 0.5), z = 28 * (r.next() - 0.5); if (Math.hypot(x, z) <= 14) xz.push(x, z); }
    const real = numbers(await ask(page, 'places', xz)), off = [...real].map((h, i) => Math.abs(h - exact.at(xz[i * 2], xz[i * 2 + 1]))).sort((a, b) => a - b), share = (k: number) => off[Math.floor(k * (off.length - 1))].toFixed(4);
    say(`exact.bin against the web version at ${off.length} places within 14: median ${share(0.5)}, 99th percentile ${share(0.99)}, largest ${share(1)}`);
    if (off[Math.floor(0.99 * off.length)] > 0.02) throw new Error('exact.bin is too coarse');

    const rings = await ask(page, 'rings'), ground = groundFile(rings.map((g) => numbers(g.heights)), rings.map((g) => numbers(g.litter)), tube);
    files.set('ground.bin', ground.file);
    say(`ground.bin: ${ground.report.triangles} triangles in ${RINGS.length} rings, ${ground.report.patch} of them at seams and hole; rim of ${ground.report.rim} edges, longest ${ground.report.longest.toFixed(4)}, middle ${Object.values(ground.report.middle).map((v) => v.toFixed(2)).join(' ')}`);
    if (ground.report.longest > 0.02) throw new Error('The rim of the hole is too coarse');

    const t = await ask(page, 'thatch'), [pieces, position, normal, uv] = [t.pieces, t.position, t.normal, t.uv].map(numbers);
    if (t.off > 1e-5) throw new Error(`A piece of thatch is more than place, turn and size (${t.off})`);
    files.set('thatch.bin', new Bytes('ANTT', 1).whole(pieces.length / 10, position.length / 3, t.index.length).numbers(pieces).numbers(position).numbers(normal).numbers(uv).indices(t.index).all);
    say(`thatch.bin: ${pieces.length / 10} pieces of ${t.index.length / 3} triangles`);

    // --- What Node works out from it.
    const nest = new Nest(y0), walls = wallsFile(nest, exact.without(mound).at);
    files.set('walls.bin', walls.file);
    say(`walls.bin: ${walls.report.pieces} pieces, ${walls.report.corners} corners, ${walls.report.triangles} triangles`);
    files.set('rig.json', `${lines(rig)}\n`);
    const { data, poses, feet, report } = record(soft, exact, nest, rig);
    files.set('walks.json', `${lines(data)}\n`);
    report.forEach(say);

    // --- The copies of closed code against the running game.
    const plant = await ask(page, 'checkPlant', feet), pose = await ask(page, 'checkPose', rig, poses);
    say(`plant against the game, ${feet.length} feet: largest distance ${plant.off.toExponential(1)}; ${plant.wood} on wood left out, ${plant.missed} found nothing`);
    say(`poses against the game, ${poses.length}: joints ${pose.joints.toExponential(1)}, axes ${pose.axes.toExponential(1)}, resting feet ${pose.home.toExponential(1)}`);
    if (Math.max(plant.off, pose.joints, pose.axes, pose.home) > SAME || plant.wood > feet.length / 20) throw new Error('A copy in tools/unreal-export differs from the game');
  } finally { await close(); }
  for (const [name, data] of files) { writeFileSync(join(root, 'unreal/Data', name), data); say(`${name}: ${(Buffer.byteLength(data) / 1e6).toFixed(2)} MB`); }
}
