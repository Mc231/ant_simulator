import { DefaultLoadingManager } from 'three/webgpu';
import { startLookdev } from './render/lookdev';
import { startNestLife } from './render/nest-life';
import { startGame } from './render/play';
import { startSpider } from './render/spider-scene';
import { Arrivals } from './ui/files';
import { showFailure, showLoading } from './ui/notices';

/** The game with its first screen and what may go wrong on the way. */
async function game(params: URLSearchParams): Promise<void> {
  if (!(await navigator.gpu?.requestAdapter())) { showFailure('gpu'); return; }
  const loading = showLoading(), files = new Arrivals();
  DefaultLoadingManager.onProgress = (url) => { loading.progress(files.add(url)); };
  try { await startGame(params, loading.end); } catch (e) { console.error(e); showFailure('files'); }
}

// The look test keeps its own addresses (?view=...&set=...); the queen, the nurse and the brood are at ?scene=nest-life, the spider at ?scene=spider; everything else is the game.
const params = new URLSearchParams(location.search);
(params.get('scene') === 'nest-life' ? startNestLife(params) : params.get('scene') === 'spider' ? startSpider(params) : params.has('view') || params.has('set') ? startLookdev(params) : game(params)).catch((e: unknown) => {
  console.error(e);
  document.body.textContent = e instanceof Error ? e.message : String(e);
});
