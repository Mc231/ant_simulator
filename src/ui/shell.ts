import { huntOf } from '../game/goals';
import { Hints } from '../game/hints';
import { Autosave, SaveBook, type Reading, type SaveData } from '../game/save';
import type { Session } from '../game/session';
import type { Save, Settings } from '../game/storage';
import type { Controls } from '../input/controls';
import { h } from './dom';
import { Hud } from './hud';
import { Menu } from './menu';
import { showFailure } from './notices';
import type { Ask } from './pages';
import { MESSAGE, NOTE, questLine, questNotes } from './texts';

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

/** Ticks between the death of the last ant and the page about it: 3 s in which nothing can be pressed. A hidden tab stops them. */
const DUSK = 90;

/** Leads from page to page and back into the game, and keeps the colony saved. */
export class Shell {
  readonly hud: Hud;
  /** `title`: no game has begun in this visit yet. `lost`: the graphics are gone, and nothing leads on from there but opening the page anew. */
  state: 'loading' | 'title' | 'paused' | 'play' | 'lost' = 'loading';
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
  /** This colony was told that another window has saved. */
  private warned = false;
  private mute = false;
  /** Ticks since the colony has died out. */
  private since = 0;
  private readonly dusk = h('div', { class: 'dusk', testid: 'dusk' });

  constructor(private readonly o: ShellOptions) {
    this.prefs = o.settings.settings;
    this.hud = new Hud(new Hints(o.settings.hintsDone, (seen) => { o.settings.hintsDone = [...new Set([...o.settings.hintsDone, ...seen])]; }));
    this.run = o.run;
    this.real = o.reading.kind === 'colony';
    this.guarded = o.reading.kind === 'broken' && !o.reading.kept;
    if (o.reading.kind === 'broken') this.note = o.reading.kept ? NOTE.broken : NOTE.lost;
    this.menu = new Menu({ proceed: () => { this.proceed(); }, ask: () => this.ask, keep: () => { this.run.seeChapter(); this.play(); }, leave: () => { this.run.seeChapter(); this.save(); this.open(); }, fresh: () => { this.fresh(); }, settings: () => this.prefs, change: (s) => { this.change(s); }, soundless: () => this.mute, again: () => { this.bury(); } });
    this.change({}, false);
    // Losing the mouse never ends anything but play.
    o.controls.onLeave = () => { if (!this.run.ended) this.pause(); };
    o.controls.onMute = () => { this.change({ muted: !this.prefs.muted }); this.hud.tellSound(!this.prefs.muted); };
    // While it gets dark there is no page yet, and the focus is to stay for it.
    addEventListener('keydown', (e) => { if (this.playing && this.run.ended && e.code === 'Tab') e.preventDefault(); });
    // The page may never be seen again after this.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.save(); });
    addEventListener('pagehide', () => { this.save(); });
  }

  get playing(): boolean { return this.state === 'play'; }
  /** The game in memory is a colony that somebody has, and not only scenery behind the main menu. */
  get settled(): boolean { return this.real; }

  /** There is no sound in this visit, whatever is set. */
  set soundless(none: boolean) { this.mute = none; this.menu.sync(); }

  /** The first pictures are drawn. */
  ready(): void {
    if (this.state !== 'loading') return;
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
    if (this.run.ended) this.darken(); else if (this.run.chapterEnds && this.playing) this.finish();
  }

  /** The colony has died out: it gets dark, without words and without keys, and then its page opens. The state stays `play`, so that its sound is heard. */
  private darken(): void {
    const { run } = this;
    if (!this.playing) return;
    if (this.since++ === 0) { this.hud.shown = this.o.controls.active = false; document.body.append(this.dusk); }
    if (this.since <= DUSK) return;
    this.state = 'paused';
    this.dusk.remove();
    this.menu.end({ seconds: run.seconds, food: run.playerDeliveries + run.colony.deliveries });
  }

  /** The chapter is over: its page stands over the standing game, once in a colony. */
  private finish(): void {
    const { run } = this, { end } = run;
    if (!end) return;
    this.state = 'paused';
    this.hud.shown = this.o.controls.active = false;
    this.menu.finish({ seconds: end.playS, births: end.births, deaths: end.deaths, side: end.sideDone, ants: run.ants, food: run.playerDeliveries + run.colony.deliveries, ticks: run.enemy.killed });
  }

