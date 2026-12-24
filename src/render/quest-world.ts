import * as THREE from 'three/webgpu';
import { attribute, mix, normalView, positionLocal, positionViewDirection, smoothstep, vec3 } from 'three/tsl';
import type { Speaker } from '../game/lines';
import { BARK_LOOKS, PERSON_HEIGHT } from '../game/people';
import type { Session } from '../game/session';
import { ELDER } from '../sim/spider';
import { outward, reachOf, spotAt, type Stem } from '../sim/stems';
import { add, len, sub, type Vec3 } from '../sim/vec';
import { micro } from './micro';
import { createNettle } from './nettle';
import { pulling, type Longshadow } from './longshadow';
import { createOldBark } from './old-bark';
import type { ClimbWorld } from './surface';
import type { N } from './tsl-util';

/** How high the mark hangs over a body centre, and how far away it is drawn. */
const OVER: Partial<Record<Speaker, number>> = { orsa: 1.15, nettle: 0.62 }, HIGH = 0.52, FAR = 40;
/** Nettle is marked only near her: until then one looks for the big stone. */
const NEAR: Partial<Record<Speaker, number>> = { nettle: 14 };
/** How far away Old Bark is drawn, and how near his ant must be for him to be posed anew. */
const SEEN = 45;

export interface QuestWorld {
  group: THREE.Group;
  /** Who goes into the nest too, and needs its light. */
  goes: THREE.Object3D;
  /** @param alpha share of the way between the last two ticks @param eye where the picture is taken from @param inside whether that is in the nest @param title behind the first page nothing is marked @param still nothing floats up and down */
  draw(dt: number, alpha: number, time: number, eye: Vec3, inside: boolean, title: boolean, still: boolean, behind: boolean): void;
  /** Ends the first pictures, in which everything is drawn so that nothing has to be prepared later. */
  warmed(): void;
}

/** A drop of amber: it does not shine on anything, but keeps its colour in the dark. */
function dropOf(): THREE.Mesh {
  const outline = [[0, -0.075], [0.022, -0.070], [0.040, -0.052], [0.048, -0.028], [0.044, 0.000], [0.032, 0.030], [0.018, 0.060], [0.007, 0.086], [0, 0.100]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.MeshBasicNodeMaterial(), edge: N = (normalView as N).dot(positionViewDirection).abs().oneMinus(), up: N = (positionLocal as N).y.mul(5).add(0.4).clamp(0, 1);
  m.colorNode = mix(vec3(1.0, 0.40, 0.035), vec3(0.62, 0.20, 0.015), edge.pow(1.6)).mul(up.mul(0.35).add(0.75)).mul(smoothstep(0.93, 0.66, edge).mul(0.88).add(0.12));
  return new THREE.Mesh(new THREE.LatheGeometry(outline, 20), m);
}

/** Skin of a ripe blade: green below, golden towards the top. */
function ripe(): THREE.NodeMaterial {
  const m = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.5, side: THREE.DoubleSide }), s: N = attribute('share', 'float'), p: N = positionLocal, patch: N = (micro(p, 3) as N).g.sub(0.5).mul(0.16), gold: N = smoothstep(0.30, 0.62, s.add(patch));
  const rib: N = (attribute('round', 'float') as N).mul(28).sin().mul(0.10).add(0.95), amber: N = mix(vec3(0.62, 0.36, 0.055), vec3(0.72, 0.30, 0.030), smoothstep(0.8, 1, s));
  m.colorNode = mix(vec3(0.13, 0.20, 0.035), amber, gold).mul(rib);
  // Light shines through a dry blade; this little keeps the top warm against a dark wood.
  m.emissiveNode = amber.mul(gold).mul(rib).mul(0.16);
  m.specularIntensity = 0.5;
  return m;
}

