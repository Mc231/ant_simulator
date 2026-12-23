import { startLookdev } from './render/lookdev';
import { startGame } from './render/play';

// The look test keeps its own addresses (?view=...&set=...); everything else is the game.
const params = new URLSearchParams(location.search);
(params.has('view') || params.has('set') ? startLookdev(params) : startGame(params)).catch((e: unknown) => {
  console.error(e);
  document.body.textContent = e instanceof Error ? e.message : String(e);
});
