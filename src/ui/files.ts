/** Every file that three.js fetches before the game begins. How many it knows of still grows while it loads, so the share that is there is counted by this list. `files.test.ts` holds it against the files that there are. */
const model = (id: string, ...pictures: string[]) => [`${id}.gltf`, `${id}.bin`, ...pictures.map((p) => `textures/${p}`)].map((f) => `/assets/models/${id}/${f}`);
const scans = (id: string, size = '2k') => ['arm', 'diff', 'nor_gl'].map((map) => `${id}_${map}_${size}.jpg`);
const ground = (id: string) => ['Diffuse', 'nor_gl', 'arm'].map((map) => `/assets/textures/${id}/${map}.jpg`);
export const FILES: readonly string[] = [
  ...['ant', 'beetle', 'brood', 'queen', 'spider', 'tick'].map((name) => `/${name}.glb`), '/assets/hdris/forest_slope.hdr', ...ground('forest_ground_04'), ...ground('mud_forest'),
  ...['stone_01', 'dry_branches_medium_01', 'bark_debris_01'].flatMap((id) => model(id, ...scans(id))), ...model('moss_01', ...scans('moss_01', '4k'), 'alpha.png'), ...model('weed_plant_02', ...scans('weed_plant_02'), 'alpha.png'),
];

/** Counts the files that have come. */
export class Arrivals {
  private readonly there = new Set<string>();

  /** One has come; some are asked for more than once, and count once. @returns the share of loading that is done. It is below 1 even with all of them: the first pictures are still to be drawn */
  add(url: string): number {
    if (FILES.includes(url)) this.there.add(url);
    return this.there.size / (FILES.length + 1);
  }
}
