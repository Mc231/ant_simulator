import { FOOD_NAMES, starAt, starOf, wayOf } from '../game/goals';
import { dangerAt, level, MapView, marksOf, names, placeName, RANGE, RIM, ROOMS, toRim, type Dangers, type Place, type Rank } from '../game/minimap';
import type { Session } from '../game/session';
import { HALF, LAYOUT, NEST_RADIUS, type FoodKind, type Vec2 } from '../sim/config';
import { NODE_IDS, type Nest, type NodeId } from '../sim/nest';
import { isOut } from '../sim/nestmates';
import type { Vec3 } from '../sim/vec';
import { h } from '../ui/dom';

/** The map in units of its own: the whole canvas, and its circle. */
const SIZE = 250, R = 122;
/** Marks only, never letters. */
const FOOD: Record<FoodKind, string> = { fruit: '#e5443b', seed: '#d9a45a', meat: '#f0d9a8' };
const RANKS: Partial<Record<NodeId, Rank>> = { E: 'home', Q: 'queen', N: 'nursery', S: 'store' };
/** Names are this high at 1280×720, and grow with the read-out. */
const LETTERS = 14;

/** How a place is drawn: its colour, and whether there is anything left. */
interface Spot extends Place { colour: string; full?: boolean }

/** The round map in the corner, drawn on a small canvas of its own over the game, and under it where the player is in the nest and how far the dotted way is. */
export function createMinimap(game: () => Session, nest: Nest, parent: HTMLElement): { update(dt: number, ahead: Vec3, up: Vec3): void } {
  const canvas = h('canvas', { testid: 'minimap', role: 'img' }), caption = h('p', { class: 'plate', 'aria-hidden': 'true', testid: 'map-caption' }), g = canvas.getContext('2d')!, view = new MapView();
  parent.append(h('div', { class: 'map' }, canvas, caption));
  const tokens = getComputedStyle(document.documentElement), token = (name: string) => tokens.getPropertyValue(`--${name}`).trim(), soil = token('soil'), root = token('root'), amber = token('amber'), blood = token('blood');
  /** Points of the canvas for one unit, and the size of letters in units. Worked out anew for another window. */
  let k = 0, letters = 0, font = '', wait = 0, stale = true;
  const widths = new Map<string, number>(), again = () => { stale = true; };
  addEventListener('resize', again);
  // Letters of the font are wider than those that stood in for it.
  void document.fonts.ready.then(again);
  const measure = () => {
    const wide = canvas.clientWidth;
    if (!wide) return;
    stale = false; widths.clear();
    canvas.width = canvas.height = Math.round(wide * Math.min(2, devicePixelRatio || 1));
    k = canvas.width / SIZE; letters = (LETTERS * parseFloat(getComputedStyle(parent).fontSize) / 20) * (SIZE / wide);
    font = `600 ${letters}px ${token('font')}`;
  };
  const width = (text: string) => { let w = widths.get(text); if (w === undefined) { w = g.measureText(text).width; widths.set(text, w); } return w; };

  const draw = () => {
    if (stale) measure();
    if (!k) return;
    const run = game(), p = run.body.position, inside = run.inside, range = inside ? RANGE.nest : run.quests.has('reach') ? RANGE.high : RANGE.out, star = starOf(run);
    const project = (q: Vec2) => view.project(q, p, range), at = (q: Vec2) => { const m = project(q); return { x: m.x * R, y: m.y * R }; };
    const disc = (x: number, y: number, r: number, fill: string) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
    const line = (points: readonly Vec2[], colour: string, wide: number) => { g.beginPath(); for (const q of points) { const m = at(q); g.lineTo(m.x, m.y); } g.strokeStyle = colour; g.lineWidth = wide; g.stroke(); };
    const arrow = (x: number, y: number, turn: number, long: number, colour: string) => { g.save(); g.translate(x, y); g.rotate(turn); g.beginPath(); g.moveTo(long, 0); g.lineTo(-5, 7); g.lineTo(-5, -7); g.closePath(); g.fillStyle = colour; g.fill(); g.restore(); };

    /** Nettle: a red dot with a light rim, larger than a nestmate. */
    const her = () => {
      const { errand, away, inside: below, who } = run.nettle;
      if (errand === 'stuck' || away || below !== inside) return;
      const { x, y } = toRim(project(who.position), RIM);
      disc(x * R, y * R, 6.5, root); disc(x * R, y * R, 4.8, blood);
    };

    g.setTransform(k, 0, 0, k, (SIZE / 2) * k, (SIZE / 2) * k);
    g.clearRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
    g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font;
    g.save();
    g.globalAlpha = 0.86; disc(0, 0, R, soil); g.globalAlpha = 1;
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
    const way = wayOf(run, star), { boss } = run, spots: Spot[] = [], dangers: Dangers = {
      ticks: inside ? [] : run.enemy.all.flatMap((t) => (t.open ? (dangerAt('tick', project(t.position), R) ?? []) : [])),
      boss: !inside && !boss.gone && !boss.dead && (boss.awake || run.quests.state.M4 !== 'closed') ? dangerAt('boss', project(boss.position), R) : null,
    };
    if (inside) {
      // Deep tunnels first, so that the upper ones cross over them.
      const shade = (y: number) => { const t = Math.max(0, Math.min(1, (y - nest.y0 + 21) / 21)); return `rgb(${90 + 95 * t},${66 + 75 * t},${44 + 55 * t})`; };
      for (const t of [...nest.tunnels].sort((a, b) => a.middle.y - b.middle.y)) { line(t.points, soil, 13); line(t.points, shade(t.middle.y), 9); }
      for (const id of NODE_IDS) {
        const c = nest.at(id), half = nest.half(id);
        if (!half) continue;
        g.beginPath();
        for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, m = at({ x: c.x + half.x * Math.cos(a), z: c.z + half.z * Math.sin(a) }); g.lineTo(m.x, m.y); }
        g.closePath(); g.fillStyle = shade(c.y); g.fill();
      }
      g.setLineDash([1, 7]); line(way.points, amber, 4); g.setLineDash([]);
      her();
      for (const [id, name] of ROOMS) { const c = nest.at(id); spots.push({ at: c, name: `${name} ${level(c, p)}`.trim(), rank: RANKS[id] ?? 'other', colour: id === way.goal ? amber : root }); }
    } else {
      g.globalAlpha = 0.45; line([{ x: -HALF, z: -HALF }, { x: HALF, z: -HALF }, { x: HALF, z: HALF }, { x: -HALF, z: HALF }, { x: -HALF, z: -HALF }], root, 2); g.globalAlpha = 1;
      for (const o of LAYOUT.obstacles) { const m = at(o); disc(m.x, m.y, (o.r / range) * R, 'rgba(150,146,134,.75)'); }
      const nestAt = at({ x: 0, z: 0 });
      disc(nestAt.x, nestAt.y, (NEST_RADIUS / range) * R, 'rgba(150,104,58,.9)');
      g.setLineDash([1, 8]); line(way.points, amber, 3.5); g.setLineDash([]);
      for (const a of run.colony.ants) if (isOut(a.state)) { const m = at(a); disc(m.x, m.y, 2, a.carrying ? FOOD[a.carrying] : '#d98a5c'); }
      for (const l of run.food.loose) if (!l.inside) { const m = at(l); disc(m.x, m.y, 2.5, FOOD[l.kind]); }
      her();
      for (const s of run.food.sources) if (!s.once || Math.hypot(s.x - p.x, s.z - p.z) < range) spots.push({ at: s, name: s.once ? 'Meat' : FOOD_NAMES[s.kind], rank: 'other', colour: FOOD[s.kind], full: s.left > 0 });
      spots.push({ at: { x: 0, z: 0 }, name: 'Nest', rank: 'home', colour: amber });
    }
    // The tracked quest: a star over all other marks, at the rim with an arrow when it is off the map.
    let goal = '';
    if (star) {
      const there = starAt(run, star);
      spots.push({ at: there, name: inside && star.room ? `${star.label} ${level(there, p)}`.trim() : star.label, rank: 'star', colour: amber });
      goal = ` Star: ${star.label}, ${Math.round(Math.hypot(there.x - p.x, there.z - p.z))} cm.`;
    }
    const marks = marksOf(spots, project, R), last = marks.at(-1), top = last?.place.rank === 'star' ? last : null;
    for (const m of marks) {
      const { place: { colour, full = true }, x, y, outside, turn } = m;
      if (m === top) continue;
      if (outside) arrow(x, y, turn, 9, colour);
      else if (full) disc(x, y, 6, colour);
      else { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.strokeStyle = colour; g.lineWidth = 2; g.stroke(); }
    }
    for (const n of names(marks, width, letters, R, dangers)) {
      g.globalAlpha = 0.86; g.fillStyle = soil; g.beginPath(); g.roundRect(n.x - n.halfWidth, n.y - n.halfHeight, n.halfWidth * 2, n.halfHeight * 2, 3); g.fill(); g.globalAlpha = 1;
      g.fillStyle = n.star ? amber : root; g.fillText(n.text, n.x, n.y + letters * 0.06);
    }
    // Dangers are never hidden: they stand over the names. Longshadow: a dark body with eight legs, larger than anything else that lives. Where the star leads to it, the star stands on its back.
    if (dangers.boss) {
      const { x, y } = dangers.boss;
      for (const [wide, colour] of [[5, root], [2.4, blood]] as const) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * (Math.PI / 4); g.moveTo(x, y); g.lineTo(x + 14 * Math.cos(a), y + 14 * Math.sin(a)); } g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); }
      disc(x, y, 6.4, root); disc(x, y, 4.8, blood);
    }
    if (top) {
      const { x, y, outside, turn } = top;
      if (outside) arrow(x + 7 * Math.cos(turn), y + 7 * Math.sin(turn), turn, 9, amber);
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI - Math.PI / 2, q = i % 2 ? 4.6 : 10; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); }
      g.closePath(); g.lineWidth = 4; g.strokeStyle = soil; g.stroke(); g.fillStyle = amber; g.fill();
    }
    // The player: always in the middle, looking up.
    g.beginPath(); g.moveTo(0, -11); g.lineTo(7.5, 8); g.lineTo(0, 4); g.lineTo(-7.5, 8); g.closePath(); g.lineWidth = 3; g.strokeStyle = soil; g.stroke(); g.fillStyle = root; g.fill();
    // Ticks are small red crosses, over everything else; one on the player's back needs no mark.
    for (const { x, y } of dangers.ticks) { g.beginPath(); for (const s of [-1, 1]) { g.moveTo(x - 4, y - 4 * s); g.lineTo(x + 4, y + 4 * s); } g.lineWidth = 5; g.strokeStyle = soil; g.stroke(); g.lineWidth = 2.5; g.strokeStyle = '#ff5a43'; g.stroke(); }
    g.restore();
    const words = `${way.label} ${Math.round(way.distance)} cm`, place = inside ? placeName(nest, p) : '', all = `Map. ${place && `${place}. `}${words}.${goal}`, both = `${place} ${words}`;
    if (caption.dataset.text !== both) { caption.dataset.text = both; caption.replaceChildren(...(place ? [h('span', { class: 'place' }, place), ' '] : []), h('span', {}, words)); }
    if (canvas.getAttribute('aria-label') !== all) canvas.setAttribute('aria-label', all);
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
