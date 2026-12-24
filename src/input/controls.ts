export interface Intent { right: number; ahead: number; sprint: boolean; bite: boolean; drop: boolean; scent: boolean; smell: boolean; climb: boolean; acid: boolean; alarm: boolean; track: boolean; wait: boolean; choose: boolean }

/** Whether letters go into a text there. */
const writes = (at: EventTarget | null) => at instanceof HTMLElement && (at.isContentEditable || at.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button])'));

/** Milliseconds after which a lost focus counts: it comes back at once when the browser only passes it round, as while it hands over the mouse. */
const AWAY = 150;

/** Keyboard and mouse. The mouse steers the camera once the picture has been clicked. */
export class Controls {
  private readonly keys = new Set<string>();
  private dx = 0;
  private dy = 0;
  private wheel = 0;
  private dropped = false;
  private switched = false;
  private toggled = false;
  private climbed = false;
  private called = false;
  private sprayed = false;
  private tracked = false;
  private told = false;
  private chosen = false;
  /** A short tap counts even if the key is up again before the next tick; two in a row are kept apart by a tick without (`bit`: the last one had it). */
  private bitten = false;
  private bit = false;
  private button = false;
  private on = false;
  /** Esc was pressed in play, another window has the focus, or the browser took the mouse back, which is all it tells of an Esc while it held it. */
  onLeave: () => void = () => { /* nobody asked yet */ };
  /** The key for the sound was pressed, in play or on a page. */
  onMute: () => void = () => { /* nobody asked yet */ };

  constructor(private readonly view: HTMLElement) {
    addEventListener('keydown', (e) => {
      // The one key that works on every page. With Cmd it hides the window on a Mac.
      if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !writes(e.target)) this.onMute();
      if (!this.on) return;
      if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) this.onLeave(); return; }
      // It would move the focus out of the picture.
      if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) this.tracked = true; }
      if (e.code === 'KeyQ' && !e.repeat) this.dropped = true;
      if (e.code === 'KeyE' && !e.repeat) this.bitten = true;
      if (e.code === 'KeyC' && !e.repeat) this.climbed = true;
      if (e.code === 'KeyR' && !e.repeat) this.called = true;
      if (e.code === 'KeyX' && !e.repeat) this.sprayed = true;
      if (e.code === 'KeyG' && !e.repeat) this.told = true;
      if (e.code === 'KeyB' && !e.repeat) this.chosen = true;
      if (e.code === 'KeyT' && !e.repeat) this.toggled = true;
      if (e.code === 'KeyV' && !e.repeat) this.switched = true;
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => {
      this.clear();
      // Without the lock of the mouse nothing else tells that nobody is steering any more.
      setTimeout(() => { if (this.on && !document.hasFocus()) this.onLeave(); }, AWAY);
    });
    document.addEventListener('pointerlockchange', () => {
      if (!this.on && this.locked) document.exitPointerLock();
      else if (this.on && !this.locked) this.onLeave();
    });
    view.addEventListener('contextmenu', (e) => { e.preventDefault(); });
    addEventListener('mousedown', (e) => { if (this.on && e.button === 2) this.button = this.sprayed = true; });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.button = false; });
    view.addEventListener('click', () => { if (this.on) void this.lock(); });
    addEventListener('mousemove', (e) => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    view.addEventListener('wheel', (e) => { e.preventDefault(); if (this.on) this.wheel += e.deltaY; }, { passive: false });
  }

  get locked(): boolean { return document.pointerLockElement === this.view; }

  /** Whether keys and mouse steer the ant. Off while a page is open. */
  get active(): boolean { return this.on; }
  set active(on: boolean) { this.on = on; this.clear(); if (!on && this.locked) document.exitPointerLock(); }

  /** Asks for the mouse. The browser refuses without a key or click just before, and shortly after an Esc. */
  async lock(): Promise<boolean> { try { await this.view.requestPointerLock(); return true; } catch { return false; } }

  /** Forgets everything held or pressed. */
  private clear(): void {
    this.keys.clear();
    this.dx = this.dy = this.wheel = 0;
    this.button = this.dropped = this.switched = this.toggled = this.climbed = this.called = this.sprayed = this.tracked = this.told = this.chosen = this.bitten = this.bit = false;
  }

  private down(...codes: string[]): number { return codes.some((c) => this.keys.has(c)) ? 1 : 0; }

  /** Held keys now. */
  read(): Intent {
    const drop = this.dropped, climb = this.climbed, alarm = this.called, track = this.tracked, wait = this.told, choose = this.chosen, anew = this.bitten && this.bit, bite = !anew && (this.bitten || !!this.down('KeyE')), acid = this.sprayed || this.button || !!this.down('KeyX');
    this.dropped = this.climbed = this.called = this.sprayed = this.tracked = this.told = this.chosen = false;
    this.bitten = anew; this.bit = bite;
    return {
      right: this.down('KeyD', 'ArrowRight') - this.down('KeyA', 'ArrowLeft'), ahead: this.down('KeyW', 'ArrowUp') - this.down('KeyS', 'ArrowDown'),
      sprint: !!this.down('ShiftLeft', 'ShiftRight'), bite, drop, scent: !!this.down('Space'), smell: !!this.down('KeyF'), climb, acid, alarm, track, wait, choose,
    };
  }

  /** Left or right, for the automatic camera. */
  get steer(): number { return this.down('KeyD', 'ArrowRight') - this.down('KeyA', 'ArrowLeft'); }

  get ahead(): number { return this.down('KeyW', 'ArrowUp') - this.down('KeyS', 'ArrowDown'); }

  /** Whether the key for the automatic camera was pressed since the last call. */
  toggleAuto(): boolean { const t = this.toggled; this.toggled = false; return t; }

  /** Whether the view key was pressed since the last call. */
  switchView(): boolean { const s = this.switched; this.switched = false; return s; }

  /** Mouse movement since the last call. */
  mouse(): { dx: number; dy: number; wheel: number } {
    const m = { dx: this.dx, dy: this.dy, wheel: this.wheel };
    this.dx = this.dy = this.wheel = 0;
    return m;
  }
}