/** A skin over a whole blade, a hair wider than the blade itself. */
function sheath(stem: Stem): THREE.BufferGeometry {
  const ROWS = 28, ROUND = 10, pos: number[] = [], share: number[] = [], round: number[] = [], index: number[] = [];
  for (let i = 0; i <= ROWS; i++) {
    const u = (i / ROWS) * 0.995, at = spotAt(stem, u * stem.length);
    for (let j = 0; j < ROUND; j++) {
      const a = (j / ROUND) * 2 * Math.PI, q = add(at.centre, outward(at, a), reachOf(at, a) * 1.04 + 0.012);
      pos.push(q.x, q.y, q.z); share.push(u); round.push(j / ROUND);
      if (i < ROWS) { const b = i * ROUND + j, c = i * ROUND + ((j + 1) % ROUND); index.push(b, c, c + ROUND, b, c + ROUND, b + ROUND); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('share', new THREE.Float32BufferAttribute(share, 1)); g.setAttribute('round', new THREE.Float32BufferAttribute(round, 1));
  g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

/** The ripe ear that such a blade carries beyond its tip, so that it is seen from afar and nobody climbs through it. */
function earOf(stem: Stem): THREE.Mesh {
  const GRAINS = 34, LONG = 3.6, grain = new THREE.SphereGeometry(1, 9, 7), pos: number[] = [], normal: number[] = [], share: number[] = [], round: number[] = [], index: number[] = [];
  const tip = spotAt(stem, stem.length * 0.97), from = new THREE.Vector3().copy(tip.centre as THREE.Vector3), way = new THREE.Vector3().copy(tip.along as THREE.Vector3), rest = new THREE.Vector3(way.x, 0, way.z).normalize().addScaledVector(new THREE.Vector3(0, 1, 0), -0.7).normalize();
  const m = new THREE.Matrix4(), n = new THREE.Matrix3(), v = new THREE.Vector3(), at = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < GRAINS; i++) {
    const u = i / (GRAINS - 1), a = i * 2.4, bulge = 0.10 + 0.16 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.14));
    // The ear bows under its weight.
    const along = way.clone().lerp(rest, u * 0.55).normalize(), side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); side.addScaledVector(along, -side.dot(along)).normalize();
    at.addScaledVector(along, LONG / GRAINS);
    q.setFromUnitVectors(up, along.clone().addScaledVector(side, 0.55).normalize());
    m.compose(at.clone().addScaledVector(side, bulge * 0.8), q, new THREE.Vector3(0.115, 0.34, 0.115)); n.getNormalMatrix(m);
    const base = pos.length / 3, p = grain.getAttribute('position'), o = grain.getAttribute('normal');
    for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(o, j).applyMatrix3(n).normalize(); normal.push(v.x, v.y, v.z); share.push(0.86 + 0.14 * ((i * 7) % 5) / 4); round.push(j / p.count); }
    for (const j of grain.getIndex()!.array) index.push(base + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('share', new THREE.Float32BufferAttribute(share, 1)); g.setAttribute('round', new THREE.Float32BufferAttribute(round, 1));
  g.setIndex(index);
  const ear = new THREE.Mesh(g); ear.position.copy(from);
  return ear;
}

/** What the quests bring into the world: Old Bark on the mound, Nettle and where she was stuck, the marks over whoever has something new, and the three tall blades of S2. */
export async function createQuestWorld(ground: ClimbWorld, game: () => Session, boss: Longshadow): Promise<QuestWorld> {
  const group = new THREE.Group(), [bark, nettle] = await Promise.all([createOldBark(ground.plant), createNettle(ground.plant, ground.terrain, game)]), { dialogue: { people }, blades } = game(), his = people.find((p) => p.who === 'bark')!.at;
  // He stands upright on the slope and looks past the entrance.
  const h = (x: number, z: number) => ground.terrain(his.x + x, his.z + z), up = new THREE.Vector3(h(-0.4, 0) - h(0.4, 0), 0.8, h(0, -0.4) - h(0, 0.4)).normalize(), back = new THREE.Vector3().copy(BARK_LOOKS as THREE.Vector3).negate();
  back.addScaledVector(up, -back.dot(up)).normalize();
  const post = new THREE.Vector3(his.x, his.y, his.z), stands = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, back), up, back));
  group.add(bark.root, nettle.root, nettle.place);

  const marks = people.map(({ who }) => { const drop = dropOf(); group.add(drop); return { who, drop }; });
  const skin = ripe(), tops = blades.map((stem) => {
    const m = new THREE.Mesh(sheath(stem), skin);
    const ear = earOf(stem); ear.material = skin;
    for (const o of [m, ear]) { o.castShadow = o.receiveShadow = true; group.add(o); }
    return { m, ear };
  });

  let warming = true;
  const draw: QuestWorld['draw'] = (dt, alpha, time, eye, inside, title, still, behind) => {
    const { dialogue, quests, body } = game(), far = (p: Vec3) => len(sub(p, eye));
    const { elder } = game().march, on = boss.elder(alpha), looks = dialogue.box?.person.who === 'bark' ? body.position : undefined;
    bark.root.visible = warming || (!inside && far(on.position) < SEEN) || far(on.position) < 6;
    if (bark.root.visible && elder.duty === 'post') { bark.root.position.copy(post); bark.root.quaternion.copy(stands); bark.draw(dt, time, looks); } else if (bark.root.visible) {
      const longshadow = game().boss, grip = boss.grip(ELDER);
      bark.walk(dt, time, on, { pulls: grip && pulling(on.position, on.up, grip, longshadow.position, ground.terrain, PERSON_HEIGHT, time, 5), air: boss.air(ELDER), sits: elder.sits, looks: looks ?? (elder.duty === 'fight' && !elder.sits ? longshadow.position : undefined) });
    }
    nettle.draw(dt, alpha, time, eye, inside, warming, behind);
    for (const { who, drop } of marks) {
      const { at, inside: below } = dialogue.people.find((p) => p.who === who)!, away = far(at);
      drop.visible = warming || (!title && below === inside && away < (NEAR[who] ?? FAR) && dialogue.calls(who) && dialogue.box?.person.who !== who);
      drop.position.set(at.x, 0, at.z); drop.position.y = at.y + (OVER[who] ?? HIGH) + (still ? 0 : 0.025 * Math.sin(time * 1.8));
      drop.rotation.y = still ? 0 : time * 0.7;
      // It keeps its size on the screen from some way off.
      drop.scale.setScalar(Math.max(0.8, Math.min(5, away * 0.2)));
    }
    tops.forEach(({ m, ear }, i) => {
      m.visible = ear.visible = warming || (!title && !inside && quests.state.S2 === 'active' && !quests.hasClimbed(i));
      // From afar the ear stands out a little more than it would.
      ear.scale.setScalar(Math.max(1, Math.min(2.2, far(ear.position) / 16)));
    });
  };
  return { group, goes: nettle.root, draw, warmed: () => { warming = false; } };
}
