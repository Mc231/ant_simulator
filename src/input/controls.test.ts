import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controls } from './controls';

/** As much of a browser as keys and mouse need. */
const browser = () => { let focus = true; const window = new EventTarget(), document = Object.assign(new EventTarget(), { hasFocus: () => focus, pointerLockElement: null as object | null, exitPointerLock: () => { /* nothing */ } }), view = new EventTarget(); vi.stubGlobal('addEventListener', window.addEventListener.bind(window)); vi.stubGlobal('document', document); vi.stubGlobal('HTMLElement', EventTarget); return { window, document, view, focus: (on: boolean) => { focus = on; } }; };

describe('a window that loses the focus (R4-5)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const make = () => { const b = browser(), c = new Controls(b.view as unknown as HTMLElement); let left = 0; c.onLeave = () => { left++; c.active = false; }; c.active = true; return { ...b, c, left: () => left, blur: () => { b.window.dispatchEvent(new Event('blur')); vi.advanceTimersByTime(1000); } }; };
  it('leaves play, once, also without the lock of the mouse', () => { const m = make(); m.focus(false); m.blur(); expect(m.left()).toBe(1); m.blur(); expect(m.left()).toBe(1); });
  it('goes on when the focus is there again at once, as when the mouse is taken', () => { const m = make(); m.blur(); expect(m.left()).toBe(0); expect(m.c.active).toBe(true); });
  it('means nothing on a page', () => { const m = make(); m.c.active = false; m.focus(false); m.blur(); expect(m.left()).toBe(0); });
  it('leaves once when the mouse is lost with it', () => { const m = make(); m.document.pointerLockElement = m.view; m.focus(false); m.window.dispatchEvent(new Event('blur')); m.document.pointerLockElement = null; m.document.dispatchEvent(new Event('pointerlockchange')); vi.advanceTimersByTime(1000); expect(m.left()).toBe(1); });
});

describe('the key for the goal', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('counts once per press, and is forgotten when a page opens', () => {
    const { window, view } = browser(), c = new Controls(view as unknown as HTMLElement), press = (repeat = false) => { window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyB', repeat })); };
    press(); c.active = true; expect(c.read().choose).toBe(false); press(); expect(c.read().choose).toBe(true); press(true); expect(c.read().choose).toBe(false); press(); c.active = false; c.active = true; expect(c.read().choose).toBe(false);
  });
});
