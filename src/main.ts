import { startLookdev } from './render/lookdev';
import { startWalk } from './render/walk';

const params = new URLSearchParams(location.search);
(params.has('walk') ? startWalk(params) : startLookdev(params)).catch((e: unknown) => {
  console.error(e);
  document.body.textContent = e instanceof Error ? e.message : String(e);
});
