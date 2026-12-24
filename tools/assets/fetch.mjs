// Downloads the CC0 Poly Haven assets in manifest.json into public/assets.
// `--lock` resolves URLs and checksums from the API into lock.json; a plain run uses only the lock file.
// `--fonts <folder>` downloads the sources of the fonts there instead; font.sh makes from them what is delivered with the game.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const here = import.meta.dirname;
const fonts = process.argv.includes('--fonts') ? process.argv[process.argv.indexOf('--fonts') + 1] : null;
if (fonts === undefined) throw new Error('--fonts needs a folder');
const outDir = fonts ? resolve(fonts) : resolve(here, '../../public/assets');
const lockPath = join(here, 'lock.json');
const headers = { 'User-Agent': 'asset-fetch' };
const md5 = (b) => createHash('md5').update(b).digest('hex');

async function lock() {
  const manifest = JSON.parse(readFileSync(join(here, 'manifest.json'), 'utf8'));
  const files = [];
  const add = (path, f) => files.push({ path, url: f.url, md5: f.md5, size: f.size });
  for (const [kind, items] of Object.entries(manifest)) {
    for (const [id, res] of Object.entries(items)) {
      const api = await (await fetch(`https://api.polyhaven.com/files/${id}`, { headers })).json();
      if (kind === 'textures') {
        for (const map of ['Diffuse', 'nor_gl', 'arm', 'Displacement']) add(`textures/${id}/${map}.jpg`, api[map][res].jpg);
      } else if (kind === 'models') {
        const g = api.gltf[res].gltf;
        add(`models/${id}/${id}.gltf`, g);
        for (const [p, f] of Object.entries(g.include ?? {})) add(`models/${id}/${p}`, f);
        // The glTF pictures are JPGs, so cut-out leaves need their transparency separately.
        if (api.Alpha) add(`models/${id}/textures/alpha.png`, api.Alpha[res].png);
      } else add(`hdris/${id}.hdr`, api.hdri[res].hdr);
    }
  }
  // Fonts are pinned by hand to a commit of their source.
  files.push(...JSON.parse(readFileSync(lockPath, 'utf8')).filter((f) => f.font));
  writeFileSync(lockPath, JSON.stringify(files, null, 1) + '\n');
}

if (process.argv.includes('--lock')) await lock();
const files = JSON.parse(readFileSync(lockPath, 'utf8')).filter((f) => !!f.font === !!fonts), host = fonts ? 'raw.githubusercontent.com' : 'dl.polyhaven.org';
let total = 0;
async function get(f) {
  const dest = resolve(outDir, f.path);
  if (!dest.startsWith(outDir + sep)) throw new Error(`Path outside the asset folder: ${f.path}`);
  if (new URL(f.url).hostname !== host) throw new Error(`Unexpected host: ${f.url}`);
  total += f.size;
  if (existsSync(dest) && md5(readFileSync(dest)) === f.md5) return;
  const res = await fetch(f.url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${f.url}`);
  const body = Buffer.from(await res.arrayBuffer());
  if (md5(body) !== f.md5) throw new Error(`Checksum mismatch: ${f.path}`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, body);
}
// Six downloads at a time.
const queue = [...files];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let f = queue.shift(); f; f = queue.shift()) await get(f);
}));
console.log(`${files.length} files, ${(total / 1e6).toFixed(1)} MB`);
