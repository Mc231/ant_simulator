"""Builds a castor bean tick (Ixodes ricinus, female, not fed) and exports glTF. 1 unit = 1 mm.
Every leg is a pivot at the hip (`hip_<n><side>`) with a pivot at the knee (`knee_<n><side>`) in it.
Run: Blender -b -P tools/blender/tick.py -- <out.glb>
"""
import math, os, sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature import ARGS, CUTICLE, aim, assert_closed, beads, empty, hairs, limb, loft, make, mix

BACK, RIM, SHIELD, LIMB, PALE = (0.120, 0.034, 0.014), (0.062, 0.018, 0.009), (0.020, 0.007, 0.005), (0.042, 0.013, 0.007), (0.105, 0.040, 0.018)
root = empty("tick")


def on_shield(p):
    """How far inside the hard shield behind the head a point of the back is."""
    return 1 - math.hypot(p.x / 0.86, (p.y - 0.72) / 0.98)


def relief(p, u, a):
    q = p.copy()
    if p.z > 0.05:
        s = on_shield(p)
        q.z += 0.055 * max(0.0, min(1.0, s * 9 + 0.5))                       # the shield lies on top with a clear edge
        q.z -= 0.050 * math.exp(-((abs(p.x) - 0.40 - 0.05 * p.y) / 0.055) ** 2) * (1 if s > 0 else 0)
        if s < 0:
            # Soft back: two long grooves and small notches along the hind edge.
            q.z -= 0.06 * math.exp(-((abs(p.x) - 0.52) / 0.09) ** 2) * max(0.0, min(1.0, (0.4 - p.y)))
            q.z += 0.016 * math.sin(p.y * 26) * math.sin(p.x * 17)
    edge = max(0.0, 1 - abs(p.z) / 0.12)
    if p.y < -0.6:
        q *= 1 - 0.012 * edge * (1 + math.cos(math.atan2(p.x, -p.y) * 22))
    return q


def skin(p, u, a):
    if p.z > 0.03 and on_shield(p) > 0:
        return SHIELD
    return mix(RIM, BACK, abs(p.z) * 3.4)


ROWS = [(-2.05, 0, .06, .03, .03), (-1.98, 0, .55, .14, .12), (-1.65, 0, 1.02, .30, .24), (-1.0, 0, 1.30, .42, .33), (-.2, 0, 1.28, .43, .34),
        (.6, 0, 1.05, .37, .30), (1.2, 0, .72, .27, .24), (1.5, 0, .42, .18, .17), (1.56, 0, .05, .05, .05)]
v, f, c = loft(ROWS, skin, 130, 150, relief)
body = make("tick_body", v, f, CUTICLE, c, root)
hairs("tick_body_hair", body, 420, 0.13, Vector((0, -0.9, 0)), 0.0045, body, lambda p, n: on_shield(p) < 0 or n.z < 0)

# Mouthparts: a base, two palps and the barbed snout between them.
v, f, c = loft([(1.38, .02, .05, .05, .05), (1.42, .02, .30, .14, .13), (1.62, .01, .34, .14, .13), (1.76, 0, .22, .10, .10), (1.80, 0, .03, .03, .03)], lambda p, u, a: SHIELD, 24, 44)
make("tick_snout_base", v, f, CUTICLE, c, root)
v, f, c = loft([(1.70, -.02, .07, .05, .05), (1.95, -.03, .085, .05, .05), (2.25, -.05, .07, .04, .04), (2.42, -.06, .01, .01, .01)], lambda p, u, a: mix(LIMB, PALE, u), 40, 26,
               lambda p, u, a: p + Vector((math.copysign(0.012, p.x) * abs(math.sin(u * 40)), 0, 0)))
make("tick_snout", v, f, CUTICLE, c, root)
for s, side in ((-1, "L"), (1, "R")):
    palp = limb(f"tick_palp_{side}", .74, [(0, .07), (.12, .10), (.45, .125), (.8, .12), (.97, .07), (1, .02)], lambda p, u, a: mix(LIMB, PALE, u), root, hair=26, hair_len=.12)
    aim(palp, Vector((s * .20, 1.62, .02)), Vector((s * .27, 2.36, -.06)))
    for i, (y, turn, femur, reach) in enumerate(((1.02, 28, 1.22, 1.62), (.62, 66, 1.10, 1.50), (.18, 104, 1.14, 1.58), (-.26, 138, 1.28, 1.82))):
        t = math.radians(turn)
        out = Vector((s * math.sin(t), math.cos(t), 0))
        hip, knee = Vector((s * (.62 if i in (1, 2) else .52), y, -.20)), None
        pivot = empty(f"hip_{i}{side}", root, hip)
        knee = out * femur + Vector((0, 0, .62))
        colour = lambda p, u, a: mix(LIMB, PALE, 1 - abs(2 * u - 1) ** 3 * 1.3)
        fem = limb(f"tick_femur_{i}{side}", knee.length, [(0, .10), (.08, .16), (.2, .13), (.55, .165), (.9, .13), (1, .06)], colour, pivot, hair=46, hair_len=.13)
        aim(fem, Vector((0, 0, 0)), knee)
        joint = empty(f"knee_{i}{side}", pivot, knee)
        ankle = out * reach * .62 + Vector((0, 0, -1.02))
        tib = limb(f"tick_tibia_{i}{side}", ankle.length, [(0, .07), (.07, .13), (.30, .115), (.36, .095), (.44, .12), (.85, .085), (1, .05)], colour, joint, hair=60, hair_len=.13)
        aim(tib, Vector((0, 0, 0)), ankle)
        foot = Vector((out.x * reach, out.y * reach, -1.40))
        tar = beads(f"tick_tarsus_{i}{side}", [((foot - ankle).length / 2, .075, .066), ((foot - ankle).length / 2, .064, .035)], lambda p, u, a: LIMB, joint, hair=20, claws=True)
        aim(tar, ankle, foot)
bpy.context.view_layer.update()
assert_closed()
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_attributes=True, export_yup=True)
