import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const sheets = readdirSync('src/ui').filter((f) => f.endsWith('.css'));
/** Without comments and names of its own; what is left of a colour is a colour. */
const plain = (f: string) => readFileSync(`src/ui/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[\w-]+/g, '');

it('only tokens.css holds colours (U15)', () => {
  expect(sheets).toEqual(expect.arrayContaining(['tokens.css', 'ui.css', 'pages.css', 'hud.css']));
  const colour = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(|[:\s,(](?:black|white|red|green|blue|yellow|orange|gr[ae]y|brown|gold)\b(?!-)/gi;
  for (const f of sheets) expect([f, plain(f).match(colour)], f).toEqual([f, f === 'tokens.css' ? expect.anything() : null]);
});
it('nothing is smaller than 20 of the sizes at 1280×720, and no size of letters is in pixels', () => {
  for (const f of sheets) for (const [, size] of plain(f).matchAll(/font(?:-size)?:[^;]*?([\d.]+)rem/g)) expect(Number(size), f).toBeGreaterThanOrEqual(1.25);
  for (const f of sheets) expect(plain(f), f).not.toMatch(/font(?:-size)?:[^;]*\dpx/);
});
it('the read-out keeps its own scale', () => { expect(plain('hud.css')).not.toMatch(/\drem\b/); });
