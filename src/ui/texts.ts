import type { Hunt } from '../game/goals';
import { NAMES } from '../game/lines';
import { QUEST_IDS, type QuestId } from '../game/quest-data';
import type { Quests } from '../game/quests';

/** Every text of the screens and the read-out. Spoken lines are in `game/lines.ts`. */
export const NAME = 'Ant Simulator';

export const START = { continue: 'Continue', fresh: 'New colony', settings: 'Settings', keys: 'Keys' };
/** The first page when it stands over a game. */
export const PAUSE = { title: 'Paused', colony: 'Your colony', ants: 'Ants', young: 'Young', food: 'Food' };
export const ASK = {
  replace: { title: 'Start a new colony?', text: (ants: number) => `This replaces your colony of ${ants} ${ants === 1 ? 'ant' : 'ants'}`, yes: 'Replace', no: 'Cancel' },
  /** Another window has saved since. Without an own colony it is only that one. */
  other: { title: 'Start a new colony?', text: (ants: number) => (ants ? `This replaces your colony of ${antsOf(ants)} and the one that another window has saved` : 'This replaces the colony that another window has saved'), yes: 'Replace', no: 'Cancel' },
  lose: { title: 'Start a new colony?', text: () => 'The old save cannot be kept. Start anyway?', yes: 'Start anyway', no: 'Cancel' },
};
export const SETTINGS = { title: 'Settings', camera: 'Camera and mouse', comfort: 'Comfort', sound: 'Sound', on: 'On', off: 'Off', follows: 'Follows you and the nest trail. A and D steer', autoCamera: 'Automatic camera', sensitivity: 'Mouse sensitivity', invertY: 'Invert mouse up and down', reducedMotion: 'Reduced motion', volume: 'Volume', music: 'Music', muted: 'Mute', back: 'Back' };
export const SOUND = { on: 'Sound on', off: 'Sound off', none: 'Sound is not available in this browser' };
export const NOTE = {
  broken: 'The saved colony could not be read. A copy was kept',
  lost: 'The saved colony could not be read, and no copy of it could be made',
  unsaved: 'Saving does not work in this browser',
  battle: 'In a fight the colony is not saved',
  other: 'Another window has saved a colony since. This one is no longer saved',
  /** On the pause, where there is time to do it. */
  otherPaused: 'Another window has saved a colony since. This one is no longer saved. Reload the page to play that one',
  kept: 'Another window has saved a colony since. It was kept',
  undeleted: 'The old colony could not be deleted. It will be back when the page is opened again',
};
export const FAILED = {
  gpu: { title: 'This game needs WebGPU', text: 'Please use a current desktop version of Chrome.' },
  files: { title: 'Could not load the game files', text: 'Check your connection and try again.', button: 'Retry' },
  graphics: { title: 'Graphics were reset', text: 'The graphics card stopped answering. Your colony goes on from its last save.', button: 'Reload' },
};
export const LOADING = 'Loading the forest';

/** The page of the keys, in its order. Keys stand in braces. */
export const KEYS = {
  title: 'Keys', back: 'Back',
  groups: [
    [['Move', [['{W} {S}', 'Walk'], ['{A} {D}', 'Turn'], ['{Shift}', 'Run'], ['{Mouse}', 'Look, after a click'], ['{C}', 'Climb grass, let go'], ['{V}', 'View from behind'], ['{T}', 'Automatic camera'], ['{B}', 'Choose where the trail leads']]],
      ['Work', [['{E}', 'Talk, bite, take food, dig, eat'], ['{Q}', 'Put down'], ['{Space}', 'Lay a scent trail'], ['{F}', 'Smell trails, and the way in the nest']]]],
    [['Together', [['{R}', 'Call for help, also to dig'], ['{G}', 'Nettle waits, or comes'], ['{X} or {Right mouse}', 'Spray acid']]],
      ['Game', [['{Tab}', 'Next quest'], ['{M}', 'Sound on or off'], ['{Esc}', 'Pause']]]],
  ],
} as const;

