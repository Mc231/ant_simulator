import { FOOD_NAMES, starAt, starOf, wayOf } from '../game/goals';
import { level, MapView, RANGE, ROOMS, toRim } from '../game/minimap';
import type { Session } from '../game/session';
import { HALF, LAYOUT, NEST_RADIUS, type FoodKind, type Vec2 } from '../sim/config';
import { NODE_IDS, type Nest } from '../sim/nest';
import { isOut } from '../sim/nestmates';
import type { Vec3 } from '../sim/vec';

const SIZE = 250, R = 112, RIM = 0.9;
const FOOD: Record<FoodKind, string> = { fruit: '#e5443b', seed: '#d9a45a', meat: '#f0d9a8' };
const INK = '#f6f1e4', WAY = '#ffd45e', STAR = '#ffab1f';

/** The round map in the corner, drawn on a small canvas of its own over the game. */
export function createMinimap(game: () => Session, nest: Nest, parent: HTMLElement): { update(dt: number, ahead: Vec3, up: Vec3): void } {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, view = new MapView(), k = 1.4 * Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.height = SIZE * k;
  canvas.style.cssText = `position:fixed;right:20px;top:16px;width:clamp(200px,27vh,350px);height:auto;aspect-ratio:1;pointer-events:none`;
  canvas.dataset.testid = 'minimap';
  canvas.setAttribute('role', 'img');
  parent.append(canvas);
  let wait = 0;
  /** Nettle: a red dot with a light rim, larger than a nestmate. */
  const NETTLE = '#e2492c';

  const draw = () => {
    const run = game(), p = run.body.position, inside = run.inside, range = inside ? RANGE.nest : run.quests.has('reach') ? RANGE.high : RANGE.out, star = starOf(run);
    const at = (q: Vec2) => { const m = view.project(q, p, range); return { x: m.x * R, y: m.y * R }; };
    const disc = (x: number, y: number, r: number, fill: string) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
    const line = (points: readonly Vec2[], colour: string, width: number) => { g.beginPath(); for (const q of points) { const m = at(q); g.lineTo(m.x, m.y); } g.strokeStyle = colour; g.lineWidth = width; g.stroke(); };
    const label = (s: string, x: number, y: number, colour = INK) => { g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,8,5,.9)'; g.strokeText(s, x, y); g.fillStyle = colour; g.fillText(s, x, y); };
    /** A named place; from the rim it points the way when it is off the map. */
    const place = (q: Vec2, name: string, colour: string, full = true) => {
      const m = view.project(q, p, range), e = toRim(m, RIM), x = e.x * R, y = e.y * R;
      if (e.outside) { g.save(); g.translate(x, y); g.rotate(Math.atan2(m.y, m.x)); g.beginPath(); g.moveTo(9, 0); g.lineTo(-5, 6.5); g.lineTo(-5, -6.5); g.closePath(); g.fillStyle = colour; g.fill(); g.restore(); }
      else if (full) disc(x, y, 6, colour);
      else { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.strokeStyle = colour; g.lineWidth = 2; g.stroke(); }
      if (!name) return;
      // Names stay whole inside the circle.
      const half = g.measureText(name).width / 2 + 4, ty = Math.max(-R + 16, Math.min(R - 16, e.outside ? y * 0.84 : y + (y > 0 ? 14 : -14))), room = Math.max(0, Math.sqrt(R * R - (Math.abs(ty) + 6) ** 2) - half);
      label(name, Math.max(-room, Math.min(room, e.outside ? x * 0.8 : x)), ty);
    };

    const her = () => {
      const { errand, away, inside: below, who } = run.nettle;
      if (errand === 'stuck' || away || below !== inside) return;
      const m = view.project(who.position, p, range), e = toRim(m, RIM), x = e.x * R, y = e.y * R;
      disc(x, y, 6.5, '#fff1e2'); disc(x, y, 4.8, NETTLE);
    };

    g.setTransform(k, 0, 0, k, (SIZE / 2) * k, R * k + 4 * k);
    g.clearRect(-SIZE, -SIZE, SIZE * 2, SIZE * 2);
    g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 13px "Avenir Next",system-ui,sans-serif';
    g.save();
    disc(0, 0, R, inside ? 'rgba(20,14,9,.82)' : 'rgba(24,28,16,.74)');
    g.clip();
    const way = wayOf(run, star), { boss } = run, goalAt = star && starAt(run, star);
    // Longshadow: a dark body with eight legs, larger than anything else that lives. Where the star leads to it, its rim has the colour of the star.
    const lurks = !inside && !boss.gone && !boss.dead && (boss.awake || run.quests.state.M4 !== 'closed'), wanted = lurks && !!goalAt && Math.hypot(goalAt.x - boss.position.x, goalAt.z - boss.position.z) < 16;
    const longshadow = () => {
      const m = view.project(boss.position, p, range), e = toRim(m, RIM), x = e.x * R, y = e.y * R, rim = wanted ? STAR : '#ffd9c8';
      for (const [w, colour] of [[5, rim], [2.2, '#3a0d08']] as const) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (Math.PI / 4); g.moveTo(x, y); g.lineTo(x + 10 * Math.cos(a), y + 10 * Math.sin(a)); } g.lineWidth = w; g.strokeStyle = colour; g.stroke(); }
      disc(x, y, 6.4, rim); disc(x, y, 4.6, '#b3140a');
    };
    if (inside) {
      // Deep tunnels first, so that the upper ones cross over them.
      const shade = (y: number, a = 1) => { const t = Math.max(0, Math.min(1, (y - nest.y0 + 21) / 21)); return `rgba(${90 + 95 * t},${66 + 75 * t},${44 + 55 * t},${a})`; };
      for (const t of [...nest.tunnels].sort((a, b) => a.middle.y - b.middle.y)) { line(t.points, '#120c07', 13); line(t.points, shade(t.middle.y), 9); }
      for (const id of NODE_IDS) {
        const c = nest.at(id), h = nest.half(id);
        if (!h) continue;
        g.beginPath();
        for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, m = at({ x: c.x + h.x * Math.cos(a), z: c.z + h.z * Math.sin(a) }); g.lineTo(m.x, m.y); }
        g.closePath(); g.fillStyle = shade(c.y); g.fill();
      }
      g.setLineDash([1, 7]); line(way.points, WAY, 4); g.setLineDash([]);
      her();
      for (const [id, name] of ROOMS) { const c = nest.at(id); place(c, `${name} ${level(c, p)}`.trim(), id === way.goal ? WAY : INK); }
    } else {
      line([{ x: -HALF, z: -HALF }, { x: HALF, z: -HALF }, { x: HALF, z: HALF }, { x: -HALF, z: HALF }, { x: -HALF, z: -HALF }], 'rgba(246,241,228,.45)', 2);
      for (const o of LAYOUT.obstacles) { const m = at(o); disc(m.x, m.y, (o.r / range) * R, 'rgba(150,146,134,.75)'); }
      const home = at({ x: 0, z: 0 });
      disc(home.x, home.y, (NEST_RADIUS / range) * R, 'rgba(150,104,58,.9)');
      g.setLineDash([1, 8]); line(way.points, WAY, 3.5); g.setLineDash([]);
      for (const a of run.colony.ants) if (isOut(a.state)) { const m = at(a); disc(m.x, m.y, 2, a.carrying ? FOOD[a.carrying] : '#d98a5c'); }
      for (const l of run.food.loose) if (!l.inside) { const m = at(l); disc(m.x, m.y, 2.5, FOOD[l.kind]); }
      // Ticks are small red crosses; one on the player's back needs no mark.
      for (const t of run.enemy.all) if (t.open) { const m = at(t.position); g.beginPath(); for (const s of [-1, 1]) { g.moveTo(m.x - 4, m.y - 4 * s); g.lineTo(m.x + 4, m.y + 4 * s); } g.lineWidth = 5; g.strokeStyle = 'rgba(8,8,5,.8)'; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#ff5a43'; g.stroke(); }
      her();
      for (const s of run.food.sources) if (!s.once || Math.hypot(s.x - p.x, s.z - p.z) < range) place(s, s.once ? 'Meat' : FOOD_NAMES[s.kind], FOOD[s.kind], s.left > 0);
      place({ x: 0, z: 0 }, 'Nest', WAY);
    }
    // The tracked quest: a star over everything, at the rim with an arrow when it is off the map.
    let goal = '';
    if (star) {
      const there = goalAt!, m = view.project(there, p, range), e = toRim(m, RIM - 0.07), x = e.x * R, y = e.y * R;
      if (e.outside) { g.save(); g.translate((x * RIM) / (RIM - 0.07), (y * RIM) / (RIM - 0.07)); g.rotate(Math.atan2(m.y, m.x)); g.beginPath(); g.moveTo(11, 0); g.lineTo(1, 7); g.lineTo(1, -7); g.closePath(); g.fillStyle = STAR; g.fill(); g.restore(); }
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI - Math.PI / 2, q = i % 2 ? 4.4 : 10; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
      g.closePath(); g.lineWidth = 4; g.strokeStyle = '#120c07'; g.stroke(); g.fillStyle = STAR; g.fill();
      goal = ` Star: ${star.label}, ${Math.round(Math.hypot(there.x - p.x, there.z - p.z))} cm.`;
    }
    if (lurks) longshadow();
    g.restore();
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = 'rgba(246,241,228,.7)'; g.stroke();
    // The player: always in the middle, looking up.
    g.beginPath(); g.moveTo(0, -11); g.lineTo(7.5, 8); g.lineTo(0, 4); g.lineTo(-7.5, 8); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#120c07'; g.stroke(); g.fillStyle = '#fff'; g.fill();
    g.font = '600 15px "Avenir Next",system-ui,sans-serif';
    const words = `${way.label} ${Math.round(way.distance)} cm`;
    label(words, 0, R + 15, WAY);
    canvas.setAttribute('aria-label', `Map. ${words}.${goal}`);
  };

  return {
    update(dt, ahead, up) {
      view.update(dt, ahead, up);
      // Thirty pictures a second are enough for a map.
      if ((wait -= dt) > 0) return;
      wait = 1 / 31;
      draw();
    },
  };
}
