import { expect, it } from 'vitest';
import { LAYOUT } from '../sim/config';
import { LOST } from '../sim/companion';
import { FlatBody } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { Nest } from '../sim/nest';
import { norm, sub, vec, type Vec3 } from '../sim/vec';
import { repair } from './save';
import { NO_INPUT, Session } from './session';

const home = new HomeField(LAYOUT.obstacles), nest = new Nest(0);
type Style = { /** Seconds until it does something about a tick on its back; null: never. */ shakes: number | null; calls?: boolean; /** Seconds by which it aims late. */ lag: number };

/** Somebody straight from M1 walks up to Nettle from a side and bites at the tick. @returns seconds until it is dead and health left, or null for death */
function fight(side: number, { shakes, calls, lag }: Style): { s: number; health: number } | null {
  const body = new FlatBody(LOST.x + 9 * Math.cos(side), LOST.z + 9 * Math.sin(side)), r = new Session({ seed: 1, body, nest, home, from: repair({ nestmates: 12, quests: { M1: 'done', S1: 'active' }, store: { fruit: 9 } })! }), t = r.enemy.guard!;
  body.position = vec(LOST.x + 9 * Math.cos(side), 0.155, LOST.z + 9 * Math.sin(side));
  const seen: Vec3[] = []; let aboard = 0;
  // After 20 s of running round in circles anybody looks properly. With the tick below its own body it steps back, to have it before its head.
  for (let i = 0; i < 180 * 30; i++) {
    seen.push(t.position); const at = seen[Math.max(0, i - Math.round((i < 600 ? lag : 0) * 30))], d = sub(at, body.position), away = Math.hypot(d.x, d.z), to = norm(vec(d.x, 0, d.z));
    aboard = t.state === 'attached' ? aboard + 1 : 0;
    const shake = shakes !== null && aboard > shakes * 30;
    if (!shake) body.heading = to;
    r.tick({ ...NO_INPUT, alarm: !!calls && i % 450 === 1, bite: true, sprint: shake, move: shake ? body.heading : aboard || away > 0.85 ? to : away < 0.6 ? vec(-to.x, 0, -to.z) : vec(0, 0, 0) });
    if (r.events.includes('die')) return null;
    if (r.quests.s1TickDead) return { s: i / 30, health: r.health.value };
  }
  return { s: Infinity, health: r.health.value };
}

it.each<[string, Style, number]>([
  ['careful', { shakes: 1, lag: 0.2 }, 0], ['careless', { shakes: 6, lag: 0.7 }, 0], ['never shakes it off', { shakes: null, lag: 0.7 }, 12], ['never shakes it off, but calls', { shakes: null, lag: 0.7, calls: true }, 5],
])('%s', (name, style, most) => {
  const all = Array.from({ length: 12 }, (_, i) => fight((i * Math.PI) / 6, style)), won = all.filter((a) => a !== null);
  console.log(`[S1] ${name}: deaths ${all.length - won.length} of 12, seconds ${won.map((a) => a.s.toFixed(0)).join(' ')}, health ${won.map((a) => a.health.toFixed(0)).join(' ')}`);
  expect(all.length - won.length).toBeLessThanOrEqual(most); for (const a of won) expect(a.s).toBeLessThan(120);
});