  /** The page that was open goes, or its keys would still be heard, and so does all that is written over the picture. */
  graphicsLost(): void {
    if (this.state === 'lost') return;
    this.save();
    this.state = 'lost';
    this.hud.shown = this.o.controls.active = false;
    this.menu.close(); this.dusk.remove();
    showFailure('graphics');
  }

  /** The save of another window lies there, newer than what this one knows. */
  private get elsewhere(): boolean { return this.o.book?.changed ?? false; }
  /** What would be lost by a new colony. */
  private get ask(): Ask | null { return this.elsewhere ? 'other' : this.real ? 'replace' : this.guarded ? 'lose' : null; }

  /** Continue. On the main menu it leads to what is saved now: another window may have played on meanwhile. */
  private proceed(): void {
    if (this.state === 'title' && this.elsewhere && !this.reread()) { this.open(); return; }
    this.play();
  }

  /** Puts the colony that is saved now behind the main menu. @returns whether there is one */
  private reread(): boolean {
    const reading = this.o.book!.read();
    this.real = reading.kind === 'colony'; this.guarded = reading.kind === 'broken' && !reading.kept;
    this.note = reading.kind !== 'broken' ? '' : reading.kept ? NOTE.broken : NOTE.lost;
    this.renew(reading.kind === 'colony' ? reading.data : undefined);
    return this.real;
  }

  private play(byHand = true): void {
    if (this.state === 'lost') return;
    this.real = true; this.note = '';
    this.auto ??= this.o.book && new Autosave(this.o.book, this.run);
    this.menu.close();
    this.state = 'play';
    this.hud.shown = this.o.controls.active = true;
    if (byHand) void this.o.controls.lock().then((locked) => { if (!locked && this.playing) this.hud.refused(); });
  }

  private pause(): void {
    if (!this.playing) return;
    this.state = 'paused';
    this.hud.shown = this.o.controls.active = false;
    this.save();
    if (this.run.battle === 'on') this.note = NOTE.battle;
    this.open();
  }

  private open(): void {
    if (this.state === 'lost') return;
    if (this.state === 'paused' && this.elsewhere) this.note = NOTE.otherPaused;
    const { run, real } = this, { quests } = run, hunt = huntOf(run);
    this.menu.open({
      colony: real ? { ants: run.ants, young: run.brood.young.length, food: run.store.total, seconds: run.seconds, quest: questLine(quests, hunt), quests: questNotes(quests, hunt) } : null,
      title: this.state === 'title', note: this.note,
    });
  }

  /** What stands behind the page is already new if no game has begun and nothing was saved. */
  private fresh(): void {
    this.o.book?.giveUp(); this.guarded = false;
    if (this.real) this.renew();
    this.play();
  }

  private renew(from?: SaveData): void { this.auto = null; this.since = 0; this.warned = false; this.run = this.o.begin(from); this.hud.forget(); }

  /** The one place that deletes a save: its button on the page of the colony that has died out. What another window has saved stays, and is offered. */
  private bury(): void {
    const gone = this.o.book?.clear() ?? true;
    this.state = 'title';
    if (!gone && this.elsewhere) { if (this.reread()) this.note = NOTE.kept; } else { this.renew(); this.real = false; this.note = gone ? '' : NOTE.undeleted; }
    this.open();
  }

  private save(): void { this.report(this.auto?.now() ?? null); }

  private report(done: boolean | null): void {
    if (done === null) return;
    const { settings } = this.o, { hintsDone } = settings;
    if (done) { if (!hintsDone.includes('saved')) { settings.hintsDone = [...hintsDone, 'saved']; if (this.playing) this.hud.tell('saved'); else this.note = MESSAGE.saved; } return; }
    if (this.elsewhere) { if (!this.warned && this.playing) { this.warned = true; this.hud.tell({ text: NOTE.other }); } return; }
    if (this.complained) return;
    this.complained = true;
    if (this.playing) this.hud.tell({ text: NOTE.unsaved }); else this.note = NOTE.unsaved;
  }
}
