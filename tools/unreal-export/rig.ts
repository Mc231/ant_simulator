import { LEGS, type Leg } from '../../src/sim/gait';
import { scale, vec, type Vec3 } from '../../src/sim/vec';

/** The model is in millimetres. */
const SCALE = 0.1;
/** Resting feet of the front legs stand a little nearer than in the model, as in `render/ant.ts`. */
const FRONT = 0.9;

export interface LegRig { hip: Vec3; coxaDir: Vec3; coxa: number; femur: number; tibia: number; tarsus: number; home: Vec3 }
export interface Rig {
  legs: Record<Leg, LegRig>;
  head: Vec3; gaster: Vec3;
  /** Every node of the model at rest: its place in its parent, its turn as a quaternion (x, y, z, w) and its size. */
  parts: { name: string; parent: string | null; at: Vec3; turn: number[]; size: number[] }[];
}

interface Node { name: string; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[]; extras?: { rig?: string } }
type Raw = Record<Leg, { hip: number[]; coxa: number; femur: number; tibia: number; tarsus: number; foot: number[]; coxaDir: number[] }>;

/** Blender (y ahead, z up) to the game (-z ahead, y up). */
const conv = (v: number[]): Vec3 => vec(v[0], v[2], -v[1]);

/** Reads the skeleton of the ant from its model, in units of the game. */
export function readRig(glb: Uint8Array): Rig {
  const d = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), { nodes } = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + d.getUint32(12, true)))) as { nodes: Node[] };
  const text = nodes.find((n) => n.extras?.rig)?.extras?.rig;
  if (!text) throw new Error('The model has no rig');
  const raw = JSON.parse(text) as Raw, parent = new Map(nodes.flatMap((n) => (n.children ?? []).map((c) => [nodes[c].name, n.name] as const)));
  const at = (n: Node) => scale(vec(...((n.translation ?? [0, 0, 0]) as [number, number, number])), SCALE);
  const joint = (name: string) => { const n = nodes.find((m) => m.name === name); if (!n || n.rotation) throw new Error(`${name} is missing or turned`); return at(n); };
  const legs = Object.fromEntries(LEGS.map((l) => {
    const { hip, coxaDir, coxa, femur, tibia, tarsus, foot: f } = raw[l];
    return [l, { hip: scale(conv(hip), SCALE), coxaDir: conv(coxaDir), coxa: coxa * SCALE, femur: femur * SCALE, tibia: tibia * SCALE, tarsus: tarsus * SCALE, home: vec(f[0] * SCALE, f[2] * SCALE, f[1] * SCALE * (l.startsWith('F') ? FRONT : 1)) }];
  })) as Record<Leg, LegRig>;
  return { legs, head: joint('head'), gaster: joint('gaster'), parts: nodes.map((n) => ({ name: n.name, parent: parent.get(n.name) ?? null, at: at(n), turn: n.rotation ?? [0, 0, 0, 1], size: n.scale ?? [1, 1, 1] })) };
}