// In all words below keys stand in braces too: they are drawn as caps, and read out without the braces.
/** First steps, at the lower edge. */
export const HINTS = { mouse: 'Click to look with the mouse', move: '{W} and {S} walk, {A} and {D} turn', scent: 'Hold {Space} on the way home. Your sisters follow the trail', goal: '{B} chooses where the trail leads', menu: '{Esc} menu and keys' };
/** Without the braces. */
export const bare = (text: string): string => text.replace(/[{}]/g, '');
/** Body and colony. */
export const STATE = { health: 'Health', energy: 'Energy', acid: 'Acid', low: 'low', hungry: 'hungry', ants: 'Ants', young: 'Young', food: ['Food', ' in the nest'] };
/** Until the first talk of a new colony. */
export const GUIDE = 'Your queen wants to speak to you. Follow the star';
export const GUIDE_DOOR = 'Your queen waits below. Walk down into the nest';
export const GUIDE_INSIDE = 'Hold {W} and follow the glowing trail to your queen';
/** The same while the trail leads to a goal that the player has chosen. */
export const GUIDE_TRAIL = 'Hold {W} and follow the glowing trail';
/** While the ways of the nest are smelled. */
export const SIGNPOSTS = { line: 'The line leads to your goal.', ways: { out: 'Green arrows: out.', /** The second line begins here. */ store: 'Amber: store.', nursery: 'White: nursery.', queen: 'Violet: queen' } };
/** In quest M2: on the way to room D, and in it. */
export const WAY_TO_DIG = 'The new room lies behind the guard room';
export const HELPERS = '{R} calls others to dig with you';
/** For whoever has come in along the ceiling and cannot find the queen or the nurse. */
export const BELOW = (name: string) => `${name} is on the floor of this room. Walk down a wall`;
export const PROMPT = { talk: (name: string) => `{E} to talk to ${name}`, take: 'Hold {E} to bite', biting: 'Biting', pickup: '{E} to pick up', eat: '{E} to eat', enemy: (percent: number) => `{E} to bite. Tick ${percent}%`, letGo: '{C} to let go', climb: '{C} to climb the grass', carry: 'Carry it down into the nest', dig: 'Hold {E} to dig', digging: (share: number) => `Digging ${Math.round(share * 100)}%` };
/** Nettle, once she goes with the player. */
export const COMPANION = { hint: '{G} Nettle waits, or comes', waits: 'Nettle waits here', comes: 'Nettle comes with you', name: NAMES.nettle, still: ', waits', down: 'Nettle is hurt. She comes back' };
/** With soil in the mandibles, by where it has to go. */
export const SOIL = { out: 'Carry the soil outside', farther: 'Too close to the entrance', here: '{Q} to drop the soil here' };
export const NOTICE = { empty: 'The store is empty', full: 'Not hungry', loaded: '{Q} to drop, then bite', 'no-acid': 'No acid left. It fills up slowly, faster in the nest', 'no-soil': 'Nothing left to dig', near: 'Too close to the entrance. Pick it up and carry it farther', nobody: 'Nobody is free to help', enough: 'They are digging already' };
export const DYING = 'This ant has died. You go on as another one';
export const ENDED = { title: 'The colony has died out', text: (minutes: number, food: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, ${food} food brought in`, button: 'Start again' };
export const WARNING = { ridden: 'A tick is on you. Sprint to shake it off', lurks: 'You smell a tick in the grass above you', ticks: 'Ticks are armoured. Spray acid (right mouse button) to turn one over. {R} calls for help' };
export const FLASH = { strike: 'Hit!', clank: 'Armour. Get behind it or use acid', alarm: 'Help is coming', help: 'They come to dig', dump: 'One load less',  shaken: 'It fell off! Attack now', dead: 'Tick killed. Take its meat', auto: 'Automatic camera on', manual: 'Automatic camera off' };
/** The fight with Longshadow. */
export const BOSS = {
  name: 'Longshadow', hold: 'Hold {E} to bite', blind: 'Acid in its eyes! It cannot see you', rally: 'They run back to its legs',
  alert: { lifts: 'It lifts its legs. Run!', leaps: 'It will jump. Move!', held: 'It is held! Bite!' },
  advice: { breathes: 'Something large is breathing', leaving: 'You are leaving the fight. Go back, or it is lost', alone: 'You cannot win alone. Run, and ask Old Bark for a march', few: 'Too few are left to hold it. Run to the nest', call: 'They let go. {R} calls them back to its legs', behind: 'Stay behind it until they hold its legs' },
  /** A bite that did next to nothing. */
  hard: { leaving: 'You are leaving the fight. Go back, or it is lost', alone: 'Its hide is too hard for one ant. Run, and ask Old Bark for a march', few: 'Its hide is too hard, and too few are left. Run to the nest', call: 'Its hide is too hard now. Press {R}, so that they hold its legs', behind: 'Its hide is too hard now. Bite when they hold its legs' },
  told: { march: 'Twelve march with you. Follow the star to Longshadow', 'march-late': 'The others are still on their way home. Ask Old Bark again when they are back', 'march-over': 'The march is over. Ask Old Bark for another', 'bark-down': 'Old Bark is hurt and must sit down', 'boss-lost': 'The fight is lost. Longshadow heals. Ask Old Bark for another march', 'boss-dead': 'Longshadow is dead' },
};
export const CHAPTER = {
  title: 'Chapter 1 complete', next: 'Chapter 2 is still to come', keep: 'Keep playing', start: 'Save and go to the menu',
  figures: { time: 'Playing time', ants: 'Ants', births: 'Born', deaths: 'Died', food: 'Food brought in', ticks: 'Ticks killed', side: 'Side quests done' },
};
export const MESSAGE = { born: 'A new ant is born', saved: 'The colony is saved', grown: 'The room is larger now' };
/** What the key does in the talk box. */
export const TALK = { next: 'next', close: 'close' };
/** M4, by how far it has come. */
export const HUNT: Record<Hunt, string> = { few: 'too few ants to march', ask: `ask ${NAMES.bark} for a march`, march: 'lead them to the hollow', fight: 'bite when they hold its legs' };
export const QUEST = { done: (name: string) => `Quest done: ${name}`, ready: (who: string) => `Done. Go back to ${who}` };

/** A quest with its count, or whom to go to. @param hunt what is to be done about Longshadow now */
export function questText(quests: Quests, id: QuestId, hunt: Hunt): string {
  const { name, giver, ender, goal, what } = quests.def(id), state = quests.state[id];
  if (id === 'S1' && state === 'active') return `${name}: ${quests.s1Step === 'searching' ? (quests.s1TickDead ? 'free her' : 'look by the big stone') : 'walk home with her'}`;
  if (id === 'M4' && state === 'active') return `${name}: ${HUNT[hunt]}`;
  return `${name}: ${state === 'open' ? `talk to ${NAMES[giver]}` : state === 'ready' ? `go back to ${NAMES[ender]}` : `${quests.count(id)} / ${goal} ${what}`}`;
}
/** The tracked quest; empty without one. */
export const questLine = (quests: Quests, hunt: Hunt): string => (quests.tracked ? questText(quests, quests.tracked, hunt) : '');

export interface QuestNote { state: 'tracked' | 'open' | 'done'; text: string }
/** All that the colony knows of: the tracked quest, the others that are open, those that are done. */
export function questNotes(quests: Quests, hunt: Hunt): QuestNote[] {
  const note = (id: QuestId): QuestNote => (quests.state[id] === 'done' ? { state: 'done', text: quests.def(id).name } : { state: id === quests.tracked ? 'tracked' : 'open', text: questText(quests, id, hunt) });
  const all = QUEST_IDS.filter((id) => quests.state[id] !== 'closed').map(note), order = ['tracked', 'open', 'done'];
  return all.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
}

export const duration = (seconds: number): string => {
  const m = Math.floor(seconds / 60), h = Math.floor(m / 60), some = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;
  return m < 1 ? 'just begun' : h ? `${some(h, 'hour')} ${some(m % 60, 'minute')} played` : `${some(m, 'minute')} played`;
};
/** Hours and minutes, for the figures. */
export const clockOf = (seconds: number): string => { const m = Math.floor(seconds / 60), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
export const antsOf = (n: number): string => `${n} ${n === 1 ? 'ant' : 'ants'}`;
