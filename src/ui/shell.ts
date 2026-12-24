import { Autosave, SaveBook, type Reading, type SaveData } from '../game/save';
import type { Session } from '../game/session';
import type { Save, Settings } from '../game/storage';
import type { Controls } from '../input/controls';
import { Hud } from './hud';
import { Menu } from './menu';
import { showFailure } from './notices';
import { MESSAGE, NOTE, questLine, SOUND } from './texts';

export interface ShellOptions {
  settings: Save;
  controls: Controls;
  /** Null for `?play`: nothing is read or written. */
  book: SaveBook | null;
  /** What the book held when the page was opened. */
  reading: Reading;
  /** The game that stands behind the first page: the saved colony, or a new one. */
  run: Session;
  /** Puts another colony into the world; without data a new one. */
  begin(from?: SaveData): Session;
}

/** Leads from page to page and back into the game, and keeps the colony saved. */
export class Shell {
  readonly hud = new Hud();
  /** `title`: no game has begun in this visit yet. */
  state: 'loading' | 'title' | 'paused' | 'play' = 'loading';
  prefs: Settings;
  private readonly menu: Menu;
  private run: Session;
  private auto: Autosave | null = null;
  /** The game in memory is the saved colony or was begun; otherwise it is only scenery. */
  private real: boolean;
  /** A save lies there that could neither be read nor copied. */
  private guarded: boolean;
  private note = '';
  private complained = false;
  private mute = false;

  constructor(private readonly o: ShellOptions) {
    this.prefs = o.settings.settings;
    this.run = o.run;
    this.real = o.reading.kind === 'colony';
    this.guarded = o.reading.kind === 'broken' && !o.reading.kept;
    if (o.reading.kind === 'broken') this.note = o.reading.kept ? NOTE.broken : NOTE.lost;
    this.menu = new Menu({ proceed: () => { this.play(); }, keep: () => { this.run.seeChapter(); this.play(); }, leave: () => { this.run.seeChapter(); this.save(); this.open(); }, fresh: () => { this.fresh(); }, settings: () => this.prefs, change: (s) => { this.change(s); }, soundless: () => this.mute });
    this.change({}, false);
    o.controls.onLeave = () => { if (this.run.ended) this.over(); else this.pause(); };
    o.controls.onMute = () => { this.change({ muted: !this.prefs.muted }); this.hud.tellSound(this.prefs.muted ? SOUND.off : SOUND.on); };
    addEventListener('keydown', (e) => { if (e.code === 'Enter' && !e.repeat && this.state === 'play' && this.run.ended) { e.preventDefault(); this.over(); } });
    // The page may never be seen again after this.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.save(); });
    addEventListener('pagehide', () => { this.save(); });
  }

  get playing(): boolean { return this.state === 'play'; }

  /** There is no sound in this visit, whatever is set. */
  set soundless(none: boolean) { this.mute = none; this.menu.sync(); }

  /** The first pictures are drawn. */
  ready(): void {
    if (this.o.book) { this.state = 'title'; this.open(); } else this.play(false);
  }

  change(s: Partial<Settings>, keep = true): void {
    this.prefs = { ...this.prefs, ...s };
    document.documentElement.toggleAttribute('data-still', this.prefs.reducedMotion);
    if (keep) this.o.settings.settings = this.prefs;
    this.menu.sync();
  }

  /** After every tick of the rules. */
  tick(): void {
    this.hud.tick(this.run);
    this.report(this.auto?.step() ?? null);
    if (this.run.chapterEnds && this.playing) this.finish();
  }

  /** The chapter is over: its page stands over the standing game, once in a colony. */
  private finish(): void {
    const { run } = this, { end } = run;
    if (!end) return;
    this.state = 'paused';
    this.hud.shown = this.o.controls.active = false;
    this.menu.finish({ seconds: end.playS, births: end.births, deaths: end.deaths, side: end.sideDone, ants: run.ants, food: run.playerDeliveries + run.colony.deliveries, ticks: run.enemy.killed });
  }

  graphicsLost(): void { this.save(); this.state = 'paused'; this.o.controls.active = false; showFailure('graphics'); }

  private play(byHand = true): void {
    this.real = true; this.note = '';
    this.auto ??= this.o.book && new Autosave(this.o.book, this.run);
    this.menu.close();
    this.state = 'play';
    this.hud.shown = this.o.controls.active = true;
    if (byHand) void this.o.controls.lock().then((locked) => { if (!locked && this.playing) this.hud.tell('mouse'); });
  }

  private pause(): void {
    this.state = 'paused';
    this.hud.shown = this.o.controls.active = false;
    this.save();
    if (this.run.battle === 'on') this.note = NOTE.battle;
    this.open();
  }

  private open(): void {
    const { run, real } = this;
    this.menu.open({ colony: real ? { ants: run.ants, seconds: run.seconds, quest: questLine(run.quests) } : null, ask: real ? 'replace' : this.guarded ? 'lose' : null, title: this.state === 'title', note: this.note });
  }

  /** What stands behind the page is already new if no game has begun and nothing was saved. */
  private fresh(): void {
    this.o.book?.giveUp(); this.guarded = false;
    if (this.real) this.renew();
    this.play();
  }

  private renew(): void { this.auto = null; this.run = this.o.begin(); this.hud.forget(); }

  /** The colony has died out. */
  private over(): void {
    this.o.book?.clear();
    this.renew();
    this.real = false;
    this.state = 'title';
    this.hud.shown = this.o.controls.active = false;
    this.open();
  }

  private save(): void { this.report(this.auto?.now() ?? null); }

  private report(done: boolean | null): void {
    if (done === null) return;
    const { settings } = this.o, { hintsDone } = settings;
    if (done) { if (!hintsDone.includes('saved')) { settings.hintsDone = [...hintsDone, 'saved']; if (this.playing) this.hud.tell('saved'); else this.note = MESSAGE.saved; } return; }
    if (this.complained) return;
    this.complained = true;
    if (this.playing) this.hud.tell({ text: NOTE.unsaved }); else this.note = NOTE.unsaved;
  }
}
