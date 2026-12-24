import type { Page } from '@playwright/test';

/** What stands behind letters or signs, in points of the window, and their own colour. */
export interface Sign { what: string; colour: string; opacity: number; boxes: { x: number; y: number; w: number; h: number }[] }
export type Ground = 'white' | 'black' | 'real';

/** Puts a plain ground in the place of the forest, and stops everything that moves by style. */
export async function ground(page: Page, kind: string): Promise<void> {
  await page.evaluate((k) => {
    document.getElementById('test-ground')?.remove(); const s = document.createElement('style'); s.id = 'test-ground';
    s.textContent = `*, *::before, *::after { transition: none !important; animation: none !important; } ${k === 'real' ? '' : `canvas:not(.hud canvas) { opacity: 0 !important; } html, body { background: ${k} !important; }`}`; document.head.append(s);
  }, kind);
}

/** All letters that are seen now, and the sign of the focus: the drop of the trail, or the ring round a switch or slider. */
const signs = (page: Page) => page.evaluate(() => {
  const opacity = (e: Element | null) => { let o = 1; for (; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; }, box = (r: DOMRect) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
  const letters: Sign[] = [], focus: Sign[] = [];
  for (const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); w.nextNode();) {
    const e = w.currentNode.parentElement!, text = w.currentNode.textContent!.trim(); if (!text || e.closest('.sr, .hidden, script, style') || getComputedStyle(e).visibility !== 'visible') continue;
    const r = document.createRange(); r.selectNodeContents(w.currentNode); const boxes = [...r.getClientRects()].filter((q) => q.width > 1 && q.height > 1 && q.right > 0 && q.bottom > 0 && q.left < innerWidth && q.top < innerHeight).map(box), o = opacity(e);
    if (boxes.length && o) letters.push({ what: text, colour: getComputedStyle(e).color, opacity: o, boxes });
  }
  const amber = getComputedStyle(document.documentElement).getPropertyValue('--amber').trim(), at = document.activeElement, drop = document.querySelector('.trail path');
  if (drop) focus.push({ what: 'drop of the trail', colour: amber, opacity: 1, boxes: [box(drop.getBoundingClientRect())] });
  if (at?.matches('.row input')) {
    const { x, y, w, h } = box(at.getBoundingClientRect()), s = getComputedStyle(at), wide = parseFloat(s.outlineWidth), far = parseFloat(s.outlineOffset) + wide;
    focus.push({ what: `ring round ${(at as HTMLElement).dataset.testid}`, colour: s.outlineColor, opacity: 1, boxes: [{ x: x - far, y: y - far, w: w + 2 * far, h: wide }, { x: x - far, y: y + h + far - wide, w: w + 2 * far, h: wide }] });
  }
  return { letters, focus };
});

/** Contrast of each sign with the worst twentieth of the points behind it. */
export async function against(page: Page, all: Sign[]): Promise<{ what: string; contrast: number }[]> {
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  return page.evaluate(async ([data, list]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob()), c = new OffscreenCanvas(image.width, image.height), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(image, 0, 0);
    const one = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!, light = (r: number, gr: number, b: number) => { const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gr) + 0.0722 * f(b); };
    return list.map(({ what, colour, opacity, boxes }) => {
      one.clearRect(0, 0, 1, 1); one.fillStyle = colour; one.fillRect(0, 0, 1, 1); const [r, gr, b, a] = one.getImageData(0, 0, 1, 1).data, share = (a / 255) * opacity, found: number[] = [];
      for (const { x, y, w, h } of boxes) {
        const left = Math.max(0, Math.floor(x)), top = Math.max(0, Math.floor(y)), wide = Math.min(image.width, Math.ceil(x + w)) - left, high = Math.min(image.height, Math.ceil(y + h)) - top; if (wide < 1 || high < 1) continue;
        const d = g.getImageData(left, top, wide, high).data;
        for (let i = 0; i < d.length; i += 4) { const mix = (v: number, under: number) => v * share + under * (1 - share), l = light(mix(r, d[i]), mix(gr, d[i + 1]), mix(b, d[i + 2])), m = light(d[i], d[i + 1], d[i + 2]); found.push((Math.max(l, m) + 0.05) / (Math.min(l, m) + 0.05)); }
      }
      found.sort((p, q) => p - q); const worst = found.slice(0, Math.max(1, Math.ceil(found.length / 20)));
      return { what, contrast: worst.reduce((s, v) => s + v, 0) / worst.length };
    });
  }, [png, all] as const);
}

/** Measures everything that can be read now. @returns the lowest contrast of letters and of the focus, and what is too weak */
export async function measure(page: Page): Promise<{ letters: number; focus: number; count: number; weak: string[] }> {
  const { letters, focus } = await signs(page);
  await page.evaluate(() => { const s = document.createElement('style'); s.id = 'test-clear'; s.textContent = '* { color: transparent !important; -webkit-text-fill-color: transparent !important; outline-color: transparent !important; } .trail { visibility: hidden !important; }'; document.head.append(s); });
  const found = await against(page, [...letters, ...focus]); await page.evaluate(() => { document.getElementById('test-clear')!.remove(); });
  const text = found.slice(0, letters.length), sign = found.slice(letters.length), low = (l: typeof found) => Math.min(Infinity, ...l.map((x) => x.contrast));
  return { letters: low(text), focus: low(sign), count: text.length, weak: [...text.filter((x) => x.contrast < 4.5), ...sign.filter((x) => x.contrast < 3)].map((x) => `${x.what}: ${x.contrast.toFixed(2)}`) };
}
