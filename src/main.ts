import { startLookdev } from './render/lookdev';
import { startNestLife } from './render/nest-life';
import { startGame } from './render/play';

// The look test keeps its own addresses (?view=...&set=...); the queen, the nurse and the brood are at ?scene=nest-life; everything else is the game.
const params = new URLSearchParams(location.search);
(params.get('scene') === 'nest-life' ? startNestLife(params) : params.has('view') || params.has('set') ? startLookdev(params) : startGame(params)).catch((e: unknown) => {
  console.error(e);
  document.body.textContent = e instanceof Error ? e.message : String(e);
});
