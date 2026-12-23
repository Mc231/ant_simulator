import { expect, it } from 'vitest';
import { LAYOUT } from '../sim/config';
import { FlatBody, grass } from '../sim/fixtures';
import { HomeField } from '../sim/flow';
import { NO_INPUT, Session, type PlayerInput } from './session';

const home = new HomeField(LAYOUT.obstacles);
it.each([[21, 0], [-41, -64], [84, -81], [-21, 78]])('nestmates fetch the rest of a dead tick at %i, %i before it is gone', (x, z) => {
  const body = new FlatBody(x + 0.5, z), r = new Session({ seed: 1, body, home, blades: [grass(x, z)], laying: false }), t = r.enemy.all[0], go = (more: Partial<PlayerInput>) => { r.tick({ ...NO_INPUT, ...more }); };
  t.sprayed(100); while (!t.carcass) go({});
  // The player takes one of the 3 pieces home and lays a trail.
  r.food.take(t.carcass); r.mandibles.carrying = 'meat';
  while (Math.hypot(body.position.x, body.position.z) > 2) { const d = home.direction(body.position); go({ scent: true, move: { x: d.x, y: 0, z: d.z } }); }
  for (let i = 0; i < 120 * 30; i++) go({});
  expect(r.colony.deliveries).toBe(2);
});
