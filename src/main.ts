import { startLookdev } from './render/lookdev';

startLookdev(new URLSearchParams(location.search)).catch((e: unknown) => {
  console.error(e);
  document.body.textContent = e instanceof Error ? e.message : String(e);
});
