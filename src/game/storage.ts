/** Why a run of the first version was lost. */
export type Reason = 'dusk' | 'exhaustion' | null;

export type Quality = 'low' | 'medium' | 'high';
export interface Settings { quality: Quality; sensitivity: number; invertY: boolean; volume: number; music: number; muted: boolean; reducedMotion: boolean; autoCamera: boolean }

export interface RunRecord {
  result: 'won' | 'lost' | 'abandoned' | 'ended'; reason: Reason;
  durationS: number; firstPlayerDeliveryS: number | null; playerDeliveries: number; nestmateDeliveries: number;
  avgFps: number | null; low1Fps: number | null; quality: Quality | 'mixed'; renderWidth: number; renderHeight: number;
  /** Null in records from before there were enemies and deaths. */
  ticksKilled: number | null; ticksKilledWithHelp: number | null; deaths: number | null; deathsFirst600S: number | null;
}

const VERSION = 1, KEEP = 20;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const inRange = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && v >= lo && v <= hi ? v : or);
const count = (v: unknown) => inRange(v, 0, 1e9, 0);
const maybe = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const flag = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
const oneOf = <T extends string>(v: unknown, all: readonly T[], or: T): T => (all.includes(v as T) ? (v as T) : or);

function record(v: Fields): RunRecord {
  const reason = oneOf(v.reason, ['dusk', 'exhaustion', 'none'] as const, 'none');
  return {
    result: oneOf(v.result, ['won', 'lost', 'abandoned', 'ended'] as const, 'abandoned'), reason: reason === 'none' ? null : reason,
    durationS: count(v.durationS), firstPlayerDeliveryS: maybe(v.firstPlayerDeliveryS), playerDeliveries: count(v.playerDeliveries), nestmateDeliveries: count(v.nestmateDeliveries),
    avgFps: maybe(v.avgFps), low1Fps: maybe(v.low1Fps), quality: oneOf(v.quality, ['low', 'medium', 'high', 'mixed'] as const, 'high'), renderWidth: count(v.renderWidth), renderHeight: count(v.renderHeight),
    ticksKilled: maybe(v.ticksKilled), ticksKilledWithHelp: maybe(v.ticksKilledWithHelp), deaths: maybe(v.deaths), deathsFirst600S: maybe(v.deathsFirst600S),
  };
}

/** Everything kept between visits. What cannot be written is kept in memory for the session. */
export class Save {
  private readonly session = new Map<string, string>();
  constructor(private readonly store: Store | null, private readonly prefersReducedMotion = false) {}

  private read(key: string): unknown {
    let text = this.session.get(key) ?? null;
    try { text ??= this.store?.getItem(key) ?? null; } catch { /* storage is blocked: use the defaults */ }
    try {
      const v: unknown = JSON.parse(text ?? 'null');
      return isObject(v) && v.version === VERSION ? v.data : null;
    } catch { return null; }
  }

  private write(key: string, data: unknown): void {
    const text = JSON.stringify({ version: VERSION, data });
    this.session.set(key, text);
    try { this.store?.setItem(key, text); } catch { /* full or blocked: the session copy stays */ }
  }

  get settings(): Settings {
    const raw = this.read('ant.settings'), v = isObject(raw) ? raw : {};
    return {
      quality: oneOf(v.quality, ['low', 'medium', 'high'] as const, 'high'), sensitivity: inRange(v.sensitivity, 0.2, 3, 1),
      invertY: flag(v.invertY, false), volume: inRange(v.volume, 0, 100, 70), music: inRange(v.music, 0, 100, 60), muted: flag(v.muted, false), reducedMotion: flag(v.reducedMotion, this.prefersReducedMotion),
      autoCamera: flag(v.autoCamera, true),
    };
  }
  set settings(s: Settings) { this.write('ant.settings', s); }

  get hintsDone(): string[] { const v = this.read('ant.hints'); return Array.isArray(v) ? v.filter((h): h is string => typeof h === 'string') : []; }
  set hintsDone(h: string[]) { this.write('ant.hints', h); }

  get runs(): RunRecord[] { const v = this.read('ant.runs'); return Array.isArray(v) ? v.filter(isObject).map(record).slice(-KEEP) : []; }
  addRun(r: RunRecord): void { this.write('ant.runs', [...this.runs, r].slice(-KEEP)); }

  get firstRun(): RunRecord | null { const v = this.read('ant.firstRun'); return isObject(v) ? record(v) : null; }
  /** Only the run that created it may call this. */
  set firstRun(r: RunRecord | null) { this.write('ant.firstRun', r); }
}
