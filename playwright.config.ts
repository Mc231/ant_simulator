import { createServer, type AddressInfo } from 'node:net';
import { defineConfig } from '@playwright/test';

/** A port that nobody uses. Workers read this file again and must get the same one, so it is kept in the environment. */
const free = () => new Promise<number>((done, fail) => { const s = createServer(); s.once('error', fail); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => { done(port); }); }); });

// E2E_URL tests a server that is already running, for example http://localhost:5199. Only a dev server has the hook window.__ant.
if (!process.env.E2E_URL) process.env.E2E_PORT ??= String(await free());
const port = process.env.E2E_PORT, baseURL = process.env.E2E_URL ?? `http://localhost:${port}`;

export default defineConfig({
  // Measurements take minutes and want the computer for themselves, so they run only when asked for.
  // One worker, so that never more than one window draws: with two of them the display service of the Mac hung, and macOS ended the login session (B-20 in docs/roadmap.md).
  testDir: 'e2e', testMatch: process.env.BENCH ? '*.bench.ts' : '*.spec.ts', workers: 1, fullyParallel: true, timeout: 45_000, expect: { timeout: 10_000 }, reporter: 'list', forbidOnly: true,
  // Headed, so that WebGPU uses the real graphics card. Without the loudspeaker: Web Audio runs all the same, and the tests of the sound listen inside it.
  // The trace of a failed test keeps its steps and the page, but no film: for that Chrome would copy, shrink and pack picture after picture of every test, also of those that pass.
  use: { baseURL, channel: 'chrome', headless: false, viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--mute-audio'] }, trace: { mode: 'retain-on-failure', screenshots: false } },
  webServer: process.env.E2E_URL ? undefined : { command: `npx vite --port ${port} --strictPort`, url: baseURL, env: { VITE_CACHE: 'node_modules/.vite-e2e' }, timeout: 60_000 },
});
