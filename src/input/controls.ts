export interface Intent { right: number; ahead: number; sprint: boolean; bite: boolean; drop: boolean; scent: boolean; smell: boolean; climb: boolean }

/** Keyboard and mouse. The mouse steers the camera once the picture has been clicked. */
export class Controls {
  private readonly keys = new Set<string>();
  private dx = 0;
  private dy = 0;
  private wheel = 0;
  private dropped = false;
  private switched = false;
  private climbed = false;

  constructor(private readonly view: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyQ' && !e.repeat) this.dropped = true;
      if (e.code === 'KeyC' && !e.repeat) this.climbed = true;
      if (e.code === 'KeyV' && !e.repeat) this.switched = true;
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); });
    view.addEventListener('click', () => { void view.requestPointerLock(); });
    addEventListener('mousemove', (e) => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    view.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += e.deltaY; }, { passive: false });
  }

  get locked(): boolean { return document.pointerLockElement === this.view; }

  private down(...codes: string[]): number { return codes.some((c) => this.keys.has(c)) ? 1 : 0; }

  /** Held keys now. */
  read(): Intent {
    const drop = this.dropped, climb = this.climbed;
    this.dropped = this.climbed = false;
    return {
      right: this.down('KeyD', 'ArrowRight') - this.down('KeyA', 'ArrowLeft'), ahead: this.down('KeyW', 'ArrowUp') - this.down('KeyS', 'ArrowDown'),
      sprint: !!this.down('ShiftLeft', 'ShiftRight'), bite: !!this.down('KeyE'), drop, scent: !!this.down('Space'), smell: !!this.down('KeyF'), climb,
    };
  }

  /** Whether the view key was pressed since the last call. */
  switchView(): boolean { const s = this.switched; this.switched = false; return s; }

  /** Mouse movement since the last call. */
  mouse(): { dx: number; dy: number; wheel: number } {
    const m = { dx: this.dx, dy: this.dy, wheel: this.wheel };
    this.dx = this.dy = this.wheel = 0;
    return m;
  }
}
