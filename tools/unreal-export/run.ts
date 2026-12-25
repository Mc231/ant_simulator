/**
 * Writes `unreal/Data` anew from the web version (docs/specs/unreal-scene.md §3): `npm run unreal:export`.
 * One Vite server gives the sources to Node and to the page, so that both run the very same code of the game.
 */
import { createServer as listen, type AddressInfo } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** A port that nobody uses. */
const port = await new Promise<number>((done, fail) => { const s = listen(); s.once('error', fail); s.listen(0, '127.0.0.1', () => { const { port: free } = s.address() as AddressInfo; s.close(() => { done(free); }); }); });
const server = await createServer({ root, cacheDir: 'node_modules/.vite-unreal', logLevel: 'warn', server: { port, strictPort: true, watch: null, hmr: false } });
try {
  await server.listen();
  const { exportAll } = await server.ssrLoadModule('/tools/unreal-export/export.ts') as typeof import('./export');
  await exportAll(root, `http://localhost:${port}`);
} finally { await server.close(); }
