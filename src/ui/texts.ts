/** Every text of the screens and the read-out. */
export const NAME = 'Ant Simulator';

export const START = { continue: 'Continue', fresh: 'New colony', settings: 'Settings', keys: 'Keys' };
export const ASK = {
  replace: { title: 'Start a new colony?', text: (ants: number) => `This replaces your colony of ${ants} ${ants === 1 ? 'ant' : 'ants'}`, yes: 'Replace', no: 'Cancel' },
  lose: { title: 'Start a new colony?', text: () => 'The old save cannot be kept. Start anyway?', yes: 'Start anyway', no: 'Cancel' },
};
export const SETTINGS = { title: 'Settings', autoCamera: 'Automatic camera', sensitivity: 'Mouse sensitivity', invertY: 'Invert mouse up and down', reducedMotion: 'Reduced motion', back: 'Back' };
export const NOTE = {
  broken: 'The saved colony could not be read. A copy was kept',
  lost: 'The saved colony could not be read, and no copy of it could be made',
  unsaved: 'Saving does not work in this browser',
  battle: 'In a fight the colony is not saved',
};
export const FAILED = {
  gpu: { title: 'This game needs WebGPU', text: 'Please use a current desktop version of Chrome.' },
  files: { title: 'Could not load the game files', text: 'Check your connection and try again.', button: 'Retry' },
  graphics: { title: 'Graphics were reset', text: 'The graphics card stopped answering. Your colony goes on from its last save.', button: 'Reload' },
};
export const LOADING = 'Loading the forest';

export const KEYS: readonly (readonly [readonly string[], string])[] = [
  [['W', 'S'], 'Walk'], [['A', 'D'], 'Turn'], [['Shift'], 'Run'], [['Mouse'], 'Look, after a click'], [['E'], 'Bite, take food, eat'], [['Q'], 'Put down'], [['C'], 'Climb grass, let go'],
  [['Space'], 'Lay a scent trail'], [['F'], 'Smell trails'], [['R'], 'Call for help'], [['X', 'Right mouse'], 'Spray acid'], [['V'], 'View from behind'], [['T'], 'Automatic camera'], [['Esc'], 'This menu'],
];

export const HINT = 'Esc: menu and keys';
export const PROMPT = { take: 'Hold E to bite', biting: 'Biting', pickup: 'E to pick up', eat: 'E to eat', enemy: (percent: number) => `E to bite. Tick ${percent}%`, letGo: 'C to let go', climb: 'C to climb the grass', carry: 'Carry it down into the nest' };
export const NOTICE = { empty: 'The store is empty', full: 'Not hungry', loaded: 'Q to drop, then bite', 'no-acid': 'No acid left. It fills up slowly, faster in the nest' };
export const DYING = 'This ant has died. You go on as another one';
export const ENDED = (minutes: number, food: number) => `The colony has died out. ${minutes} minutes, ${food} food brought in. Press Enter to go on`;
export const WARNING = { ridden: 'A tick is on you. Sprint to shake it off', lurks: 'You smell a tick in the grass above you', ticks: 'Ticks are armoured. Spray acid (right mouse button) to turn one over. R calls for help' };
export const FLASH = { strike: 'Hit!', clank: 'Armour. Get behind it or use acid', alarm: 'Help is coming', shaken: 'It fell off! Attack now', dead: 'Tick killed. Take its meat', auto: 'Automatic camera on', manual: 'Automatic camera off' };
export const MESSAGE = { born: 'A new ant is born', saved: 'The colony is saved', mouse: 'Click to look with the mouse' };

export const duration = (seconds: number): string => {
  const m = Math.floor(seconds / 60), h = Math.floor(m / 60), some = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`;
  return m < 1 ? 'just begun' : h ? `${some(h, 'hour')} ${some(m % 60, 'minute')} played` : `${some(m, 'minute')} played`;
};
export const antsOf = (n: number): string => `${n} ${n === 1 ? 'ant' : 'ants'}`;
